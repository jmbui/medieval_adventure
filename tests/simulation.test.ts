import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { GROUND_ITEM_DESPAWN_TICKS, INVENTORY_SIZE, SPAWN_TILE, xpForLevel } from "../src/shared/data.ts";
import type { SavedGameState } from "../src/shared/types.ts";
import { GameSimulation } from "../src/sim/simulation.ts";

function advanceTicks(sim: GameSimulation, count = 1): void {
  const internal = sim as unknown as { stepTick: () => void };
  for (let i = 0; i < count; i++) {
    internal.stepTick();
  }
}

function makeBaseSave(overrides: Partial<SavedGameState> = {}): SavedGameState {
  const inventory = new Array(INVENTORY_SIZE).fill(null);
  return {
    version: 1,
    tick: 5,
    playerX: SPAWN_TILE.x,
    playerZ: SPAWN_TILE.z,
    inventory,
    equipment: {
      head: null,
      cape: null,
      necklace: null,
      chest: null,
      weapon: null,
      shield: null,
      legs: null,
      ammo: null
    },
    toolBelt: {
      wood_axe: { itemId: "copper_axe", quantity: 1 },
      pickaxe: { itemId: "copper_pickaxe", quantity: 1 },
      knife: { itemId: "copper_knife", quantity: 1 },
      fishing_rod: { itemId: "fishing_rod", quantity: 1 },
      tinderbox: { itemId: "tinderbox", quantity: 1 },
      chisel: { itemId: "chisel", quantity: 1 },
      needle: { itemId: "needle", quantity: 1 },
      rune_pouch: null
    },
    furnaceFuel: 0,
    skills: {
      woodcutting: { xp: 0, level: 1 },
      firemaking: { xp: 0, level: 1 },
      mining: { xp: 0, level: 1 },
      smithing: { xp: 0, level: 1 },
      crafting: { xp: 0, level: 1 },
      fletching: { xp: 0, level: 1 },
      fishing: { xp: 0, level: 1 },
      cooking: { xp: 0, level: 1 },
      prayer: { xp: 0, level: 1 },
      attack: { xp: 0, level: 1 },
      strength: { xp: 0, level: 1 },
      defence: { xp: 0, level: 1 },
      ranged: { xp: 0, level: 1 },
      magic: { xp: 0, level: 1 },
      hitpoints: { xp: 1154, level: 10 }
    },
    ...overrides
  };
}

