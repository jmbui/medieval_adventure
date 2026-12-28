import {
  CHUNK_SIZE,
  SPAWN_TILE,
  STARTER_CHUNK,
  WORLD_CHUNKS_X
} from "../shared/data.ts";
import { NPC_DEFS } from "../shared/npcs.ts";
import type {
  BuildingRoof,
  NpcKind,
  NpcState,
  TerrainType,
  TileData,
  WorldChunk,
  WorldObjectKind,
  WorldObjectState
} from "../shared/types.ts";

export type WorldRegionId =
  | "starter_town"
  | "local_farm"
  | "monster_forest"
  | "mine"
  | "city"
  | "castle"
  | "port"
  | "river"
  | "coast"
  | "sea"
  | "wilderness";

export interface WorldRegionInfo {
  readonly id: WorldRegionId;
  readonly label: string;
}

export interface GlobalChunkResult extends WorldChunk {
  readonly cx: number;
  readonly cz: number;
  readonly originX: number;
  readonly originZ: number;
  readonly region: WorldRegionInfo;
}

/**
 * Deterministic 32-bit PRNG (Mulberry32) keyed per chunk coordinates and seed.
 */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Convert a chunk coordinate and base seed into a stable per-chunk seed.
 */
export function chunkSeed(cx: number, cz: number, worldSeed = 2032): number {
  return (worldSeed ^ Math.imul(cx + 11, 73856093) ^ Math.imul(cz + 17, 19349663)) >>> 0;
}

/**
 * Return the global tile coordinate of the Starter Town player spawn.
 */
export function getGlobalSpawnTile(): { readonly x: number; readonly z: number } {
  return {
    x: STARTER_CHUNK.cx * CHUNK_SIZE + SPAWN_TILE.x,
    z: STARTER_CHUNK.cz * CHUNK_SIZE + SPAWN_TILE.z
  };
}

/**
 * Classify a chunk `(cx, cz)` within the 10x10 world grid:
 * - Starter Town: bottom right (7..8, 7..8), core at (7, 8)
 * - Local Farm: just north of Starter Town (7..8, 5..6)
 * - Capital City & King's Castle: top center (3..5, 0..2)
 * - Sea & Royal Port: top right (7..9, 0..3) & port at (6, 2)
 * - Monster Forest: most of left half (0..3, 2..9)
 * - Mine Cave: inside the Monster Forest (1..2, 4..5)
 */
export function getChunkRegion(cx: number, cz: number): WorldRegionInfo {
  // King's Castle (north rise of capital)
  if (cz === 0 && cx >= 4 && cx <= 5) {
    return { id: "castle", label: "King's Castle" };
  }

  // Capital City (top center)
  if ((cz === 1 && cx >= 3 && cx <= 5) || (cz === 2 && cx >= 3 && cx <= 5)) {
    return { id: "city", label: "Capital City" };
  }

  // Sea (top right) & Royal Port
  if (cz <= 2 && cx >= 7) {
    return { id: "sea", label: "Northern Sea" };
  }
  if (cz === 3 && cx >= 8) {
    return { id: "sea", label: "Northern Sea" };
  }
  if (cx === 6 && cz <= 2) {
    return { id: "port", label: cz === 2 ? "Royal Port" : "Coastline" };
  }
  if ((cx === 7 && cz === 3) || (cx === 9 && cz === 4)) {
    return { id: "coast", label: "Coastline" };
  }

  // Mine cave inside the Monster Forest
  if (cx >= 1 && cx <= 2 && cz >= 4 && cz <= 5) {
    return { id: "mine", label: cx === 1 ? "Deep Mine Cave" : "Mine Cave Entrance" };
  }

  // Monster Forest (most of the left half)
  if (cx <= 3 && cz >= 2) {
    return { id: "monster_forest", label: cx === 0 ? "Deep Monster Forest" : "Monster Forest" };
  }
  if (cx <= 2 && cz <= 1) {
    return { id: "monster_forest", label: "Northern Woods" };
  }

  // Starter Town (bottom right)
  if (cx >= 7 && cx <= 8 && cz >= 7 && cz <= 8) {
    return { id: "starter_town", label: "Starter Town" };
  }

  // Local Farm (just north of Starter Town)
  if (cx >= 7 && cx <= 8 && cz >= 5 && cz <= 6) {
    return { id: "local_farm", label: "Local Farm" };
  }

  // Central valley / river basin
  if (cx >= 4 && cx <= 6 && cz >= 3 && cz <= 7) {
    return { id: "wilderness", label: "Riverlands" };
  }

  return { id: "wilderness", label: "Wilderness" };
}

