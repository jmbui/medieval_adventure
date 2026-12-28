import type { ItemDef, ItemId, MetalMaterial, WoodMaterial } from "./types.ts";

export interface MetalTierDef {
  readonly id: MetalMaterial;
  readonly label: string;
  readonly tier: number;
  readonly requiredLevel: number;
  readonly color: string;
  readonly accentColor: string;
  readonly attackBonus: number;
  readonly strengthBonus: number;
  readonly defenceBonus: number;
  readonly toolBonus: number;
}

export interface WoodTierDef {
  readonly id: WoodMaterial;
  readonly label: string;
  readonly tier: number;
  readonly requiredLevel: number;
  readonly color: string;
  readonly accentColor: string;
  readonly rangedBonus: number;
  readonly defenceBonus: number;
}

export const METAL_TIERS: readonly MetalTierDef[] = [
  {
    id: "copper",
    label: "Copper",
    tier: 1,
    requiredLevel: 1,
    color: "#c87542",
    accentColor: "#e69f6c",
    attackBonus: 3,
    strengthBonus: 3,
    defenceBonus: 5,
    toolBonus: 0.0
  },
  {
    id: "bronze",
    label: "Bronze",
    tier: 2,
    requiredLevel: 5,
    color: "#b07a45",
    accentColor: "#d9a46c",
    attackBonus: 6,
    strengthBonus: 5,
    defenceBonus: 8,
    toolBonus: 0.04
  },
  {
    id: "iron",
    label: "Iron",
    tier: 3,
    requiredLevel: 15,
    color: "#8b9198",
    accentColor: "#c2c7cc",
    attackBonus: 10,
    strengthBonus: 9,
    defenceBonus: 13,
    toolBonus: 0.08
  },
  {
    id: "steel",
    label: "Steel",
    tier: 4,
    requiredLevel: 30,
    color: "#b8c0c8",
    accentColor: "#e3e8ee",
    attackBonus: 15,
    strengthBonus: 14,
    defenceBonus: 19,
    toolBonus: 0.13
  },
  {
    id: "dwarven_steel",
    label: "Dwarven Steel",
    tier: 5,
    requiredLevel: 45,
    color: "#6b849b",
    accentColor: "#a8c2d9",
    attackBonus: 22,
    strengthBonus: 20,
    defenceBonus: 27,
    toolBonus: 0.18
  },
  {
    id: "mithril",
    label: "Mithril",
    tier: 6,
    requiredLevel: 60,
    color: "#4a73c9",
    accentColor: "#8fb2ff",
    attackBonus: 30,
    strengthBonus: 28,
    defenceBonus: 36,
    toolBonus: 0.24
  }
];

export const WOOD_TIERS: readonly WoodTierDef[] = [
  {
    id: "pine",
    label: "Pine",
    tier: 1,
    requiredLevel: 1,
    color: "#8c5c32",
    accentColor: "#c79a6b",
    rangedBonus: 4,
    defenceBonus: 4
  },
  {
    id: "oak",
    label: "Oak",
    tier: 2,
    requiredLevel: 15,
    color: "#6e4724",
    accentColor: "#a97c4e",
    rangedBonus: 8,
    defenceBonus: 7
  },
  {
    id: "willow",
    label: "Willow",
    tier: 3,
    requiredLevel: 30,
    color: "#7a6638",
    accentColor: "#b5a06b",
    rangedBonus: 13,
    defenceBonus: 11
  },
  {
    id: "cherry",
    label: "Cherry",
    tier: 4,
    requiredLevel: 45,
    color: "#9a4b4f",
    accentColor: "#d69499",
    rangedBonus: 19,
    defenceBonus: 16
  },
  {
    id: "maple",
    label: "Maple",
    tier: 5,
    requiredLevel: 60,
    color: "#a85a2a",
    accentColor: "#de996b",
    rangedBonus: 25,
    defenceBonus: 22
  },
  {
    id: "yew",
    label: "Yew",
    tier: 6,
    requiredLevel: 75,
    color: "#4e3927",
    accentColor: "#8c6d51",
    rangedBonus: 33,
    defenceBonus: 29
  }
];