describe("GameSimulation crafting & pottery", () => {
  it("completes the full pottery -> cooking -> eating loop and returns the empty vessel", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "clay", quantity: 1 };
    save.inventory[1] = { itemId: "raw_meat", quantity: 1 };
    save.furnaceFuel = 5;
    save.playerX = 12;
    save.playerZ = 19; // adjacent to potter_wheel (12, 20)
    save.skills.crafting = { xp: xpForLevel(10), level: 10 };
    save.skills.cooking = { xp: xpForLevel(20), level: 20 };
    sim.enqueueCommand({ type: "load_save", save });

    // Soften clay -> soft_clay
    sim.enqueueCommand({ type: "soften_clay", slotIndex: 0 });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.inventory[0]?.itemId, "soft_clay");

    // Shape at potter's wheel -> unfired_pie_dish
    const wheel = sim.getSnapshot().objects.find((o) => o.kind === "potter_wheel")!;
    assert.ok(wheel);
    sim.enqueueCommand({ type: "interact_object", objectId: wheel.id });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.activeStation, "potter_wheel");
    sim.enqueueCommand({ type: "shape_pottery", unfiredItemId: "unfired_pie_dish" });
    advanceTicks(sim, 1);
    assert.ok(sim.getSnapshot().player.inventory.some((s) => s?.itemId === "unfired_pie_dish"));

    // Fire at furnace (13, 18) -> pie_dish
    const furnace = sim.getSnapshot().objects.find((o) => o.kind === "furnace")!;
    sim.enqueueCommand({ type: "interact_object", objectId: furnace.id });
    advanceTicks(sim, 4);
    assert.equal(sim.getSnapshot().player.activeStation, "furnace");
    sim.enqueueCommand({ type: "fire_pottery", unfiredItemId: "unfired_pie_dish" });
    advanceTicks(sim, 1);
    assert.ok(sim.getSnapshot().player.inventory.some((s) => s?.itemId === "pie_dish"));

    // Cook meat pie at campfire (14, 20) -> meat_pie
    const campfire = sim.getSnapshot().objects.find((o) => o.kind === "campfire")!;
    sim.enqueueCommand({ type: "interact_object", objectId: campfire.id });
    advanceTicks(sim, 5);
    assert.equal(sim.getSnapshot().player.activeStation, "cooking");
    sim.enqueueCommand({ type: "cook_dish", outputItemId: "meat_pie" });
    advanceTicks(sim, 1);
    const pieSlot = sim.getSnapshot().player.inventory.findIndex((s) => s?.itemId === "meat_pie");
    assert.ok(pieSlot >= 0);

    // Eat meat pie -> returns empty pie_dish in the slot
    sim.enqueueCommand({ type: "eat_item", slotIndex: pieSlot });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.inventory[pieSlot]?.itemId, "pie_dish");
  });

  it("bakes flour into bread and fish pie at a campfire and returns the pie dish when eaten", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "flour", quantity: 1 };
    save.inventory[1] = { itemId: "flour", quantity: 1 };
    save.inventory[2] = { itemId: "raw_trout", quantity: 1 };
    save.inventory[3] = { itemId: "pie_dish", quantity: 1 };
    save.skills.cooking = { xp: xpForLevel(18), level: 18 };
    sim.enqueueCommand({ type: "load_save", save });

    const campfire = sim.getSnapshot().objects.find((o) => o.kind === "campfire")!;
    sim.enqueueCommand({ type: "interact_object", objectId: campfire.id });
    advanceTicks(sim, 5);
    assert.equal(sim.getSnapshot().player.activeStation, "cooking");

    sim.enqueueCommand({ type: "bake_item", outputItemId: "bread" });
    sim.enqueueCommand({ type: "bake_item", outputItemId: "fish_pie" });
    advanceTicks(sim, 1);

    const inv = sim.getSnapshot().player.inventory;
    assert.ok(inv.some((s) => s?.itemId === "bread"));
    const fishPieSlot = inv.findIndex((s) => s?.itemId === "fish_pie");
    assert.ok(fishPieSlot >= 0);

    // Eating fish pie returns the empty pie_dish.
    sim.enqueueCommand({ type: "eat_item", slotIndex: fishPieSlot });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.inventory[fishPieSlot]?.itemId, "pie_dish");
  });

  it("crafts leather gear, cuts gems, and assembles amulets", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "cowhide", quantity: 1 };
    save.inventory[1] = { itemId: "uncut_sapphire", quantity: 1 };
    save.inventory[2] = { itemId: "silver_bar", quantity: 1 };
    save.skills.crafting = { xp: xpForLevel(15), level: 15 };
    sim.enqueueCommand({ type: "load_save", save });

    // Tan cowhide -> leather, craft leather_cowl
    sim.enqueueCommand({ type: "soften_clay", slotIndex: 0 });
    sim.enqueueCommand({ type: "craft_item", itemId: "leather_cowl" });
    advanceTicks(sim, 1);
    assert.ok(sim.getSnapshot().player.inventory.some((s) => s?.itemId === "leather_cowl"));

    // Cut sapphire -> sapphire, craft sapphire_amulet (uses silver_bar)
    sim.enqueueCommand({ type: "craft_item", itemId: "sapphire" });
    sim.enqueueCommand({ type: "craft_item", itemId: "sapphire_amulet" });
    advanceTicks(sim, 1);
    assert.ok(sim.getSnapshot().player.inventory.some((s) => s?.itemId === "sapphire_amulet"));
  });
});

describe("GameSimulation prayer", () => {
  it("buries bones for XP, toggles and drains prayer, and recharges at the altar", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "bones", quantity: 1 };
    save.inventory[1] = { itemId: "big_bones", quantity: 1 };
    save.playerX = 16;
    save.playerZ = 21; // adjacent to altar at (16, 22)
    sim.enqueueCommand({ type: "load_save", save });

    // Bury bones -> +10 XP
    sim.enqueueCommand({ type: "bury_bones", slotIndex: 0 });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.inventory[0], null);
    assert.equal(sim.getSnapshot().player.skills.prayer.xp, 10);

    // Activate Thick Skin (Lvl 1, 0.15 drain/tick) -> drains 1 pt after 7 ticks.
    sim.enqueueCommand({ type: "toggle_prayer", prayerId: "thick_skin" });
    advanceTicks(sim, 1);
    assert.ok(sim.getSnapshot().player.activePrayers.includes("thick_skin"));

    advanceTicks(sim, 7);
    const drained = sim.getSnapshot().player;
    assert.equal(drained.currentPrayer, 0);
    assert.equal(drained.activePrayers.length, 0);

    // Pray at altar to recharge back to full.
    const altar = sim.getSnapshot().objects.find((o) => o.kind === "altar")!;
    assert.ok(altar);
    sim.enqueueCommand({ type: "interact_object", objectId: altar.id });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.currentPrayer, sim.getSnapshot().player.skills.prayer.level);
  });

  it("enforces Prayer level requirement when toggling higher prayers", () => {
    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "toggle_prayer", prayerId: "protect_from_melee" });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.activePrayers.length, 0);
  });
});

