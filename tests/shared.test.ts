import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BAKING_RECIPES, COOKING_RECIPES } from "../src/shared/cooking.ts";
import {
  computeBaseMaxMana,
  computeManaRegenIntervalTicks,
  computeMaxMana,
  SPELL_DEFS,
  STAFF_INFINITE_RUNES
} from "../src/shared/magic.ts";
import {
  CRAFTING_RECIPES,
  POTTERY_COOKING_RECIPES,
  POTTERY_RECIPES
} from "../src/shared/crafting.ts";
import { FIREMAKING_RECIPES } from "../src/shared/firemaking.ts";
import { BONE_DEFS, PRAYER_DEFS } from "../src/shared/prayer.ts";
import {
  GROUND_ITEM_DESPAWN_TICKS,
  INVENTORY_SIZE,
  ITEM_DEFS,
  TICK_MS,
  WORLD_OBJECT_DEFS,
  computeCombatLevel,
  computeHpRegenIntervalTicks,
  getThreatColor,
  levelForXp,
  xpForLevel
} from "../src/shared/data.ts";
import {
  METAL_TIERS,
  TOOL_BELT_SLOTS,
  WOOD_TIERS,
  buildEquipmentDefs
} from "../src/shared/equipment.ts";
import { WOODCRAFT_RECIPES, getArrowAssemblyInfo } from "../src/shared/fletching.ts";
import { NPC_DEFS } from "../src/shared/npcs.ts";
import { SHOPS } from "../src/shared/shops.ts";
import { FORGING_RECIPES, FUEL_VALUES, SMELTING_RECIPES } from "../src/shared/smithing.ts";

describe("shared data & XP curve", () => {
  it("exposes expected core constants", () => {
    assert.equal(TICK_MS, 600);
    assert.equal(INVENTORY_SIZE, 28);
    assert.equal(GROUND_ITEM_DESPAWN_TICKS, 42);
  });

  it("matches OSRS XP thresholds for key levels", () => {
    assert.equal(xpForLevel(1), 0);
    assert.equal(xpForLevel(2), 83);
    assert.equal(xpForLevel(10), 1154);
    assert.equal(xpForLevel(99), 13_034_431);
  });

  it("round-trips levelForXp across all levels 1..99", () => {
    for (let lvl = 1; lvl <= 99; lvl++) {
      const threshold = xpForLevel(lvl);
      assert.equal(levelForXp(threshold), lvl, `levelForXp(${threshold}) should be ${lvl}`);
      if (lvl > 1) {
        assert.equal(
          levelForXp(threshold - 1),
          lvl - 1,
          `levelForXp(${threshold - 1}) should be ${lvl - 1}`
        );
      }
    }
    assert.equal(levelForXp(-10), 1);
    assert.equal(levelForXp(200_000_000), 99);
  });

  it("references valid item IDs and 4-tick harvest intervals in all world objects", () => {
    for (const [kind, def] of Object.entries(WORLD_OBJECT_DEFS)) {
      if (def.logItemId) {
        assert.ok(ITEM_DEFS[def.logItemId], `${kind} logItemId missing`);
        assert.equal(def.chopIntervalTicks, 4, `${kind} chopIntervalTicks should be 4`);
      }
      if (def.oreItemId) {
        assert.ok(ITEM_DEFS[def.oreItemId], `${kind} oreItemId missing`);
        assert.equal(def.mineIntervalTicks, 4, `${kind} mineIntervalTicks should be 4`);
      }
      if (def.fishItemId) {
        assert.ok(ITEM_DEFS[def.fishItemId], `${kind} fishItemId missing`);
        assert.equal(def.fishIntervalTicks, 4, `${kind} fishIntervalTicks should be 4`);
      }
    }
  });
});

