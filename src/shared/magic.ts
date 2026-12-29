import type { ItemId, RuneItemId, SpellId } from "./types.ts";

export type SpellTier = "strike" | "bolt" | "utility";

export type SpellElement =
  | "wind"
  | "water"
  | "earth"
  | "fire"
  | "mud"
  | "smoke"
  | "storm"
  | "ice"
  | "utility";

export interface RuneCost {
  readonly runeId: RuneItemId;
  readonly quantity: number;
}

export interface SpellDef {
  readonly id: SpellId;
  readonly name: string;
  readonly tier: SpellTier;
  readonly element: SpellElement;
  readonly requiredLevel: number;
  readonly manaCost: number;
  readonly runes: readonly RuneCost[];
  readonly maxHit: number;
  readonly baseXp: number;
  readonly color: string;
  readonly description: string;
}

export const HOME_TELEPORT_COOLDOWN_TICKS = 25;
export const MAGIC_COMBAT_RANGE = 6;

/**
 * Compute the tick interval between +1 Mana regenerations.
 * Scales from 12 ticks (Lvl 1) down to 4 ticks (Lvl 99), floored at 3 ticks.
 *
 * :param magicLevel: Current Magic skill level (1-99).
 * :return: Number of simulation ticks per +1 Mana recovered.
 */
export function computeManaRegenIntervalTicks(magicLevel: number): number {
  return Math.max(3, Math.round(12 - Math.max(1, magicLevel) / 12));
}

/**
 * Staff-to-rune substitution map for infinite elemental rune casting.
 */
export const STAFF_INFINITE_RUNES: Partial<Record<ItemId, RuneItemId>> = {
  staff_of_air: "air_rune",
  staff_of_water: "water_rune",
  staff_of_earth: "earth_rune",
  staff_of_fire: "fire_rune"
};

export interface JewelryEnchantRecipe {
  readonly spellId: SpellId;
  readonly inputItemId: ItemId;
  readonly outputItemId: ItemId;
  readonly label: string;
}

export const JEWELRY_ENCHANT_RECIPES: Readonly<Partial<Record<SpellId, JewelryEnchantRecipe>>> = {
  enchant_sapphire: {
    spellId: "enchant_sapphire",
    inputItemId: "sapphire_amulet",
    outputItemId: "amulet_of_magic",
    label: "Amulet of Magic"
  },
  enchant_emerald: {
    spellId: "enchant_emerald",
    inputItemId: "emerald_amulet",
    outputItemId: "amulet_of_defence",
    label: "Amulet of Defence"
  },
  enchant_ruby: {
    spellId: "enchant_ruby",
    inputItemId: "ruby_amulet",
    outputItemId: "amulet_of_strength",
    label: "Amulet of Strength"
  }
};

/**
 * Canonical definitions for all elemental & combination Strike/Bolt spells
 * plus Home Teleport and Jewelry Enchantment.
 */