describe("GameSimulation firemaking", () => {
  it("lights logs into a ground fire, grants XP, steps player aside, allows cooking, and expires", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "pine_logs", quantity: 1 };
    save.inventory[1] = { itemId: "raw_shrimp", quantity: 1 };
    sim.enqueueCommand({ type: "load_save", save });

    const before = sim.getSnapshot();
    assert.equal(before.fires.length, 0);
    assert.equal(before.player.toolBelt.tinderbox?.itemId, "tinderbox");

    sim.enqueueCommand({ type: "light_fire", slotIndex: 0 });
    advanceTicks(sim, 1);

    const after = sim.getSnapshot();
    assert.equal(after.player.inventory[0], null);
    assert.equal(after.fires.length, 1);
    assert.equal(after.fires[0].logItemId, "pine_logs");
    assert.equal(after.fires[0].x, before.player.x);
    assert.equal(after.fires[0].z, before.player.z);
    assert.equal(after.player.skills.firemaking.xp, 40);
    assert.ok(after.player.x !== before.player.x || after.player.z !== before.player.z);

    // Interacting with the player-lit ground fire opens the cooking station.
    sim.enqueueCommand({ type: "interact_fire", fireId: after.fires[0].id });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.activeStation, "cooking");

    // Fire extinguishes once its burn duration (100 ticks) elapses.
    advanceTicks(sim, 100);
    assert.equal(sim.getSnapshot().fires.length, 0);
  });

  it("enforces Firemaking level requirements and tinderbox presence", () => {
    const sim = new GameSimulation(2032);
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "oak_logs", quantity: 1 };
    save.inventory[1] = { itemId: "pine_logs", quantity: 1 };
    sim.enqueueCommand({ type: "load_save", save });

    // Oak logs require Firemaking level 15.
    sim.enqueueCommand({ type: "light_fire", slotIndex: 0 });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().fires.length, 0);
    assert.equal(sim.getSnapshot().player.inventory[0]?.itemId, "oak_logs");

    // Removing the tinderbox prevents lighting even pine logs.
    sim.enqueueCommand({ type: "retrieve_tool", slot: "tinderbox" });
    advanceTicks(sim, 1);
    const tinderIdx = sim.getSnapshot().player.inventory.findIndex((s) => s?.itemId === "tinderbox");
    sim.enqueueCommand({ type: "drop_item", slotIndex: tinderIdx });
    advanceTicks(sim, 1);
    sim.enqueueCommand({ type: "light_fire", slotIndex: 1 });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().fires.length, 0);
    assert.equal(sim.getSnapshot().player.inventory[1]?.itemId, "pine_logs");
  });
});

describe("GameSimulation movement & ground items", () => {
  it("walks one tile per tick along a valid path", () => {
    const sim = new GameSimulation(2032);
    const start = sim.getSnapshot().player;
    assert.equal(start.x, SPAWN_TILE.x);
    assert.equal(start.z, SPAWN_TILE.z);

    sim.enqueueCommand({ type: "walk_to", target: { x: SPAWN_TILE.x + 2, z: SPAWN_TILE.z } });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.x, SPAWN_TILE.x + 1);
    assert.equal(sim.getSnapshot().player.action, "walking");

    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.x, SPAWN_TILE.x + 2);

    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.action, "idle");
  });

  it("drops, picks up, and despawns ground items after 42 ticks", () => {
    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "drop_item", slotIndex: 0 });
    advanceTicks(sim, 1);

    let snap = sim.getSnapshot();
    assert.equal(snap.player.inventory[0], null);
    assert.equal(snap.groundItems.length, 1);
    assert.equal(snap.groundItems[0].itemId, "copper_sword");
    assert.equal(snap.groundItems[0].despawnAtTick, snap.tick + GROUND_ITEM_DESPAWN_TICKS);

    // Pick it back up before despawn.
    sim.enqueueCommand({ type: "pickup_item", groundItemId: snap.groundItems[0].id });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.groundItems.length, 0);
    assert.ok(snap.player.inventory.some((s) => s?.itemId === "copper_sword"));

    // Drop again and let it expire.
    const slotIdx = snap.player.inventory.findIndex((s) => s?.itemId === "copper_sword");
    sim.enqueueCommand({ type: "drop_item", slotIndex: slotIdx });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().groundItems.length, 1);

    advanceTicks(sim, GROUND_ITEM_DESPAWN_TICKS - 1);
    assert.equal(sim.getSnapshot().groundItems.length, 1);

    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().groundItems.length, 0);
  });
});

