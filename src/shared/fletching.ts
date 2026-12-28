import { METAL_TIERS, WOOD_TIERS } from "./equipment.ts";
import type { ArrowItemId, ArrowShaftItemId, ArrowtipsItemId, ItemId, MetalMaterial, WoodMaterial } from "./types.ts";

export interface WoodcraftRecipe {
  readonly kind: "shaft" | "bow" | "round_shield";
  readonly wood: WoodMaterial;
  readonly logItemId: ItemId;
  readonly logCost: number;
  readonly outputItemId: ItemId;
  readonly outputQuantity: number;
  readonly requiredLevel: number;
  readonly xpReward: number;
}

export interface ArrowAssemblyInfo {
  readonly wood: WoodMaterial;
  readonly metal: MetalMaterial;
  readonly shaftItemId: ArrowShaftItemId;
  readonly tipsItemId: ArrowtipsItemId;
  readonly outputItemId: ArrowItemId;
  readonly requiredLevel: number;
  readonly xpPerArrow: number;
  readonly maxBatch: number;
}

const WOOD_LEVEL_OFFSET: Record<"shaft" | "bow" | "round_shield", number> = {
  shaft: 0,
  bow: 4,
  round_shield: 7
};

const WOOD_BASE_XP: Record<WoodMaterial, number> = {
  pine: 5,
  oak: 10,
  willow: 15,
  cherry: 22,
  maple: 30,
  yew: 42
};

const METAL_ARROW_XP: Record<MetalMaterial, number> = {
  copper: 0.5,
  bronze: 0.8,
  iron: 1.2,
  steel: 1.8,
  dwarven_steel: 2.5,
  mithril: 3.4
};

/**
 * Generate all knife-based woodcrafting recipes (arrow shafts, bows, round shields).
 */
export const WOODCRAFT_RECIPES: readonly WoodcraftRecipe[] = WOOD_TIERS.flatMap((wood) => {
  const baseXp = WOOD_BASE_XP[wood.id];
  return [
    {
      kind: "shaft" as const,
      wood: wood.id,
      logItemId: `${wood.id}_logs` as ItemId,
      logCost: 1,
      outputItemId: `${wood.id}_shaft` as ItemId,
      outputQuantity: 15,
      requiredLevel: wood.requiredLevel + WOOD_LEVEL_OFFSET.shaft,
      xpReward: baseXp
    },
    {
      kind: "bow" as const,
      wood: wood.id,
      logItemId: `${wood.id}_logs` as ItemId,
      logCost: 1,
      outputItemId: `${wood.id}_bow` as ItemId,
      outputQuantity: 1,
      requiredLevel: wood.requiredLevel + WOOD_LEVEL_OFFSET.bow,
      xpReward: baseXp * 2
    },
    {
      kind: "round_shield" as const,
      wood: wood.id,
      logItemId: `${wood.id}_logs` as ItemId,
      logCost: 2,
      outputItemId: `${wood.id}_round_shield` as ItemId,
      outputQuantity: 1,
      requiredLevel: wood.requiredLevel + WOOD_LEVEL_OFFSET.round_shield,
      xpReward: baseXp * 3.2
    }
  ];
});

/**
 * Compute recipe metadata for combining wooden arrow shafts with metal arrowtips.
 */
export function getArrowAssemblyInfo(wood: WoodMaterial, metal: MetalMaterial): ArrowAssemblyInfo {
  const woodTier = WOOD_TIERS.find((w) => w.id === wood)!;
  const metalTier = METAL_TIERS.find((m) => m.id === metal)!;
  return {
    wood,
    metal,
    shaftItemId: `${wood}_shaft` as ArrowShaftItemId,
    tipsItemId: `${metal}_arrowtips` as ArrowtipsItemId,
    outputItemId: `${wood}_${metal}_arrow` as ArrowItemId,
    requiredLevel: Math.max(woodTier.requiredLevel, metalTier.requiredLevel),
    xpPerArrow: Math.round((WOOD_BASE_XP[wood] * 0.15 + METAL_ARROW_XP[metal]) * 10) / 10,
    maxBatch: 15
  };
}