export const SPELL_DEFS: readonly SpellDef[] = [
  {
    id: "home_teleport",
    name: "Home Teleport",
    tier: "utility",
    element: "utility",
    requiredLevel: 1,
    manaCost: 0,
    runes: [],
    maxHit: 0,
    baseXp: 0,
    color: "#9fd6ff",
    description: "Returns you to the courtyard spawn (15s cooldown)."
  },
  {
    id: "enchant_sapphire",
    name: "Enchant Sapphire",
    tier: "utility",
    element: "water",
    requiredLevel: 7,
    manaCost: 2,
    runes: [
      { runeId: "water_rune", quantity: 1 },
      { runeId: "air_rune", quantity: 1 }
    ],
    maxHit: 0,
    baseXp: 17.5,
    color: "#5aa7ff",
    description: "Enchants a sapphire amulet into an Amulet of Magic."
  },
  {
    id: "enchant_emerald",
    name: "Enchant Emerald",
    tier: "utility",
    element: "earth",
    requiredLevel: 27,
    manaCost: 3,
    runes: [
      { runeId: "air_rune", quantity: 3 },
      { runeId: "earth_rune", quantity: 1 }
    ],
    maxHit: 0,
    baseXp: 37,
    color: "#3fd67e",
    description: "Enchants an emerald amulet into an Amulet of Defence."
  },
  {
    id: "enchant_ruby",
    name: "Enchant Ruby",
    tier: "utility",
    element: "fire",
    requiredLevel: 49,
    manaCost: 4,
    runes: [
      { runeId: "fire_rune", quantity: 5 },
      { runeId: "earth_rune", quantity: 1 }
    ],
    maxHit: 0,
    baseXp: 59,
    color: "#ff5c6c",
    description: "Enchants a ruby amulet into an Amulet of Strength."
  },
  // Strike tier (1 rune per element, Ice Strike uses 4 water runes)
  {
    id: "wind_strike",
    name: "Wind Strike",
    tier: "strike",
    element: "wind",
    requiredLevel: 1,
    manaCost: 1,
    runes: [{ runeId: "air_rune", quantity: 1 }],
    maxHit: 3,
    baseXp: 5.5,
    color: "#d9f3ff",
    description: "A quick gust of arcane air."
  },
  {
    id: "water_strike",
    name: "Water Strike",
    tier: "strike",
    element: "water",
    requiredLevel: 5,
    manaCost: 1,
    runes: [{ runeId: "water_rune", quantity: 1 }],
    maxHit: 5,
    baseXp: 7.5,
    color: "#4da6ff",
    description: "A focused jet of pressurized water."
  },
  {
    id: "earth_strike",
    name: "Earth Strike",
    tier: "strike",
    element: "earth",
    requiredLevel: 9,
    manaCost: 1,
    runes: [{ runeId: "earth_rune", quantity: 1 }],
    maxHit: 6,
    baseXp: 9.5,
    color: "#b08448",
    description: "A flying shard of compacted stone."
  },
  {
    id: "fire_strike",
    name: "Fire Strike",
    tier: "strike",
    element: "fire",
    requiredLevel: 13,
    manaCost: 2,
    runes: [{ runeId: "fire_rune", quantity: 1 }],
    maxHit: 8,
    baseXp: 11.5,
    color: "#ff6b35",
    description: "A searing spark of elemental flame."
  },
  {
    id: "mud_strike",
    name: "Mud Strike",
    tier: "strike",
    element: "mud",
    requiredLevel: 16,
    manaCost: 2,
    runes: [
      { runeId: "water_rune", quantity: 1 },
      { runeId: "earth_rune", quantity: 1 }
    ],
    maxHit: 9,
    baseXp: 13,
    color: "#7a5c3d",
    description: "A heavy blast of churning earth and water."
  },
  {
    id: "smoke_strike",
    name: "Smoke Strike",
    tier: "strike",
    element: "smoke",
    requiredLevel: 20,
    manaCost: 2,
    runes: [
      { runeId: "air_rune", quantity: 1 },
      { runeId: "fire_rune", quantity: 1 }
    ],
    maxHit: 10,
    baseXp: 15,
    color: "#8f8a86",
    description: "A blistering plume of ash and hot wind."
  },
  {
    id: "storm_strike",
    name: "Storm Strike",
    tier: "strike",
    element: "storm",
    requiredLevel: 24,
    manaCost: 2,
    runes: [
      { runeId: "air_rune", quantity: 1 },
      { runeId: "water_rune", quantity: 1 }
    ],
    maxHit: 11,
    baseXp: 17,
    color: "#6b88ff",
    description: "A crackling squall of wind and rain."
  },
  {
    id: "ice_strike",
    name: "Ice Strike",
    tier: "strike",
    element: "ice",
    requiredLevel: 28,
    manaCost: 3,
    runes: [{ runeId: "water_rune", quantity: 4 }],
    maxHit: 13,
    baseXp: 20,
    color: "#8be9ff",
    description: "A piercing lance of condensed frost."
  },
  // Bolt tier (2 runes per element, Ice Bolt uses 8 water runes)
  {
    id: "wind_bolt",
    name: "Wind Bolt",
    tier: "bolt",
    element: "wind",
    requiredLevel: 32,
    manaCost: 3,
    runes: [{ runeId: "air_rune", quantity: 2 }],
    maxHit: 12,
    baseXp: 21,
    color: "#eefaff",
    description: "A howling bolt of gale-force air."
  },
  {
    id: "water_bolt",
    name: "Water Bolt",
    tier: "bolt",
    element: "water",
    requiredLevel: 36,
    manaCost: 3,
    runes: [{ runeId: "water_rune", quantity: 2 }],
    maxHit: 14,
    baseXp: 23.5,
    color: "#2986ff",
    description: "A crashing surge of arcane tide."
  },
  {
    id: "earth_bolt",
    name: "Earth Bolt",
    tier: "bolt",
    element: "earth",
    requiredLevel: 40,
    manaCost: 3,
    runes: [{ runeId: "earth_rune", quantity: 2 }],
    maxHit: 15,
    baseXp: 26,
    color: "#8f6532",
    description: "A dense boulder hurled by telekinetic force."
  },
  {
    id: "fire_bolt",
    name: "Fire Bolt",
    tier: "bolt",
    element: "fire",
    requiredLevel: 44,
    manaCost: 4,
    runes: [{ runeId: "fire_rune", quantity: 2 }],
    maxHit: 17,
    baseXp: 29,
    color: "#ff451f",
    description: "A roaring bolt of molten flame."
  },
  {
    id: "mud_bolt",
    name: "Mud Bolt",
    tier: "bolt",
    element: "mud",
    requiredLevel: 48,
    manaCost: 4,
    runes: [
      { runeId: "water_rune", quantity: 2 },
      { runeId: "earth_rune", quantity: 2 }
    ],
    maxHit: 18,
    baseXp: 32,
    color: "#5e4328",
    description: "A crushing torrent of mud and stone."
  },
  {
    id: "smoke_bolt",
    name: "Smoke Bolt",
    tier: "bolt",
    element: "smoke",
    requiredLevel: 52,
    manaCost: 4,
    runes: [
      { runeId: "air_rune", quantity: 2 },
      { runeId: "fire_rune", quantity: 2 }
    ],
    maxHit: 19,
    baseXp: 35,
    color: "#69625d",
    description: "A choking blast of ember-laden smoke."
  },
  {
    id: "storm_bolt",
    name: "Storm Bolt",
    tier: "bolt",
    element: "storm",
    requiredLevel: 56,
    manaCost: 5,
    runes: [
      { runeId: "air_rune", quantity: 2 },
      { runeId: "water_rune", quantity: 2 }
    ],
    maxHit: 21,
    baseXp: 38.5,
    color: "#4a63ff",
    description: "A violent bolt of thunderous storm energy."
  },
  {
    id: "ice_bolt",
    name: "Ice Bolt",
    tier: "bolt",
    element: "ice",
    requiredLevel: 60,
    manaCost: 5,
    runes: [{ runeId: "water_rune", quantity: 8 }],
    maxHit: 23,
    baseXp: 42,
    color: "#5ad8ff",
    description: "A devastating volley of razor-sharp ice."
  }
];

