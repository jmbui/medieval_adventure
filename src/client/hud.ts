import { BAKING_RECIPES, COOKING_RECIPES } from "../shared/cooking.ts";
import {
  CRAFTING_RECIPES,
  POTTERY_COOKING_RECIPES,
  POTTERY_RECIPES
} from "../shared/crafting.ts";
import {
  BANK_MAX_SLOTS,
  BANK_UNLOCK_COST,
  CHEST_SLOTS_PER_CHEST,
  EXTRA_CHEST_BASE_COST,
  ITEM_DEFS,
  computeCombatLevel,
  getThreatColor,
  xpForLevel
} from "../shared/data.ts";
import { EQUIPMENT_SLOTS, METAL_TIERS, WOOD_TIERS } from "../shared/equipment.ts";
import { getArrowAssemblyInfo, WOODCRAFT_RECIPES } from "../shared/fletching.ts";
import { computeMaxMana, SPELL_DEFS, STAFF_INFINITE_RUNES } from "../shared/magic.ts";
import { getBoneDef, PRAYER_DEFS } from "../shared/prayer.ts";
import { QUEST_DEFS, QUEST_IDS, getQuestState } from "../shared/quests.ts";
import { getItemSellValue, SHOPS } from "../shared/shops.ts";
import {
  CHAT_COLOR_LOG_HEX,
  extractChatColor,
  type ChatTextColor
} from "../shared/social.ts";
import type { ClientCommand, GameEvent } from "../shared/protocol.ts";
import {
  FORGING_RECIPES,
  FUEL_VALUES,
  PRECIOUS_SMELTING_RECIPES,
  SMELTING_RECIPES
} from "../shared/smithing.ts";
import type {
  EquipmentSlot,
  GameSnapshot,
  ItemId,
  MetalMaterial,
  SkillId,
  ToolBeltSlot,
  WoodMaterial
} from "../shared/types.ts";
import { renderItemIconSvg } from "./itemIcons.ts";

export interface HudCallbacks {
  readonly onCommand: (cmd: ClientCommand) => void;
  readonly onSave: () => void;
  readonly onExport: () => void;
  readonly onLogout: () => void;
}

type SidebarTab =
  | "inventory"
  | "equipment"
  | "tools"
  | "spells"
  | "skills"
  | "quests"
  | "social"
  | "settings";

const SKILL_META: readonly { readonly id: SkillId; readonly label: string }[] = [
  { id: "attack", label: "Attack" },
  { id: "strength", label: "Strength" },
  { id: "defence", label: "Defence" },
  { id: "ranged", label: "Ranged" },
  { id: "magic", label: "Magic" },
  { id: "hitpoints", label: "Hitpoints" },
  { id: "woodcutting", label: "Woodcutting" },
  { id: "firemaking", label: "Firemaking" },
  { id: "mining", label: "Mining" },
  { id: "smithing", label: "Smithing" },
  { id: "crafting", label: "Crafting" },
  { id: "fletching", label: "Fletching" },
  { id: "fishing", label: "Fishing" },
  { id: "cooking", label: "Cooking" },
  { id: "prayer", label: "Prayer" }
];

const SKILL_ICONS: Record<SkillId, string> = {
  attack: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 19 L8.5 15.5" stroke="#8a6036" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M7.2 13.2 L10.8 16.8" stroke="#d4a656" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9.4 14.6 L18.8 5.2 L19.8 4.2 L18.6 7.4 L10.8 16 Z" fill="#c2c7cc" stroke="#1e2226" stroke-width="1.1"/>
  </svg>`,
  strength: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="7" y="9" width="10" height="9" rx="3" fill="#d96b4f" stroke="#2b1712" stroke-width="1.2"/>
    <rect x="7.5" y="6.2" width="2.4" height="4.2" rx="1" fill="#e69278" stroke="#2b1712" stroke-width="0.9"/>
    <rect x="10.2" y="5.6" width="2.4" height="4.6" rx="1" fill="#e69278" stroke="#2b1712" stroke-width="0.9"/>
    <rect x="12.9" y="6" width="2.4" height="4.4" rx="1" fill="#e69278" stroke="#2b1712" stroke-width="0.9"/>
    <rect x="8.8" y="17.5" width="6.4" height="2.6" rx="1" fill="#b84f36" stroke="#2b1712" stroke-width="0.9"/>
  </svg>`,
  defence: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 4.8 H18 V11.2 C18 15.8 15.3 18.8 12 20.2 C8.7 18.8 6 15.8 6 11.2 Z" fill="#5d87c4" stroke="#1b2638" stroke-width="1.3"/>
    <path d="M12 6.4 V18.6" stroke="#a6c4ee" stroke-width="1.2"/>
    <path d="M7.6 10.8 H16.4" stroke="#a6c4ee" stroke-width="1.2"/>
  </svg>`,
  ranged: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M14.2 4 C7.2 7 7.2 17 14.2 20" fill="none" stroke="#8bb84f" stroke-width="2.6" stroke-linecap="round"/>
    <line x1="14.2" y1="4.4" x2="14.2" y2="19.6" stroke="#e5dcc8" stroke-width="1.1"/>
    <line x1="5" y1="12" x2="18.2" y2="12" stroke="#d9c6a0" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M20.2 12 L16.8 9.8 V14.2 Z" fill="#c2c7cc" stroke="#1e2226" stroke-width="0.8"/>
  </svg>`,
  hitpoints: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 19.6 C12 19.6 4.8 15 4.8 9.6 C4.8 7 6.8 5.2 9.2 5.2 C10.6 5.2 11.5 6 12 7 C12.5 6 13.4 5.2 14.8 5.2 C17.2 5.2 19.2 7 19.2 9.6 C19.2 15 12 19.6 12 19.6 Z" fill="#d94848" stroke="#2e1212" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="9.1" cy="8.8" r="1.3" fill="#f5a6a6" opacity="0.7"/>
  </svg>`,
  woodcutting: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="10.4" y="15.2" width="3.2" height="5" rx="0.6" fill="#7d5330" stroke="#2b1b0e" stroke-width="1"/>
    <polygon points="12,3.5 6.4,11.2 17.6,11.2" fill="#4c9a45" stroke="#1b3319" stroke-width="1.1" stroke-linejoin="round"/>
    <polygon points="12,7.6 5.2,16 18.8,16" fill="#3f8539" stroke="#1b3319" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`,
  firemaking: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="5" y1="18.5" x2="19" y2="14.5" stroke="#8c5c32" stroke-width="2.8" stroke-linecap="round"/>
    <line x1="5" y1="14.5" x2="19" y2="18.5" stroke="#6e4724" stroke-width="2.8" stroke-linecap="round"/>
    <path d="M12 4 C14.5 7 16.5 9.2 16.5 12 C16.5 14.5 14.5 16.2 12 16.2 C9.5 16.2 7.5 14.5 7.5 12 C7.5 9.2 9.5 7 12 4 Z" fill="#f06f2b" stroke="#361607" stroke-width="1.1" stroke-linejoin="round"/>
    <path d="M12 8.5 C13.2 10 14 11 14 12.6 C14 13.8 13.1 14.6 12 14.6 C10.9 14.6 10 13.8 10 12.6 C10 11 10.8 10 12 8.5 Z" fill="#ffd166"/>
  </svg>`,
  mining: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 19 L14.5 9.5" stroke="#8a6036" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M8.5 6.2 Q14.5 3.2 20 8.8 L18.2 10.6 Q14.2 6.8 10.2 8.2 Z" fill="#8d99a6" stroke="#1f2429" stroke-width="1.1"/>
  </svg>`,
  smithing: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4.5 11.8 H18.8 L16.2 14.8 H14.8 L16.6 18.5 H7.4 L9.2 14.8 H7.2 Z" fill="#d49a4a" stroke="#2b1d0c" stroke-width="1.1" stroke-linejoin="round"/>
    <line x1="8.5" y1="9.8" x2="14.5" y2="5.4" stroke="#8a6036" stroke-width="2" stroke-linecap="round"/>
    <rect x="13" y="4" width="5.2" height="3.2" rx="0.6" transform="rotate(-35 15.6 5.6)" fill="#b8c0c8" stroke="#1e2226" stroke-width="0.9"/>
  </svg>`,
  crafting: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 6 H16 L15 8.8 C17.4 10.2 18.4 12.6 18 15.5 C17.5 18 15 19.4 12 19.4 C9 19.4 6.5 18 6 15.5 C5.6 12.6 6.6 10.2 9 8.8 Z" fill="#b56a43" stroke="#2e1b0f" stroke-width="1.2"/>
    <ellipse cx="12" cy="6" rx="4" ry="1.4" fill="#de956e" stroke="#2e1b0f" stroke-width="0.9"/>
    <circle cx="12" cy="13.5" r="2.1" fill="#6fd195" stroke="#1b3026" stroke-width="0.8"/>
  </svg>`,
  fletching: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <line x1="5.2" y1="18.8" x2="17" y2="7" stroke="#c7a97b" stroke-width="2.1" stroke-linecap="round"/>
    <path d="M19.8 4.2 L14 6.2 L17.8 10 Z" fill="#72b8a8" stroke="#1b302b" stroke-width="0.9"/>
    <path d="M5.4 18.6 L3.2 16.4 M5.4 18.6 L7.6 20.8 M7.4 16.6 L5.2 14.4 M7.4 16.6 L9.6 18.8" stroke="#72b8a8" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`,
  fishing: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3.8 12 C7.2 6.5 13.8 6.5 17.2 12 C13.8 17.5 7.2 17.5 3.8 12 Z" fill="#4ea3d4" stroke="#172d3b" stroke-width="1.2"/>
    <path d="M17 12 L20.8 8.4 V15.6 Z" fill="#85c4e6" stroke="#172d3b" stroke-width="1"/>
    <circle cx="8" cy="11.2" r="1.2" fill="#10212b"/>
  </svg>`,
  cooking: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6.2 17.8 L17.8 20.6 M17.8 17.8 L6.2 20.6" stroke="#7d4f28" stroke-width="2" stroke-linecap="round"/>
    <path d="M9.6 18.8 C9.6 16.8 11 15.2 12 14 C13 15.2 14.4 16.8 14.4 18.8 C14.4 20 13.3 20.6 12 20.6 C10.7 20.6 9.6 20 9.6 18.8 Z" fill="#f06f2b"/>
    <path d="M10.9 18.9 C10.9 17.7 11.5 16.9 12 16.2 C12.5 16.9 13.1 17.7 13.1 18.9 C13.1 19.6 12.6 20 12 20 C11.4 20 10.9 19.6 10.9 18.9 Z" fill="#ffd166"/>
    <path d="M6.4 9 H17.6 V12.4 C17.6 15.2 15.2 16.8 12 16.8 C8.8 16.8 6.4 15.2 6.4 12.4 Z" fill="#464b54" stroke="#181b20" stroke-width="1.2" stroke-linejoin="round"/>
    <ellipse cx="12" cy="9" rx="5.6" ry="1.6" fill="#636a76" stroke="#181b20" stroke-width="1.1"/>
    <path d="M9.4 6.8 C9 5.6 9.6 4.8 9.2 3.8 M12 6.6 C11.6 5.2 12.4 4.4 12 3.2 M14.6 6.8 C14.2 5.6 14.8 4.8 14.4 3.8" fill="none" stroke="#d9d2c5" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>
    <line x1="5" y1="10.2" x2="6.6" y2="10.2" stroke="#181b20" stroke-width="1.5" stroke-linecap="round"/>
    <line x1="17.4" y1="10.2" x2="19" y2="10.2" stroke="#181b20" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`,
  prayer: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <polygon points="12,3.5 14.6,9.4 20.5,12 14.6,14.6 12,20.5 9.4,14.6 3.5,12 9.4,9.4" fill="#6dc7f2" stroke="#183242" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.2" fill="#e8f8ff"/>
  </svg>`,
  magic: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 3.2 L14.4 9.6 L20.8 12 L14.4 14.4 L12 20.8 L9.6 14.4 L3.2 12 L9.6 9.6 Z" fill="#9a6df2" stroke="#24153d" stroke-width="1.2" stroke-linejoin="round"/>
    <circle cx="12" cy="12" r="2.6" fill="#d9c6ff"/>
    <circle cx="18.2" cy="5.8" r="1.4" fill="#6ee2ff"/>
  </svg>`
};

const EQUIP_SLOT_LABELS: Record<EquipmentSlot, string> = {
  head: "Head",
  cape: "Cape",
  necklace: "Neck",
  chest: "Chest",
  weapon: "L. Hand",
  shield: "R. Hand",
  legs: "Legs",
  ammo: "Ammo"
};

/** 3×3 paper-doll layout matching classic OSRS equipment screen. */
const EQUIP_PAPER_DOLL_ORDER: readonly (EquipmentSlot | null)[] = [
  "cape",
  "head",
  "necklace",
  "weapon",
  "chest",
  "shield",
  null,
  "legs",
  "ammo"
];

const TOOL_BELT_META: Record<ToolBeltSlot, { readonly label: string; readonly hint: string }> = {
  wood_axe: { label: "Wood Axe", hint: "Woodcutting" },
  pickaxe: { label: "Pickaxe", hint: "Mining" },
  knife: { label: "Knife", hint: "Fletching / Skinning" },
  fishing_rod: { label: "Fishing Rod", hint: "Fishing" },
  tinderbox: { label: "Tinderbox", hint: "Firemaking" },
  chisel: { label: "Chisel", hint: "Gems / Amulets" },
  needle: { label: "Needle", hint: "Leather Crafting" },
  rune_pouch: { label: "Rune Pouch", hint: "Stores elemental runes" },
  coin_pouch: { label: "Coin Pouch", hint: "Stores coins" }
};

const TAB_ICONS: Record<SidebarTab, string> = {
  inventory: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5V4a3 3 0 0 1 6 0v1h2.5a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15.5 17h-11A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5H7zm1.5 0h3V4a1.5 1.5 0 0 0-3 0v1zM6 9.5h8v1.6H6V9.5z" fill="currentColor"/></svg>`,
  equipment: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2L3.5 4.8v4.8c0 4.2 2.8 7.8 6.5 8.9 3.7-1.1 6.5-4.7 6.5-8.9V4.8L10 2zm0 2.2l4.5 1.9v3.5c0 3-1.8 5.6-4.5 6.6-2.7-1-4.5-3.6-4.5-6.6V6.1L10 4.2z" fill="currentColor"/></svg>`,
  tools: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M14.7 3.3a3.6 3.6 0 0 0-4.4 4.7L3.8 14.5a1.7 1.7 0 0 0 2.4 2.4l6.5-6.5a3.6 3.6 0 0 0 4.7-4.4l-2.1 2.1-2-2 2.1-2.1z" fill="currentColor"/></svg>`,
  spells: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2 L12.2 7.8 L18 10 L12.2 12.2 L10 18 L7.8 12.2 L2 10 L7.8 7.8 Z" fill="currentColor"/></svg>`,
  skills: `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="10" width="3.5" height="7" rx="0.8" fill="currentColor"/><rect x="8.25" y="4" width="3.5" height="13" rx="0.8" fill="currentColor"/><rect x="13.5" y="7" width="3.5" height="10" rx="0.8" fill="currentColor"/></svg>`,
  quests: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5h8.5a2 2 0 0 1 2 2v9.5a1.5 1.5 0 0 1-1.5 1.5H6.5A2.5 2.5 0 0 1 4 14V4.5a1 1 0 0 1 1-1zm1.5 3v1.4h6.5V6.5H6.5zm0 3v1.4h6.5V9.5H6.5zm0 3v1.4h4.2v-1.4H6.5z" fill="currentColor"/></svg>`,
  social: `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="7.4" cy="7.2" r="2.6" fill="currentColor"/><path d="M2.8 15.8c0-2.5 2.1-4.2 4.6-4.2s4.6 1.7 4.6 4.2v.6H2.8v-.6z" fill="currentColor"/><circle cx="13.8" cy="8.1" r="2" fill="currentColor" opacity="0.82"/><path d="M12.6 12.1c2.2 0 4.6 1.4 4.6 3.7v.6h-3.8v-.8c0-1.3-.3-2.5-.8-3.5z" fill="currentColor" opacity="0.82"/></svg>`,
  settings: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11.2 2.2l.4 1.9c.5.1.9.3 1.3.6l1.7-.9 1.6 2.7-1.4 1.3c.1.4.1.9 0 1.4l1.4 1.3-1.6 2.7-1.7-.9c-.4.3-.8.5-1.3.6l-.4 1.9H8.8l-.4-1.9c-.5-.1-.9-.3-1.3-.6l-1.7.9-1.6-2.7 1.4-1.3c-.1-.5-.1-1 0-1.4L3.8 6.5l1.6-2.7 1.7.9c.4-.3.8-.5 1.3-.6l.4-1.9h2.4zM10 7.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z" fill="currentColor"/></svg>`
};