describe("equipment generation", () => {
  it("generates all 118 metal, wood, and wand equipment definitions", () => {
    const defs = buildEquipmentDefs();
    // 6 metals * 11 items = 66, 6 woods * 2 items = 12, 6 woods * 6 metals arrows = 36 => 114
    assert.equal(Object.keys(defs).length, 114);
    for (const wandId of ["apprentice_wand", "oak_wand", "willow_wand", "arcane_wand"] as const) {
      assert.equal(ITEM_DEFS[wandId].category, "staff");
      assert.equal(ITEM_DEFS[wandId].equipSlot, "weapon");
    }
  });

  it("marks bows and battle axes as two-handed weapons", () => {
    for (const wood of WOOD_TIERS) {
      const bow = ITEM_DEFS[`${wood.id}_bow` as keyof typeof ITEM_DEFS];
      assert.equal(bow.twoHanded, true);
      assert.equal(bow.equipSlot, "weapon");
    }
    for (const metal of METAL_TIERS) {
      const battleAxe = ITEM_DEFS[`${metal.id}_battle_axe` as keyof typeof ITEM_DEFS];
      assert.equal(battleAxe.twoHanded, true);
      assert.equal(battleAxe.equipSlot, "weapon");
    }
  });

  it("scales metal and wood tier bonuses monotonically", () => {
    for (let i = 1; i < METAL_TIERS.length; i++) {
      assert.ok(METAL_TIERS[i].attackBonus > METAL_TIERS[i - 1].attackBonus);
      assert.ok(METAL_TIERS[i].strengthBonus > METAL_TIERS[i - 1].strengthBonus);
      assert.ok(METAL_TIERS[i].defenceBonus > METAL_TIERS[i - 1].defenceBonus);
      assert.ok(METAL_TIERS[i].requiredLevel > METAL_TIERS[i - 1].requiredLevel);
    }
    for (let i = 1; i < WOOD_TIERS.length; i++) {
      assert.ok(WOOD_TIERS[i].rangedBonus > WOOD_TIERS[i - 1].rangedBonus);
      assert.ok(WOOD_TIERS[i].defenceBonus > WOOD_TIERS[i - 1].defenceBonus);
      assert.ok(WOOD_TIERS[i].requiredLevel > WOOD_TIERS[i - 1].requiredLevel);
    }
  });
});

describe("firemaking recipes", () => {
  it("defines valid firemaking recipes for all wood tiers", () => {
    assert.equal(FIREMAKING_RECIPES.length, WOOD_TIERS.length);
    for (let i = 0; i < FIREMAKING_RECIPES.length; i++) {
      const recipe = FIREMAKING_RECIPES[i];
      assert.ok(ITEM_DEFS[recipe.logItemId], `missing log ${recipe.logItemId}`);
      assert.ok(recipe.xpReward > 0);
      assert.ok(recipe.burnDurationTicks > 0);
      if (i > 0) {
        assert.ok(recipe.requiredLevel > FIREMAKING_RECIPES[i - 1].requiredLevel);
        assert.ok(recipe.xpReward > FIREMAKING_RECIPES[i - 1].xpReward);
        assert.ok(recipe.burnDurationTicks > FIREMAKING_RECIPES[i - 1].burnDurationTicks);
      }
    }
    assert.equal(ITEM_DEFS.tinderbox.toolBeltSlot, "tinderbox");
  });
});

describe("prayer data", () => {
  it("defines valid bone definitions and ordered prayers", () => {
    assert.ok(BONE_DEFS.length >= 2);
    for (const bone of BONE_DEFS) {
      assert.ok(ITEM_DEFS[bone.itemId], `missing bone ${bone.itemId}`);
      assert.ok(bone.xpReward > 0);
    }
    for (let i = 0; i < PRAYER_DEFS.length; i++) {
      assert.ok(PRAYER_DEFS[i].drainPerTick > 0);
      if (i > 0) {
        assert.ok(PRAYER_DEFS[i].requiredLevel > PRAYER_DEFS[i - 1].requiredLevel);
      }
    }
  });
});

