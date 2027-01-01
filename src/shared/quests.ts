import type { ItemId, NpcKind, QuestId, QuestProgressState, SkillId } from "./types.ts";

export type QuestObjectiveKind =
  | "cook"
  | "mine"
  | "smelt"
  | "forge"
  | "kill"
  | "enchant_any"
  | "deliver";

export interface QuestObjectiveDef {
  readonly id: string;
  readonly kind: QuestObjectiveKind;
  readonly label: string;
  readonly target: number;
  readonly itemId?: ItemId;
  readonly itemIds?: readonly ItemId[];
  readonly npcKind?: NpcKind;
  /** When true, matching items are consumed from the player's bag on turn-in. */
  readonly consumeOnTurnIn?: boolean;
}

export interface QuestRewardDef {
  readonly coins?: number;
  readonly xp?: Partial<Record<SkillId, number>>;
  readonly items?: readonly { readonly itemId: ItemId; readonly quantity: number }[];
}

export interface QuestDef {
  readonly id: QuestId;
  readonly name: string;
  readonly tier: 1 | 2 | 3;
  readonly difficulty: "Beginner" | "Easy–Medium" | "Medium" | "Intermediate" | "Medium–Hard" | "Hard";
  readonly giverNpc: NpcKind;
  readonly giverName: string;
  readonly region: string;
  readonly summary: string;
  readonly startDialogue: string;
  readonly inProgressDialogue: string;
  readonly completeDialogue: string;
  readonly requiresMagicUnlocked?: boolean;
  readonly minSkills?: Partial<Record<SkillId, number>>;
  readonly recommendedCombat?: number;
  readonly objectives: readonly QuestObjectiveDef[];
  readonly rewards: QuestRewardDef;
  readonly rewardSummary: string;
}

export const ENCHANTED_AMULET_IDS: readonly ItemId[] = [
  "amulet_of_magic",
  "amulet_of_defence",
  "amulet_of_strength"
];

export const QUEST_IDS: readonly QuestId[] = [
  "campfire_feast",
  "forging_bronze",
  "royal_port_charter",
  "awakening_the_amulet",
  "missing_grimoire",
  "echoes_of_mithril",
  "crowns_bounty"
];

/**
 * Data-driven definitions for all 7 playable quests spanning Starter Town,
 * Capital City, Royal Port, Mine Cave, and King's Castle.
 */
