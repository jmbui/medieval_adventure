import { ITEM_DEFS } from "./data.ts";
import type { ItemId, ShopId } from "./types.ts";

export interface ShopItemDef {
  readonly itemId: ItemId;
  readonly buyPrice: number;
  readonly sellPrice?: number;
}

export interface ShopDef {
  readonly id: ShopId;
  readonly name: string;
  readonly subtitle: string;
  readonly items: readonly ShopItemDef[];
}

/**
 * Reusable shop catalog shared by Starter Town and future Capital City traders.
 */
export const SHOPS: Record<ShopId, ShopDef> = {
  general_store: {
    id: "general_store",
    name: "Mara's General Store",
    subtitle: "Tools, pottery, rations & starter runes",
    items: [
      { itemId: "pot", buyPrice: 4 },
      { itemId: "jar", buyPrice: 5 },
      { itemId: "pie_dish", buyPrice: 5 },
      { itemId: "bowl", buyPrice: 5 },
      { itemId: "tinderbox", buyPrice: 6 },
      { itemId: "chisel", buyPrice: 8 },
      { itemId: "needle", buyPrice: 6 },
      { itemId: "fishing_rod", buyPrice: 12 },
      { itemId: "copper_axe", buyPrice: 18 },
      { itemId: "copper_pickaxe", buyPrice: 18 },
      { itemId: "cooked_shrimp", buyPrice: 6 },
      { itemId: "cooked_chicken", buyPrice: 8 },
      { itemId: "copper_sword", buyPrice: 25 },
      { itemId: "pine_copper_arrow", buyPrice: 2 },
      { itemId: "air_rune", buyPrice: 4 },
      { itemId: "water_rune", buyPrice: 4 },
      { itemId: "earth_rune", buyPrice: 4 },
      { itemId: "fire_rune", buyPrice: 5 }
    ]
  },
  rune_magic_shop: {
    id: "rune_magic_shop",
    name: "Arcane Emporium",
    subtitle: "Staves, wands & elemental runes",
    items: [
      { itemId: "wooden_staff", buyPrice: 28 },
      { itemId: "apprentice_staff", buyPrice: 85 },
      { itemId: "staff_of_air", buyPrice: 180 },
      { itemId: "staff_of_water", buyPrice: 180 },
      { itemId: "staff_of_earth", buyPrice: 180 },
      { itemId: "staff_of_fire", buyPrice: 180 },
      { itemId: "apprentice_wand", buyPrice: 36 },
      { itemId: "oak_wand", buyPrice: 95 },
      { itemId: "willow_wand", buyPrice: 220 },
      { itemId: "arcane_wand", buyPrice: 460 },
      { itemId: "air_rune", buyPrice: 4 },
      { itemId: "water_rune", buyPrice: 4 },
      { itemId: "earth_rune", buyPrice: 4 },
      { itemId: "fire_rune", buyPrice: 5 }
    ]
  },
  armor_shop: {
    id: "armor_shop",
    name: "Royal Armor Shop",
    subtitle: "Platebodies & platelegs of every tier",
    items: [
      { itemId: "copper_platebody", buyPrice: 48 },
      { itemId: "copper_platelegs", buyPrice: 38 },
      { itemId: "bronze_platebody", buyPrice: 90 },
      { itemId: "bronze_platelegs", buyPrice: 70 },
      { itemId: "iron_platebody", buyPrice: 180 },
      { itemId: "iron_platelegs", buyPrice: 140 },
      { itemId: "steel_platebody", buyPrice: 340 },
      { itemId: "steel_platelegs", buyPrice: 260 },
      { itemId: "dwarven_steel_platebody", buyPrice: 640 },
      { itemId: "dwarven_steel_platelegs", buyPrice: 490 },
      { itemId: "mithril_platebody", buyPrice: 1150 },
      { itemId: "mithril_platelegs", buyPrice: 880 }
    ]
  },
  shield_shop: {
    id: "shield_shop",
    name: "Bastion Shield Shop",
    subtitle: "Round, battle & kite shields",
    items: [
      { itemId: "pine_round_shield", buyPrice: 18 },
      { itemId: "oak_round_shield", buyPrice: 36 },
      { itemId: "willow_round_shield", buyPrice: 72 },
      { itemId: "cherry_round_shield", buyPrice: 135 },
      { itemId: "maple_round_shield", buyPrice: 240 },
      { itemId: "yew_round_shield", buyPrice: 410 },
      { itemId: "copper_battle_shield", buyPrice: 32 },
      { itemId: "bronze_battle_shield", buyPrice: 62 },
      { itemId: "iron_battle_shield", buyPrice: 120 },
      { itemId: "steel_battle_shield", buyPrice: 225 },
      { itemId: "dwarven_steel_battle_shield", buyPrice: 420 },
      { itemId: "mithril_battle_shield", buyPrice: 760 },
      { itemId: "copper_kite_shield", buyPrice: 44 },
      { itemId: "bronze_kite_shield", buyPrice: 84 },
      { itemId: "iron_kite_shield", buyPrice: 165 },
      { itemId: "steel_kite_shield", buyPrice: 310 },
      { itemId: "dwarven_steel_kite_shield", buyPrice: 580 },
      { itemId: "mithril_kite_shield", buyPrice: 1020 }
    ]
  },
  axe_shop: {
    id: "axe_shop",
    name: "Ironbark Axe Shop",
    subtitle: "Woodcutting & battle axes",
    items: [
      { itemId: "copper_axe", buyPrice: 18 },
      { itemId: "bronze_axe", buyPrice: 38 },
      { itemId: "iron_axe", buyPrice: 75 },
      { itemId: "steel_axe", buyPrice: 145 },
      { itemId: "dwarven_steel_axe", buyPrice: 280 },
      { itemId: "mithril_axe", buyPrice: 520 },
      { itemId: "copper_battle_axe", buyPrice: 42 },
      { itemId: "bronze_battle_axe", buyPrice: 82 },
      { itemId: "iron_battle_axe", buyPrice: 160 },
      { itemId: "steel_battle_axe", buyPrice: 300 },
      { itemId: "dwarven_steel_battle_axe", buyPrice: 560 },
      { itemId: "mithril_battle_axe", buyPrice: 980 }
    ]
  },
  archers_hut: {
    id: "archers_hut",
    name: "Archer's Hut",
    subtitle: "Bows & tiered arrows",
    items: [
      { itemId: "pine_bow", buyPrice: 24 },
      { itemId: "oak_bow", buyPrice: 55 },
      { itemId: "willow_bow", buyPrice: 110 },
      { itemId: "cherry_bow", buyPrice: 210 },
      { itemId: "maple_bow", buyPrice: 380 },
      { itemId: "yew_bow", buyPrice: 680 },
      { itemId: "pine_copper_arrow", buyPrice: 2 },
      { itemId: "oak_bronze_arrow", buyPrice: 4 },
      { itemId: "willow_iron_arrow", buyPrice: 7 },
      { itemId: "cherry_steel_arrow", buyPrice: 12 },
      { itemId: "maple_dwarven_steel_arrow", buyPrice: 20 },
      { itemId: "yew_mithril_arrow", buyPrice: 34 }
    ]
  },
  sword_shop: {
    id: "sword_shop",
    name: "Crown Blade Shop",
    subtitle: "Knives & swords of every tier",
    items: [
      { itemId: "copper_knife", buyPrice: 16 },
      { itemId: "bronze_knife", buyPrice: 34 },
      { itemId: "iron_knife", buyPrice: 68 },
      { itemId: "steel_knife", buyPrice: 130 },
      { itemId: "dwarven_steel_knife", buyPrice: 240 },
      { itemId: "mithril_knife", buyPrice: 440 },
      { itemId: "copper_sword", buyPrice: 25 },
      { itemId: "bronze_sword", buyPrice: 55 },
      { itemId: "iron_sword", buyPrice: 115 },
      { itemId: "steel_sword", buyPrice: 220 },
      { itemId: "dwarven_steel_sword", buyPrice: 420 },
      { itemId: "mithril_sword", buyPrice: 760 }
    ]
  }
};