/**
 * Determine whether a global tile belongs to the organic northeastern Sea.
 */
function isSeaTile(gx: number, gz: number): boolean {
  // Smooth diagonal bay curve from (cx=6.2, cz=0) down to (cx=10, cz=4.3)
  const wave = Math.sin(gz * 0.045) * 9 + Math.cos(gx * 0.05) * 7;
  const coastLine = (gx - 252) * 1.12 - gz + wave;
  return gx >= 248 && gz <= 178 && coastLine > 18;
}

/**
 * Determine whether a global tile falls inside the organic curved Mine Cave
 * nested within the Monster Forest around `(cx=1..2, cz=4..5)`.
 */
function isMineCaveFloor(gx: number, gz: number): boolean {
  const dx = (gx - 82) / 36;
  const dz = (gz - 200) / 34;
  const wobble = Math.sin(gx * 0.14) * 0.08 + Math.cos(gz * 0.13) * 0.08;
  return dx * dx + dz * dz + wobble < 0.92;
}

function isMineCaveRim(gx: number, gz: number): boolean {
  if (isMineCaveFloor(gx, gz)) return false;
  const dx = (gx - 82) / 40;
  const dz = (gz - 200) / 38;
  const wobble = Math.sin(gx * 0.14) * 0.08 + Math.cos(gz * 0.13) * 0.08;
  // Leave a clear eastern mouth facing the forest trail & Starter Town road.
  const isEastMouth = gx >= 112 && gz >= 194 && gz <= 206;
  if (isEastMouth) return false;
  return dx * dx + dz * dz + wobble < 0.96;
}

/**
 * Compute whether a global tile belongs to the winding river draining from the
 * southern foothills (`z=360`) all the way into the Northern Sea bay.
 */
function isRiverTile(gx: number, gz: number): boolean {
  if (gz < 80 || gz > 365) {
    return false;
  }
  const t = (gz - 80) / 285; // 0 (north in/at sea) -> 1 (south headwaters)
  const center =
    326 -
    Math.pow(t, 0.85) * 124 +
    Math.sin(gz * 0.028) * 16 +
    Math.cos(gz * 0.061) * 5;
  // Widen gently into an estuary mouth as it meets the Northern Sea.
  const halfWidth = t < 0.25 ? 4.8 - t * 6 : t > 0.88 ? 2.1 : 2.7;
  return Math.abs(gx - center) <= halfWidth;
}

/**
 * Helper: test distance from `(gx, gz)` to a naturally winding polyline segment.
 */
function nearCurvedSegment(
  gx: number,
  gz: number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  amp: number,
  freq: number,
  phase: number,
  halfWidth = 1.65
): boolean {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const lenSq = dx * dx + dz * dz;
  if (lenSq === 0) return Math.hypot(gx - x0, gz - z0) <= halfWidth;

  const t = Math.max(0, Math.min(1, ((gx - x0) * dx + (gz - z0) * dz) / lenSq));
  const len = Math.sqrt(lenSq);
  // Perpendicular unit vector
  const nx = -dz / len;
  const nz = dx / len;
  // Fade wave smoothly to 0 at both endpoints so junctions line up seamlessly
  const envelope = Math.sin(t * Math.PI);
  const wobble =
    envelope *
    amp *
    (Math.sin(t * Math.PI * freq + phase) + 0.35 * Math.sin(t * Math.PI * (freq * 2.1) - phase * 0.7));

  const cx = x0 + dx * t + nx * wobble;
  const cz = z0 + dz * t + nz * wobble;
  const localWidth = halfWidth + 0.25 * Math.sin(t * Math.PI * 5 + phase);
  return Math.hypot(gx - cx, gz - cz) <= localWidth;
}

