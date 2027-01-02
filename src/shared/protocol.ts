import type { ChatTextColor } from "./social.ts";
import type {
  BarItemId,
  EquipmentSlot,
  GameSnapshot,
  ItemId,
  MetalMaterial,
  PrayerId,
  RuneItemId,
  SavedGameState,
  ShopId,
  SpellId,
  TileCoord,
  ToolBeltSlot,
  WoodMaterial
} from "./types.ts";

/**
 * Commands sent from client UI/renderer to the authoritative simulation.
 * In multiplayer mode, these serialize cleanly as JSON over WebSockets.
 */
export type ClientCommand =
  | { readonly type: "walk_to"; readonly target: TileCoord }
  | { readonly type: "interact_object"; readonly objectId: number }
  | { readonly type: "interact_fire"; readonly fireId: number }
  | { readonly type: "interact_npc"; readonly npcId: number }
  | { readonly type: "pickup_item"; readonly groundItemId: number }
  | { readonly type: "equip_item"; readonly slotIndex: number }
  | { readonly type: "unequip_item"; readonly slot: EquipmentSlot }
  | { readonly type: "store_tool"; readonly slotIndex: number }
  | { readonly type: "retrieve_tool"; readonly slot: ToolBeltSlot }
  | { readonly type: "add_fuel"; readonly slotIndex: number }
  | { readonly type: "smelt_bar"; readonly barId: BarItemId }
  | { readonly type: "forge_item"; readonly itemId: ItemId }
  | { readonly type: "open_fletching" }
  | { readonly type: "open_crafting" }
  | { readonly type: "soften_clay"; readonly slotIndex: number }
  | { readonly type: "shape_pottery"; readonly unfiredItemId: ItemId }
  | { readonly type: "fire_pottery"; readonly unfiredItemId: ItemId }
  | { readonly type: "craft_item"; readonly itemId: ItemId }
  | { readonly type: "cook_dish"; readonly outputItemId: ItemId }
  | { readonly type: "bake_item"; readonly outputItemId: ItemId }
  | {
      readonly type: "fletch_item";
      readonly recipeKind: "shaft" | "bow" | "round_shield" | "arrow";
      readonly wood: WoodMaterial;
      readonly metal?: MetalMaterial;
    }
  | { readonly type: "close_station" }
  | { readonly type: "dialogue_choice"; readonly optionId: string }
  | { readonly type: "close_dialogue" }
  | { readonly type: "trade_request"; readonly targetName: string }
  | { readonly type: "trade_add_item"; readonly slotIndex: number; readonly quantity?: number }
  | { readonly type: "trade_remove_item"; readonly itemId: ItemId }
  | { readonly type: "trade_set_coins"; readonly amount: number }
  | { readonly type: "trade_accept" }
  | { readonly type: "trade_cancel" }
  | { readonly type: "cook_item"; readonly rawItemId: ItemId }
  | { readonly type: "light_fire"; readonly slotIndex: number }
  | { readonly type: "bury_bones"; readonly slotIndex: number }
  | { readonly type: "toggle_prayer"; readonly prayerId: PrayerId }
  | { readonly type: "select_spell"; readonly spellId: SpellId | null }
  | { readonly type: "cast_utility_spell"; readonly spellId: SpellId }
  | { readonly type: "store_rune"; readonly slotIndex: number }
  | { readonly type: "withdraw_rune"; readonly runeId: RuneItemId }
  | { readonly type: "store_coins"; readonly slotIndex: number }
  | { readonly type: "withdraw_coins"; readonly quantity?: number }
  | {
      readonly type: "deposit_item";
      readonly target: "chest" | "bank";
      readonly slotIndex: number;
      readonly quantity?: number;
    }
  | {
      readonly type: "withdraw_item";
      readonly target: "chest" | "bank";
      readonly itemId: ItemId;
      readonly quantity?: number;
    }
  | { readonly type: "deposit_all"; readonly target: "chest" | "bank" }
  | { readonly type: "unlock_bank" }
  | { readonly type: "buy_chest" }
  | {
      readonly type: "buy_item";
      readonly shopId: ShopId;
      readonly itemId: ItemId;
      readonly quantity?: number;
    }
  | {
      readonly type: "sell_item";
      readonly shopId: ShopId;
      readonly slotIndex: number;
      readonly quantity?: number;
    }
  | { readonly type: "eat_item"; readonly slotIndex: number }
  | { readonly type: "drop_item"; readonly slotIndex: number }
  | { readonly type: "chat_say"; readonly message: string }
  | { readonly type: "add_friend"; readonly name: string }
  | { readonly type: "remove_friend"; readonly name: string }
  | { readonly type: "add_ignore"; readonly name: string }
  | { readonly type: "remove_ignore"; readonly name: string }
  | { readonly type: "set_name"; readonly name: string }
  | { readonly type: "load_save"; readonly save: SavedGameState };

/**
 * Discrete notification events emitted by the simulation during a tick.
 */
export interface GameEvent {
  readonly tick: number;
  readonly category: "info" | "skill" | "warning";
  readonly channel?: "game" | "chat";
  readonly message: string;
  readonly speakerName?: string;
  readonly chatText?: string;
  readonly chatColor?: ChatTextColor;
}

/**
 * Payload emitted to clients after each simulation tick.
 */
export interface TickPayload {
  readonly snapshot: GameSnapshot;
  readonly events: readonly GameEvent[];
}