export const QUEST_DEFS: Record<QuestId, QuestDef> = {
  campfire_feast: {
    id: "campfire_feast",
    name: "The Campfire Feast",
    tier: 1,
    difficulty: "Beginner",
    giverNpc: "fisher",
    giverName: "Angler Tomas",
    region: "Starter Town",
    summary: "Catch shrimp, hunt chickens, and cook two of each over a campfire or range.",
    startDialogue:
      "Would you be interested in learning more about fishing and cooking? If you catch and cook 2 shrimp and 2 chickens, I'll reward you with trout and coin.",
    inProgressDialogue:
      "Keep at it! Cook 2 shrimp from the river and 2 chickens over the campfire or a kitchen range.",
    completeDialogue:
      "Fine cooking! Keep your feast, and take these cooked trout for your travels west.",
    objectives: [
      {
        id: "cook_shrimp",
        kind: "cook",
        label: "Cook shrimp",
        itemId: "cooked_shrimp",
        target: 2
      },
      {
        id: "cook_chicken",
        kind: "cook",
        label: "Cook chicken",
        itemId: "cooked_chicken",
        target: 2
      }
    ],
    rewards: {
      coins: 40,
      xp: { cooking: 120, fishing: 100 },
      items: [{ itemId: "cooked_trout", quantity: 2 }]
    },
    rewardSummary: "120 Cooking XP, 100 Fishing XP, 40 gp, 2× Cooked trout"
  },
  forging_bronze: {
    id: "forging_bronze",
    name: "Forging Bronze",
    tier: 1,
    difficulty: "Beginner",
    giverNpc: "blacksmith",
    giverName: "Blacksmith Dorin",
    region: "Starter Town",
    summary: "Mine copper and tin ore, smelt bronze bars, and forge any piece of bronze gear.",
    startDialogue:
      "Every adventurer needs sturdy gear. Mine 2 copper and 2 tin ore, smelt 2 bronze bars, and forge any bronze item at my anvil!",
    inProgressDialogue:
      "Remember: toss logs or coal into the furnace before smelting copper and tin into bronze bars.",
    completeDialogue:
      "Solid craftsmanship! Keep what you forged, and take this coin and coal to keep the fires burning.",
    objectives: [
      {
        id: "mine_copper",
        kind: "mine",
        label: "Mine copper ore",
        itemId: "copper_ore",
        target: 2
      },
      {
        id: "mine_tin",
        kind: "mine",
        label: "Mine tin ore",
        itemId: "tin_ore",
        target: 2
      },
      {
        id: "smelt_bronze",
        kind: "smelt",
        label: "Smelt bronze bars",
        itemId: "bronze_bar",
        target: 2
      },
      {
        id: "forge_bronze_gear",
        kind: "forge",
        label: "Forge bronze gear",
        target: 1
      }
    ],
    rewards: {
      coins: 60,
      xp: { mining: 120, smithing: 150 },
      items: [{ itemId: "coal_ore", quantity: 4 }]
    },
    rewardSummary: "120 Mining XP, 150 Smithing XP, 60 gp, 4× Coal ore"
  },
  royal_port_charter: {
    id: "royal_port_charter",
    name: "Royal Port Charter",
    tier: 2,
    difficulty: "Easy–Medium",
    giverNpc: "sailor",
    giverName: "Captain Corvus",
    region: "Royal Port",
    summary: "Supply the merchant ship with fresh bread, a hearty pie, and cooked lobsters.",
    startDialogue:
      "My hull sails soon! Bring me 3 loaves of bread, 1 hearty pie, and 2 cooked lobsters to fulfill the charter.",
    inProgressDialogue:
      "Still short on provisions—3 bread, 1 hearty pie, and 2 cooked lobsters will get us underway.",
    completeDialogue:
      "That'll keep the crew fed across the Northern Sea! Here's your pay and the empty pie dish back.",
    objectives: [
      {
        id: "deliver_bread",
        kind: "deliver",
        label: "Deliver bread",
        itemId: "bread",
        target: 3,
        consumeOnTurnIn: true
      },
      {
        id: "deliver_hearty_pie",
        kind: "deliver",
        label: "Deliver hearty pie",
        itemId: "hearty_pie",
        target: 1,
        consumeOnTurnIn: true
      },
      {
        id: "deliver_lobster",
        kind: "deliver",
        label: "Deliver cooked lobster",
        itemId: "cooked_lobster",
        target: 2,
        consumeOnTurnIn: true
      }
    ],
    rewards: {
      coins: 180,
      xp: { cooking: 300, fishing: 200 },
      items: [{ itemId: "pie_dish", quantity: 1 }]
    },
    rewardSummary: "300 Cooking XP, 200 Fishing XP, 180 gp, 1× Pie dish",
    minSkills: { fishing: 45, cooking: 45 }
  },
  awakening_the_amulet: {
    id: "awakening_the_amulet",
    name: "Awakening the Amulet",
    tier: 2,
    difficulty: "Medium",
    giverNpc: "rune_merchant",
    giverName: "Archmage Vaelen",
    region: "Capital City",
    summary: "Weave an Enchant spell onto any sapphire, emerald, or ruby amulet.",
    startDialogue:
      "Craft a sapphire, emerald, or ruby amulet and cast an Enchant spell from your Spellbook to awaken it. Return once it hums with power!",
    inProgressDialogue:
      "Cast Enchant Sapphire, Emerald, or Ruby from your Spellbook while holding the matching amulet.",
    completeDialogue:
      "Magnificent resonance! Keep your enchanted amulet—and take these runes to fuel your studies.",
    requiresMagicUnlocked: true,
    minSkills: { magic: 7 },
    objectives: [
      {
        id: "enchant_amulet",
        kind: "enchant_any",
        label: "Enchant an amulet",
        itemIds: ENCHANTED_AMULET_IDS,
        target: 1
      }
    ],
    rewards: {
      coins: 100,
      xp: { magic: 200, crafting: 150 },
      items: [
        { itemId: "air_rune", quantity: 10 },
        { itemId: "water_rune", quantity: 10 },
        { itemId: "fire_rune", quantity: 10 }
      ]
    },
    rewardSummary: "200 Magic XP, 150 Crafting XP, 100 gp, 30 Elemental runes"
  },
  missing_grimoire: {
    id: "missing_grimoire",
    name: "The Missing Grimoire",
    tier: 2,
    difficulty: "Intermediate",
    giverNpc: "librarian",
    giverName: "Archivist Elara",
    region: "King's Castle (F1)",
    summary: "Defeat a dark wizard in the Monster Forest and return the stolen Royal Grimoire.",
    startDialogue:
      "A priceless Royal Grimoire was stolen from our east stack! Defeat a dark wizard in the Monster Forest and bring it back to me.",
    inProgressDialogue:
      "Please hurry—the dark wizards haunt the deeper Monster Forest to the west. Recover the Royal Grimoire!",
    completeDialogue:
      "You brought it back unharmed! Accept these runes, coin, and a novice tome with the Royal Library's thanks.",
    objectives: [
      {
        id: "deliver_grimoire",
        kind: "deliver",
        label: "Return the Royal grimoire",
        itemId: "royal_grimoire",
        target: 1,
        consumeOnTurnIn: true
      }
    ],
    rewards: {
      coins: 120,
      xp: { magic: 250 },
      items: [
        { itemId: "air_rune", quantity: 15 },
        { itemId: "water_rune", quantity: 15 },
        { itemId: "earth_rune", quantity: 15 },
        { itemId: "fire_rune", quantity: 15 },
        { itemId: "novice_tome", quantity: 1 }
      ]
    },
    rewardSummary: "250 Magic XP, 120 gp, 60 Elemental runes, Novice tome",
    recommendedCombat: 20
  },
  echoes_of_mithril: {
    id: "echoes_of_mithril",
    name: "Echoes of Mithril",
    tier: 3,
    difficulty: "Medium–Hard",
    giverNpc: "innkeeper",
    giverName: "Barkeep Maren",
    region: "Capital City",
    summary: "Delve into the western Mine Cave and mine two veins of mithril ore.",
    startDialogue:
      "Miners swear there's rich mithril deep inside the western Mine Cave. Mine 2 mithril ore and bring word back to The Golden Flagon!",
    inProgressDialogue:
      "Be careful around the skeletons and rock golems in the Mine Cave—mine 2 mithril ore and report back.",
    completeDialogue:
      "So the rumors are true! Keep that precious mithril for your own smithing, and take this coal and bounty.",
    objectives: [
      {
        id: "mine_mithril",
        kind: "mine",
        label: "Mine mithril ore",
        itemId: "mithril_ore",
        target: 2
      }
    ],
    rewards: {
      coins: 150,
      xp: { mining: 350, smithing: 200 },
      items: [{ itemId: "coal_ore", quantity: 4 }]
    },
    rewardSummary: "350 Mining XP, 200 Smithing XP, 150 gp, 4× Coal ore",
    minSkills: { mining: 55 },
    recommendedCombat: 15
  },
  crowns_bounty: {
    id: "crowns_bounty",
    name: "Crown's Bounty",
    tier: 3,
    difficulty: "Hard",
    giverNpc: "king",
    giverName: "King Aldric",
    region: "King's Castle (F2)",
    summary: "Slay three bandits and a hill giant threatening the realm's western roads.",
    startDialogue:
      "By royal decree: slay 3 bandits and 1 hill giant stalking the western woods, then return to my throne for your reward!",
    inProgressDialogue:
      "The realm still needs you—defeat 3 bandits and 1 hill giant, then report back to the throne.",
    completeDialogue:
      "You have earned the Crown's gratitude, champion. Accept this steel kiteshield, gold, and honor!",
    objectives: [
      {
        id: "kill_bandits",
        kind: "kill",
        label: "Defeat bandits",
        npcKind: "bandit",
        target: 3
      },
      {
        id: "kill_hill_giant",
        kind: "kill",
        label: "Defeat a hill giant",
        npcKind: "hill_giant",
        target: 1
      }
    ],
    rewards: {
      coins: 250,
      xp: { attack: 350, strength: 350, defence: 200 },
      items: [{ itemId: "steel_kite_shield", quantity: 1 }]
    },
    rewardSummary: "350 Atk, 350 Str, 200 Def XP, 250 gp, Steel kite shield",
    recommendedCombat: 25
  }
};

