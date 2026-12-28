import { CHUNK_SIZE, SPAWN_TILE } from "../shared/data.ts";
import { NPC_DEFS } from "../shared/npcs.ts";
import type {
  NpcKind,
  NpcState,
  TerrainType,
  TileData,
  WorldChunk,
  WorldObjectKind,
  WorldObjectState
} from "../shared/types.ts";

/**
 * Deterministic 32-bit PRNG (Mulberry32) so both client and server produce the
 * exact same chunk layout from a single seed.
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
 * Generate a Lumbridge-inspired starting chunk with a winding river, bridge,
 * dirt paths, stone clearing, campfire, trees, oak trees, and rocks.
 */
export function generateStarterChunk(seed = 2032): WorldChunk {
  const size = CHUNK_SIZE;
  const rng = mulberry32(seed);
  const tiles: TileData[] = [];

  for (let z = 0; z < size; z++) {
    const riverCenter = Math.round(27 + Math.sin(z * 0.22) * 2.2);

    for (let x = 0; x < size; x++) {
      let terrain: TerrainType = "grass";
      let elevation = Math.round((Math.sin(x * 0.16) * Math.cos(z * 0.16) + 1) * 0.25 * 100) / 100;
      let walkable = true;

      // Winding river along the east side of the chunk.
      const isRiver = Math.abs(x - riverCenter) <= 1;
      const isBridge = isRiver && z >= 19 && z <= 21;

      if (isBridge) {
        terrain = "bridge";
        elevation = 0.08;
        walkable = true;
      } else if (isRiver) {
        terrain = "water";
        elevation = -0.25;
        walkable = false;
      } else if (
        // Main east-west path leading across the bridge.
        (z === 20 && x >= 4 && x <= 36) ||
        (z === 19 && x >= 12 && x <= 32) ||
        // North-south trail near spawn.
        (x === 18 && z >= 6 && z <= 33)
      ) {
        terrain = "dirt";
        elevation = 0.02;
      } else if (Math.hypot(x - 15, z - 20) <= 3.1) {
        // Small cobblestone courtyard around the campfire.
        terrain = "stone";
        elevation = 0.03;
      }

      tiles.push({ x, z, terrain, elevation, walkable });
    }
  }

  const objects: WorldObjectState[] = [];
  const occupied = new Set<string>();
  let nextId = 1;

  const key = (x: number, z: number): string => `${x},${z}`;
  const getTile = (x: number, z: number): TileData | undefined => {
    if (x < 0 || z < 0 || x >= size || z >= size) {
      return undefined;
    }
    return tiles[z * size + x];
  };

  const tryPlace = (kind: WorldObjectKind, x: number, z: number): boolean => {
    const tile = getTile(x, z);
    if (!tile || !tile.walkable || tile.terrain === "bridge") {
      return false;
    }
    if (x === SPAWN_TILE.x && z === SPAWN_TILE.z) {
      return false;
    }
    const k = key(x, z);
    if (occupied.has(k)) {
      return false;
    }
    occupied.add(k);
    objects.push({
      id: nextId++,
      kind,
      x,
      z,
      depleted: false,
      respawnAtTick: 0
    });
    return true;
  };

  // Fixed landmark campfire, furnace, anvil, potter's wheel, and altar in the cobblestone courtyard.
  tryPlace("campfire", 14, 20);
  tryPlace("furnace", 13, 18);
  tryPlace("anvil", 16, 18);
  tryPlace("potter_wheel", 12, 20);
  tryPlace("altar", 16, 22);
  tryPlace("chest", 18, 22);
  tryPlace("bank_booth", 19, 18);

  // Place fishing spots on water tiles directly bordering the walkable riverbanks.
  const placeFishingSpot = (kind: WorldObjectKind, z: number, bankSide: "west" | "east"): void => {
    const riverCenter = Math.round(27 + Math.sin(z * 0.22) * 2.2);
    const x = bankSide === "west" ? riverCenter - 1 : riverCenter + 1;
    const tile = getTile(x, z);
    if (!tile || tile.terrain !== "water") {
      return;
    }
    const k = key(x, z);
    if (occupied.has(k)) {
      return;
    }
    occupied.add(k);
    objects.push({
      id: nextId++,
      kind,
      x,
      z,
      depleted: false,
      respawnAtTick: 0
    });
  };

  placeFishingSpot("shrimp_spot", 16, "west");
  placeFishingSpot("shrimp_spot", 24, "west");
  placeFishingSpot("trout_spot", 12, "west");
  placeFishingSpot("salmon_spot", 27, "west");
  placeFishingSpot("lobster_spot", 15, "east");
  placeFishingSpot("shark_spot", 25, "east");

  // Place clay deposits directly along the walkable riverbanks (avoiding fishing spots & bridge).
  const placeRiverbankClay = (z: number, bankSide: "west" | "east"): void => {
    const riverCenter = Math.round(27 + Math.sin(z * 0.22) * 2.2);
    const x = bankSide === "west" ? riverCenter - 2 : riverCenter + 2;
    tryPlace("clay_rock", x, z);
  };

  placeRiverbankClay(14, "west");
  placeRiverbankClay(18, "west");
  placeRiverbankClay(22, "west");
  placeRiverbankClay(26, "west");
  placeRiverbankClay(29, "west");
  placeRiverbankClay(17, "east");
  placeRiverbankClay(23, "east");

  // Guaranteed showcase grove near spawn so all six tree types are easy to find.
  tryPlace("pine_tree", 16, 16);
  tryPlace("pine_tree", 20, 16);
  tryPlace("pine_tree", 21, 23);
  tryPlace("oak_tree", 14, 15);
  tryPlace("oak_tree", 15, 24);
  tryPlace("willow_tree", 24, 22);
  tryPlace("willow_tree", 24, 17);
  tryPlace("cherry_tree", 12, 22);
  tryPlace("maple_tree", 10, 17);
  tryPlace("yew_tree", 32, 18);

  // Guaranteed mining outcrop south-east of spawn so all ore rocks are easy to reach.
  tryPlace("copper_rock", 20, 25);
  tryPlace("copper_rock", 22, 25);
  tryPlace("tin_rock", 21, 26);
  tryPlace("tin_rock", 23, 26);
  tryPlace("iron_rock", 19, 27);
  tryPlace("silver_rock", 20, 28);
  tryPlace("coal_rock", 22, 28);
  tryPlace("gold_rock", 31, 22);
  tryPlace("mithril_rock", 32, 24);

  // Scatter additional scenery across grass tiles.
  for (let i = 0; i < 82; i++) {
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = 2 + Math.floor(rng() * (size - 4));
    const tile = getTile(x, z);
    if (!tile || tile.terrain !== "grass") {
      continue;
    }
    if (Math.hypot(x - SPAWN_TILE.x, z - SPAWN_TILE.z) < 3.5) {
      continue;
    }

    const roll = rng();
    if (roll < 0.3) {
      tryPlace("pine_tree", x, z);
    } else if (roll < 0.44) {
      tryPlace("oak_tree", x, z);
    } else if (roll < 0.54) {
      tryPlace("willow_tree", x, z);
    } else if (roll < 0.62) {
      tryPlace("cherry_tree", x, z);
    } else if (roll < 0.69) {
      tryPlace("maple_tree", x, z);
    } else if (roll < 0.74) {
      tryPlace("yew_tree", x, z);
    } else if (roll < 0.8) {
      tryPlace("copper_rock", x, z);
    } else if (roll < 0.86) {
      tryPlace("tin_rock", x, z);
    } else if (roll < 0.89) {
      tryPlace("iron_rock", x, z);
    } else if (roll < 0.92) {
      tryPlace("silver_rock", x, z);
    } else if (roll < 0.95) {
      tryPlace("coal_rock", x, z);
    } else if (roll < 0.97) {
      tryPlace("gold_rock", x, z);
    } else if (roll < 0.985) {
      tryPlace("mithril_rock", x, z);
    } else {
      tryPlace("rock", x, z);
    }
  }

  const npcs: NpcState[] = [];
  let nextNpcId = 1;
  const trySpawnNpc = (kind: NpcKind, x: number, z: number): void => {
    const canOccupy = (tx: number, tz: number): boolean => {
      const tile = getTile(tx, tz);
      return Boolean(tile && tile.walkable && !occupied.has(key(tx, tz)));
    };

    let spawnX = x;
    let spawnZ = z;
    if (!canOccupy(spawnX, spawnZ)) {
      let found = false;
      for (let radius = 1; radius <= 3 && !found; radius++) {
        for (let dz = -radius; dz <= radius && !found; dz++) {
          for (let dx = -radius; dx <= radius && !found; dx++) {
            const cx = x + dx;
            const cz = z + dz;
            if (canOccupy(cx, cz)) {
              spawnX = cx;
              spawnZ = cz;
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
      id: nextNpcId++,
      kind,
      x: spawnX,
      z: spawnZ,
      prevX: spawnX,
      prevZ: spawnZ,
      homeX: spawnX,
      homeZ: spawnZ,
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

  // Friendly town NPCs near their respective skill areas.
  trySpawnNpc("woodsman", 17, 17);
  trySpawnNpc("blacksmith", 15, 19);
  trySpawnNpc("miner", 19, 24);
  trySpawnNpc("mage_trainer", 14, 23);

  // Ambient creatures wandering in bounded territories.
  trySpawnNpc("chicken", 22, 19);
  trySpawnNpc("chicken", 11, 24);
  trySpawnNpc("giant_rat", 24, 27);
  trySpawnNpc("goblin", 33, 21);
  trySpawnNpc("goblin", 34, 18);

  return { size, tiles, objects, npcs };
}
