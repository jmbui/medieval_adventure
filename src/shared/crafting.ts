import type { ItemId } from "./types.ts";

export interface PotteryRecipe {
  readonly unfiredItemId: ItemId;
  readonly firedItemId: ItemId;
  readonly label: string;
  readonly requiredLevel: number;
  readonly wheelXp: number;
  readonly fireXp: number;
  readonly fuelCost: number;
  readonly cookingUse: string;
}

export interface PotteryCookingRecipe {
  readonly outputItemId: ItemId;
  readonly rawItemId: ItemId;
  readonly containerItemId: ItemId;
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly healAmount: number;
}

export interface CraftingRecipe {
  readonly kind: "leather" | "gem" | "amulet";
  readonly outputItemId: ItemId;
  readonly ingredients: readonly { readonly itemId: ItemId; readonly quantity: number }[];
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly requiredTool: "needle" | "chisel";
}

/**
 * Pottery vessels shaped from soft clay at the potter's wheel and fired in the furnace.
 */
export const POTTERY_RECIPES: readonly PotteryRecipe[] = [
  {
    unfiredItemId: "unfired_pot",
    firedItemId: "pot",
    label: "Pot",
    requiredLevel: 1,
    wheelXp: 6.5,
    fireXp: 6.5,
    fuelCost: 1,
    cookingUse: "Storage & ingredient prep"
  },
  {
    unfiredItemId: "unfired_jar",
    firedItemId: "jar",
    label: "Jar",
    requiredLevel: 5,
    wheelXp: 10,
    fireXp: 10,
    fuelCost: 1,
    cookingUse: "Pickled shrimp (heals 6)"
  },
  {
    unfiredItemId: "unfired_pie_dish",
    firedItemId: "pie_dish",
    label: "Pie dish",
    requiredLevel: 7,
    wheelXp: 15,
    fireXp: 12,
    fuelCost: 1,
    cookingUse: "Meat pie (heals 8)"
  },
  {
    unfiredItemId: "unfired_bowl",
    firedItemId: "bowl",
    label: "Bowl",
    requiredLevel: 8,
    wheelXp: 18,
    fireXp: 15,
    fuelCost: 1,
    cookingUse: "Stews (heals 7–9)"
  }
];

/**
 * Upgraded Cooking recipes combining raw food with fired pottery vessels.
 * Eating the resulting dish returns the empty vessel to the player's bag.
 */
export const POTTERY_COOKING_RECIPES: readonly PotteryCookingRecipe[] = [
  {
    outputItemId: "pickled_shrimp",
    rawItemId: "raw_shrimp",
    containerItemId: "jar",
    requiredLevel: 10,
    xpReward: 42,
    healAmount: 6
  },
  {
    outputItemId: "chicken_stew",
    rawItemId: "raw_chicken",
    containerItemId: "bowl",
    requiredLevel: 12,
    xpReward: 48,
    healAmount: 7
  },
  {
    outputItemId: "meat_pie",
    rawItemId: "raw_meat",
    containerItemId: "pie_dish",
    requiredLevel: 15,
    xpReward: 60,
    healAmount: 8
  },
  {
    outputItemId: "fish_stew",
    rawItemId: "raw_trout",
    containerItemId: "bowl",
    requiredLevel: 20,
    xpReward: 75,
    healAmount: 9
  }
];

/**
 * Leatherworking, gem cutting, and amulet crafting recipes.
 */
export const CRAFTING_RECIPES: readonly CraftingRecipe[] = [
  {
    kind: "leather",
    outputItemId: "leather_cowl",
    ingredients: [{ itemId: "leather", quantity: 1 }],
    requiredLevel: 1,
    xpReward: 14,
    requiredTool: "needle"
  },
  {
    kind: "leather",
    outputItemId: "leather_body",
    ingredients: [{ itemId: "leather", quantity: 2 }],
    requiredLevel: 5,
    xpReward: 25,
    requiredTool: "needle"
  },
  {
    kind: "leather",
    outputItemId: "leather_chaps",
    ingredients: [{ itemId: "leather", quantity: 2 }],
    requiredLevel: 10,
    xpReward: 32,
    requiredTool: "needle"
  },
  {
    kind: "leather",
    outputItemId: "leather_cape",
    ingredients: [{ itemId: "leather", quantity: 1 }],
    requiredLevel: 12,
    xpReward: 28,
    requiredTool: "needle"
  },
  {
    kind: "gem",
    outputItemId: "sapphire",
    ingredients: [{ itemId: "uncut_sapphire", quantity: 1 }],
    requiredLevel: 1,
    xpReward: 20,
    requiredTool: "chisel"
  },
  {
    kind: "gem",
    outputItemId: "emerald",
    ingredients: [{ itemId: "uncut_emerald", quantity: 1 }],
    requiredLevel: 15,
    xpReward: 38,
    requiredTool: "chisel"
  },
  {
    kind: "gem",
    outputItemId: "ruby",
    ingredients: [{ itemId: "uncut_ruby", quantity: 1 }],
    requiredLevel: 30,
    xpReward: 65,
    requiredTool: "chisel"
  },
  {
    kind: "amulet",
    outputItemId: "sapphire_amulet",
    ingredients: [
      { itemId: "sapphire", quantity: 1 },
      { itemId: "silver_bar", quantity: 1 }
    ],
    requiredLevel: 15,
    xpReward: 40,
    requiredTool: "chisel"
  },
  {
    kind: "amulet",
    outputItemId: "emerald_amulet",
    ingredients: [
      { itemId: "emerald", quantity: 1 },
      { itemId: "gold_bar", quantity: 1 }
    ],
    requiredLevel: 25,
    xpReward: 60,
    requiredTool: "chisel"
  },
  {
    kind: "amulet",
    outputItemId: "ruby_amulet",
    ingredients: [
      { itemId: "ruby", quantity: 1 },
      { itemId: "gold_bar", quantity: 1 }
    ],
    requiredLevel: 40,
    xpReward: 90,
    requiredTool: "chisel"
  }
];
