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
    assert.equal(town.roofs?.length, 9, "Starter Town should have 8 buildings plus the Bank Vault basement");
    const friendlyKinds = [
      "shopkeeper",
      "blacksmith",
      "woodsman",
      "priest",
      "miner",
      "fisher",
      "banker",
      "potter",
      "guard"
    ];
    for (const kind of friendlyKinds) {
      assert.ok(
        town.npcs.some((n) => n.kind === kind),
        `Starter Town should spawn ${kind}`
      );
    }
    const market = generateWorldChunk(3, 1, 2032);
    assert.ok(
      market.npcs.some((n) => n.kind === "mage_trainer"),
      "Arcane Emporium chunk (3, 1) should spawn Mage Alaric"
    );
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
    assert.equal(snap.regionName, "Millerton");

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

  it("populates Wayward Farms with wheat on the west side and chicken coop/cow pasture on the east side of the road", () => {
    const mill = generateWorldChunk(7, 5, 2032);
    assert.ok(mill.objects.some((o) => o.kind === "grain_mill"), "missing grain_mill");
    assert.equal(getChunkRegion(7, 5).label, "Wayward Farms");

    const field = generateWorldChunk(7, 6, 2032);
    const wheat = field.objects.filter((o) => o.kind === "wheat");
    assert.ok(wheat.length >= 20, "missing wheat field");
    assert.ok(field.objects.filter((o) => o.kind === "fence").length >= 20, "missing field fence");
    assert.ok(wheat.every((w) => w.x < 315), "wheat field should sit cleanly west of the walking path");

    const coop = generateWorldChunk(8, 6, 2032);
    const chickens = coop.npcs.filter((n) => n.kind === "chicken");
    assert.ok(chickens.length >= 4, "missing coop chickens");
    assert.equal(coop.roofs?.length, 1, "chicken coop should have a roof");
    assert.ok(chickens.every((c) => c.x >= 324), "chicken coop should sit cleanly east of the walking path");

    const pasture = generateWorldChunk(8, 5, 2032);
    const cows = pasture.npcs.filter((n) => n.kind === "cow");
    assert.ok(cows.length >= 4, "missing pasture cows");
    assert.ok(cows.every((c) => c.x >= 324), "cow pasture should sit cleanly east of the walking path");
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

  it("populates Royal Port with warehouse, campfire, sailor, ships, and pier fishing spots", () => {
    const port = generateWorldChunk(6, 2, 2032);
    assert.equal(port.roofs?.length, 1, "Royal Port warehouse should have a roof");
    assert.ok(port.objects.some((o) => o.kind === "campfire"), "missing port campfire");
    assert.ok(port.objects.some((o) => o.kind === "chest"), "missing harbor chest");
    assert.ok(port.npcs.some((n) => n.kind === "sailor"), "missing sailor NPC");
    assert.ok(port.npcs.some((n) => n.kind === "fisher"), "missing fisher NPC");

    const innerPier = generateWorldChunk(7, 2, 2032);
    assert.ok(innerPier.objects.some((o) => o.kind === "lantern"), "missing lanterns at inner pier");

    const outerPier = generateWorldChunk(8, 2, 2032);
    assert.ok(outerPier.objects.some((o) => o.kind === "lobster_spot"), "missing lobster_spot");
    assert.ok(outerPier.objects.some((o) => o.kind === "shark_spot"), "missing shark_spot");
    assert.ok(outerPier.objects.some((o) => o.kind === "ship"), "missing moored ship at outer pier");
  });

  it("populates Capital City and King's Castle with all 6 specialty shops, Grand Bank, Tavern, Blacksmith, Pottery, and houses", () => {
    const castle = generateWorldChunk(4, 0, 2032);
    assert.ok(castle.roofs && castle.roofs.length >= 1, "missing castle throne hall roof");
    assert.ok(castle.objects.some((o) => o.kind === "carpet"), "missing royal carpet");
    assert.ok(castle.objects.some((o) => o.kind === "dining_table"), "missing castle dining tables");
    assert.ok(castle.objects.some((o) => o.kind === "chair"), "missing dining chairs");
    assert.ok(castle.objects.some((o) => o.kind === "armor_stand"), "missing knight armor stands");
    assert.ok(castle.objects.some((o) => o.kind === "range"), "missing castle kitchen range");
    assert.ok(castle.objects.some((o) => o.kind === "bookshelf"), "missing Royal Library bookshelves");
    assert.ok(castle.npcs.some((n) => n.kind === "librarian"), "missing Archivist Elara");
    assert.ok(castle.objects.some((o) => o.kind === "stairs_up"), "missing castle stairs up");

    const upperCastle = generateWorldChunk(5, 0, 2032);
    assert.ok(upperCastle.npcs.some((n) => n.kind === "king"), "missing King Aldric on Floor 2");
    assert.ok(upperCastle.objects.some((o) => o.kind === "throne"), "missing formal royal throne");
    assert.ok(upperCastle.objects.some((o) => o.kind === "stairs_down"), "missing upper floor stairs down");
    assert.ok(upperCastle.objects.some((o) => o.kind === "armor_stand"), "missing upper floor armory");

    const northCenter = generateWorldChunk(4, 1, 2032);
    assert.ok(northCenter.objects.filter((o) => o.kind === "bank_booth").length >= 2, "missing Grand Bank booths");
    assert.ok(northCenter.objects.some((o) => o.kind === "well"), "missing Royal Square fountain/well");
    assert.ok(northCenter.npcs.some((n) => n.kind === "banker"), "missing Grand Bank banker");

    const southCenter = generateWorldChunk(4, 2, 2032);
    assert.ok(southCenter.objects.some((o) => o.kind === "range"), "missing Tavern kitchen range");
    assert.ok(southCenter.npcs.some((n) => n.kind === "innkeeper"), "missing Tavern innkeeper");
    assert.ok(southCenter.objects.some((o) => o.kind === "furnace"), "missing Blacksmith furnace");
    assert.ok(southCenter.objects.some((o) => o.kind === "anvil"), "missing Blacksmith anvil");
    assert.ok(southCenter.npcs.some((n) => n.kind === "blacksmith"), "missing Blacksmith NPC");

    const westMarket = generateWorldChunk(3, 1, 2032);
    assert.ok(westMarket.npcs.some((n) => n.kind === "rune_merchant"), "missing Rune/Magic shopkeeper");
    assert.ok(westMarket.npcs.some((n) => n.kind === "swordsmith"), "missing Sword shopkeeper");
    assert.ok(westMarket.npcs.some((n) => n.kind === "shieldsmith"), "missing Shield shopkeeper");

    const eastMarket = generateWorldChunk(5, 1, 2032);
    assert.ok(eastMarket.npcs.some((n) => n.kind === "armorer"), "missing Armor shopkeeper");
    assert.ok(eastMarket.npcs.some((n) => n.kind === "axemaker"), "missing Axe shopkeeper");
    assert.ok(eastMarket.npcs.some((n) => n.kind === "fletcher"), "missing Archer's Hut shopkeeper");

    const westQuarter = generateWorldChunk(3, 2, 2032);
    assert.ok(westQuarter.objects.some((o) => o.kind === "potter_wheel"), "missing Pottery wheel");
    assert.ok(westQuarter.objects.some((o) => o.kind === "well"), "missing Pottery well");
    assert.ok(westQuarter.npcs.some((n) => n.kind === "potter"), "missing Potter NPC");
    assert.ok((westQuarter.roofs?.length ?? 0) >= 3, "missing Pottery + NPC houses");

    const eastQuarter = generateWorldChunk(5, 2, 2032);
    assert.ok((eastQuarter.roofs?.length ?? 0) >= 3, "missing East Quarter NPC houses");
  });
  it("places world polish props across Mine Cave, Local Farm, Capital City, and Royal Port", () => {
    const mineObjects = [
      ...generateWorldChunk(1, 4, 2032).objects,
      ...generateWorldChunk(1, 5, 2032).objects,
      ...generateWorldChunk(2, 4, 2032).objects,
      ...generateWorldChunk(2, 5, 2032).objects
    ];
    assert.ok(mineObjects.some((o) => o.kind === "rail_track"), "missing mine cart rail tracks");
    assert.ok(mineObjects.some((o) => o.kind === "mine_cart"), "missing mine carts");

    const farmObjects = [
      ...generateWorldChunk(7, 5, 2032).objects,
      ...generateWorldChunk(7, 6, 2032).objects,
      ...generateWorldChunk(8, 5, 2032).objects,
      ...generateWorldChunk(8, 6, 2032).objects
    ];
    assert.ok(farmObjects.some((o) => o.kind === "hay_bale"), "missing farm hay bales");

    const cityObjects = [
      ...generateWorldChunk(4, 1, 2032).objects,
      ...generateWorldChunk(4, 2, 2032).objects
    ];
    assert.ok(cityObjects.some((o) => o.kind === "market_stall"), "missing market stalls");
    assert.ok(cityObjects.some((o) => o.kind === "barrel"), "missing city barrels");
    assert.ok(cityObjects.some((o) => o.kind === "crate"), "missing city crates");

    const portObjects = generateWorldChunk(6, 2, 2032).objects;
    assert.ok(portObjects.some((o) => o.kind === "crate"), "missing port crates");
    assert.ok(portObjects.some((o) => o.kind === "barrel"), "missing port barrels");
  });

  it("provides working stairs down and back up for both banks and their basements", () => {
    const starterChunk = generateWorldChunk(7, 8, 2032);
    const starterDown = starterChunk.objects.find((o) => o.kind === "stairs_down" && o.x === 307 && o.z === 331);
    const starterUp = starterChunk.objects.find((o) => o.kind === "stairs_up" && o.x === 312 && o.z === 327);
    assert.ok(starterDown, "Starter Town Bank Hall should have stairs_down at (307, 331)");
    assert.ok(starterUp, "Starter Town Bank Vault Basement should have stairs_up at (312, 327)");

    const grandBankChunk = generateWorldChunk(4, 1, 2032);
    const grandDown = grandBankChunk.objects.find((o) => o.kind === "stairs_down" && o.x === 172 && o.z === 56);
    const grandUp = grandBankChunk.objects.find((o) => o.kind === "stairs_up" && o.x === 163 && o.z === 70);
    assert.ok(grandDown, "Highplane Grand Bank should have stairs_down at (172, 56)");
    assert.ok(grandUp, "Grand Bank Vault Basement should have stairs_up at (163, 70)");

    // Verify end-to-end round-trip teleportation for both banks.
    const sim = new GameSimulation(2032, true);
    const verifyRoundTrip = (
      label: string,
      downX: number,
      downZ: number,
      upX: number,
      upZ: number,
      startX: number,
      startZ: number
    ) => {
      const save = sim.exportSave();
      save.playerX = startX;
      save.playerZ = startZ;
      sim.enqueueCommand({ type: "load_save", save });

      const downObj = sim.getSnapshot().objects.find((o) => o.kind === "stairs_down" && o.x === downX && o.z === downZ);
      assert.ok(downObj, `${label}: stairs_down should be reachable`);
      sim.enqueueCommand({ type: "interact_object", objectId: downObj.id });
      sim.stepTick();
      const inBasement = sim.getSnapshot().player;
      assert.ok(
        Math.abs(inBasement.x - upX) + Math.abs(inBasement.z - upZ) <= 2,
        `${label}: player should arrive adjacent to stairs_up (${upX}, ${upZ}), got (${inBasement.x}, ${inBasement.z})`
      );

      const upObj = sim.getSnapshot().objects.find((o) => o.kind === "stairs_up" && o.x === upX && o.z === upZ);
      assert.ok(upObj, `${label}: stairs_up should exist in basement`);
      sim.enqueueCommand({ type: "interact_object", objectId: upObj.id });
      sim.stepTick();
      const backUp = sim.getSnapshot().player;
      assert.ok(
        Math.abs(backUp.x - downX) + Math.abs(backUp.z - downZ) <= 2,
        `${label}: player should return adjacent to stairs_down (${downX}, ${downZ}), got (${backUp.x}, ${backUp.z})`
      );
    };

    verifyRoundTrip("Starter Town Bank", 307, 331, 312, 327, 306, 331);
    verifyRoundTrip("Highplane Grand Bank", 172, 56, 163, 70, 171, 56);
  });

  it("surrounds Highplane with an ashlar city wall and keeps all four road gates open", () => {
    assert.equal(getChunkRegion(4, 1).label, "Highplane");
    assert.equal(getChunkRegion(3, 2).label, "Highplane");

    const nw = generateWorldChunk(3, 1, 2032);
    const sw = generateWorldChunk(3, 2, 2032);
    const nc = generateWorldChunk(4, 1, 2032);
    const sc = generateWorldChunk(4, 2, 2032);
    const ne = generateWorldChunk(5, 1, 2032);
    const se = generateWorldChunk(5, 2, 2032);

    const hasWall = (chunk: ReturnType<typeof generateWorldChunk>, x: number, z: number) =>
      chunk.objects.some((o) => o.kind === "town_wall" && o.x === x && o.z === z);

    // Perimeter wall segments exist on all four sides
    assert.ok(hasWall(nw, 128, 48), "NW corner wall missing");
    assert.ok(hasWall(ne, 230, 48), "NE corner wall missing");
    assert.ok(hasWall(sw, 128, 112), "SW corner wall missing");
    assert.ok(hasWall(se, 230, 112), "SE corner wall missing");

    // All four road gates are open (no wall blocking center of each gate)
    assert.equal(hasWall(nc, 180, 48), false, "North gate should be open");
    assert.equal(hasWall(sc, 180, 112), false, "South gate should be open");
    assert.equal(hasWall(sw, 128, 88), false, "West gate should be open");
    assert.equal(hasWall(se, 230, 88), false, "East gate should be open");

    // King's Castle outer wall with southern gate facing Highplane (including west wall in cx=3)
    const castleNW = generateWorldChunk(3, 0, 2032);
    const castleW = generateWorldChunk(4, 0, 2032);
    const castleE = generateWorldChunk(5, 0, 2032);
    assert.ok(hasWall(castleNW, 158, 2), "Castle NW corner wall missing");
    assert.ok(hasWall(castleNW, 158, 20), "Castle west wall missing");
    assert.ok(hasWall(nw, 158, 48), "Castle SW corner should meet Highplane north wall at (158, 48)");
    assert.ok(hasWall(castleW, 160, 2), "Castle north wall missing");
    assert.ok(hasWall(castleE, 236, 2), "Castle NE corner wall missing");
    assert.ok(hasWall(nc, 160, 48), "Shared Castle/Highplane wall at z=48 missing");
    assert.equal(hasWall(nc, 180, 48), false, "Shared Castle/Highplane gate should be open");

    // Centered Highplane market frames the Royal Square fountain (z: 65..78)
    const marketStalls = nc.objects.filter((o) => o.kind === "market_stall");
    assert.ok(marketStalls.length >= 4, "Highplane market should have stalls framing Royal Square");
    assert.ok(marketStalls.every((s) => s.z >= 65 && s.z <= 78), "Market stalls should be centered around Royal Square");

    // Decorated royal promenade connects the Castle Gate (z=48) to the market (z=65)
    const carpets = nc.objects.filter((o) => o.kind === "carpet" && o.x >= 179 && o.x <= 181 && o.z >= 49 && o.z <= 64);
    assert.ok(carpets.length >= 40, "Royal promenade carpet should run from the castle gate to the market");
    const promenadeArmor = nc.objects.filter((o) => o.kind === "armor_stand" && o.z === 51);
    assert.equal(promenadeArmor.length, 2, "Ceremonial armor stands should flank the castle gate approach");
    const promenadeTrees = nc.objects.filter((o) => o.kind === "cherry_tree" && o.z >= 50 && o.z <= 64);
    assert.ok(promenadeTrees.length >= 2, "Ornamental cherry trees should decorate the castle promenade");
  });

  it("populates Banereach expansion regions: Redwatch, Willowford, Timberfall, Saltmere, and Blightspire Ruins", () => {
    assert.equal(getChunkRegion(4, 8).label, "Redwatch");
    assert.equal(getChunkRegion(5, 3).label, "Willowford");
    assert.equal(getChunkRegion(2, 6).label, "Timberfall");
    assert.equal(getChunkRegion(9, 4).label, "Saltmere");
    assert.equal(getChunkRegion(2, 1).label, "Outer Ruins");
    assert.equal(getChunkRegion(1, 0).label, "Fallen Cloister");
    assert.equal(getChunkRegion(0, 1).label, "Blightspire Sanctum");

    // Redwatch Bank & Vault Basement stairs
    const rwNW = generateWorldChunk(4, 8, 2032);
    assert.ok(rwNW.objects.some((o) => o.kind === "stairs_down" && o.x === 186 && o.z === 334), "Redwatch Bank stairs_down missing");
    assert.ok(rwNW.objects.some((o) => o.kind === "stairs_up" && o.x === 177 && o.z === 353), "Redwatch Vault stairs_up missing");
    assert.equal(rwNW.objects.some((o) => o.kind === "town_wall" && o.x === 166 && o.z === 344), false, "Redwatch west gate should be open");

    // Timberfall palisade & open east gate
    const tfSE = generateWorldChunk(3, 7, 2032);
    assert.equal(tfSE.objects.some((o) => o.kind === "timber_wall" && o.x === 148 && o.z === 284), false, "Timberfall east gate should be open");

    // Saltmere coastal cottages & shopkeeper
    const smN = generateWorldChunk(9, 4, 2032);
    assert.ok(smN.npcs.some((n) => n.kind === "fisher"), "Saltmere should have a fisher NPC");
    assert.ok(smN.npcs.some((n) => n.kind === "shopkeeper"), "Saltmere should have a shopkeeper NPC");

    // Blightspire Ruins monsters & Malakor the Undying boss
    const outer = generateWorldChunk(2, 1, 2032);
    assert.ok(outer.npcs.some((n) => n.kind === "ruin_cultist"), "Outer Ruins should spawn ruin_cultist");
    const cloister = generateWorldChunk(1, 0, 2032);
    assert.ok(cloister.npcs.some((n) => n.kind === "crypt_knight"), "Fallen Cloister should spawn crypt_knight");
    const sanctum = generateWorldChunk(0, 1, 2032);
    assert.ok(sanctum.npcs.some((n) => n.kind === "malakor_the_undying"), "Blightspire Sanctum should spawn Malakor the Undying boss");
  });
});