export const EQUIPMENT_SLOTS = [
  "head",
  "cape",
  "necklace",
  "chest",
  "weapon",
  "shield",
  "legs",
  "ammo"
] as const;

export const TOOL_BELT_SLOTS = [
  "wood_axe",
  "pickaxe",
  "knife",
  "fishing_rod",
  "tinderbox",
  "chisel",
  "needle",
  "rune_pouch",
  "coin_pouch"
] as const;

/**
 * Generate all tiered metal and wood tools, weapons, shields, bows, and arrows
 * from the canonical material tier tables.
 */
export function buildEquipmentDefs(): Partial<Record<ItemId, ItemDef>> {
  const defs: Partial<Record<ItemId, ItemDef>> = {};

  for (const metal of METAL_TIERS) {
    const pickaxeId = `${metal.id}_pickaxe` as ItemId;
    defs[pickaxeId] = {
      id: pickaxeId,
      name: `${metal.label} pickaxe`,
      description: `A mining pickaxe forged from ${metal.label.toLowerCase()}.`,
      category: "pickaxe",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "weapon",
      toolBeltSlot: "pickaxe",
      stats: {
        attackBonus: Math.max(1, Math.floor(metal.attackBonus * 0.6)),
        strengthBonus: Math.max(1, Math.floor(metal.strengthBonus * 0.65)),
        miningChanceBonus: metal.toolBonus
      }
    };

    const axeId = `${metal.id}_axe` as ItemId;
    defs[axeId] = {
      id: axeId,
      name: `${metal.label} axe`,
      description: `A woodcutter's hatchet forged from ${metal.label.toLowerCase()}.`,
      category: "wood_axe",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "weapon",
      toolBeltSlot: "wood_axe",
      stats: {
        attackBonus: Math.max(1, Math.floor(metal.attackBonus * 0.55)),
        strengthBonus: Math.max(1, Math.floor(metal.strengthBonus * 0.6)),
        chopChanceBonus: metal.toolBonus
      }
    };

    const knifeId = `${metal.id}_knife` as ItemId;
    defs[knifeId] = {
      id: knifeId,
      name: `${metal.label} knife`,
      description: `A ${metal.label.toLowerCase()} utility knife for fletching and skinning.`,
      category: "knife",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      toolBeltSlot: "knife"
    };

    const swordId = `${metal.id}_sword` as ItemId;
    defs[swordId] = {
      id: swordId,
      name: `${metal.label} sword`,
      description: `A balanced one-handed sword forged from ${metal.label.toLowerCase()}.`,
      category: "sword",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "weapon",
      stats: {
        attackBonus: metal.attackBonus,
        strengthBonus: metal.strengthBonus
      }
    };

    const maceId = `${metal.id}_mace` as ItemId;
    defs[maceId] = {
      id: maceId,
      name: `${metal.label} mace`,
      description: `A heavy flanged one-handed mace forged from ${metal.label.toLowerCase()}.`,
      category: "mace",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "weapon",
      stats: {
        attackBonus: Math.max(1, Math.floor(metal.attackBonus * 0.85)),
        strengthBonus: Math.round(metal.strengthBonus * 1.15),
        defenceBonus: 1
      }
    };

    const battleAxeId = `${metal.id}_battle_axe` as ItemId;
    defs[battleAxeId] = {
      id: battleAxeId,
      name: `${metal.label} battle axe`,
      description: `A heavy ${metal.label.toLowerCase()} battle axe built for devastating swings.`,
      category: "battle_axe",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "weapon",
      twoHanded: true,
      stats: {
        attackBonus: Math.floor(metal.attackBonus * 0.9),
        strengthBonus: Math.floor(metal.strengthBonus * 1.35)
      }
    };

    const battleShieldId = `${metal.id}_battle_shield` as ItemId;
    defs[battleShieldId] = {
      id: battleShieldId,
      name: `${metal.label} battle shield`,
      description: `A sturdy heater-style shield crafted from ${metal.label.toLowerCase()}.`,
      category: "battle_shield",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "shield",
      stats: {
        defenceBonus: metal.defenceBonus
      }
    };

    const kiteShieldId = `${metal.id}_kite_shield` as ItemId;
    defs[kiteShieldId] = {
      id: kiteShieldId,
      name: `${metal.label} kite shield`,
      description: `A tall kite shield forged from ${metal.label.toLowerCase()} for high protection.`,
      category: "kite_shield",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "shield",
      stats: {
        defenceBonus: Math.floor(metal.defenceBonus * 1.35)
      }
    };

    const helmetId = `${metal.id}_helmet` as ItemId;
    defs[helmetId] = {
      id: helmetId,
      name: `${metal.label} helmet`,
      description: `A protective helm forged from ${metal.label.toLowerCase()}.`,
      category: "helmet",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "head",
      stats: {
        defenceBonus: Math.max(2, Math.floor(metal.defenceBonus * 0.7))
      }
    };

    const platelegsId = `${metal.id}_platelegs` as ItemId;
    defs[platelegsId] = {
      id: platelegsId,
      name: `${metal.label} platelegs`,
      description: `Armored greaves forged from ${metal.label.toLowerCase()}.`,
      category: "platelegs",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "legs",
      stats: {
        defenceBonus: Math.max(3, Math.floor(metal.defenceBonus * 1.15))
      }
    };

    const platebodyId = `${metal.id}_platebody` as ItemId;
    defs[platebodyId] = {
      id: platebodyId,
      name: `${metal.label} platebody`,
      description: `Heavy chest armor forged from ${metal.label.toLowerCase()}.`,
      category: "platebody",
      color: metal.color,
      accentColor: metal.accentColor,
      metalMaterial: metal.id,
      tier: metal.tier,
      requiredLevel: metal.requiredLevel,
      equipSlot: "chest",
      stats: {
        defenceBonus: Math.max(4, Math.floor(metal.defenceBonus * 1.6))
      }
    };
  }

  for (const wood of WOOD_TIERS) {
    const roundShieldId = `${wood.id}_round_shield` as ItemId;
    defs[roundShieldId] = {
      id: roundShieldId,
      name: `${wood.label} round shield`,
      description: `A lightweight round shield shaped from ${wood.label.toLowerCase()} timber.`,
      category: "round_shield",
      color: wood.color,
      accentColor: wood.accentColor,
      woodMaterial: wood.id,
      tier: wood.tier,
      requiredLevel: wood.requiredLevel,
      equipSlot: "shield",
      stats: {
        defenceBonus: wood.defenceBonus
      }
    };

    const bowId = `${wood.id}_bow` as ItemId;
    defs[bowId] = {
      id: bowId,
      name: `${wood.label} bow`,
      description: `A ranged bow carved from ${wood.label.toLowerCase()} wood.`,
      category: "bow",
      color: wood.color,
      accentColor: wood.accentColor,
      woodMaterial: wood.id,
      tier: wood.tier,
      requiredLevel: wood.requiredLevel,
      equipSlot: "weapon",
      twoHanded: true,
      stats: {
        rangedBonus: wood.rangedBonus
      }
    };

    for (const metal of METAL_TIERS) {
      const arrowId = `${wood.id}_${metal.id}_arrow` as ItemId;
      defs[arrowId] = {
        id: arrowId,
        name: `${wood.label} ${metal.label.toLowerCase()} arrow`,
        description: `A ${wood.label.toLowerCase()}-shafted arrow tipped with ${metal.label.toLowerCase()}.`,
        category: "arrow",
        color: wood.color,
        accentColor: metal.color,
        woodMaterial: wood.id,
        metalMaterial: metal.id,
        tier: Math.max(wood.tier, metal.tier),
        requiredLevel: Math.max(wood.requiredLevel, metal.requiredLevel),
        equipSlot: "ammo",
        stackable: true,
        stats: {
          rangedBonus: Math.floor(wood.rangedBonus * 0.35 + metal.strengthBonus * 0.5)
        }
      };
    }
  }

  return defs;
}
