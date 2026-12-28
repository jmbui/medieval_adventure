import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CHUNK_SIZE, STARTER_CHUNK, WORLD_CHUNKS_X, WORLD_CHUNKS_Z } from "../src/shared/data.ts";
import {
  generateWorldChunk,
  getChunkRegion,
  getGlobalSpawnTile
} from "../src/sim/worldMap.ts";
import { GameSimulation } from "../src/sim/simulation.ts";
import { WorldStream } from "../src/sim/worldStream.ts";

describe("10x10 world map generator", () => {
  it("classifies all five primary Phase 2 regions accurately", () => {
    assert.equal(getChunkRegion(7, 8).id, "starter_town");
    assert.equal(getChunkRegion(8, 8).id, "starter_town");
    assert.equal(getChunkRegion(7, 5).id, "local_farm");
    assert.equal(getChunkRegion(8, 6).id, "local_farm");
    assert.equal(getChunkRegion(4, 1).id, "city");
    assert.equal(getChunkRegion(4, 0).id, "castle");
    assert.equal(getChunkRegion(8, 1).id, "sea");
    assert.equal(getChunkRegion(6, 2).id, "port");
    assert.equal(getChunkRegion(1, 7).id, "monster_forest");
    assert.equal(getChunkRegion(1, 4).id, "mine");
    assert.equal(getChunkRegion(2, 5).id, "mine");
  });

  it("is deterministic for every chunk coordinate and seed", () => {
    const a = generateWorldChunk(STARTER_CHUNK.cx, STARTER_CHUNK.cz, 2032);
    const b = generateWorldChunk(STARTER_CHUNK.cx, STARTER_CHUNK.cz, 2032);
    assert.deepEqual(a, b);
    assert.equal(a.size, CHUNK_SIZE);
    assert.equal(a.tiles.length, CHUNK_SIZE * CHUNK_SIZE);
  });

  it("keeps Starter Town spawn tile walkable and clear of solid objects", () => {
    const town = generateWorldChunk(STARTER_CHUNK.cx, STARTER_CHUNK.cz, 2032);
    const spawn = getGlobalSpawnTile();
    assert.equal(spawn.x, 298);
    assert.equal(spawn.z, 340);

    const tile = town.tiles[(spawn.z - town.originZ) * town.size + (spawn.x - town.originX)];
    assert.ok(tile);
    assert.equal(tile.walkable, true);
    assert.equal(
      town.objects.some((o) => o.x === spawn.x && o.z === spawn.z),
      false
    );
    assert.ok(
      town.objects.some((o) => o.kind === "well"),
      "Starter Town should include a town well"
    );
    assert.equal(town.roofs?.length, 8, "Starter Town should have 8 standalone building roofs");
    const friendlyKinds = [
      "shopkeeper",
      "blacksmith",
      "woodsman",
      "priest",
      "miner",
      "fisher",
      "banker",
      "potter",
      "guard",
      "mage_trainer"
    ];
    for (const kind of friendlyKinds) {
      assert.ok(
        town.npcs.some((n) => n.kind === kind),
        `Starter Town should spawn ${kind}`
      );
    }
  });

  it("generates all 100 chunks without invalid coordinates", () => {
    for (let cz = 0; cz < WORLD_CHUNKS_Z; cz++) {
      for (let cx = 0; cx < WORLD_CHUNKS_X; cx++) {
        const chunk = generateWorldChunk(cx, cz, 2032);
        assert.equal(chunk.originX, cx * CHUNK_SIZE);
        assert.equal(chunk.originZ, cz * CHUNK_SIZE);
        assert.equal(chunk.tiles.length, CHUNK_SIZE * CHUNK_SIZE);
      }
    }
  });

  it("streams a 3x3 chunk neighborhood lazily and preserves mutated chunk state", () => {
    const stream = new WorldStream(2032, 1);
    assert.equal(stream.ensureWindowAround(298, 340), true);
    assert.equal(stream.centerCx, 7);
    assert.equal(stream.centerCz, 8);
    assert.equal(stream.activeChunks.length, 9);

    const firstObj = stream.activeObjects[0];
    assert.ok(firstObj);
    firstObj.depleted = true;

    // Staying inside chunk (7, 8) does not rebuild window
    assert.equal(stream.ensureWindowAround(299, 341), false);

    // Move far north into Capital City (180, 80) and return
    assert.equal(stream.ensureWindowAround(180, 80), true);
    assert.equal(stream.centerCx, 4);
    assert.equal(stream.centerCz, 2);
    assert.equal(stream.ensureWindowAround(298, 340), true);
    const sameObj = stream.activeObjects.find((o) => o.id === firstObj.id);
    assert.equal(sameObj?.depleted, true);
  });

  it("spawns open-world GameSimulation at Starter Town and migrates legacy saves", () => {
    const sim = new GameSimulation(2032, true);
    let snap = sim.getSnapshot();
    assert.equal(snap.player.x, 298);
    assert.equal(snap.player.z, 340);
    assert.equal(snap.chunkKey, "7,8");
    assert.equal(snap.regionName, "Starter Town");

    // Legacy 0..39 save migrates into chunk (7, 8) -> (18+280, 20+320) = (298, 340)
    const legacy = sim.exportSave();
    sim.enqueueCommand({
      type: "load_save",
      save: { ...legacy, playerX: 18, playerZ: 20 }
    });
    sim["stepTick"]();
    snap = sim.getSnapshot();
    assert.equal(snap.player.x, 298);
    assert.equal(snap.player.z, 340);
    assert.equal(snap.chunkKey, "7,8");
  });

  it("populates Local Farm with wheat, grain mill, chicken coop, and cow pasture", () => {
    const mill = generateWorldChunk(7, 5, 2032);
    assert.ok(mill.objects.some((o) => o.kind === "grain_mill"), "missing grain_mill");

    const field = generateWorldChunk(7, 6, 2032);
    assert.ok(field.objects.filter((o) => o.kind === "wheat").length >= 20, "missing wheat field");
    assert.ok(field.objects.filter((o) => o.kind === "fence").length >= 20, "missing field fence");

    const coop = generateWorldChunk(8, 6, 2032);
    assert.ok(coop.npcs.filter((n) => n.kind === "chicken").length >= 4, "missing coop chickens");
    assert.equal(coop.roofs?.length, 1, "chicken coop should have a roof");

    const pasture = generateWorldChunk(8, 5, 2032);
    assert.ok(pasture.npcs.filter((n) => n.kind === "cow").length >= 4, "missing pasture cows");
  });

  it("populates Monster Forest and Mine Cave with tiered monsters and cave lanterns", () => {
    const deepMine = generateWorldChunk(1, 4, 2032);
    assert.ok(
      deepMine.npcs.some((n) => n.kind === "rock_golem"),
      "deep mine should spawn rock golems"
    );
    assert.ok(
      deepMine.objects.some((o) => o.kind === "lantern"),
      "mine cave should include guide lanterns"
    );

    const deepForest = generateWorldChunk(0, 6, 2032);
    assert.ok(
      deepForest.npcs.some((n) => n.kind === "wolf" || n.kind === "skeleton"),
      "deep forest should spawn wolves or skeletons"
    );
  });
});