/**
 * Clean, tabbed OSRS-inspired HTML/CSS overlay positioned above the WebGL canvas.
 */
export class GameHud {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly hoverEl: HTMLElement;
  private readonly hpPillEl: HTMLElement;
  private readonly prayerPillEl: HTMLButtonElement;
  private readonly manaPillEl: HTMLButtonElement;
  private readonly coinsPillEl: HTMLButtonElement;
  private readonly prayerPanelEl: HTMLElement;
  private readonly prayerBodyEl: HTMLElement;
  private readonly spellbookBodyEl: HTMLElement;
  private readonly spellbookManaEl: HTMLElement;
  private readonly debugPillEl: HTMLElement;
  private readonly chatPanelEl: HTMLElement;
  private readonly chatLogEl: HTMLElement;
  private readonly chatToggleBtn: HTMLButtonElement;
  private readonly tabButtons: Record<SidebarTab, HTMLButtonElement>;
  private readonly tabPanes: Record<SidebarTab, HTMLElement>;
  private readonly inventoryEl: HTMLElement;
  private readonly equipSlotsEl: HTMLElement;
  private readonly equipStatsEl: HTMLElement;
  private readonly toolBeltEl: HTMLElement;
  private readonly stationPanelEl: HTMLElement;
  private readonly stationTitleEl: HTMLElement;
  private readonly stationBodyEl: HTMLElement;
  private readonly dialoguePanelEl: HTMLElement;
  private readonly dialogueSpeakerEl: HTMLElement;
  private readonly dialogueTextEl: HTMLElement;
  private readonly dialogueOptionsEl: HTMLElement;
  private readonly tradePanelEl: HTMLElement;
  private readonly tradeTitleEl: HTMLElement;
  private readonly tradeBodyEl: HTMLElement;
  private readonly skillsEl: HTMLElement;
  private readonly totalLevelEl: HTMLElement;
  private readonly questsEl: HTMLElement;
  private readonly questsMetaEl: HTMLElement;
  private readonly socialListEl: HTMLElement;
  private readonly socialMetaEl: HTMLElement;
  private readonly socialInputEl: HTMLInputElement;
  private readonly socialFriendsBtn: HTMLButtonElement;
  private readonly socialIgnoreBtn: HTMLButtonElement;
  private readonly settingsDebugEl: HTMLElement;
  private readonly debugToggleInput: HTMLInputElement;

