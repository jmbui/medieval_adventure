import type { ItemId, PrayerId } from "./types.ts";

export interface BoneDef {
  readonly itemId: ItemId;
  readonly xpReward: number;
}

export interface PrayerDef {
  readonly id: PrayerId;
  readonly name: string;
  readonly description: string;
  readonly requiredLevel: number;
  /** Prayer points drained per simulation tick (600 ms). */
  readonly drainPerTick: number;
  readonly defenceMultiplier?: number;
  readonly strengthMultiplier?: number;
  readonly attackMultiplier?: number;
  readonly meleeDamageReduction?: number;
}

/**
 * Bones that can be buried from the inventory for Prayer XP.
 */
export const BONE_DEFS: readonly BoneDef[] = [
  { itemId: "bones", xpReward: 10 },
  { itemId: "big_bones", xpReward: 25 }
];

/**
 * Unlockable prayers toggled via the Prayer panel.
 */
export const PRAYER_DEFS: readonly PrayerDef[] = [
  {
    id: "thick_skin",
    name: "Thick Skin",
    description: "+15% Defence against enemy attacks.",
    requiredLevel: 1,
    drainPerTick: 0.15,
    defenceMultiplier: 1.15
  },
  {
    id: "burst_of_strength",
    name: "Burst of Strength",
    description: "+15% melee max hit.",
    requiredLevel: 4,
    drainPerTick: 0.15,
    strengthMultiplier: 1.15
  },
  {
    id: "clarity_of_thought",
    name: "Clarity of Thought",
    description: "+15% melee accuracy.",
    requiredLevel: 7,
    drainPerTick: 0.15,
    attackMultiplier: 1.15
  },
  {
    id: "protect_from_melee",
    name: "Protect from Melee",
    description: "Reduces incoming melee damage by 50%.",
    requiredLevel: 15,
    drainPerTick: 0.35,
    meleeDamageReduction: 0.5
  }
];

export function getBoneDef(itemId: string): BoneDef | undefined {
  return BONE_DEFS.find((bone) => bone.itemId === itemId);
}

export function getPrayerDef(id: PrayerId): PrayerDef {
  return PRAYER_DEFS.find((prayer) => prayer.id === id)!;
}
