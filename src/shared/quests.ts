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
  "crowns_bounty",
  "timberfall_lumber_run",
  "saltmere_tide",
  "willowford_vigil",
  "redwatch_steel_requisition",
  "outer_ruins_purge",
  "blightspire_reckoning"
];

/**
 * Data-driven definitions for all 13 playable quests spanning Millerton,
 * Highplane, Royal Port, Mine Cave, King's Castle, Timberfall, Saltmere,
 * Willowford, Redwatch, and Blightspire Ruins.
 */
export const QUEST_DEFS: Record<QuestId, QuestDef> = {
  campfire_feast: {
    id: "campfire_feast",
    name: "The Campfire Feast",
    tier: 1,
    difficulty: "Beginner",
    giverNpc: "fisher",
    giverName: "Angler Tomas",
    region: "Millerton",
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
    region: "Millerton",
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
    region: "Highplane",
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
    region: "Highplane",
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
  },
  timberfall_lumber_run: {
    id: "timberfall_lumber_run",
    name: "Timberfall Supply Run",
    tier: 2,
    difficulty: "Easy–Medium",
    giverNpc: "woodsman",
    giverName: "Woodsman Rowan",
    region: "Timberfall",
    summary: "Deliver seasoned oak and willow logs to reinforce the palisade outpost at Timberfall.",
    startDialogue:
      "Timberfall's palisade takes a beating from the frontier winds. Bring me 4 oak logs and 3 willow logs to keep our timber stores stocked!",
    inProgressDialogue:
      "Still short on timber—we need 4 oak logs and 3 willow logs to patch the wall.",
    completeDialogue:
      "Fine straight grain! That'll hold the palisade through the season. Take this coin and a couple of iron bars for your trouble.",
    minSkills: { woodcutting: 15 },
    objectives: [
      {
        id: "deliver_oak_logs",
        kind: "deliver",
        label: "Deliver oak logs",
        itemId: "oak_logs",
        target: 4,
        consumeOnTurnIn: true
      },
      {
        id: "deliver_willow_logs",
        kind: "deliver",
        label: "Deliver willow logs",
        itemId: "willow_logs",
        target: 3,
        consumeOnTurnIn: true
      }
    ],
    rewards: {
      coins: 140,
      xp: { woodcutting: 220, firemaking: 100 },
      items: [{ itemId: "iron_bar", quantity: 2 }]
    },
    rewardSummary: "220 Woodcutting XP, 100 Firemaking XP, 140 gp, 2× Iron bar"
  },
  saltmere_tide: {
    id: "saltmere_tide",
    name: "Saltmere Tide's Bounty",
    tier: 2,
    difficulty: "Easy–Medium",
    giverNpc: "shopkeeper",
    giverName: "Merchant Mara",
    region: "Saltmere",
    summary: "Catch and cook trout and salmon to stock the coastal village stores at Saltmere.",
    startDialogue:
      "The caravans heading to Saltmere run hungry along the east road. Cook 3 trout and 2 salmon, and I'll pay well for the supply run!",
    inProgressDialogue:
      "We still need 3 cooked trout and 2 cooked salmon—check the rivers along the way.",
    completeDialogue:
      "Fresh and well-seasoned! Here's your pay and a few lobsters saved from the morning tide.",
    minSkills: { fishing: 20, cooking: 20 },
    objectives: [
      {
        id: "cook_trout",
        kind: "cook",
        label: "Cook trout",
        itemId: "cooked_trout",
        target: 3
      },
      {
        id: "cook_salmon",
        kind: "cook",
        label: "Cook salmon",
        itemId: "cooked_salmon",
        target: 2
      }
    ],
    rewards: {
      coins: 175,
      xp: { fishing: 220, cooking: 250 },
      items: [{ itemId: "cooked_lobster", quantity: 4 }]
    },
    rewardSummary: "220 Fishing XP, 250 Cooking XP, 175 gp, 4× Cooked lobster"
  },
  willowford_vigil: {
    id: "willowford_vigil",
    name: "The Willowford Vigil",
    tier: 2,
    difficulty: "Medium",
    giverNpc: "priest",
    giverName: "Father Alden",
    region: "Willowford",
    summary: "Clear mud slimes and swamp leeches creeping along the riverbanks near Willowford.",
    startDialogue:
      "A foul dampness clings to the Willowford crossings. Slay 3 mud slimes and 2 swamp leeches in the riverlands so travelers may pass in peace.",
    inProgressDialogue:
      "Watch the river marshes—3 mud slimes and 2 swamp leeches must be cleared before the crossing is safe.",
    completeDialogue:
      "The road breathes easier thanks to you. May your spirit stay steady—take these blessings and salmon for the journey.",
    recommendedCombat: 18,
    objectives: [
      {
        id: "kill_mud_slime",
        kind: "kill",
        label: "Defeat mud slimes",
        npcKind: "mud_slime",
        target: 3
      },
      {
        id: "kill_swamp_leech",
        kind: "kill",
        label: "Defeat swamp leeches",
        npcKind: "swamp_leech",
        target: 2
      }
    ],
    rewards: {
      coins: 160,
      xp: { prayer: 250, defence: 150 },
      items: [{ itemId: "cooked_salmon", quantity: 3 }]
    },
    rewardSummary: "250 Prayer XP, 150 Def XP, 160 gp, 3× Cooked salmon"
  },
  redwatch_steel_requisition: {
    id: "redwatch_steel_requisition",
    name: "Redwatch Garrison Arms",
    tier: 2,
    difficulty: "Medium",
    giverNpc: "armorer",
    giverName: "Armorer Halric",
    region: "Redwatch",
    summary: "Mine iron and coal, then smelt steel bars for the Redwatch garrison foundry.",
    startDialogue:
      "The southern garrison needs fresh steel before the next patrol rotates out. Mine 3 iron ore, 3 coal ore, and smelt 3 steel bars!",
    inProgressDialogue:
      "Every bar counts—mine 3 iron ore, 3 coal ore, and smelt 3 steel bars at a furnace.",
    completeDialogue:
      "Clean, strong metal! The Redwatch smiths thank you—keep the steel you smelted and take two extra bars from my reserve.",
    minSkills: { mining: 30, smithing: 30 },
    objectives: [
      {
        id: "mine_iron",
        kind: "mine",
        label: "Mine iron ore",
        itemId: "iron_ore",
        target: 3
      },
      {
        id: "mine_coal",
        kind: "mine",
        label: "Mine coal ore",
        itemId: "coal_ore",
        target: 3
      },
      {
        id: "smelt_steel",
        kind: "smelt",
        label: "Smelt steel bars",
        itemId: "steel_bar",
        target: 3
      }
    ],
    rewards: {
      coins: 220,
      xp: { mining: 250, smithing: 300 },
      items: [{ itemId: "steel_bar", quantity: 2 }]
    },
    rewardSummary: "250 Mining XP, 300 Smithing XP, 220 gp, 2× Steel bar"
  },
  outer_ruins_purge: {
    id: "outer_ruins_purge",
    name: "Shadows of Blightspire",
    tier: 3,
    difficulty: "Medium–Hard",
    giverNpc: "fletcher",
    giverName: "Ranger Lyra",
    region: "Blightspire Ruins",
    summary: "Scout the outer courtyards of Blightspire Ruins and thin the undead garrison.",
    startDialogue:
      "Our scouts can barely approach Blightspire's broken causeway. Defeat 2 ruin cultists, 2 bone archers, and 1 cracked sentinel in the outer ruins!",
    inProgressDialogue:
      "Head northwest past Highplane to the Blightspire Outer Ruins—clear 2 ruin cultists, 2 bone archers, and 1 cracked sentinel.",
    completeDialogue:
      "Sharp work! That clears the causeway for our next patrol. Take these lobsters and gold—you'll need provisions deeper inside.",
    recommendedCombat: 22,
    objectives: [
      {
        id: "kill_ruin_cultist",
        kind: "kill",
        label: "Defeat ruin cultists",
        npcKind: "ruin_cultist",
        target: 2
      },
      {
        id: "kill_bone_archer",
        kind: "kill",
        label: "Defeat bone archers",
        npcKind: "bone_archer",
        target: 2
      },
      {
        id: "kill_cracked_sentinel",
        kind: "kill",
        label: "Defeat a cracked sentinel",
        npcKind: "cracked_sentinel",
        target: 1
      }
    ],
    rewards: {
      coins: 280,
      xp: { ranged: 350, hitpoints: 250 },
      items: [{ itemId: "cooked_lobster", quantity: 5 }]
    },
    rewardSummary: "350 Ranged XP, 250 Hitpoints XP, 280 gp, 5× Cooked lobster"
  },
  blightspire_reckoning: {
    id: "blightspire_reckoning",
    name: "Reckoning at Blightspire",
    tier: 3,
    difficulty: "Hard",
    giverNpc: "shieldsmith",
    giverName: "Warden Selene",
    region: "Blightspire Sanctum",
    summary: "Breach the Fallen Cloister and Sanctum to vanquish Malakor the Undying.",
    startDialogue:
      "The blight spreading from the northwest ruins answers to one master. Slay 2 crypt knights, 1 dread warden, and Malakor the Undying inside the Sanctum!",
    inProgressDialogue:
      "Steel yourself—defeat 2 crypt knights in the Fallen Cloister, 1 dread warden in the Sanctum, and Malakor the Undying.",
    completeDialogue:
      "Malakor falls, and the realm stands taller for your courage. Accept the Warden's purse, combat honors, and sharks for the road home.",
    recommendedCombat: 42,
    objectives: [
      {
        id: "kill_crypt_knight",
        kind: "kill",
        label: "Defeat crypt knights",
        npcKind: "crypt_knight",
        target: 2
      },
      {
        id: "kill_dread_warden",
        kind: "kill",
        label: "Defeat a dread warden",
        npcKind: "dread_warden",
        target: 1
      },
      {
        id: "kill_malakor",
        kind: "kill",
        label: "Defeat Malakor the Undying",
        npcKind: "malakor_the_undying",
        target: 1
      }
    ],
    rewards: {
      coins: 600,
      xp: { attack: 600, strength: 600, defence: 600, prayer: 400 },
      items: [{ itemId: "cooked_shark", quantity: 5 }]
    },
    rewardSummary: "600 Atk, 600 Str, 600 Def, 400 Prayer XP, 600 gp, 5× Cooked shark"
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
