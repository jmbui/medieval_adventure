import type { CookedItemId, ItemId } from "./types.ts";

export interface CookingRecipe {
  readonly rawItemId: ItemId;
  readonly cookedItemId: CookedItemId;
  readonly requiredLevel: number;
  readonly xpReward: number;
  readonly baseBurnChance: number;
  readonly healAmount: number;
}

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
