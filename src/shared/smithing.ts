import { METAL_TIERS } from "./equipment.ts";
import type { BarItemId, ItemId, MetalMaterial } from "./types.ts";

export interface SmeltingRecipe {
  readonly barId: BarItemId;
  readonly material?: MetalMaterial;
  readonly name: string;
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly fuelCost: number;
  readonly ingredients: readonly { readonly itemId: ItemId; readonly quantity: number }[];
}

export interface ForgingRecipe {
  readonly outputItemId: ItemId;
  readonly outputQuantity: number;
  readonly material: MetalMaterial;
  readonly barId: BarItemId;
  readonly barCost: number;
  readonly requiredLevel: number;
  readonly xpReward: number;
}

/**
 * Furnace heat value provided by burning a single log or piece of coal.
 */
export const FUEL_VALUES: Partial<Record<ItemId, number>> = {
  pine_logs: 2,
  oak_logs: 3,
  willow_logs: 4,
  cherry_logs: 5,
  maple_logs: 6,
  yew_logs: 8,
  coal_ore: 5
};

/**
 * Smelting recipes ordered from lowest to highest tier. Higher-tier metals
 * require significantly more furnace fuel and additional coal as an alloy.
 */
export const SMELTING_RECIPES: readonly SmeltingRecipe[] = [
  {
    barId: "copper_bar",
    material: "copper",
    name: "Copper bar",
    requiredLevel: 1,
    xpReward: 6.5,
    fuelCost: 2,
    ingredients: [{ itemId: "copper_ore", quantity: 1 }]
  },
  {
    barId: "bronze_bar",
    material: "bronze",
    name: "Bronze bar",
    requiredLevel: 5,
    xpReward: 10,
    fuelCost: 3,
    ingredients: [
      { itemId: "copper_ore", quantity: 1 },
      { itemId: "tin_ore", quantity: 1 }
    ]
  },
  {
    barId: "iron_bar",
    material: "iron",
    name: "Iron bar",
    requiredLevel: 15,
    xpReward: 15,
    fuelCost: 4,
    ingredients: [{ itemId: "iron_ore", quantity: 1 }]
  },
  {
    barId: "steel_bar",
    material: "steel",
    name: "Steel bar",
    requiredLevel: 30,
    xpReward: 22.5,
    fuelCost: 6,
    ingredients: [
      { itemId: "iron_ore", quantity: 1 },
      { itemId: "coal_ore", quantity: 1 }
    ]
  },
  {
    barId: "dwarven_steel_bar",
    material: "dwarven_steel",
    name: "Dwarven steel bar",
    requiredLevel: 45,
    xpReward: 32.5,
    fuelCost: 9,
    ingredients: [
      { itemId: "iron_ore", quantity: 1 },
      { itemId: "coal_ore", quantity: 2 }
    ]
  },
  {
    barId: "mithril_bar",
    material: "mithril",
    name: "Mithril bar",
    requiredLevel: 60,
    xpReward: 45,
    fuelCost: 12,
    ingredients: [
      { itemId: "mithril_ore", quantity: 1 },
      { itemId: "coal_ore", quantity: 3 }
    ]
  }
];

/**
 * Precious metal smelting recipes used primarily for Crafting jewelry and amulets.
 */
export const PRECIOUS_SMELTING_RECIPES: readonly SmeltingRecipe[] = [
  {
    barId: "silver_bar",
    name: "Silver bar",
    requiredLevel: 20,
    xpReward: 14,
    fuelCost: 5,
    ingredients: [{ itemId: "silver_ore", quantity: 1 }]
  },
  {
    barId: "gold_bar",
    name: "Gold bar",
    requiredLevel: 40,
    xpReward: 22.5,
    fuelCost: 8,
    ingredients: [{ itemId: "gold_ore", quantity: 1 }]
  }
];

const FORGING_TEMPLATES: readonly {
  readonly suffix: string;
  readonly barCost: number;
  readonly levelOffset: number;
  readonly outputQuantity?: number;
}[] = [
  { suffix: "arrowtips", barCost: 1, levelOffset: 0, outputQuantity: 15 },
  { suffix: "knife", barCost: 1, levelOffset: 0 },
  { suffix: "axe", barCost: 1, levelOffset: 0 },
  { suffix: "sword", barCost: 2, levelOffset: 1 },
  { suffix: "mace", barCost: 2, levelOffset: 1 },
  { suffix: "pickaxe", barCost: 2, levelOffset: 1 },
  { suffix: "battle_shield", barCost: 2, levelOffset: 2 },
  { suffix: "helmet", barCost: 2, levelOffset: 2 },
  { suffix: "battle_axe", barCost: 3, levelOffset: 3 },
  { suffix: "platelegs", barCost: 3, levelOffset: 3 },
  { suffix: "kite_shield", barCost: 3, levelOffset: 4 },
  { suffix: "platebody", barCost: 4, levelOffset: 5 }
];

const BASE_XP_PER_BAR: Record<MetalMaterial, number> = {
  copper: 12.5,
  bronze: 18,
  iron: 25,
  steel: 37.5,
  dwarven_steel: 52.5,
  mithril: 70
};

/**
 * Generate anvil forging recipes for every metal tier.
 */
export const FORGING_RECIPES: readonly ForgingRecipe[] = METAL_TIERS.flatMap((metal) =>
  FORGING_TEMPLATES.map((tpl) => ({
    outputItemId: `${metal.id}_${tpl.suffix}` as ItemId,
    outputQuantity: tpl.outputQuantity ?? 1,
    material: metal.id,
    barId: `${metal.id}_bar` as BarItemId,
    barCost: tpl.barCost,
    requiredLevel: metal.requiredLevel + tpl.levelOffset,
    xpReward: BASE_XP_PER_BAR[metal.id] * tpl.barCost
  }))
);
