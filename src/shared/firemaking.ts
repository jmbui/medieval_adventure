import type { LogItemId } from "./types.ts";

export interface FiremakingRecipe {
  readonly logItemId: LogItemId;
  readonly requiredLevel: number;
  readonly xpReward: number;
  /** How many simulation ticks (600 ms each) the fire remains lit. */
  readonly burnDurationTicks: number;
}

/**
 * Recipes for lighting logs on the ground with a tinderbox.
 * Burn duration scales with log tier so higher-level fires last longer as cooking spots.
 */
export const FIREMAKING_RECIPES: readonly FiremakingRecipe[] = [
  {
    logItemId: "pine_logs",
    requiredLevel: 1,
    xpReward: 40,
    burnDurationTicks: 100
  },
  {
    logItemId: "oak_logs",
    requiredLevel: 15,
    xpReward: 60,
    burnDurationTicks: 120
  },
  {
    logItemId: "willow_logs",
    requiredLevel: 30,
    xpReward: 90,
    burnDurationTicks: 140
  },
  {
    logItemId: "cherry_logs",
    requiredLevel: 45,
    xpReward: 135,
    burnDurationTicks: 160
  },
  {
    logItemId: "maple_logs",
    requiredLevel: 60,
    xpReward: 180,
    burnDurationTicks: 180
  },
  {
    logItemId: "yew_logs",
    requiredLevel: 75,
    xpReward: 240,
    burnDurationTicks: 200
  }
];

export function getFiremakingRecipe(logItemId: string): FiremakingRecipe | undefined {
  return FIREMAKING_RECIPES.find((recipe) => recipe.logItemId === logItemId);
}