describe("pottery & crafting recipes", () => {
  it("defines valid pottery, pottery cooking, and crafting recipes", () => {
    assert.equal(POTTERY_RECIPES.length, 4);
    for (const pot of POTTERY_RECIPES) {
      assert.ok(ITEM_DEFS[pot.unfiredItemId], `missing ${pot.unfiredItemId}`);
      assert.ok(ITEM_DEFS[pot.firedItemId], `missing ${pot.firedItemId}`);
      assert.ok(pot.wheelXp > 0 && pot.fireXp > 0 && pot.fuelCost >= 1);
    }

    for (const dish of POTTERY_COOKING_RECIPES) {
      assert.ok(ITEM_DEFS[dish.outputItemId], `missing ${dish.outputItemId}`);
      assert.ok(ITEM_DEFS[dish.rawItemId], `missing ${dish.rawItemId}`);
      assert.ok(ITEM_DEFS[dish.containerItemId], `missing ${dish.containerItemId}`);
      assert.equal(ITEM_DEFS[dish.outputItemId].returnsItemId, dish.containerItemId);
      assert.equal(ITEM_DEFS[dish.outputItemId].healAmount, dish.healAmount);
    }

    for (const recipe of CRAFTING_RECIPES) {
      assert.ok(ITEM_DEFS[recipe.outputItemId], `missing ${recipe.outputItemId}`);
      for (const ing of recipe.ingredients) {
        assert.ok(ITEM_DEFS[ing.itemId], `missing ${ing.itemId}`);
      }
    }
  });
});

