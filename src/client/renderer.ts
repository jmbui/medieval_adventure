import * as THREE from "three";
import { ITEM_DEFS, TICK_MS, WORLD_OBJECT_DEFS } from "../shared/data.ts";
import { SPELL_BY_ID } from "../shared/magic.ts";
import { NPC_DEFS } from "../shared/npcs.ts";
import {
  areQuestObjectivesComplete,
  getMissingQuestRequirements,
  getQuestsForNpc
} from "../shared/quests.ts";
import type { ClientCommand } from "../shared/protocol.ts";
import { CHAT_COLOR_BUBBLE_HEX, type ChatTextColor } from "../shared/social.ts";
import {
  createSkyDomeMaterial,
  getContactShadowTexture,
  getSurfaceTextures
} from "./textures.ts";
import type {
  BuildingRoof,
  FireState,
  GameSnapshot,
  GroundItemState,
  ItemId,
  NpcKind,
  NpcState,
  RemotePlayerSnapshot,
  WorldChunk,
  WorldObjectState
} from "../shared/types.ts";

interface ObjectVisual {
  readonly group: THREE.Group;
  readonly canopy?: THREE.Object3D;
  readonly stump?: THREE.Object3D;
}

interface FireVisual {
  readonly group: THREE.Group;
  readonly flameOuter: THREE.Mesh;
  readonly flameInner: THREE.Mesh;
  readonly hitMesh: THREE.Mesh;
  readonly extinguishAtTick: number;
}

interface GroundItemVisual {
  readonly group: THREE.Group;
  readonly hitMesh: THREE.Mesh;
  readonly despawnAtTick: number;
  readonly baseY: number;
}

const TERRAIN_COLORS: Record<string, number[]> = {
  grass: [0x4c8a36, 0x54933b, 0x468031],
  dirt: [0x9c7b52, 0x917149],
  water: [0x2c6fa3],
  bridge: [0x7d5836],
  stone: [0x8c8d8e, 0x7e8082]
};

export interface PlayerContextMenuTarget {
  readonly playerId: string;
  readonly playerName: string;
  readonly x: number;
  readonly z: number;
  readonly screenX: number;
  readonly screenY: number;
}

/**
 * Low-poly Three.js renderer with smooth tick interpolation, OSRS-style orbit
 * camera controls, and raycast click-to-move / click-to-interact.
 */