export const SPELL_BY_ID: Record<SpellId, SpellDef> = Object.fromEntries(
  SPELL_DEFS.map((spell) => [spell.id, spell])
) as Record<SpellId, SpellDef>;

/**
 * Compute base maximum mana from Magic level alone.
 *
 * :param magicLevel: Current Magic skill level (1-99).
 * :return: Base max mana (`10 + ceil(level / 5)`).
 */
export function computeBaseMaxMana(magicLevel: number): number {
  return 10 + Math.ceil(Math.max(1, magicLevel) / 5);
}

/**
 * Compute total maximum mana including equipped gear mana bonuses.
 *
 * :param magicLevel: Current Magic skill level (1-99).
 * :param gearManaBonus: Sum of `manaBonus` across equipped items.
 * :return: Total maximum mana capacity.
 */
export function computeMaxMana(magicLevel: number, gearManaBonus: number): number {
  return computeBaseMaxMana(magicLevel) + Math.max(0, gearManaBonus);
}

/**
 * Compute the effective max hit of a combat spell including gear bonus.
 *
 * :param spell: Target spell definition.
 * :param magicBonus: Sum of `magicBonus` across equipped items.
 * :return: Maximum integer hit damage.
 */
export function computeSpellMaxHit(spell: SpellDef, magicBonus: number): number {
  if (spell.maxHit <= 0) {
    return 0;
  }
  return spell.maxHit + Math.floor(Math.max(0, magicBonus) / 5);
}

/**
 * Compute magic hit probability against a creature's defence level.
 *
 * :param magicLevel: Player Magic skill level.
 * :param magicBonus: Total equipped `magicBonus`.
 * :param targetDefence: Target creature defence level.
 * :return: Hit probability clamped to `[0.15, 0.95]`.
 */
export function computeMagicHitChance(
  magicLevel: number,
  magicBonus: number,
  targetDefence: number
): number {
  const atk = magicLevel + magicBonus * 0.8 + 4;
  const def = Math.max(1, targetDefence) * 1.4 + 2;
  const raw = atk / (atk + def);
  return Math.max(0.15, Math.min(0.95, raw + 0.15));
}