  private activeTab: SidebarTab = "inventory";
  private socialMode: "friends" | "ignore" = "friends";
  private pendingChatColor: ChatTextColor | null = null;
  private selectedAnvilMaterial: MetalMaterial = "copper";
  private selectedFletchWood: WoodMaterial = "pine";
  private selectedArrowMetal: MetalMaterial = "copper";
  private isChatCollapsed = false;
  private chatFilter: "all" | "game" | "chat" = "all";
  private chatHistory: GameEvent[] = [];
  private unreadChatCount = 0;
  private isPrayerPanelOpen = false;
  private showDebugOverlay = false;
  private hasShownWelcome = false;
  private lastSnapshot: GameSnapshot | null = null;
  private contextMenuEl: HTMLElement | null = null;
  private readonly handleGlobalPointerDown = (event: PointerEvent): void => {
    if (this.contextMenuEl && !this.contextMenuEl.contains(event.target as Node)) {
      this.closePlayerContextMenu();
    }
  };
  private readonly handleGlobalKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape" && this.contextMenuEl) {
      this.closePlayerContextMenu();
    }
  };

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;

    this.root.innerHTML = `
      <div class="hud-hover" id="hud-hover"></div>
      <div class="hud-status-pills">
        <button class="hud-coins-pill" id="hud-coins-pill" type="button" title="Open Coin Pouch (Tool Belt)">0 gp</button>
        <button class="hud-mana-pill" id="hud-mana-pill" type="button" title="Open Spellbook tab">Mp —</button>
        <button class="hud-prayer-pill" id="hud-prayer-pill" type="button" title="Toggle Prayers">Pry 1 / 1</button>
        <div class="hud-hp-pill" id="hud-hp-pill">HP 10 / 10</div>
      </div>
      <div class="hud-debug-pill" id="hud-debug-pill" hidden>Tick 0</div>

      <section class="hud-prayer-panel" id="hud-prayer-panel" hidden>
        <div class="hud-station-header">
          <span class="hud-station-title">Prayers</span>
          <button class="hud-icon-btn" id="btn-prayer-close" type="button" title="Close">×</button>
        </div>
        <div class="hud-prayer-body" id="hud-prayer-body"></div>
      </section>

      <section class="hud-station" id="hud-station" hidden>
        <div class="hud-station-header">
          <span class="hud-station-title" id="hud-station-title">Furnace</span>
          <button class="hud-icon-btn" id="btn-station-close" type="button" title="Close">×</button>
        </div>
        <div class="hud-station-body" id="hud-station-body"></div>
      </section>

      <section class="hud-dialogue" id="hud-dialogue" hidden>
        <div class="hud-dialogue-header">
          <span class="hud-dialogue-speaker" id="hud-dialogue-speaker">NPC</span>
          <button class="hud-icon-btn" id="btn-dialogue-close" type="button" title="Close">×</button>
        </div>
        <div class="hud-dialogue-text" id="hud-dialogue-text"></div>
        <div class="hud-dialogue-options" id="hud-dialogue-options"></div>
      </section>

      <section class="hud-trade" id="hud-trade" hidden>
        <div class="hud-trade-header">
          <span class="hud-trade-title" id="hud-trade-title">Trade</span>
          <button class="hud-icon-btn" id="btn-trade-close" type="button" title="Decline trade">×</button>
        </div>
        <div class="hud-trade-body" id="hud-trade-body"></div>
      </section>

      <section class="hud-chat" id="hud-chat">
        <div class="hud-chat-header">
          <span class="hud-chat-title">Game Log</span>
          <div class="hud-chat-filters" role="tablist" aria-label="Message channel filter">
            <button class="hud-chat-filter is-active" data-chat-filter="all" type="button">All</button>
            <button class="hud-chat-filter" data-chat-filter="game" type="button">Game</button>
            <button class="hud-chat-filter" data-chat-filter="chat" type="button">Chat</button>
          </div>
          <button class="hud-icon-btn" id="btn-chat-toggle" type="button" title="Collapse / expand chat">−</button>
        </div>
        <div class="hud-chat-log" id="hud-chat-log"></div>
        <form class="hud-chat-form" id="hud-chat-form">
          <input id="hud-chat-input" type="text" maxlength="140" placeholder="Chat, /w name msg, /trade name, /who" autocomplete="off" />
          <button type="submit">Send</button>
        </form>
      </section>

      <aside class="hud-sidebar">
        <nav class="hud-tabs" role="tablist" aria-label="Interface panels">
          <button class="hud-tab is-active" id="tab-inventory" type="button" role="tab" aria-selected="true" title="Inventory">
            ${TAB_ICONS.inventory}
            <span>Bag</span>
          </button>
          <button class="hud-tab" id="tab-equipment" type="button" role="tab" aria-selected="false" title="Worn Equipment">
            ${TAB_ICONS.equipment}
            <span>Equip</span>
          </button>
          <button class="hud-tab" id="tab-tools" type="button" role="tab" aria-selected="false" title="Tool Belt">
            ${TAB_ICONS.tools}
            <span>Tools</span>
          </button>
          <button class="hud-tab" id="tab-spells" type="button" role="tab" aria-selected="false" title="Spellbook">
            ${TAB_ICONS.spells}
            <span>Spells</span>
          </button>
          <button class="hud-tab" id="tab-skills" type="button" role="tab" aria-selected="false" title="Skills">
            ${TAB_ICONS.skills}
            <span>Skills</span>
          </button>
          <button class="hud-tab" id="tab-quests" type="button" role="tab" aria-selected="false" title="Quest Log">
            ${TAB_ICONS.quests}
            <span>Quests</span>
          </button>
          <button class="hud-tab" id="tab-social" type="button" role="tab" aria-selected="false" title="Friends & Ignore">
            ${TAB_ICONS.social}
            <span>Social</span>
          </button>
          <button class="hud-tab" id="tab-settings" type="button" role="tab" aria-selected="false" title="Settings & Controls">
            ${TAB_ICONS.settings}
            <span>Menu</span>
          </button>
        </nav>

        <div class="hud-body">
          <section class="hud-pane" id="pane-inventory" role="tabpanel">
            <div class="hud-pane-header">
              <span>Inventory</span>
              <span class="hud-meta" id="hud-bag-count">0 / 28</span>
            </div>
            <div class="hud-inventory" id="hud-inventory"></div>
            <div class="hud-footnote">Click: belt/equip/drop &bull; Shift/Right: drop</div>
          </section>

          <section class="hud-pane" id="pane-equipment" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Equipment</span>
              <span class="hud-meta">Click to unequip</span>
            </div>
            <div class="hud-equip-slots" id="hud-equip-slots"></div>
            <div class="hud-equip-stats" id="hud-equip-stats"></div>
          </section>

          <section class="hud-pane" id="pane-tools" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Tool Belt</span>
              <span class="hud-meta">Click to move to bag</span>
            </div>
            <div class="hud-tool-belt" id="hud-tool-belt"></div>
            <div class="hud-footnote">Tools on your belt don't use bag space</div>
          </section>

          <section class="hud-pane" id="pane-spells" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Spellbook</span>
              <span class="hud-meta" id="hud-spellbook-mana">Locked</span>
            </div>
            <div class="hud-spellbook-tab-body" id="hud-spellbook-body"></div>
          </section>

          <section class="hud-pane" id="pane-skills" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Skills</span>
              <span class="hud-meta" id="hud-total-level">Total 12</span>
            </div>
            <div class="hud-skills" id="hud-skills"></div>
          </section>

          <section class="hud-pane" id="pane-quests" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Quests</span>
              <span class="hud-meta" id="hud-quests-meta">0 / 7</span>
            </div>
            <div class="hud-quests" id="hud-quests"></div>
            <div class="hud-footnote">Talk to quest givers to start &amp; turn in</div>
          </section>

          <section class="hud-pane" id="pane-social" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Social</span>
              <span class="hud-meta" id="hud-social-meta">0 / 50</span>
            </div>
            <div class="hud-social-modes" role="tablist" aria-label="Social list mode">
              <button class="hud-social-mode is-active" id="btn-social-friends" type="button">Friends</button>
              <button class="hud-social-mode" id="btn-social-ignore" type="button">Ignore</button>
            </div>
            <form class="hud-social-form" id="hud-social-form">
              <input id="hud-social-input" type="text" maxlength="18" placeholder="Player name" autocomplete="off" />
              <button type="submit" id="btn-social-add">Add</button>
            </form>
            <div class="hud-social-list" id="hud-social-list"></div>
            <div class="hud-footnote">/addfriend &bull; /unfriend &bull; /ignore &bull; /unignore</div>
          </section>

          <section class="hud-pane" id="pane-settings" role="tabpanel" hidden>
            <div class="hud-pane-header">
              <span>Menu &amp; Controls</span>
            </div>
            <form class="hud-name-form" id="hud-name-form">
              <label for="hud-name-input">Player Name</label>
              <div class="hud-name-row">
                <input id="hud-name-input" type="text" maxlength="18" placeholder="Adventurer" autocomplete="off" />
                <button type="submit">Set</button>
              </div>
            </form>
            <div class="hud-actions">
              <button id="btn-save" type="button">Save Game</button>
              <button id="btn-export" type="button">Export JSON</button>
              <button id="btn-logout" class="btn-danger" type="button">Log Out</button>
            </div>
            <label class="hud-toggle">
              <input id="toggle-debug" type="checkbox" />
              <span>Show tick / coordinate overlay</span>
            </label>
            <div class="hud-debug-readout" id="hud-settings-debug">Tick 0 &bull; Tile (18, 20)</div>
            <div class="hud-controls-list">
              <div><strong>Left-click</strong> Walk / Chop tree</div>
              <div><strong>Right / Mid-drag</strong> Rotate camera</div>
              <div><strong>WASD / Arrows</strong> Rotate camera</div>
              <div><strong>Scroll wheel</strong> Zoom in / out</div>
            </div>
          </section>
        </div>
      </aside>
    `;

    this.hoverEl = this.root.querySelector("#hud-hover")!;
    this.hpPillEl = this.root.querySelector("#hud-hp-pill")!;
    this.prayerPillEl = this.root.querySelector("#hud-prayer-pill")!;
    this.manaPillEl = this.root.querySelector("#hud-mana-pill")!;
    this.coinsPillEl = this.root.querySelector("#hud-coins-pill")!;
    this.prayerPanelEl = this.root.querySelector("#hud-prayer-panel")!;
    this.prayerBodyEl = this.root.querySelector("#hud-prayer-body")!;
    this.spellbookBodyEl = this.root.querySelector("#hud-spellbook-body")!;
    this.spellbookManaEl = this.root.querySelector("#hud-spellbook-mana")!;
    this.debugPillEl = this.root.querySelector("#hud-debug-pill")!;
    this.chatPanelEl = this.root.querySelector("#hud-chat")!;
    this.chatLogEl = this.root.querySelector("#hud-chat-log")!;
    this.chatToggleBtn = this.root.querySelector("#btn-chat-toggle")!;
    this.inventoryEl = this.root.querySelector("#hud-inventory")!;
    this.equipSlotsEl = this.root.querySelector("#hud-equip-slots")!;
    this.equipStatsEl = this.root.querySelector("#hud-equip-stats")!;
    this.toolBeltEl = this.root.querySelector("#hud-tool-belt")!;
    this.stationPanelEl = this.root.querySelector("#hud-station")!;
    this.stationTitleEl = this.root.querySelector("#hud-station-title")!;
    this.stationBodyEl = this.root.querySelector("#hud-station-body")!;
    this.dialoguePanelEl = this.root.querySelector("#hud-dialogue")!;
    this.dialogueSpeakerEl = this.root.querySelector("#hud-dialogue-speaker")!;
    this.dialogueTextEl = this.root.querySelector("#hud-dialogue-text")!;
    this.dialogueOptionsEl = this.root.querySelector("#hud-dialogue-options")!;
    this.tradePanelEl = this.root.querySelector("#hud-trade")!;
    this.tradeTitleEl = this.root.querySelector("#hud-trade-title")!;
    this.tradeBodyEl = this.root.querySelector("#hud-trade-body")!;
    this.skillsEl = this.root.querySelector("#hud-skills")!;
    this.totalLevelEl = this.root.querySelector("#hud-total-level")!;
    this.questsEl = this.root.querySelector("#hud-quests")!;
    this.questsMetaEl = this.root.querySelector("#hud-quests-meta")!;
    this.socialListEl = this.root.querySelector("#hud-social-list")!;
    this.socialMetaEl = this.root.querySelector("#hud-social-meta")!;
    this.socialInputEl = this.root.querySelector("#hud-social-input")!;
    this.socialFriendsBtn = this.root.querySelector("#btn-social-friends")!;
    this.socialIgnoreBtn = this.root.querySelector("#btn-social-ignore")!;
    this.settingsDebugEl = this.root.querySelector("#hud-settings-debug")!;
    this.debugToggleInput = this.root.querySelector("#toggle-debug")!;

    this.tabButtons = {
      inventory: this.root.querySelector("#tab-inventory")!,
      equipment: this.root.querySelector("#tab-equipment")!,
      tools: this.root.querySelector("#tab-tools")!,
      spells: this.root.querySelector("#tab-spells")!,
      skills: this.root.querySelector("#tab-skills")!,
      quests: this.root.querySelector("#tab-quests")!,
      social: this.root.querySelector("#tab-social")!,
      settings: this.root.querySelector("#tab-settings")!
    };
    this.tabPanes = {
      inventory: this.root.querySelector("#pane-inventory")!,
      equipment: this.root.querySelector("#pane-equipment")!,
      tools: this.root.querySelector("#pane-tools")!,
      spells: this.root.querySelector("#pane-spells")!,
      skills: this.root.querySelector("#pane-skills")!,
      quests: this.root.querySelector("#pane-quests")!,
      social: this.root.querySelector("#pane-social")!,
      settings: this.root.querySelector("#pane-settings")!
    };

    (Object.keys(this.tabButtons) as SidebarTab[]).forEach((tab) => {
      this.tabButtons[tab].addEventListener("click", () => this.setActiveTab(tab));
    });

    this.chatToggleBtn.addEventListener("click", () => {
      this.isChatCollapsed = !this.isChatCollapsed;
      this.chatPanelEl.classList.toggle("is-collapsed", this.isChatCollapsed);
      this.chatToggleBtn.textContent = this.isChatCollapsed ? "+" : "−";
    });

    this.root.querySelectorAll<HTMLButtonElement>("[data-chat-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.chatFilter as "all" | "game" | "chat";
        this.chatFilter = next;
        if (next === "all" || next === "chat") {
          this.unreadChatCount = 0;
        }
        this.updateChatFilterButtons();
        this.renderChatLog();
      });
    });

    this.debugToggleInput.addEventListener("change", () => {
      this.showDebugOverlay = this.debugToggleInput.checked;
      this.debugPillEl.hidden = !this.showDebugOverlay;
    });

    this.root.querySelector("#btn-station-close")!.addEventListener("click", () => {
      this.callbacks.onCommand({ type: "close_station" });
    });

    this.root.querySelector("#btn-dialogue-close")!.addEventListener("click", () => {
      this.callbacks.onCommand({ type: "close_dialogue" });
    });

    this.root.querySelector("#btn-trade-close")!.addEventListener("click", () => {
      this.callbacks.onCommand({ type: "trade_cancel" });
    });

    this.prayerPillEl.addEventListener("click", () => {
      this.isPrayerPanelOpen = !this.isPrayerPanelOpen;
      this.prayerPanelEl.hidden = !this.isPrayerPanelOpen;
      if (this.lastSnapshot) {
        this.renderPrayerPanel(this.lastSnapshot);
      }
    });

    this.root.querySelector("#btn-prayer-close")!.addEventListener("click", () => {
      this.isPrayerPanelOpen = false;
      this.prayerPanelEl.hidden = true;
    });

    this.manaPillEl.addEventListener("click", () => {
      this.setActiveTab("spells");
    });

    this.coinsPillEl.addEventListener("click", () => {
      this.setActiveTab("tools");
    });

    this.root.querySelector("#btn-save")!.addEventListener("click", () => this.callbacks.onSave());
    this.root
      .querySelector("#btn-export")!
      .addEventListener("click", () => this.callbacks.onExport());
    this.root.querySelector("#btn-logout")!.addEventListener("click", () => {
      this.callbacks.onLogout();
    });

    this.socialFriendsBtn.addEventListener("click", () => {
      this.socialMode = "friends";
      this.socialFriendsBtn.classList.add("is-active");
      this.socialIgnoreBtn.classList.remove("is-active");
      this.socialInputEl.placeholder = "Add friend name";
      if (this.lastSnapshot) {
        this.renderSocialPanel(this.lastSnapshot);
      }
    });

    this.socialIgnoreBtn.addEventListener("click", () => {
      this.socialMode = "ignore";
      this.socialIgnoreBtn.classList.add("is-active");
      this.socialFriendsBtn.classList.remove("is-active");
      this.socialInputEl.placeholder = "Ignore player name";
      if (this.lastSnapshot) {
        this.renderSocialPanel(this.lastSnapshot);
      }
    });

    const socialForm = this.root.querySelector("#hud-social-form") as HTMLFormElement;
    socialForm.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const name = this.socialInputEl.value.trim();
      if (!name) return;
      this.callbacks.onCommand(
        this.socialMode === "friends" ? { type: "add_friend", name } : { type: "add_ignore", name }
      );
      this.socialInputEl.value = "";
      this.socialInputEl.blur();
    });

    const chatForm = this.root.querySelector("#hud-chat-form") as HTMLFormElement;
    const chatInput = this.root.querySelector("#hud-chat-input") as HTMLInputElement;
    const syncChatInputColor = (): void => {
      chatInput.style.color = this.pendingChatColor
        ? CHAT_COLOR_LOG_HEX[this.pendingChatColor]
        : "";
    };
    chatInput.addEventListener("input", () => {
      const value = chatInput.value;
      if (value.length === 0) {
        this.pendingChatColor = null;
        syncChatInputColor();
        return;
      }
      if (/@(?:red|grn|blu)@/i.test(value)) {
        const extracted = extractChatColor(value);
        if (extracted.color) {
          this.pendingChatColor = extracted.color;
        }
        const stripped = value.replace(/@(?:red|grn|blu)@/gi, "");
        const cursor = chatInput.selectionStart ?? stripped.length;
        const removedBeforeCursor =
          value.slice(0, cursor).length -
          value.slice(0, cursor).replace(/@(?:red|grn|blu)@/gi, "").length;
        chatInput.value = stripped;
        const nextPos = Math.max(0, cursor - removedBeforeCursor);
        chatInput.setSelectionRange(nextPos, nextPos);
        syncChatInputColor();
      }
    });
    chatForm.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const rawMessage = chatInput.value.trim();
      if (rawMessage.length > 0) {
        const message =
          this.pendingChatColor && !rawMessage.startsWith("/")
            ? `@${this.pendingChatColor}@${rawMessage}`
            : rawMessage;
        this.callbacks.onCommand({ type: "chat_say", message });
        chatInput.value = "";
      }
      this.pendingChatColor = null;
      syncChatInputColor();
      chatInput.blur();
    });

    const nameForm = this.root.querySelector("#hud-name-form") as HTMLFormElement;
    const nameInput = this.root.querySelector("#hud-name-input") as HTMLInputElement;
    const savedName = window.localStorage.getItem("osrs_player_name");
    if (savedName) {
      nameInput.value = savedName;
    }
    nameForm.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const clean = nameInput.value
        .trim()
        .replace(/[^a-zA-Z0-9 _-]/g, "")
        .slice(0, 18);
      if (clean.length > 0) {
        nameInput.value = clean;
        window.localStorage.setItem("osrs_player_name", clean);
        this.callbacks.onCommand({ type: "set_name", name: clean });
      }
      nameInput.blur();
    });
  }

  private setActiveTab(tab: SidebarTab): void {
    this.activeTab = tab;
    (Object.keys(this.tabButtons) as SidebarTab[]).forEach((key) => {
      const isSelected = key === tab;
      this.tabButtons[key].classList.toggle("is-active", isSelected);
      this.tabButtons[key].setAttribute("aria-selected", String(isSelected));
      this.tabPanes[key].hidden = !isSelected;
    });

    if (this.lastSnapshot) {
      this.renderSnapshot(this.lastSnapshot);
    }
  }

  public setHoverLabel(label: string | null): void {
    if (!label) {
      this.hoverEl.style.display = "none";
      return;
    }
    this.hoverEl.style.display = "block";
    const match = label.match(/^(.*)\(Lvl (\d+)\)(.*)$/);
    if (match && this.lastSnapshot) {
      const playerCmb = computeCombatLevel(this.lastSnapshot.player.skills);
      const enemyCmb = Number(match[2]);
      const color = getThreatColor(playerCmb, enemyCmb);
      this.hoverEl.innerHTML = `${match[1]}<span style="color:${color};font-weight:700">(Lvl ${enemyCmb})</span>${match[3]}`;
      return;
    }
    this.hoverEl.textContent = label;
  }

  private updateChatFilterButtons(): void {
    this.root.querySelectorAll<HTMLButtonElement>("[data-chat-filter]").forEach((btn) => {
      const key = btn.dataset.chatFilter as "all" | "game" | "chat";
      btn.classList.toggle("is-active", key === this.chatFilter);
      if (key === "chat") {
        btn.textContent = this.unreadChatCount > 0 ? `Chat (${this.unreadChatCount})` : "Chat";
        btn.classList.toggle("has-unread", this.unreadChatCount > 0);
      }
    });
  }

  private renderChatLog(): void {
    this.chatLogEl.innerHTML = "";
    const filtered =
      this.chatFilter === "all"
        ? this.chatHistory
        : this.chatHistory.filter((evt) => (evt.channel ?? "game") === this.chatFilter);

    for (const evt of filtered) {
      const line = document.createElement("div");
      const channel = evt.channel ?? "game";
      line.className = evt.chatColor
        ? `chat-line chat-${evt.category} chat-channel-${channel} chat-color-${evt.chatColor}`
        : `chat-line chat-${evt.category} chat-channel-${channel}`;
      line.textContent = evt.message;
      this.chatLogEl.appendChild(line);
    }
    this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
  }

  public appendEvents(events: readonly GameEvent[]): void {
    const ignored = new Set(
      (this.lastSnapshot?.player.ignoreList ?? []).map((n) => n.toLowerCase())
    );
    let sawChat = false;
    for (const evt of events) {
      if (evt.speakerName && ignored.has(evt.speakerName.toLowerCase())) {
        continue;
      }
      this.chatHistory.push(evt);
      if ((evt.channel ?? "game") === "chat") {
        sawChat = true;
        if (this.chatFilter === "game") {
          this.unreadChatCount += 1;
        }
      }
    }

    if (this.chatHistory.length > 80) {
      this.chatHistory = this.chatHistory.slice(-80);
    }
    if (sawChat && this.chatFilter === "game") {
      this.updateChatFilterButtons();
    }
    this.renderChatLog();
  }

  public renderSnapshot(snapshot: GameSnapshot): void {
    this.lastSnapshot = snapshot;
    const p = snapshot.player;
    if (!this.hasShownWelcome) {
      this.hasShownWelcome = true;
      const welcomeName = p.name?.trim() || "Adventurer";
      this.appendEvents([
        {
          tick: snapshot.tick,
          category: "info",
          message: `Welcome to Banereach, ${welcomeName}`
        }
      ]);
    }
    const debugText = `Tick ${snapshot.tick} • Tile (${p.x}, ${p.z}) • ${p.action}`;
    this.debugPillEl.textContent = debugText;
    this.settingsDebugEl.textContent = debugText;
    this.hpPillEl.textContent = `HP ${p.currentHp} / ${p.skills.hitpoints.level}`;
    this.prayerPillEl.textContent = `Pry ${p.currentPrayer} / ${p.skills.prayer.level}`;
    this.prayerPillEl.classList.toggle("is-active", p.activePrayers.length > 0);
    const gearManaBonus = this.getEquippedManaBonus(snapshot);
    const maxMana = computeMaxMana(p.skills.magic.level, gearManaBonus);
    this.manaPillEl.textContent = p.magicUnlocked ? `Mp ${p.currentMana} / ${maxMana}` : "Mp Locked";
    this.manaPillEl.classList.toggle("is-active", p.magicUnlocked && p.selectedSpell !== null);
    this.manaPillEl.classList.toggle("is-locked", !p.magicUnlocked);
    this.coinsPillEl.textContent = `${p.coins.toLocaleString()} gp`;
    this.spellbookManaEl.textContent = p.magicUnlocked ? `Mp ${p.currentMana} / ${maxMana}` : "Locked";
    if (this.isPrayerPanelOpen) {
      this.renderPrayerPanel(snapshot);
    }
    if (this.activeTab === "spells") {
      this.renderSpellbookPanel(snapshot);
    }
    if (this.activeTab === "quests") {
      this.renderQuestsPanel(snapshot);
    }
    if (this.activeTab === "social") {
      this.renderSocialPanel(snapshot);
    }

    const usedSlots = p.inventory.filter((slot) => slot !== null).length;
    const bagCountEl = this.root.querySelector("#hud-bag-count");
    if (bagCountEl) {
      bagCountEl.textContent = `${usedSlots} / ${p.inventory.length}`;
    }

    this.renderStationPanel(snapshot);
    this.renderDialoguePanel(snapshot);
    this.renderTradePanel(snapshot);

    if (this.activeTab === "skills") {
      const totalLevel = SKILL_META.reduce((sum, s) => sum + p.skills[s.id].level, 0);
      const combatLevel = computeCombatLevel(p.skills);
      this.totalLevelEl.textContent = `Cmb ${combatLevel} • Total ${totalLevel}`;

      const skillTiles = SKILL_META.map(({ id, label }) => {
        const skill = p.skills[id];
        const currFloor = xpForLevel(skill.level);
        const nextFloor = skill.level < 99 ? xpForLevel(skill.level + 1) : skill.xp;
        const remaining = skill.level >= 99 ? 0 : Math.max(0, Math.ceil(nextFloor - skill.xp));
        const pct =
          skill.level >= 99
            ? 100
            : Math.max(0, Math.min(100, ((skill.xp - currFloor) / Math.max(1, nextFloor - currFloor)) * 100));
        const tooltip =
          skill.level >= 99
            ? `${label} Lvl 99 — ${Math.floor(skill.xp).toLocaleString()} XP (Max)`
            : `${label} Lvl ${skill.level} — ${Math.floor(skill.xp).toLocaleString()} / ${Math.floor(nextFloor).toLocaleString()} XP (${remaining.toLocaleString()} to next)`;

        return `
          <div class="skill-tile" title="${tooltip}" aria-label="${tooltip}">
            <div class="skill-tile-top">
              <span class="skill-icon">${SKILL_ICONS[id]}</span>
              <strong class="skill-level">${skill.level}</strong>
            </div>
            <div class="skill-bar" aria-hidden="true">
              <div class="skill-bar-fill" style="width:${pct.toFixed(1)}%"></div>
            </div>
          </div>
        `;
      }).join("");

      this.skillsEl.innerHTML = skillTiles;
      return;
    }

    if (this.activeTab === "equipment") {
      this.equipSlotsEl.innerHTML = "";
      let totalAtk = 0;
      let totalStr = 0;
      let totalRng = 0;
      let totalDef = 0;
      let bestChop = 0;
      let bestMine = 0;

      for (const slotKey of EQUIPMENT_SLOTS) {
        const equipped = p.equipment[slotKey];
        if (!equipped) continue;
        const def = ITEM_DEFS[equipped.itemId];
        totalAtk += def.stats?.attackBonus ?? 0;
        totalStr += def.stats?.strengthBonus ?? 0;
        totalRng += def.stats?.rangedBonus ?? 0;
        totalDef += def.stats?.defenceBonus ?? 0;
        bestChop = Math.max(bestChop, def.stats?.chopChanceBonus ?? 0);
        bestMine = Math.max(bestMine, def.stats?.miningChanceBonus ?? 0);
      }

      const wieldingTwoHanded =
        p.equipment.weapon !== null && Boolean(ITEM_DEFS[p.equipment.weapon.itemId].twoHanded);

      for (const cellSlot of EQUIP_PAPER_DOLL_ORDER) {
        if (cellSlot === null) {
          const spacer = document.createElement("div");
          spacer.className = "equip-grid-spacer";
          spacer.setAttribute("aria-hidden", "true");
          this.equipSlotsEl.appendChild(spacer);
          continue;
        }

        const equipped = p.equipment[cellSlot];
        const btn = document.createElement("button");
        btn.type = "button";

        if (equipped) {
          const def = ITEM_DEFS[equipped.itemId];
          btn.className = "equip-cell is-filled";
          const qtyBadge =
            equipped.quantity > 1 ? `<span class="inv-qty">${equipped.quantity}</span>` : "";
          const twoHandTag = def.twoHanded ? " [2H]" : "";
          btn.title = `${EQUIP_SLOT_LABELS[cellSlot]}: ${def.name}${twoHandTag} (Click to unequip)`;
          btn.setAttribute("aria-label", `${EQUIP_SLOT_LABELS[cellSlot]}: ${def.name}. Click to unequip.`);
          btn.innerHTML = `
            <span class="equip-cell-tag">${EQUIP_SLOT_LABELS[cellSlot]}</span>
            <span class="inv-icon">${renderItemIconSvg(equipped.itemId)}${qtyBadge}</span>
          `;
          btn.addEventListener("click", () => {
            this.callbacks.onCommand({ type: "unequip_item", slot: cellSlot });
          });
        } else {
          const isBlockedBy2H = cellSlot === "shield" && wieldingTwoHanded;
          btn.className = isBlockedBy2H ? "equip-cell is-occupied-2h" : "equip-cell";
          btn.title = isBlockedBy2H
            ? "Off-hand (occupied by two-handed weapon)"
            : `${EQUIP_SLOT_LABELS[cellSlot]} (empty)`;
          btn.innerHTML = `
            <span class="equip-cell-tag">${EQUIP_SLOT_LABELS[cellSlot]}</span>
            <span class="equip-cell-empty">${isBlockedBy2H ? "2H" : "—"}</span>
          `;
        }

        this.equipSlotsEl.appendChild(btn);
      }

      const totalMag = this.getEquippedMagicBonus(snapshot);
      const totalMana = this.getEquippedManaBonus(snapshot);
      this.equipStatsEl.innerHTML = `
        <div><span>Attack</span><strong>+${totalAtk}</strong></div>
        <div><span>Strength</span><strong>+${totalStr}</strong></div>
        <div><span>Ranged</span><strong>+${totalRng}</strong></div>
        <div><span>Magic</span><strong>+${totalMag}</strong></div>
        <div><span>Mana</span><strong>+${totalMana}</strong></div>
        <div><span>Defence</span><strong>+${totalDef}</strong></div>
        <div><span>Chop bonus</span><strong>+${Math.round(bestChop * 100)}%</strong></div>
        <div><span>Mine bonus</span><strong>+${Math.round(bestMine * 100)}%</strong></div>
      `;
      return;
    }

    if (this.activeTab === "tools") {
      this.toolBeltEl.innerHTML = "";

      const passiveSlots: readonly ToolBeltSlot[] = [
        "wood_axe",
        "pickaxe",
        "tinderbox",
        "fishing_rod"
      ];
      const actionSlots: readonly {
        readonly slot: ToolBeltSlot;
        readonly actionLabel: string;
        readonly actionTitle: string;
        readonly commandType:
          | "open_fletching"
          | "open_crafting"
          | "open_spells"
          | "withdraw_coins";
      }[] = [
        {
          slot: "knife",
          actionLabel: "Fletch",
          actionTitle: "Open Fletching & Woodcrafting",
          commandType: "open_fletching"
        },
        {
          slot: "needle",
          actionLabel: "Craft",
          actionTitle: "Open Crafting (Leather, Gems & Amulets)",
          commandType: "open_crafting"
        },
        {
          slot: "chisel",
          actionLabel: "Craft",
          actionTitle: "Open Crafting (Leather, Gems & Amulets)",
          commandType: "open_crafting"
        },
        {
          slot: "rune_pouch",
          actionLabel: "Spells",
          actionTitle: "Open Spellbook & Rune Pouch",
          commandType: "open_spells"
        },
        {
          slot: "coin_pouch",
          actionLabel: "Take",
          actionTitle: "Withdraw coins to Bag",
          commandType: "withdraw_coins"
        }
      ];

      // Compact 4-column icon row for passive gathering/utility tools.
      const iconRow = document.createElement("div");
      iconRow.className = "tool-icon-grid";
      for (const slotKey of passiveSlots) {
        const meta = TOOL_BELT_META[slotKey];
        const stored = p.toolBelt[slotKey];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = stored ? "tool-icon-tile is-filled" : "tool-icon-tile";

        if (stored) {
          const def = ITEM_DEFS[stored.itemId];
          const bonusParts: string[] = [];
          if (def.requiredLevel && def.requiredLevel > 1) {
            bonusParts.push(`Lvl ${def.requiredLevel}`);
          }
          if (def.stats?.chopChanceBonus) {
            bonusParts.push(`Chop +${Math.round(def.stats.chopChanceBonus * 100)}%`);
          }
          if (def.stats?.miningChanceBonus) {
            bonusParts.push(`Mine +${Math.round(def.stats.miningChanceBonus * 100)}%`);
          }
          const bonusText = bonusParts.length > 0 ? ` [${bonusParts.join(", ")}]` : "";
          btn.title = `${def.name}${bonusText} — ${def.description} (Click to move to bag)`;
          btn.setAttribute("aria-label", `${def.name}. Click to move to bag.`);
          btn.innerHTML = `<span class="inv-icon">${renderItemIconSvg(stored.itemId)}</span>`;
          btn.addEventListener("click", () => {
            this.callbacks.onCommand({ type: "retrieve_tool", slot: slotKey });
          });
        } else {
          btn.title = `${meta.label} slot (empty) — Click a ${meta.label.toLowerCase()} in your bag to store it here.`;
          btn.setAttribute("aria-label", `${meta.label} slot (empty)`);
          btn.innerHTML = `<span class="tool-icon-empty">${meta.label.split(" ")[0]}</span>`;
        }

        iconRow.appendChild(btn);
      }
      this.toolBeltEl.appendChild(iconRow);

      // Actionable tools grouped below with their action button inline.
      const actionList = document.createElement("div");
      actionList.className = "tool-action-list";
      for (const entry of actionSlots) {
        const meta = TOOL_BELT_META[entry.slot];
        const stored = p.toolBelt[entry.slot];
        const wrap = document.createElement("div");
        wrap.className = "tool-slot-row";

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = stored ? "tool-slot is-filled" : "tool-slot";

        if (stored) {
          const def = ITEM_DEFS[stored.itemId];
          let subText = meta.hint;
          if (entry.slot === "rune_pouch") {
            const totalRunes =
              (p.runePouch.air_rune ?? 0) +
              (p.runePouch.water_rune ?? 0) +
              (p.runePouch.earth_rune ?? 0) +
              (p.runePouch.fire_rune ?? 0);
            subText = `${totalRunes} runes stored`;
          } else if (entry.slot === "coin_pouch") {
            subText = `${p.coins.toLocaleString()} gp stored`;
          }
          btn.title = `${def.name} — ${def.description} (Click to move to bag)`;
          btn.innerHTML = `
            <span class="inv-icon">${renderItemIconSvg(stored.itemId)}</span>
            <span class="tool-slot-info">
              <strong>${def.name}</strong>
              <small>${subText}</small>
            </span>
          `;
          btn.addEventListener("click", () => {
            this.callbacks.onCommand({ type: "retrieve_tool", slot: entry.slot });
          });
        } else {
          btn.title = `${meta.label} slot (empty) — Click a ${meta.label.toLowerCase()} in your bag to store it here.`;
          btn.innerHTML = `
            <span class="tool-slot-empty-icon">—</span>
            <span class="tool-slot-info">
              <strong>${meta.label}</strong>
              <small>${meta.hint} (empty)</small>
            </span>
          `;
        }

        wrap.appendChild(btn);

        if (stored && (entry.commandType !== "withdraw_coins" || p.coins > 0)) {
          const actBtn = document.createElement("button");
          actBtn.type = "button";
          actBtn.className = "tool-action-btn";
          actBtn.textContent = entry.actionLabel;
          actBtn.title = entry.actionTitle;
          actBtn.addEventListener("click", () => {
            if (entry.commandType === "open_spells") {
              this.setActiveTab("spells");
            } else if (entry.commandType === "withdraw_coins") {
              this.callbacks.onCommand({ type: "withdraw_coins" });
            } else {
              this.callbacks.onCommand({ type: entry.commandType });
            }
          });
          wrap.appendChild(actBtn);
        }

        actionList.appendChild(wrap);
      }
      this.toolBeltEl.appendChild(actionList);
      return;
    }

    if (this.activeTab === "inventory") {
      this.inventoryEl.innerHTML = "";
      p.inventory.forEach((slot, index) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = slot ? "inv-slot is-filled" : "inv-slot";

        if (slot) {
          const def = ITEM_DEFS[slot.itemId];
          const statParts: string[] = [];
          if (def.twoHanded) {
            statParts.push("2H");
          }
          if (def.requiredLevel && def.requiredLevel > 1) {
            statParts.push(`Lvl ${def.requiredLevel}`);
          }
          if (def.stats?.attackBonus) statParts.push(`Atk +${def.stats.attackBonus}`);
          if (def.stats?.strengthBonus) statParts.push(`Str +${def.stats.strengthBonus}`);
          if (def.stats?.rangedBonus) statParts.push(`Rng +${def.stats.rangedBonus}`);
          if (def.stats?.magicBonus) statParts.push(`Mag +${def.stats.magicBonus}`);
          if (def.stats?.manaBonus) statParts.push(`Mp +${def.stats.manaBonus}`);
          if (def.stats?.defenceBonus) statParts.push(`Def +${def.stats.defenceBonus}`);
          if (def.stats?.chopChanceBonus) {
            statParts.push(`Chop +${Math.round(def.stats.chopChanceBonus * 100)}%`);
          }
          if (def.stats?.miningChanceBonus) {
            statParts.push(`Mine +${Math.round(def.stats.miningChanceBonus * 100)}%`);
          }
          const statText = statParts.length > 0 ? ` [${statParts.join(", ")}]` : "";
          const boneDef = getBoneDef(slot.itemId);
          const isSoftenable = slot.itemId === "clay" || slot.itemId === "cowhide";
          const isStorageOpen = p.activeStation === "chest";
          const isShopOpen = p.activeStation === "shop" && p.activeShopId !== null;
          const sellValue = isShopOpen ? getItemSellValue(slot.itemId, p.activeShopId!) : 0;
          const actionHint = isStorageOpen
            ? "Click: deposit into chest • Shift/Right-click: drop"
            : isShopOpen
              ? sellValue > 0
                ? `Click: sell (${sellValue} gp ea) • Shift/Right-click: drop`
                : "Cannot sell here • Shift/Right-click: drop"
              : def.healAmount
              ? "Click: eat • Shift/Right-click: drop"
              : boneDef
                ? `Click: bury (+${boneDef.xpReward} XP) • Shift/Right-click: drop`
                : isSoftenable
                  ? slot.itemId === "clay"
                    ? "Click: soften clay • Shift/Right-click: drop"
                    : "Click: tan into leather • Shift/Right-click: drop"
                  : def.category === "log"
                    ? "Click: light fire • Shift/Right-click: drop"
                    : def.category === "rune"
                      ? "Click: rune pouch • Shift/Right-click: drop"
                      : def.category === "coins"
                        ? "Click: coin pouch • Shift/Right-click: drop"
                        : def.toolBeltSlot
                        ? "Click: tool belt • Shift/Right-click: drop"
                        : def.equipSlot
                          ? "Click: equip • Shift/Right-click: drop"
                          : "Click: drop";
          cell.title = `${def.name}${statText} — ${def.description} (${actionHint})`;
          cell.setAttribute("aria-label", `${def.name}. ${actionHint}.`);

          const qtyBadge = slot.quantity > 1 ? `<span class="inv-qty">${slot.quantity}</span>` : "";
          cell.innerHTML = `<span class="inv-icon">${renderItemIconSvg(slot.itemId)}${qtyBadge}</span>`;

          cell.addEventListener("click", (evt) => {
            if (p.activeTrade) {
              this.callbacks.onCommand({
                type: "trade_add_item",
                slotIndex: index,
                quantity: evt.shiftKey ? 5 : 1
              });
            } else if (evt.shiftKey) {
              this.callbacks.onCommand({ type: "drop_item", slotIndex: index });
            } else if (isStorageOpen) {
              this.callbacks.onCommand({
                type: "deposit_item",
                target: "chest",
                slotIndex: index
              });
            } else if (isShopOpen && p.activeShopId) {
              this.callbacks.onCommand({
                type: "sell_item",
                shopId: p.activeShopId,
                slotIndex: index
              });
            } else if (def.healAmount) {
              this.callbacks.onCommand({ type: "eat_item", slotIndex: index });
            } else if (boneDef) {
              this.callbacks.onCommand({ type: "bury_bones", slotIndex: index });
            } else if (isSoftenable) {
              this.callbacks.onCommand({ type: "soften_clay", slotIndex: index });
            } else if (def.category === "log") {
              this.callbacks.onCommand({ type: "light_fire", slotIndex: index });
            } else if (def.category === "rune") {
              this.callbacks.onCommand({ type: "store_rune", slotIndex: index });
            } else if (def.category === "coins") {
              this.callbacks.onCommand({ type: "store_coins", slotIndex: index });
            } else if (def.toolBeltSlot) {
              this.callbacks.onCommand({ type: "store_tool", slotIndex: index });
            } else if (def.equipSlot) {
              this.callbacks.onCommand({ type: "equip_item", slotIndex: index });
            } else {
              this.callbacks.onCommand({ type: "drop_item", slotIndex: index });
            }
          });
          cell.addEventListener("contextmenu", (evt) => {
            evt.preventDefault();
            this.callbacks.onCommand({ type: "drop_item", slotIndex: index });
          });
        }
        this.inventoryEl.appendChild(cell);
      });
    }
  }

  private getEquippedManaBonus(snapshot: GameSnapshot): number {
    let total = 0;
    for (const slotKey of EQUIPMENT_SLOTS) {
      const slot = snapshot.player.equipment[slotKey];
      if (!slot) continue;
      total += ITEM_DEFS[slot.itemId].stats?.manaBonus ?? 0;
    }
    return total;
  }

  private getEquippedMagicBonus(snapshot: GameSnapshot): number {
    let total = 0;
    for (const slotKey of EQUIPMENT_SLOTS) {
      const slot = snapshot.player.equipment[slotKey];
      if (!slot) continue;
      total += ITEM_DEFS[slot.itemId].stats?.magicBonus ?? 0;
    }
    return total;
  }

  private renderTradePanel(snapshot: GameSnapshot): void {
    const trade = snapshot.player.activeTrade;
    if (!trade) {
      this.tradePanelEl.hidden = true;
      return;
    }

    this.tradePanelEl.hidden = false;
    this.tradeTitleEl.textContent = `Trading with ${trade.partnerName}`;

    const myItemsHtml =
      trade.myOffer.length === 0
        ? `<div class="trade-empty">Click items in your Bag to offer</div>`
        : trade.myOffer
            .map((entry) => {
              const name = ITEM_DEFS[entry.itemId]?.name ?? entry.itemId;
              return `<button class="trade-item" data-remove-item="${entry.itemId}" type="button" title="Click to remove">${name} ×${entry.quantity}</button>`;
            })
            .join("");

    const theirItemsHtml =
      trade.theirOffer.length === 0
        ? `<div class="trade-empty">Nothing offered yet</div>`
        : trade.theirOffer
            .map((entry) => {
              const name = ITEM_DEFS[entry.itemId]?.name ?? entry.itemId;
              return `<div class="trade-item is-readonly">${name} ×${entry.quantity}</div>`;
            })
            .join("");

    this.tradeBodyEl.innerHTML = `
      <div class="trade-cols">
        <div class="trade-col">
          <div class="trade-col-head">Your Offer ${trade.myAccepted ? '<span class="trade-acc">✓</span>' : ""}</div>
          <div class="trade-list">${myItemsHtml}</div>
          <form class="trade-coins-form" id="trade-coins-form">
            <label>Coins:</label>
            <input id="trade-coins-input" type="number" min="0" max="${snapshot.player.coins}" value="${trade.myCoins}" />
            <button type="submit">Set</button>
          </form>
        </div>
        <div class="trade-col">
          <div class="trade-col-head">${trade.partnerName} ${trade.theirAccepted ? '<span class="trade-acc">✓</span>' : ""}</div>
          <div class="trade-list">${theirItemsHtml}</div>
          <div class="trade-their-coins">Coins: <strong>${trade.theirCoins.toLocaleString()} gp</strong></div>
        </div>
      </div>
      <div class="trade-actions">
        <button class="trade-btn-accept" id="btn-trade-accept" type="button">${trade.myAccepted ? "Waiting for partner..." : "Accept Trade"}</button>
        <button class="trade-btn-cancel" id="btn-trade-cancel" type="button">Decline</button>
      </div>
    `;

    this.tradeBodyEl.querySelectorAll<HTMLButtonElement>("[data-remove-item]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const itemId = btn.dataset.removeItem as ItemId;
        this.callbacks.onCommand({ type: "trade_remove_item", itemId });
      });
    });

    const form = this.tradeBodyEl.querySelector("#trade-coins-form") as HTMLFormElement | null;
    const input = this.tradeBodyEl.querySelector("#trade-coins-input") as HTMLInputElement | null;
    form?.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const amount = Number(input?.value ?? 0);
      this.callbacks.onCommand({ type: "trade_set_coins", amount });
    });

    this.tradeBodyEl.querySelector("#btn-trade-accept")?.addEventListener("click", () => {
      this.callbacks.onCommand({ type: "trade_accept" });
    });
    this.tradeBodyEl.querySelector("#btn-trade-cancel")?.addEventListener("click", () => {
      this.callbacks.onCommand({ type: "trade_cancel" });
    });
  }

  private renderDialoguePanel(snapshot: GameSnapshot): void {
    const dlg = snapshot.player.activeDialogue;
    if (!dlg) {
      this.dialoguePanelEl.hidden = true;
      return;
    }

    this.dialoguePanelEl.hidden = false;
    this.dialogueSpeakerEl.textContent = dlg.speakerName;
    this.dialogueTextEl.textContent = dlg.text;
    this.dialogueOptionsEl.innerHTML = "";

    for (const opt of dlg.options) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        opt.action === "accept_quest" || opt.action === "complete_quest"
          ? "hud-dialogue-btn is-primary"
          : "hud-dialogue-btn";
      btn.textContent = opt.label;
      btn.addEventListener("click", () => {
        this.callbacks.onCommand({ type: "dialogue_choice", optionId: opt.id });
      });
      this.dialogueOptionsEl.appendChild(btn);
    }
  }

  private renderQuestsPanel(snapshot: GameSnapshot): void {
    const p = snapshot.player;
    let completedCount = 0;
    const countBagItem = (itemId: ItemId): number =>
      p.inventory.reduce((sum, s) => (s && s.itemId === itemId ? sum + s.quantity : sum), 0);

    this.questsEl.innerHTML = "";
    const bounty = p.activeBounty;
    const streak = p.bountyStreak ?? 0;
    const bountyCard = document.createElement("div");
    bountyCard.className =
      bounty && bounty.killed >= bounty.required ? "quest-card hud-bounty-card is-ready" : "quest-card hud-bounty-card";
    if (!bounty) {
      bountyCard.innerHTML = `
        <div class="quest-card-header">
          <span class="quest-name">Bounty Contract</span>
          <span class="quest-status">${streak > 0 ? `Streak ${streak}` : "Repeatable"}</span>
        </div>
        <div class="quest-summary">Speak with any Guard to take a hunting bounty for coins &amp; combat XP.</div>
      `;
    } else {
      const done = bounty.killed >= bounty.required;
      bountyCard.innerHTML = `
        <div class="quest-card-header">
          <span class="quest-name">Bounty: ${bounty.targetName}</span>
          <span class="quest-status">${done ? "Turn In" : `${bounty.killed} / ${bounty.required}`}</span>
        </div>
        <div class="quest-summary">${bounty.regionHint} &bull; Reward: ${bounty.coinReward} gp, ${bounty.xpReward} XP${streak > 0 ? ` (Streak ${streak})` : ""}</div>
      `;
    }
    this.questsEl.appendChild(bountyCard);

    for (const id of QUEST_IDS) {
      const def = QUEST_DEFS[id];
      const state = getQuestState(p.quests, id);
      if (state.status === "completed") {
        completedCount += 1;
      }

      const card = document.createElement("div");
      card.className = `quest-card quest-${state.status}`;

      const statusLabel =
        state.status === "completed"
          ? "Complete"
          : state.status === "in_progress"
            ? "Active"
            : "Not Started";

      const titleHtml = `${def.name} <span class="quest-diff">(${def.difficulty})</span>`;
      if (state.status === "not_started") {
        card.innerHTML = `
          <div class="quest-header">
            <span class="quest-title">${titleHtml}</span>
            <span class="quest-badge">${statusLabel}</span>
          </div>
          <div class="quest-meta">Not started yet.</div>
        `;
      } else if (state.status === "completed") {
        card.innerHTML = `
          <div class="quest-header">
            <span class="quest-title">${titleHtml}</span>
            <span class="quest-badge">${statusLabel}</span>
          </div>
          <div class="quest-meta">${def.giverName} &bull; ${def.region}</div>
        `;
      } else {
        const objectivesHtml = def.objectives
          .map((obj) => {
            const current =
              obj.kind === "deliver" && obj.itemId
                ? Math.min(obj.target, countBagItem(obj.itemId))
                : Math.min(obj.target, state.progress[obj.id] ?? 0);
            const doneClass = current >= obj.target ? " is-done" : "";
            return `<div class="quest-obj${doneClass}">${obj.label} <span>${current}/${obj.target}</span></div>`;
          })
          .join("");

        card.innerHTML = `
          <div class="quest-header">
            <span class="quest-title">${titleHtml}</span>
            <span class="quest-badge">${statusLabel}</span>
          </div>
          <div class="quest-meta">${def.giverName} &bull; ${def.region}</div>
          <div class="quest-objectives">${objectivesHtml}</div>
          <div class="quest-reward">Reward: ${def.rewardSummary}</div>
        `;
      }
      this.questsEl.appendChild(card);
    }

    this.questsMetaEl.textContent = `${completedCount} / ${QUEST_IDS.length}`;
  }

  private renderSpellbookPanel(snapshot: GameSnapshot): void {
    const p = snapshot.player;
    this.spellbookBodyEl.innerHTML = "";

    if (!p.magicUnlocked) {
      const locked = document.createElement("div");
      locked.className = "spellbook-locked";
      locked.innerHTML = `
        <strong>Magic Locked</strong>
        <p>Speak with <em>Mage Alaric</em> at the Arcane Emporium in Highplane to receive a starter staff &amp; runes.</p>
      `;
      this.spellbookBodyEl.appendChild(locked);
      return;
    }

    const infiniteRune = p.equipment.weapon
      ? STAFF_INFINITE_RUNES[p.equipment.weapon.itemId] ?? null
      : null;

    const pouchHeader = document.createElement("div");
    pouchHeader.className = "spellbook-pouch-label";
    pouchHeader.textContent = "Rune Pouch (click to withdraw)";
    this.spellbookBodyEl.appendChild(pouchHeader);

    const runeCounts = document.createElement("div");
    runeCounts.className = "spellbook-runes";
    for (const [runeId, label] of [
      ["air_rune", "Air"],
      ["water_rune", "Water"],
      ["earth_rune", "Earth"],
      ["fire_rune", "Fire"]
    ] as const) {
      const inPouch = p.runePouch[runeId] ?? 0;
      const inBag = this.countInInventory(snapshot, runeId);
      const total = inPouch + inBag;
      const isInf = infiniteRune === runeId;
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = isInf ? "rune-chip is-infinite" : "rune-chip";
      chip.disabled = inPouch <= 0;
      chip.textContent = isInf ? `${label}: ∞` : `${label}: ${total}`;
      chip.title = isInf
        ? `${label} runes provided infinitely by your staff (Pouch: ${inPouch}, Bag: ${inBag})`
        : inPouch > 0
          ? `Pouch: ${inPouch} • Bag: ${inBag} — Click to withdraw pouch stack`
          : `Pouch: 0 • Bag: ${inBag} — Click runes in Bag to store here`;
      chip.addEventListener("click", () => {
        if (inPouch > 0) {
          this.callbacks.onCommand({ type: "withdraw_rune", runeId });
        }
      });
      runeCounts.appendChild(chip);
    }
    this.spellbookBodyEl.appendChild(runeCounts);

    const list = document.createElement("div");
    list.className = "spellbook-list";

    for (const spell of SPELL_DEFS) {
      const unlocked = p.skills.magic.level >= spell.requiredLevel;
      const isSelected = p.selectedSpell === spell.id;
      const onCooldown =
        spell.id === "home_teleport" && snapshot.tick < p.homeTeleportReadyTick;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `spell-btn${isSelected ? " is-active" : ""}${unlocked ? "" : " is-locked"}`;
      btn.disabled = !unlocked;

      const runeSummary =
        spell.runes.length === 0
          ? "Free"
          : spell.runes
              .map((r) => {
                const name = r.runeId.replace("_rune", "");
                return infiniteRune === r.runeId ? `∞ ${name}` : `${r.quantity} ${name}`;
              })
              .join(", ");

      let metaLine = `Lvl ${spell.requiredLevel}`;
      if (spell.tier === "utility") {
        if (onCooldown) {
          const secs = Math.ceil(
            ((p.homeTeleportReadyTick - snapshot.tick) * snapshot.tickMs) / 1000
          );
          metaLine = `Cooldown ${secs}s`;
        } else if (spell.id === "home_teleport") {
          metaLine = `Utility • Free`;
        } else if (unlocked) {
          metaLine = `${spell.manaCost} Mp • ${runeSummary}`;
        } else {
          metaLine = `Requires Magic Lvl ${spell.requiredLevel}`;
        }
      } else if (unlocked) {
        metaLine = `${spell.manaCost} Mp • ${runeSummary} • Max ${spell.maxHit}`;
      } else {
        metaLine = `Requires Magic Lvl ${spell.requiredLevel}`;
      }

      btn.innerHTML = `
        <span class="spell-dot" style="background:${spell.color}"></span>
        <span class="spell-btn-text">
          <strong>${spell.name}</strong>
          <small>${metaLine}</small>
        </span>
      `;

      btn.addEventListener("click", () => {
        if (spell.tier === "utility") {
          this.callbacks.onCommand({ type: "cast_utility_spell", spellId: spell.id });
        } else {
          this.callbacks.onCommand({ type: "select_spell", spellId: spell.id });
        }
      });

      list.appendChild(btn);
    }

    this.spellbookBodyEl.appendChild(list);
  }

  private renderPrayerPanel(snapshot: GameSnapshot): void {
    const p = snapshot.player;
    this.prayerBodyEl.innerHTML = "";
    for (const def of PRAYER_DEFS) {
      const unlocked = p.skills.prayer.level >= def.requiredLevel;
      const active = p.activePrayers.includes(def.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `prayer-btn${active ? " is-active" : ""}${unlocked ? "" : " is-locked"}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <strong>${def.name}</strong>
        <small>${unlocked ? def.description : `Requires Prayer Lvl ${def.requiredLevel}`}</small>
      `;
      btn.addEventListener("click", () => {
        this.callbacks.onCommand({ type: "toggle_prayer", prayerId: def.id });
      });
      this.prayerBodyEl.appendChild(btn);
    }
  }

  private countInInventory(snapshot: GameSnapshot, itemId: ItemId): number {
    let total = 0;
    for (const slot of snapshot.player.inventory) {
      if (slot && slot.itemId === itemId) {
        total += slot.quantity;
      }
    }
    return total;
  }

  private renderStationPanel(snapshot: GameSnapshot): void {
    const p = snapshot.player;
    if (!p.activeStation) {
      this.stationPanelEl.hidden = true;
      return;
    }

    this.stationPanelEl.hidden = false;
    this.stationBodyEl.innerHTML = "";

    if (p.activeStation === "shop" && p.activeShopId) {
      const shop = SHOPS[p.activeShopId];
      this.stationTitleEl.textContent = `${shop.name} (${p.coins.toLocaleString()} gp)`;

      const hint = document.createElement("div");
      hint.className = "shop-subtitle";
      hint.textContent = `${shop.subtitle} • Click to buy (Shift: ×5) • Click Bag to sell`;
      this.stationBodyEl.appendChild(hint);

      const grid = document.createElement("div");
      grid.className = "shop-grid";
      for (const item of shop.items) {
        const def = ITEM_DEFS[item.itemId];
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = p.coins >= item.buyPrice ? "shop-slot" : "shop-slot is-expensive";
        cell.title = `${def.name} — Buy: ${item.buyPrice} gp (Shift: ×5)`;
        cell.disabled = p.coins < item.buyPrice;
        cell.innerHTML = `
          <span class="inv-icon">${renderItemIconSvg(item.itemId)}</span>
          <span class="shop-price">${item.buyPrice} gp</span>
        `;
        cell.addEventListener("click", (evt) => {
          this.callbacks.onCommand({
            type: "buy_item",
            shopId: shop.id,
            itemId: item.itemId,
            quantity: evt.shiftKey ? 5 : 1
          });
        });
        grid.appendChild(cell);
      }
      this.stationBodyEl.appendChild(grid);
      return;
    }

    if (p.activeStation === "chest" || p.activeStation === "bank") {
      const target = p.activeStation;
      const store = target === "chest" ? p.chest : p.bank;
      const maxSlots =
        target === "chest" ? p.chestCount * CHEST_SLOTS_PER_CHEST : BANK_MAX_SLOTS;
      const entries = Object.entries(store).filter(
        (pair): pair is [ItemId, number] => typeof pair[1] === "number" && pair[1] > 0
      );

      this.stationTitleEl.textContent =
        target === "chest"
          ? `Personal Chest (${entries.length} / ${maxSlots})`
          : `Bank (${entries.length} / ${maxSlots})`;

      if (target === "bank" && !p.bankUnlocked) {
        const locked = document.createElement("div");
        locked.className = "storage-locked-banner";
        locked.innerHTML = `
          <strong>Bank Vault Locked</strong>
          <p>Unlock ${BANK_MAX_SLOTS} stackable vault slots for <strong>${BANK_UNLOCK_COST} gp</strong>. You have <strong>${p.coins.toLocaleString()} gp</strong> in your coin pouch.</p>
        `;
        const unlockBtn = document.createElement("button");
        unlockBtn.type = "button";
        unlockBtn.className = "station-btn";
        unlockBtn.textContent = `Unlock Bank (${BANK_UNLOCK_COST} gp)`;
        unlockBtn.disabled = p.coins < BANK_UNLOCK_COST;
        unlockBtn.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "unlock_bank" });
        });
        locked.appendChild(unlockBtn);
        this.stationBodyEl.appendChild(locked);
        return;
      }

      const controls = document.createElement("div");
      controls.className = "storage-controls";
      const hint = document.createElement("span");
      hint.className = "storage-hint";
      hint.textContent = "Click Bag to deposit • Click item to withdraw (Shift: all)";
      const depositAllBtn = document.createElement("button");
      depositAllBtn.type = "button";
      depositAllBtn.className = "station-btn";
      depositAllBtn.textContent = "Deposit All";
      depositAllBtn.addEventListener("click", () => {
        this.callbacks.onCommand({ type: "deposit_all", target });
      });
      controls.append(hint, depositAllBtn);
      if (target === "chest") {
        const nextCost = EXTRA_CHEST_BASE_COST * p.chestCount;
        const buyChestBtn = document.createElement("button");
        buyChestBtn.type = "button";
        buyChestBtn.className = "station-btn";
        buyChestBtn.textContent = `+ Chest (${nextCost} gp)`;
        buyChestBtn.title = `Buy an extra personal chest (+${CHEST_SLOTS_PER_CHEST} slots) for ${nextCost} gp`;
        buyChestBtn.disabled = p.coins < nextCost;
        buyChestBtn.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "buy_chest" });
        });
        controls.appendChild(buyChestBtn);
      }
      this.stationBodyEl.appendChild(controls);

      const grid = document.createElement("div");
      grid.className = "storage-grid";
      for (let i = 0; i < Math.max(entries.length, target === "chest" ? maxSlots : 16); i++) {
        const entry = entries[i];
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = entry ? "storage-slot is-filled" : "storage-slot";
        if (entry) {
          const [itemId, qty] = entry;
          const def = ITEM_DEFS[itemId];
          cell.title = `${def.name} ×${qty} (Click: withdraw 1 • Shift-click: withdraw all)`;
          cell.innerHTML = `<span class="inv-icon">${renderItemIconSvg(itemId)}<span class="inv-qty">${qty}</span></span>`;
          cell.addEventListener("click", (evt) => {
            this.callbacks.onCommand({
              type: "withdraw_item",
              target,
              itemId,
              quantity: evt.shiftKey ? qty : 1
            });
          });
        } else {
          cell.disabled = true;
        }
        grid.appendChild(cell);
      }
      this.stationBodyEl.appendChild(grid);
      return;
    }

    if (p.activeStation === "furnace") {
      this.stationTitleEl.textContent = `Furnace • Fuel: ${p.furnaceFuel}`;

      const fuelSection = document.createElement("div");
      fuelSection.className = "station-fuel-row";
      const fuelLabel = document.createElement("span");
      fuelLabel.className = "station-subhead";
      fuelLabel.textContent = "Add fuel (logs / coal):";
      fuelSection.appendChild(fuelLabel);

      let addedFuelBtn = false;
      p.inventory.forEach((slot, slotIndex) => {
        if (!slot) return;
        const val = FUEL_VALUES[slot.itemId];
        if (!val) return;
        addedFuelBtn = true;
        const def = ITEM_DEFS[slot.itemId];
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "station-fuel-btn";
        btn.innerHTML = `<span class="mini-icon">${renderItemIconSvg(slot.itemId)}</span><span>${def.name} (+${val})</span>`;
        btn.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "add_fuel", slotIndex });
        });
        fuelSection.appendChild(btn);
      });

      if (!addedFuelBtn) {
        const empty = document.createElement("span");
        empty.className = "station-empty";
        empty.textContent = "No logs or coal in bag.";
        fuelSection.appendChild(empty);
      }

      this.stationBodyEl.appendChild(fuelSection);

      const list = document.createElement("div");
      list.className = "station-recipe-list";
      for (const recipe of [...SMELTING_RECIPES, ...PRECIOUS_SMELTING_RECIPES]) {
        const hasLevel = p.skills.smithing.level >= recipe.requiredLevel;
        const hasFuel = p.furnaceFuel >= recipe.fuelCost;
        const hasIngredients = recipe.ingredients.every(
          (ing) => this.countInInventory(snapshot, ing.itemId) >= ing.quantity
        );
        const canSmelt = hasLevel && hasFuel && hasIngredients;
        const ingText = recipe.ingredients
          .map((i) => `${i.quantity}× ${ITEM_DEFS[i.itemId].name.replace(" ore", "")}`)
          .join(" + ");

        const row = document.createElement("div");
        row.className = canSmelt ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.barId)}</span>
          <div class="station-recipe-info">
            <strong>${recipe.name} <small>Lvl ${recipe.requiredLevel}</small></strong>
            <span>${ingText} • ${recipe.fuelCost} fuel</span>
          </div>
          <button type="button" ${canSmelt ? "" : "disabled"}>Smelt</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "smelt_bar", barId: recipe.barId });
        });
        list.appendChild(row);
      }
      this.stationBodyEl.appendChild(list);

      // Fire unfired pottery in the same furnace.
      const fireHead = document.createElement("div");
      fireHead.className = "station-subhead";
      fireHead.textContent = "Fire Pottery:";
      fireHead.style.marginTop = "8px";
      this.stationBodyEl.appendChild(fireHead);

      const fireList = document.createElement("div");
      fireList.className = "station-recipe-list";
      for (const pot of POTTERY_RECIPES) {
        const haveUnfired = this.countInInventory(snapshot, pot.unfiredItemId);
        const canFire =
          p.skills.crafting.level >= pot.requiredLevel &&
          p.furnaceFuel >= pot.fuelCost &&
          haveUnfired > 0;
        const row = document.createElement("div");
        row.className = canFire ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(pot.firedItemId)}</span>
          <div class="station-recipe-info">
            <strong>${pot.label} <small>Lvl ${pot.requiredLevel} Crafting</small></strong>
            <span>Unfired: ${haveUnfired} • ${pot.fuelCost} fuel</span>
          </div>
          <button type="button" ${canFire ? "" : "disabled"}>Fire</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "fire_pottery", unfiredItemId: pot.unfiredItemId });
        });
        fireList.appendChild(row);
      }
      this.stationBodyEl.appendChild(fireList);
      return;
    }

    if (p.activeStation === "potter_wheel") {
      const clayCount = this.countInInventory(snapshot, "soft_clay");
      this.stationTitleEl.textContent = `Potter's Wheel • Soft clay: ${clayCount}`;
      const list = document.createElement("div");
      list.className = "station-recipe-list";
      for (const pot of POTTERY_RECIPES) {
        const canShape = p.skills.crafting.level >= pot.requiredLevel && clayCount > 0;
        const row = document.createElement("div");
        row.className = canShape ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(pot.unfiredItemId)}</span>
          <div class="station-recipe-info">
            <strong>Unfired ${pot.label.toLowerCase()} <small>Lvl ${pot.requiredLevel}</small></strong>
            <span>${pot.cookingUse}</span>
          </div>
          <button type="button" ${canShape ? "" : "disabled"}>Shape</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "shape_pottery", unfiredItemId: pot.unfiredItemId });
        });
        list.appendChild(row);
      }
      this.stationBodyEl.appendChild(list);
      return;
    }

    if (p.activeStation === "crafting") {
      this.stationTitleEl.textContent = "Crafting • Leather, Gems & Amulets";
      const list = document.createElement("div");
      list.className = "station-recipe-list";
      for (const recipe of CRAFTING_RECIPES) {
        const outDef = ITEM_DEFS[recipe.outputItemId];
        const hasLevel = p.skills.crafting.level >= recipe.requiredLevel;
        const hasIngredients = recipe.ingredients.every(
          (i) => this.countInInventory(snapshot, i.itemId) >= i.quantity
        );
        const canCraft = hasLevel && hasIngredients;
        const ingText = recipe.ingredients
          .map((i) => `${i.quantity}× ${ITEM_DEFS[i.itemId].name}`)
          .join(" + ");
        const row = document.createElement("div");
        row.className = canCraft ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.outputItemId)}</span>
          <div class="station-recipe-info">
            <strong>${outDef.name} <small>Lvl ${recipe.requiredLevel}</small></strong>
            <span>${ingText}</span>
          </div>
          <button type="button" ${canCraft ? "" : "disabled"}>Craft</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "craft_item", itemId: recipe.outputItemId });
        });
        list.appendChild(row);
      }
      this.stationBodyEl.appendChild(list);
      return;
    }

    if (p.activeStation === "cooking") {
      this.stationTitleEl.textContent = "Campfire • Cooking";
      const list = document.createElement("div");
      list.className = "station-recipe-list";
      for (const recipe of COOKING_RECIPES) {
        const rawDef = ITEM_DEFS[recipe.rawItemId];
        const cookedDef = ITEM_DEFS[recipe.cookedItemId];
        const rawCount = this.countInInventory(snapshot, recipe.rawItemId);
        const hasLevel = p.skills.cooking.level >= recipe.requiredLevel;
        const canCook = hasLevel && rawCount > 0;

        const row = document.createElement("div");
        row.className = canCook ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.cookedItemId)}</span>
          <div class="station-recipe-info">
            <strong>${cookedDef.name} <small>Lvl ${recipe.requiredLevel} • +${recipe.healAmount} HP</small></strong>
            <span>${rawDef.name} (have ${rawCount})</span>
          </div>
          <button type="button" ${canCook ? "" : "disabled"}>Cook</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "cook_item", rawItemId: recipe.rawItemId });
        });
        list.appendChild(row);
      }
      this.stationBodyEl.appendChild(list);

      const dishHead = document.createElement("div");
      dishHead.className = "station-subhead";
      dishHead.textContent = "Pottery Dishes (returns vessel):";
      dishHead.style.marginTop = "8px";
      this.stationBodyEl.appendChild(dishHead);

      const dishList = document.createElement("div");
      dishList.className = "station-recipe-list";
      for (const recipe of POTTERY_COOKING_RECIPES) {
        const outDef = ITEM_DEFS[recipe.outputItemId];
        const rawCount = this.countInInventory(snapshot, recipe.rawItemId);
        const vesselCount = this.countInInventory(snapshot, recipe.containerItemId);
        const canCook =
          p.skills.cooking.level >= recipe.requiredLevel && rawCount > 0 && vesselCount > 0;
        const row = document.createElement("div");
        row.className = canCook ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.outputItemId)}</span>
          <div class="station-recipe-info">
            <strong>${outDef.name} <small>Lvl ${recipe.requiredLevel} • +${recipe.healAmount} HP</small></strong>
            <span>${ITEM_DEFS[recipe.rawItemId].name} (${rawCount}) + ${ITEM_DEFS[recipe.containerItemId].name} (${vesselCount})</span>
          </div>
          <button type="button" ${canCook ? "" : "disabled"}>Cook</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "cook_dish", outputItemId: recipe.outputItemId });
        });
        dishList.appendChild(row);
      }
      this.stationBodyEl.appendChild(dishList);

      const bakeHead = document.createElement("div");
      bakeHead.className = "station-subhead";
      bakeHead.textContent = "Baking (Flour):";
      bakeHead.style.marginTop = "8px";
      this.stationBodyEl.appendChild(bakeHead);

      const bakeList = document.createElement("div");
      bakeList.className = "station-recipe-list";
      for (const recipe of BAKING_RECIPES) {
        const outDef = ITEM_DEFS[recipe.outputItemId];
        const hasAll = recipe.ingredients.every(
          (ing) => this.countInInventory(snapshot, ing.itemId) >= ing.quantity
        );
        const canBake = p.skills.cooking.level >= recipe.requiredLevel && hasAll;
        const ingText = recipe.ingredients
          .map((ing) => `${ITEM_DEFS[ing.itemId].name} (${this.countInInventory(snapshot, ing.itemId)}/${ing.quantity})`)
          .join(" + ");
        const returnsNote = outDef.returnsItemId ? " • returns dish" : "";

        const row = document.createElement("div");
        row.className = canBake ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.outputItemId)}</span>
          <div class="station-recipe-info">
            <strong>${outDef.name} <small>Lvl ${recipe.requiredLevel} • +${recipe.healAmount} HP${returnsNote}</small></strong>
            <span>${ingText}</span>
          </div>
          <button type="button" ${canBake ? "" : "disabled"}>Bake</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({ type: "bake_item", outputItemId: recipe.outputItemId });
        });
        bakeList.appendChild(row);
      }
      this.stationBodyEl.appendChild(bakeList);
      return;
    }

    if (p.activeStation === "fletching") {
      this.stationTitleEl.textContent = "Fletching & Woodcrafting";

      const woodBar = document.createElement("div");
      woodBar.className = "station-tier-tabs";
      for (const wood of WOOD_TIERS) {
        const wBtn = document.createElement("button");
        wBtn.type = "button";
        wBtn.className =
          wood.id === this.selectedFletchWood ? "station-tier-btn is-active" : "station-tier-btn";
        wBtn.textContent = wood.label;
        wBtn.addEventListener("click", () => {
          this.selectedFletchWood = wood.id;
          this.renderStationPanel(snapshot);
        });
        woodBar.appendChild(wBtn);
      }
      this.stationBodyEl.appendChild(woodBar);

      const woodList = document.createElement("div");
      woodList.className = "station-recipe-list";
      const woodRecipes = WOODCRAFT_RECIPES.filter((r) => r.wood === this.selectedFletchWood);
      for (const recipe of woodRecipes) {
        const outDef = ITEM_DEFS[recipe.outputItemId];
        const logCount = this.countInInventory(snapshot, recipe.logItemId);
        const hasLevel = p.skills.fletching.level >= recipe.requiredLevel;
        const hasLogs = logCount >= recipe.logCost;
        const canCraft = hasLevel && hasLogs;
        const outLabel = recipe.outputQuantity > 1 ? `${recipe.outputQuantity}× ${outDef.name}` : outDef.name;

        const row = document.createElement("div");
        row.className = canCraft ? "station-recipe" : "station-recipe is-locked";
        row.innerHTML = `
          <span class="mini-icon">${renderItemIconSvg(recipe.outputItemId)}</span>
          <div class="station-recipe-info">
            <strong>${outLabel} <small>Lvl ${recipe.requiredLevel}</small></strong>
            <span>${recipe.logCost}× ${ITEM_DEFS[recipe.logItemId].name} (have ${logCount})</span>
          </div>
          <button type="button" ${canCraft ? "" : "disabled"}>Carve</button>
        `;
        row.querySelector("button")!.addEventListener("click", () => {
          this.callbacks.onCommand({
            type: "fletch_item",
            recipeKind: recipe.kind,
            wood: recipe.wood
          });
        });
        woodList.appendChild(row);
      }
      this.stationBodyEl.appendChild(woodList);

      const arrowHead = document.createElement("div");
      arrowHead.className = "station-subhead";
      arrowHead.textContent = "Arrow tips (metal):";
      this.stationBodyEl.appendChild(arrowHead);

      const metalBar = document.createElement("div");
      metalBar.className = "station-tier-tabs";
      for (const metal of METAL_TIERS) {
        const mBtn = document.createElement("button");
        mBtn.type = "button";
        mBtn.className =
          metal.id === this.selectedArrowMetal ? "station-tier-btn is-active" : "station-tier-btn";
        mBtn.textContent = metal.id === "dwarven_steel" ? "Dwarven" : metal.label;
        mBtn.addEventListener("click", () => {
          this.selectedArrowMetal = metal.id;
          this.renderStationPanel(snapshot);
        });
        metalBar.appendChild(mBtn);
      }
      this.stationBodyEl.appendChild(metalBar);

      const info = getArrowAssemblyInfo(this.selectedFletchWood, this.selectedArrowMetal);
      const shafts = this.countInInventory(snapshot, info.shaftItemId);
      const tips = this.countInInventory(snapshot, info.tipsItemId);
      const batch = Math.min(info.maxBatch, shafts, tips);
      const canArrow = p.skills.fletching.level >= info.requiredLevel && batch > 0;
      const arrowRow = document.createElement("div");
      arrowRow.className = canArrow ? "station-recipe" : "station-recipe is-locked";
      arrowRow.innerHTML = `
        <span class="mini-icon">${renderItemIconSvg(info.outputItemId)}</span>
        <div class="station-recipe-info">
          <strong>${ITEM_DEFS[info.outputItemId].name} <small>Lvl ${info.requiredLevel}</small></strong>
          <span>Shafts: ${shafts} • Tips: ${tips} (makes up to ${info.maxBatch})</span>
        </div>
        <button type="button" ${canArrow ? "" : "disabled"}>Attach</button>
      `;
      arrowRow.querySelector("button")!.addEventListener("click", () => {
        this.callbacks.onCommand({
          type: "fletch_item",
          recipeKind: "arrow",
          wood: info.wood,
          metal: info.metal
        });
      });
      this.stationBodyEl.appendChild(arrowRow);
      return;
    }

    // Anvil forging panel.
    this.stationTitleEl.textContent = "Anvil • Forge Equipment";
    const tierBar = document.createElement("div");
    tierBar.className = "station-tier-tabs";
    for (const metal of METAL_TIERS) {
      const tBtn = document.createElement("button");
      tBtn.type = "button";
      tBtn.className =
        metal.id === this.selectedAnvilMaterial ? "station-tier-btn is-active" : "station-tier-btn";
      tBtn.textContent = metal.id === "dwarven_steel" ? "Dwarven" : metal.label;
      tBtn.addEventListener("click", () => {
        this.selectedAnvilMaterial = metal.id;
        this.renderStationPanel(snapshot);
      });
      tierBar.appendChild(tBtn);
    }
    this.stationBodyEl.appendChild(tierBar);

    const list = document.createElement("div");
    list.className = "station-recipe-list";
    const tierRecipes = FORGING_RECIPES.filter((r) => r.material === this.selectedAnvilMaterial);
    for (const recipe of tierRecipes) {
      const outDef = ITEM_DEFS[recipe.outputItemId];
      const barCount = this.countInInventory(snapshot, recipe.barId);
      const hasLevel = p.skills.smithing.level >= recipe.requiredLevel;
      const hasBars = barCount >= recipe.barCost;
      const canForge = hasLevel && hasBars;
      const outLabel = recipe.outputQuantity > 1 ? `${recipe.outputQuantity}× ${outDef.name}` : outDef.name;

      const row = document.createElement("div");
      row.className = canForge ? "station-recipe" : "station-recipe is-locked";
      row.innerHTML = `
        <span class="mini-icon">${renderItemIconSvg(recipe.outputItemId)}</span>
        <div class="station-recipe-info">
          <strong>${outLabel} <small>Lvl ${recipe.requiredLevel}</small></strong>
          <span>${recipe.barCost}× ${ITEM_DEFS[recipe.barId].name} (have ${barCount})</span>
        </div>
        <button type="button" ${canForge ? "" : "disabled"}>Forge</button>
      `;
      row.querySelector("button")!.addEventListener("click", () => {
        this.callbacks.onCommand({ type: "forge_item", itemId: recipe.outputItemId });
      });
      list.appendChild(row);
    }
    this.stationBodyEl.appendChild(list);
  }

  public openPlayerContextMenu(target: {
    readonly playerId: string;
    readonly playerName: string;
    readonly x: number;
    readonly z: number;
    readonly screenX: number;
    readonly screenY: number;
  }): void {
    this.closePlayerContextMenu();

    const menu = document.createElement("div");
    menu.className = "player-context-menu";

    const header = document.createElement("div");
    header.className = "player-context-menu-header";
    header.textContent = target.playerName;
    menu.appendChild(header);

    const addOption = (label: string, onSelect: () => void, accentClass?: string): void => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = accentClass ? `player-context-menu-item ${accentClass}` : "player-context-menu-item";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        this.closePlayerContextMenu();
        onSelect();
      });
      menu.appendChild(btn);
    };

    addOption(
      `Trade with ${target.playerName}`,
      () => {
        this.callbacks.onCommand({ type: "trade_request", targetName: target.playerName });
      },
      "is-trade"
    );

    addOption(`Whisper ${target.playerName}`, () => {
      const chatInput = this.root.querySelector("#hud-chat-input") as HTMLInputElement | null;
      if (chatInput) {
        const formattedName = /\s/.test(target.playerName)
          ? `"${target.playerName}"`
          : target.playerName;
        if (this.isChatCollapsed) {
          this.isChatCollapsed = false;
          this.chatPanelEl.classList.remove("is-collapsed");
        }
        chatInput.value = `/w ${formattedName} `;
        chatInput.focus();
      }
    });

    addOption(`Walk to ${target.playerName}`, () => {
      this.callbacks.onCommand({ type: "walk_to", target: { x: target.x, z: target.z } });
    });

    const targetLower = target.playerName.toLowerCase();
    const isFriend = (this.lastSnapshot?.player.friends ?? []).some(
      (n) => n.toLowerCase() === targetLower
    );
    const isIgnored = (this.lastSnapshot?.player.ignoreList ?? []).some(
      (n) => n.toLowerCase() === targetLower
    );

    addOption(isFriend ? `Remove Friend` : `Add Friend`, () => {
      this.callbacks.onCommand(
        isFriend
          ? { type: "remove_friend", name: target.playerName }
          : { type: "add_friend", name: target.playerName }
      );
    });

    addOption(isIgnored ? `Unignore` : `Ignore`, () => {
      this.callbacks.onCommand(
        isIgnored
          ? { type: "remove_ignore", name: target.playerName }
          : { type: "add_ignore", name: target.playerName }
      );
    });

    addOption("Cancel", () => {});

    this.root.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    const clampedX = Math.max(8, Math.min(target.screenX, window.innerWidth - rect.width - 8));
    const clampedY = Math.max(8, Math.min(target.screenY, window.innerHeight - rect.height - 8));
    menu.style.left = `${clampedX}px`;
    menu.style.top = `${clampedY}px`;

    this.contextMenuEl = menu;
    window.addEventListener("pointerdown", this.handleGlobalPointerDown);
    window.addEventListener("keydown", this.handleGlobalKeyDown);
  }

  private renderSocialPanel(snapshot: GameSnapshot): void {
    const friends = snapshot.player.friends ?? [];
    const ignores = snapshot.player.ignoreList ?? [];
    const onlineSet = new Set((snapshot.onlineFriends ?? []).map((n) => n.toLowerCase()));
    const list = this.socialMode === "friends" ? friends : ignores;
    this.socialMetaEl.textContent = `${list.length} / 50`;
    this.socialListEl.innerHTML = "";

    if (list.length === 0) {
      const empty = document.createElement("div");
      empty.className = "hud-social-empty";
      empty.textContent =
        this.socialMode === "friends"
          ? "No friends added yet."
          : "No players ignored.";
      this.socialListEl.appendChild(empty);
      return;
    }

    const sorted =
      this.socialMode === "friends"
        ? [...list].sort((a, b) => {
            const ao = onlineSet.has(a.toLowerCase()) ? 0 : 1;
            const bo = onlineSet.has(b.toLowerCase()) ? 0 : 1;
            return ao !== bo ? ao - bo : a.localeCompare(b);
          })
        : [...list].sort((a, b) => a.localeCompare(b));

    for (const name of sorted) {
      const row = document.createElement("div");
      row.className = "hud-social-row";
      const isOnline = this.socialMode === "friends" && onlineSet.has(name.toLowerCase());

      const left = document.createElement("div");
      left.className = "hud-social-name";
      if (this.socialMode === "friends") {
        const dot = document.createElement("span");
        dot.className = isOnline ? "hud-social-dot is-online" : "hud-social-dot";
        dot.title = isOnline ? "Online" : "Offline";
        left.appendChild(dot);
      }
      const label = document.createElement("span");
      label.textContent = name;
      left.appendChild(label);
      row.appendChild(left);

      const actions = document.createElement("div");
      actions.className = "hud-social-actions";

      if (this.socialMode === "friends") {
        const whisperBtn = document.createElement("button");
        whisperBtn.type = "button";
        whisperBtn.className = "hud-social-btn";
        whisperBtn.title = `Whisper ${name}`;
        whisperBtn.textContent = "W";
        whisperBtn.addEventListener("click", () => {
          const chatInput = this.root.querySelector("#hud-chat-input") as HTMLInputElement | null;
          if (!chatInput) return;
          const formatted = /\s/.test(name) ? `"${name}"` : name;
          if (this.isChatCollapsed) {
            this.isChatCollapsed = false;
            this.chatPanelEl.classList.remove("is-collapsed");
          }
          chatInput.value = `/w ${formatted} `;
          chatInput.focus();
        });
        actions.appendChild(whisperBtn);
      }

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "hud-social-btn is-danger";
      removeBtn.title = this.socialMode === "friends" ? `Remove ${name}` : `Unignore ${name}`;
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        this.callbacks.onCommand(
          this.socialMode === "friends"
            ? { type: "remove_friend", name }
            : { type: "remove_ignore", name }
        );
      });
      actions.appendChild(removeBtn);

      row.appendChild(actions);
      this.socialListEl.appendChild(row);
    }
  }

  public closePlayerContextMenu(): void {
    if (this.contextMenuEl) {
      this.contextMenuEl.remove();
      this.contextMenuEl = null;
    }
    window.removeEventListener("pointerdown", this.handleGlobalPointerDown);
    window.removeEventListener("keydown", this.handleGlobalKeyDown);
  }
}
