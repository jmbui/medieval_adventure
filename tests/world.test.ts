import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CHUNK_SIZE, SPAWN_TILE } from "../src/shared/data.ts";
import { generateStarterChunk } from "../src/sim/world.ts";

describe("generateStarterChunk", () => {
  it("is deterministic for the same seed", () => {
    const chunkA = generateStarterChunk(2032);
    const chunkB = generateStarterChunk(2032);
    assert.deepEqual(chunkA, chunkB);
  });

  it("produces expected chunk dimensions and a walkable spawn tile", () => {
    const chunk = generateStarterChunk(2032);
    assert.equal(chunk.size, CHUNK_SIZE);
    assert.equal(chunk.tiles.length, CHUNK_SIZE * CHUNK_SIZE);

    const spawnTile = chunk.tiles[SPAWN_TILE.z * chunk.size + SPAWN_TILE.x];
    assert.ok(spawnTile);
    assert.equal(spawnTile.walkable, true);

    const objectOnSpawn = chunk.objects.find(
      (obj) => obj.x === SPAWN_TILE.x && obj.z === SPAWN_TILE.z
    );
    assert.equal(objectOnSpawn, undefined);
  });

  it("places courtyard crafting stations at expected coordinates", () => {
    const chunk = generateStarterChunk(2032);
    const hasObject = (kind: string, x: number, z: number): boolean =>
      chunk.objects.some((obj) => obj.kind === kind && obj.x === x && obj.z === z);

    assert.ok(hasObject("campfire", 14, 20), "campfire should be at (14, 20)");
    assert.ok(hasObject("furnace", 13, 18), "furnace should be at (13, 18)");
    assert.ok(hasObject("anvil", 16, 18), "anvil should be at (16, 18)");
  });

  it("places all six fishing spots on water tiles", () => {
    const chunk = generateStarterChunk(2032);
    const fishingKinds = new Set([
      "shrimp_spot",
      "trout_spot",
      "salmon_spot",
      "lobster_spot",
      "shark_spot"
    ]);
    const spots = chunk.objects.filter((obj) => fishingKinds.has(obj.kind));
    assert.equal(spots.length, 6);

    for (const spot of spots) {
      const tile = chunk.tiles[spot.z * chunk.size + spot.x];
      assert.equal(tile.terrain, "water", `${spot.kind} at (${spot.x}, ${spot.z}) should be water`);
    }
  });

  it("spawns friendly NPCs and combat creatures on walkable, unoccupied tiles", () => {
    const chunk = generateStarterChunk(2032);
    const occupied = new Set(chunk.objects.map((o) => `${o.x},${o.z}`));

    for (const kind of ["woodsman", "blacksmith", "miner", "chicken", "giant_rat", "goblin"]) {
      assert.ok(
        chunk.npcs.some((npc) => npc.kind === kind),
        `expected NPC kind ${kind} to spawn`
      );
    }

    for (const npc of chunk.npcs) {
      const tile = chunk.tiles[npc.z * chunk.size + npc.x];
      assert.ok(tile.walkable, `NPC ${npc.kind} spawned on unwalkable tile`);
      assert.equal(occupied.has(`${npc.x},${npc.z}`), false, `NPC ${npc.kind} overlaps object`);
      assert.equal(npc.dead, false);
      assert.equal(npc.hp, npc.maxHp);
    }
  });
});