/**
 * Returns whether a forged item counts toward the bronze gear objective.
 */
export function isBronzeForgedItem(itemId: ItemId): boolean {
  return itemId.startsWith("bronze_");
}

/**
 * Normalizes a persisted or missing quest progress entry.
 */
export function getQuestState(
  quests: Partial<Record<QuestId, QuestProgressState>>,
  questId: QuestId
): QuestProgressState {
  const existing = quests[questId];
  if (!existing) {
    return { status: "not_started", progress: {} };
  }
  return existing;
}

/**
 * Returns true if all non-delivery objectives for a quest have met their target count.
 */
export function areQuestObjectivesComplete(
  def: QuestDef,
  state: QuestProgressState,
  countInventoryItem: (itemId: ItemId) => number
): boolean {
  for (const obj of def.objectives) {
    if (obj.kind === "deliver" && obj.itemId) {
      if (countInventoryItem(obj.itemId) < obj.target) {
        return false;
      }
    } else if ((state.progress[obj.id] ?? 0) < obj.target) {
      return false;
    }
  }
  return true;
}

/**
 * Returns human-readable missing skill requirements for a quest.
 */
export function getMissingQuestRequirements(
  def: QuestDef,
  skills: Record<SkillId, { readonly level: number }>
): string[] {
  if (!def.minSkills) {
    return [];
  }
  const missing: string[] = [];
  for (const [skillId, reqLevel] of Object.entries(def.minSkills) as [SkillId, number][]) {
    if ((skills[skillId]?.level ?? 1) < reqLevel) {
      const label = skillId.charAt(0).toUpperCase() + skillId.slice(1);
      missing.push(`${label} ${reqLevel}`);
    }
  }
  return missing;
}

/**
 * Returns all quests started by a given NPC kind.
 */
export function getQuestsForNpc(npcKind: NpcKind): QuestDef[] {
  return QUEST_IDS.map((id) => QUEST_DEFS[id]).filter((q) => q.giverNpc === npcKind);
}
