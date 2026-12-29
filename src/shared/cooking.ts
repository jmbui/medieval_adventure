import type { CookedItemId, ItemId } from "./types.ts";

export interface CookingRecipe {
  readonly rawItemId: ItemId;
  readonly cookedItemId: CookedItemId;
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly baseBurnChance: number;
  readonly healAmount: number;
}

export interface BakingRecipe {
  readonly outputItemId: CookedItemId;
  readonly ingredients: readonly { readonly itemId: ItemId; readonly quantity: number }[];
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly healAmount: number;
}

/**
 * Flour-based baking recipes connecting the Local Farm's grain mill to Cooking and Pottery.
 * Pie recipes return their empty pie_dish when eaten.
 */
export const BAKING_RECIPES: readonly BakingRecipe[] = [
  {
    outputItemId: "bread",
    ingredients: [{ itemId: "flour", quantity: 1 }],
    requiredLevel: 1,
    xpReward: 30,
    healAmount: 5
  },
  {
    outputItemId: "meat_pasty",
    ingredients: [
      { itemId: "flour", quantity: 1 },
      { itemId: "raw_meat", quantity: 1 }
    ],
    requiredLevel: 8,
    xpReward: 45,
    healAmount: 7
  },
  {
    outputItemId: "fish_pie",
    ingredients: [
      { itemId: "flour", quantity: 1 },
      { itemId: "raw_trout", quantity: 1 },
      { itemId: "pie_dish", quantity: 1 }
    ],
    requiredLevel: 18,
    xpReward: 80,
    healAmount: 10
  },
  {
    outputItemId: "hearty_pie",
    ingredients: [
      { itemId: "flour", quantity: 1 },
      { itemId: "raw_salmon", quantity: 1 },
      { itemId: "pie_dish", quantity: 1 }
    ],
    requiredLevel: 32,
    xpReward: 115,
    healAmount: 12
  },
  {
    outputItemId: "lobster_pie",
    ingredients: [
      { itemId: "flour", quantity: 1 },
      { itemId: "raw_lobster", quantity: 1 },
      { itemId: "pie_dish", quantity: 1 }
    ],
    requiredLevel: 48,
    xpReward: 150,
    healAmount: 15
  }
];

/**
 * Recipes for cooking raw fish and meat on the courtyard campfire.
 */
export const COOKING_RECIPES: readonly CookingRecipe[] = [
  {
    rawItemId: "raw_shrimp",
    cookedItemId: "cooked_shrimp",
    requiredLevel: 1,
    xpReward: 15,
    baseBurnChance: 0.25,
    healAmount: 3
  },
  {
    rawItemId: "raw_chicken",
    cookedItemId: "cooked_chicken",
    requiredLevel: 1,
    xpReward: 18,
    baseBurnChance: 0.25,
    healAmount: 3
  },
  {
    rawItemId: "raw_meat",
    cookedItemId: "cooked_meat",
    requiredLevel: 5,
    xpReward: 22,
    baseBurnChance: 0.22,
    healAmount: 4
  },
  {
    rawItemId: "raw_trout",
    cookedItemId: "cooked_trout",
    requiredLevel: 15,
    xpReward: 35,
    baseBurnChance: 0.28,
    healAmount: 5
  },
  {
    rawItemId: "raw_salmon",
    cookedItemId: "cooked_salmon",
    requiredLevel: 30,
    xpReward: 50,
    baseBurnChance: 0.26,
    healAmount: 6
  },
  {
    rawItemId: "raw_lobster",
    cookedItemId: "cooked_lobster",
    requiredLevel: 45,
    xpReward: 75,
    baseBurnChance: 0.24,
    healAmount: 8
  },
  {
    rawItemId: "raw_shark",
    cookedItemId: "cooked_shark",
    requiredLevel: 60,
    xpReward: 115,
    baseBurnChance: 0.22,
    healAmount: 10
  }
];
