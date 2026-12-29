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
  // King's Castle keep (x: 158..236, z: 2..44)
  if (gx >= 158 && gx <= 236 && gz >= 2 && gz <= 44) {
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
          gz >= 2 &&
          gz <= 44 &&
          (gx === 158 || gx === 236 || gz === 2 || (gz === 44 && Math.abs(gx - 180) > 3));
        if (isCastleOuterWall) {
          walkable = false;
          elevation = 0.65;
        }
      } else if (
        // Royal Port wooden pier extending across the river estuary into the Northern Sea
        gx >= 278 &&
        gx <= 356 &&
        gz >= 82 &&
        gz <= 89
      ) {
        terrain = "bridge";
        elevation = 0.06;
        walkable = true;
      } else if (road) {
        terrain = "dirt";
        elevation =
          region.id === "castle"
            ? 0.18
            : region.id === "city"
              ? 0.04
              : region.id === "starter_town"
                ? 0.03
                : 0.02;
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
      } else if (region.id === "starter_town") {
        // Keep Starter Town ground flat for clean buildings, walls, and walkways.
        elevation = 0.03;
      } else if (region.id === "city") {
        // Keep Capital City ground completely flat (matching roads and plazas).
        elevation = 0.04;
      } else if (region.id === "castle") {
        // Keep King's Castle courtyard on a uniform elevated plateau.
        elevation = 0.18;
      } else if (region.id === "port" && cz === 2) {
        // Flatten Royal Port quay to meet the wooden pier cleanly.
        elevation = 0.05;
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

  const tryPlaceWater = (kind: WorldObjectKind, gx: number, gz: number): boolean => {
    const tile = getTile(gx, gz);
    if (!tile || tile.terrain !== "water") {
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

  const tryPlacePier = (kind: WorldObjectKind, gx: number, gz: number): boolean => {
    const tile = getTile(gx, gz);
    if (!tile || tile.terrain !== "bridge") {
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
      roofStyle: BuildingRoof["style"],
      stories: BuildingRoof["stories"] = 1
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
        stories,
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

    // 2. Bank Hall (NE of square, 2-story stone hall, door facing south + vault basement)
    placeBuilding(23, 10, 6, 5, "town_wall", 25, 14, "slate", 2);
    tryPlace("bank_booth", originX + 26, originZ + 12);
    tryPlace("stairs_down", originX + 27, originZ + 11);
    trySpawnNpc("banker", originX + 24, originZ + 12);

    // Starter Town Bank Vault Basement (enclosed underground chamber at lx: 31..37, lz: 2..8)
    placeBuilding(31, 2, 7, 7, "town_wall", 32, 7, "slate", 1);
    tryPlace("town_wall", originX + 32, originZ + 7);
    tryPlace("stairs_up", originX + 32, originZ + 7);
    tryPlace("chest", originX + 35, originZ + 4);
    tryPlace("gold_rock", originX + 36, originZ + 4);
    tryPlace("crate", originX + 33, originZ + 4);
    tryPlace("barrel", originX + 36, originZ + 6);
    tryPlace("lantern", originX + 34, originZ + 6);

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
      tryPlace("hay_bale", originX + 15, originZ + 17);
      tryPlace("hay_bale", originX + 15, originZ + 18);
      tryPlace("barrel", originX + 21, originZ + 17);
      tryPlace("crate", originX + 21, originZ + 18);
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
      tryPlace("hay_bale", originX + 9, originZ + 7);
      tryPlace("hay_bale", originX + 10, originZ + 7);
      tryPlace("hay_bale", originX + 27, originZ + 7);
      tryPlace("crate", originX + 21, originZ + 7);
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
      tryPlace("hay_bale", originX + 12, originZ + 12);
      tryPlace("crate", originX + 21, originZ + 12);
      tryPlace("barrel", originX + 21, originZ + 13);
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
      tryPlace("hay_bale", originX + 12, originZ + 11);
      tryPlace("hay_bale", originX + 13, originZ + 11);
      tryPlace("hay_bale", originX + 24, originZ + 23);
      tryPlace("barrel", originX + 10, originZ + 24);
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

      // Continuous mine cart rail track running east-west through the cave (walkable)
      for (let gx = 62; gx <= 108; gx++) {
        if (gx >= originX && gx < originX + CHUNK_SIZE && isMineCaveFloor(gx, 200)) {
          tryPlace("rail_track", gx, 200);
        }
      }
      // Parked ore mine carts & supply props
      if (isMineCaveFloor(106, 198)) tryPlace("mine_cart", 106, 198);
      if (isMineCaveFloor(62, 199)) tryPlace("mine_cart", 62, 199);
      if (isMineCaveFloor(105, 203)) tryPlace("crate", 105, 203);
      if (isMineCaveFloor(104, 203)) tryPlace("barrel", 104, 203);
      if (isMineCaveFloor(89, 203)) tryPlace("crate", 89, 203);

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
  } else if (region.id === "castle" || region.id === "city") {
    const placeCityBuilding = (
      lx0: number,
      lz0: number,
      w: number,
      h: number,
      wallKind: "town_wall" | "timber_wall",
      doorLx: number,
      doorLz: number,
      roofStyle: BuildingRoof["style"],
      stories: BuildingRoof["stories"] = 1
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
        stories,
        doorX: originX + doorLx,
        doorZ: originZ + doorLz
      });
    };

    if (cx === 4 && cz === 0) {
      // Grand King's Castle — Ground Floor (35x31 keep at gx: 163..197, gz: 4..34)
      for (let dz = 0; dz < 31; dz++) {
        for (let dx = 0; dx < 35; dx++) {
          const isPerimeter = dx === 0 || dz === 0 || dx === 34 || dz === 30;
          if (!isPerimeter) continue;
          const lx = 3 + dx;
          const lz = 4 + dz;
          // Wide 3-tile grand southern entrance gate
          if (lz === 34 && lx >= 19 && lx <= 21) continue;
          tryPlace("town_wall", originX + lx, originZ + lz);
        }
      }
      roofs.push({
        x0: originX + 3,
        z0: originZ + 4,
        x1: originX + 37,
        z1: originZ + 34,
        style: "slate",
        stories: 3,
        doorX: originX + 20,
        doorZ: originZ + 34
      });

      // Royal crimson-and-gold carpet from southern gate straight to Throne Dais
      for (let lz = 7; lz <= 34; lz++) {
        for (let lx = 19; lx <= 21; lx++) {
          tryPlace("carpet", originX + lx, originZ + lz);
        }
      }
      // Cross-carpet leading to Dining Hall (west) & Royal Kitchen (east)
      for (let lx = 12; lx <= 27; lx++) {
        tryPlace("carpet", originX + lx, originZ + 21);
      }

      // North Hall — Royal Library (east stacks, reading table & Archivist Elara; King Aldric is on Floor 2)
      tryPlace("altar", originX + 20, originZ + 6);
      tryPlace("bookshelf", originX + 17, originZ + 6);
      tryPlace("bookshelf", originX + 23, originZ + 6);
      for (const bx of [26, 28, 30, 32, 34]) {
        tryPlace("bookshelf", originX + bx, originZ + 6);
        tryPlace("bookshelf", originX + bx, originZ + 9);
      }
      for (const bz of [11, 12]) {
        tryPlace("bookshelf", originX + 35, originZ + bz);
      }
      // Cozy library reading nook
      tryPlace("dining_table", originX + 27, originZ + 12);
      tryPlace("dining_table", originX + 28, originZ + 12);
      tryPlace("chair", originX + 26, originZ + 12);
      tryPlace("chair", originX + 29, originZ + 12);
      trySpawnNpc("librarian", originX + 31, originZ + 11);
      tryPlace("lantern", originX + 25, originZ + 11);
      tryPlace("lantern", originX + 33, originZ + 11);
      tryPlace("armor_stand", originX + 14, originZ + 7);
      tryPlace("lantern", originX + 17, originZ + 12);
      tryPlace("lantern", originX + 23, originZ + 12);
      tryPlace("lantern", originX + 17, originZ + 28);
      tryPlace("lantern", originX + 23, originZ + 28);
      tryPlace("lantern", originX + 18, originZ + 37);
      tryPlace("lantern", originX + 22, originZ + 37);

      // North-West Wing — Knight's Armor Hall
      for (const ax of [6, 8, 10, 12]) {
        tryPlace("armor_stand", originX + ax, originZ + 7);
        tryPlace("armor_stand", originX + ax, originZ + 11);
      }
      tryPlace("chest", originX + 6, originZ + 9);

      // West Wing — Royal Dining / Banquet Hall (one grand continuous banquet table with chairs!)
      for (let tz = 18; tz <= 24; tz++) {
        tryPlace("dining_table", originX + 9, originZ + tz);
        tryPlace("dining_table", originX + 10, originZ + tz);
        tryPlace("chair", originX + 8, originZ + tz);
        tryPlace("chair", originX + 11, originZ + tz);
      }
      tryPlace("barrel", originX + 5, originZ + 17);
      tryPlace("barrel", originX + 5, originZ + 18);
      tryPlace("crate", originX + 5, originZ + 27);
      tryPlace("lantern", originX + 7, originZ + 17);
      tryPlace("lantern", originX + 12, originZ + 25);

      // East Wing — Compact, well-stocked Royal Kitchen
      tryPlace("range", originX + 29, originZ + 19);
      tryPlace("shelf", originX + 31, originZ + 19);
      tryPlace("range", originX + 33, originZ + 19);
      tryPlace("shelf", originX + 35, originZ + 19);
      tryPlace("shelf", originX + 35, originZ + 20);
      tryPlace("cupboard", originX + 35, originZ + 22);
      tryPlace("cupboard", originX + 28, originZ + 23);
      tryPlace("cupboard", originX + 28, originZ + 24);
      tryPlace("shelf", originX + 28, originZ + 26);
      // Kitchen prep tables
      tryPlace("dining_table", originX + 31, originZ + 23);
      tryPlace("dining_table", originX + 32, originZ + 23);
      tryPlace("dining_table", originX + 30, originZ + 25);
      tryPlace("well", originX + 35, originZ + 25);
      tryPlace("barrel", originX + 34, originZ + 26);
      tryPlace("crate", originX + 33, originZ + 26);
      tryPlace("lantern", originX + 31, originZ + 21);
      trySpawnNpc("citizen", originX + 31, originZ + 25);

      // Grand Staircase leading up to Floor 2 (Upper Royal Floor)
      tryPlace("stairs_up", originX + 35, originZ + 31);
      tryPlace("lantern", originX + 33, originZ + 31);

      // Interior room walls separating Throne Hall, Armory, Dining Hall, Kitchen & Stair Foyer
      for (let lx = 4; lx <= 36; lx++) {
        // Horizontal wall at lz = 14 (keep doors at lx 10, 19..21, 30)
        if ((lx >= 19 && lx <= 21) || lx === 10 || lx === 30) continue;
        tryPlace("town_wall", originX + lx, originZ + 14);
      }
      for (let lz = 5; lz <= 33; lz++) {
        // West wing wall at lx = 16 (keep doors at lz 9, 21)
        if (lz === 9 || lz === 21 || lz === 14) continue;
        tryPlace("town_wall", originX + 16, originZ + lz);
      }
      // Compact kitchen enclosure (lx: 27..36, lz: 17..28)
      for (let lx = 27; lx <= 36; lx++) {
        // Kitchen north wall at lz = 17 (keep door at lx 31)
        if (lx === 31) continue;
        tryPlace("town_wall", originX + lx, originZ + 17);
      }
      for (let lz = 18; lz <= 28; lz++) {
        // Kitchen west wall at lx = 27 (keep door at lz 21)
        if (lz === 21) continue;
        tryPlace("town_wall", originX + 27, originZ + lz);
      }
      for (let lx = 28; lx <= 36; lx++) {
        // Kitchen south wall at lz = 28 (keep door at lx 31 to stair foyer)
        if (lx === 31) continue;
        tryPlace("town_wall", originX + lx, originZ + 28);
      }
    } else if (cx === 5 && cz === 0) {
      // Grand King's Castle — Floor 2 (Upper Royal Floor, 31x25 keep at gx: 204..234, gz: 6..30)
      for (let dz = 0; dz < 25; dz++) {
        for (let dx = 0; dx < 31; dx++) {
          const isPerimeter = dx === 0 || dz === 0 || dx === 30 || dz === 24;
          if (!isPerimeter) continue;
          tryPlace("town_wall", originX + 4 + dx, originZ + 6 + dz);
        }
      }
      roofs.push({
        x0: originX + 4,
        z0: originZ + 6,
        x1: originX + 34,
        z1: originZ + 30,
        style: "slate",
        stories: 3,
        doorX: originX + 7,
        doorZ: originZ + 26
      });

      // Upper Gallery crimson-and-gold carpet
      for (let lx = 8; lx <= 30; lx++) {
        tryPlace("carpet", originX + lx, originZ + 17);
        tryPlace("carpet", originX + lx, originZ + 18);
      }
      for (let lz = 9; lz <= 26; lz++) {
        tryPlace("carpet", originX + 18, originZ + lz);
        tryPlace("carpet", originX + 19, originZ + lz);
      }

      // Staircase back down to Ground Floor
      tryPlace("stairs_down", originX + 7, originZ + 26);
      tryPlace("lantern", originX + 9, originZ + 26);

      // Upper Knight's Armory (west)
      for (const ax of [7, 9, 11, 13, 15]) {
        tryPlace("armor_stand", originX + ax, originZ + 9);
        tryPlace("armor_stand", originX + ax, originZ + 13);
      }
      tryPlace("chest", originX + 7, originZ + 11);
      trySpawnNpc("guard", originX + 13, originZ + 19);

      // Upper Council & Banquet Hall (east)
      for (const tz of [10, 12, 14, 21, 23, 25]) {
        tryPlace("dining_table", originX + 24, originZ + tz);
        tryPlace("dining_table", originX + 29, originZ + tz);
      }
      tryPlace("lantern", originX + 26, originZ + 9);
      tryPlace("lantern", originX + 26, originZ + 27);
      trySpawnNpc("citizen", originX + 26, originZ + 19);

      // Formal Royal Throne Room (north center) — King Aldric & royal guards
      tryPlace("throne", originX + 19, originZ + 8);
      trySpawnNpc("king", originX + 19, originZ + 10);
      trySpawnNpc("guard", originX + 17, originZ + 10);
      trySpawnNpc("guard", originX + 21, originZ + 10);
      tryPlace("armor_stand", originX + 16, originZ + 8);
      tryPlace("armor_stand", originX + 22, originZ + 8);

      // Interior room walls separating Armory, Royal Sanctuary, Gallery & Council Hall
      for (let lx = 5; lx <= 33; lx++) {
        // North wall at lz = 15 (keep doors at lx 11, 18..19, 26)
        if ((lx >= 18 && lx <= 19) || lx === 11 || lx === 26) continue;
        tryPlace("town_wall", originX + lx, originZ + 15);
      }
      for (let lz = 7; lz <= 29; lz++) {
        // West armory wall at lx = 16 (keep doors at lz 11, 17..18; skip north armor stand at lz 8)
        if (lz === 8 || lz === 11 || lz === 15 || lz === 17 || lz === 18) continue;
        tryPlace("town_wall", originX + 16, originZ + lz);
      }
      for (let lz = 7; lz <= 29; lz++) {
        // East council/banquet wall at lx = 22 (keep door at lz 17..18; skip north armor stand at lz 8)
        if (lz === 8 || lz === 15 || lz === 17 || lz === 18) continue;
        tryPlace("town_wall", originX + 22, originZ + lz);
      }
    } else if (cx === 4 && cz === 1) {
      // Grand Bank (2-story stone vault hall) & North Royal Square (gx: 160..199, gz: 40..79)
      placeCityBuilding(12, 12, 15, 9, "town_wall", 19, 20, "slate", 2);
      tryPlace("bank_booth", originX + 16, originZ + 15);
      tryPlace("bank_booth", originX + 22, originZ + 15);
      tryPlace("stairs_down", originX + 24, originZ + 14);
      trySpawnNpc("banker", originX + 19, originZ + 16);
      tryPlace("lantern", originX + 17, originZ + 22);
      tryPlace("lantern", originX + 21, originZ + 22);

      // Capital City Grand Bank Vault Basement (enclosed chamber at lx: 2..10, lz: 2..9)
      placeCityBuilding(2, 2, 9, 8, "town_wall", 3, 7, "slate", 1);
      tryPlace("town_wall", originX + 3, originZ + 7);
      tryPlace("stairs_up", originX + 3, originZ + 7);
      tryPlace("chest", originX + 7, originZ + 4);
      tryPlace("gold_rock", originX + 8, originZ + 4);
      tryPlace("silver_rock", originX + 8, originZ + 5);
      tryPlace("armor_stand", originX + 5, originZ + 4);
      tryPlace("crate", originX + 5, originZ + 7);
      tryPlace("barrel", originX + 8, originZ + 7);
      tryPlace("lantern", originX + 6, originZ + 6);

      // Royal Square North Fountain & Lanterns
      tryPlace("well", originX + 20, originZ + 34);
      tryPlace("lantern", originX + 13, originZ + 32);
      tryPlace("lantern", originX + 27, originZ + 32);
      tryPlace("lantern", originX + 13, originZ + 38);
      tryPlace("lantern", originX + 27, originZ + 38);
      tryPlace("market_stall", originX + 11, originZ + 35);
      tryPlace("market_stall", originX + 29, originZ + 35);
      tryPlace("crate", originX + 12, originZ + 37);
      tryPlace("barrel", originX + 28, originZ + 37);
      trySpawnNpc("guard", originX + 16, originZ + 35);
      trySpawnNpc("guard", originX + 24, originZ + 35);
    } else if (cx === 4 && cz === 2) {
      // South Royal Square, Tavern (with usable kitchen!) & Blacksmith's Shop
      tryPlace("lantern", originX + 13, originZ + 6);
      tryPlace("lantern", originX + 27, originZ + 6);
      tryPlace("market_stall", originX + 15, originZ + 11);
      tryPlace("market_stall", originX + 25, originZ + 11);
      trySpawnNpc("citizen", originX + 20, originZ + 8);

      // The Golden Flagon Tavern (2-story inn, door north toward Royal Square)
      placeCityBuilding(4, 18, 11, 9, "timber_wall", 9, 18, "thatch", 2);
      tryPlace("range", originX + 6, originZ + 24);
      tryPlace("well", originX + 12, originZ + 24);
      tryPlace("barrel", originX + 3, originZ + 20);
      tryPlace("barrel", originX + 3, originZ + 21);
      tryPlace("crate", originX + 3, originZ + 22);
      trySpawnNpc("innkeeper", originX + 9, originZ + 22);
      tryPlace("lantern", originX + 7, originZ + 16);
      tryPlace("lantern", originX + 11, originZ + 16);

      // Capital Blacksmith's Shop (door north toward Royal Square)
      placeCityBuilding(24, 18, 10, 9, "town_wall", 28, 18, "tile");
      tryPlace("furnace", originX + 31, originZ + 20);
      tryPlace("anvil", originX + 31, originZ + 23);
      tryPlace("crate", originX + 34, originZ + 20);
      tryPlace("barrel", originX + 34, originZ + 21);
      trySpawnNpc("blacksmith", originX + 28, originZ + 22);
      tryPlace("lantern", originX + 26, originZ + 16);
      tryPlace("lantern", originX + 30, originZ + 16);
    } else if (cx === 3 && cz === 1) {
      // West Market North: 2-story Rune/Magic Store, Sword Shop, Shield Shop
      placeCityBuilding(14, 14, 8, 6, "town_wall", 18, 19, "slate", 2);
      trySpawnNpc("rune_merchant", originX + 18, originZ + 16);
      tryPlace("lantern", originX + 16, originZ + 21);

      placeCityBuilding(26, 14, 8, 6, "timber_wall", 30, 19, "tile");
      trySpawnNpc("swordsmith", originX + 30, originZ + 16);
      tryPlace("lantern", originX + 28, originZ + 21);

      placeCityBuilding(14, 26, 8, 6, "town_wall", 21, 29, "tile");
      trySpawnNpc("shieldsmith", originX + 17, originZ + 29);
      tryPlace("lantern", originX + 23, originZ + 29);
    } else if (cx === 3 && cz === 2) {
      // West Quarter South: Pottery Building (with well!) & NPC Houses
      placeCityBuilding(14, 6, 9, 8, "timber_wall", 22, 10, "thatch");
      tryPlace("potter_wheel", originX + 17, originZ + 10);
      tryPlace("well", originX + 20, originZ + 11);
      trySpawnNpc("potter", originX + 18, originZ + 8);
      tryPlace("lantern", originX + 24, originZ + 10);

      placeCityBuilding(14, 19, 7, 6, "timber_wall", 20, 22, "thatch");
      trySpawnNpc("citizen", originX + 22, originZ + 22);

      placeCityBuilding(26, 19, 7, 6, "timber_wall", 29, 19, "thatch");
      trySpawnNpc("citizen", originX + 29, originZ + 17);
    } else if (cx === 5 && cz === 1) {
      // East Market North: Armor Shop, Axe Shop, Archer's Hut
      placeCityBuilding(6, 14, 8, 6, "town_wall", 10, 19, "slate");
      trySpawnNpc("armorer", originX + 10, originZ + 16);
      tryPlace("lantern", originX + 8, originZ + 21);

      placeCityBuilding(18, 14, 8, 6, "timber_wall", 22, 19, "tile");
      trySpawnNpc("axemaker", originX + 22, originZ + 16);
      tryPlace("lantern", originX + 20, originZ + 21);

      placeCityBuilding(6, 26, 8, 6, "timber_wall", 6, 29, "thatch");
      trySpawnNpc("fletcher", originX + 10, originZ + 29);
      tryPlace("lantern", originX + 4, originZ + 29);
    } else if (cx === 5 && cz === 2) {
      // East Quarter South: NPC Houses
      placeCityBuilding(6, 8, 7, 6, "timber_wall", 6, 11, "thatch");
      trySpawnNpc("citizen", originX + 4, originZ + 11);

      placeCityBuilding(18, 8, 7, 6, "town_wall", 21, 13, "tile");
      trySpawnNpc("citizen", originX + 21, originZ + 15);

      placeCityBuilding(6, 20, 7, 6, "timber_wall", 9, 20, "thatch");
      trySpawnNpc("citizen", originX + 9, originZ + 18);
    }
  } else if (region.id === "port") {
    if (cz === 2) {
      // Royal Port (chunk 6, 2: gx 240..279, gz 80..119) — Harbor Warehouse, quay campfire & NPCs
      const lx0 = 26;
      const lz0 = 10;
      const w = 7;
      const h = 5;
      const doorLx = 32;
      const doorLz = 12;
      for (let dz = 0; dz < h; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const isPerimeter = dx === 0 || dz === 0 || dx === w - 1 || dz === h - 1;
          if (!isPerimeter) continue;
          const lx = lx0 + dx;
          const lz = lz0 + dz;
          if (lx === doorLx && lz === doorLz) continue;
          tryPlace("timber_wall", originX + lx, originZ + lz);
        }
      }
      roofs.push({
        x0: originX + lx0,
        z0: originZ + lz0,
        x1: originX + lx0 + w - 1,
        z1: originZ + lz0 + h - 1,
        style: "slate",
        stories: 2,
        doorX: originX + doorLx,
        doorZ: originZ + doorLz
      });

      // Harbor supply chest inside warehouse & campfire on the open quay
      tryPlace("chest", originX + 28, originZ + 12);
      tryPlace("campfire", originX + 35, originZ + 13);
      tryPlace("crate", originX + 33, originZ + 16);
      tryPlace("crate", originX + 34, originZ + 16);
      tryPlace("barrel", originX + 33, originZ + 17);
      tryPlace("barrel", originX + 27, originZ + 16);
      tryPlace("crate", originX + 28, originZ + 16);
      tryPlacePier("crate", 279, 83);
      tryPlacePier("barrel", 279, 88);

      // Lanterns framing the harbor square and pier entrance
      tryPlace("lantern", originX + 34, originZ + 10);
      tryPlace("lantern", originX + 37, originZ + 11);
      tryPlace("lantern", originX + 37, originZ + 15);
      tryPlacePier("lantern", 278, 82);
      tryPlacePier("lantern", 278, 89);

      // Captain Corvus greeting travelers at the pier & Angler Tomas on the quay
      trySpawnNpc("sailor", originX + 36, originZ + 6);
      trySpawnNpc("fisher", originX + 34, originZ + 14);

      // Coastal pines, rocks & crabs along the port shoreline
      for (let i = 0; i < 14; i++) {
        const gx = originX + 2 + Math.floor(rng() * 24);
        const gz = originZ + 2 + Math.floor(rng() * 34);
        const tile = getTile(gx, gz);
        if (tile && tile.terrain === "grass") {
          tryPlace(rng() < 0.65 ? "pine_tree" : "rock", gx, gz);
        }
      }
      trySpawnNpc("crab", originX + 35, originZ + 20);
      trySpawnNpc("crab", originX + 32, originZ + 24);
    } else {
      // Northern coastline chunks (6, 0) & (6, 1)
      for (let i = 0; i < 16; i++) {
        const gx = originX + 2 + Math.floor(rng() * 36);
        const gz = originZ + 2 + Math.floor(rng() * 36);
        const tile = getTile(gx, gz);
        if (tile && tile.terrain === "grass") {
          tryPlace(rng() < 0.7 ? "pine_tree" : "rock", gx, gz);
        }
      }
      trySpawnNpc("crab", originX + 18, originZ + 22);
    }
  } else if (region.id === "sea" && cz === 2 && (cx === 7 || cx === 8)) {
    // Wooden Royal Port pier runs along gx 278..356, gz 82..89 across the river estuary into the Northern Sea.
    if (cx === 7) {
      // Pier causeway lanterns
      for (const lx of [286, 298, 310]) {
        tryPlacePier("lantern", lx, 82);
        tryPlacePier("lantern", lx, 89);
      }

      // Coastal pines, rocks & crabs flanking the inner causeway
      for (let i = 0; i < 12; i++) {
        const gx = originX + 2 + Math.floor(rng() * 36);
        const gz = originZ + 12 + Math.floor(rng() * 24);
        const tile = getTile(gx, gz);
        if (tile && tile.terrain === "grass") {
          tryPlace(rng() < 0.65 ? "pine_tree" : "rock", gx, gz);
        }
      }
      trySpawnNpc("crab", originX + 16, originZ + 14);
      trySpawnNpc("crab", originX + 28, originZ + 14);
    } else if (cx === 8) {
      // Outer pier lanterns leading over the estuary & out into the Northern Sea
      for (const lx of [324, 336, 348, 355]) {
        tryPlacePier("lantern", lx, 82);
        tryPlacePier("lantern", lx, 89);
      }

      // Estuary fishing spots adjacent to the pier (gx 328..336)
      tryPlaceWater("shrimp_spot", 331, 81);
      tryPlaceWater("trout_spot", 333, 81);
      tryPlaceWater("salmon_spot", 331, 90);
      tryPlaceWater("salmon_spot", 333, 90);

      // Deep-water Northern Sea fishing spots at the pier head (gx 349..357)
      tryPlaceWater("lobster_spot", 350, 81);
      tryPlaceWater("lobster_spot", 352, 81);
      tryPlaceWater("lobster_spot", 353, 90);
      tryPlaceWater("shark_spot", 354, 81);
      tryPlaceWater("shark_spot", 355, 90);
      tryPlaceWater("shark_spot", 357, 85);

      // Moored Royal Merchant Ships docked alongside the outer pier in open sea
      tryPlaceWater("ship", 356, 80);
      tryPlaceWater("ship", 357, 92);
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