/**
 * Check whether a global tile lies on the organic road network connecting
 * Starter Town, Local Farm, Capital City, Royal Port, Monster Forest, and Mine.
 */
function isPrimaryRoadTile(gx: number, gz: number): boolean {
  // 1. North road: starts outside Starter Town's north edge (299, 326) -> Local Farm
  if (nearCurvedSegment(gx, gz, 299, 326, 304, 224, 9, 2.0, 0.4, 1.6)) {
    return true;
  }

  // 2. Local Farm -> NW winding road -> Capital City south gate (180, 112)
  if (nearCurvedSegment(gx, gz, 304, 224, 180, 112, 13, 2.2, 1.1, 1.7)) {
    return true;
  }

  // 3. Capital City -> King's Castle north avenue (straight ceremonial road)
  if (Math.abs(gx - 180) <= 1 && gz >= 16 && gz <= 114) {
    return true;
  }

  // 4. Capital City -> Royal Port east coastal road
  if (nearCurvedSegment(gx, gz, 180, 88, 286, 86, 7, 1.8, 0.2, 1.65)) {
    return true;
  }

  // 5. West trail: starts outside Starter Town's west edge (280, 340) -> Monster Forest -> Mine Cave
  if (nearCurvedSegment(gx, gz, 280, 340, 198, 268, 12, 1.6, 0.8, 1.65)) {
    return true;
  }
  if (nearCurvedSegment(gx, gz, 198, 268, 116, 200, 13, 2.1, -0.5, 1.65)) {
    return true;
  }

  // 6. Capital City west gate -> Winding trail south -> Mine Cave entrance (116, 200)
  if (nearCurvedSegment(gx, gz, 130, 88, 144, 152, 9, 1.5, 0.9, 1.6)) {
    return true;
  }
  if (nearCurvedSegment(gx, gz, 144, 152, 116, 200, 8, 1.4, -0.6, 1.6)) {
    return true;
  }

  return false;
}

/**
 * Determine whether a global tile falls within the walled Capital City or King's Castle.
 */
function isCapitalStone(gx: number, gz: number): boolean {
  // Capital main courtyard & grid streets (x: 128..230, z: 48..112)
  if (gx >= 128 && gx <= 230 && gz >= 48 && gz <= 112) {
    const isBorder = gx <= 130 || gx >= 228 || gz <= 50 || gz >= 110;
    const isGrid = (gx - 128) % 20 <= 2 || (gz - 48) % 16 <= 2;
    const isSquare = Math.hypot(gx - 180, gz - 80) <= 16;
    return isBorder || isGrid || isSquare;
  }
  // King's Castle keep (x: 158..224, z: 8..44)
  if (gx >= 158 && gx <= 224 && gz >= 8 && gz <= 44) {
    return true;
  }
  return false;
}

/**
 * Generate a single deterministic `40 x 40` chunk at `(cx, cz)` using global
 * tile coordinates so adjacent chunks line up seamlessly across borders.
 */