describe("GameSimulation equipment & tool belt", () => {
  it("displaces equipped shield when wielding a two-handed bow", () => {
    const sim = new GameSimulation(2032);
    // Starter bag: 0=copper_sword, 1=pine_round_shield, 2=pine_bow, 3=pine_copper_arrow (15)
    sim.enqueueCommand({ type: "equip_item", slotIndex: 0 });
    sim.enqueueCommand({ type: "equip_item", slotIndex: 1 });
    advanceTicks(sim, 1);

    let snap = sim.getSnapshot();
    assert.equal(snap.player.equipment.weapon?.itemId, "copper_sword");
    assert.equal(snap.player.equipment.shield?.itemId, "pine_round_shield");

    // Equip 2H pine_bow from slot 2 -> should displace both sword and shield.
    sim.enqueueCommand({ type: "equip_item", slotIndex: 2 });
    advanceTicks(sim, 1);

    snap = sim.getSnapshot();
    assert.equal(snap.player.equipment.weapon?.itemId, "pine_bow");
    assert.equal(snap.player.equipment.shield, null);
    assert.ok(snap.player.inventory.some((s) => s?.itemId === "copper_sword"));
    assert.ok(snap.player.inventory.some((s) => s?.itemId === "pine_round_shield"));
  });

  it("stacks identical ammo when equipping into the ammo slot", () => {
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "pine_copper_arrow", quantity: 10 };
    save.equipment.ammo = { itemId: "pine_copper_arrow", quantity: 15 };

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });
    sim.enqueueCommand({ type: "equip_item", slotIndex: 0 });
    advanceTicks(sim, 1);

    const snap = sim.getSnapshot();
    assert.equal(snap.player.equipment.ammo?.itemId, "pine_copper_arrow");
    assert.equal(snap.player.equipment.ammo?.quantity, 25);
    assert.equal(snap.player.inventory[0], null);
  });

  it("retrieves and re-stores tools on the tool belt", () => {
    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "retrieve_tool", slot: "wood_axe" });
    advanceTicks(sim, 1);

    let snap = sim.getSnapshot();
    assert.equal(snap.player.toolBelt.wood_axe, null);
    const axeIdx = snap.player.inventory.findIndex((s) => s?.itemId === "copper_axe");
    assert.ok(axeIdx >= 0);

    sim.enqueueCommand({ type: "store_tool", slotIndex: axeIdx });
    advanceTicks(sim, 1);

    snap = sim.getSnapshot();
    assert.equal(snap.player.toolBelt.wood_axe?.itemId, "copper_axe");
    assert.equal(snap.player.inventory[axeIdx], null);
  });

  it("equips armor across head, chest, legs, cape, and necklace slots and enforces Defence level", () => {
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "copper_helmet", quantity: 1 };
    save.inventory[1] = { itemId: "copper_platebody", quantity: 1 };
    save.inventory[2] = { itemId: "copper_platelegs", quantity: 1 };
    save.inventory[3] = { itemId: "traveler_cape", quantity: 1 };
    save.inventory[4] = { itemId: "bone_amulet", quantity: 1 };
    save.inventory[5] = { itemId: "iron_platebody", quantity: 1 }; // requires Defence 15

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });
    for (let i = 0; i <= 5; i++) {
      sim.enqueueCommand({ type: "equip_item", slotIndex: i });
    }
    advanceTicks(sim, 1);

    const snap = sim.getSnapshot();
    assert.equal(snap.player.equipment.head?.itemId, "copper_helmet");
    assert.equal(snap.player.equipment.chest?.itemId, "copper_platebody");
    assert.equal(snap.player.equipment.legs?.itemId, "copper_platelegs");
    assert.equal(snap.player.equipment.cape?.itemId, "traveler_cape");
    assert.equal(snap.player.equipment.necklace?.itemId, "bone_amulet");
    assert.equal(snap.player.inventory[5]?.itemId, "iron_platebody");
  });
});