describe("crafting & NPC recipe integrity", () => {
  it("defines valid smelting recipes with increasing fuel requirements", () => {
    assert.equal(SMELTING_RECIPES.length, METAL_TIERS.length);
    for (let i = 0; i < SMELTING_RECIPES.length; i++) {
      const recipe = SMELTING_RECIPES[i];
      assert.ok(ITEM_DEFS[recipe.barId], `missing bar ${recipe.barId}`);
      for (const ing of recipe.ingredients) {
        assert.ok(ITEM_DEFS[ing.itemId], `missing ingredient ${ing.itemId}`);
        assert.ok(ing.quantity >= 1);
      }
      if (i > 0) {
        assert.ok(recipe.fuelCost > SMELTING_RECIPES[i - 1].fuelCost);
      }
    }
  });

  it("defines valid furnace fuel values", () => {
    for (const [itemId, value] of Object.entries(FUEL_VALUES)) {
      assert.ok(ITEM_DEFS[itemId as keyof typeof ITEM_DEFS], `missing fuel item ${itemId}`);
      assert.ok(value !== undefined && value > 0);
    }
  });

  it("defines valid anvil forging recipes including 1 bar -> 15 arrowtips and armor", () => {
    assert.equal(FORGING_RECIPES.length, METAL_TIERS.length * 12);
    for (const recipe of FORGING_RECIPES) {
      assert.ok(ITEM_DEFS[recipe.outputItemId], `missing output ${recipe.outputItemId}`);
      assert.ok(ITEM_DEFS[recipe.barId], `missing bar ${recipe.barId}`);
      if (recipe.outputItemId.endsWith("_arrowtips")) {
        assert.equal(recipe.barCost, 1);
        assert.equal(recipe.outputQuantity, 15);
      }
    }
    assert.equal(ITEM_DEFS.traveler_cape.equipSlot, "cape");
    assert.equal(ITEM_DEFS.bone_amulet.equipSlot, "necklace");
    assert.ok(ITEM_DEFS.mithril_platebody.stats!.defenceBonus! > ITEM_DEFS.iron_platebody.stats!.defenceBonus!);
  });

  it("defines valid fletching woodcraft and arrow assembly recipes", () => {
    assert.equal(WOODCRAFT_RECIPES.length, WOOD_TIERS.length * 3);
    for (const recipe of WOODCRAFT_RECIPES) {
      assert.ok(ITEM_DEFS[recipe.logItemId], `missing log ${recipe.logItemId}`);
      assert.ok(ITEM_DEFS[recipe.outputItemId], `missing output ${recipe.outputItemId}`);
    }

    const assembly = getArrowAssemblyInfo("oak", "iron");
    assert.equal(assembly.shaftItemId, "oak_shaft");
    assert.equal(assembly.tipsItemId, "iron_arrowtips");
    assert.equal(assembly.outputItemId, "oak_iron_arrow");
    assert.equal(assembly.maxBatch, 15);
    assert.ok(ITEM_DEFS[assembly.outputItemId]);
  });

  it("defines valid cooking recipes matching cooked item heal amounts", () => {
    for (const recipe of COOKING_RECIPES) {
      assert.ok(ITEM_DEFS[recipe.rawItemId], `missing raw ${recipe.rawItemId}`);
      const cooked = ITEM_DEFS[recipe.cookedItemId];
      assert.ok(cooked, `missing cooked ${recipe.cookedItemId}`);
      assert.equal(cooked.healAmount, recipe.healAmount);
    }
  });

  it("defines valid specialty Capital City shops with accurate stock categories", () => {
    const expectedShops = [
      "general_store",
      "rune_magic_shop",
      "armor_shop",
      "shield_shop",
      "axe_shop",
      "archers_hut",
      "sword_shop"
    ] as const;
    for (const id of expectedShops) {
      const shop = SHOPS[id];
      assert.ok(shop && shop.items.length > 0, `missing shop ${id}`);
      for (const entry of shop.items) {
        assert.ok(ITEM_DEFS[entry.itemId], `${id} invalid item ${entry.itemId}`);
        assert.ok(entry.buyPrice > 0, `${id} invalid price for ${entry.itemId}`);
      }
    }

    // Shield Shop stocks shields only.
    for (const entry of SHOPS.shield_shop.items) {
      const cat = ITEM_DEFS[entry.itemId].category;
      assert.ok(
        cat === "round_shield" || cat === "battle_shield" || cat === "kite_shield",
        `unexpected non-shield item ${entry.itemId}`
      );
    }
    // Armor Shop has platebody & platelegs for all 6 metal tiers.
    assert.equal(SHOPS.armor_shop.items.length, 12);
    // Axe Shop has wood axes & battle axes for all 6 metal tiers.
    assert.equal(SHOPS.axe_shop.items.length, 12);
    // Sword Shop has knives & swords for all 6 metal tiers.
    assert.equal(SHOPS.sword_shop.items.length, 12);
    // Archer's Hut has bows & arrows.
    assert.ok(SHOPS.archers_hut.items.some((e) => ITEM_DEFS[e.itemId].category === "bow"));
    assert.ok(SHOPS.archers_hut.items.some((e) => ITEM_DEFS[e.itemId].category === "arrow"));
    // Rune/Magic Store stocks staves, wands, and runes.
    assert.ok(SHOPS.rune_magic_shop.items.some((e) => e.itemId.endsWith("_staff") || e.itemId.startsWith("staff_")));
    assert.ok(SHOPS.rune_magic_shop.items.some((e) => e.itemId.endsWith("_wand")));
    assert.ok(SHOPS.rune_magic_shop.items.some((e) => ITEM_DEFS[e.itemId].category === "rune"));
  });

  it("defines valid flour baking recipes matching output item definitions", () => {
    assert.ok(BAKING_RECIPES.length >= 5);
    for (const recipe of BAKING_RECIPES) {
      const out = ITEM_DEFS[recipe.outputItemId];
      assert.ok(out, `missing baked item ${recipe.outputItemId}`);
      assert.equal(out.category, "food");
      assert.equal(out.healAmount, recipe.healAmount);
      assert.ok(
        recipe.ingredients.some((i) => i.itemId === "flour"),
        `${recipe.outputItemId} should require flour`
      );
      for (const ing of recipe.ingredients) {
        assert.ok(ITEM_DEFS[ing.itemId], `missing ingredient ${ing.itemId}`);
        assert.ok(ing.quantity >= 1);
      }
      if (recipe.ingredients.some((i) => i.itemId === "pie_dish")) {
        assert.equal(out.returnsItemId, "pie_dish");
      }
    }
  });

  it("references valid drop items across all creature NPC definitions", () => {
    for (const [kind, def] of Object.entries(NPC_DEFS)) {
      if (def.drops) {
        for (const drop of def.drops) {
          assert.ok(ITEM_DEFS[drop.itemId], `${kind} drop ${drop.itemId} missing`);
          assert.ok(drop.chance > 0 && drop.chance <= 1);
        }
      }
    }
  });

  it("defines valid rune-and-mana Magic spells and mana scaling", () => {
    assert.equal(computeBaseMaxMana(1), 11);
    assert.equal(computeBaseMaxMana(5), 11);
    assert.equal(computeBaseMaxMana(6), 12);
    assert.equal(computeMaxMana(10, 4), 16);
    assert.equal(computeHpRegenIntervalTicks(10), 19);
    assert.equal(computeHpRegenIntervalTicks(50), 13);
    assert.equal(computeHpRegenIntervalTicks(99), 6);
    assert.equal(computeManaRegenIntervalTicks(1), 12);
    assert.equal(computeManaRegenIntervalTicks(50), 8);
    assert.equal(computeManaRegenIntervalTicks(99), 4);

    const strikeSpells = SPELL_DEFS.filter((s) => s.tier === "strike");
    const boltSpells = SPELL_DEFS.filter((s) => s.tier === "bolt");
    assert.equal(strikeSpells.length, 8);
    assert.equal(boltSpells.length, 8);

    for (const spell of SPELL_DEFS) {
      for (const cost of spell.runes) {
        assert.ok(ITEM_DEFS[cost.runeId], `missing rune ${cost.runeId}`);
        assert.ok(cost.quantity > 0);
      }
    }

    const iceStrike = SPELL_DEFS.find((s) => s.id === "ice_strike")!;
    assert.deepEqual(iceStrike.runes, [{ runeId: "water_rune", quantity: 4 }]);
    const stormStrike = SPELL_DEFS.find((s) => s.id === "storm_strike")!;
    assert.deepEqual(stormStrike.runes, [
      { runeId: "air_rune", quantity: 1 },
      { runeId: "water_rune", quantity: 1 }
    ]);
    const stormBolt = SPELL_DEFS.find((s) => s.id === "storm_bolt")!;
    assert.deepEqual(stormBolt.runes, [
      { runeId: "air_rune", quantity: 2 },
      { runeId: "water_rune", quantity: 2 }
    ]);

    for (const [staffId, runeId] of Object.entries(STAFF_INFINITE_RUNES)) {
      assert.ok(ITEM_DEFS[staffId as keyof typeof ITEM_DEFS]);
      assert.ok(ITEM_DEFS[runeId!]);
    }
  });

  it("defines stackable coins and coin_pouch tool belt slot", () => {
    assert.ok(TOOL_BELT_SLOTS.includes("coin_pouch"));
    assert.equal(ITEM_DEFS.coins.category, "coins");
    assert.equal(ITEM_DEFS.coins.stackable, true);
    assert.equal(ITEM_DEFS.coin_pouch.category, "coin_pouch");
    assert.equal(ITEM_DEFS.coin_pouch.toolBeltSlot, "coin_pouch");
    assert.ok(NPC_DEFS.chicken.drops?.some((d) => d.itemId === "coins"));
    assert.ok(NPC_DEFS.giant_rat.drops?.some((d) => d.itemId === "coins"));
    assert.ok(NPC_DEFS.goblin.drops?.some((d) => d.itemId === "coins"));
  });

  it("computes player combat level and OSRS threat colors", () => {
    const starter = computeCombatLevel({
      attack: { level: 1 },
      strength: { level: 1 },
      defence: { level: 1 },
      hitpoints: { level: 10 },
      prayer: { level: 1 },
      ranged: { level: 1 },
      magic: { level: 1 }
    });
    assert.equal(starter, 3);

    const mid = computeCombatLevel({
      attack: { level: 30 },
      strength: { level: 30 },
      defence: { level: 30 },
      hitpoints: { level: 30 },
      prayer: { level: 15 },
      ranged: { level: 1 },
      magic: { level: 1 }
    });
    assert.equal(mid, 36);

    assert.equal(getThreatColor(3, 3), "#ffd93b"); // equal -> yellow
    assert.equal(getThreatColor(3, 12), "#ff2c2c"); // deadly -> red
    assert.equal(getThreatColor(20, 5), "#22d645"); // trivial -> green
  });
});