export function generateWorldChunk(cx: number, cz: number, worldSeed = 2032): GlobalChunkResult {
  const size = CHUNK_SIZE;
  const originX = cx * size;
  const originZ = cz * size;
  const region = getChunkRegion(cx, cz);
  const rng = mulberry32(chunkSeed(cx, cz, worldSeed));
  const tiles: TileData[] = [];
  const spawn = getGlobalSpawnTile();

  for (let lz = 0; lz < size; lz++) {
    const gz = originZ + lz;

    for (let lx = 0; lx < size; lx++) {
      const gx = originX + lx;
      let terrain: TerrainType = "grass";
      let elevation = Math.round((Math.sin(gx * 0.14) * Math.cos(gz * 0.14) + 1) * 0.25 * 100) / 100;
      let walkable = true;

      const sea = isSeaTile(gx, gz);
      const river = !sea && isRiverTile(gx, gz);
      const road = isPrimaryRoadTile(gx, gz);
      const caveFloor = isMineCaveFloor(gx, gz);
      const caveRim = isMineCaveRim(gx, gz);

      if (sea && gx >= 278 && gx <= 326 && gz >= 82 && gz <= 89) {
        terrain = "bridge";
        elevation = 0.06;
        walkable = true;
      } else if (sea) {
        terrain = "water";
        elevation = -0.35;
        walkable = false;
      } else if (river && road) {
        terrain = "bridge";
        elevation = 0.08;
        walkable = true;
      } else if (river) {
        terrain = "water";
        elevation = -0.25;
        walkable = false;
      } else if (caveRim) {
        terrain = "stone";
        elevation = 0.85;
        walkable = false;
      } else if (caveFloor) {
        terrain = (gx + gz) % 4 === 0 ? "stone" : "dirt";
        elevation = -0.05;
        walkable = true;
      } else if (
        // Starter Town cobblestone central square + standalone building interior pads
        cx === STARTER_CHUNK.cx &&
        cz === STARTER_CHUNK.cz &&
        ((lx >= 16 && lx <= 23 && lz >= 17 && lz <= 23) || // Central plaza
          (lx >= 10 && lx <= 15 && lz >= 10 && lz <= 14) || // General Store floor
          (lx >= 23 && lx <= 28 && lz >= 10 && lz <= 14) || // Bank Hall floor
          (lx >= 26 && lx <= 31 && lz >= 18 && lz <= 23) || // Smithy floor
          (lx >= 6 && lx <= 10 && lz >= 23 && lz <= 27) || // Fisher's Hut floor
          (lx >= 21 && lx <= 25 && lz >= 26 && lz <= 30) || // Potter's & Storage Shed floor
          (lx >= 4 && lx <= 8 && lz >= 15 && lz <= 19) || // Woodsman Cottage floor
          (lx >= 12 && lx <= 16 && lz >= 26 && lz <= 30) || // Miner Cottage floor
          (lx >= 28 && lx <= 32 && lz >= 26 && lz <= 30)) // Mage Study floor
      ) {
        terrain = "stone";
        elevation = 0.03;
      } else if (isCapitalStone(gx, gz)) {
        terrain = "stone";
        elevation = gz <= 44 ? 0.18 : 0.04;
        // Thin outer castle wall leaving southern gate open
        const isCastleOuterWall =
          gz >= 8 &&
          gz <= 44 &&
          (gx === 158 || gx === 224 || gz === 8 || (gz === 44 && Math.abs(gx - 180) > 3));
        if (isCastleOuterWall) {
          walkable = false;
          elevation = 0.65;
        }
      } else if (
        // Royal Port wooden pier extending out over the Northern Sea shoreline
        gx >= 278 &&
        gx <= 326 &&
        gz >= 82 &&
        gz <= 89
      ) {
        terrain = "bridge";
        elevation = 0.06;
        walkable = true;
      } else if (road) {
        terrain = "dirt";
        elevation = 0.02;
      } else if (
        // Grain Mill stone courtyard in Local Farm (7, 5)
        cx === 7 &&
        cz === 5 &&
        lx >= 15 &&
        lx <= 21 &&
        lz >= 15 &&
        lz <= 21
      ) {
        terrain = "stone";
        elevation = 0.03;
      } else if (
        // Chicken Coop floor inside fenced yard in Local Farm (8, 6)
        cx === 8 &&
        cz === 6 &&
        lx >= 14 &&
        lx <= 19 &&
        lz >= 10 &&
        lz <= 14
      ) {
        terrain = "stone";
        elevation = 0.03;
      } else if (
        region.id === "local_farm" &&
        cx === 7 &&
        cz === 6 &&
        lx >= 8 &&
        lx <= 28 &&
        lz >= 10 &&
        lz <= 26 &&
        lz % 2 === 0
      ) {
        terrain = "dirt";
        elevation = 0.02;
      }

      tiles.push({ x: gx, z: gz, terrain, elevation, walkable });
    }
  }

  const objects: WorldObjectState[] = [];
  const npcs: NpcState[] = [];
  const roofs: BuildingRoof[] = [];
  const occupied = new Set<string>();
  const baseObjId = (cz * WORLD_CHUNKS_X + cx) * 1000 + 1;
  let nextObjOffset = 0;
  let nextNpcOffset = 0;

  const key = (gx: number, gz: number): string => `${gx},${gz}`;
  const getTile = (gx: number, gz: number): TileData | undefined => {
    const lx = gx - originX;
    const lz = gz - originZ;
    if (lx < 0 || lz < 0 || lx >= size || lz >= size) {
      return undefined;
    }
    return tiles[lz * size + lx];
  };

  const tryPlace = (kind: WorldObjectKind, gx: number, gz: number): boolean => {
    const tile = getTile(gx, gz);
    if (!tile || !tile.walkable || tile.terrain === "bridge") {
      return false;
    }
    if (gx === spawn.x && gz === spawn.z) {
      return false;
    }
    const k = key(gx, gz);
    if (occupied.has(k)) {
      return false;
    }
    occupied.add(k);
    objects.push({
      id: baseObjId + nextObjOffset++,
      kind,
      x: gx,
      z: gz,
      depleted: false,
      respawnAtTick: 0
    });
    return true;
  };

  const trySpawnNpc = (kind: NpcKind, gx: number, gz: number): void => {
    const canOccupy = (tx: number, tz: number): boolean => {
      const tile = getTile(tx, tz);
      return Boolean(tile && tile.walkable && !occupied.has(key(tx, tz)));
    };
    let sx = gx;
    let sz = gz;
    if (!canOccupy(sx, sz)) {
      let found = false;
      for (let r = 1; r <= 3 && !found; r++) {
        for (let dz = -r; dz <= r && !found; dz++) {
          for (let dx = -r; dx <= r && !found; dx++) {
            if (canOccupy(gx + dx, gz + dz)) {
              sx = gx + dx;
              sz = gz + dz;
              found = true;
            }
          }
        }
      }
      if (!found) {
        return;
      }
    }
    const maxHp = NPC_DEFS[kind].maxHp ?? 10;
    npcs.push({
      id: baseObjId + 500 + nextNpcOffset++,
      kind,
      x: sx,
      z: sz,
      prevX: sx,
      prevZ: sz,
      homeX: sx,
      homeZ: sz,
      facingAngle: 0,
      wanderCooldownTicks: 3 + Math.floor(rng() * 5),
      hp: maxHp,
      maxHp,
      dead: false,
      respawnAtTick: 0,
      lastHitTick: -10,
      lastHitDamage: 0
    });
  };

  // Starter Town core chunk (7, 8) — clean standalone buildings with clear streets
  if (cx === STARTER_CHUNK.cx && cz === STARTER_CHUNK.cz) {
    const placeBuilding = (
      lx0: number,
      lz0: number,
      w: number,
      h: number,
      wallKind: "town_wall" | "timber_wall",
      doorLx: number,
      doorLz: number,
      roofStyle: BuildingRoof["style"]
    ): void => {
      for (let dz = 0; dz < h; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const isPerimeter = dx === 0 || dz === 0 || dx === w - 1 || dz === h - 1;
          if (!isPerimeter) continue;
          const lx = lx0 + dx;
          const lz = lz0 + dz;
          if (lx === doorLx && lz === doorLz) continue;
          tryPlace(wallKind, originX + lx, originZ + lz);
        }
      }
      roofs.push({
        x0: originX + lx0,
        z0: originZ + lz0,
        x1: originX + lx0 + w - 1,
        z1: originZ + lz0 + h - 1,
        style: roofStyle,
        doorX: originX + doorLx,
        doorZ: originZ + doorLz
      });
    };

    // Central Town Square features (spawn is at local (18, 20))
    tryPlace("campfire", originX + 20, originZ + 20);
    tryPlace("altar", originX + 22, originZ + 21);
    tryPlace("well", originX + 19, originZ + 22);
    tryPlace("lantern", originX + 16, originZ + 17);
    tryPlace("lantern", originX + 23, originZ + 17);
    tryPlace("lantern", originX + 16, originZ + 23);
    tryPlace("lantern", originX + 23, originZ + 23);

    // 1. General Store (NW of square, door facing south)
    placeBuilding(10, 10, 6, 5, "timber_wall", 13, 14, "tile");
    trySpawnNpc("shopkeeper", originX + 12, originZ + 12);

    // 2. Bank Hall (NE of square, stone, door facing south)
    placeBuilding(23, 10, 6, 5, "town_wall", 25, 14, "slate");
    tryPlace("bank_booth", originX + 26, originZ + 12);
    trySpawnNpc("banker", originX + 24, originZ + 12);

    // 3. Smithy (E of square, stone, door facing west onto plaza)
    placeBuilding(26, 18, 6, 6, "town_wall", 26, 20, "tile");
    tryPlace("furnace", originX + 29, originZ + 19);
    tryPlace("anvil", originX + 29, originZ + 21);
    trySpawnNpc("blacksmith", originX + 27, originZ + 20);

    // 4. Small Fisher's Hut (W side near river trail, door facing east)
    placeBuilding(6, 23, 5, 5, "timber_wall", 10, 25, "thatch");
    trySpawnNpc("fisher", originX + 11, originZ + 25);

    // 5. Potter's & Storage Shed (S-center, door facing north)
    placeBuilding(21, 26, 5, 5, "timber_wall", 23, 26, "thatch");
    tryPlace("potter_wheel", originX + 22, originZ + 28);
    tryPlace("chest", originX + 24, originZ + 28);
    trySpawnNpc("potter", originX + 23, originZ + 24);

    // 6. Generic NPC House — Woodsman's Cottage (NW edge, door facing east)
    placeBuilding(4, 15, 5, 5, "timber_wall", 8, 17, "thatch");
    trySpawnNpc("woodsman", originX + 10, originZ + 17);

    // 7. Generic NPC House — Miner's Cottage (SW edge, door facing north)
    placeBuilding(12, 26, 5, 5, "timber_wall", 14, 26, "thatch");
    trySpawnNpc("miner", originX + 14, originZ + 24);

    // 8. Generic NPC House — Mage's Study (SE edge, stone, door facing west)
    placeBuilding(28, 26, 5, 5, "town_wall", 28, 28, "slate");
    trySpawnNpc("mage_trainer", originX + 26, originZ + 28);

    // 9 & 10. Town Priest (Altar) & Town Guard (Square entrance)
    trySpawnNpc("priest", originX + 22, originZ + 19);
    trySpawnNpc("guard", originX + 18, originZ + 16);

    // Starter gathering nodes neatly outside the town ring
    tryPlace("pine_tree", originX + 17, originZ + 8);
    tryPlace("pine_tree", originX + 34, originZ + 15);
    tryPlace("oak_tree", originX + 3, originZ + 22);
    tryPlace("copper_rock", originX + 33, originZ + 24);
    tryPlace("tin_rock", originX + 35, originZ + 24);
    tryPlace("clay_rock", originX + 4, originZ + 28);
    trySpawnNpc("chicken", originX + 32, originZ + 19);
    trySpawnNpc("imp", originX + 33, originZ + 28);
    trySpawnNpc("crab", originX + 3, originZ + 29);
  } else if (region.id === "local_farm") {
    const placeFenceRect = (
      lx0: number,
      lz0: number,
      lx1: number,
      lz1: number,
      gates: readonly [number, number][]
    ): void => {
      const gateSet = new Set(gates.map(([gx, gz]) => `${gx},${gz}`));
      for (let lx = lx0; lx <= lx1; lx++) {
        if (!gateSet.has(`${lx},${lz0}`)) tryPlace("fence", originX + lx, originZ + lz0);
        if (!gateSet.has(`${lx},${lz1}`)) tryPlace("fence", originX + lx, originZ + lz1);
      }
      for (let lz = lz0 + 1; lz < lz1; lz++) {
        if (!gateSet.has(`${lx0},${lz}`)) tryPlace("fence", originX + lx0, originZ + lz);
        if (!gateSet.has(`${lx1},${lz}`)) tryPlace("fence", originX + lx1, originZ + lz);
      }
    };

    if (cx === 7 && cz === 5) {
      // Grain Mill courtyard & windmill tower
      tryPlace("grain_mill", originX + 18, originZ + 18);
      tryPlace("lantern", originX + 16, originZ + 20);
      tryPlace("lantern", originX + 20, originZ + 20);
      for (let i = 0; i < 6; i++) {
        tryPlace("pine_tree", originX + 4 + Math.floor(rng() * 8), originZ + 4 + Math.floor(rng() * 28));
      }
    } else if (cx === 7 && cz === 6) {
      // Fenced Wheat Field with pickable golden wheat rows
      placeFenceRect(6, 8, 30, 28, [
        [18, 8],
        [19, 8],
        [30, 18],
        [30, 19]
      ]);
      for (let lz = 10; lz <= 26; lz += 2) {
        for (let lx = 8; lx <= 28; lx += 2) {
          tryPlace("wheat", originX + lx, originZ + lz);
        }
      }
    } else if (cx === 8 && cz === 6) {
      // Chicken Coop & Fenced-in Yard
      placeFenceRect(6, 8, 28, 26, [
        [6, 17],
        [6, 18],
        [17, 26]
      ]);
      // Standalone compact timber Chicken Coop inside the yard
      for (let lx = 14; lx <= 19; lx++) {
        tryPlace("timber_wall", originX + lx, originZ + 10);
        if (lx !== 16) tryPlace("timber_wall", originX + lx, originZ + 14);
      }
      for (let lz = 11; lz <= 13; lz++) {
        tryPlace("timber_wall", originX + 14, originZ + lz);
        tryPlace("timber_wall", originX + 19, originZ + lz);
      }
      roofs.push({
        x0: originX + 14,
        z0: originZ + 10,
        x1: originX + 19,
        z1: originZ + 14,
        style: "thatch",
        doorX: originX + 16,
        doorZ: originZ + 14
      });
      for (let i = 0; i < 6; i++) {
        trySpawnNpc(
          "chicken",
          originX + 9 + Math.floor(rng() * 16),
          originZ + 16 + Math.floor(rng() * 8)
        );
      }
    } else if (cx === 8 && cz === 5) {
      // Fenced Cow Pasture with Cows
      placeFenceRect(6, 8, 30, 28, [
        [6, 18],
        [6, 19],
        [18, 28],
        [19, 28]
      ]);
      for (let i = 0; i < 6; i++) {
        trySpawnNpc(
          "cow",
          originX + 9 + Math.floor(rng() * 18),
          originZ + 11 + Math.floor(rng() * 14)
        );
      }
    }
  } else if (region.id === "monster_forest" || region.id === "mine") {
    // Populate Mine Cave floor with tiered ore veins, lanterns, and cave guardians
    if (region.id === "mine") {
      // Guide lanterns flanking the mine cave mouth and deep chamber
      if (isMineCaveFloor(108, 195)) tryPlace("lantern", 108, 195);
      if (isMineCaveFloor(108, 205)) tryPlace("lantern", 108, 205);
      if (isMineCaveFloor(90, 196)) tryPlace("lantern", 90, 196);
      if (isMineCaveFloor(90, 204)) tryPlace("lantern", 90, 204);
      if (isMineCaveFloor(66, 198)) tryPlace("lantern", 66, 198);
      if (isMineCaveFloor(66, 203)) tryPlace("lantern", 66, 203);

      for (let i = 0; i < 46; i++) {
        const gx = originX + 2 + Math.floor(rng() * 36);
        const gz = originZ + 2 + Math.floor(rng() * 36);
        if (isMineCaveFloor(gx, gz)) {
          const isDeep = gx < 76;
          const roll = rng();
          const rock: WorldObjectKind = isDeep
            ? roll < 0.34
              ? "mithril_rock"
              : roll < 0.66
                ? "gold_rock"
                : "silver_rock"
            : roll < 0.28
              ? "copper_rock"
              : roll < 0.54
                ? "tin_rock"
                : roll < 0.78
                  ? "iron_rock"
                  : "coal_rock";
          tryPlace(rock, gx, gz);
        } else {
          // Forest surrounding the cave rim
          tryPlace(rng() < 0.5 ? "oak_tree" : "willow_tree", gx, gz);
        }
      }
      if (cx === 1) {
        trySpawnNpc("rock_golem", originX + 24, originZ + 18);
        trySpawnNpc("rock_golem", originX + 28, originZ + 24);
      } else {
        trySpawnNpc("cave_spider", originX + 16, originZ + 16);
        trySpawnNpc("cave_spider", originX + 24, originZ + 15);
        trySpawnNpc("skeleton", originX + 22, originZ + 22);
      }
    } else {
      // Monster Forest covering most of the left half of the world
      const count = cx <= 1 ? 58 : 42;
      for (let i = 0; i < count; i++) {
        const gx = originX + 2 + Math.floor(rng() * 36);
        const gz = originZ + 2 + Math.floor(rng() * 36);
        const roll = rng();
        const tree: WorldObjectKind =
          cx === 0
            ? roll < 0.45
              ? "yew_tree"
              : "maple_tree"
            : cx === 1
              ? roll < 0.5
                ? "maple_tree"
                : "cherry_tree"
              : roll < 0.38
                ? "oak_tree"
                : roll < 0.7
                  ? "willow_tree"
                  : "pine_tree";
        tryPlace(tree, gx, gz);
      }
      const monsterCount = cx <= 1 ? 5 : 3;
      for (let i = 0; i < monsterCount; i++) {
        const kind: NpcKind =
          cx === 0
            ? i === 0
              ? "hill_giant"
              : i === 1
                ? "bear"
                : i === 2
                  ? "dark_wizard"
                  : "skeleton"
            : cx === 1
              ? i === 0
                ? "dark_wizard"
                : i % 2 === 0
                  ? "wolf"
                  : "bandit"
              : i === 0
                ? "bandit"
                : i === 1
                  ? "thug"
                  : i % 2 === 0
                    ? "boar"
                    : "goblin";
        trySpawnNpc(kind, originX + 6 + Math.floor(rng() * 28), originZ + 6 + Math.floor(rng() * 28));
      }
    }
  } else if (region.id === "wilderness" || region.id === "coast") {
    for (let i = 0; i < 16; i++) {
      const gx = originX + 2 + Math.floor(rng() * 36);
      const gz = originZ + 2 + Math.floor(rng() * 36);
      const tile = getTile(gx, gz);
      if (tile && tile.terrain === "grass") {
        tryPlace(rng() < 0.7 ? "pine_tree" : "rock", gx, gz);
      }
    }
    if (region.id === "wilderness") {
      const wRoll = rng();
      const wildKind: NpcKind =
        wRoll < 0.25 ? "imp" : wRoll < 0.5 ? "boar" : wRoll < 0.72 ? "thug" : wRoll < 0.88 ? "bandit" : "hill_giant";
      trySpawnNpc(wildKind, originX + 18, originZ + 20);
    } else if (region.id === "coast") {
      trySpawnNpc("crab", originX + 14, originZ + 18);
      trySpawnNpc("crab", originX + 20, originZ + 24);
    }
  }

  return { cx, cz, originX, originZ, size, tiles, objects, npcs, roofs, region };
}