describe("GameSimulation crafting loop", () => {
  it("fuels the furnace, smelts a copper bar, and forges arrowtips at the anvil", () => {
    const save = makeBaseSave();
    save.playerX = 14;
    save.playerZ = 18;
    save.inventory[0] = { itemId: "pine_logs", quantity: 1 };
    save.inventory[1] = { itemId: "copper_ore", quantity: 1 };

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });

    const furnace = sim.world.objects.find((o) => o.kind === "furnace")!;
    sim.enqueueCommand({ type: "interact_object", objectId: furnace.id });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.activeStation, "furnace");

    sim.enqueueCommand({ type: "add_fuel", slotIndex: 0 });
    sim.enqueueCommand({ type: "smelt_bar", barId: "copper_bar" });
    advanceTicks(sim, 1);

    let snap = sim.getSnapshot();
    assert.equal(snap.player.furnaceFuel, 0);
    assert.ok(snap.player.skills.smithing.xp > 0);
    assert.ok(snap.player.inventory.some((s) => s?.itemId === "copper_bar"));

    // Walk to anvil and forge 15x copper arrowtips from 1 bar.
    const anvil = sim.world.objects.find((o) => o.kind === "anvil")!;
    sim.enqueueCommand({ type: "interact_object", objectId: anvil.id });
    advanceTicks(sim, 3);
    assert.equal(sim.getSnapshot().player.activeStation, "anvil");

    sim.enqueueCommand({ type: "forge_item", itemId: "copper_arrowtips" });
    advanceTicks(sim, 1);

    snap = sim.getSnapshot();
    assert.equal(
      snap.player.inventory.find((s) => s?.itemId === "copper_arrowtips")?.quantity,
      15
    );
  });

  it("carves pine shafts and assembles arrows via fletching", () => {
    const save = makeBaseSave();
    save.inventory[0] = { itemId: "pine_logs", quantity: 1 };
    save.inventory[1] = { itemId: "copper_arrowtips", quantity: 15 };

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });
    sim.enqueueCommand({ type: "open_fletching" });
    assert.equal(sim.getSnapshot().player.activeStation, "fletching");

    sim.enqueueCommand({ type: "fletch_item", recipeKind: "shaft", wood: "pine" });
    sim.enqueueCommand({
      type: "fletch_item",
      recipeKind: "arrow",
      wood: "pine",
      metal: "copper"
    });
    advanceTicks(sim, 1);

    const snap = sim.getSnapshot();
    assert.equal(
      snap.player.inventory.find((s) => s?.itemId === "pine_copper_arrow")?.quantity,
      15
    );
    assert.ok(snap.player.skills.fletching.xp > 0);
  });

  it("cooks food without burning at high level and heals when eaten", () => {
    const save = makeBaseSave();
    save.playerX = 15;
    save.playerZ = 20;
    save.inventory[0] = { itemId: "raw_shrimp", quantity: 1 };
    save.skills.cooking = { xp: xpForLevel(30), level: 30 };

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });

    const campfire = sim.world.objects.find((o) => o.kind === "campfire")!;
    sim.enqueueCommand({ type: "interact_object", objectId: campfire.id });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.activeStation, "cooking");

    sim.enqueueCommand({ type: "cook_item", rawItemId: "raw_shrimp" });
    advanceTicks(sim, 1);

    let snap = sim.getSnapshot();
    const cookedIdx = snap.player.inventory.findIndex((s) => s?.itemId === "cooked_shrimp");
    assert.ok(cookedIdx >= 0, "expected level 30 cooking to never burn shrimp");

    // Simulate damage and eat the shrimp.
    (sim as unknown as { player: { currentHp: number } }).player.currentHp = 5;
    sim.enqueueCommand({ type: "eat_item", slotIndex: cookedIdx });
    advanceTicks(sim, 1);

    snap = sim.getSnapshot();
    assert.equal(snap.player.currentHp, 8);
    assert.equal(snap.player.inventory[cookedIdx], null);
  });
});

