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