export class GameRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly onCommand: (cmd: ClientCommand) => void;
  private readonly onHoverLabel: (label: string | null) => void;
  private readonly onPlayerContextMenu?: (target: PlayerContextMenuTarget | null) => void;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly worldGroup = new THREE.Group();
  private sunLight!: THREE.DirectionalLight;
  private activeChunkKey: string | undefined = undefined;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private readonly tileMeshes: THREE.Mesh[] = [];
  private readonly objectMeshes: THREE.Object3D[] = [];
  private readonly objectVisuals = new Map<number, ObjectVisual>();
  private readonly groundItemGroup = new THREE.Group();
  private readonly groundItemVisuals = new Map<number, GroundItemVisual>();
  private readonly groundItemHitMeshes: THREE.Mesh[] = [];
  private readonly fireGroup = new THREE.Group();
  private readonly fireVisuals = new Map<number, FireVisual>();
  private readonly fireHitMeshes: THREE.Mesh[] = [];
  private readonly spellCastGroup = new THREE.Group();
  private readonly spellCastVisuals = new Map<
    number,
    {
      mesh: THREE.Mesh;
      fromX: number;
      fromZ: number;
      toX: number;
      toZ: number;
      startTimeMs: number;
    }
  >();
  private readonly hitSplatGroup = new THREE.Group();
  private readonly hitSplats: {
    sprite: THREE.Sprite;
    material: THREE.SpriteMaterial;
    texture: THREE.CanvasTexture;
    baseX: number;
    baseY: number;
    baseZ: number;
    startTimeMs: number;
  }[] = [];
  private hitSplatInitialized = false;
  private readonly chatBubbleGroup = new THREE.Group();
  private readonly chatBubbles = new Map<
    string,
    {
      speakerName: string;
      sprite: THREE.Sprite;
      material: THREE.SpriteMaterial;
      texture: THREE.CanvasTexture;
      canvasWidth: number;
      canvasHeight: number;
      expiresAtMs: number;
      startTimeMs: number;
      isRemote: boolean;
    }
  >();
  private lastSeenPlayerHitTick = -10;
  private readonly lastSeenNpcHitTicks = new Map<number, number>();
  private readonly npcVisuals = new Map<number, THREE.Group>();
  private readonly npcHpBars = new Map<number, { barGroup: THREE.Group; fill: THREE.Mesh }>();
  private readonly npcQuestMarkers = new Map<number, THREE.Sprite>();
  private questMarkerMats: Record<
    "available" | "in_progress" | "ready",
    THREE.SpriteMaterial
  > | null = null;
  private readonly npcHitMeshes: THREE.Mesh[] = [];
  private readonly remotePlayerGroup = new THREE.Group();
  private readonly remotePlayerVisuals = new Map<string, THREE.Group>();
  private readonly remotePlayerHitMeshes: THREE.Mesh[] = [];
  private readonly remotePlayerHitMap = new Map<string, THREE.Mesh>();
  private readonly remotePlayerRigs = new Map<
    string,
    { armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group }
  >();
  private readonly buildingRoofVisuals: { readonly roof: BuildingRoof; readonly mesh: THREE.Object3D }[] = [];
  private readonly windmillRotors: THREE.Object3D[] = [];
  private readonly bobbingShips: { readonly group: THREE.Object3D; readonly baseY: number; readonly phase: number }[] = [];
  private readonly terrainMaterialCache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly sharedTileGeo = new THREE.BoxGeometry(1, 0.6, 1);
  private readonly tileElevations = new Map<string, number>();
  private readonly tileTerrains = new Map<string, string>();

  private readonly playerGroup = new THREE.Group();
  private readonly playerPrayerAura = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.56, 20),
    new THREE.MeshBasicMaterial({
      color: 0x7ad7ff,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    })
  );
  private readonly playerArmRight = new THREE.Group();
  private readonly playerArmLeft = new THREE.Group();
  private readonly playerLegRight = new THREE.Group();
  private readonly playerLegLeft = new THREE.Group();
  private readonly weaponMount = new THREE.Group();
  private readonly shieldMount = new THREE.Group();
  private readonly swingArcMat = new THREE.MeshBasicMaterial({
    color: 0xf4f7fb,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  private readonly swingArcMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.92, 16, 1, -Math.PI * 0.45, Math.PI * 0.9),
    this.swingArcMat
  );
  private readonly castRingMat = new THREE.MeshBasicMaterial({
    color: 0x6ec6ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  private readonly castRingMesh = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.34, 16),
    this.castRingMat
  );
  private readonly playerQuiverGroup = new THREE.Group();
  private readonly playerQuiverTipMat = new THREE.MeshStandardMaterial({
    color: 0xc87542,
    metalness: 0.35,
    roughness: 0.4,
    flatShading: true
  });
  private readonly playerTorsoMat = new THREE.MeshStandardMaterial({
    color: 0x2d66b8,
    flatShading: true
  });
  private readonly playerLegsMat = new THREE.MeshStandardMaterial({
    color: 0x4b545e,
    flatShading: true
  });
  private readonly playerHelmetGroup = new THREE.Group();
  private readonly playerHelmetMainMat = new THREE.MeshStandardMaterial({
    color: 0x8b9198,
    metalness: 0.35,
    roughness: 0.45,
    flatShading: true
  });
  private readonly playerHelmetAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc2c7cc,
    metalness: 0.35,
    roughness: 0.4,
    flatShading: true
  });
  private readonly playerChestArmorGroup = new THREE.Group();
  private readonly playerChestAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc2c7cc,
    metalness: 0.35,
    roughness: 0.4,
    flatShading: true
  });
  private readonly playerLegsTrimGroup = new THREE.Group();
  private readonly playerLegsAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc2c7cc,
    metalness: 0.35,
    roughness: 0.4,
    flatShading: true
  });
  private readonly playerCapeGroup = new THREE.Group();
  private readonly playerCapeMainMat = new THREE.MeshStandardMaterial({
    color: 0x4d6b53,
    flatShading: true
  });
  private readonly playerCapeAccentMat = new THREE.MeshStandardMaterial({
    color: 0x9ab59f,
    flatShading: true
  });
  private readonly playerNecklaceGroup = new THREE.Group();
  private readonly playerNecklaceMainMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd1,
    flatShading: true
  });
  private readonly playerNecklaceAccentMat = new THREE.MeshStandardMaterial({
    color: 0x8c6d51,
    flatShading: true
  });
  private lastArmorKey = "";
  private readonly hoverMarker: THREE.Mesh;

  private latestSnapshot: GameSnapshot | null = null;
  private lastTickTimeMs = performance.now();
  private lastFrameTimeMs = performance.now();
  private playerHitSeenTick = -1;
  private playerHitStartMs = -1000;
  private readonly npcHitAnim = new Map<number, { tick: number; startMs: number }>();
  private readonly npcDeathStartMs = new Map<number, number>();
  private animationFrameId: number | null = null;
  private skyDome: THREE.Mesh | null = null;
  private readonly cloudGroup = new THREE.Group();

  // Orbit camera parameters.
  private cameraYaw = Math.PI * 0.25;
  private cameraPitch = 0.72;
  private cameraDistance = 16;
  private isOrbitDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private rightDownX = 0;
  private rightDownY = 0;
  private readonly keysDown = new Set<string>();

  constructor(
    canvas: HTMLCanvasElement,
    world: WorldChunk,
    onCommand: (cmd: ClientCommand) => void,
    onHoverLabel: (label: string | null) => void,
    onPlayerContextMenu?: (target: PlayerContextMenuTarget | null) => void
  ) {
    this.canvas = canvas;
    this.onCommand = onCommand;
    this.onHoverLabel = onHoverLabel;
    this.onPlayerContextMenu = onPlayerContextMenu;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xc8e0f0);
    this.scene.fog = new THREE.FogExp2(0xc8e0f0, 0.0145);

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 140);
    const skyGeo = new THREE.SphereGeometry(105, 24, 16);
    this.skyDome = new THREE.Mesh(skyGeo, createSkyDomeMaterial());
    this.scene.add(this.skyDome);
    this.buildSkyClouds();
    this.scene.add(this.cloudGroup);

    this.hoverMarker = this.createHoverMarker();
    this.scene.add(this.worldGroup);
    this.scene.add(this.hoverMarker);
    this.scene.add(this.groundItemGroup);
    this.scene.add(this.fireGroup);
    this.scene.add(this.spellCastGroup);
    this.scene.add(this.hitSplatGroup);
    this.scene.add(this.chatBubbleGroup);
    this.scene.add(this.remotePlayerGroup);

    this.setupLighting();
    this.buildWorld(world);
    this.buildPlayerMesh();
    this.handleResize();
    this.bindEvents();
  }

  private setupLighting(): void {
    const hemi = new THREE.HemisphereLight(0xdceeff, 0x455c30, 0.92);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff1d2, 1.32);
    sun.position.set(22, 36, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.near = 5;
    sun.shadow.camera.far = 90;
    const d = 28;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Cool sky-opposite fill/rim light so shadows retain volume and silhouettes read clearly.
    const rim = new THREE.DirectionalLight(0x9fc8f0, 0.36);
    rim.position.set(-20, 14, -18);
    this.scene.add(rim);
  }

  private createHoverMarker(): THREE.Mesh {
    const geo = new THREE.RingGeometry(0.38, 0.48, 4);
    geo.rotateX(-Math.PI / 2);
    geo.rotateY(Math.PI / 4);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffff66,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    return mesh;
  }

  private getQuestMarkerMaterial(
    state: "available" | "in_progress" | "ready"
  ): THREE.SpriteMaterial {
    if (!this.questMarkerMats) {
      const makeMat = (symbol: string, fill: string): THREE.SpriteMaterial => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext("2d")!;
        ctx.font = "bold 52px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#1b1208";
        ctx.strokeText(symbol, 32, 34);
        ctx.fillStyle = fill;
        ctx.fillText(symbol, 32, 34);
        const tex = new THREE.CanvasTexture(canvas);
        tex.needsUpdate = true;
        return new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthTest: false
        });
      };
      this.questMarkerMats = {
        available: makeMat("!", "#ffd447"),
        in_progress: makeMat("?", "#c8cdd4"),
        ready: makeMat("?", "#ffd447")
      };
    }
    return this.questMarkerMats[state];
  }

  private updateNpcQuestMarker(npc: NpcState, visual: THREE.Group, now: number): void {
    const quests = getQuestsForNpc(npc.kind);
    if (quests.length === 0 || !this.latestSnapshot) {
      return;
    }
    const p = this.latestSnapshot.player;
    let markerState: "available" | "in_progress" | "ready" | null = null;

    for (const def of quests) {
      const qState = p.quests[def.id];
      if (!qState || qState.status === "not_started") {
        if (def.requiresMagicUnlocked && !p.magicUnlocked) continue;
        if (getMissingQuestRequirements(def, p.skills).length > 0) continue;
        markerState = "available";
        break;
      }
      if (qState.status === "in_progress") {
        const ready = areQuestObjectivesComplete(def, qState, (itemId) =>
          p.inventory.reduce((sum, s) => (s && s.itemId === itemId ? sum + s.quantity : sum), 0)
        );
        markerState = ready ? "ready" : "in_progress";
        if (ready) break;
      }
    }

    let sprite = this.npcQuestMarkers.get(npc.id);
    if (!markerState) {
      if (sprite) sprite.visible = false;
      return;
    }
    if (!sprite) {
      sprite = new THREE.Sprite(this.getQuestMarkerMaterial(markerState));
      sprite.scale.set(0.56, 0.56, 1);
      sprite.renderOrder = 10;
      visual.add(sprite);
      this.npcQuestMarkers.set(npc.id, sprite);
    } else {
      sprite.material = this.getQuestMarkerMaterial(markerState);
    }
    sprite.visible = true;
    sprite.position.set(0, 2.25 + Math.sin(now * 0.0045 + npc.id) * 0.08, 0);
  }

  private clearWorld(): void {
    this.worldGroup.clear();
    this.tileMeshes.length = 0;
    this.objectMeshes.length = 0;
    this.objectVisuals.clear();
    this.npcVisuals.clear();
    this.npcHpBars.clear();
    this.npcQuestMarkers.clear();
    this.npcHitMeshes.length = 0;
    this.buildingRoofVisuals.length = 0;
    this.windmillRotors.length = 0;
    this.bobbingShips.length = 0;
    this.tileElevations.clear();
    this.tileTerrains.clear();
  }

  private getTerrainMaterial(terrain: string, color: number): THREE.MeshStandardMaterial {
    const key = `${terrain}:${color}`;
    let mat = this.terrainMaterialCache.get(key);
    if (!mat) {
      const surfaceKind =
        terrain === "water"
          ? "water"
          : terrain === "stone"
            ? "stone"
            : terrain === "dirt"
              ? "dirt"
              : terrain === "sand"
                ? "sand"
                : terrain === "bridge"
                  ? "wood"
                  : "grass";
      const pair = getSurfaceTextures(surfaceKind);
      mat = new THREE.MeshStandardMaterial({
        color,
        map: pair.map,
        bumpMap: pair.bumpMap,
        bumpScale: terrain === "water" ? 0.025 : terrain === "stone" ? 0.045 : 0.032,
        roughness: terrain === "water" ? 0.18 : terrain === "stone" ? 0.86 : 0.92,
        metalness: terrain === "water" ? 0.16 : 0.0,
        flatShading: false
      });
      this.terrainMaterialCache.set(key, mat);
    }
    return mat;
  }

  private buildWorld(world: WorldChunk): void {
    this.clearWorld();

    const tileMap = new Map<string, WorldChunk["tiles"][number]>();
    for (const tile of world.tiles) {
      const key = `${tile.x},${tile.z}`;
      tileMap.set(key, tile);
      this.tileElevations.set(key, tile.elevation);
      this.tileTerrains.set(key, tile.terrain);
    }

    // Lock corner heights inside building footprints so floors and walls remain flush.
    const footprintElevations = new Map<string, number>();
    if (world.roofs) {
      for (const roof of world.roofs) {
        for (let z = roof.z0; z <= roof.z1; z++) {
          for (let x = roof.x0; x <= roof.x1; x++) {
            const tile = tileMap.get(`${x},${z}`);
            if (tile) {
              footprintElevations.set(`${x},${z}`, tile.elevation);
            }
          }
        }
      }
    }

    const tmpColor = new THREE.Color();
    const getTileHexColor = (tile: WorldChunk["tiles"][number]): number => {
      const palette = TERRAIN_COLORS[tile.terrain] ?? TERRAIN_COLORS.grass;
      return palette[(tile.x * 7 + tile.z * 13) % palette.length];
    };

    // Compute smooth corner elevation (averaged across up to 4 neighboring tiles, locked on buildings).
    // When bordering water, slope gradually below the adjacent water level so banks enter naturally.
    const getCornerElevation = (vx: number, vz: number): number => {
      let sum = 0;
      let count = 0;
      let waterCount = 0;
      let minWaterElev: number | null = null;
      let lockedElev: number | null = null;
      const adjCoords = [
        [vx - 0.5, vz - 0.5],
        [vx + 0.5, vz - 0.5],
        [vx - 0.5, vz + 0.5],
        [vx + 0.5, vz + 0.5]
      ];
      for (const [tx, tz] of adjCoords) {
        const key = `${tx},${tz}`;
        const locked = footprintElevations.get(key);
        if (locked !== undefined) {
          lockedElev = locked;
        }
        const adj = tileMap.get(key);
        if (!adj) continue;
        if (adj.terrain === "water") {
          waterCount += 1;
          minWaterElev = minWaterElev === null ? adj.elevation : Math.min(minWaterElev, adj.elevation);
          continue;
        }
        sum += adj.elevation;
        count += 1;
      }
      if (lockedElev !== null) return lockedElev;
      if (count === 0) return -0.35;
      const landAvg = sum / count;
      if (minWaterElev !== null) {
        // Water surface sits at minWaterElev - 0.10.
        if (waterCount === 1) {
          return landAvg * 0.42 + (minWaterElev - 0.14) * 0.58;
        }
        if (waterCount === 2) {
          return minWaterElev - 0.18;
        }
        return minWaterElev - 0.24;
      }
      return landAvg;
    };

    // Compute smooth corner vertex color blended across adjacent non-water tiles,
    // tinting water-adjacent banks toward soft damp sand for organic shorelines.
    const shoreTint = new THREE.Color(0x9e8c66);
    const getCornerColor = (vx: number, vz: number, fallbackHex: number): [number, number, number] => {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      let waterCount = 0;
      const adjCoords = [
        [vx - 0.5, vz - 0.5],
        [vx + 0.5, vz - 0.5],
        [vx - 0.5, vz + 0.5],
        [vx + 0.5, vz + 0.5]
      ];
      for (const [tx, tz] of adjCoords) {
        const adj = tileMap.get(`${tx},${tz}`);
        if (!adj) continue;
        if (adj.terrain === "water") {
          waterCount += 1;
          continue;
        }
        tmpColor.setHex(getTileHexColor(adj));
        r += tmpColor.r;
        g += tmpColor.g;
        b += tmpColor.b;
        count += 1;
      }
      if (count === 0) {
        tmpColor.setHex(fallbackHex);
        return [tmpColor.r, tmpColor.g, tmpColor.b];
      }
      let cr = r / count;
      let cg = g / count;
      let cb = b / count;
      if (waterCount > 0) {
        const blend = Math.min(0.62, 0.26 + waterCount * 0.13);
        cr = cr * (1 - blend) + shoreTint.r * blend;
        cg = cg * (1 - blend) + shoreTint.g * blend;
        cb = cb * (1 - blend) + shoreTint.b * blend;
      }
      return [cr, cg, cb];
    };

    // Smooth shoreline contour displacement: rounds convex corners inward, keeps concave bends flush,
    // and adds gentle deterministic undulation along straight banks (never moves building footprints).
    const getShorelineOffset = (vx: number, vz: number): [number, number] => {
      const adjCoords: [number, number][] = [
        [vx - 0.5, vz - 0.5],
        [vx + 0.5, vz - 0.5],
        [vx - 0.5, vz + 0.5],
        [vx + 0.5, vz + 0.5]
      ];
      let waterCount = 0;
      let ox = 0;
      let oz = 0;
      for (const [tx, tz] of adjCoords) {
        const key = `${tx},${tz}`;
        if (footprintElevations.has(key)) return [0, 0];
        const adj = tileMap.get(key);
        if (!adj) continue;
        if (adj.terrain === "water") {
          waterCount += 1;
          ox -= tx - vx;
          oz -= tz - vz;
        }
      }
      if (waterCount === 0) return [0, 0];
      const len = Math.hypot(ox, oz);
      if (len < 0.001) return [0, 0];
      const ix = Math.round(vx * 2);
      const iz = Math.round(vz * 2);
      const h = ((ix * 374761393) ^ (iz * 668265263)) >>> 0;
      const wave = ((h % 100) / 100 - 0.5) * 0.14;
      const pull =
        waterCount === 1
          ? 0.05 + wave * 0.4
          : waterCount === 2
            ? 0.19 + wave
            : 0.40 + wave * 0.3;
      return [(ox / len) * pull, (oz / len) * pull];
    };

    // Vertex-shared water corner expansion so adjacent water tiles never overlap coplanarly,
    // while outer edges still tuck seamlessly underneath sloped shoreline banks.
    const getWaterCornerPos = (vx: number, vz: number): [number, number] => {
      const adjCoords: [number, number][] = [
        [vx - 0.5, vz - 0.5],
        [vx + 0.5, vz - 0.5],
        [vx - 0.5, vz + 0.5],
        [vx + 0.5, vz + 0.5]
      ];
      let ox = 0;
      let oz = 0;
      let landCount = 0;
      for (const [tx, tz] of adjCoords) {
        const adj = tileMap.get(`${tx},${tz}`);
        if (adj && adj.terrain !== "water") {
          landCount += 1;
          ox += tx - vx;
          oz += tz - vz;
        }
      }
      if (landCount === 0) return [vx, vz];
      const len = Math.hypot(ox, oz);
      if (len < 0.001) return [vx, vz];
      const extend = 0.62;
      return [vx + (ox / len) * extend, vz + (oz / len) * extend];
    };

    // Continuous smooth ground heightfield geometry (all non-water, non-bridge tiles).
    const landPositions: number[] = [];
    const landColors: number[] = [];
    const landUvs: number[] = [];
    const landIndices: number[] = [];
    let landVert = 0;

    // Continuous translucent water surface & deep seabed geometry.
    const waterPositions: number[] = [];
    const waterUvs: number[] = [];
    const waterIndices: number[] = [];
    let waterVert = 0;

    const bedPositions: number[] = [];
    const bedIndices: number[] = [];
    let bedVert = 0;

    for (const tile of world.tiles) {
      if (tile.terrain === "bridge") {
        const color = getTileHexColor(tile);
        const mat = this.getTerrainMaterial(tile.terrain, color);
        const mesh = new THREE.Mesh(this.sharedTileGeo, mat);
        mesh.position.set(tile.x, tile.elevation - 0.3, tile.z);
        mesh.receiveShadow = true;
        mesh.userData = { tileX: tile.x, tileZ: tile.z, terrain: tile.terrain };
        this.worldGroup.add(mesh);
        this.tileMeshes.push(mesh);
        continue;
      }

      if (tile.terrain === "water") {
        // Compute shared vertex-expanded corners so water tiles never overlap coplanarly
        // while still tucking smoothly beneath sloped shoreline banks.
        const [wx0, wz0] = getWaterCornerPos(tile.x - 0.5, tile.z - 0.5);
        const [wx1, wz1] = getWaterCornerPos(tile.x - 0.5, tile.z + 0.5);
        const [wx2, wz2] = getWaterCornerPos(tile.x + 0.5, tile.z + 0.5);
        const [wx3, wz3] = getWaterCornerPos(tile.x + 0.5, tile.z - 0.5);
        const wy = tile.elevation - 0.1;
        const by = tile.elevation - 0.44;
        waterPositions.push(wx0, wy, wz0, wx1, wy, wz1, wx2, wy, wz2, wx3, wy, wz3);
        waterUvs.push(
          wx0 * 0.22,
          wz0 * 0.22,
          wx1 * 0.22,
          wz1 * 0.22,
          wx2 * 0.22,
          wz2 * 0.22,
          wx3 * 0.22,
          wz3 * 0.22
        );
        waterIndices.push(
          waterVert,
          waterVert + 1,
          waterVert + 2,
          waterVert,
          waterVert + 2,
          waterVert + 3
        );
        waterVert += 4;

        bedPositions.push(wx0, by, wz0, wx1, by, wz1, wx2, by, wz2, wx3, by, wz3);
        bedIndices.push(bedVert, bedVert + 1, bedVert + 2, bedVert, bedVert + 2, bedVert + 3);
        bedVert += 4;
        continue;
      }

      const baseHex = getTileHexColor(tile);
      const x0 = tile.x - 0.5;
      const x1 = tile.x + 0.5;
      const z0 = tile.z - 0.5;
      const z1 = tile.z + 0.5;
      const corners: [number, number][] = [
        [x0, z0],
        [x0, z1],
        [x1, z1],
        [x1, z0]
      ];
      for (let i = 0; i < 4; i++) {
        const [vx, vz] = corners[i];
        const vy = getCornerElevation(vx, vz);
        const [dx, dz] = getShorelineOffset(vx, vz);
        const [cr, cg, cb] = getCornerColor(vx, vz, baseHex);
        landPositions.push(vx + dx, vy, vz + dz);
        landColors.push(cr, cg, cb);
        // Continuous world-space UVs so the grass/dirt bump texture flows seamlessly across tiles.
        landUvs.push((vx + dx) * 0.5, (vz + dz) * 0.5);
      }
      landIndices.push(
        landVert,
        landVert + 1,
        landVert + 2,
        landVert,
        landVert + 2,
        landVert + 3
      );
      landVert += 4;
    }

    if (landPositions.length > 0) {
      const landGeo = new THREE.BufferGeometry();
      landGeo.setAttribute("position", new THREE.Float32BufferAttribute(landPositions, 3));
      landGeo.setAttribute("color", new THREE.Float32BufferAttribute(landColors, 3));
      landGeo.setAttribute("uv", new THREE.Float32BufferAttribute(landUvs, 2));
      landGeo.setIndex(landIndices);
      landGeo.computeVertexNormals();

      const grassPair = getSurfaceTextures("grass");
      const landMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: grassPair.map,
        bumpMap: grassPair.bumpMap,
        bumpScale: 0.03,
        roughness: 0.92,
        metalness: 0.0
      });
      const landMesh = new THREE.Mesh(landGeo, landMat);
      landMesh.receiveShadow = true;
      landMesh.userData = { isContinuousTerrain: true };
      this.worldGroup.add(landMesh);
      this.tileMeshes.push(landMesh);
    }

    if (bedPositions.length > 0) {
      const bedGeo = new THREE.BufferGeometry();
      bedGeo.setAttribute("position", new THREE.Float32BufferAttribute(bedPositions, 3));
      bedGeo.setIndex(bedIndices);
      bedGeo.computeVertexNormals();
      const bedMat = new THREE.MeshStandardMaterial({
        color: 0x1a3e58,
        roughness: 0.96
      });
      const bedMesh = new THREE.Mesh(bedGeo, bedMat);
      bedMesh.receiveShadow = true;
      this.worldGroup.add(bedMesh);
    }

    if (waterPositions.length > 0) {
      const waterGeo = new THREE.BufferGeometry();
      waterGeo.setAttribute("position", new THREE.Float32BufferAttribute(waterPositions, 3));
      waterGeo.setAttribute("uv", new THREE.Float32BufferAttribute(waterUvs, 2));
      waterGeo.setIndex(waterIndices);
      waterGeo.computeVertexNormals();
      const waterPair = getSurfaceTextures("water");
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x2f7ab8,
        map: waterPair.map,
        bumpMap: waterPair.bumpMap,
        bumpScale: 0.045,
        roughness: 0.2,
        metalness: 0.16,
        transparent: false
      });
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.receiveShadow = true;
      waterMesh.userData = { isContinuousTerrain: true, defaultTerrain: "water" };
      this.worldGroup.add(waterMesh);
      this.tileMeshes.push(waterMesh);
    }

    // Index fence and wall tiles so fences auto-connect cleanly along N/S/E/W edges and corners.
    const fenceConnectSet = new Set<string>();
    for (const obj of world.objects) {
      if (obj.kind === "fence" || obj.kind === "town_wall" || obj.kind === "timber_wall") {
        fenceConnectSet.add(`${obj.x},${obj.z}`);
      }
    }

    for (const obj of world.objects) {
      const elev = this.tileElevations.get(`${obj.x},${obj.z}`) ?? 0;
      const visual = this.createObjectVisual(obj, elev, fenceConnectSet);
      this.worldGroup.add(visual.group);
      this.objectVisuals.set(obj.id, visual);
    }

    for (const npc of world.npcs) {
      const npcGroup = this.createNpcVisual(npc);
      const elev = this.tileElevations.get(`${npc.x},${npc.z}`) ?? 0;
      npcGroup.position.set(npc.x, elev, npc.z);
      this.worldGroup.add(npcGroup);
      this.npcVisuals.set(npc.id, npcGroup);
    }

    if (world.roofs) {
      for (const roof of world.roofs) {
        const floorGroup = this.createFloorVisual(roof);
        const roofGroup = this.createRoofVisual(roof);
        const lanternGroup = this.createHangingLanternVisual(roof);
        this.worldGroup.add(floorGroup);
        this.worldGroup.add(roofGroup);
        this.worldGroup.add(lanternGroup);
        this.buildingRoofVisuals.push({ roof, mesh: roofGroup });
      }
    }

    this.buildGroundClutter(world, footprintElevations);
  }

  /**
   * Populate soft low-poly drifting clouds high overhead relative to the camera.
   */
  private buildSkyClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf7fbff,
      transparent: true,
      opacity: 0.72,
      roughness: 1.0,
      depthWrite: false
    });
    for (let i = 0; i < 12; i++) {
      const seed = (i * 2654435761 + 17) >>> 0;
      const cluster = new THREE.Group();
      const angle = (i / 12) * Math.PI * 2 + ((seed % 30) / 100);
      const radius = 32 + (seed % 38);
      const y = 26 + ((seed >> 5) % 10);
      cluster.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      const puffs = 3 + (seed % 3);
      for (let p = 0; p < puffs; p++) {
        const pr = 2.6 + (((seed >> (p * 3)) % 10) / 5);
        const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(pr, 1), cloudMat);
        puff.scale.set(1.45, 0.55, 1.05);
        puff.position.set((p - (puffs - 1) / 2) * 3.1, ((p % 2) * 0.5), ((seed >> p) % 3) - 1);
        cluster.add(puff);
      }
      this.cloudGroup.add(cluster);
    }
  }

  /**
   * Scatter instanced grass tufts and small wildflowers across open grass tiles
   * outside building footprints using just 2 GPU draw calls.
   */
  private buildGroundClutter(
    world: WorldChunk,
    footprintElevations: Map<string, number>
  ): void {
    const occupied = new Set<string>();
    for (const obj of world.objects) {
      occupied.add(`${obj.x},${obj.z}`);
    }

    const grassMatrices: THREE.Matrix4[] = [];
    const flowerMatrices: THREE.Matrix4[] = [];
    const flowerColors: THREE.Color[] = [];
    const flowerPalette = [0xf7e36b, 0xf2f4f7, 0x89c2f5, 0xf2a7c3];
    const dummy = new THREE.Object3D();

    for (const tile of world.tiles) {
      if (tile.terrain !== "grass") continue;
      const key = `${tile.x},${tile.z}`;
      if (occupied.has(key) || footprintElevations.has(key)) continue;

      const hash = ((tile.x * 73856093) ^ (tile.z * 19349663)) >>> 0;
      // Place grass tufts on ~38% of open grass tiles.
      if (hash % 100 < 38) {
        const ox = (((hash >> 3) % 100) / 100 - 0.5) * 0.7;
        const oz = (((hash >> 7) % 100) / 100 - 0.5) * 0.7;
        const s = 0.78 + (((hash >> 11) % 55) / 100);
        const hScale = s * (0.85 + (((hash >> 15) % 40) / 100));
        dummy.position.set(tile.x + ox, tile.elevation - 0.01, tile.z + oz);
        dummy.rotation.set(0, ((hash % 360) / 180) * Math.PI, 0);
        dummy.scale.set(s, hScale, s);
        dummy.updateMatrix();
        grassMatrices.push(dummy.matrix.clone());
      }
      // Place tiny wildflowers on ~8% of open grass tiles.
      if (hash % 100 > 91) {
        const ox = (((hash >> 4) % 100) / 100 - 0.5) * 0.65;
        const oz = (((hash >> 9) % 100) / 100 - 0.5) * 0.65;
        dummy.position.set(tile.x + ox, tile.elevation + 0.14, tile.z + oz);
        dummy.rotation.set(0, ((hash % 180) / 90) * Math.PI, 0);
        dummy.scale.setScalar(0.85 + ((hash % 35) / 100));
        dummy.updateMatrix();
        flowerMatrices.push(dummy.matrix.clone());
        flowerColors.push(new THREE.Color(flowerPalette[(hash >> 12) % flowerPalette.length]));
      }
    }

    if (grassMatrices.length > 0) {
      const tuftGeo = this.createGrassTuftGeometry();
      const tuftMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        side: THREE.DoubleSide
      });
      const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, grassMatrices.length);
      for (let i = 0; i < grassMatrices.length; i++) {
        tufts.setMatrixAt(i, grassMatrices[i]);
      }
      tufts.instanceMatrix.needsUpdate = true;
      this.worldGroup.add(tufts);
    }

    if (flowerMatrices.length > 0) {
      const blossomGeo = new THREE.IcosahedronGeometry(0.055, 0);
      const blossomMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.78
      });
      const flowers = new THREE.InstancedMesh(blossomGeo, blossomMat, flowerMatrices.length);
      for (let i = 0; i < flowerMatrices.length; i++) {
        flowers.setMatrixAt(i, flowerMatrices[i]);
        flowers.setColorAt(i, flowerColors[i]);
      }
      flowers.instanceMatrix.needsUpdate = true;
      if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
      this.worldGroup.add(flowers);
    }
  }

  /**
   * Build a merged BufferGeometry representing a single crossed multi-blade grass tuft
   * with darker roots and sunlit tips, designed for single-draw-call instancing.
   */
  private createGrassTuftGeometry(): THREE.BufferGeometry {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const rootColor = new THREE.Color(0x3a6b22);
    const midColor = new THREE.Color(0x589836);
    const tipColor = new THREE.Color(0x7cc14c);

    // 5 blades radiating outward with varied yaw, height, width, and lean.
    const blades = [
      { yaw: 0.0, height: 0.28, width: 0.042, lean: 0.075, offset: 0.0 },
      { yaw: 1.25, height: 0.23, width: 0.038, lean: 0.105, offset: 0.018 },
      { yaw: 2.52, height: 0.26, width: 0.04, lean: 0.09, offset: 0.015 },
      { yaw: 3.8, height: 0.2, width: 0.036, lean: 0.115, offset: 0.02 },
      { yaw: 5.05, height: 0.24, width: 0.038, lean: 0.095, offset: 0.016 }
    ];

    let vertOffset = 0;
    for (const blade of blades) {
      const cos = Math.cos(blade.yaw);
      const sin = Math.sin(blade.yaw);
      // Local blade right axis and forward lean axis.
      const rx = cos;
      const rz = sin;
      const fx = -sin;
      const fz = cos;

      const bx = fx * blade.offset;
      const bz = fz * blade.offset;
      const halfBase = blade.width * 0.5;
      const halfMid = blade.width * 0.34;
      const midY = blade.height * 0.55;
      const midLean = blade.lean * 0.38;

      // Base left, base right
      positions.push(
        bx - rx * halfBase, 0, bz - rz * halfBase,
        bx + rx * halfBase, 0, bz + rz * halfBase
      );
      colors.push(
        rootColor.r, rootColor.g, rootColor.b,
        rootColor.r, rootColor.g, rootColor.b
      );

      // Mid left, mid right (gentle outward curve)
      positions.push(
        bx + fx * midLean - rx * halfMid, midY, bz + fz * midLean - rz * halfMid,
        bx + fx * midLean + rx * halfMid, midY, bz + fz * midLean + rz * halfMid
      );
      colors.push(
        midColor.r, midColor.g, midColor.b,
        midColor.r, midColor.g, midColor.b
      );

      // Tapered tip
      positions.push(bx + fx * blade.lean, blade.height, bz + fz * blade.lean);
      colors.push(tipColor.r, tipColor.g, tipColor.b);

      indices.push(
        vertOffset, vertOffset + 1, vertOffset + 2,
        vertOffset + 1, vertOffset + 3, vertOffset + 2,
        vertOffset + 2, vertOffset + 3, vertOffset + 4
      );
      vertOffset += 5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private floorMaterialCache = new Map<string, THREE.MeshStandardMaterial>();

  private getFloorMaterial(style: BuildingRoof["style"]): THREE.MeshStandardMaterial {
    const isStone = style === "slate";
    const key = isStone ? "stone" : "wood";
    const cached = this.floorMaterialCache.get(key);
    if (cached) return cached;

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    if (isStone) {
      ctx.fillStyle = "#6e6b65";
      ctx.fillRect(0, 0, 128, 128);
      ctx.strokeStyle = "#4f4d48";
      ctx.lineWidth = 3;
      for (let y = 0; y < 128; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y);
        ctx.stroke();
        const offset = (y / 32) % 2 === 0 ? 0 : 16;
        for (let x = offset; x < 128; x += 32) {
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x, y + 32);
          ctx.stroke();
        }
      }
    } else {
      ctx.fillStyle = "#8c653d";
      ctx.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 128; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? "rgba(255,235,200,0.06)" : "rgba(40,22,8,0.08)";
        ctx.fillRect(0, y, 128, 16);
        ctx.strokeStyle = "#5b3e22";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y);
        ctx.stroke();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: isStone ? 0.9 : 0.82,
      metalness: 0.04
    });
    this.floorMaterialCache.set(key, mat);
    return mat;
  }

  private readonly sharedFloorGeo = new THREE.BoxGeometry(1.0, 0.08, 1.0);

  private createFloorVisual(roof: BuildingRoof): THREE.Group {
    const group = new THREE.Group();
    const mat = this.getFloorMaterial(roof.style);
    // Render one floor tile per cell so sloped footprints and buildings spanning
    // recessed road strips (like the Grand Bank) never clip beneath terrain tiles.
    for (let z = roof.z0; z <= roof.z1; z++) {
      for (let x = roof.x0; x <= roof.x1; x++) {
        const elev = this.tileElevations.get(`${x},${z}`) ?? 0;
        const tileFloor = new THREE.Mesh(this.sharedFloorGeo, mat);
        tileFloor.position.set(x, elev + 0.01, z);
        tileFloor.receiveShadow = true;
        group.add(tileFloor);
      }
    }
    return group;
  }

  private createRoofVisual(roof: BuildingRoof): THREE.Group {
    const group = new THREE.Group();
    const stories = roof.stories ?? 1;
    const baseW = roof.x1 - roof.x0 + 0.35;
    const baseD = roof.z1 - roof.z0 + 0.35;
    const w = roof.x1 - roof.x0 + 1.3;
    const d = roof.z1 - roof.z0 + 1.3;
    const cx = (roof.x0 + roof.x1) / 2;
    const cz = (roof.z0 + roof.z1) / 2;
    const roofColor =
      roof.style === "tile" ? 0x9e4c36 : roof.style === "slate" ? 0x4b586e : 0xb8964c;
    const ridgeColor =
      roof.style === "tile" ? 0x733222 : roof.style === "slate" ? 0x353f50 : 0x8f7032;

    const roofSurface =
      roof.style === "tile" ? "roof_tile" : roof.style === "slate" ? "roof_slate" : "roof_thatch";
    const roofTex = getSurfaceTextures(roofSurface);
    const mat = new THREE.MeshStandardMaterial({
      color: roofColor,
      map: roofTex.map,
      bumpMap: roofTex.bumpMap,
      bumpScale: 0.05,
      flatShading: false,
      roughness: roof.style === "slate" ? 0.72 : 0.88
    });
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: ridgeColor,
      map: roofTex.map,
      roughness: 0.82
    });

    const isStone = roof.style === "slate";
    const upperHeight = stories >= 3 ? 2.8 : stories === 2 ? 1.42 : 0;
    const roofBaseY = 1.46 + upperHeight;

    if (upperHeight > 0) {
      const upperWallMat = new THREE.MeshStandardMaterial({
        color: isStone ? 0x87837c : 0xe8dec8,
        flatShading: true
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: isStone ? 0x5c5851 : 0x5c3c22,
        flatShading: true
      });
      const winMat = new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xd98a2b,
        emissiveIntensity: 0.55
      });

      const upperBody = new THREE.Mesh(
        new THREE.BoxGeometry(baseW, upperHeight, baseD),
        upperWallMat
      );
      upperBody.position.set(cx, 1.4 + upperHeight / 2, cz);
      upperBody.castShadow = true;
      upperBody.receiveShadow = true;
      group.add(upperBody);

      // Belt cornice separating ground floor from upper stories
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(baseW + 0.18, 0.14, baseD + 0.18),
        trimMat
      );
      belt.position.set(cx, 1.46, cz);
      belt.castShadow = true;
      group.add(belt);

      // Glowing upper-story windows spaced cleanly around the facade
      const addWindowsAlongX = (zPos: number, winY: number): void => {
        const count = Math.max(1, Math.min(7, Math.floor(baseW / 3.4)));
        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0 : i / (count - 1) - 0.5;
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.68, 0.08), winMat);
          win.position.set(cx + t * (baseW - 1.6), winY, zPos);
          group.add(win);
        }
      };
      const addWindowsAlongZ = (xPos: number, winY: number): void => {
        const count = Math.max(1, Math.min(6, Math.floor(baseD / 3.4)));
        for (let i = 0; i < count; i++) {
          const t = count === 1 ? 0 : i / (count - 1) - 0.5;
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.68, 0.46), winMat);
          win.position.set(xPos, winY, cz + t * (baseD - 1.6));
          group.add(win);
        }
      };

      const winRows = stories >= 3 ? [2.15, 3.45] : [2.15];
      for (const wy of winRows) {
        addWindowsAlongX(cz + baseD / 2 + 0.02, wy);
        addWindowsAlongX(cz - baseD / 2 - 0.02, wy);
        addWindowsAlongZ(cx + baseW / 2 + 0.02, wy);
        addWindowsAlongZ(cx - baseW / 2 - 0.02, wy);
      }

      // Monumental castle battlements and 4 corner turrets with conical slate spires
      if (stories >= 3) {
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(baseW + 0.24, 0.18, baseD + 0.24),
          trimMat
        );
        parapet.position.set(cx, roofBaseY, cz);
        parapet.castShadow = true;
        group.add(parapet);

        const merlonGeo = new THREE.BoxGeometry(0.68, 0.52, 0.34);
        const countX = Math.floor(baseW / 1.45);
        for (let i = 0; i <= countX; i++) {
          const mx = roof.x0 + 0.4 + (i / Math.max(1, countX)) * (baseW - 0.8);
          for (const mz of [cz - baseD / 2 - 0.02, cz + baseD / 2 + 0.02]) {
            const m = new THREE.Mesh(merlonGeo, upperWallMat);
            m.position.set(mx, roofBaseY + 0.32, mz);
            m.castShadow = true;
            group.add(m);
          }
        }

        for (const tx of [roof.x0 - 0.1, roof.x1 + 0.1]) {
          for (const tz of [roof.z0 - 0.1, roof.z1 + 0.1]) {
            const turret = new THREE.Mesh(
              new THREE.CylinderGeometry(1.15, 1.25, 4.9, 10),
              upperWallMat
            );
            turret.position.set(tx, 2.45, tz);
            turret.castShadow = true;
            group.add(turret);

            const spire = new THREE.Mesh(new THREE.ConeGeometry(1.55, 2.2, 10), mat);
            spire.position.set(tx, 5.95, tz);
            spire.castShadow = true;
            group.add(spire);
          }
        }
        return group;
      }
    }

    // Layered low-poly pitched hip roof sitting cleanly atop the building walls
    const lower = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), mat);
    lower.position.set(cx, roofBaseY + 0.22, cz);
    lower.castShadow = true;
    lower.receiveShadow = true;

    const mid = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.46, d * 0.72), mat);
    mid.position.set(cx, roofBaseY + 0.62, cz);
    mid.castShadow = true;

    const top = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, 0.34, d * 0.36), ridgeMat);
    top.position.set(cx, roofBaseY + 0.98, cz);
    top.castShadow = true;

    group.add(lower, mid, top);
    return group;
  }

  private createHangingLanternVisual(roof: BuildingRoof): THREE.Group {
    const group = new THREE.Group();
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x363a40,
      metalness: 0.45,
      roughness: 0.45,
      flatShading: true
    });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });

    // Step slightly outward from the doorway along whichever side faces outward
    let ox = 0;
    let oz = 0;
    if (roof.doorZ === roof.z1) oz = 0.65;
    else if (roof.doorZ === roof.z0) oz = -0.65;
    else if (roof.doorX === roof.x1) ox = 0.65;
    else if (roof.doorX === roof.x0) ox = -0.65;

    const bx = roof.doorX + ox + (oz !== 0 ? 0.62 : 0);
    const bz = roof.doorZ + oz + (ox !== 0 ? 0.62 : 0);

    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.14), ironMat);
    bracket.position.set(bx, 1.24, bz);
    const chain = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.04), ironMat);
    chain.position.set(bx, 1.12, bz);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.18), glowMat);
    glass.position.set(bx, 0.94, bz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), ironMat);
    cap.position.set(bx, 1.07, bz);

    group.add(bracket, chain, glass, cap);
    return group;
  }

  private createNpcVisual(npc: NpcState): THREE.Group {
    const group = new THREE.Group();

    const makeHitBox = (w: number, h: number): void => {
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hit.position.y = h / 2;
      hit.userData = { npcId: npc.id, npcKind: npc.kind };
      group.add(hit);
      this.npcHitMeshes.push(hit);

      if (NPC_DEFS[npc.kind].role === "creature") {
        const barGroup = new THREE.Group();
        barGroup.position.y = h + 0.22;
        const bg = new THREE.Mesh(
          new THREE.PlaneGeometry(0.66, 0.1),
          new THREE.MeshBasicMaterial({ color: 0x992222, side: THREE.DoubleSide })
        );
        const fill = new THREE.Mesh(
          new THREE.PlaneGeometry(0.64, 0.08),
          new THREE.MeshBasicMaterial({ color: 0x3bc24a, side: THREE.DoubleSide })
        );
        fill.position.z = 0.005;
        barGroup.add(bg, fill);
        barGroup.visible = false;
        group.add(barGroup);
        this.npcHpBars.set(npc.id, { barGroup, fill });
      }
    };

    const addContactShadow = (radius: number): void => {
      const disc = new THREE.Mesh(
        new THREE.PlaneGeometry(radius * 2, radius * 2),
        new THREE.MeshBasicMaterial({
          map: getContactShadowTexture(),
          transparent: true,
          depthWrite: false
        })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = 0.015;
      group.add(disc);
    };

    const addMonsterHumanoid = (opts: {
      scale?: number;
      skinColor: number;
      shirtColor: number;
      pantsColor: number;
      bootColor?: number;
      eyeColor?: number;
      robe?: boolean;
      bulky?: boolean;
    }): void => {
      const s = opts.scale ?? 1.0;
      const wScale = opts.bulky ? 1.2 : 1.0;
      const skinMat = new THREE.MeshStandardMaterial({ color: opts.skinColor, roughness: 0.78 });
      const shirtMat = new THREE.MeshStandardMaterial({ color: opts.shirtColor, roughness: 0.84 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: opts.pantsColor, roughness: 0.86 });
      const bootMat = new THREE.MeshStandardMaterial({
        color: opts.bootColor ?? 0x3b2a1c,
        roughness: 0.9
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: opts.eyeColor ?? 0x1c1815 });

      addContactShadow(0.48 * s * wScale);

      if (opts.robe) {
        const skirt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18 * s, 0.28 * s, 0.56 * s, 10),
          pantsMat
        );
        skirt.scale.set(wScale, 1, 0.82);
        skirt.position.y = 0.28 * s;
        skirt.castShadow = true;
        group.add(skirt);
      } else {
        const legGeo = new THREE.CylinderGeometry(0.08 * s * wScale, 0.065 * s * wScale, 0.42 * s, 8);
        const legL = new THREE.Mesh(legGeo, pantsMat);
        legL.position.set(-0.095 * s * wScale, 0.27 * s, 0);
        legL.castShadow = true;
        const legR = legL.clone();
        legR.position.x = 0.095 * s * wScale;
        const bootGeo = new THREE.CylinderGeometry(0.07 * s * wScale, 0.078 * s * wScale, 0.1 * s, 8);
        const bootL = new THREE.Mesh(bootGeo, bootMat);
        bootL.position.set(-0.095 * s * wScale, 0.05 * s, 0.015 * s);
        const bootR = bootL.clone();
        bootR.position.x = 0.095 * s * wScale;
        group.add(legL, legR, bootL, bootR);
      }

      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(0.23 * s * wScale, 0.18 * s * wScale, 0.54 * s, 8),
        shirtMat
      );
      torso.scale.set(1.08, 1, 0.72);
      torso.position.y = 0.76 * s;
      torso.castShadow = true;
      group.add(torso);

      const armGeo = new THREE.CylinderGeometry(0.062 * s * wScale, 0.048 * s * wScale, 0.42 * s, 7);
      const handGeo = new THREE.SphereGeometry(0.05 * s * wScale, 7, 6);
      const armL = new THREE.Mesh(armGeo, shirtMat);
      armL.position.set(-0.27 * s * wScale, 0.76 * s, 0);
      armL.rotation.z = 0.14;
      armL.castShadow = true;
      const armR = new THREE.Mesh(armGeo, shirtMat);
      armR.position.set(0.27 * s * wScale, 0.76 * s, 0);
      armR.rotation.z = -0.14;
      armR.castShadow = true;
      const handL = new THREE.Mesh(handGeo, skinMat);
      handL.position.set(-0.295 * s * wScale, 0.54 * s, 0);
      const handR = new THREE.Mesh(handGeo, skinMat);
      handR.position.set(0.295 * s * wScale, 0.54 * s, 0);
      group.add(armL, armR, handL, handR);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.165 * s, 12, 10), skinMat);
      head.scale.set(0.96, 1.06, 0.94);
      head.position.y = 1.2 * s;
      head.castShadow = true;
      const eyeGeo = new THREE.SphereGeometry(0.021 * s, 6, 6);
      const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
      eyeL.position.set(-0.058 * s, 1.21 * s, 0.145 * s);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.058 * s;
      group.add(head, eyeL, eyeR);
    };

    if (npc.kind === "crab") {
      const shellMat = new THREE.MeshStandardMaterial({ color: 0xc94a38, roughness: 0.55 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x8f2f22, roughness: 0.65 });
      addContactShadow(0.45);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 8), shellMat);
      body.scale.set(1.12, 0.48, 0.85);
      body.position.set(0, 0.18, 0);
      body.castShadow = true;
      const clawGeo = new THREE.SphereGeometry(0.11, 8, 6);
      const clawL = new THREE.Mesh(clawGeo, shellMat);
      clawL.scale.set(0.95, 0.72, 1.35);
      clawL.position.set(-0.32, 0.2, 0.24);
      clawL.castShadow = true;
      const clawR = clawL.clone();
      clawR.position.x = 0.32;
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x181818 });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
      eyeL.position.set(-0.09, 0.28, 0.2);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.09;
      group.add(body, clawL, clawR, eyeL, eyeR);
      for (const side of [-1, 1]) {
        for (const zOff of [-0.14, 0, 0.14]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.26, 6), darkMat);
          leg.position.set(side * 0.32, 0.11, zOff);
          leg.rotation.z = side * -1.05;
          group.add(leg);
        }
      }
      makeHitBox(0.75, 0.45);
      return group;
    }

    if (npc.kind === "imp") {
      addMonsterHumanoid({
        scale: 0.64,
        skinColor: 0xb82e2e,
        shirtColor: 0x9c2323,
        pantsColor: 0x7d1c1c,
        bootColor: 0x3b1b18,
        eyeColor: 0xffe066
      });
      const hornMat = new THREE.MeshStandardMaterial({ color: 0x3b2824, roughness: 0.8 });
      const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 6), hornMat);
      hornL.position.set(-0.075, 0.9, -0.01);
      hornL.rotation.z = 0.28;
      const hornR = hornL.clone();
      hornR.position.x = 0.075;
      hornR.rotation.z = -0.28;
      const tail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.012, 0.38, 6),
        new THREE.MeshStandardMaterial({ color: 0x9c2323, roughness: 0.8 })
      );
      tail.position.set(0, 0.32, -0.2);
      tail.rotation.x = -0.95;
      group.add(hornL, hornR, tail);
      makeHitBox(0.55, 1.0);
      return group;
    }

    if (npc.kind === "boar") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.92 });
      const tuskMat = new THREE.MeshStandardMaterial({ color: 0xede6d6, roughness: 0.65 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1714 });
      addContactShadow(0.52);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), furMat);
      body.scale.set(0.86, 0.72, 1.32);
      body.position.set(0, 0.38, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), furMat);
      head.scale.set(0.95, 0.88, 1.12);
      head.position.set(0, 0.43, 0.44);
      head.castShadow = true;
      const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 0.14, 8), furMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.38, 0.65);
      const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.15, 6), tuskMat);
      tuskL.position.set(-0.1, 0.36, 0.64);
      tuskL.rotation.x = 1.1;
      tuskL.rotation.z = 0.25;
      const tuskR = tuskL.clone();
      tuskR.position.x = 0.1;
      tuskR.rotation.z = -0.25;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      eyeL.position.set(-0.11, 0.49, 0.56);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.11;
      const legGeo = new THREE.CylinderGeometry(0.06, 0.048, 0.26, 7);
      for (const [lx, lz] of [
        [-0.17, 0.24],
        [0.17, 0.24],
        [-0.17, -0.24],
        [0.17, -0.24]
      ]) {
        const leg = new THREE.Mesh(legGeo, furMat);
        leg.position.set(lx, 0.13, lz);
        leg.castShadow = true;
        group.add(leg);
      }
      group.add(body, head, snout, tuskL, tuskR, eyeL, eyeR);
      makeHitBox(0.75, 0.75);
      return group;
    }

    if (npc.kind === "thug") {
      addMonsterHumanoid({
        skinColor: 0xdfb490,
        shirtColor: 0x524c44,
        pantsColor: 0x2d3238,
        bootColor: 0x26211d
      });
      // Bandana & shoulder strap for a distinct thug silhouette.
      const bandanaMat = new THREE.MeshStandardMaterial({ color: 0x6b322c, roughness: 0.85 });
      const bandana = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.178, 0.065, 10), bandanaMat);
      bandana.position.y = 1.29;
      const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.215, 0.06, 8), bandanaMat);
      strap.scale.set(1.06, 1, 0.75);
      strap.position.y = 0.78;
      group.add(bandana, strap);
      makeHitBox(0.72, 1.5);
      return group;
    }

    if (npc.kind === "cave_spider") {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b2f38, roughness: 0.7 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });
      addContactShadow(0.5);
      const abd = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), bodyMat);
      abd.scale.set(1.0, 0.78, 1.22);
      abd.position.set(0, 0.25, -0.2);
      abd.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bodyMat);
      head.scale.set(1.0, 0.78, 1.05);
      head.position.set(0, 0.22, 0.2);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), eyeMat);
      eyeL.position.set(-0.075, 0.26, 0.34);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.075;
      group.add(abd, head, eyeL, eyeR);
      for (const side of [-1, 1]) {
        for (const zOff of [-0.22, 0, 0.22]) {
          const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.28, 6), bodyMat);
          upper.position.set(side * 0.26, 0.22, zOff);
          upper.rotation.z = side * -0.9;
          const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.012, 0.26, 6), bodyMat);
          lower.position.set(side * 0.42, 0.11, zOff);
          lower.rotation.z = side * 0.25;
          group.add(upper, lower);
        }
      }
      makeHitBox(0.95, 0.65);
      return group;
    }

    if (npc.kind === "bandit") {
      addMonsterHumanoid({
        skinColor: 0xd9ad88,
        shirtColor: 0x6b2824,
        pantsColor: 0x2b2927,
        bootColor: 0x211d1a
      });
      // Rounded outlaw hood & face scarf.
      const hoodMat = new THREE.MeshStandardMaterial({ color: 0x2b2927, roughness: 0.9 });
      const hood = new THREE.Mesh(
        new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62),
        hoodMat
      );
      hood.position.set(0, 1.24, -0.01);
      hood.castShadow = true;
      const scarf = new THREE.Mesh(
        new THREE.CylinderGeometry(0.155, 0.165, 0.09, 10),
        hoodMat
      );
      scarf.position.set(0, 1.11, 0.01);
      group.add(hood, scarf);
      makeHitBox(0.75, 1.55);
      return group;
    }

    if (npc.kind === "dark_wizard") {
      addMonsterHumanoid({
        skinColor: 0xd2c4b4,
        shirtColor: 0x231d33,
        pantsColor: 0x1b1628,
        robe: true,
        eyeColor: 0xff6b8b
      });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x8f2d56, roughness: 0.85 });
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.045, 12), trimMat);
      brim.position.y = 1.35;
      brim.castShadow = true;
      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 12), trimMat);
      hat.position.y = 1.62;
      hat.castShadow = true;
      group.add(brim, hat);
      makeHitBox(0.75, 1.75);
      return group;
    }

    if (npc.kind === "bear") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.94 });
      const snoutMat = new THREE.MeshStandardMaterial({ color: 0x8c5e3a, roughness: 0.88 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1512 });
      addContactShadow(0.7);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), furMat);
      body.scale.set(0.92, 0.72, 1.32);
      body.position.set(0, 0.58, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), furMat);
      head.position.set(0, 0.74, 0.62);
      head.castShadow = true;
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), snoutMat);
      snout.scale.set(1.0, 0.78, 1.25);
      snout.position.set(0, 0.66, 0.86);
      const earGeo = new THREE.SphereGeometry(0.075, 7, 6);
      const earL = new THREE.Mesh(earGeo, furMat);
      earL.position.set(-0.19, 0.96, 0.56);
      const earR = earL.clone();
      earR.position.x = 0.19;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
      eyeL.position.set(-0.1, 0.8, 0.84);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      const legGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.44, 8);
      for (const [lx, lz] of [
        [-0.25, 0.34],
        [0.25, 0.34],
        [-0.25, -0.34],
        [0.25, -0.34]
      ]) {
        const leg = new THREE.Mesh(legGeo, furMat);
        leg.position.set(lx, 0.22, lz);
        leg.castShadow = true;
        group.add(leg);
      }
      group.add(body, head, snout, earL, earR, eyeL, eyeR);
      makeHitBox(1.05, 1.1);
      return group;
    }

    if (npc.kind === "hill_giant") {
      addMonsterHumanoid({
        scale: 1.48,
        bulky: true,
        skinColor: 0x9c8266,
        shirtColor: 0x8f755a,
        pantsColor: 0x523b26,
        bootColor: 0x3b2a1c
      });
      const club = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.075, 1.25, 8),
        new THREE.MeshStandardMaterial({ color: 0x523b26, roughness: 0.92 })
      );
      club.position.set(0.58, 1.18, 0.18);
      club.rotation.z = -0.25;
      club.castShadow = true;
      group.add(club);
      makeHitBox(1.25, 2.25);
      return group;
    }

    if (npc.kind === "wolf") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0x676e75, roughness: 0.9 });
      const bellyMat = new THREE.MeshStandardMaterial({ color: 0xbec3c7, roughness: 0.88 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
      addContactShadow(0.48);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), furMat);
      body.scale.set(0.82, 0.72, 1.75);
      body.position.set(0, 0.42, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), furMat);
      head.scale.set(0.92, 0.86, 1.18);
      head.position.set(0, 0.56, 0.44);
      head.castShadow = true;
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.24, 8), bellyMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.51, 0.66);
      const earGeo = new THREE.ConeGeometry(0.045, 0.12, 5);
      const earL = new THREE.Mesh(earGeo, furMat);
      earL.position.set(-0.1, 0.72, 0.38);
      const earR = earL.clone();
      earR.position.x = 0.1;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat);
      eyeL.position.set(-0.075, 0.6, 0.58);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.075;
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.42, 6), furMat);
      tail.position.set(0, 0.47, -0.52);
      tail.rotation.x = 1.05;
      const legGeo = new THREE.CylinderGeometry(0.052, 0.04, 0.32, 7);
      for (const [lx, lz] of [
        [-0.13, 0.26],
        [0.13, 0.26],
        [-0.13, -0.26],
        [0.13, -0.26]
      ]) {
        const leg = new THREE.Mesh(legGeo, furMat);
        leg.position.set(lx, 0.16, lz);
        leg.castShadow = true;
        group.add(leg);
      }
      group.add(body, head, snout, earL, earR, eyeL, eyeR, tail);
      makeHitBox(0.75, 0.85);
      return group;
    }

    if (npc.kind === "skeleton") {
      addMonsterHumanoid({
        skinColor: 0xe6dfd1,
        shirtColor: 0xd9d1c2,
        pantsColor: 0xc8bfad,
        bootColor: 0xb8af9d,
        eyeColor: 0x1d1a18
      });
      makeHitBox(0.7, 1.5);
      return group;
    }

    if (npc.kind === "malakor_the_undying") {
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x1b1526, roughness: 0.35, metalness: 0.65, flatShading: true });
      const robeMat = new THREE.MeshStandardMaterial({ color: 0x4a1630, roughness: 0.85 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xc24fff });
      addContactShadow(1.1);
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.9, 8), robeMat);
      cloak.position.y = 0.95;
      cloak.castShadow = true;
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.62, 0), armorMat);
      torso.scale.set(1.12, 1.15, 0.78);
      torso.position.y = 1.62;
      torso.castShadow = true;
      const pauldronGeo = new THREE.OctahedronGeometry(0.28, 0);
      const pL = new THREE.Mesh(pauldronGeo, armorMat);
      pL.position.set(-0.68, 2.02, 0);
      const pR = pL.clone();
      pR.position.x = 0.68;
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 0), armorMat);
      head.position.y = 2.42;
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.26, 6), glowMat);
      crown.position.y = 2.74;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), glowMat);
      eyeL.position.set(-0.12, 2.44, 0.26);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.75, 0.2), glowMat);
      blade.position.set(0.86, 1.68, 0.22);
      blade.rotation.z = -0.18;
      group.add(cloak, torso, pL, pR, head, crown, eyeL, eyeR, blade);
      makeHitBox(1.75, 3.0);
      return group;
    }

    if (npc.kind === "ruin_wraith") {
      const wraithMat = new THREE.MeshStandardMaterial({
        color: 0x7fd8d0,
        emissive: 0x1c6e68,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
        roughness: 0.3
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xe6ffff });
      addContactShadow(0.5);
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.35, 7), wraithMat);
      body.position.y = 0.92;
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), wraithMat);
      hood.position.y = 1.62;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 5, 5), eyeMat);
      eyeL.position.set(-0.08, 1.64, 0.2);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.08;
      group.add(body, hood, eyeL, eyeR);
      makeHitBox(0.9, 1.9);
      return group;
    }

    if (npc.kind === "cracked_sentinel" || npc.kind === "rune_golem") {
      const isRune = npc.kind === "rune_golem";
      const stoneColor = isRune ? 0x3b4452 : 0x6b6f6a;
      const accentColor = isRune ? 0x45d1ff : 0x9bd688;
      const bodyMat = new THREE.MeshStandardMaterial({ color: stoneColor, roughness: 0.85, flatShading: true });
      const runeMat = new THREE.MeshBasicMaterial({ color: accentColor });
      const scale = isRune ? 1.15 : 0.92;
      addContactShadow(0.75 * scale);
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.52 * scale, 0), bodyMat);
      torso.scale.set(1.1, 1.05, 0.82);
      torso.position.y = 1.18 * scale;
      torso.castShadow = true;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.16 * scale, 0), runeMat);
      core.position.set(0, 1.2 * scale, 0.44 * scale);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42 * scale, 0.36 * scale, 0.38 * scale), bodyMat);
      head.position.y = 1.85 * scale;
      head.castShadow = true;
      const armGeo = new THREE.BoxGeometry(0.26 * scale, 0.95 * scale, 0.28 * scale);
      const armL = new THREE.Mesh(armGeo, bodyMat);
      armL.position.set(-0.68 * scale, 1.15 * scale, 0);
      const armR = armL.clone();
      armR.position.x = 0.68 * scale;
      const legGeo = new THREE.BoxGeometry(0.26 * scale, 0.62 * scale, 0.28 * scale);
      const legL = new THREE.Mesh(legGeo, bodyMat);
      legL.position.set(-0.24 * scale, 0.31 * scale, 0);
      const legR = legL.clone();
      legR.position.x = 0.24 * scale;
      group.add(torso, core, head, armL, armR, legL, legR);
      makeHitBox(1.3 * scale, 2.2 * scale);
      return group;
    }

    if (
      npc.kind === "ruin_cultist" ||
      npc.kind === "bone_archer" ||
      npc.kind === "crypt_knight" ||
      npc.kind === "ash_warlock" ||
      npc.kind === "dread_warden" ||
      npc.kind === "blight_reaver"
    ) {
      const palette: Record<string, { skin: number; shirt: number; pants: number; scale: number; robe?: boolean; bulky?: boolean }> = {
        ruin_cultist: { skin: 0xd6bfa2, shirt: 0x3b1f3b, pants: 0x241626, scale: 0.96, robe: true },
        bone_archer: { skin: 0xe2dec9, shirt: 0x5c4c3a, pants: 0x3d352d, scale: 0.95 },
        crypt_knight: { skin: 0xb8c0be, shirt: 0x454e58, pants: 0x2b323a, scale: 1.08, bulky: true },
        ash_warlock: { skin: 0xc2a996, shirt: 0x6b281c, pants: 0x2e1714, scale: 1.02, robe: true },
        dread_warden: { skin: 0x9aa0a8, shirt: 0x252c36, pants: 0x1a1e26, scale: 1.18, bulky: true },
        blight_reaver: { skin: 0x8f8a96, shirt: 0x3d1c44, pants: 0x201024, scale: 1.24, bulky: true }
      };
      const cfg = palette[npc.kind];
      addMonsterHumanoid({
        skinColor: cfg.skin,
        shirtColor: cfg.shirt,
        pantsColor: cfg.pants,
        scale: cfg.scale,
        robe: cfg.robe,
        bulky: cfg.bulky
      });
      return group;
    }

    if (npc.kind === "obsidian_colossus") {
      const obsMat = new THREE.MeshStandardMaterial({ color: 0x1e1a24, roughness: 0.45, metalness: 0.35, flatShading: true });
      const magmaMat = new THREE.MeshBasicMaterial({ color: 0xff6a1a });
      addContactShadow(1.05);
      const legGeo = new THREE.DodecahedronGeometry(0.32, 0);
      const legL = new THREE.Mesh(legGeo, obsMat);
      legL.scale.set(0.95, 1.55, 0.95);
      legL.position.set(-0.36, 0.48, 0);
      legL.castShadow = true;
      const legR = legL.clone();
      legR.position.x = 0.36;
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8, 0), obsMat);
      torso.scale.set(1.12, 0.98, 0.82);
      torso.position.y = 1.52;
      torso.castShadow = true;
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), magmaMat);
      core.position.set(0, 1.52, 0.62);
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.38, 0), obsMat);
      head.position.y = 2.38;
      head.castShadow = true;
      const armGeo = new THREE.DodecahedronGeometry(0.3, 0);
      const armL = new THREE.Mesh(armGeo, obsMat);
      armL.scale.set(0.9, 2.2, 0.95);
      armL.position.set(-0.92, 1.42, 0);
      armL.castShadow = true;
      const armR = armL.clone();
      armR.position.x = 0.92;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), magmaMat);
      eyeL.position.set(-0.14, 2.42, 0.32);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.14;
      group.add(legL, legR, torso, core, head, armL, armR, eyeL, eyeR);
      makeHitBox(1.8, 2.9);
      return group;
    }

    if (npc.kind === "grimfang_alpha") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.9 });
      const maneMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.95 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2c2c });
      addContactShadow(0.92);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.46, 12, 8), furMat);
      body.scale.set(0.95, 0.82, 1.6);
      body.position.set(0, 0.68, 0);
      body.castShadow = true;
      const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.44, 0), maneMat);
      mane.scale.set(1.05, 0.95, 0.95);
      mane.position.set(0, 0.86, 0.44);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), furMat);
      head.scale.set(0.95, 0.88, 1.15);
      head.position.set(0, 0.88, 0.84);
      head.castShadow = true;
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 6), maneMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.8, 1.18);
      const earGeo = new THREE.ConeGeometry(0.09, 0.24, 5);
      const earL = new THREE.Mesh(earGeo, maneMat);
      earL.position.set(-0.18, 1.18, 0.78);
      const earR = earL.clone();
      earR.position.x = 0.18;
      const legGeo = new THREE.CylinderGeometry(0.1, 0.075, 0.56, 7);
      const legs = [
        [-0.24, 0.28, 0.46],
        [0.24, 0.28, 0.46],
        [-0.24, 0.28, -0.46],
        [0.24, 0.28, -0.46]
      ].map(([x, y, z]) => {
        const l = new THREE.Mesh(legGeo, furMat);
        l.position.set(x, y, z);
        l.castShadow = true;
        return l;
      });
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.55, 6), maneMat);
      tail.rotation.x = -Math.PI * 0.6;
      tail.position.set(0, 0.78, -0.82);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
      eyeL.position.set(-0.12, 0.94, 1.1);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;
      group.add(body, mane, head, snout, earL, earR, ...legs, tail, eyeL, eyeR);
      makeHitBox(1.5, 1.5);
      return group;
    }

    if (npc.kind === "field_mouse") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0x8b7e6d, roughness: 0.92 });
      const earMat = new THREE.MeshStandardMaterial({ color: 0xd9a0a0, roughness: 0.85 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
      addContactShadow(0.28);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.18, 9, 7), furMat);
      body.scale.set(0.85, 0.75, 1.35);
      body.position.set(0, 0.14, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), furMat);
      head.rotation.x = Math.PI / 2;
      head.position.set(0, 0.14, 0.28);
      const earL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), earMat);
      earL.scale.set(1, 1, 0.4);
      earL.position.set(-0.1, 0.24, 0.16);
      const earR = earL.clone();
      earR.position.x = 0.1;
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.01, 0.3, 5), earMat);
      tail.rotation.x = Math.PI * 0.48;
      tail.position.set(0, 0.1, -0.32);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.02, 5, 5), eyeMat);
      eyeL.position.set(-0.055, 0.17, 0.29);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.055;
      group.add(body, head, earL, earR, tail, eyeL, eyeR);
      makeHitBox(0.5, 0.45);
      return group;
    }

    if (npc.kind === "barn_fox") {
      const furMat = new THREE.MeshStandardMaterial({ color: 0xc85d22, roughness: 0.88 });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf2ece2, roughness: 0.88 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x2c201a, roughness: 0.92 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1512 });
      addContactShadow(0.45);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 7), furMat);
      body.scale.set(0.85, 0.72, 1.48);
      body.position.set(0, 0.36, 0);
      body.castShadow = true;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 9, 7), furMat);
      head.scale.set(0.92, 0.85, 1.15);
      head.position.set(0, 0.48, 0.38);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.2, 6), whiteMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, 0.44, 0.56);
      const earGeo = new THREE.ConeGeometry(0.055, 0.14, 5);
      const earL = new THREE.Mesh(earGeo, darkMat);
      earL.position.set(-0.1, 0.64, 0.34);
      const earR = earL.clone();
      earR.position.x = 0.1;
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), furMat);
      tail.scale.set(0.85, 0.85, 2.0);
      tail.position.set(0, 0.36, -0.48);
      const legGeo = new THREE.CylinderGeometry(0.045, 0.036, 0.28, 6);
      const legs = [
        [-0.12, 0.14, 0.24],
        [0.12, 0.14, 0.24],
        [-0.12, 0.14, -0.24],
        [0.12, 0.14, -0.24]
      ].map(([x, y, z]) => {
        const l = new THREE.Mesh(legGeo, darkMat);
        l.position.set(x, y, z);
        l.castShadow = true;
        return l;
      });
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 5), eyeMat);
      eyeL.position.set(-0.065, 0.51, 0.51);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.065;
      group.add(body, head, snout, earL, earR, tail, ...legs, eyeL, eyeR);
      makeHitBox(0.75, 0.78);
      return group;
    }

    if (npc.kind === "mud_slime") {
      const slimeMat = new THREE.MeshStandardMaterial({ color: 0x6e5b41, roughness: 0.28, metalness: 0.08 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x171412 });
      addContactShadow(0.46);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), slimeMat);
      body.scale.set(1.1, 0.78, 1.05);
      body.position.set(0, 0.24, 0);
      body.castShadow = true;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), slimeMat);
      dome.position.set(0, 0.44, 0);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eyeL.position.set(-0.1, 0.44, 0.22);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      group.add(body, dome, eyeL, eyeR);
      makeHitBox(0.8, 0.7);
      return group;
    }

    if (npc.kind === "dock_smuggler") {
      addContactShadow(0.5);
      addMonsterHumanoid({
        skinColor: 0xd9b391,
        shirtColor: 0x263a52,
        pantsColor: 0x2a2522,
        bootColor: 0x453121,
        eyeColor: 0x1a1512
      });
      makeHitBox(0.75, 1.65);
      return group;
    }

    if (npc.kind === "briar_archer") {
      addContactShadow(0.5);
      addMonsterHumanoid({
        skinColor: 0xd2ae8b,
        shirtColor: 0x2f5a32,
        pantsColor: 0x3b3126,
        bootColor: 0x3d2a1c,
        eyeColor: 0x181412
      });
      makeHitBox(0.75, 1.65);
      return group;
    }

    if (npc.kind === "mine_crawler") {
      const shellMat = new THREE.MeshStandardMaterial({ color: 0x4f433b, roughness: 0.55, metalness: 0.25, flatShading: true });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb33b });
      addContactShadow(0.56);
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), shellMat);
      body.scale.set(1.1, 0.6, 1.45);
      body.position.set(0, 0.28, 0);
      body.castShadow = true;
      const legGeo = new THREE.CylinderGeometry(0.035, 0.025, 0.44, 5);
      const legs: THREE.Mesh[] = [];
      for (const side of [-1, 1]) {
        for (const z of [-0.26, 0, 0.26]) {
          const leg = new THREE.Mesh(legGeo, shellMat);
          leg.position.set(side * 0.42, 0.16, z);
          leg.rotation.z = side * 0.72;
          legs.push(leg);
        }
      }
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat);
      eyeL.position.set(-0.12, 0.34, 0.44);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;
      group.add(body, ...legs, eyeL, eyeR);
      makeHitBox(0.95, 0.65);
      return group;
    }

    if (npc.kind === "swamp_leech") {
      const skinMat = new THREE.MeshStandardMaterial({ color: 0x355c52, roughness: 0.36, metalness: 0.05 });
      const finMat = new THREE.MeshStandardMaterial({ color: 0x243e38, roughness: 0.55 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xa6ff70 });
      addContactShadow(0.56);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.36, 11, 8), skinMat);
      body.scale.set(0.95, 1.15, 1.2);
      body.position.set(0, 0.56, 0);
      body.castShadow = true;
      const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 5), finMat);
      crest.position.set(0, 0.98, -0.1);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 7), skinMat);
      head.position.set(0, 0.92, 0.28);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eyeL.position.set(-0.1, 0.96, 0.48);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      group.add(body, crest, head, eyeL, eyeR);
      makeHitBox(0.95, 1.25);
      return group;
    }

    if (npc.kind === "ironback_troll") {
      addContactShadow(0.72);
      addMonsterHumanoid({
        scale: 1.28,
        bulky: true,
        skinColor: 0x5c7361,
        shirtColor: 0x4b5359,
        pantsColor: 0x3d483e,
        bootColor: 0x2f2d2a,
        eyeColor: 0xffd24d
      });
      makeHitBox(1.15, 2.2);
      return group;
    }

    if (npc.kind === "rock_golem") {
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.94, flatShading: true });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x3b4440, roughness: 0.96, flatShading: true });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffaa33 });
      addContactShadow(0.72);
      const legGeo = new THREE.DodecahedronGeometry(0.24, 0);
      const legL = new THREE.Mesh(legGeo, mossMat);
      legL.scale.set(0.9, 1.4, 0.9);
      legL.position.set(-0.24, 0.32, 0);
      legL.castShadow = true;
      const legR = legL.clone();
      legR.position.x = 0.24;
      const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), rockMat);
      torso.scale.set(1.08, 0.92, 0.78);
      torso.position.y = 1.02;
      torso.castShadow = true;
      const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 0), mossMat);
      head.position.y = 1.56;
      head.castShadow = true;
      const armGeo = new THREE.DodecahedronGeometry(0.22, 0);
      const armL = new THREE.Mesh(armGeo, rockMat);
      armL.scale.set(0.85, 2.0, 0.9);
      armL.position.set(-0.62, 0.94, 0);
      armL.castShadow = true;
      const armR = armL.clone();
      armR.position.x = 0.62;
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
      eyeL.position.set(-0.1, 1.58, 0.22);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.1;
      group.add(legL, legR, torso, head, armL, armR, eyeL, eyeR);
      makeHitBox(1.2, 1.9);
      return group;
    }

    if (npc.kind === "cow") {
      const hideMat = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.9 });
      const spotMat = new THREE.MeshStandardMaterial({ color: 0x4f3622, roughness: 0.9 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x2d241d, roughness: 0.92 });
      const snoutMat = new THREE.MeshStandardMaterial({ color: 0xd9a8a0, roughness: 0.8 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1512 });
      addContactShadow(0.66);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), hideMat);
      body.scale.set(0.92, 0.72, 1.38);
      body.position.set(0, 0.56, 0);
      body.castShadow = true;

      const patch = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 6), spotMat);
      patch.scale.set(1.16, 0.58, 0.95);
      patch.position.set(0, 0.64, -0.16);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), hideMat);
      head.scale.set(0.92, 0.88, 1.08);
      head.position.set(0, 0.72, 0.6);
      head.castShadow = true;

      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), snoutMat);
      snout.scale.set(1.15, 0.7, 0.78);
      snout.position.set(0, 0.64, 0.84);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), eyeMat);
      eyeL.position.set(-0.12, 0.78, 0.78);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.12;

      const legGeo = new THREE.CylinderGeometry(0.068, 0.055, 0.4, 7);
      for (const [lx, lz] of [
        [-0.22, 0.32],
        [0.22, 0.32],
        [-0.22, -0.32],
        [0.22, -0.32]
      ]) {
        const leg = new THREE.Mesh(legGeo, legMat);
        leg.position.set(lx, 0.2, lz);
        leg.castShadow = true;
        group.add(leg);
      }

      group.add(body, patch, head, snout, eyeL, eyeR);
      makeHitBox(0.9, 1.0);
      return group;
    }

    if (npc.kind === "chicken") {
      const white = new THREE.MeshStandardMaterial({ color: 0xf2f0e8, roughness: 0.88 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0xdca030, roughness: 0.85 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x181512 });
      addContactShadow(0.28);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), white);
      body.scale.set(0.92, 0.82, 1.12);
      body.position.y = 0.25;
      body.castShadow = true;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), white);
      head.position.set(0, 0.43, 0.14);
      head.castShadow = true;

      const comb = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.8 })
      );
      comb.scale.set(0.55, 1.1, 1.4);
      comb.position.set(0, 0.54, 0.15);

      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 6), legMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, 0.42, 0.27);

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeMat);
      eyeL.position.set(-0.06, 0.46, 0.22);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.06;

      const legGeo = new THREE.CylinderGeometry(0.016, 0.014, 0.12, 5);
      const legL = new THREE.Mesh(legGeo, legMat);
      legL.position.set(-0.06, 0.06, 0);
      const legR = legL.clone();
      legR.position.x = 0.06;

      group.add(body, head, comb, beak, eyeL, eyeR, legL, legR);
      makeHitBox(0.55, 0.65);
      return group;
    }

    if (npc.kind === "giant_rat") {
      const fur = new THREE.MeshStandardMaterial({ color: 0x70635a, roughness: 0.92 });
      const earMat = new THREE.MeshStandardMaterial({ color: 0xb88b8b, roughness: 0.85 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1512 });
      addContactShadow(0.36);

      const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), fur);
      body.scale.set(0.88, 0.65, 1.48);
      body.position.y = 0.17;
      body.castShadow = true;

      const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 8), fur);
      head.rotation.x = Math.PI / 2;
      head.position.set(0, 0.2, 0.34);

      const earGeo = new THREE.SphereGeometry(0.055, 6, 6);
      const earL = new THREE.Mesh(earGeo, earMat);
      earL.scale.set(0.6, 1.0, 1.0);
      earL.position.set(-0.09, 0.28, 0.24);
      const earR = earL.clone();
      earR.position.x = 0.09;

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeMat);
      eyeL.position.set(-0.06, 0.24, 0.34);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.06;

      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.012, 0.44, 6), earMat);
      tail.rotation.x = Math.PI / 2 - 0.15;
      tail.position.set(0, 0.14, -0.45);

      group.add(body, head, earL, earR, eyeL, eyeR, tail);
      makeHitBox(0.65, 0.48);
      return group;
    }

    // Humanoid NPCs: woodsman, blacksmith, miner, mage_trainer, shopkeeper, priest, fisher, banker, potter, guard, goblin.
    const isGoblin = npc.kind === "goblin";
    const scale = isGoblin ? 0.78 : 1.0;
    const palette: Record<
      | "woodsman"
      | "blacksmith"
      | "miner"
      | "mage_trainer"
      | "shopkeeper"
      | "priest"
      | "fisher"
      | "banker"
      | "potter"
      | "guard"
      | "sailor"
      | "rune_merchant"
      | "armorer"
      | "shieldsmith"
      | "axemaker"
      | "fletcher"
      | "swordsmith"
      | "innkeeper"
      | "king"
      | "librarian"
      | "citizen"
      | "goblin",
      { skin: number; shirt: number; pants: number; hat?: number }
    > = {
      woodsman: { skin: 0xe2b690, shirt: 0x3b6e3c, pants: 0x5c432a, hat: 0x6b4728 },
      blacksmith: { skin: 0xd9a882, shirt: 0x3e3530, pants: 0x2c2a29 },
      miner: { skin: 0xe5bb95, shirt: 0x456382, pants: 0x4b4642, hat: 0xd4a438 },
      mage_trainer: { skin: 0xe8c4a4, shirt: 0x3a2b78, pants: 0x291e59, hat: 0x4b35a6 },
      shopkeeper: { skin: 0xe6be9a, shirt: 0xb84c35, pants: 0x4a3b2c, hat: 0xd9a843 },
      priest: { skin: 0xebd0b4, shirt: 0xeae5d8, pants: 0x6a635a, hat: 0xd9b84a },
      fisher: { skin: 0xd9ad88, shirt: 0x3f6e8c, pants: 0x475058, hat: 0x82633e },
      banker: { skin: 0xe5c1a0, shirt: 0x3d485c, pants: 0x292f3b, hat: 0xc9a042 },
      potter: { skin: 0xe0b592, shirt: 0xa87650, pants: 0x594230 },
      guard: { skin: 0xdcb18c, shirt: 0x7b8088, pants: 0x464a52, hat: 0x9ca2ac },
      sailor: { skin: 0xdcb08a, shirt: 0x1d3f6b, pants: 0x232d3b, hat: 0x182538 },
      rune_merchant: { skin: 0xe6c3a4, shirt: 0x47308a, pants: 0x261a4f, hat: 0x6f42c1 },
      armorer: { skin: 0xd9a882, shirt: 0x5c646d, pants: 0x343a40, hat: 0xadb5bd },
      shieldsmith: { skin: 0xe0b692, shirt: 0x3b5c7a, pants: 0x2b3642, hat: 0xc9a248 },
      axemaker: { skin: 0xd8a680, shirt: 0x7a4228, pants: 0x3d2c20, hat: 0x523422 },
      fletcher: { skin: 0xe3bb98, shirt: 0x2f6b43, pants: 0x3d3326, hat: 0x1f4f2f },
      swordsmith: { skin: 0xdcae8a, shirt: 0x6e2c2c, pants: 0x2b2928, hat: 0x8b9198 },
      innkeeper: { skin: 0xe5be9c, shirt: 0x8c5a32, pants: 0x4a3525, hat: 0xd9b88c },
      king: { skin: 0xebcca8, shirt: 0x8f1d2c, pants: 0x2b2430, hat: 0xf2c94c },
      librarian: { skin: 0xe6c3a1, shirt: 0x522a6e, pants: 0x2d2438, hat: 0xd4b252 },
      citizen: { skin: 0xe0b996, shirt: 0x5a728a, pants: 0x47423c },
      goblin: { skin: 0x5f8f47, shirt: 0x6e4c2e, pants: 0x4f3822 }
    };
    const colors = palette[
      npc.kind as
        | "woodsman"
        | "blacksmith"
        | "miner"
        | "mage_trainer"
        | "shopkeeper"
        | "priest"
        | "fisher"
        | "banker"
        | "potter"
        | "guard"
        | "sailor"
        | "rune_merchant"
        | "armorer"
        | "shieldsmith"
        | "axemaker"
        | "fletcher"
        | "swordsmith"
        | "innkeeper"
        | "king"
        | "citizen"
        | "goblin"
    ];
    const skinMat = new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.78 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: colors.shirt, roughness: 0.82 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: colors.pants, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3f2d1d, roughness: 0.9 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1c1815 });

    // Grounded contact shadow.
    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95 * scale, 0.95 * scale),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.015;
    group.add(shadowDisc);

    // Tapered left & right legs with boots.
    const legGeo = new THREE.CylinderGeometry(0.08 * scale, 0.065 * scale, 0.42 * scale, 8);
    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.095 * scale, 0.27 * scale, 0);
    legL.castShadow = true;
    const legR = legL.clone();
    legR.position.x = 0.095 * scale;
    const bootGeo = new THREE.CylinderGeometry(0.07 * scale, 0.078 * scale, 0.1 * scale, 8);
    const bootL = new THREE.Mesh(bootGeo, bootMat);
    bootL.position.set(-0.095 * scale, 0.05 * scale, 0.015 * scale);
    const bootR = bootL.clone();
    bootR.position.x = 0.095 * scale;
    group.add(legL, legR, bootL, bootR);

    // Tapered octagonal torso (broader shoulders, narrower waist).
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23 * scale, 0.18 * scale, 0.54 * scale, 8),
      shirtMat
    );
    torso.scale.set(1.08, 1, 0.72);
    torso.position.y = 0.76 * scale;
    torso.castShadow = true;
    group.add(torso);

    // Relaxed arms with rounded shoulders & hands.
    const armGeo = new THREE.CylinderGeometry(0.06 * scale, 0.048 * scale, 0.42 * scale, 7);
    const handGeo = new THREE.SphereGeometry(0.05 * scale, 7, 6);
    const armL = new THREE.Mesh(armGeo, shirtMat);
    armL.position.set(-0.27 * scale, 0.76 * scale, 0);
    armL.rotation.z = 0.12;
    armL.castShadow = true;
    const armR = new THREE.Mesh(armGeo, shirtMat);
    armR.position.set(0.27 * scale, 0.76 * scale, 0);
    armR.rotation.z = -0.12;
    armR.castShadow = true;
    const handL = new THREE.Mesh(handGeo, skinMat);
    handL.position.set(-0.295 * scale, 0.54 * scale, 0);
    const handR = new THREE.Mesh(handGeo, skinMat);
    handR.position.set(0.295 * scale, 0.54 * scale, 0);
    group.add(armL, armR, handL, handR);

    // Rounded low-poly head with subtle eye dots.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165 * scale, 12, 10), skinMat);
    head.scale.set(0.96, 1.06, 0.94);
    head.position.y = 1.2 * scale;
    head.castShadow = true;
    const eyeGeo = new THREE.SphereGeometry(0.02 * scale, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.058 * scale, 1.21 * scale, 0.145 * scale);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.058 * scale;
    group.add(head, eyeL, eyeR);

    if (colors.hat !== undefined) {
      if (npc.kind === "mage_trainer") {
        const brim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.34, 0.05, 12),
          new THREE.MeshStandardMaterial({ color: colors.hat, roughness: 0.85 })
        );
        brim.position.y = 1.35;
        brim.castShadow = true;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.2, 0.48, 12),
          new THREE.MeshStandardMaterial({ color: colors.hat, roughness: 0.85 })
        );
        cone.position.y = 1.61;
        cone.castShadow = true;
        const staffRod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.03, 0.035, 1.45, 7),
          new THREE.MeshStandardMaterial({ color: 0x6e4724, roughness: 0.85 })
        );
        staffRod.position.set(0.34, 0.72, 0.1);
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 10, 8),
          new THREE.MeshBasicMaterial({ color: 0xa68cff })
        );
        orb.position.set(0.34, 1.48, 0.1);
        group.add(brim, cone, staffRod, orb);
      } else {
        const hat = new THREE.Mesh(
          new THREE.CylinderGeometry(0.165, 0.21, 0.13, 10),
          new THREE.MeshStandardMaterial({ color: colors.hat, roughness: 0.82 })
        );
        hat.position.y = 1.36 * scale;
        hat.scale.setScalar(scale);
        hat.castShadow = true;
        group.add(hat);
      }
    }

    makeHitBox(0.68, 1.55 * scale);
    return group;
  }

  private createObjectVisual(
    obj: WorldObjectState,
    elevation: number,
    fenceConnectSet?: Set<string>
  ): ObjectVisual {
    const group = new THREE.Group();
    group.position.set(obj.x, elevation, obj.z);

    if (
      obj.kind === "pine_tree" ||
      obj.kind === "oak_tree" ||
      obj.kind === "willow_tree" ||
      obj.kind === "cherry_tree" ||
      obj.kind === "maple_tree" ||
      obj.kind === "yew_tree"
    ) {
      const styleMap: Record<
        "pine_tree" | "oak_tree" | "willow_tree" | "cherry_tree" | "maple_tree" | "yew_tree",
        { trunk: number; leaf: number; trunkH: number; trunkR: number; shape: "cone" | "blob" | "willow" | "tall" }
      > = {
        pine_tree: { trunk: 0x6e4a2b, leaf: 0x2f6b32, trunkH: 1.5, trunkR: 0.16, shape: "cone" },
        oak_tree: { trunk: 0x5c3c24, leaf: 0x3b7d31, trunkH: 1.8, trunkR: 0.23, shape: "blob" },
        willow_tree: { trunk: 0x6b5839, leaf: 0x6f9641, trunkH: 1.7, trunkR: 0.2, shape: "willow" },
        cherry_tree: { trunk: 0x593a36, leaf: 0xeb98b8, trunkH: 1.65, trunkR: 0.18, shape: "blob" },
        maple_tree: { trunk: 0x5e3c23, leaf: 0xd1682c, trunkH: 1.85, trunkR: 0.21, shape: "blob" },
        yew_tree: { trunk: 0x453120, leaf: 0x1f4a24, trunkH: 2.15, trunkR: 0.27, shape: "tall" }
      };

      const style = styleMap[obj.kind];
      const barkPair = getSurfaceTextures("bark");
      const foliagePair = getSurfaceTextures("foliage");
      const trunkMat = new THREE.MeshStandardMaterial({
        color: style.trunk,
        map: barkPair.map,
        bumpMap: barkPair.bumpMap,
        bumpScale: 0.055,
        roughness: 0.94
      });
      const baseLeafColor = new THREE.Color(style.leaf);
      const makeLeafMat = (shadeOffset: number): THREE.MeshStandardMaterial =>
        new THREE.MeshStandardMaterial({
          color: baseLeafColor.clone().offsetHSL(0, 0, shadeOffset),
          map: foliagePair.map,
          bumpMap: foliagePair.bumpMap,
          bumpScale: 0.04,
          roughness: 0.88
        });
      const leafMat = makeLeafMat(0);
      const leafLightMat = makeLeafMat(0.05);
      const leafDarkMat = makeLeafMat(-0.045);

      // Deterministic subtle jitter so trees in forests do not look cloned.
      const seed = (obj.id * 2654435761) >>> 0;
      const rotJitter = ((seed % 360) / 180) * Math.PI;
      const leanX = (((seed >> 4) % 100) / 100 - 0.5) * 0.07;
      const leanZ = (((seed >> 11) % 100) / 100 - 0.5) * 0.07;

      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(style.trunkR * 1.0, style.trunkR * 1.42, 0.36, 8),
        trunkMat
      );
      stump.position.y = 0.18;
      stump.rotation.y = rotJitter;
      stump.castShadow = true;
      stump.receiveShadow = true;
      stump.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(stump);

      const canopy = new THREE.Group();
      canopy.rotation.set(leanX, rotJitter, leanZ);
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(style.trunkR * 0.72, style.trunkR * 1.25, style.trunkH, 8),
        trunkMat
      );
      trunk.position.y = style.trunkH / 2;
      trunk.castShadow = true;
      trunk.userData = { objectId: obj.id, objectKind: obj.kind };
      canopy.add(trunk);

      const addLobe = (
        radius: number,
        ox: number,
        oy: number,
        oz: number,
        sx: number,
        sy: number,
        sz: number,
        mat: THREE.MeshStandardMaterial
      ): void => {
        const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), mat);
        lobe.position.set(ox, oy, oz);
        lobe.scale.set(sx, sy, sz);
        lobe.castShadow = true;
        lobe.receiveShadow = true;
        lobe.userData = { objectId: obj.id, objectKind: obj.kind };
        canopy.add(lobe);
        this.objectMeshes.push(lobe);
      };

      if (style.shape === "cone") {
        // 3 drooping conical tiers for fuller conifer silhouettes.
        const tierSpecs = [
          { r: 0.96, h: 1.05, y: 1.4, mat: leafDarkMat, rot: 0.1 },
          { r: 0.74, h: 1.0, y: 2.02, mat: leafMat, rot: 0.55 },
          { r: 0.48, h: 0.9, y: 2.6, mat: leafLightMat, rot: 0.9 }
        ];
        this.objectMeshes.push(stump, trunk);
        for (const t of tierSpecs) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 9), t.mat);
          cone.position.y = t.y;
          cone.rotation.y = t.rot;
          cone.castShadow = true;
          cone.receiveShadow = true;
          cone.userData = { objectId: obj.id, objectKind: obj.kind };
          canopy.add(cone);
          this.objectMeshes.push(cone);
        }
      } else if (style.shape === "willow") {
        this.objectMeshes.push(stump, trunk);
        addLobe(0.88, 0, 2.05, 0, 1.2, 0.74, 1.2, leafMat);
        addLobe(0.62, 0.42, 1.92, 0.25, 1.0, 0.7, 1.0, leafLightMat);
        addLobe(0.58, -0.4, 1.9, -0.22, 1.0, 0.72, 1.0, leafDarkMat);
        const skirt = new THREE.Mesh(
          new THREE.CylinderGeometry(0.88, 1.06, 0.98, 10, 1, true),
          leafDarkMat
        );
        skirt.position.y = 1.44;
        skirt.material.side = THREE.DoubleSide;
        skirt.userData = { objectId: obj.id, objectKind: obj.kind };
        canopy.add(skirt);
        this.objectMeshes.push(skirt);
      } else if (style.shape === "tall") {
        this.objectMeshes.push(stump, trunk);
        addLobe(0.86, 0, 2.35, 0, 1.05, 1.15, 1.05, leafDarkMat);
        addLobe(0.65, 0.34, 2.8, 0.2, 1.0, 1.08, 0.95, leafMat);
        addLobe(0.58, -0.32, 2.65, -0.18, 1.0, 1.0, 1.0, leafLightMat);
      } else {
        this.objectMeshes.push(stump, trunk);
        const baseY = style.trunkH + 0.34;
        addLobe(0.74, 0, baseY + 0.12, 0, 1.08, 0.88, 1.06, leafMat);
        addLobe(0.56, 0.46, baseY - 0.08, 0.24, 1.02, 0.82, 0.96, leafLightMat);
        addLobe(0.54, -0.42, baseY - 0.06, -0.28, 0.98, 0.84, 1.04, leafDarkMat);
        addLobe(0.46, -0.1, baseY + 0.36, 0.32, 0.95, 0.82, 0.92, leafLightMat);
      }

      group.add(canopy);
      return { group, canopy, stump };
    }

    if (
      obj.kind === "copper_rock" ||
      obj.kind === "tin_rock" ||
      obj.kind === "iron_rock" ||
      obj.kind === "silver_rock" ||
      obj.kind === "coal_rock" ||
      obj.kind === "gold_rock" ||
      obj.kind === "clay_rock" ||
      obj.kind === "mithril_rock"
    ) {
      const veinColorMap: Record<
        | "copper_rock"
        | "tin_rock"
        | "iron_rock"
        | "silver_rock"
        | "coal_rock"
        | "gold_rock"
        | "clay_rock"
        | "mithril_rock",
        number
      > = {
        copper_rock: 0xc87542,
        tin_rock: 0xb8b2a6,
        iron_rock: 0x9c5e49,
        silver_rock: 0xe8f2ff,
        coal_rock: 0x202326,
        gold_rock: 0xe6b83c,
        clay_rock: 0xa8825a,
        mithril_rock: 0x4a73c9
      };

      const rockBaseColor =
        obj.kind === "clay_rock"
          ? 0x9c7b57
          : obj.kind === "silver_rock"
            ? 0x565f6e
            : 0x6f6c68;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.5, 0),
        new THREE.MeshStandardMaterial({ color: rockBaseColor, flatShading: true })
      );
      rock.scale.set(1.05, 0.78, 0.95);
      rock.position.y = 0.3;
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(rock);
      this.objectMeshes.push(rock);

      // Colored ore vein nuggets hidden automatically when the rock is depleted.
      const veins = new THREE.Group();
      const veinMat = new THREE.MeshStandardMaterial({
        color: veinColorMap[obj.kind],
        flatShading: true,
        roughness: obj.kind === "silver_rock" ? 0.2 : obj.kind === "tin_rock" ? 0.85 : 0.45,
        metalness: obj.kind === "silver_rock" ? 0.72 : obj.kind === "tin_rock" ? 0.05 : 0.25
      });
      const veinOffsets: readonly [number, number, number][] = [
        [0.24, 0.46, 0.2],
        [-0.22, 0.4, 0.26],
        [0.04, 0.56, -0.14],
        [-0.16, 0.32, -0.32]
      ];
      for (const [vx, vy, vz] of veinOffsets) {
        const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), veinMat);
        nugget.position.set(vx, vy, vz);
        nugget.castShadow = true;
        nugget.userData = { objectId: obj.id, objectKind: obj.kind };
        veins.add(nugget);
        this.objectMeshes.push(nugget);
      }

      group.add(veins);
      return { group, canopy: veins };
    }

    if (
      obj.kind === "shrimp_spot" ||
      obj.kind === "trout_spot" ||
      obj.kind === "salmon_spot" ||
      obj.kind === "lobster_spot" ||
      obj.kind === "shark_spot"
    ) {
      const spotColorMap: Record<
        "shrimp_spot" | "trout_spot" | "salmon_spot" | "lobster_spot" | "shark_spot",
        number
      > = {
        shrimp_spot: 0xdcf4ff,
        trout_spot: 0x9ce3d8,
        salmon_spot: 0xf7b2a6,
        lobster_spot: 0xe68470,
        shark_spot: 0x8fb8ff
      };

      const ringOuter = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.38, 16),
        new THREE.MeshBasicMaterial({
          color: spotColorMap[obj.kind],
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide
        })
      );
      ringOuter.rotation.x = -Math.PI / 2;
      ringOuter.position.y = 0.04;
      ringOuter.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(ringOuter);

      const ringInner = new THREE.Mesh(
        new THREE.RingGeometry(0.12, 0.19, 12),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide
        })
      );
      ringInner.rotation.x = -Math.PI / 2;
      ringInner.position.y = 0.05;
      ringInner.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(ringInner);

      const hitCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitCyl.position.y = 0.14;
      hitCyl.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(hitCyl);

      this.objectMeshes.push(ringOuter, ringInner, hitCyl);
      return { group, canopy: ringInner };
    }

    if (obj.kind === "furnace") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c5855, flatShading: true });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.85, 0.86), stoneMat);
      base.position.y = 0.425;
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(base);

      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.42), stoneMat);
      chimney.position.set(0, 1.18, -0.1);
      chimney.castShadow = true;
      chimney.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(chimney);

      const embers = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.34, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xff7b29 })
      );
      embers.position.set(0, 0.32, 0.42);
      embers.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(embers);

      const glow = new THREE.PointLight(0xff7722, 2.0, 5.5);
      glow.position.set(0, 0.5, 0.85);
      group.add(glow);

      this.objectMeshes.push(base, chimney, embers);
      return { group };
    }

    if (obj.kind === "altar") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0xbcb6aa, flatShading: true });
      const clothMat = new THREE.MeshStandardMaterial({ color: 0x3b6cb0, flatShading: true });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xe6be5c,
        metalness: 0.45,
        roughness: 0.35,
        flatShading: true
      });

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.66), stoneMat);
      base.position.y = 0.31;
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(base);

      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.64, 0.68), clothMat);
      runner.position.y = 0.32;
      runner.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(runner);

      const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.74), stoneMat);
      top.position.y = 0.65;
      top.castShadow = true;
      top.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(top);

      const chalice = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.2, 6), goldMat);
      chalice.position.y = 0.8;
      chalice.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(chalice);

      const aura = new THREE.PointLight(0x7ad7ff, 1.1, 4.0);
      aura.position.y = 1.05;
      group.add(aura);

      this.objectMeshes.push(base, runner, top, chalice);
      return { group };
    }

    if (obj.kind === "town_wall") {
      const ashlarPair = getSurfaceTextures("ashlar");
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0x9b968e,
        map: ashlarPair.map,
        bumpMap: ashlarPair.bumpMap,
        bumpScale: 0.055,
        roughness: 0.92
      });
      const plinthMat = new THREE.MeshStandardMaterial({
        color: 0x76726a,
        map: ashlarPair.map,
        bumpMap: ashlarPair.bumpMap,
        bumpScale: 0.04,
        roughness: 0.94
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x67625b,
        map: ashlarPair.map,
        roughness: 0.88
      });
      const hasN = fenceConnectSet?.has(`${obj.x},${obj.z - 1}`) ?? false;
      const hasS = fenceConnectSet?.has(`${obj.x},${obj.z + 1}`) ?? false;
      const hasW = fenceConnectSet?.has(`${obj.x - 1},${obj.z}`) ?? false;
      const hasE = fenceConnectSet?.has(`${obj.x + 1},${obj.z}`) ?? false;
      const hasAny = hasN || hasS || hasW || hasE;

      const addBox = (
        sx: number,
        sy: number,
        sz: number,
        ox: number,
        oy: number,
        oz: number,
        mat: THREE.MeshStandardMaterial
      ): void => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        mesh.position.set(ox, oy, oz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { objectId: obj.id, objectKind: obj.kind };
        group.add(mesh);
        this.objectMeshes.push(mesh);
      };

      // Corner / end stone pilaster
      addBox(0.28, 0.28, 0.28, 0, 0.14, 0, plinthMat);
      addBox(0.26, 1.12, 0.26, 0, 0.84, 0, stoneMat);
      addBox(0.32, 0.12, 0.32, 0, 1.44, 0, capMat);

      const addSegment = (sx: number, sz: number, ox: number, oz: number): void => {
        addBox(sx + 0.04, 0.28, sz + 0.04, ox, 0.14, oz, plinthMat);
        addBox(sx, 1.12, sz, ox, 0.84, oz, stoneMat);
        addBox(sx + 0.06, 0.12, sz + 0.06, ox, 1.44, oz, capMat);
      };

      if (hasN) addSegment(0.22, 0.52, 0, -0.26);
      if (hasS) addSegment(0.22, 0.52, 0, 0.26);
      if (hasW) addSegment(0.52, 0.22, -0.26, 0);
      if (hasE) addSegment(0.52, 0.22, 0.26, 0);
      if (!hasAny) {
        addSegment(0.22, 0.72, 0, 0);
      }
      return { group };
    }

    if (obj.kind === "timber_wall") {
      const plasterPair = getSurfaceTextures("plaster");
      const woodPair = getSurfaceTextures("wood");
      const ashlarPair = getSurfaceTextures("ashlar");
      const plasterMat = new THREE.MeshStandardMaterial({
        color: 0xe8dec8,
        map: plasterPair.map,
        bumpMap: plasterPair.bumpMap,
        bumpScale: 0.03,
        roughness: 0.94
      });
      const beamMat = new THREE.MeshStandardMaterial({
        color: 0x664226,
        map: woodPair.map,
        bumpMap: woodPair.bumpMap,
        bumpScale: 0.04,
        roughness: 0.9
      });
      const baseMat = new THREE.MeshStandardMaterial({
        color: 0x807c75,
        map: ashlarPair.map,
        bumpMap: ashlarPair.bumpMap,
        bumpScale: 0.045,
        roughness: 0.92
      });
      const hasN = fenceConnectSet?.has(`${obj.x},${obj.z - 1}`) ?? false;
      const hasS = fenceConnectSet?.has(`${obj.x},${obj.z + 1}`) ?? false;
      const hasW = fenceConnectSet?.has(`${obj.x - 1},${obj.z}`) ?? false;
      const hasE = fenceConnectSet?.has(`${obj.x + 1},${obj.z}`) ?? false;
      const hasAny = hasN || hasS || hasW || hasE;

      const addBox = (
        sx: number,
        sy: number,
        sz: number,
        ox: number,
        oy: number,
        oz: number,
        mat: THREE.MeshStandardMaterial
      ): void => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        mesh.position.set(ox, oy, oz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { objectId: obj.id, objectKind: obj.kind };
        group.add(mesh);
        this.objectMeshes.push(mesh);
      };

      // Corner / end timber post
      addBox(0.28, 0.3, 0.28, 0, 0.15, 0, baseMat);
      addBox(0.24, 1.08, 0.24, 0, 0.84, 0, beamMat);
      addBox(0.3, 0.12, 0.3, 0, 1.4, 0, beamMat);

      const addSegment = (sx: number, sz: number, ox: number, oz: number): void => {
        addBox(sx + 0.05, 0.3, sz + 0.05, ox, 0.15, oz, baseMat);
        addBox(sx, 0.96, sz, ox, 0.78, oz, plasterMat);
        addBox(sx + 0.06, 0.12, sz + 0.06, ox, 1.32, oz, beamMat);
      };

      if (hasN) addSegment(0.2, 0.52, 0, -0.26);
      if (hasS) addSegment(0.2, 0.52, 0, 0.26);
      if (hasW) addSegment(0.52, 0.2, -0.26, 0);
      if (hasE) addSegment(0.52, 0.2, 0.26, 0);
      if (!hasAny) {
        addSegment(0.2, 0.72, 0, 0);
      }
      return { group };
    }

    if (obj.kind === "range") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x736f68, flatShading: true });
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x2c3035,
        metalness: 0.65,
        roughness: 0.45,
        flatShading: true
      });
      const emberMat = new THREE.MeshStandardMaterial({
        color: 0xff6e24,
        emissive: 0xd94508,
        emissiveIntensity: 0.95
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd6b252,
        metalness: 0.75,
        roughness: 0.3
      });

      const addPart = (mesh: THREE.Mesh): void => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { objectId: obj.id, objectKind: obj.kind };
        group.add(mesh);
        this.objectMeshes.push(mesh);
      };

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.74, 0.68), stoneMat);
      body.position.y = 0.37;
      addPart(body);

      const top = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.72), ironMat);
      top.position.y = 0.76;
      addPart(top);

      // Glowing stove burners
      for (const bx of [-0.22, 0.22]) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.03, 12), emberMat);
        ring.position.set(bx, 0.81, 0.04);
        addPart(ring);
      }

      // Cast-iron oven door + ember window + brass handle
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.05), ironMat);
      door.position.set(0, 0.34, 0.345);
      addPart(door);

      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.03), emberMat);
      glow.position.set(0, 0.36, 0.365);
      addPart(glow);

      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.04, 0.05), brassMat);
      handle.position.set(0, 0.5, 0.38);
      addPart(handle);

      // Rear brick chimney flue
      const flue = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.24), stoneMat);
      flue.position.set(0, 1.15, -0.2);
      addPart(flue);

      return { group };
    }

    if (obj.kind === "carpet") {
      const crimsonMat = new THREE.MeshStandardMaterial({
        color: 0x8f1a22,
        roughness: 0.92,
        flatShading: true
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xd9b14a,
        metalness: 0.45,
        roughness: 0.45
      });
      const runner = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.03, 1.02), crimsonMat);
      runner.position.y = 0.068;
      runner.receiveShadow = true;
      group.add(runner);
      for (const sx of [-0.46, 0.46]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.032, 1.02), goldMat);
        trim.position.set(sx, 0.07, 0);
        group.add(trim);
      }
      return { group };
    }

    if (obj.kind === "dining_table") {
      const oakMat = new THREE.MeshStandardMaterial({ color: 0x6b4524, flatShading: true });
      const clothMat = new THREE.MeshStandardMaterial({ color: 0xf2ead6, flatShading: true });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xdab44f,
        metalness: 0.72,
        roughness: 0.3
      });
      // Slightly oversized tabletop joins seamlessly with adjacent dining_table tiles
      // to form one continuous Great Hall banquet table.
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 1.02), oakMat);
      top.position.y = 0.62;
      top.castShadow = true;
      top.receiveShadow = true;
      top.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(top);

      const runner = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.02, 1.02), clothMat);
      runner.position.y = 0.675;
      group.add(runner);

      for (const lx of [-0.36, 0.36]) {
        for (const lz of [-0.36, 0.36]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.58, 0.1), oakMat);
          leg.position.set(lx, 0.29, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }

      // Alternating brass goblets / trencher plates along the banquet table
      if ((obj.x + obj.z) % 2 === 0) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.025, 10), goldMat);
        plate.position.set(0, 0.695, -0.15);
        group.add(plate);
      } else {
        const goblet = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.03, 0.12, 8), goldMat);
        goblet.position.set(0.14, 0.74, 0.12);
        group.add(goblet);
      }

      this.objectMeshes.push(top);
      return { group };
    }

    if (obj.kind === "chair") {
      const oakMat = new THREE.MeshStandardMaterial({ color: 0x6b4524, flatShading: true });
      const cushionMat = new THREE.MeshStandardMaterial({ color: 0x8f1a22, flatShading: true });
      // Seat & crimson cushion
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), oakMat);
      seat.position.y = 0.34;
      seat.castShadow = true;
      seat.receiveShadow = true;
      group.add(seat);

      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.38), cushionMat);
      cushion.position.y = 0.38;
      group.add(cushion);

      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.18, 0.18]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.06), oakMat);
          leg.position.set(lx, 0.16, lz);
          leg.castShadow = true;
          group.add(leg);
        }
      }

      // Face the backrest outward away from the table (Dining Hall lx=8/11 & Library lx=26/29)
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.48, 0.46), oakMat);
      const localX = obj.x % 40;
      const isWestSide = localX <= 9 || localX === 26;
      back.position.set(isWestSide ? -0.2 : 0.2, 0.58, 0);
      back.castShadow = true;
      group.add(back);

      this.objectMeshes.push(seat);
      return { group };
    }

    if (obj.kind === "throne") {
      const oakMat = new THREE.MeshStandardMaterial({ color: 0x4f3018, flatShading: true });
      const velvetMat = new THREE.MeshStandardMaterial({
        color: 0x8f1a22,
        roughness: 0.85,
        flatShading: true
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xe3be53,
        metalness: 0.78,
        roughness: 0.25,
        flatShading: true
      });

      const dais = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 1.06), oakMat);
      dais.position.y = 0.08;
      dais.castShadow = true;
      dais.receiveShadow = true;
      dais.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(dais);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.38, 0.72), oakMat);
      base.position.set(0, 0.35, 0);
      base.castShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(base);

      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.58), velvetMat);
      seat.position.set(0, 0.57, 0.04);
      group.add(seat);

      const back = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.25, 0.16), oakMat);
      back.position.set(0, 1.12, -0.28);
      back.castShadow = true;
      group.add(back);

      const backVelvet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.02, 0.06), velvetMat);
      backVelvet.position.set(0, 1.1, -0.19);
      group.add(backVelvet);

      for (const sx of [-0.38, 0.38]) {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.62), oakMat);
        arm.position.set(sx, 0.68, 0);
        arm.castShadow = true;
        group.add(arm);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.64), goldMat);
        cap.position.set(sx, 0.82, 0);
        group.add(cap);
      }

      // Golden crown finial atop the royal throne
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.28, 6), goldMat);
      crown.position.set(0, 1.88, -0.28);
      crown.castShadow = true;
      group.add(crown);

      this.objectMeshes.push(dais, base, back);
      return { group };
    }

    if (obj.kind === "cupboard") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4524, flatShading: true });
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x875832, flatShading: true });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xdab44f,
        metalness: 0.75,
        roughness: 0.3
      });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.28, 0.54), woodMat);
      body.position.y = 0.64;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(body);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.09, 0.6), woodMat);
      cornice.position.y = 1.3;
      cornice.castShadow = true;
      group.add(cornice);

      for (const dx of [-0.2, 0.2]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.06, 0.04), doorMat);
        door.position.set(dx, 0.64, 0.28);
        group.add(door);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), brassMat);
        knob.position.set(dx > 0 ? 0.08 : -0.08, 0.64, 0.32);
        group.add(knob);
      }
      this.objectMeshes.push(body);
      return { group };
    }

    if (obj.kind === "shelf") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x734b28, flatShading: true });
      const clayMat = new THREE.MeshStandardMaterial({ color: 0xb8764a, flatShading: true });
      const jarMat = new THREE.MeshStandardMaterial({ color: 0xc9b489, flatShading: true });
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.18, 0.08), woodMat);
      back.position.set(0, 0.59, -0.2);
      back.castShadow = true;
      back.receiveShadow = true;
      back.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(back);

      for (const sx of [-0.4, 0.4]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.18, 0.42), woodMat);
        side.position.set(sx, 0.59, 0);
        side.castShadow = true;
        group.add(side);
      }
      for (const sy of [0.22, 0.6, 0.98]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.42), woodMat);
        plank.position.set(0, sy, 0);
        plank.castShadow = true;
        group.add(plank);
        // Pots & jars resting on each shelf
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.2, 8), clayMat);
        pot.position.set(-0.2, sy + 0.13, 0);
        group.add(pot);
        const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.22, 8), jarMat);
        jar.position.set(0.18, sy + 0.14, 0.02);
        group.add(jar);
      }
      this.objectMeshes.push(back);
      return { group };
    }

    if (obj.kind === "bookshelf") {
      const oakMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1f, flatShading: true });
      const bookMats = [
        new THREE.MeshStandardMaterial({ color: 0x8f2424, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x244675, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x2c633b, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x7a4a1f, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0x5b2c6f, flatShading: true }),
        new THREE.MeshStandardMaterial({ color: 0xc29b38, flatShading: true })
      ];
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.38, 0.1), oakMat);
      back.position.set(0, 0.69, -0.2);
      back.castShadow = true;
      back.receiveShadow = true;
      back.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(back);

      for (const sx of [-0.43, 0.43]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.38, 0.44), oakMat);
        side.position.set(sx, 0.69, 0);
        side.castShadow = true;
        group.add(side);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.48), oakMat);
      top.position.set(0, 1.38, 0);
      top.castShadow = true;
      group.add(top);

      for (let row = 0; row < 3; row++) {
        const sy = 0.22 + row * 0.38;
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.06, 0.42), oakMat);
        plank.position.set(0, sy, 0);
        group.add(plank);

        for (let b = 0; b < 6; b++) {
          const h = 0.2 + ((obj.x + row * 3 + b * 5) % 3) * 0.04;
          const mat = bookMats[(obj.x + obj.z + row * 2 + b) % bookMats.length];
          const book = new THREE.Mesh(new THREE.BoxGeometry(0.11, h, 0.26), mat);
          book.position.set(-0.31 + b * 0.125, sy + 0.03 + h / 2, 0.02);
          group.add(book);
        }
      }
      this.objectMeshes.push(back);
      return { group };
    }

    if (obj.kind === "armor_stand") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, flatShading: true });
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0xaab4be,
        metalness: 0.78,
        roughness: 0.28,
        flatShading: true
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: 0xd9b14a,
        metalness: 0.65,
        roughness: 0.32
      });
      const plumeMat = new THREE.MeshStandardMaterial({ color: 0x9e1f26, flatShading: true });

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.14, 0.56), woodMat);
      base.position.y = 0.07;
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(base);

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), woodMat);
      post.position.y = 0.6;
      group.add(post);

      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.24), steelMat);
      chest.position.y = 0.88;
      chest.castShadow = true;
      chest.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(chest);

      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.2), steelMat);
      legs.position.y = 0.46;
      legs.castShadow = true;
      group.add(legs);

      for (const sx of [-0.28, 0.28]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), steelMat);
        pauldron.position.set(sx, 1.04, 0);
        group.add(pauldron);
      }

      const helm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), steelMat);
      helm.position.y = 1.28;
      helm.castShadow = true;
      group.add(helm);

      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.04), trimMat);
      visor.position.set(0, 1.28, 0.12);
      group.add(visor);

      const plume = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.22), plumeMat);
      plume.position.set(0, 1.46, -0.02);
      group.add(plume);

      this.objectMeshes.push(base, chest);
      return { group };
    }

    if (obj.kind === "stairs_up" || obj.kind === "stairs_down") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7d7971, flatShading: true });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x262420, flatShading: true });
      const railMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, flatShading: true });
      const goingUp = obj.kind === "stairs_up";

      const addStairPart = (mesh: THREE.Mesh): void => {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { objectId: obj.id, objectKind: obj.kind };
        group.add(mesh);
        this.objectMeshes.push(mesh);
      };

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.92), goingUp ? stoneMat : darkMat);
      frame.position.y = 0.06;
      addStairPart(frame);

      for (let i = 0; i < 4; i++) {
        const h = goingUp ? 0.22 + i * 0.22 : 0.18;
        const y = goingUp ? h / 2 : 0.09;
        const step = new THREE.Mesh(new THREE.BoxGeometry(0.74, h, 0.2), stoneMat);
        step.position.set(0, y, -0.32 + i * 0.22);
        addStairPart(step);
      }

      for (const sx of [-0.42, 0.42]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), railMat);
        post.position.set(sx, 0.46, 0.36);
        addStairPart(post);
      }

      return { group };
    }

    if (obj.kind === "fence") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5330, flatShading: true });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.76, 0.14), woodMat);
      post.position.set(0, 0.38, 0);
      post.castShadow = true;
      post.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(post);
      this.objectMeshes.push(post);

      const hasN = fenceConnectSet?.has(`${obj.x},${obj.z - 1}`) ?? false;
      const hasS = fenceConnectSet?.has(`${obj.x},${obj.z + 1}`) ?? false;
      const hasW = fenceConnectSet?.has(`${obj.x - 1},${obj.z}`) ?? false;
      const hasE = fenceConnectSet?.has(`${obj.x + 1},${obj.z}`) ?? false;
      const hasAny = hasN || hasS || hasW || hasE;

      const addRail = (sx: number, sz: number, ox: number, oz: number): void => {
        for (const ry of [0.28, 0.56]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.09, sz), woodMat);
          rail.position.set(ox, ry, oz);
          rail.castShadow = true;
          rail.userData = { objectId: obj.id, objectKind: obj.kind };
          group.add(rail);
          this.objectMeshes.push(rail);
        }
      };

      if (hasN) addRail(0.08, 0.52, 0, -0.26);
      if (hasS) addRail(0.08, 0.52, 0, 0.26);
      if (hasW) addRail(0.52, 0.08, -0.26, 0);
      if (hasE) addRail(0.52, 0.08, 0.26, 0);
      if (!hasAny) {
        addRail(0.08, 0.72, 0, 0);
      }

      return { group };
    }

    if (obj.kind === "lantern") {
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x3a3e44,
        metalness: 0.45,
        roughness: 0.45,
        flatShading: true
      });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xffd275 });
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.15, 0.1), ironMat);
      post.position.y = 0.575;
      post.castShadow = true;
      post.userData = { objectId: obj.id, objectKind: obj.kind };
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.24), glowMat);
      lamp.position.y = 1.26;
      lamp.userData = { objectId: obj.id, objectKind: obj.kind };
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.32), ironMat);
      cap.position.y = 1.43;
      cap.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(post, lamp, cap);
      this.objectMeshes.push(post, lamp, cap);
      return { group };
    }

    if (obj.kind === "grain_mill") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x87837c, flatShading: true });
      const wallMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc7, flatShading: true });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x8f4732, flatShading: true });
      const sailMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, flatShading: true });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, flatShading: true });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.0, 0.9, 8), stoneMat);
      base.position.y = 0.45;
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.86, 2.3, 8), wallMat);
      tower.position.y = 2.05;
      tower.castShadow = true;
      tower.userData = { objectId: obj.id, objectKind: obj.kind };

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.95, 8), roofMat);
      cap.position.y = 3.65;
      cap.castShadow = true;
      cap.userData = { objectId: obj.id, objectKind: obj.kind };

      // Windmill sail rotor group facing south (+Z) — rotated smoothly in the render loop
      const rotor = new THREE.Group();
      rotor.position.set(0, 2.75, 0.9);

      const hub = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.3), woodMat);
      hub.position.set(0, 0, -0.12);
      hub.userData = { objectId: obj.id, objectKind: obj.kind };

      const bladeV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.06), woodMat);
      bladeV.userData = { objectId: obj.id, objectKind: obj.kind };
      const bladeH = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.06), woodMat);
      bladeH.userData = { objectId: obj.id, objectKind: obj.kind };

      const sail1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.95, 0.04), sailMat);
      sail1.position.set(0.16, 0.8, 0.02);
      const sail2 = sail1.clone();
      sail2.position.set(-0.16, -0.8, 0.02);
      const sail3 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.32, 0.04), sailMat);
      sail3.position.set(0.8, 0.15, 0.02);
      const sail4 = sail3.clone();
      sail4.position.set(-0.8, -0.15, 0.02);

      rotor.add(hub, bladeV, bladeH, sail1, sail2, sail3, sail4);
      this.windmillRotors.push(rotor);

      group.add(base, tower, cap, rotor);
      this.objectMeshes.push(base, tower, cap, hub, bladeV, bladeH);
      return { group };
    }

    if (obj.kind === "rail_track") {
      const tieMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, flatShading: true });
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x7c858e,
        metalness: 0.65,
        roughness: 0.4,
        flatShading: true
      });
      for (const tx of [-0.32, 0, 0.32]) {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.72), tieMat);
        tie.position.set(tx, 0.02, 0);
        tie.receiveShadow = true;
        group.add(tie);
      }
      for (const rz of [-0.22, 0.22]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.06, 0.06), railMat);
        rail.position.set(0, 0.05, rz);
        rail.receiveShadow = true;
        group.add(rail);
      }
      return { group };
    }

    if (obj.kind === "mine_cart") {
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x4b5158,
        metalness: 0.6,
        roughness: 0.5,
        flatShading: true
      });
      const oreMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, flatShading: true });
      const glintMat = new THREE.MeshStandardMaterial({
        color: 0x4d7ec7,
        emissive: 0x162b4d,
        flatShading: true
      });
      const tub = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.54), ironMat);
      tub.position.y = 0.38;
      tub.castShadow = true;
      tub.receiveShadow = true;
      group.add(tub);

      const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), oreMat);
      ore.scale.set(1.2, 0.65, 0.9);
      ore.position.set(0, 0.6, 0);
      group.add(ore);

      const glint = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), glintMat);
      glint.position.set(0.14, 0.67, 0.06);
      group.add(glint);

      const wheelGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10);
      for (const wx of [-0.24, 0.24]) {
        for (const wz of [-0.27, 0.27]) {
          const wheel = new THREE.Mesh(wheelGeo, ironMat);
          wheel.rotation.x = Math.PI / 2;
          wheel.position.set(wx, 0.1, wz);
          group.add(wheel);
        }
      }
      return { group };
    }

    if (obj.kind === "hay_bale") {
      const hayMat = new THREE.MeshStandardMaterial({ color: 0xd4a93f, flatShading: true });
      const twineMat = new THREE.MeshStandardMaterial({ color: 0x6b4722, flatShading: true });
      const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.72, 10), hayMat);
      bale.rotation.z = Math.PI / 2;
      bale.position.y = 0.32;
      bale.castShadow = true;
      bale.receiveShadow = true;
      group.add(bale);
      for (const sx of [-0.2, 0.2]) {
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.04, 10), twineMat);
        band.rotation.z = Math.PI / 2;
        band.position.set(sx, 0.32, 0);
        group.add(band);
      }
      return { group };
    }

    if (obj.kind === "crate") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6e3b, flatShading: true });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0x6b4726, flatShading: true });
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.56, 0.62), woodMat);
      box.position.y = 0.28;
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.66), trimMat);
      topTrim.position.y = 0.54;
      group.add(topTrim);
      const botTrim = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.66), trimMat);
      botTrim.position.y = 0.04;
      group.add(botTrim);
      return { group };
    }

    if (obj.kind === "barrel") {
      const oakMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2b, flatShading: true });
      const hoopMat = new THREE.MeshStandardMaterial({
        color: 0x3a3f45,
        metalness: 0.6,
        roughness: 0.5,
        flatShading: true
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.62, 10), oakMat);
      body.position.y = 0.31;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
      for (const hy of [0.14, 0.48]) {
        const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.05, 10), hoopMat);
        hoop.position.y = hy;
        group.add(hoop);
      }
      return { group };
    }

    if (obj.kind === "market_stall") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2a, flatShading: true });
      const clothRed = new THREE.MeshStandardMaterial({ color: 0xb2322d, flatShading: true });
      const clothCream = new THREE.MeshStandardMaterial({ color: 0xf2e4c4, flatShading: true });
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.48, 0.72), woodMat);
      counter.position.y = 0.24;
      counter.castShadow = true;
      counter.receiveShadow = true;
      group.add(counter);

      for (const px of [-0.42, 0.42]) {
        for (const pz of [-0.3, 0.3]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), woodMat);
          post.position.set(px, 0.525, pz);
          post.castShadow = true;
          group.add(post);
        }
      }

      for (let i = 0; i < 4; i++) {
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.06, 0.88),
          i % 2 === 0 ? clothRed : clothCream
        );
        stripe.position.set(-0.39 + i * 0.26, 1.08, 0);
        stripe.rotation.x = 0.14;
        stripe.castShadow = true;
        group.add(stripe);
      }
      return { group };
    }

    if (obj.kind === "ship") {
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, flatShading: true });
      const deckMat = new THREE.MeshStandardMaterial({ color: 0x8f6239, flatShading: true });
      const mastMat = new THREE.MeshStandardMaterial({ color: 0x472d19, flatShading: true });
      const sailMat = new THREE.MeshStandardMaterial({ color: 0xf4ecd6, flatShading: true });
      const flagMat = new THREE.MeshStandardMaterial({ color: 0xb02a2a, flatShading: true });

      const shipPivot = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 1.45), hullMat);
      hull.position.y = 0.28;
      hull.castShadow = true;
      hull.receiveShadow = true;
      hull.userData = { objectId: obj.id, objectKind: obj.kind };

      const bow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.3, 4), hullMat);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI / 4;
      bow.scale.set(0.55, 1, 0.85);
      bow.position.set(2.15, 0.34, 0);
      bow.castShadow = true;

      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.12, 1.25), deckMat);
      deck.position.y = 0.68;
      deck.receiveShadow = true;

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 1.18), deckMat);
      cabin.position.set(-1.05, 0.98, 0);
      cabin.castShadow = true;

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.1, 6), mastMat);
      mast.position.set(0.25, 2.15, 0);
      mast.castShadow = true;

      const yard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 2.1), mastMat);
      yard.position.set(0.32, 2.85, 0);

      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.6, 1.9), sailMat);
      sail.position.set(0.42, 2.05, 0);
      sail.castShadow = true;

      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.06), flagMat);
      flag.position.set(-0.08, 3.6, 0);

      shipPivot.add(hull, bow, deck, cabin, mast, yard, sail, flag);
      group.add(shipPivot);
      this.bobbingShips.push({ group: shipPivot, baseY: 0, phase: obj.id * 1.17 });
      this.objectMeshes.push(hull, cabin);
      return { group };
    }

    if (obj.kind === "wheat") {
      const canopy = new THREE.Group();
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0xd9b44a, flatShading: true });
      const tipMat = new THREE.MeshStandardMaterial({ color: 0xf5dc82, flatShading: true });
      const offsets: readonly [number, number][] = [
        [-0.22, -0.18],
        [0.18, -0.22],
        [0, 0],
        [-0.18, 0.22],
        [0.24, 0.16]
      ];
      for (const [ox, oz] of offsets) {
        const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), stalkMat);
        stalk.position.set(ox, 0.31, oz);
        stalk.castShadow = true;
        stalk.userData = { objectId: obj.id, objectKind: obj.kind };
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.24, 0.13), tipMat);
        head.position.set(ox, 0.68, oz);
        head.userData = { objectId: obj.id, objectKind: obj.kind };
        canopy.add(stalk, head);
        this.objectMeshes.push(stalk, head);
      }
      group.add(canopy);
      return { group, canopy };
    }

    if (obj.kind === "well") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x87837c, flatShading: true });
      const waterMat = new THREE.MeshStandardMaterial({
        color: 0x2e7fc2,
        roughness: 0.2,
        flatShading: true
      });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x6e4724, flatShading: true });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x9c4b34, flatShading: true });

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.58, 10), stoneMat);
      base.position.y = 0.29;
      base.castShadow = true;
      base.receiveShadow = true;
      base.userData = { objectId: obj.id, objectKind: obj.kind };

      const water = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 10), waterMat);
      water.position.y = 0.56;
      water.userData = { objectId: obj.id, objectKind: obj.kind };

      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), woodMat);
      postL.position.set(-0.36, 0.85, 0);
      postL.castShadow = true;
      postL.userData = { objectId: obj.id, objectKind: obj.kind };
      const postR = postL.clone();
      postR.position.x = 0.36;
      postR.userData = { objectId: obj.id, objectKind: obj.kind };

      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.42, 4), roofMat);
      roof.position.y = 1.48;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      roof.userData = { objectId: obj.id, objectKind: obj.kind };

      group.add(base, water, postL, postR, roof);
      this.objectMeshes.push(base, water, postL, postR, roof);
      return { group };
    }

    if (obj.kind === "chest") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d4e26, flatShading: true });
      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x5c6066,
        metalness: 0.4,
        roughness: 0.45,
        flatShading: true
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd9a843,
        metalness: 0.55,
        roughness: 0.35,
        flatShading: true
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.38, 0.52), woodMat);
      body.position.y = 0.19;
      body.castShadow = true;
      body.receiveShadow = true;
      body.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(body);

      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.54), woodMat);
      lid.position.y = 0.44;
      lid.castShadow = true;
      lid.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(lid);

      const bandL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.54, 0.56), ironMat);
      bandL.position.set(-0.26, 0.27, 0);
      bandL.userData = { objectId: obj.id, objectKind: obj.kind };
      const bandR = bandL.clone();
      bandR.position.x = 0.26;
      bandR.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(bandL, bandR);

      const latch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.06), brassMat);
      latch.position.set(0, 0.34, 0.28);
      latch.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(latch);

      this.objectMeshes.push(body, lid, bandL, bandR, latch);
      return { group };
    }

    if (obj.kind === "bank_booth") {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8f8a82, flatShading: true });
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c24, flatShading: true });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd9a843,
        metalness: 0.5,
        roughness: 0.35,
        flatShading: true
      });

      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.58, 0.62), stoneMat);
      counter.position.y = 0.29;
      counter.castShadow = true;
      counter.receiveShadow = true;
      counter.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(counter);

      const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.09, 0.68), woodMat);
      deskTop.position.y = 0.62;
      deskTop.castShadow = true;
      deskTop.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(deskTop);

      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.08), brassMat);
      postL.position.set(-0.36, 0.86, 0.18);
      postL.userData = { objectId: obj.id, objectKind: obj.kind };
      const postR = postL.clone();
      postR.position.x = 0.36;
      postR.userData = { objectId: obj.id, objectKind: obj.kind };
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.06, 0.06), brassMat);
      rail.position.set(0, 1.06, 0.18);
      rail.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(postL, postR, rail);

      this.objectMeshes.push(counter, deskTop, postL, postR, rail);
      return { group };
    }

    if (obj.kind === "potter_wheel") {
      const woodMat = new THREE.MeshStandardMaterial({ color: 0x7d5330, flatShading: true });
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x969188, flatShading: true });
      const clayMat = new THREE.MeshStandardMaterial({ color: 0xa8825a, flatShading: true });

      const table = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.76), woodMat);
      table.position.y = 0.27;
      table.castShadow = true;
      table.receiveShadow = true;
      table.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(table);

      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.08, 12), stoneMat);
      wheel.position.y = 0.58;
      wheel.castShadow = true;
      wheel.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(wheel);

      const potBlob = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 8), clayMat);
      potBlob.position.y = 0.7;
      potBlob.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(potBlob);

      this.objectMeshes.push(table, wheel, potBlob);
      return { group };
    }

    if (obj.kind === "anvil") {
      const stump = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.32, 0.42, 7),
        new THREE.MeshStandardMaterial({ color: 0x6b4728, flatShading: true })
      );
      stump.position.y = 0.21;
      stump.castShadow = true;
      stump.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(stump);

      const ironMat = new THREE.MeshStandardMaterial({
        color: 0x3b4046,
        flatShading: true,
        metalness: 0.45,
        roughness: 0.45
      });
      const waist = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), ironMat);
      waist.position.y = 0.52;
      waist.castShadow = true;
      waist.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(waist);

      const top = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.26), ironMat);
      top.position.y = 0.66;
      top.castShadow = true;
      top.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(top);

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), ironMat);
      horn.rotation.z = -Math.PI / 2;
      horn.position.set(0.42, 0.65, 0);
      horn.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(horn);

      this.objectMeshes.push(stump, waist, top, horn);
      return { group };
    }

    if (obj.kind === "rock") {
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.48, 0),
        new THREE.MeshStandardMaterial({ color: 0x7a7a78, flatShading: true })
      );
      rock.scale.set(1, 0.72, 0.9);
      rock.position.y = 0.28;
      rock.castShadow = true;
      rock.receiveShadow = true;
      rock.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(rock);
      this.objectMeshes.push(rock);
      return { group };
    }

    // Campfire landmark.
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x666666, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), stoneMat);
      pebble.position.set(Math.cos(angle) * 0.34, 0.08, Math.sin(angle) * 0.34);
      pebble.userData = { objectId: obj.id, objectKind: obj.kind };
      group.add(pebble);
      this.objectMeshes.push(pebble);
    }
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.65, 5),
      new THREE.MeshBasicMaterial({ color: 0xff922b })
    );
    flame.position.y = 0.36;
    flame.userData = { objectId: obj.id, objectKind: obj.kind };
    group.add(flame);

    const fireLight = new THREE.PointLight(0xff8c2b, 2.2, 6.5);
    fireLight.position.y = 0.8;
    group.add(fireLight);
    this.objectMeshes.push(flame);

    return { group };
  }

  private buildPlayerMesh(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8be98, flatShading: true });

    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.9 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1714 });

    // Grounded soft contact shadow under the player.
    const playerShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 1.05),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    playerShadow.rotation.x = -Math.PI / 2;
    playerShadow.position.y = 0.015;
    this.playerGroup.add(playerShadow);

    // Articulated tapered left & right leg pivots with rounded boots.
    const legGeo = new THREE.CylinderGeometry(0.088, 0.068, 0.42, 8);
    const bootGeo = new THREE.CylinderGeometry(0.075, 0.084, 0.12, 8);
    this.playerLegLeft.position.set(-0.1, 0.52, 0);
    const legL = new THREE.Mesh(legGeo, this.playerLegsMat);
    legL.position.y = -0.21;
    legL.castShadow = true;
    const bootL = new THREE.Mesh(bootGeo, bootMat);
    bootL.position.set(0, -0.46, 0.02);
    bootL.castShadow = true;
    this.playerLegLeft.add(legL, bootL);

    this.playerLegRight.position.set(0.1, 0.52, 0);
    const legR = new THREE.Mesh(legGeo, this.playerLegsMat);
    legR.position.y = -0.21;
    legR.castShadow = true;
    const bootR = new THREE.Mesh(bootGeo, bootMat);
    bootR.position.set(0, -0.46, 0.02);
    bootR.castShadow = true;
    this.playerLegRight.add(legR, bootR);
    this.playerGroup.add(this.playerLegLeft, this.playerLegRight);

    // Platelegs belt & knee trim (visible when legs armor is equipped).
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.22, 0.08, 10),
      this.playerLegsAccentMat
    );
    belt.scale.set(1.06, 1, 0.72);
    belt.position.y = 0.52;
    belt.castShadow = true;
    this.playerLegsTrimGroup.add(belt);
    const kneeL = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 8, 6),
      this.playerLegsAccentMat
    );
    kneeL.scale.set(1, 0.85, 0.65);
    kneeL.position.set(-0.1, 0.25, 0.085);
    const kneeR = kneeL.clone();
    kneeR.position.x = 0.1;
    this.playerLegsTrimGroup.add(kneeL, kneeR);
    this.playerLegsTrimGroup.visible = false;
    this.playerGroup.add(this.playerLegsTrimGroup);

    // Broad-shouldered tapered octagonal torso.
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.245, 0.19, 0.56, 8),
      this.playerTorsoMat
    );
    torso.scale.set(1.08, 1, 0.72);
    torso.position.y = 0.79;
    torso.castShadow = true;
    this.playerGroup.add(torso);

    // Rounded domed pauldrons & chest trim (visible when chest armor is equipped).
    const pauldronGeo = new THREE.SphereGeometry(0.125, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.65);
    const pauldronL = new THREE.Mesh(pauldronGeo, this.playerTorsoMat);
    pauldronL.position.set(-0.275, 0.99, 0);
    pauldronL.rotation.z = 0.35;
    pauldronL.castShadow = true;
    const pauldronR = new THREE.Mesh(pauldronGeo, this.playerTorsoMat);
    pauldronR.position.set(0.275, 0.99, 0);
    pauldronR.rotation.z = -0.35;
    pauldronR.castShadow = true;
    const chestBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.235, 0.228, 0.07, 8),
      this.playerChestAccentMat
    );
    chestBand.scale.set(1.1, 1, 0.75);
    chestBand.position.set(0, 0.87, 0);
    const chestStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.44, 0.05),
      this.playerChestAccentMat
    );
    chestStripe.position.set(0, 0.79, 0.165);
    this.playerChestArmorGroup.add(pauldronL, pauldronR, chestStripe, chestBand);
    this.playerChestArmorGroup.visible = false;
    this.playerGroup.add(this.playerChestArmorGroup);

    // Rounded low-poly head with subtle eye dots.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 12, 10), skinMat);
    head.scale.set(0.96, 1.06, 0.94);
    head.position.y = 1.24;
    head.castShadow = true;
    const eyeGeo = new THREE.SphereGeometry(0.021, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.06, 1.25, 0.155);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;
    this.playerGroup.add(head, eyeL, eyeR);

    // Rounded helmet shell, visor slit, brow band, and crest (visible when head armor is equipped).
    const helmShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.195, 0.205, 0.24, 12),
      this.playerHelmetMainMat
    );
    helmShell.position.y = 1.26;
    helmShell.castShadow = true;
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.196, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
      this.playerHelmetMainMat
    );
    helmDome.position.y = 1.36;
    helmDome.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.055, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.7 })
    );
    visor.position.set(0, 1.27, 0.185);
    const brow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.045, 12),
      this.playerHelmetAccentMat
    );
    brow.position.set(0, 1.34, 0);
    const crest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.03, 0.24, 6),
      this.playerHelmetAccentMat
    );
    crest.rotation.x = Math.PI / 2;
    crest.position.set(0, 1.5, -0.02);
    crest.castShadow = true;
    this.playerHelmetGroup.add(helmShell, helmDome, visor, brow, crest);
    this.playerHelmetGroup.visible = false;
    this.playerGroup.add(this.playerHelmetGroup);

    // Cloak / cape hanging behind the torso.
    const capeBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.72, 0.05),
      this.playerCapeMainMat
    );
    capeBody.position.set(0, 0.68, -0.18);
    capeBody.rotation.x = 0.12;
    capeBody.castShadow = true;
    const capeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.08, 0.08),
      this.playerCapeAccentMat
    );
    capeTrim.position.set(0, 1.03, -0.14);
    const clasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.07, 0.05),
      this.playerCapeAccentMat
    );
    clasp.position.set(0, 1.01, 0.155);
    this.playerCapeGroup.add(capeBody, capeTrim, clasp);
    this.playerCapeGroup.visible = false;
    this.playerGroup.add(this.playerCapeGroup);

    // Necklace / amulet resting on the upper chest.
    const cord = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.04, 0.04),
      this.playerNecklaceAccentMat
    );
    cord.position.set(0, 1.03, 0.155);
    const pendant = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.065, 0),
      this.playerNecklaceMainMat
    );
    pendant.position.set(0, 0.94, 0.17);
    pendant.scale.set(0.9, 1.2, 0.55);
    this.playerNecklaceGroup.add(cord, pendant);
    this.playerNecklaceGroup.visible = false;
    this.playerGroup.add(this.playerNecklaceGroup);

    // Quiver with arrows worn across the back when ammo is equipped.
    const quiverBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.06, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: 0x6e4724, flatShading: true })
    );
    quiverBody.position.set(0.11, 0.88, -0.2);
    quiverBody.rotation.z = -0.35;
    quiverBody.castShadow = true;
    const arrowTipA = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.08, 4),
      this.playerQuiverTipMat
    );
    arrowTipA.position.set(0.19, 1.11, -0.2);
    arrowTipA.rotation.z = -0.35;
    const arrowTipB = arrowTipA.clone();
    arrowTipB.position.set(0.14, 1.13, -0.22);
    this.playerQuiverGroup.add(quiverBody, arrowTipA, arrowTipB);
    this.playerQuiverGroup.visible = false;
    this.playerGroup.add(this.playerQuiverGroup);

    // Left arm pivot (holds shields) — tapered low-poly sleeve + hand.
    const armGeo = new THREE.CylinderGeometry(0.068, 0.054, 0.42, 7);
    const shoulderGeo = new THREE.SphereGeometry(0.072, 8, 6);
    const handGeo = new THREE.SphereGeometry(0.054, 7, 6);
    this.playerArmLeft.position.set(-0.29, 0.96, 0);
    const shoulderL = new THREE.Mesh(shoulderGeo, this.playerTorsoMat);
    const armLeft = new THREE.Mesh(armGeo, this.playerTorsoMat);
    armLeft.position.y = -0.2;
    armLeft.castShadow = true;
    const handL = new THREE.Mesh(handGeo, skinMat);
    handL.position.y = -0.41;
    this.playerArmLeft.add(shoulderL, armLeft, handL);
    this.shieldMount.position.set(-0.08, -0.28, 0.12);
    this.playerArmLeft.add(this.shieldMount);
    this.playerGroup.add(this.playerArmLeft);

    // Right arm pivot (holds weapons and active gathering tools).
    this.playerArmRight.position.set(0.29, 0.96, 0);
    const shoulderR = new THREE.Mesh(shoulderGeo, this.playerTorsoMat);
    const arm = new THREE.Mesh(armGeo, this.playerTorsoMat);
    arm.position.y = -0.2;
    arm.castShadow = true;
    const handR = new THREE.Mesh(handGeo, skinMat);
    handR.position.y = -0.41;
    this.playerArmRight.add(shoulderR, arm, handR);
    this.weaponMount.position.set(0, -0.34, 0.1);
    this.playerArmRight.add(this.weaponMount);

    // Phase D pooled swing arc trail & magic cast ring (zero per-frame allocations).
    this.swingArcMesh.rotation.set(0, Math.PI / 2, 0);
    this.swingArcMesh.position.set(0.18, 0.85, 0.45);
    this.swingArcMesh.visible = false;
    this.playerGroup.add(this.swingArcMesh);

    this.castRingMesh.position.set(0.16, 1.05, 0.62);
    this.castRingMesh.visible = false;
    this.playerGroup.add(this.castRingMesh);

    this.playerGroup.add(this.playerArmRight);
    this.playerPrayerAura.rotation.x = -Math.PI / 2;
    this.playerPrayerAura.position.y = 0.05;
    this.playerPrayerAura.visible = false;
    this.playerGroup.add(this.playerPrayerAura);
    this.scene.add(this.playerGroup);
  }

  private clearMount(mount: THREE.Group): void {
    while (mount.children.length > 0) {
      const child = mount.children[0];
      mount.remove(child);
      if (child instanceof THREE.Group) {
        this.disposeGroup(child);
      }
    }
  }

  private buildHeldWeaponVisual(itemId: ItemId): THREE.Group {
    const group = new THREE.Group();
    const def = ITEM_DEFS[itemId];
    const primaryMat = new THREE.MeshStandardMaterial({
      color: def.color,
      metalness: def.metalMaterial ? 0.35 : 0.0,
      roughness: def.metalMaterial ? 0.42 : 0.8,
      flatShading: true
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor ?? 0xe2d4b7,
      metalness: def.metalMaterial ? 0.35 : 0.0,
      roughness: def.metalMaterial ? 0.38 : 0.75,
      flatShading: true
    });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x7d5330, flatShading: true });

    switch (def.category) {
      case "sword": {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.055), handleMat);
        grip.rotation.x = Math.PI * 0.42;
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.055), accentMat);
        guard.position.set(0, 0.02, 0.1);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.04, 0.52), primaryMat);
        blade.position.set(0, 0.04, 0.38);
        blade.rotation.x = -0.1;
        blade.castShadow = true;
        group.add(grip, guard, blade);
        break;
      }

      case "battle_axe": {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), handleMat);
        handle.position.set(0, -0.02, 0.16);
        handle.rotation.x = Math.PI * 0.35;
        handle.castShadow = true;
        const bladeL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.18), primaryMat);
        bladeL.position.set(0, -0.14, 0.44);
        bladeL.castShadow = true;
        const bladeR = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.14), accentMat);
        bladeR.position.set(0, -0.14, 0.32);
        group.add(handle, bladeL, bladeR);
        break;
      }

      case "wood_axe": {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.05), handleMat);
        handle.position.set(0, 0, 0.08);
        handle.rotation.x = Math.PI * 0.35;
        handle.castShadow = true;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.2), primaryMat);
        head.position.set(0, -0.1, 0.3);
        head.castShadow = true;
        group.add(handle, head);
        break;
      }

      case "pickaxe": {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.05), handleMat);
        handle.position.set(0, 0, 0.08);
        handle.rotation.x = Math.PI * 0.35;
        handle.castShadow = true;
        const pick = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.38, 0.075), primaryMat);
        pick.position.set(0, -0.1, 0.3);
        pick.castShadow = true;
        const tipA = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.08, 0.06), accentMat);
        tipA.position.set(0, 0.08, 0.33);
        const tipB = tipA.clone();
        tipB.position.set(0, -0.28, 0.33);
        group.add(handle, pick, tipA, tipB);
        break;
      }

      case "bow": {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.032, 5, 12, Math.PI),
          primaryMat
        );
        // Curve points forward (+Z) away from the player; string sits behind toward the player (-Z).
        arc.rotation.y = -Math.PI / 2;
        arc.rotation.z = -Math.PI / 2;
        arc.position.set(0, 0.02, 0.14);
        arc.castShadow = true;
        const bowString = new THREE.Mesh(
          new THREE.BoxGeometry(0.015, 0.64, 0.015),
          new THREE.MeshStandardMaterial({ color: 0xe8e0d2, flatShading: true })
        );
        bowString.position.set(0, 0.02, 0.14);
        group.add(arc, bowString);
        // Rotate bow group so it stands vertical when the bow arm aims straight forward.
        group.rotation.x = Math.PI * 0.42;
        group.position.set(0, 0.04, 0.08);
        break;
      }

      case "staff": {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.18, 6), primaryMat);
        shaft.position.set(0, 0.22, 0.06);
        shaft.rotation.x = 0.14;
        shaft.castShadow = true;
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.085, 0),
          new THREE.MeshBasicMaterial({ color: def.accentColor ?? 0xa68cff })
        );
        crystal.position.set(0, 0.84, 0.14);
        group.add(shaft, crystal);
        break;
      }

      case "fishing_rod": {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 1.15, 5), handleMat);
        pole.position.set(0, 0.18, 0.44);
        pole.rotation.x = Math.PI * 0.36;
        pole.castShadow = true;
        const line = new THREE.Mesh(
          new THREE.BoxGeometry(0.01, 0.72, 0.01),
          new THREE.MeshBasicMaterial({ color: 0xd9e2ec })
        );
        line.position.set(0, 0.04, 0.96);
        const bobber = new THREE.Mesh(
          new THREE.SphereGeometry(0.04, 6, 4),
          new THREE.MeshBasicMaterial({ color: 0xe0665c })
        );
        bobber.position.set(0, -0.32, 0.96);
        group.add(pole, line, bobber);
        break;
      }
    }

    return group;
  }

  private buildHeldShieldVisual(itemId: ItemId): THREE.Group {
    const group = new THREE.Group();
    const def = ITEM_DEFS[itemId];
    const primaryMat = new THREE.MeshStandardMaterial({
      color: def.color,
      metalness: def.metalMaterial ? 0.35 : 0.0,
      roughness: def.metalMaterial ? 0.42 : 0.8,
      flatShading: true
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor ?? 0xe2d4b7,
      metalness: def.metalMaterial ? 0.35 : 0.0,
      roughness: def.metalMaterial ? 0.38 : 0.75,
      flatShading: true
    });

    if (def.category === "spellbook") {
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.26), primaryMat);
      cover.castShadow = true;
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.34, 0.05), accentMat);
      spine.position.z = -0.11;
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.06, 0.05), accentMat);
      clasp.position.z = 0.11;
      group.add(cover, spine, clasp);
    } else if (def.category === "round_shield") {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.055, 10), primaryMat);
      disc.rotation.z = Math.PI / 2;
      disc.castShadow = true;
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 4), accentMat);
      boss.position.x = -0.04;
      group.add(disc, boss);
    } else {
      const isKite = def.category === "kite_shield";
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, isKite ? 0.52 : 0.42, isKite ? 0.34 : 0.36),
        primaryMat
      );
      plate.castShadow = true;
      const trimV = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, isKite ? 0.46 : 0.36, 0.055),
        accentMat
      );
      const trimH = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 0.055, isKite ? 0.28 : 0.3),
        accentMat
      );
      trimH.position.y = isKite ? 0.08 : 0.02;
      group.add(plate, trimV, trimH);
    }

    return group;
  }

  private resolveHeldWeaponItemId(snapshot: GameSnapshot): ItemId | null {
    const p = snapshot.player;
    if (p.action === "chopping") {
      if (p.equipment.weapon && ITEM_DEFS[p.equipment.weapon.itemId].category === "wood_axe") {
        return p.equipment.weapon.itemId;
      }
      return p.toolBelt.wood_axe?.itemId ?? p.equipment.weapon?.itemId ?? null;
    }
    if (p.action === "mining") {
      if (p.equipment.weapon && ITEM_DEFS[p.equipment.weapon.itemId].category === "pickaxe") {
        return p.equipment.weapon.itemId;
      }
      return p.toolBelt.pickaxe?.itemId ?? p.equipment.weapon?.itemId ?? null;
    }
    if (p.action === "fishing") {
      return p.toolBelt.fishing_rod?.itemId ?? "fishing_rod";
    }
    return p.equipment.weapon?.itemId ?? null;
  }

  private syncPlayerArmor(snapshot: GameSnapshot): void {
    const eq = snapshot.player.equipment;
    const heldWeaponId = this.resolveHeldWeaponItemId(snapshot);
    const heldShieldId = eq.shield?.itemId ?? null;
    const ammoId = eq.ammo?.itemId ?? null;

    const key = [
      eq.head?.itemId ?? "",
      eq.chest?.itemId ?? "",
      eq.legs?.itemId ?? "",
      eq.cape?.itemId ?? "",
      eq.necklace?.itemId ?? "",
      heldWeaponId ?? "",
      heldShieldId ?? "",
      ammoId ?? ""
    ].join("|");

    if (key === this.lastArmorKey) {
      return;
    }
    this.lastArmorKey = key;

    if (eq.head) {
      const def = ITEM_DEFS[eq.head.itemId];
      this.playerHelmetMainMat.color.set(def.color);
      this.playerHelmetAccentMat.color.set(def.accentColor ?? def.color);
      this.playerHelmetGroup.visible = true;
    } else {
      this.playerHelmetGroup.visible = false;
    }

    if (eq.chest) {
      const def = ITEM_DEFS[eq.chest.itemId];
      this.playerTorsoMat.color.set(def.color);
      this.playerTorsoMat.metalness = 0.35;
      this.playerTorsoMat.roughness = 0.45;
      this.playerChestAccentMat.color.set(def.accentColor ?? def.color);
      this.playerChestArmorGroup.visible = true;
    } else {
      this.playerTorsoMat.color.setHex(0x2d66b8);
      this.playerTorsoMat.metalness = 0.0;
      this.playerTorsoMat.roughness = 0.8;
      this.playerChestArmorGroup.visible = false;
    }

    if (eq.legs) {
      const def = ITEM_DEFS[eq.legs.itemId];
      this.playerLegsMat.color.set(def.color);
      this.playerLegsMat.metalness = 0.35;
      this.playerLegsMat.roughness = 0.45;
      this.playerLegsAccentMat.color.set(def.accentColor ?? def.color);
      this.playerLegsTrimGroup.visible = true;
    } else {
      this.playerLegsMat.color.setHex(0x4b545e);
      this.playerLegsMat.metalness = 0.0;
      this.playerLegsMat.roughness = 0.8;
      this.playerLegsTrimGroup.visible = false;
    }

    if (eq.cape) {
      const def = ITEM_DEFS[eq.cape.itemId];
      this.playerCapeMainMat.color.set(def.color);
      this.playerCapeAccentMat.color.set(def.accentColor ?? def.color);
      this.playerCapeGroup.visible = true;
    } else {
      this.playerCapeGroup.visible = false;
    }

    if (eq.necklace) {
      const def = ITEM_DEFS[eq.necklace.itemId];
      this.playerNecklaceMainMat.color.set(def.color);
      this.playerNecklaceAccentMat.color.set(def.accentColor ?? def.color);
      this.playerNecklaceGroup.visible = true;
    } else {
      this.playerNecklaceGroup.visible = false;
    }

    if (ammoId) {
      const def = ITEM_DEFS[ammoId];
      this.playerQuiverTipMat.color.set(def.accentColor ?? def.color);
      this.playerQuiverGroup.visible = true;
    } else {
      this.playerQuiverGroup.visible = false;
    }

    this.clearMount(this.weaponMount);
    if (heldWeaponId) {
      this.weaponMount.add(this.buildHeldWeaponVisual(heldWeaponId));
    }

    this.clearMount(this.shieldMount);
    if (heldShieldId) {
      this.shieldMount.add(this.buildHeldShieldVisual(heldShieldId));
    }
  }

  private createGroundItemVisual(item: GroundItemState, elevation: number): GroundItemVisual {
    const group = new THREE.Group();
    const def = ITEM_DEFS[item.itemId];
    const baseY = elevation + 0.08;
    group.position.set(item.x, baseY, item.z);

    const primaryMat = new THREE.MeshStandardMaterial({ color: def.color, flatShading: true });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accentColor ?? 0xe2d4b7,
      flatShading: true
    });
    const woodHandleMat = new THREE.MeshStandardMaterial({ color: 0x7d5330, flatShading: true });

    switch (def.category) {
      case "wood_axe":
      case "pickaxe":
      case "battle_axe": {
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.5), woodHandleMat);
        handle.rotation.y = 0.65;
        handle.castShadow = true;
        group.add(handle);

        const headWidth = def.category === "pickaxe" ? 0.36 : def.category === "battle_axe" ? 0.28 : 0.18;
        const headDepth = def.category === "pickaxe" ? 0.07 : 0.14;
        const head = new THREE.Mesh(new THREE.BoxGeometry(headWidth, 0.07, headDepth), primaryMat);
        head.position.set(0.14, 0.01, -0.14);
        head.rotation.y = 0.65;
        head.castShadow = true;
        group.add(head);
        break;
      }

      case "mace": {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.42), woodHandleMat);
        grip.position.set(0.02, 0, -0.02);
        grip.rotation.y = 0.65;
        grip.castShadow = true;

        const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.06), accentMat);
        collar.position.set(0.12, 0, -0.15);
        collar.rotation.y = 0.65;

        const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), primaryMat);
        head.position.set(0.19, 0.01, -0.25);
        head.castShadow = true;

        const flangeA = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.05), accentMat);
        flangeA.position.copy(head.position);
        flangeA.rotation.y = 0.65;
        const flangeB = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.05), accentMat);
        flangeB.position.copy(head.position);
        flangeB.rotation.y = 0.65;

        group.add(grip, collar, head, flangeA, flangeB);
        break;
      }

      case "knife":
      case "sword": {
        const isSword = def.category === "sword";
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, isSword ? 0.18 : 0.14), woodHandleMat);
        grip.position.set(-0.1, 0, 0.1);
        grip.rotation.y = 0.65;
        grip.castShadow = true;
        group.add(grip);

        if (isSword) {
          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), accentMat);
          guard.position.set(-0.04, 0, 0.04);
          guard.rotation.y = 0.65;
          group.add(guard);
        }

        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(isSword ? 0.08 : 0.06, 0.04, isSword ? 0.44 : 0.26),
          primaryMat
        );
        blade.position.set(isSword ? 0.12 : 0.05, 0, isSword ? -0.12 : -0.05);
        blade.rotation.y = 0.65;
        blade.castShadow = true;
        group.add(blade);
        break;
      }

      case "round_shield": {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.06, 10), primaryMat);
        disc.castShadow = true;
        group.add(disc);
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), accentMat);
        boss.position.y = 0.04;
        group.add(boss);
        break;
      }

      case "battle_shield":
      case "kite_shield": {
        const isKite = def.category === "kite_shield";
        const plate = new THREE.Mesh(
          new THREE.BoxGeometry(isKite ? 0.34 : 0.36, 0.06, isKite ? 0.5 : 0.4),
          primaryMat
        );
        plate.castShadow = true;
        group.add(plate);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, isKite ? 0.44 : 0.34), accentMat);
        group.add(trim);
        break;
      }

      case "bow": {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(0.24, 0.032, 5, 12, Math.PI),
          primaryMat
        );
        arc.rotation.x = Math.PI / 2;
        arc.rotation.z = Math.PI / 4;
        arc.castShadow = true;
        group.add(arc);

        const stringLine = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.015, 0.015), accentMat);
        stringLine.rotation.y = -Math.PI / 4;
        group.add(stringLine);
        break;
      }

      case "arrow_shaft": {
        const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 5), primaryMat);
        s1.rotation.z = Math.PI / 2;
        s1.rotation.y = 0.25;
        s1.position.set(0, 0, 0.04);
        s1.castShadow = true;
        group.add(s1);
        const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 5), accentMat);
        s2.rotation.z = Math.PI / 2;
        s2.rotation.y = -0.2;
        s2.position.set(0, 0.03, -0.04);
        group.add(s2);
        break;
      }

      case "arrowtips": {
        const t1 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), primaryMat);
        t1.rotation.z = -Math.PI / 2;
        t1.position.set(-0.08, 0.02, 0.05);
        t1.castShadow = true;
        group.add(t1);
        const t2 = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 4), accentMat);
        t2.rotation.z = -Math.PI / 2;
        t2.rotation.y = 0.6;
        t2.position.set(0.08, 0.02, -0.05);
        group.add(t2);
        break;
      }

      case "arrow": {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 5), primaryMat);
        shaft.rotation.z = Math.PI / 2;
        shaft.rotation.y = 0.5;
        shaft.castShadow = true;
        group.add(shaft);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), accentMat);
        tip.rotation.z = -Math.PI / 2;
        tip.rotation.y = 0.5;
        tip.position.set(0.24, 0, -0.13);
        group.add(tip);
        break;
      }

      case "bar": {
        const ingot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.18), primaryMat);
        ingot.position.y = 0.02;
        ingot.castShadow = true;
        group.add(ingot);
        const top = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.12), accentMat);
        top.position.y = 0.08;
        group.add(top);
        break;
      }

      case "ore": {
        const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), primaryMat);
        base.scale.set(1.1, 0.75, 1);
        base.position.y = 0.04;
        base.castShadow = true;
        group.add(base);

        const vein = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), accentMat);
        vein.position.set(0.08, 0.12, 0.06);
        group.add(vein);
        break;
      }

      case "food": {
        const meal = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.2), primaryMat);
        meal.position.y = 0.03;
        meal.castShadow = true;
        group.add(meal);
        break;
      }

      case "fish": {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.07, 0.14), primaryMat);
        body.position.y = 0.02;
        body.castShadow = true;
        group.add(body);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.18), accentMat);
        tail.position.set(-0.2, 0.02, 0);
        group.add(tail);
        break;
      }

      case "staff": {
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.18, 6), primaryMat);
        shaft.position.set(0, 0.22, 0.06);
        shaft.rotation.x = 0.14;
        shaft.castShadow = true;
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.085, 0),
          new THREE.MeshBasicMaterial({ color: def.accentColor ?? 0xa68cff })
        );
        crystal.position.set(0, 0.84, 0.14);
        group.add(shaft, crystal);
        break;
      }

      case "fishing_rod": {
        const pole = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.56), primaryMat);
        pole.rotation.y = 0.55;
        pole.castShadow = true;
        group.add(pole);
        break;
      }

      case "loot": {
        const bone = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.07, 0.09), primaryMat);
        bone.rotation.y = 0.5;
        bone.position.y = 0.03;
        bone.castShadow = true;
        group.add(bone);
        break;
      }

      case "log":
      default: {
        // Crossed miniature log pair colored to match the log species.
        const logGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.46, 6);
        logGeo.rotateZ(Math.PI / 2);

        const logA = new THREE.Mesh(logGeo, primaryMat);
        logA.position.set(0, 0.0, 0.06);
        logA.rotation.y = 0.3;
        logA.castShadow = true;
        group.add(logA);

        const logB = new THREE.Mesh(logGeo, primaryMat);
        logB.position.set(0, 0.09, -0.04);
        logB.rotation.y = -0.38;
        logB.castShadow = true;
        group.add(logB);
        break;
      }
    }

    // Invisible hit box makes small ground items easy to hover and click.
    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.42, 0.62),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.position.y = 0.14;
    hitMesh.userData = { groundItemId: item.id, itemId: item.itemId };
    group.add(hitMesh);

    return {
      group,
      hitMesh,
      despawnAtTick: item.despawnAtTick,
      baseY
    };
  }

  private disposeGroup(group: THREE.Group): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();

    group.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        if (!disposedGeos.has(child.geometry)) {
          child.geometry.dispose();
          disposedGeos.add(child.geometry);
        }
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const mat of mats) {
          if (!disposedMats.has(mat)) {
            mat.dispose();
            disposedMats.add(mat);
          }
        }
      }
    });
  }

  private syncGroundItems(snapshot: GameSnapshot): void {
    const activeIds = new Set<number>();
    const tileCounts = new Map<string, number>();

    for (const item of snapshot.groundItems) {
      activeIds.add(item.id);
      const tileKey = `${item.x},${item.z}`;
      const stackIdx = tileCounts.get(tileKey) ?? 0;
      tileCounts.set(tileKey, stackIdx + 1);

      // Fan multiple items on the same tile slightly so each drop stays readable.
      const offsetAngle = stackIdx * 1.1;
      const offsetRadius = stackIdx === 0 ? 0 : Math.min(0.24, 0.12 + stackIdx * 0.04);
      const offsetX = Math.cos(offsetAngle) * offsetRadius;
      const offsetZ = Math.sin(offsetAngle) * offsetRadius;

      let visual = this.groundItemVisuals.get(item.id);
      if (!visual) {
        const elev = this.tileElevations.get(tileKey) ?? 0;
        visual = this.createGroundItemVisual(item, elev);
        this.groundItemGroup.add(visual.group);
        this.groundItemVisuals.set(item.id, visual);
        this.groundItemHitMeshes.push(visual.hitMesh);
      }

      visual.group.position.x = item.x + offsetX;
      visual.group.position.z = item.z + offsetZ;
    }

    for (const [id, visual] of this.groundItemVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.groundItemGroup.remove(visual.group);
        const hitIdx = this.groundItemHitMeshes.indexOf(visual.hitMesh);
        if (hitIdx !== -1) {
          this.groundItemHitMeshes.splice(hitIdx, 1);
        }
        this.disposeGroup(visual.group);
        this.groundItemVisuals.delete(id);
      }
    }
  }

  private createFireVisual(fire: FireState, elevation: number): FireVisual {
    const group = new THREE.Group();
    group.position.set(fire.x, elevation, fire.z);

    const logDef = ITEM_DEFS[fire.logItemId];
    const logMat = new THREE.MeshStandardMaterial({ color: logDef.color, flatShading: true });
    const logGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.56, 6);
    logGeo.rotateZ(Math.PI / 2);

    const logA = new THREE.Mesh(logGeo, logMat);
    logA.position.y = 0.06;
    logA.rotation.y = 0.65;
    logA.castShadow = true;
    const logB = new THREE.Mesh(logGeo, logMat);
    logB.position.y = 0.07;
    logB.rotation.y = -0.65;
    logB.castShadow = true;
    group.add(logA, logB);

    const flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.48, 6),
      new THREE.MeshBasicMaterial({ color: 0xff6e1a })
    );
    flameOuter.position.y = 0.28;
    group.add(flameOuter);

    const flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.3, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd15c })
    );
    flameInner.position.y = 0.22;
    group.add(flameInner);

    const glow = new THREE.PointLight(0xff7b29, 1.4, 4.5);
    glow.position.y = 0.45;
    group.add(glow);

    const hitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.55, 0.68),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.position.y = 0.24;
    hitMesh.userData = { fireId: fire.id };
    group.add(hitMesh);

    return {
      group,
      flameOuter,
      flameInner,
      hitMesh,
      extinguishAtTick: fire.extinguishAtTick
    };
  }

  private syncFires(snapshot: GameSnapshot): void {
    const activeIds = new Set<number>();

    for (const fire of snapshot.fires) {
      activeIds.add(fire.id);
      if (!this.fireVisuals.has(fire.id)) {
        const elev = this.tileElevations.get(`${fire.x},${fire.z}`) ?? 0;
        const visual = this.createFireVisual(fire, elev);
        this.fireGroup.add(visual.group);
        this.fireVisuals.set(fire.id, visual);
        this.fireHitMeshes.push(visual.hitMesh);
      }
    }

    for (const [id, visual] of this.fireVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.fireGroup.remove(visual.group);
        const hitIdx = this.fireHitMeshes.indexOf(visual.hitMesh);
        if (hitIdx !== -1) {
          this.fireHitMeshes.splice(hitIdx, 1);
        }
        this.disposeGroup(visual.group);
        this.fireVisuals.delete(id);
      }
    }
  }

  private syncSpellCasts(snapshot: GameSnapshot): void {
    const activeIds = new Set<number>();
    for (const cast of snapshot.spellCasts) {
      activeIds.add(cast.id);
      if (!this.spellCastVisuals.has(cast.id)) {
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 8),
          new THREE.MeshBasicMaterial({ color: cast.color })
        );
        const startElev = this.tileElevations.get(`${cast.fromX},${cast.fromZ}`) ?? 0;
        mesh.position.set(cast.fromX, startElev + 1.0, cast.fromZ);
        this.spellCastGroup.add(mesh);
        this.spellCastVisuals.set(cast.id, {
          mesh,
          fromX: cast.fromX,
          fromZ: cast.fromZ,
          toX: cast.toX,
          toZ: cast.toZ,
          startTimeMs: performance.now()
        });
      }
    }
    for (const [id, visual] of this.spellCastVisuals.entries()) {
      if (!activeIds.has(id)) {
        this.spellCastGroup.remove(visual.mesh);
        visual.mesh.geometry.dispose();
        (visual.mesh.material as THREE.Material).dispose();
        this.spellCastVisuals.delete(id);
      }
    }
  }

  public applySnapshot(snapshot: GameSnapshot, world?: WorldChunk): void {
    this.latestSnapshot = snapshot;
    this.lastTickTimeMs = performance.now();

    if (world && snapshot.chunkKey && snapshot.chunkKey !== this.activeChunkKey) {
      this.activeChunkKey = snapshot.chunkKey;
      this.buildWorld(world);
    }

    // Update depleted / respawned tree visuals.
    for (const obj of snapshot.objects) {
      const visual = this.objectVisuals.get(obj.id);
      if (!visual || !visual.canopy) {
        continue;
      }
      visual.canopy.visible = !obj.depleted;
    }

    this.syncFires(snapshot);
    this.syncGroundItems(snapshot);
    this.syncPlayerArmor(snapshot);
    this.syncSpellCasts(snapshot);
    this.syncHitSplats(snapshot);
    this.syncRemotePlayers(snapshot.otherPlayers ?? []);
  }

  private syncHitSplats(snapshot: GameSnapshot): void {
    const p = snapshot.player;
    if (!this.hitSplatInitialized) {
      this.hitSplatInitialized = true;
      this.lastSeenPlayerHitTick = p.lastHitTick;
      for (const npc of snapshot.npcs) {
        this.lastSeenNpcHitTicks.set(npc.id, npc.lastHitTick);
      }
      return;
    }

    if (p.lastHitTick > this.lastSeenPlayerHitTick) {
      this.lastSeenPlayerHitTick = p.lastHitTick;
      const pElev = this.tileElevations.get(`${p.x},${p.z}`) ?? 0;
      this.spawnHitSplat(p.x, pElev + 1.55, p.z, p.lastHitDamage, p.lastHitStyle ?? "melee");
    }

    for (const npc of snapshot.npcs) {
      const prev = this.lastSeenNpcHitTicks.get(npc.id);
      if (prev === undefined) {
        // Spawn only if the hit happened on the current tick (e.g. chunk just streamed).
        this.lastSeenNpcHitTicks.set(npc.id, npc.lastHitTick);
        if (npc.lastHitTick === snapshot.tick) {
          const nElev = this.tileElevations.get(`${npc.x},${npc.z}`) ?? 0;
          this.spawnHitSplat(npc.x, nElev + 1.4, npc.z, npc.lastHitDamage, npc.lastHitStyle ?? "melee");
        }
        continue;
      }
      if (npc.lastHitTick > prev) {
        this.lastSeenNpcHitTicks.set(npc.id, npc.lastHitTick);
        const nElev = this.tileElevations.get(`${npc.x},${npc.z}`) ?? 0;
        this.spawnHitSplat(npc.x, nElev + 1.4, npc.z, npc.lastHitDamage, npc.lastHitStyle ?? "melee");
      }
    }
  }

  private spawnHitSplat(
    x: number,
    y: number,
    z: number,
    damage: number,
    style: "melee" | "ranged" | "magic" = "melee"
  ): void {
    const isHit = damage > 0;
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext("2d")!;

    // Classic OSRS-style jagged rounded splat badge.
    const cx = 48;
    const cy = 48;
    const spikes = 10;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i * Math.PI) / spikes;
      const radius = i % 2 === 0 ? 40 : 31;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    if (!isHit) {
      ctx.fillStyle = "#5c6773";
      ctx.strokeStyle = "#232a31";
    } else if (style === "ranged") {
      ctx.fillStyle = "#1e7e34";
      ctx.strokeStyle = "#0a2e12";
    } else if (style === "magic") {
      ctx.fillStyle = "#1958b8";
      ctx.strokeStyle = "#0a2045";
    } else {
      ctx.fillStyle = "#8b1111";
      ctx.strokeStyle = "#260404";
    }
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.font = "bold 40px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(String(damage), cx, cy + 2);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(material);
    const jitterX = (Math.random() - 0.5) * 0.34;
    const jitterZ = (Math.random() - 0.5) * 0.34;
    const baseX = x + jitterX;
    const baseZ = z + jitterZ;
    sprite.position.set(baseX, y, baseZ);
    sprite.scale.set(0.46, 0.46, 1);
    sprite.renderOrder = 999;

    this.hitSplatGroup.add(sprite);
    this.hitSplats.push({
      sprite,
      material,
      texture,
      baseX,
      baseY: y,
      baseZ,
      startTimeMs: performance.now()
    });
  }

  /**
   * Displays a fading overhead speech bubble above the matching local or remote player.
   *
   * :param speakerName: Display name of the player who spoke.
   * :param text: Public chat message body to render.
   */
  public showPlayerChatBubble(
    speakerName: string,
    text: string,
    chatColor?: ChatTextColor
  ): void {
    const cleanText = text.trim().slice(0, 140);
    if (!cleanText) return;

    const speakerKey = speakerName.trim().toLowerCase();
    const localName = this.latestSnapshot?.player.name?.trim().toLowerCase();
    const isLocal = localName !== undefined && speakerKey === localName;

    let isRemote = false;
    if (!isLocal) {
      for (const group of this.remotePlayerVisuals.values()) {
        if (String(group.userData.name ?? "").trim().toLowerCase() === speakerKey) {
          isRemote = true;
          break;
        }
      }
      if (!isRemote) {
        return;
      }
    }

    const existing = this.chatBubbles.get(speakerKey);
    if (existing) {
      this.chatBubbleGroup.remove(existing.sprite);
      existing.material.dispose();
      existing.texture.dispose();
      this.chatBubbles.delete(speakerKey);
    }

    // Wrap text into up to 3 lines for compact, readable speech bubbles.
    const maxLineChars = 28;
    const words = cleanText.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const word of words) {
      if (!current) {
        current = word.slice(0, maxLineChars);
      } else if (current.length + 1 + word.length <= maxLineChars) {
        current += ` ${word}`;
      } else {
        lines.push(current);
        current = word.slice(0, maxLineChars);
        if (lines.length === 2) break;
      }
    }
    if (current && lines.length < 3) {
      lines.push(current);
    }
    if (lines.length === 3 && words.join(" ").length > lines.join(" ").length) {
      const last = lines[2];
      lines[2] = last.length > 3 ? `${last.slice(0, -1)}…` : `${last}…`;
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.font = font;
    const lineHeight = 28;
    const padX = 18;
    const padY = 12;
    const tailH = 10;
    const maxTextWidth = Math.max(...lines.map((line) => ctx.measureText(line).width), 48);
    const boxW = Math.ceil(maxTextWidth + padX * 2);
    const boxH = Math.ceil(lines.length * lineHeight + padY * 2);
    canvas.width = Math.max(96, boxW + 8);
    canvas.height = boxH + tailH + 8;

    const x0 = (canvas.width - boxW) / 2;
    const y0 = 4;
    const r = 12;
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x0 + boxW - r, y0);
    ctx.quadraticCurveTo(x0 + boxW, y0, x0 + boxW, y0 + r);
    ctx.lineTo(x0 + boxW, y0 + boxH - r);
    ctx.quadraticCurveTo(x0 + boxW, y0 + boxH, x0 + boxW - r, y0 + boxH);
    ctx.lineTo(canvas.width / 2 + 8, y0 + boxH);
    ctx.lineTo(canvas.width / 2, y0 + boxH + tailH);
    ctx.lineTo(canvas.width / 2 - 8, y0 + boxH);
    ctx.lineTo(x0 + r, y0 + boxH);
    ctx.quadraticCurveTo(x0, y0 + boxH, x0, y0 + boxH - r);
    ctx.lineTo(x0, y0 + r);
    ctx.quadraticCurveTo(x0, y0, x0 + r, y0);
    ctx.closePath();

    ctx.fillStyle = "rgba(250, 245, 232, 0.96)";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(122, 108, 86, 0.85)";
    ctx.stroke();

    ctx.font = font;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = chatColor ? CHAT_COLOR_BUBBLE_HEX[chatColor] : "#2d2d2d";
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], canvas.width / 2, y0 + padY + lineHeight * (i + 0.5));
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthTest: false
    });
    const sprite = new THREE.Sprite(material);
    sprite.renderOrder = 1002;

    const now = performance.now();
    this.chatBubbleGroup.add(sprite);
    this.chatBubbles.set(speakerKey, {
      speakerName,
      sprite,
      material,
      texture,
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      startTimeMs: now,
      expiresAtMs: now + 4500,
      isRemote
    });
  }

  private syncRemotePlayers(others: readonly RemotePlayerSnapshot[]): void {
    const aliveIds = new Set(others.map((o) => o.id));
    for (const [id, mesh] of this.remotePlayerVisuals) {
      if (!aliveIds.has(id)) {
        this.remotePlayerGroup.remove(mesh);
        this.remotePlayerVisuals.delete(id);
        this.remotePlayerRigs.delete(id);
        const hitMesh = this.remotePlayerHitMap.get(id);
        if (hitMesh) {
          this.remotePlayerHitMap.delete(id);
          const idx = this.remotePlayerHitMeshes.indexOf(hitMesh);
          if (idx >= 0) this.remotePlayerHitMeshes.splice(idx, 1);
        }
      }
    }

    for (const other of others) {
      let group = this.remotePlayerVisuals.get(other.id);
      if (group && group.userData.name !== other.name) {
        this.remotePlayerGroup.remove(group);
        this.remotePlayerVisuals.delete(other.id);
        this.remotePlayerRigs.delete(other.id);
        const hitMesh = this.remotePlayerHitMap.get(other.id);
        if (hitMesh) {
          this.remotePlayerHitMap.delete(other.id);
          const idx = this.remotePlayerHitMeshes.indexOf(hitMesh);
          if (idx >= 0) this.remotePlayerHitMeshes.splice(idx, 1);
        }
        group = undefined;
      }
      if (!group) {
        const built = this.createRemotePlayerVisual(other.name);
        group = built.group;
        group.userData.name = other.name;
        const hitMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.45, 1.85, 8),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitMesh.position.y = 0.92;
        hitMesh.userData = {
          playerId: other.id,
          playerName: other.name,
          playerX: other.x,
          playerZ: other.z
        };
        group.add(hitMesh);
        this.remotePlayerHitMap.set(other.id, hitMesh);
        this.remotePlayerHitMeshes.push(hitMesh);
        this.remotePlayerGroup.add(group);
        this.remotePlayerVisuals.set(other.id, group);
        this.remotePlayerRigs.set(other.id, built.rig);
      } else {
        const hitMesh = this.remotePlayerHitMap.get(other.id);
        if (hitMesh) {
          hitMesh.userData.playerName = other.name;
          hitMesh.userData.playerX = other.x;
          hitMesh.userData.playerZ = other.z;
        }
      }
      const elev = this.tileElevations.get(`${other.x},${other.z}`) ?? 0;
      group.position.set(other.x, elev, other.z);
      group.rotation.y = other.facingAngle;
    }
  }

  private createRemotePlayerVisual(name: string): {
    group: THREE.Group;
    rig: { armL: THREE.Group; armR: THREE.Group; legL: THREE.Group; legR: THREE.Group };
  } {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8c4a4, roughness: 0.78 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x2aa8b8, roughness: 0.82 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.9 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1b1714 });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.0, 1.0),
      new THREE.MeshBasicMaterial({
        map: getContactShadowTexture(),
        transparent: true,
        depthWrite: false
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;

    const legGeo = new THREE.CylinderGeometry(0.085, 0.066, 0.42, 8);
    const bootGeo = new THREE.CylinderGeometry(0.072, 0.08, 0.12, 8);
    const legL = new THREE.Group();
    legL.position.set(-0.098, 0.52, 0);
    const legLMesh = new THREE.Mesh(legGeo, pantsMat);
    legLMesh.position.y = -0.21;
    legLMesh.castShadow = true;
    const bootL = new THREE.Mesh(bootGeo, bootMat);
    bootL.position.set(0, -0.46, 0.02);
    legL.add(legLMesh, bootL);

    const legR = new THREE.Group();
    legR.position.set(0.098, 0.52, 0);
    const legRMesh = new THREE.Mesh(legGeo, pantsMat);
    legRMesh.position.y = -0.21;
    legRMesh.castShadow = true;
    const bootR = new THREE.Mesh(bootGeo, bootMat);
    bootR.position.set(0, -0.46, 0.02);
    legR.add(legRMesh, bootR);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.185, 0.56, 8), shirtMat);
    torso.scale.set(1.08, 1, 0.72);
    torso.position.y = 0.79;
    torso.castShadow = true;

    const armGeo = new THREE.CylinderGeometry(0.066, 0.052, 0.42, 7);
    const shoulderGeo = new THREE.SphereGeometry(0.07, 8, 6);
    const handGeo = new THREE.SphereGeometry(0.052, 7, 6);
    const armL = new THREE.Group();
    armL.position.set(-0.29, 0.96, 0);
    const armLMesh = new THREE.Mesh(armGeo, shirtMat);
    armLMesh.position.y = -0.2;
    armLMesh.castShadow = true;
    const shoulderL = new THREE.Mesh(shoulderGeo, shirtMat);
    const handL = new THREE.Mesh(handGeo, skinMat);
    handL.position.y = -0.41;
    armL.add(shoulderL, armLMesh, handL);

    const armR = new THREE.Group();
    armR.position.set(0.29, 0.96, 0);
    const armRMesh = new THREE.Mesh(armGeo, shirtMat);
    armRMesh.position.y = -0.2;
    armRMesh.castShadow = true;
    const shoulderR = new THREE.Mesh(shoulderGeo, shirtMat);
    const handR = new THREE.Mesh(handGeo, skinMat);
    handR.position.y = -0.41;
    armR.add(shoulderR, armRMesh, handR);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.172, 12, 10), skinMat);
    head.scale.set(0.96, 1.06, 0.94);
    head.position.y = 1.24;
    head.castShadow = true;
    const eyeGeo = new THREE.SphereGeometry(0.02, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.06, 1.25, 0.152);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.06;

    // Floating name sprite
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 48;
    const ctx = canvas.getContext("2d")!;
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.beginPath();
    ctx.roundRect(16, 6, 224, 36, 10);
    ctx.fill();
    ctx.fillStyle = "#b8f7ff";
    ctx.fillText(name, 128, 34);
    const tex = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
    sprite.position.set(0, 1.85, 0);
    sprite.scale.set(1.8, 0.34, 1);

    group.add(shadow, legL, legR, torso, armL, armR, head, eyeL, eyeR, sprite);
    return { group, rig: { armL, armR, legL, legR } };
  }

  public start(): void {
    if (this.animationFrameId !== null) {
      return;
    }
    const loop = (now: number): void => {
      this.renderFrame(now);
      this.animationFrameId = requestAnimationFrame(loop);
    };
    this.animationFrameId = requestAnimationFrame(loop);
  }

  public stop(): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  private renderFrame(now: number): void {
    if (this.keysDown.has("ArrowLeft") || this.keysDown.has("KeyA")) {
      this.cameraYaw += 0.03;
    }
    if (this.keysDown.has("ArrowRight") || this.keysDown.has("KeyD")) {
      this.cameraYaw -= 0.03;
    }
    if (this.keysDown.has("ArrowUp") || this.keysDown.has("KeyW")) {
      this.cameraPitch = Math.min(1.28, this.cameraPitch + 0.02);
    }
    if (this.keysDown.has("ArrowDown") || this.keysDown.has("KeyS")) {
      this.cameraPitch = Math.max(0.32, this.cameraPitch - 0.02);
    }

    if (this.latestSnapshot) {
      const p = this.latestSnapshot.player;
      const alpha = Math.min(1, Math.max(0, (now - this.lastTickTimeMs) / TICK_MS));

      const px = p.prevX + (p.x - p.prevX) * alpha;
      const pz = p.prevZ + (p.z - p.prevZ) * alpha;
      const elev = this.tileElevations.get(`${p.x},${p.z}`) ?? 0;

      const isPlayerMoving =
        p.action === "walking" ||
        (alpha < 0.98 && (p.prevX !== p.x || p.prevZ !== p.z));
      const walkBob = isPlayerMoving
        ? Math.abs(Math.sin(now * 0.015)) * 0.08
        : Math.sin(now * 0.0028) * 0.016;
      this.playerGroup.position.set(px, elev + walkBob, pz);
      this.playerGroup.rotation.y = p.facingAngle;

      // Gently spin Local Farm windmill sails
      for (const rotor of this.windmillRotors) {
        rotor.rotation.z = -now * 0.00075;
      }

      // Gently rock moored Royal Port ships on the Northern Sea
      for (const ship of this.bobbingShips) {
        ship.group.position.y = ship.baseY + Math.sin(now * 0.0014 + ship.phase) * 0.08;
        ship.group.rotation.z = Math.sin(now * 0.0011 + ship.phase * 1.3) * 0.03;
        ship.group.rotation.x = Math.cos(now * 0.0009 + ship.phase * 0.7) * 0.02;
      }

      // Smoothly interpolate remote multiplayer players & articulated walk/idle poses
      const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameTimeMs) / 1000));
      this.lastFrameTimeMs = now;
      const damp = 1 - Math.exp(-14 * dt);

      if (this.latestSnapshot.otherPlayers) {
        for (const other of this.latestSnapshot.otherPlayers) {
          const remoteGroup = this.remotePlayerVisuals.get(other.id);
          if (!remoteGroup) continue;
          const rx = other.prevX + (other.x - other.prevX) * alpha;
          const rz = other.prevZ + (other.z - other.prevZ) * alpha;
          const rElev = this.tileElevations.get(`${other.x},${other.z}`) ?? 0;
          const rMoving =
            other.action === "walking" ||
            (alpha < 0.98 && (other.prevX !== other.x || other.prevZ !== other.z));
          const rBob = rMoving
            ? Math.abs(Math.sin(now * 0.015)) * 0.06
            : Math.sin(now * 0.0028) * 0.015;
          remoteGroup.position.set(rx, rElev + rBob, rz);
          const rig = this.remotePlayerRigs.get(other.id);
          if (rig) {
            const targetLeg = rMoving ? Math.sin(now * 0.015) * 0.56 : 0;
            const targetArm = rMoving ? Math.sin(now * 0.015) * 0.44 : Math.sin(now * 0.0022) * 0.04;
            rig.legL.rotation.x += (targetLeg - rig.legL.rotation.x) * damp;
            rig.legR.rotation.x += (-targetLeg - rig.legR.rotation.x) * damp;
            rig.armL.rotation.x += (-targetArm - rig.armL.rotation.x) * damp;
            rig.armR.rotation.x += (targetArm - rig.armR.rotation.x) * damp;
            const targetLean = rMoving ? 0.07 : 0;
            remoteGroup.rotation.x += (targetLean - remoteGroup.rotation.x) * damp;
          }
        }
      }

      // Keep directional sunlight & shadow frustum centered on the player across the 400x400 world.
      this.sunLight.position.set(px + 22, 36, pz + 18);
      this.sunLight.target.position.set(px, elev, pz);

      // Auto-hide building roofs whenever the player steps inside (or stands in the doorway).
      for (const entry of this.buildingRoofVisuals) {
        const r = entry.roof;
        const inside = p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1;
        entry.mesh.visible = !inside;
      }

      if (p.activePrayers.length > 0) {
        this.playerPrayerAura.visible = true;
        const pulse = 0.94 + Math.sin(now * 0.006) * 0.08;
        this.playerPrayerAura.scale.set(pulse, pulse, 1);
      } else {
        this.playerPrayerAura.visible = false;
      }

      // Reset default arm/body poses & Phase D FX before applying action-specific animation.
      this.playerArmRight.rotation.set(0, 0, 0);
      this.playerArmLeft.rotation.set(0, 0, 0);
      this.playerGroup.rotation.x = 0;
      this.swingArcMesh.visible = false;
      this.castRingMesh.visible = false;

      if (isPlayerMoving) {
        const stride = Math.sin(now * 0.015);
        const targetLeg = stride * 0.58;
        const targetArm = stride * 0.46;
        this.playerLegLeft.rotation.x += (targetLeg - this.playerLegLeft.rotation.x) * damp;
        this.playerLegRight.rotation.x += (-targetLeg - this.playerLegRight.rotation.x) * damp;
        this.playerArmRight.rotation.x = targetArm;
        this.playerArmLeft.rotation.x = -targetArm;
        this.playerGroup.rotation.x = 0.07;
      } else {
        // Smoothly damp legs back to neutral stance when idle or performing actions.
        this.playerLegLeft.rotation.x += (0 - this.playerLegLeft.rotation.x) * damp;
        this.playerLegRight.rotation.x += (0 - this.playerLegRight.rotation.x) * damp;
        if (p.action === "idle") {
          const idleSway = Math.sin(now * 0.0022) * 0.04;
          this.playerArmRight.rotation.x = idleSway;
          this.playerArmLeft.rotation.x = -idleSway;
        }
      }

      if (p.action === "chopping" || p.action === "mining" || p.action === "fighting") {
        const weaponCat = p.equipment.weapon
          ? ITEM_DEFS[p.equipment.weapon.itemId].category
          : null;
        const isMagic = p.action === "fighting" && p.magicUnlocked && p.selectedSpell !== null;
        const isBow = p.action === "fighting" && !isMagic && weaponCat === "bow";
        const cycleTicks = p.action === "fighting" && weaponCat === "battle_axe" ? 5 : 4;
        const cycleMs = cycleTicks * TICK_MS;
        const t = (now % cycleMs) / cycleMs;

        // Grounded staggered stance while swinging or firing.
        this.playerLegLeft.rotation.x += (-0.18 - this.playerLegLeft.rotation.x) * damp;
        this.playerLegRight.rotation.x += (0.18 - this.playerLegRight.rotation.x) * damp;

        if (isMagic) {
          // Arcane cast pose: both arms raised forward with a pulse release.
          const pulse = Math.sin(t * Math.PI * 2);
          const raise = t < 0.35 ? t / 0.35 : t < 0.65 ? 1 : (1 - t) / 0.35;
          const ease = raise * raise * (3 - 2 * raise);
          this.playerArmRight.rotation.x = -1.55 * ease + pulse * 0.08;
          this.playerArmRight.rotation.z = -0.12 * ease;
          this.playerArmLeft.rotation.x = -1.3 * ease - pulse * 0.06;
          this.playerArmLeft.rotation.z = 0.24 * ease;
          this.playerGroup.rotation.x = 0.08 * ease;

          // Pulsing arcane cast ring near the raised hand/wand tip.
          const spellDef = p.selectedSpell ? SPELL_BY_ID[p.selectedSpell] : undefined;
          this.castRingMesh.visible = ease > 0.15;
          this.castRingMat.color.set(spellDef?.color ?? "#6ec6ff");
          this.castRingMat.opacity = Math.min(0.85, ease * 0.78);
          const ringScale = 0.85 + Math.abs(pulse) * 0.35;
          this.castRingMesh.scale.set(ringScale, ringScale, 1);
          this.castRingMesh.rotation.z = now * 0.008;
        } else if (isBow) {
          // Right arm holds the bow steady aimed forward (+Z); left arm draws string back and releases.
          if (t < 0.25) {
            const k = t / 0.25;
            const ease = k * k * (3 - 2 * k);
            this.playerArmRight.rotation.x = -1.5 * ease;
            this.playerArmLeft.rotation.x = -1.45 * ease;
          } else if (t < 0.5) {
            const k = (t - 0.25) / 0.25;
            const ease = k * k * (3 - 2 * k);
            this.playerArmRight.rotation.x = -1.5;
            this.playerArmLeft.rotation.x = -1.45 + 0.52 * ease;
            this.playerArmLeft.rotation.z = 0.28 * ease;
          } else if (t < 0.62) {
            // Release snap: bow kicks slightly up, draw hand recoils back.
            const k = (t - 0.5) / 0.12;
            const recoil = Math.sin(k * Math.PI);
            this.playerArmRight.rotation.x = -1.5 - 0.12 * recoil;
            this.playerArmLeft.rotation.x = -0.93 + 0.22 * k;
            this.playerArmLeft.rotation.z = 0.28 * (1 - 0.35 * k);
          } else if (t < 0.88) {
            const k = (t - 0.62) / 0.26;
            const ease = 1 - Math.pow(1 - k, 2);
            this.playerArmRight.rotation.x = -1.5 * (1 - ease);
            this.playerArmLeft.rotation.x = -0.71 * (1 - ease);
            this.playerArmLeft.rotation.z = 0.18 * (1 - ease);
          }
        } else {
          // Weighted wind-up -> fast downward strike -> brief follow-through -> recovery -> ready stance.
          if (t < 0.22) {
            const k = t / 0.22;
            const ease = k * k * (3 - 2 * k);
            this.playerArmRight.rotation.x = -1.85 * ease;
            this.playerArmRight.rotation.z = -0.22 * ease;
            this.playerGroup.rotation.x = -0.07 * ease;
            this.playerArmLeft.rotation.x = 0.22 * ease;
          } else if (t < 0.34) {
            const k = (t - 0.22) / 0.12;
            const ease = k * k;
            this.playerArmRight.rotation.x = -1.85 + 2.3 * ease;
            this.playerArmRight.rotation.z = -0.22 + 0.38 * ease;
            this.playerGroup.rotation.x = -0.07 + 0.18 * ease;
            this.playerArmLeft.rotation.x = 0.22 - 0.44 * ease;

            // Flash weapon/tool swing arc across the strike frame.
            const weaponColor =
              p.action === "mining"
                ? 0xffe4a1
                : p.action === "chopping"
                  ? 0xd6c79c
                  : p.equipment.weapon
                    ? ITEM_DEFS[p.equipment.weapon.itemId].color
                    : 0xf4f7fb;
            this.swingArcMesh.visible = true;
            this.swingArcMat.color.set(weaponColor);
            this.swingArcMat.opacity = Math.sin(k * Math.PI) * 0.65;
            this.swingArcMesh.rotation.x = -0.5 + k * 1.15;
          } else if (t < 0.48) {
            const k = (t - 0.34) / 0.14;
            this.playerArmRight.rotation.x = 0.45 - 0.22 * k;
            this.playerArmRight.rotation.z = 0.16 - 0.08 * k;
            this.playerGroup.rotation.x = 0.11 - 0.06 * k;
            this.playerArmLeft.rotation.x = -0.22 + 0.1 * k;
          } else if (t < 0.72) {
            const k = (t - 0.48) / 0.24;
            const ease = 1 - Math.pow(1 - k, 2);
            this.playerArmRight.rotation.x = 0.23 * (1 - ease);
            this.playerArmRight.rotation.z = 0.08 * (1 - ease);
            this.playerGroup.rotation.x = 0.05 * (1 - ease);
            this.playerArmLeft.rotation.x = -0.12 * (1 - ease);
          } else {
            // Subtle ready-stance breathing between swings.
            const breath = Math.sin(((t - 0.72) / 0.28) * Math.PI);
            this.playerArmRight.rotation.x = -0.14 * breath;
          }
        }
      } else if (p.action === "fishing") {
        // Forward cast lean with gentle rhythmic rod bobbing.
        this.playerArmRight.rotation.x = -0.78 - Math.sin(now * 0.004) * 0.1;
        this.playerArmLeft.rotation.x = -0.5 + Math.sin(now * 0.008) * 0.12;
        this.playerGroup.rotation.x = 0.08;
      } else if (
        p.activeStation === "cooking" ||
        p.activeStation === "anvil" ||
        p.activeStation === "furnace"
      ) {
        // Rhythmic crafting/cooking work motion while a station panel is open.
        const work = Math.sin(now * 0.007);
        this.playerArmRight.rotation.x = -0.85 + work * 0.28;
        this.playerArmLeft.rotation.x = -0.45 - work * 0.1;
        this.playerGroup.rotation.x = 0.06;
      }

      // Player hit recoil knockback when taking damage.
      if (this.playerHitSeenTick === -1) {
        this.playerHitSeenTick = p.lastHitTick;
      } else if (p.lastHitTick !== this.playerHitSeenTick) {
        this.playerHitSeenTick = p.lastHitTick;
        if (p.lastHitDamage > 0) {
          this.playerHitStartMs = now;
        }
      }
      const pHitAge = now - this.playerHitStartMs;
      if (pHitAge >= 0 && pHitAge < 160) {
        const recoil = Math.sin((pHitAge / 160) * Math.PI);
        this.playerGroup.rotation.x -= 0.24 * recoil;
      }

      const targetX = px;
      const targetY = elev + 0.7;
      const targetZ = pz;

      const horizDist = Math.cos(this.cameraPitch) * this.cameraDistance;
      this.camera.position.set(
        targetX + Math.sin(this.cameraYaw) * horizDist,
        targetY + Math.sin(this.cameraPitch) * this.cameraDistance,
        targetZ + Math.cos(this.cameraYaw) * horizDist
      );
      this.camera.lookAt(targetX, targetY, targetZ);
      this.skyDome?.position.copy(this.camera.position);
      this.cloudGroup.position.set(targetX, 0, targetZ);
      this.cloudGroup.rotation.y = now * 0.000012;

      // Gentle UV scroll on the shared water texture for living rivers and coastlines.
      const waterTex = getSurfaceTextures("water");
      waterTex.map.offset.x = (now * 0.00008) % 1;
      waterTex.map.offset.y = (now * 0.00005) % 1;
      waterTex.bumpMap.offset.x = (now * 0.00011) % 1;
      waterTex.bumpMap.offset.y = (-now * 0.00007) % 1;

      // Gently pulse ground items and blink them during the final 5 seconds before despawn.
      const warningTicks = Math.ceil(5000 / TICK_MS);
      for (const visual of this.groundItemVisuals.values()) {
        const ticksLeft = visual.despawnAtTick - this.latestSnapshot.tick;
        visual.group.position.y = visual.baseY + Math.sin(now * 0.004 + visual.group.position.x) * 0.025;
        if (ticksLeft <= warningTicks) {
          visual.group.visible = Math.floor(now / 180) % 2 === 0;
        } else {
          visual.group.visible = true;
        }
      }

      // Animate player-lit ground fire flames.
      for (const [id, visual] of this.fireVisuals.entries()) {
        const flicker = Math.sin(now * 0.015 + id * 1.7) * 0.14;
        const sway = Math.cos(now * 0.011 + id * 2.3) * 0.04;
        visual.flameOuter.scale.set(1 + sway, 1 + flicker, 1 - sway);
        visual.flameInner.scale.set(1 - sway, 1 + flicker * 1.3, 1 + sway);
      }

      // Animate traveling elemental spell projectiles.
      for (const visual of this.spellCastVisuals.values()) {
        const t = Math.min(1, Math.max(0, (now - visual.startTimeMs) / 420));
        const px = visual.fromX + (visual.toX - visual.fromX) * t;
        const pz = visual.fromZ + (visual.toZ - visual.fromZ) * t;
        const elev = this.tileElevations.get(`${Math.round(px)},${Math.round(pz)}`) ?? 0;
        const arc = Math.sin(t * Math.PI) * 0.35;
        visual.mesh.position.set(px, elev + 1.0 + arc, pz);
        const pulse = 1 + Math.sin(now * 0.03) * 0.18;
        visual.mesh.scale.setScalar(t < 0.98 ? pulse : 0.01);
      }

      // Animate floating combat hit-splats (rise, pop, fade out, dispose).
      const splatDurationMs = 950;
      for (let i = this.hitSplats.length - 1; i >= 0; i--) {
        const splat = this.hitSplats[i];
        const age = now - splat.startTimeMs;
        if (age >= splatDurationMs) {
          this.hitSplatGroup.remove(splat.sprite);
          splat.material.dispose();
          splat.texture.dispose();
          this.hitSplats.splice(i, 1);
          continue;
        }
        const t = Math.max(0, age / splatDurationMs);
        splat.sprite.position.set(splat.baseX, splat.baseY + t * 0.78, splat.baseZ);
        const popScale = t < 0.14 ? 0.62 + (t / 0.14) * 0.46 : t < 0.28 ? 1.08 - ((t - 0.14) / 0.14) * 0.12 : 0.96;
        splat.sprite.scale.set(0.5 * popScale, 0.5 * popScale, 1);
        splat.material.opacity = t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4);
      }

      // Anchor, fade out, and dispose overhead player chat bubbles.
      for (const [speakerKey, bubble] of this.chatBubbles) {
        const remaining = bubble.expiresAtMs - now;
        if (remaining <= 0) {
          this.chatBubbleGroup.remove(bubble.sprite);
          bubble.material.dispose();
          bubble.texture.dispose();
          this.chatBubbles.delete(speakerKey);
          continue;
        }
        let anchorPos: THREE.Vector3 | null = null;
        if (!bubble.isRemote) {
          anchorPos = this.playerGroup.position;
        } else {
          for (const group of this.remotePlayerVisuals.values()) {
            if (String(group.userData.name ?? "").trim().toLowerCase() === speakerKey) {
              anchorPos = group.position;
              break;
            }
          }
        }
        if (!anchorPos) {
          this.chatBubbleGroup.remove(bubble.sprite);
          bubble.material.dispose();
          bubble.texture.dispose();
          this.chatBubbles.delete(speakerKey);
          continue;
        }
        const popT = Math.min(1, (now - bubble.startTimeMs) / 140);
        const yOffset = (bubble.isRemote ? 2.75 : 2.45) + (1 - popT) * -0.14;
        bubble.sprite.position.set(anchorPos.x, anchorPos.y + yOffset, anchorPos.z);

        // Scale dynamically with camera distance so text stays constant in screen space across zoom levels.
        const dist = this.camera.position.distanceTo(bubble.sprite.position);
        const viewportH = Math.max(1, this.renderer.domElement.clientHeight);
        const worldPerCssPx =
          (2 * dist * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) / viewportH;
        const screenScale = 0.55;
        bubble.sprite.scale.set(
          bubble.canvasWidth * worldPerCssPx * screenScale,
          bubble.canvasHeight * worldPerCssPx * screenScale,
          1
        );
        bubble.material.opacity = remaining < 700 ? Math.max(0, remaining / 700) : 1;
      }

      // Smoothly interpolate wandering NPCs, hit recoil, death collapse, and idle breathing.
      for (const npc of this.latestSnapshot.npcs) {
        const visual = this.npcVisuals.get(npc.id);
        if (!visual) continue;

        if (npc.dead) {
          let diedAt = this.npcDeathStartMs.get(npc.id);
          if (diedAt === undefined) {
            diedAt = now;
            this.npcDeathStartMs.set(npc.id, diedAt);
          }
          const collapseAge = now - diedAt;
          if (collapseAge < 420) {
            const k = Math.min(1, collapseAge / 360);
            const ease = k * k;
            const nElev = this.tileElevations.get(`${npc.x},${npc.z}`) ?? 0;
            visual.visible = true;
            visual.position.set(npc.x, nElev - 0.14 * ease, npc.z);
            visual.rotation.z = ease * (Math.PI / 2);
            visual.scale.setScalar(1 - 0.18 * ease);
          } else {
            visual.visible = false;
          }
          continue;
        }

        // Clear death state on respawn.
        if (this.npcDeathStartMs.has(npc.id)) {
          this.npcDeathStartMs.delete(npc.id);
          visual.rotation.z = 0;
          visual.rotation.x = 0;
          visual.scale.set(1, 1, 1);
        }

        visual.visible = true;
        const nx = npc.prevX + (npc.x - npc.prevX) * alpha;
        const nz = npc.prevZ + (npc.z - npc.prevZ) * alpha;
        const nElev = this.tileElevations.get(`${npc.x},${npc.z}`) ?? 0;
        const moving = npc.prevX !== npc.x || npc.prevZ !== npc.z;
        const nBob = moving ? Math.abs(Math.sin(now * 0.015 + npc.id)) * 0.065 : 0;
        visual.position.set(nx, nElev + nBob, nz);
        visual.rotation.y = npc.facingAngle;

        this.updateNpcQuestMarker(npc, visual, now);

        // Track hit recoil when the NPC takes damage.
        let hitState = this.npcHitAnim.get(npc.id);
        if (!hitState) {
          hitState = { tick: npc.lastHitTick, startMs: -1000 };
          this.npcHitAnim.set(npc.id, hitState);
        } else if (npc.lastHitTick !== hitState.tick) {
          hitState.tick = npc.lastHitTick;
          if (npc.lastHitDamage > 0) {
            hitState.startMs = now;
          }
        }
        const hitAge = now - hitState.startMs;
        const recoil = hitAge >= 0 && hitAge < 160 ? Math.sin((hitAge / 160) * Math.PI) : 0;

        if (moving) {
          visual.rotation.z = Math.sin(now * 0.015 + npc.id) * 0.055;
          visual.rotation.x = 0.05 - 0.24 * recoil;
          visual.scale.set(1 + 0.06 * recoil, 1 - 0.06 * recoil, 1 + 0.06 * recoil);
        } else {
          visual.rotation.z = 0;
          visual.rotation.x = -0.24 * recoil;
          const breath = Math.sin(now * 0.0028 + npc.id * 1.7) * 0.018;
          visual.scale.set(1 + 0.06 * recoil, 1 + breath - 0.06 * recoil, 1 + 0.06 * recoil);
        }

        const hpBar = this.npcHpBars.get(npc.id);
        if (hpBar) {
          const showBar = npc.hp < npc.maxHp || this.latestSnapshot.tick - npc.lastHitTick <= 6;
          hpBar.barGroup.visible = showBar;
          if (showBar) {
            const pct = Math.max(0.01, npc.hp / Math.max(1, npc.maxHp));
            hpBar.fill.scale.x = pct;
            hpBar.fill.position.x = -0.32 * (1 - pct);
            hpBar.barGroup.lookAt(this.camera.position);
          }
        }
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  private updatePointer(event: PointerEvent | MouseEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.isOrbitDragging) {
      const dx = event.clientX - this.dragStartX;
      const dy = event.clientY - this.dragStartY;
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      this.cameraYaw -= dx * 0.008;
      this.cameraPitch = Math.max(0.32, Math.min(1.28, this.cameraPitch + dy * 0.006));
      return;
    }

    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const itemHits = this.raycaster.intersectObjects(this.groundItemHitMeshes, false);
    if (itemHits.length > 0 && this.latestSnapshot) {
      const { groundItemId, itemId } = itemHits[0].object.userData as {
        groundItemId: number;
        itemId: ItemId;
      };
      const itemState = this.latestSnapshot.groundItems.find((i) => i.id === groundItemId);
      const def = ITEM_DEFS[itemId];
      if (itemState) {
        const secondsLeft = Math.max(
          1,
          Math.ceil(((itemState.despawnAtTick - this.latestSnapshot.tick) * TICK_MS) / 1000)
        );
        this.onHoverLabel(`Take ${def.name} (${secondsLeft}s)`);
      } else {
        this.onHoverLabel(`Take ${def.name}`);
      }
      this.hoverMarker.visible = false;
      return;
    }

    const remoteHits = this.raycaster.intersectObjects(this.remotePlayerHitMeshes, false);
    if (remoteHits.length > 0) {
      const { playerName } = remoteHits[0].object.userData as { playerName: string };
      this.onHoverLabel(`${playerName} (Right-click for options)`);
      this.hoverMarker.visible = false;
      return;
    }

    const npcHits = this.raycaster.intersectObjects(this.npcHitMeshes, false);
    if (npcHits.length > 0) {
      const { npcId, npcKind } = npcHits[0].object.userData as { npcId: number; npcKind: NpcKind };
      const npcState = this.latestSnapshot?.npcs.find((n) => n.id === npcId);
      if (npcState && !npcState.dead) {
        const def = NPC_DEFS[npcKind];
        const lvlSuffix = def.combatLevel ? ` (Lvl ${def.combatLevel})` : "";
        this.onHoverLabel(`${def.interactLabel} ${def.name}${lvlSuffix}`);
        this.hoverMarker.visible = false;
        return;
      }
    }

    const fireHits = this.raycaster.intersectObjects(this.fireHitMeshes, false);
    if (fireHits.length > 0 && this.latestSnapshot) {
      const { fireId } = fireHits[0].object.userData as { fireId: number };
      const fireState = this.latestSnapshot.fires.find((f) => f.id === fireId);
      if (fireState) {
        const secondsLeft = Math.max(
          1,
          Math.ceil(((fireState.extinguishAtTick - this.latestSnapshot.tick) * TICK_MS) / 1000)
        );
        this.onHoverLabel(`Cook at Fire (${secondsLeft}s)`);
        this.hoverMarker.visible = false;
        return;
      }
    }

    const objHits = this.raycaster.intersectObjects(this.objectMeshes, false);
    if (objHits.length > 0 && objHits[0].object.visible) {
      const { objectId, objectKind } = objHits[0].object.userData as {
        objectId: number;
        objectKind: keyof typeof WORLD_OBJECT_DEFS;
      };
      const def = WORLD_OBJECT_DEFS[objectKind];
      const objState = this.latestSnapshot?.objects.find((o) => o.id === objectId);
      if (objState && objState.depleted) {
        this.onHoverLabel(def.oreItemId ? `${def.name} (depleted)` : `${def.name} stump`);
      } else if (def.interactLabel) {
        const reqLvl = def.fishingLevel ?? def.miningLevel ?? def.woodcuttingLevel;
        const lvlSuffix = reqLvl ? ` (Lvl ${reqLvl})` : "";
        this.onHoverLabel(`${def.interactLabel} ${def.name}${lvlSuffix}`);
      } else {
        this.onHoverLabel(`Examine ${def.name}`);
      }
      this.hoverMarker.visible = false;
      return;
    }

    const tileHits = this.raycaster.intersectObjects(this.tileMeshes, false);
    if (tileHits.length > 0) {
      const hit = tileHits[0];
      const data = hit.object.userData as {
        tileX?: number;
        tileZ?: number;
        terrain?: string;
        isContinuousTerrain?: boolean;
        defaultTerrain?: string;
      };
      const tileX = data.isContinuousTerrain ? Math.round(hit.point.x) : (data.tileX ?? 0);
      const tileZ = data.isContinuousTerrain ? Math.round(hit.point.z) : (data.tileZ ?? 0);
      const terrain =
        data.terrain ??
        this.tileTerrains.get(`${tileX},${tileZ}`) ??
        data.defaultTerrain ??
        "grass";
      const elev = this.tileElevations.get(`${tileX},${tileZ}`) ?? 0;
      this.hoverMarker.position.set(tileX, elev + 0.025, tileZ);
      this.hoverMarker.visible = terrain !== "water";
      this.onHoverLabel(terrain === "water" ? "Water" : `Walk here (${tileX}, ${tileZ})`);
    } else {
      this.hoverMarker.visible = false;
      this.onHoverLabel(null);
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    // Middle or right mouse drag rotates the camera.
    if (event.button === 1 || event.button === 2) {
      this.isOrbitDragging = true;
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      if (event.button === 2) {
        this.rightDownX = event.clientX;
        this.rightDownY = event.clientY;
      }
      return;
    }

    if (event.button !== 0) {
      return;
    }

    this.onPlayerContextMenu?.(null);

    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const itemHits = this.raycaster.intersectObjects(this.groundItemHitMeshes, false);
    if (itemHits.length > 0) {
      const { groundItemId } = itemHits[0].object.userData as { groundItemId: number };
      this.onCommand({ type: "pickup_item", groundItemId });
      return;
    }

    const remoteHits = this.raycaster.intersectObjects(this.remotePlayerHitMeshes, false);
    if (remoteHits.length > 0) {
      const { playerName } = remoteHits[0].object.userData as { playerName: string };
      this.onHoverLabel(`${playerName} (Right-click for options)`);
      this.hoverMarker.visible = false;
      return;
    }

    const npcHits = this.raycaster.intersectObjects(this.npcHitMeshes, false);
    if (npcHits.length > 0) {
      const { npcId } = npcHits[0].object.userData as { npcId: number };
      const npcState = this.latestSnapshot?.npcs.find((n) => n.id === npcId);
      if (npcState && !npcState.dead) {
        this.onCommand({ type: "interact_npc", npcId });
        return;
      }
    }

    const fireHits = this.raycaster.intersectObjects(this.fireHitMeshes, false);
    if (fireHits.length > 0) {
      const { fireId } = fireHits[0].object.userData as { fireId: number };
      this.onCommand({ type: "interact_fire", fireId });
      return;
    }

    const objHits = this.raycaster.intersectObjects(this.objectMeshes, false);
    if (objHits.length > 0 && objHits[0].object.visible) {
      const { objectId } = objHits[0].object.userData as { objectId: number };
      this.onCommand({ type: "interact_object", objectId });
      return;
    }

    const tileHits = this.raycaster.intersectObjects(this.tileMeshes, false);
    if (tileHits.length > 0) {
      const hit = tileHits[0];
      const data = hit.object.userData as {
        tileX?: number;
        tileZ?: number;
        isContinuousTerrain?: boolean;
      };
      const tileX = data.isContinuousTerrain ? Math.round(hit.point.x) : (data.tileX ?? 0);
      const tileZ = data.isContinuousTerrain ? Math.round(hit.point.z) : (data.tileZ ?? 0);
      this.onCommand({ type: "walk_to", target: { x: tileX, z: tileZ } });
    }
  };

  private handlePointerUp = (): void => {
    this.isOrbitDragging = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.cameraDistance = Math.max(7, Math.min(30, this.cameraDistance + event.deltaY * 0.015));
  };

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
    if (!this.onPlayerContextMenu) {
      return;
    }
    const moved = Math.hypot(event.clientX - this.rightDownX, event.clientY - this.rightDownY);
    if (moved > 6) {
      return;
    }
    this.updatePointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.remotePlayerHitMeshes, false);
    if (hits.length > 0) {
      const { playerId, playerName, playerX, playerZ } = hits[0].object.userData as {
        playerId: string;
        playerName: string;
        playerX: number;
        playerZ: number;
      };
      this.onPlayerContextMenu({
        playerId,
        playerName,
        x: Math.round(playerX),
        z: Math.round(playerZ),
        screenX: event.clientX,
        screenY: event.clientY
      });
    } else {
      this.onPlayerContextMenu(null);
    }
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") {
      return;
    }
    this.keysDown.add(event.code);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keysDown.delete(event.code);
  };

  private bindEvents(): void {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("pointerup", this.handlePointerUp);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);

    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.handleContextMenu);
  }
}