describe("GameSimulation persistence & reset", () => {
  it("exports and reloads save state accurately", () => {
    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "walk_to", target: { x: SPAWN_TILE.x + 1, z: SPAWN_TILE.z } });
    advanceTicks(sim, 1);

    const exported = sim.exportSave();
    const fresh = new GameSimulation(2032);
    fresh.enqueueCommand({ type: "load_save", save: exported });

    assert.deepEqual(fresh.exportSave(), exported);
  });

  it("handles legacy saves with missing optional fields and unwalkable coordinates", () => {
    const legacy = makeBaseSave({
      playerX: -50,
      playerZ: 999,
      furnaceFuel: undefined as unknown as number,
      equipment: undefined as unknown as SavedGameState["equipment"],
      toolBelt: undefined as unknown as SavedGameState["toolBelt"]
    });
    legacy.inventory = [{ itemId: "copper_sword", quantity: 1 }];
    legacy.skills.smithing = { xp: xpForLevel(15), level: 1 }; // stale level should recompute

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save: legacy });

    const snap = sim.getSnapshot();
    assert.equal(snap.player.x, 0);
    assert.equal(snap.player.z, 39);
    assert.equal(snap.player.inventory.length, INVENTORY_SIZE);
    assert.equal(snap.player.furnaceFuel, 0);
    assert.equal(snap.player.skills.smithing.level, 15);
  });

  it("shares ground items, players, and world state across multiplayer sessions", () => {
    const sim = new GameSimulation(2032, true);
    sim.addPlayer("p-1", "Alice");
    const bobInit = sim.addPlayer("p-2", "Bob");
    const aliceSnap0 = sim.getSnapshotFor("p-1")!.snapshot;

    assert.equal(aliceSnap0.otherPlayers?.length, 1);
    assert.equal(aliceSnap0.otherPlayers?.[0].name, "Bob");
    assert.equal(bobInit.snapshot.otherPlayers?.length, 1);
    assert.equal(bobInit.snapshot.otherPlayers?.[0].name, "Alice");

    // Alice drops an item and Bob sees the exact same ground item in the shared world.
    sim.enqueueCommandFor("p-1", { type: "drop_item", slotIndex: 0 });
    const tick1 = sim.stepSharedTick();
    const aliceSnap = tick1.get("p-1")!.snapshot;
    const bobSnap = tick1.get("p-2")!.snapshot;
    assert.equal(aliceSnap.groundItems.length, 1);
    assert.equal(bobSnap.groundItems.length, 1);
    assert.equal(bobSnap.groundItems[0].id, aliceSnap.groundItems[0].id);

    // Bob picks up Alice's dropped item and it disappears for both players.
    const droppedId = aliceSnap.groundItems[0].id;
    sim.enqueueCommandFor("p-2", { type: "pickup_item", groundItemId: droppedId });
    const tick2 = sim.stepSharedTick();
    assert.equal(tick2.get("p-1")!.snapshot.groundItems.length, 0);
    assert.equal(tick2.get("p-2")!.snapshot.groundItems.length, 0);

    // Removing Bob clears him from Alice's remote player list.
    sim.removePlayer("p-2");
    const tick3 = sim.stepSharedTick();
    assert.equal(tick3.get("p-1")!.snapshot.otherPlayers?.length, 0);
  });

  it("starts with Magic unlocked, grants starter runes from Mage Alaric once, and supports elemental casting", () => {
    const sim = new GameSimulation(2032);
    assert.equal(sim.getSnapshot().player.magicUnlocked, true);
    assert.equal(sim.getSnapshot().player.toolBelt.rune_pouch?.itemId, "rune_pouch");
    assert.equal(sim.getSnapshot().player.runePouch.air_rune, 10);
    assert.equal(sim.getSnapshot().player.runePouch.water_rune, 10);
    assert.equal(sim.getSnapshot().player.runePouch.earth_rune, 10);
    assert.equal(sim.getSnapshot().player.runePouch.fire_rune, 10);

    // Move next to Mage Alaric and interact to claim the one-time starter rune pack.
    const trainer = sim.world.npcs.find((n) => n.kind === "mage_trainer")!;
    const internal = sim as unknown as {
      player: { x: number; z: number; prevX: number; prevZ: number };
    };
    internal.player.x = trainer.x;
    internal.player.z = trainer.z + 1;
    internal.player.prevX = trainer.x;
    internal.player.prevZ = trainer.z + 1;
    sim.enqueueCommand({ type: "interact_npc", npcId: trainer.id });
    advanceTicks(sim, 2);

    let snap = sim.getSnapshot();
    assert.equal(snap.player.magicUnlocked, true);
    assert.equal(snap.player.claimedMagePack, true);
    assert.equal(snap.player.currentMana, 11);
    assert.equal(snap.player.toolBelt.rune_pouch?.itemId, "rune_pouch");
    assert.ok(snap.player.inventory.some((s) => s?.itemId === "wooden_staff"));
    assert.equal(snap.player.runePouch.air_rune, 30);
    assert.equal(snap.player.runePouch.water_rune, 30);
    assert.equal(snap.player.runePouch.earth_rune, 25);
    assert.equal(snap.player.runePouch.fire_rune, 25);

    // Withdraw water runes to bag and store them back into the rune pouch.
    sim.enqueueCommand({ type: "withdraw_rune", runeId: "water_rune" });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.runePouch.water_rune, 0);
    const waterIdx = snap.player.inventory.findIndex((s) => s?.itemId === "water_rune");
    assert.ok(waterIdx >= 0);
    assert.equal(snap.player.inventory[waterIdx]?.quantity, 30);
    sim.enqueueCommand({ type: "store_rune", slotIndex: waterIdx });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.runePouch.water_rune, 30);
    assert.equal(snap.player.inventory[waterIdx], null);

    // Select Wind Strike and verify it can autocast.
    sim.enqueueCommand({ type: "select_spell", spellId: "wind_strike" });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.selectedSpell, "wind_strike");

    // Switching weapons while out of combat should unselect the active spell.
    const swordIdx = sim.getSnapshot().player.inventory.findIndex((s) => s?.itemId === "copper_sword");
    assert.ok(swordIdx >= 0);
    sim.enqueueCommand({ type: "equip_item", slotIndex: swordIdx });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.selectedSpell, null);

    // Re-select Wind Strike for the combat test below.
    sim.enqueueCommand({ type: "select_spell", spellId: "wind_strike" });
    advanceTicks(sim, 1);
    assert.equal(sim.getSnapshot().player.selectedSpell, "wind_strike");

    // Equip Staff of Air so air_rune is infinite, then cast on a chicken.
    const invSave = sim.exportSave();
    invSave.equipment!.weapon = { itemId: "staff_of_air", quantity: 1 };
    const chicken = sim.world.npcs.find((n) => n.kind === "chicken")!;
    invSave.playerX = chicken.x + 2;
    invSave.playerZ = chicken.z;
    invSave.currentMana = 14;
    sim.enqueueCommand({ type: "load_save", save: invSave });

    const airBefore = sim.getSnapshot().player.runePouch.air_rune;
    sim.enqueueCommand({ type: "interact_npc", npcId: chicken.id });
    advanceTicks(sim, 1);

    snap = sim.getSnapshot();
    const airAfter = snap.player.runePouch.air_rune;
    assert.equal(airAfter, airBefore, "Staff of Air should not consume air runes");
    assert.ok(snap.player.currentMana < 14, "casting should consume mana");
    assert.ok(snap.player.skills.magic.xp > 0, "casting should grant Magic XP");
    assert.ok(snap.spellCasts.length >= 1, "casting should emit a projectile trace");

    // Home Teleport returns player to SPAWN_TILE and starts cooldown.
    sim.enqueueCommand({ type: "cast_utility_spell", spellId: "home_teleport" });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.x, SPAWN_TILE.x);
    assert.equal(snap.player.z, SPAWN_TILE.z);
    assert.ok(snap.player.homeTeleportReadyTick > snap.tick);
  });

  it("enforces Personal Chest 16-slot limit, stacks existing items, and keeps locked Bank separate", () => {
    const save = makeBaseSave();
    const sixteenUniqueItems = [
      "pine_logs",
      "oak_logs",
      "willow_logs",
      "cherry_logs",
      "maple_logs",
      "yew_logs",
      "copper_ore",
      "tin_ore",
      "iron_ore",
      "silver_ore",
      "coal_ore",
      "gold_ore",
      "mithril_ore",
      "soft_clay",
      "bones",
      "raw_shrimp"
    ] as const;

    sixteenUniqueItems.forEach((itemId, idx) => {
      save.inventory[idx] = { itemId, quantity: 1 };
    });
    save.inventory[16] = { itemId: "raw_trout", quantity: 1 }; // 17th unique item
    save.inventory[17] = { itemId: "pine_logs", quantity: 2 }; // existing item should still stack

    const sim = new GameSimulation(2032);
    sim.enqueueCommand({ type: "load_save", save });
    assert.equal(sim.getSnapshot().player.chestCount, 1);
    assert.equal(sim.getSnapshot().player.bankUnlocked, false);

    // Interacting with the world Personal Chest object should open the chest panel.
    const chestObj = sim.world.objects.find((o) => o.kind === "chest")!;
    const bankObj = sim.world.objects.find((o) => o.kind === "bank_booth")!;
    sim.enqueueCommand({ type: "interact_object", objectId: chestObj.id });
    advanceTicks(sim, 3);
    assert.equal(sim.getSnapshot().player.activeStation, "chest");
    sim.enqueueCommand({ type: "interact_object", objectId: bankObj.id });
    advanceTicks(sim, 6);
    assert.equal(sim.getSnapshot().player.activeStation, "bank");
    sim.enqueueCommand({ type: "close_station" });

    // Deposit first 16 unique items.
    for (let i = 0; i < 16; i++) {
      sim.enqueueCommand({ type: "deposit_item", target: "chest", slotIndex: i });
    }
    advanceTicks(sim, 1);
    let snap = sim.getSnapshot();
    assert.equal(Object.keys(snap.player.chest).length, 16);

    // 17th unique item should be rejected.
    sim.enqueueCommand({ type: "deposit_item", target: "chest", slotIndex: 16 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chest.raw_trout, undefined);
    assert.equal(snap.player.inventory[16]?.itemId, "raw_trout");

    // Existing item (pine_logs) should stack cleanly even at 16/16 unique slots.
    sim.enqueueCommand({ type: "deposit_item", target: "chest", slotIndex: 17 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chest.pine_logs, 3);
    assert.equal(snap.player.inventory[17], null);

    // Withdraw 2 pine_logs back to Bag.
    sim.enqueueCommand({
      type: "withdraw_item",
      target: "chest",
      itemId: "pine_logs",
      quantity: 2
    });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chest.pine_logs, 1);

    // Bank stays locked and completely isolated from Chest.
    sim.enqueueCommand({ type: "deposit_item", target: "bank", slotIndex: 16 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(Object.keys(snap.player.bank).length, 0);
    assert.equal(snap.player.inventory[16]?.itemId, "raw_trout");

    // Future expansion: 2 chests allow 32 unique slots so raw_trout fits.
    const expandedSave = sim.exportSave();
    expandedSave.chestCount = 2;
    sim.enqueueCommand({ type: "load_save", save: expandedSave });
    sim.enqueueCommand({ type: "deposit_item", target: "chest", slotIndex: 16 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chest.raw_trout, 1);
  });

  it("stores, withdraws, auto-collects, and persists coins with the tool belt coin pouch", () => {
    const sim = new GameSimulation({ seed: 2032 });
    let snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 0);
    assert.equal(snap.player.toolBelt.coin_pouch?.itemId, "coin_pouch");

    // Load a save containing coins in the Bag.
    const save = sim.exportSave();
    save.inventory[10] = { itemId: "coins", quantity: 45 };
    sim.enqueueCommand({ type: "load_save", save });
    advanceTicks(sim, 1);

    // Store coins from Bag into Coin Pouch.
    sim.enqueueCommand({ type: "store_coins", slotIndex: 10 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 45);
    assert.equal(snap.player.inventory[10], null);

    // Partial withdraw back to Bag.
    sim.enqueueCommand({ type: "withdraw_coins", quantity: 15 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 30);
    const coinSlotIdx = snap.player.inventory.findIndex((s) => s?.itemId === "coins");
    assert.ok(coinSlotIdx >= 0);
    assert.equal(snap.player.inventory[coinSlotIdx]?.quantity, 15);

    // Dropping coins and picking them up routes directly into the Coin Pouch.
    sim.enqueueCommand({ type: "drop_item", slotIndex: coinSlotIdx });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    const dropped = snap.groundItems.find((g) => g.itemId === "coins");
    assert.ok(dropped);
    sim.enqueueCommand({ type: "pickup_item", groundItemId: dropped.id });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 45);
    assert.equal(snap.groundItems.find((g) => g.itemId === "coins"), undefined);

    // Save/load round-trips coins and migrates legacy saves lacking coin_pouch.
    const legacySave = sim.exportSave();
    const legacyBelt = { ...legacySave.toolBelt! } as Record<string, unknown>;
    delete legacyBelt.coin_pouch;
    sim.enqueueCommand({
      type: "load_save",
      save: { ...legacySave, toolBelt: legacyBelt as NonNullable<typeof legacySave.toolBelt> }
    });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 45);
    assert.equal(snap.player.toolBelt.coin_pouch?.itemId, "coin_pouch");
  });

  it("unlocks the Bank vault and purchases extra Personal Chests using coins", () => {
    const sim = new GameSimulation({ seed: 2032 });
    const save = sim.exportSave();
    save.coins = 140;
    sim.enqueueCommand({ type: "load_save", save });
    advanceTicks(sim, 1);

    // Unlock Bank (100 gp) -> leaves 40 gp
    sim.enqueueCommand({ type: "unlock_bank" });
    advanceTicks(sim, 1);
    let snap = sim.getSnapshot();
    assert.equal(snap.player.bankUnlocked, true);
    assert.equal(snap.player.coins, 40);

    // Buy extra chest fails with 40 gp (< 50 gp)
    sim.enqueueCommand({ type: "buy_chest" });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chestCount, 1);

    // Grant 20 more gp (60 gp) and purchase 2nd chest (50 gp) -> leaves 10 gp
    const funded = sim.exportSave();
    funded.coins = 60;
    sim.enqueueCommand({ type: "load_save", save: funded });
    sim.enqueueCommand({ type: "buy_chest" });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.chestCount, 2);
    assert.equal(snap.player.coins, 10);

    // Bank now accepts deposits
    sim.enqueueCommand({ type: "deposit_item", target: "bank", slotIndex: 0 });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.bank.copper_sword, 1);
  });

  it("buys and sells items via the reusable shop system", () => {
    const sim = new GameSimulation({ seed: 2032 });
    const save = sim.exportSave();
    save.coins = 50;
    sim.enqueueCommand({ type: "load_save", save });
    advanceTicks(sim, 1);

    // Buy 5 air runes (4 gp each = 20 gp) -> 30 gp remaining
    sim.enqueueCommand({
      type: "buy_item",
      shopId: "general_store",
      itemId: "air_rune",
      quantity: 5
    });
    advanceTicks(sim, 1);
    let snap = sim.getSnapshot();
    assert.equal(snap.player.coins, 30);
    const runeIdx = snap.player.inventory.findIndex((s) => s?.itemId === "air_rune");
    assert.ok(runeIdx >= 0);
    assert.equal(snap.player.inventory[runeIdx]?.quantity, 5);

    // Sell all 5 air runes back -> credits Coin Pouch directly
    sim.enqueueCommand({
      type: "sell_item",
      shopId: "general_store",
      slotIndex: runeIdx
    });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.inventory[runeIdx], null);
    assert.ok(snap.player.coins > 30);

    // Rejects buy when coins are insufficient
    const coinsBefore = snap.player.coins;
    sim.enqueueCommand({
      type: "buy_item",
      shopId: "general_store",
      itemId: "copper_sword",
      quantity: 5
    });
    advanceTicks(sim, 1);
    snap = sim.getSnapshot();
    assert.equal(snap.player.coins, coinsBefore);
  });
});

