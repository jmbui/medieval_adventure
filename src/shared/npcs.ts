import type { NpcDef, NpcKind } from "./types.ts";

/**
 * Definitions for friendly town NPCs and ambient wandering creatures.
 */
export const NPC_DEFS: Record<NpcKind, NpcDef> = {
  woodsman: {
    kind: "woodsman",
    name: "Woodsman Rowan",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "An experienced forester tending the starter grove.",
    wanderRadius: 2,
    dialogue: [
      "Welcome to the grove! Pine trees are great for beginners.",
      "Once you hit Woodcutting 15, try chopping the sturdy oak trees nearby.",
      "Open your Tools tab and click Fletch next to your knife to carve bows and shafts."
    ]
  },
  blacksmith: {
    kind: "blacksmith",
    name: "Blacksmith Dorin",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A sturdy smith watching over the courtyard furnace.",
    wanderRadius: 1,
    dialogue: [
      "The furnace needs fuel to melt ore—toss in logs or coal before smelting!",
      "Higher-tier metals like steel, dwarven steel, and mithril need more heat and coal.",
      "Once you smelt bars, bring them to my anvil to forge gear or arrowtips."
    ]
  },
  miner: {
    kind: "miner",
    name: "Miner Greta",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A dusty prospector inspecting the southern rock outcrop.",
    wanderRadius: 2,
    dialogue: [
      "There's copper, tin, iron, and coal right here south-east of the courtyard.",
      "Mix copper and tin ore in the furnace to smelt bronze bars.",
      "If you're brave enough to cross the river, you'll find mithril veins on the far side."
    ]
  },
  mage_trainer: {
    kind: "mage_trainer",
    name: "Mage Alaric",
    role: "friendly",
    interactLabel: "Train Magic",
    examine: "An arcane scholar who teaches the elemental arts.",
    wanderRadius: 1,
    dialogue: [
      "The arcane flows through air, water, earth, and fire—channeled by your own mana.",
      "Combine elements to weave Mud, Smoke, Storm, and Ice spells from your Spellbook.",
      "Staves, tomes, and robes sharpen your spells and expand your maximum mana."
    ]
  },
  shopkeeper: {
    kind: "shopkeeper",
    name: "Merchant Mara",
    role: "friendly",
    interactLabel: "Trade",
    shopId: "general_store",
    examine: "The friendly proprietor of the Starter Town General Store.",
    wanderRadius: 1,
    dialogue: [
      "Welcome to the General Store! We'll be stocking supplies, tools, and runes very soon.",
      "Collect coins from creatures—your Coin Pouch keeps them safe right on your tool belt.",
      "Save up 100 gp to unlock the Bank vault across the square!"
    ]
  },
  priest: {
    kind: "priest",
    name: "Father Alden",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A kindly priest tending the town square Altar.",
    wanderRadius: 1,
    dialogue: [
      "Peace be with you, traveler. Kneel at the Altar to restore your Prayer and Mana.",
      "Bury bones from fallen creatures to grow your Prayer skill.",
      "Higher Prayer unlocks protective blessings for the dangerous Monster Forest."
    ]
  },
  fisher: {
    kind: "fisher",
    name: "Angler Tomas",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A weathered fisherman resting outside his hut.",
    wanderRadius: 1,
    dialogue: [
      "Follow the western road to the river for shrimp, trout, and salmon.",
      "Cook your catch at the square's campfire—or light your own logs on the road!",
      "Keep a jar or bowl handy for hearty stews and pickled shrimp."
    ]
  },
  banker: {
    kind: "banker",
    name: "Banker Beatrice",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "The meticulous clerk managing the Starter Town Bank Hall.",
    wanderRadius: 1,
    dialogue: [
      "Good day! Our vault holds up to 120 unique stackable items.",
      "It costs 100 gp to unlock your Bank account—use the booth right beside me.",
      "For free starter storage, your Personal Chest sits in the southern shed."
    ]
  },
  potter: {
    kind: "potter",
    name: "Potter Clara",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A clay-dusted artisan shaping vessels in the southern shed.",
    wanderRadius: 1,
    dialogue: [
      "Bring dry clay to the town well to soften it—or click it right in your bag.",
      "Shape pots, jars, pie dishes, and bowls on my wheel, then fire them in the Smithy furnace.",
      "Dishes return empty when you eat from them, so a good set lasts forever!"
    ]
  },
  guard: {
    kind: "guard",
    name: "Guard Bram",
    role: "friendly",
    interactLabel: "Talk-to",
    examine: "A vigilant town guard watching over the square.",
    wanderRadius: 2,
    dialogue: [
      "Welcome to Starter Town! Follow the north road to the Local Farm.",
      "West lies the Monster Forest—bring food and armor before delving into the Mine Cave.",
      "North-west across the river bridge stands the Capital City and King's Castle."
    ]
  },
  chicken: {
    kind: "chicken",
    name: "Chicken",
    role: "creature",
    interactLabel: "Attack",
    examine: "A plump little chicken pecking at the grass.",
    wanderRadius: 3,
    combatLevel: 1,
    maxHp: 5,
    maxHit: 1,
    defenceLevel: 1,
    respawnTicks: 14,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "raw_chicken", quantity: 1, chance: 0.75 },
      { itemId: "coins", quantity: 2, chance: 0.5 },
      { itemId: "air_rune", quantity: 3, chance: 0.35 }
    ]
  },
  cow: {
    kind: "cow",
    name: "Cow",
    role: "creature",
    interactLabel: "Attack",
    examine: "A sturdy pasture cow grazing peacefully.",
    wanderRadius: 3,
    combatLevel: 2,
    maxHp: 8,
    maxHit: 1,
    defenceLevel: 1,
    respawnTicks: 16,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "cowhide", quantity: 1, chance: 1.0 },
      { itemId: "raw_meat", quantity: 1, chance: 0.8 },
      { itemId: "coins", quantity: 3, chance: 0.35 }
    ]
  },
  crab: {
    kind: "crab",
    name: "River crab",
    role: "creature",
    interactLabel: "Attack",
    examine: "A snappy little crab scuttling along the shore.",
    wanderRadius: 2,
    combatLevel: 2,
    maxHp: 7,
    maxHit: 1,
    defenceLevel: 2,
    respawnTicks: 16,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "raw_shrimp", quantity: 1, chance: 0.7 },
      { itemId: "coins", quantity: 4, chance: 0.55 }
    ]
  },
  imp: {
    kind: "imp",
    name: "Imp",
    role: "creature",
    interactLabel: "Attack",
    examine: "A mischievous red troublemaker carrying spare runes.",
    wanderRadius: 4,
    combatLevel: 3,
    maxHp: 9,
    maxHit: 2,
    defenceLevel: 2,
    respawnTicks: 16,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 6, chance: 0.65 },
      { itemId: "fire_rune", quantity: 3, chance: 0.45 },
      { itemId: "air_rune", quantity: 3, chance: 0.35 },
      { itemId: "water_rune", quantity: 2, chance: 0.25 },
      { itemId: "earth_rune", quantity: 2, chance: 0.25 }
    ]
  },
  boar: {
    kind: "boar",
    name: "Wild boar",
    role: "creature",
    interactLabel: "Attack",
    examine: "A bristly tusked boar rooting through the brush.",
    wanderRadius: 3,
    combatLevel: 4,
    maxHp: 13,
    maxHit: 2,
    defenceLevel: 3,
    respawnTicks: 18,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "raw_meat", quantity: 1, chance: 0.85 },
      { itemId: "cowhide", quantity: 1, chance: 0.45 },
      { itemId: "coins", quantity: 8, chance: 0.65 }
    ]
  },
  thug: {
    kind: "thug",
    name: "Street thug",
    role: "creature",
    interactLabel: "Attack",
    examine: "A petty ruffian looking for an easy mark near the roads.",
    wanderRadius: 3,
    combatLevel: 6,
    maxHp: 18,
    maxHit: 3,
    defenceLevel: 4,
    respawnTicks: 20,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 15, chance: 0.8 },
      { itemId: "copper_mace", quantity: 1, chance: 0.12 },
      { itemId: "copper_arrowtips", quantity: 5, chance: 0.3 },
      { itemId: "leather_cowl", quantity: 1, chance: 0.15 }
    ]
  },
  goblin: {
    kind: "goblin",
    name: "Goblin",
    role: "creature",
    interactLabel: "Attack",
    examine: "An ugly green creature pacing across the river bridge.",
    wanderRadius: 3,
    combatLevel: 5,
    maxHp: 16,
    maxHit: 3,
    defenceLevel: 4,
    respawnTicks: 20,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 12, chance: 0.8 },
      { itemId: "copper_ore", quantity: 1, chance: 0.35 },
      { itemId: "copper_arrowtips", quantity: 5, chance: 0.3 },
      { itemId: "fire_rune", quantity: 4, chance: 0.35 },
      { itemId: "air_rune", quantity: 4, chance: 0.3 },
      { itemId: "wizard_hat", quantity: 1, chance: 0.12 },
      { itemId: "traveler_cape", quantity: 1, chance: 0.25 }
    ]
  },
  giant_rat: {
    kind: "giant_rat",
    name: "Giant rat",
    role: "creature",
    interactLabel: "Attack",
    examine: "A remarkably large rodent scurrying near the rocks.",
    wanderRadius: 3,
    combatLevel: 3,
    maxHp: 10,
    maxHit: 2,
    defenceLevel: 2,
    respawnTicks: 16,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 5, chance: 0.65 },
      { itemId: "raw_meat", quantity: 1, chance: 0.65 },
      { itemId: "water_rune", quantity: 3, chance: 0.35 },
      { itemId: "earth_rune", quantity: 3, chance: 0.3 },
      { itemId: "novice_tome", quantity: 1, chance: 0.1 },
      { itemId: "cowhide", quantity: 1, chance: 0.4 },
      { itemId: "bone_amulet", quantity: 1, chance: 0.25 }
    ]
  },
  wolf: {
    kind: "wolf",
    name: "Forest wolf",
    role: "creature",
    interactLabel: "Attack",
    examine: "A fierce grey wolf prowling the mid-forest trails.",
    wanderRadius: 4,
    combatLevel: 8,
    maxHp: 22,
    maxHit: 4,
    defenceLevel: 5,
    respawnTicks: 22,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 18, chance: 0.75 },
      { itemId: "raw_meat", quantity: 1, chance: 0.7 },
      { itemId: "earth_rune", quantity: 4, chance: 0.3 },
      { itemId: "iron_arrowtips", quantity: 5, chance: 0.25 }
    ]
  },
  skeleton: {
    kind: "skeleton",
    name: "Skeleton",
    role: "creature",
    interactLabel: "Attack",
    examine: "An animated warrior guarding the deeper woods and mine entrance.",
    wanderRadius: 3,
    combatLevel: 12,
    maxHp: 30,
    maxHit: 5,
    defenceLevel: 7,
    respawnTicks: 24,
    drops: [
      { itemId: "big_bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 26, chance: 0.85 },
      { itemId: "iron_ore", quantity: 1, chance: 0.3 },
      { itemId: "fire_rune", quantity: 5, chance: 0.35 },
      { itemId: "water_rune", quantity: 5, chance: 0.3 },
      { itemId: "scholars_grimoire", quantity: 1, chance: 0.08 }
    ]
  },
  rock_golem: {
    kind: "rock_golem",
    name: "Rock golem",
    role: "creature",
    interactLabel: "Attack",
    examine: "A hulking guardian formed from living cavern stone.",
    wanderRadius: 2,
    combatLevel: 18,
    maxHp: 44,
    maxHit: 7,
    defenceLevel: 12,
    respawnTicks: 28,
    drops: [
      { itemId: "big_bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 42, chance: 0.9 },
      { itemId: "coal_ore", quantity: 1, chance: 0.45 },
      { itemId: "silver_ore", quantity: 1, chance: 0.35 },
      { itemId: "gold_ore", quantity: 1, chance: 0.2 },
      { itemId: "uncut_ruby", quantity: 1, chance: 0.15 },
      { itemId: "mithril_ore", quantity: 1, chance: 0.15 }
    ]
  },
  cave_spider: {
    kind: "cave_spider",
    name: "Giant spider",
    role: "creature",
    interactLabel: "Attack",
    examine: "A large venomous spider lurking near the mine entrance.",
    wanderRadius: 3,
    combatLevel: 10,
    maxHp: 24,
    maxHit: 4,
    defenceLevel: 6,
    respawnTicks: 20,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 16, chance: 0.7 },
      { itemId: "earth_rune", quantity: 4, chance: 0.35 },
      { itemId: "uncut_sapphire", quantity: 1, chance: 0.18 }
    ]
  },
  bandit: {
    kind: "bandit",
    name: "Bandit",
    role: "creature",
    interactLabel: "Attack",
    examine: "A ruthless highwayman ambushing travelers along the trails.",
    wanderRadius: 3,
    combatLevel: 15,
    maxHp: 36,
    maxHit: 6,
    defenceLevel: 9,
    respawnTicks: 24,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 32, chance: 0.85 },
      { itemId: "iron_mace", quantity: 1, chance: 0.1 },
      { itemId: "steel_arrowtips", quantity: 5, chance: 0.25 },
      { itemId: "leather_body", quantity: 1, chance: 0.15 }
    ]
  },
  dark_wizard: {
    kind: "dark_wizard",
    name: "Dark wizard",
    role: "creature",
    interactLabel: "Attack",
    examine: "A hooded rogue mage wielding elemental magic in the deep woods.",
    wanderRadius: 2,
    combatLevel: 20,
    maxHp: 42,
    maxHit: 7,
    defenceLevel: 10,
    respawnTicks: 26,
    drops: [
      { itemId: "bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 38, chance: 0.85 },
      { itemId: "air_rune", quantity: 6, chance: 0.45 },
      { itemId: "water_rune", quantity: 6, chance: 0.4 },
      { itemId: "fire_rune", quantity: 6, chance: 0.4 },
      { itemId: "earth_rune", quantity: 6, chance: 0.35 },
      { itemId: "wizard_robe", quantity: 1, chance: 0.12 },
      { itemId: "staff_of_fire", quantity: 1, chance: 0.08 }
    ]
  },
  bear: {
    kind: "bear",
    name: "Grizzly bear",
    role: "creature",
    interactLabel: "Attack",
    examine: "A massive forest bear guarding the old yew groves.",
    wanderRadius: 3,
    combatLevel: 22,
    maxHp: 54,
    maxHit: 8,
    defenceLevel: 13,
    respawnTicks: 28,
    drops: [
      { itemId: "big_bones", quantity: 1, chance: 1.0 },
      { itemId: "raw_meat", quantity: 2, chance: 0.9 },
      { itemId: "cowhide", quantity: 1, chance: 0.7 },
      { itemId: "coins", quantity: 45, chance: 0.8 },
      { itemId: "uncut_emerald", quantity: 1, chance: 0.2 }
    ]
  },
  hill_giant: {
    kind: "hill_giant",
    name: "Hill giant",
    role: "creature",
    interactLabel: "Attack",
    examine: "A towering brute swinging a colossal club.",
    wanderRadius: 3,
    combatLevel: 28,
    maxHp: 72,
    maxHit: 10,
    defenceLevel: 16,
    respawnTicks: 30,
    drops: [
      { itemId: "big_bones", quantity: 1, chance: 1.0 },
      { itemId: "coins", quantity: 65, chance: 0.9 },
      { itemId: "steel_mace", quantity: 1, chance: 0.08 },
      { itemId: "coal_ore", quantity: 1, chance: 0.4 },
      { itemId: "uncut_ruby", quantity: 1, chance: 0.18 },
      { itemId: "mithril_ore", quantity: 1, chance: 0.2 }
    ]
  }
};