/**
 * Return the per-unit coin value a shop pays when a player sells an item.
 */
export function getItemSellValue(itemId: ItemId, shopId?: ShopId): number {
  const def = ITEM_DEFS[itemId];
  if (def.category === "coins" || def.category === "coin_pouch" || def.category === "rune_pouch") {
    return 0;
  }

  if (shopId) {
    const entry = SHOPS[shopId].items.find((i) => i.itemId === itemId);
    if (entry) {
      return entry.sellPrice ?? Math.max(1, Math.floor(entry.buyPrice * 0.45));
    }
  }

  const tier = def.tier ?? 1;
  switch (def.category) {
    case "log":
      return 2 + tier;
    case "ore":
    case "clay":
      return 3 + tier;
    case "bar":
      return 8 + tier * 6;
    case "fish":
      return 4;
    case "food":
      return 5 + Math.floor((def.healAmount ?? 0) * 1.5);
    case "pottery":
      return itemId.startsWith("unfired_") ? 1 : 3;
    case "gem":
      return itemId.startsWith("uncut_") ? 10 : 22;
    case "hide":
      return itemId === "leather" ? 6 : 4;
    case "crop":
      return itemId === "flour" ? 4 : 2;
    case "rune":
      return 2;
    case "arrow":
    case "arrow_shaft":
    case "arrowtips":
      return 1;
    case "loot":
      return itemId === "big_bones" ? 8 : 2;
    case "sword":
    case "mace":
    case "battle_axe":
    case "platebody":
    case "platelegs":
    case "helmet":
    case "battle_shield":
    case "kite_shield":
    case "round_shield":
    case "bow":
    case "staff":
    case "spellbook":
    case "robe_hat":
    case "robe_top":
    case "robe_bottom":
    case "necklace":
    case "cape":
      return 8 + tier * 10;
    default:
      return 3;
  }
}