describe("GameSimulation jewelry enchantment", () => {
  it("enchants sapphire, emerald, and ruby amulets into stat-boosted amulets", () => {
    const sim = new GameSimulation(2032);
    const save = sim.exportSave();
    save.magicUnlocked = true;
    save.skills.magic = { xp: 100000, level: 50 };
    save.currentMana = 20;
    save.runePouch = { air_rune: 20, water_rune: 20, earth_rune: 20, fire_rune: 20 };
    save.inventory[0] = { itemId: "sapphire_amulet", quantity: 1 };
    save.inventory[1] = { itemId: "emerald_amulet", quantity: 1 };
    save.inventory[2] = { itemId: "ruby_amulet", quantity: 1 };
    sim.enqueueCommand({ type: "load_save", save });

    sim.enqueueCommand({ type: "cast_utility_spell", spellId: "enchant_sapphire" });
    sim.enqueueCommand({ type: "cast_utility_spell", spellId: "enchant_emerald" });
    sim.enqueueCommand({ type: "cast_utility_spell", spellId: "enchant_ruby" });
    advanceTicks(sim, 1);

    const inv = sim.getSnapshot().player.inventory.map((s) => s?.itemId);
    assert.ok(inv.includes("amulet_of_magic"));
    assert.ok(inv.includes("amulet_of_defence"));
    assert.ok(inv.includes("amulet_of_strength"));
  });
});
