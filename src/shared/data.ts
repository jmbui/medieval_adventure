import { buildEquipmentDefs, METAL_TIERS, WOOD_TIERS } from "./equipment.ts";
import type { ItemDef, ItemId, WorldObjectDef, WorldObjectKind } from "./types.ts";

/** Discrete simulation tick matching Old School RuneScape (600 ms). */
export const TICK_MS = 600;

/** Side length of a single square map chunk in tiles. */
export const CHUNK_SIZE = 40;

/** Total world dimensions in chunks (10 x 10 = 100 chunks, 400 x 400 tiles). */
export const WORLD_CHUNKS_X = 10;
export const WORLD_CHUNKS_Z = 10;
export const WORLD_SIZE = CHUNK_SIZE * WORLD_CHUNKS_X;

/** Radius in chunks kept active around the player (1 -> 3x3 = 9 active chunks). */
export const ACTIVE_CHUNK_RADIUS = 1;

/** Starter Town chunk coordinates within the 10 x 10 world grid. */
export const STARTER_CHUNK = { cx: 7, cz: 8 } as const;

/** Standard 28-slot inventory grid (4 columns x 7 rows). */
export const INVENTORY_SIZE = 28;
export const CHEST_SLOTS_PER_CHEST = 16;
export const BANK_MAX_SLOTS = 120;
export const BANK_UNLOCK_COST = 100;
export const EXTRA_CHEST_BASE_COST = 50;

/** Duration in ticks that dropped items remain on the ground (42 × 0.6 s = 25.2 s). */
export const GROUND_ITEM_DESPAWN_TICKS = 42;

/** Default player spawn tile near the central path and bridge. */
export const SPAWN_TILE = { x: 18, z: 20 } as const;

const LOG_DEFS: Partial<Record<ItemId, ItemDef>> = {
  pine_logs: {
    id: "pine_logs",
    name: "Pine logs",
    description: "Fragrant logs cut from a pine tree.",
    category: "log",
    color: "#8c5c32",
    accentColor: "#c79a6b",
    woodMaterial: "pine"
  },
  oak_logs: {
    id: "oak_logs",
    name: "Oak logs",
    description: "Logs cut from a sturdy oak tree.",
    category: "log",
    color: "#6e4724",
    accentColor: "#a97c4e",
    woodMaterial: "oak"
  },
  willow_logs: {
    id: "willow_logs",
    name: "Willow logs",
    description: "Supple logs cut from a weeping willow.",
    category: "log",
    color: "#7a6638",
    accentColor: "#b5a06b",
    woodMaterial: "willow"
  },
  cherry_logs: {
    id: "cherry_logs",
    name: "Cherry logs",
    description: "Warm-grained logs from a cherry blossom tree.",
    category: "log",
    color: "#9a4b4f",
    accentColor: "#d69499",
    woodMaterial: "cherry"
  },
  maple_logs: {
    id: "maple_logs",
    name: "Maple logs",
    description: "Dense logs cut from an autumn maple tree.",
    category: "log",
    color: "#a85a2a",
    accentColor: "#de996b",
    woodMaterial: "maple"
  },
  yew_logs: {
    id: "yew_logs",
    name: "Yew logs",
    description: "Prized, resilient logs cut from an ancient yew.",
    category: "log",
    color: "#4e3927",
    accentColor: "#8c6d51",
    woodMaterial: "yew"
  }
};

const ORE_DEFS: Partial<Record<ItemId, ItemDef>> = {
  copper_ore: {
    id: "copper_ore",
    name: "Copper ore",
    description: "A lump of unrefined copper ore.",
    category: "ore",
    color: "#6e6a66",
    accentColor: "#c87542",
    metalMaterial: "copper"
  },
  tin_ore: {
    id: "tin_ore",
    name: "Tin ore",
    description: "A lump of pale tin ore. Smelts with copper into bronze.",
    category: "ore",
    color: "#76726b",
    accentColor: "#b8b2a6"
  },
  iron_ore: {
    id: "iron_ore",
    name: "Iron ore",
    description: "A heavy chunk of iron-rich rock.",
    category: "ore",
    color: "#5f5b58",
    accentColor: "#9c5e49",
    metalMaterial: "iron"
  },
  silver_ore: {
    id: "silver_ore",
    name: "Silver ore",
    description: "Ore glinting with bright silver veins. Smelts into silver bars for crafting.",
    category: "ore",
    color: "#565f6e",
    accentColor: "#e8f2ff"
  },
  gold_ore: {
    id: "gold_ore",
    name: "Gold ore",
    description: "Heavy ore threaded with rich gold. Smelts into gold bars for fine jewelry.",
    category: "ore",
    color: "#6a645a",
    accentColor: "#e6b83c"
  },
  coal_ore: {
    id: "coal_ore",
    name: "Coal",
    description: "Dense black coal used to smelt stronger alloys.",
    category: "ore",
    color: "#4d4f52",
    accentColor: "#202326"
  },
  mithril_ore: {
    id: "mithril_ore",
    name: "Mithril ore",
    description: "A rare, shimmering blue-veined ore.",
    category: "ore",
    color: "#585f6b",
    accentColor: "#4a73c9",
    metalMaterial: "mithril"
  },
  clay: {
    id: "clay",
    name: "Clay",
    description: "Dry lump of clay. Click to soften for the potter's wheel.",
    category: "clay",
    color: "#a8825a",
    accentColor: "#cca87d"
  }
};

const BAR_DEFS: Partial<Record<ItemId, ItemDef>> = {
  ...Object.fromEntries(
    METAL_TIERS.map((metal) => {
      const id = `${metal.id}_bar` as ItemId;
      return [
        id,
        {
          id,
          name: `${metal.label} bar`,
          description: `A refined ingot of ${metal.label.toLowerCase()}, ready to forge at an anvil.`,
          category: "bar",
          color: metal.color,
          accentColor: metal.accentColor,
          metalMaterial: metal.id,
          tier: metal.tier
        } satisfies ItemDef
      ];
    })
  ),
  silver_bar: {
    id: "silver_bar",
    name: "Silver bar",
    description: "A gleaming bar of silver used for crafting jewelry and amulets.",
    category: "bar",
    color: "#b9c0c7",
    accentColor: "#e6ebf0"
  },
  gold_bar: {
    id: "gold_bar",
    name: "Gold bar",
    description: "A refined bar of gold prized for crafting fine amulets.",
    category: "bar",
    color: "#d4a63a",
    accentColor: "#f5d77f"
  }
};

const SHAFT_DEFS: Partial<Record<ItemId, ItemDef>> = Object.fromEntries(
  WOOD_TIERS.map((wood) => {
    const id = `${wood.id}_shaft` as ItemId;
    return [
      id,
      {
        id,
        name: `${wood.label} arrow shafts`,
        description: `Smooth wooden shafts carved from ${wood.label.toLowerCase()} logs.`,
        category: "arrow_shaft",
        color: wood.color,
        accentColor: wood.accentColor,
        woodMaterial: wood.id,
        tier: wood.tier,
        stackable: true
      } satisfies ItemDef
    ];
  })
);

const ARROWTIPS_DEFS: Partial<Record<ItemId, ItemDef>> = Object.fromEntries(
  METAL_TIERS.map((metal) => {
    const id = `${metal.id}_arrowtips` as ItemId;
    return [
      id,
      {
        id,
        name: `${metal.label} arrowtips`,
        description: `Forged ${metal.label.toLowerCase()} arrowheads ready to attach to shafts.`,
        category: "arrowtips",
        color: metal.color,
        accentColor: metal.accentColor,
        metalMaterial: metal.id,
        tier: metal.tier,
        stackable: true
      } satisfies ItemDef
    ];
  })
);

const LOOT_DEFS: Partial<Record<ItemId, ItemDef>> = {
  bones: {
    id: "bones",
    name: "Bones",
    description: "Remains from a defeated creature. Click to bury for Prayer XP.",
    category: "loot",
    color: "#e6dfd1",
    accentColor: "#c8bfad"
  },
  big_bones: {
    id: "big_bones",
    name: "Big bones",
    description: "Large, dense bones that grant extra Prayer XP when buried.",
    category: "loot",
    color: "#ebe5d8",
    accentColor: "#b5a890"
  },
  raw_chicken: {
    id: "raw_chicken",
    name: "Raw chicken",
    description: "Fresh poultry from a chicken.",
    category: "loot",
    color: "#e5a69c",
    accentColor: "#f2d6d0"
  },
  raw_meat: {
    id: "raw_meat",
    name: "Raw meat",
    description: "A scrap of raw meat.",
    category: "loot",
    color: "#b84a48",
    accentColor: "#e6a8a6"
  }
};

const FISH_AND_ROD_DEFS: Partial<Record<ItemId, ItemDef>> = {
  fishing_rod: {
    id: "fishing_rod",
    name: "Fishing rod",
    description: "A simple wooden pole for catching fish along the river.",
    category: "fishing_rod",
    color: "#8c6239",
    accentColor: "#d9e2ec",
    toolBeltSlot: "fishing_rod"
  },
  raw_shrimp: {
    id: "raw_shrimp",
    name: "Raw shrimp",
    description: "Some freshly caught shrimp.",
    category: "fish",
    color: "#d98c7c",
    accentColor: "#f2c3b8"
  },
  raw_trout: {
    id: "raw_trout",
    name: "Raw trout",
    description: "A spotted freshwater trout.",
    category: "fish",
    color: "#76948c",
    accentColor: "#b8d0c7"
  },
  raw_salmon: {
    id: "raw_salmon",
    name: "Raw salmon",
    description: "A sleek river salmon.",
    category: "fish",
    color: "#d47a6a",
    accentColor: "#e8b4a8"
  },
  raw_lobster: {
    id: "raw_lobster",
    name: "Raw lobster",
    description: "A prized crustacean with a tough shell.",
    category: "fish",
    color: "#9e4d42",
    accentColor: "#d97a6c"
  },
  raw_shark: {
    id: "raw_shark",
    name: "Raw shark",
    description: "A massive deep-water catch.",
    category: "fish",
    color: "#5f7082",
    accentColor: "#a8b8c8"
  }
};

const COOKED_FOOD_DEFS: Partial<Record<ItemId, ItemDef>> = {
  cooked_shrimp: {
    id: "cooked_shrimp",
    name: "Shrimp",
    description: "Lightly seared shrimp. Heals 3 HP.",
    category: "food",
    color: "#e07b55",
    accentColor: "#f7c4a6",
    healAmount: 3
  },
  cooked_chicken: {
    id: "cooked_chicken",
    name: "Cooked chicken",
    description: "Roast chicken cooked over a campfire. Heals 3 HP.",
    category: "food",
    color: "#c27d42",
    accentColor: "#e6b47e",
    healAmount: 3
  },
  cooked_meat: {
    id: "cooked_meat",
    name: "Cooked meat",
    description: "Savory cooked meat. Heals 4 HP.",
    category: "food",
    color: "#8c4a32",
    accentColor: "#c47d5e",
    healAmount: 4
  },
  cooked_trout: {
    id: "cooked_trout",
    name: "Trout",
    description: "A nicely cooked trout. Heals 5 HP.",
    category: "food",
    color: "#9c7a58",
    accentColor: "#d9ba94",
    healAmount: 5
  },
  cooked_salmon: {
    id: "cooked_salmon",
    name: "Salmon",
    description: "Flaky, tender river salmon. Heals 6 HP.",
    category: "food",
    color: "#d97a54",
    accentColor: "#f5b89a",
    healAmount: 6
  },
  cooked_lobster: {
    id: "cooked_lobster",
    name: "Lobster",
    description: "Bright red roasted lobster. Heals 8 HP.",
    category: "food",
    color: "#cc4533",
    accentColor: "#f08575",
    healAmount: 8
  },
  cooked_shark: {
    id: "cooked_shark",
    name: "Shark",
    description: "A hearty cooked shark fillet. Heals 10 HP.",
    category: "food",
    color: "#a86e4c",
    accentColor: "#dfb08f",
    healAmount: 10
  },
  pickled_shrimp: {
    id: "pickled_shrimp",
    name: "Pickled shrimp",
    description: "Shrimp preserved in a pottery jar. Heals 6 HP and returns the jar.",
    category: "food",
    color: "#d97b5c",
    accentColor: "#f7c4a6",
    healAmount: 6,
    returnsItemId: "jar"
  },
  chicken_stew: {
    id: "chicken_stew",
    name: "Chicken stew",
    description: "Warm stew served in a pottery bowl. Heals 7 HP and returns the bowl.",
    category: "food",
    color: "#b88246",
    accentColor: "#e6c38c",
    healAmount: 7,
    returnsItemId: "bowl"
  },
  meat_pie: {
    id: "meat_pie",
    name: "Meat pie",
    description: "A savory baked pie in a pottery dish. Heals 8 HP and returns the dish.",
    category: "food",
    color: "#c98b44",
    accentColor: "#8c4a2b",
    healAmount: 8,
    returnsItemId: "pie_dish"
  },
  fish_stew: {
    id: "fish_stew",
    name: "Fish stew",
    description: "Hearty trout stew in a pottery bowl. Heals 9 HP and returns the bowl.",
    category: "food",
    color: "#8f7a58",
    accentColor: "#d9c29c",
    healAmount: 9,
    returnsItemId: "bowl"
  },
  bread: {
    id: "bread",
    name: "Bread",
    description: "A warm, crusty loaf baked from milled flour. Heals 5 HP.",
    category: "food",
    color: "#c88a42",
    accentColor: "#f0cb8b",
    healAmount: 5
  },
  meat_pasty: {
    id: "meat_pasty",
    name: "Meat pasty",
    description: "Savory meat folded into flaky flour pastry. Heals 7 HP.",
    category: "food",
    color: "#be7e3b",
    accentColor: "#e6b873",
    healAmount: 7
  },
  fish_pie: {
    id: "fish_pie",
    name: "Fish pie",
    description: "Flaky trout pie baked in a pottery dish. Heals 10 HP and returns the dish.",
    category: "food",
    color: "#c99552",
    accentColor: "#e8d2a6",
    healAmount: 10,
    returnsItemId: "pie_dish"
  },
  hearty_pie: {
    id: "hearty_pie",
    name: "Hearty pie",
    description: "Rich salmon pie baked in a pottery dish. Heals 12 HP and returns the dish.",
    category: "food",
    color: "#c26c48",
    accentColor: "#efd0a2",
    healAmount: 12,
    returnsItemId: "pie_dish"
  },
  lobster_pie: {
    id: "lobster_pie",
    name: "Lobster pie",
    description: "Crisp golden lobster pie in a pottery dish. Heals 15 HP and returns the dish.",
    category: "food",
    color: "#b84f32",
    accentColor: "#f2c685",
    healAmount: 15,
    returnsItemId: "pie_dish"
  },
  burnt_food: {
    id: "burnt_food",
    name: "Burnt food",
    description: "Charred beyond saving.",
    category: "loot",
    color: "#2b2826",
    accentColor: "#4a4542"
  }
};

const ACCESSORY_DEFS: Partial<Record<ItemId, ItemDef>> = {
  traveler_cape: {
    id: "traveler_cape",
    name: "Traveler's cape",
    description: "A weathered cloak offering light protection on the road.",
    category: "cape",
    color: "#4d6b53",
    accentColor: "#9ab59f",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "cape",
    stats: {
      defenceBonus: 2
    }
  },
  bone_amulet: {
    id: "bone_amulet",
    name: "Bone amulet",
    description: "A carved charm strung on twine. Bolsters grit and defence.",
    category: "necklace",
    color: "#e6dfd1",
    accentColor: "#8c6d51",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: {
      strengthBonus: 1,
      defenceBonus: 2
    }
  },
  tinderbox: {
    id: "tinderbox",
    name: "Tinderbox",
    description: "Useful for lighting a fire from logs.",
    category: "tinderbox",
    color: "#8c5c32",
    accentColor: "#e88435",
    toolBeltSlot: "tinderbox"
  },
  chisel: {
    id: "chisel",
    name: "Chisel",
    description: "Used for cutting gems and crafting amulets.",
    category: "chisel",
    color: "#8b9198",
    accentColor: "#c2c7cc",
    toolBeltSlot: "chisel"
  },
  needle: {
    id: "needle",
    name: "Needle",
    description: "Used for stitching leather armor and capes.",
    category: "needle",
    color: "#b8c0c8",
    accentColor: "#e3e8ee",
    toolBeltSlot: "needle"
  }
};

const CRAFTING_DEFS: Partial<Record<ItemId, ItemDef>> = {
  soft_clay: {
    id: "soft_clay",
    name: "Soft clay",
    description: "Supple clay ready to shape on a potter's wheel.",
    category: "clay",
    color: "#96714d",
    accentColor: "#c29c73"
  },
  unfired_pot: {
    id: "unfired_pot",
    name: "Unfired pot",
    description: "A soft clay pot. Fire it in the furnace to harden.",
    category: "pottery",
    color: "#9c7651",
    accentColor: "#bf976f"
  },
  unfired_jar: {
    id: "unfired_jar",
    name: "Unfired jar",
    description: "A soft clay jar. Fire it in the furnace to harden.",
    category: "pottery",
    color: "#9c7651",
    accentColor: "#bf976f"
  },
  unfired_pie_dish: {
    id: "unfired_pie_dish",
    name: "Unfired pie dish",
    description: "A soft clay pie dish. Fire it in the furnace to harden.",
    category: "pottery",
    color: "#9c7651",
    accentColor: "#bf976f"
  },
  unfired_bowl: {
    id: "unfired_bowl",
    name: "Unfired bowl",
    description: "A soft clay bowl. Fire it in the furnace to harden.",
    category: "pottery",
    color: "#9c7651",
    accentColor: "#bf976f"
  },
  pot: {
    id: "pot",
    name: "Pot",
    description: "A fired ceramic pot for kitchen prep and storage.",
    category: "pottery",
    color: "#b56a43",
    accentColor: "#de956e"
  },
  jar: {
    id: "jar",
    name: "Jar",
    description: "A fired ceramic jar used to preserve food at a fire.",
    category: "pottery",
    color: "#b56a43",
    accentColor: "#de956e"
  },
  pie_dish: {
    id: "pie_dish",
    name: "Pie dish",
    description: "A fired ceramic dish used to bake pies at a fire.",
    category: "pottery",
    color: "#b56a43",
    accentColor: "#de956e"
  },
  bowl: {
    id: "bowl",
    name: "Bowl",
    description: "A fired ceramic bowl used for hearty stews at a fire.",
    category: "pottery",
    color: "#b56a43",
    accentColor: "#de956e"
  },
  cowhide: {
    id: "cowhide",
    name: "Cowhide",
    description: "A tough hide. Click to tan into leather.",
    category: "hide",
    color: "#7a583a",
    accentColor: "#b89572"
  },
  leather: {
    id: "leather",
    name: "Leather",
    description: "Tanned leather ready to stitch into armor or capes.",
    category: "hide",
    color: "#8f5f32",
    accentColor: "#c4915e"
  },
  leather_cowl: {
    id: "leather_cowl",
    name: "Leather cowl",
    description: "A fitted hood offering light ranged and melee protection.",
    category: "helmet",
    color: "#8f5f32",
    accentColor: "#c4915e",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "head",
    stats: { defenceBonus: 3, rangedBonus: 2 }
  },
  leather_body: {
    id: "leather_body",
    name: "Leather body",
    description: "Flexible stitched armor favored by archers.",
    category: "platebody",
    color: "#8f5f32",
    accentColor: "#c4915e",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "chest",
    stats: { defenceBonus: 6, rangedBonus: 4 }
  },
  leather_chaps: {
    id: "leather_chaps",
    name: "Leather chaps",
    description: "Light leg guards stitched from tanned leather.",
    category: "platelegs",
    color: "#8f5f32",
    accentColor: "#c4915e",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "legs",
    stats: { defenceBonus: 4, rangedBonus: 3 }
  },
  leather_cape: {
    id: "leather_cape",
    name: "Leather cape",
    description: "A sturdy traveler's cloak crafted from leather.",
    category: "cape",
    color: "#7a5029",
    accentColor: "#b8824d",
    tier: 2,
    requiredLevel: 1,
    equipSlot: "cape",
    stats: { defenceBonus: 4 }
  },
  uncut_sapphire: {
    id: "uncut_sapphire",
    name: "Uncut sapphire",
    description: "A rough blue gem. Cut it with a chisel.",
    category: "gem",
    color: "#3f65a8",
    accentColor: "#7aa4eb"
  },
  uncut_emerald: {
    id: "uncut_emerald",
    name: "Uncut emerald",
    description: "A rough green gem. Cut it with a chisel.",
    category: "gem",
    color: "#2f8c54",
    accentColor: "#6fd195"
  },
  uncut_ruby: {
    id: "uncut_ruby",
    name: "Uncut ruby",
    description: "A rough crimson gem. Cut it with a chisel.",
    category: "gem",
    color: "#a83440",
    accentColor: "#e87681"
  },
  sapphire: {
    id: "sapphire",
    name: "Sapphire",
    description: "A gleaming cut sapphire.",
    category: "gem",
    color: "#3a7bd5",
    accentColor: "#a6d0ff"
  },
  emerald: {
    id: "emerald",
    name: "Emerald",
    description: "A gleaming cut emerald.",
    category: "gem",
    color: "#28a760",
    accentColor: "#94f0ba"
  },
  ruby: {
    id: "ruby",
    name: "Ruby",
    description: "A gleaming cut ruby.",
    category: "gem",
    color: "#cf2e3e",
    accentColor: "#ff9ca6"
  },
  sapphire_amulet: {
    id: "sapphire_amulet",
    name: "Sapphire amulet",
    description: "A finely set sapphire charm. Boosts Defence and Ranged.",
    category: "necklace",
    color: "#3a7bd5",
    accentColor: "#d7dce2",
    tier: 2,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { defenceBonus: 4, rangedBonus: 2 }
  },
  emerald_amulet: {
    id: "emerald_amulet",
    name: "Emerald amulet",
    description: "A vivid emerald charm. Boosts Attack and Defence.",
    category: "necklace",
    color: "#28a760",
    accentColor: "#e6b83c",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { attackBonus: 3, defenceBonus: 5 }
  },
  ruby_amulet: {
    id: "ruby_amulet",
    name: "Ruby amulet",
    description: "A fiery ruby charm. Boosts Strength and Defence.",
    category: "necklace",
    color: "#cf2e3e",
    accentColor: "#e6b83c",
    tier: 4,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { strengthBonus: 5, defenceBonus: 6 }
  },
  amulet_of_magic: {
    id: "amulet_of_magic",
    name: "Amulet of Magic",
    description: "An enchanted sapphire amulet humming with arcane power.",
    category: "necklace",
    color: "#5aa7ff",
    accentColor: "#f2d26b",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { magicBonus: 6, manaBonus: 3, defenceBonus: 4, rangedBonus: 2 }
  },
  amulet_of_defence: {
    id: "amulet_of_defence",
    name: "Amulet of Defence",
    description: "An enchanted emerald amulet that wards off blows.",
    category: "necklace",
    color: "#3fd67e",
    accentColor: "#f2d26b",
    tier: 4,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { attackBonus: 4, defenceBonus: 9 }
  },
  amulet_of_strength: {
    id: "amulet_of_strength",
    name: "Amulet of Strength",
    description: "An enchanted ruby amulet burning with martial fury.",
    category: "necklace",
    color: "#ff4f62",
    accentColor: "#f2d26b",
    tier: 5,
    requiredLevel: 1,
    equipSlot: "necklace",
    stats: { strengthBonus: 9, defenceBonus: 7 }
  }
};

const MAGIC_DEFS: Partial<Record<ItemId, ItemDef>> = {
  air_rune: {
    id: "air_rune",
    name: "Air rune",
    description: "A stone tablet humming with elemental air.",
    category: "rune",
    color: "#e6eef2",
    accentColor: "#9cc9e8",
    stackable: true
  },
  water_rune: {
    id: "water_rune",
    name: "Water rune",
    description: "A smooth tablet pulsing with elemental water.",
    category: "rune",
    color: "#d4e6f5",
    accentColor: "#2f85e8",
    stackable: true
  },
  earth_rune: {
    id: "earth_rune",
    name: "Earth rune",
    description: "A heavy tablet etched with elemental earth.",
    category: "rune",
    color: "#d4c3aa",
    accentColor: "#8f6234",
    stackable: true
  },
  fire_rune: {
    id: "fire_rune",
    name: "Fire rune",
    description: "A warm tablet glowing with elemental fire.",
    category: "rune",
    color: "#ead2c4",
    accentColor: "#e65327",
    stackable: true
  },
  rune_pouch: {
    id: "rune_pouch",
    name: "Rune pouch",
    description: "Stores your elemental runes neatly on your tool belt.",
    category: "rune_pouch",
    color: "#5b3f73",
    accentColor: "#d9b8ff",
    toolBeltSlot: "rune_pouch"
  },
  coins: {
    id: "coins",
    name: "Coins",
    description: "Lovely money! The single currency used across the realm.",
    category: "coins",
    color: "#d9a92b",
    accentColor: "#fff09c",
    stackable: true
  },
  coin_pouch: {
    id: "coin_pouch",
    name: "Coin pouch",
    description: "Stores your coins neatly on your tool belt.",
    category: "coin_pouch",
    color: "#8c6132",
    accentColor: "#f0c850",
    toolBeltSlot: "coin_pouch"
  },
  wheat: {
    id: "wheat",
    name: "Wheat",
    description: "A golden sheaf of grain. Mill it at the grain mill for flour.",
    category: "crop",
    color: "#d9b44a",
    accentColor: "#f5dc82"
  },
  flour: {
    id: "flour",
    name: "Flour",
    description: "Freshly milled flour ready for baking.",
    category: "crop",
    color: "#ede6d6",
    accentColor: "#c9bfa8"
  },
  wooden_staff: {
    id: "wooden_staff",
    name: "Wooden staff",
    description: "A simple oak staff carved to focus basic spells.",
    category: "staff",
    color: "#7a5230",
    accentColor: "#c49a6c",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 4, defenceBonus: 1, manaBonus: 1 }
  },
  apprentice_staff: {
    id: "apprentice_staff",
    name: "Apprentice staff",
    description: "A polished focus tipped with a pale mana crystal.",
    category: "staff",
    color: "#5c4330",
    accentColor: "#7ec8ff",
    tier: 2,
    requiredLevel: 10,
    equipSlot: "weapon",
    stats: { magicBonus: 8, defenceBonus: 2, manaBonus: 2 }
  },
  apprentice_wand: {
    id: "apprentice_wand",
    name: "Apprentice wand",
    description: "A nimble one-handed wand tipped with a faint spark.",
    category: "staff",
    color: "#735336",
    accentColor: "#b8e6ff",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 4, defenceBonus: 1, manaBonus: 2 }
  },
  oak_wand: {
    id: "oak_wand",
    name: "Oak wand",
    description: "A sturdy oak wand inlaid with silver wire.",
    category: "staff",
    color: "#6b4728",
    accentColor: "#7ec8ff",
    tier: 2,
    requiredLevel: 10,
    equipSlot: "weapon",
    stats: { magicBonus: 7, defenceBonus: 1, manaBonus: 3 }
  },
  willow_wand: {
    id: "willow_wand",
    name: "Willow wand",
    description: "A supple willow wand humming with arcane energy.",
    category: "staff",
    color: "#556b4f",
    accentColor: "#6be5c8",
    tier: 3,
    requiredLevel: 25,
    equipSlot: "weapon",
    stats: { magicBonus: 12, defenceBonus: 2, manaBonus: 5 }
  },
  arcane_wand: {
    id: "arcane_wand",
    name: "Arcane wand",
    description: "A masterwork royal wand crowned with a star-cut crystal.",
    category: "staff",
    color: "#3f2e78",
    accentColor: "#c88cff",
    tier: 4,
    requiredLevel: 40,
    equipSlot: "weapon",
    stats: { magicBonus: 18, defenceBonus: 2, manaBonus: 7 }
  },
  staff_of_air: {
    id: "staff_of_air",
    name: "Staff of air",
    description: "Provides unlimited air runes while equipped.",
    category: "staff",
    color: "#756a5c",
    accentColor: "#d9f3ff",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 10, defenceBonus: 2, manaBonus: 3 }
  },
  staff_of_water: {
    id: "staff_of_water",
    name: "Staff of water",
    description: "Provides unlimited water runes while equipped.",
    category: "staff",
    color: "#4a5d75",
    accentColor: "#4da6ff",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 10, defenceBonus: 2, manaBonus: 3 }
  },
  staff_of_earth: {
    id: "staff_of_earth",
    name: "Staff of earth",
    description: "Provides unlimited earth runes while equipped.",
    category: "staff",
    color: "#5e4c36",
    accentColor: "#b88a4a",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 10, defenceBonus: 2, manaBonus: 3 }
  },
  staff_of_fire: {
    id: "staff_of_fire",
    name: "Staff of fire",
    description: "Provides unlimited fire runes while equipped.",
    category: "staff",
    color: "#5e3d33",
    accentColor: "#ff6b35",
    tier: 3,
    requiredLevel: 1,
    equipSlot: "weapon",
    stats: { magicBonus: 10, defenceBonus: 2, manaBonus: 3 }
  },
  novice_tome: {
    id: "novice_tome",
    name: "Novice tome",
    description: "A leather-bound primer held in the off-hand.",
    category: "spellbook",
    color: "#4d6fa8",
    accentColor: "#d9c282",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "shield",
    stats: { magicBonus: 3, defenceBonus: 1, manaBonus: 1 }
  },
  scholars_grimoire: {
    id: "scholars_grimoire",
    name: "Scholar's grimoire",
    description: "An inscribed spellbook that steadies casting and adds mana.",
    category: "spellbook",
    color: "#3d2f6e",
    accentColor: "#e6c66e",
    tier: 2,
    requiredLevel: 15,
    equipSlot: "shield",
    stats: { magicBonus: 7, defenceBonus: 3, manaBonus: 3 }
  },
  royal_grimoire: {
    id: "royal_grimoire",
    name: "Royal grimoire",
    description: "A priceless volume stolen from the Royal Library's east stack.",
    category: "spellbook",
    color: "#6b1f2e",
    accentColor: "#f0c85a"
  },
  wizard_hat: {
    id: "wizard_hat",
    name: "Wizard hat",
    description: "A pointed blue hat favored by apprentice mages.",
    category: "robe_hat",
    color: "#2b59a2",
    accentColor: "#78a9f5",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "head",
    stats: { magicBonus: 2, defenceBonus: 1, manaBonus: 1 }
  },
  wizard_robe: {
    id: "wizard_robe",
    name: "Wizard robe",
    description: "Light cloth vestments woven for arcane focus.",
    category: "robe_top",
    color: "#2b59a2",
    accentColor: "#78a9f5",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "chest",
    stats: { magicBonus: 5, defenceBonus: 3, manaBonus: 2 }
  },
  wizard_skirt: {
    id: "wizard_skirt",
    name: "Wizard skirt",
    description: "Flowing lower robes stitched for effortless casting.",
    category: "robe_bottom",
    color: "#2b59a2",
    accentColor: "#78a9f5",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "legs",
    stats: { magicBonus: 3, defenceBonus: 2, manaBonus: 1 }
  },
  wizard_cape: {
    id: "wizard_cape",
    name: "Wizard cape",
    description: "A trimmed mantle that gently bolsters spellcasting.",
    category: "cape",
    color: "#244785",
    accentColor: "#e0c26b",
    tier: 1,
    requiredLevel: 1,
    equipSlot: "cape",
    stats: { magicBonus: 2, defenceBonus: 2, manaBonus: 1 }
  },
  mystic_hat: {
    id: "mystic_hat",
    name: "Mystic hat",
    description: "Gold-trimmed teal headwear imbued with arcane threads.",
    category: "robe_hat",
    color: "#1e7a7d",
    accentColor: "#e6c66e",
    tier: 2,
    requiredLevel: 25,
    equipSlot: "head",
    stats: { magicBonus: 5, defenceBonus: 3, manaBonus: 2 }
  },
  mystic_robe: {
    id: "mystic_robe",
    name: "Mystic robe",
    description: "Enchanted vestments that significantly expand mana.",
    category: "robe_top",
    color: "#1e7a7d",
    accentColor: "#e6c66e",
    tier: 2,
    requiredLevel: 25,
    equipSlot: "chest",
    stats: { magicBonus: 10, defenceBonus: 7, manaBonus: 4 }
  },
  mystic_skirt: {
    id: "mystic_skirt",
    name: "Mystic skirt",
    description: "Fine arcane lower robes lined with golden runes.",
    category: "robe_bottom",
    color: "#1e7a7d",
    accentColor: "#e6c66e",
    tier: 2,
    requiredLevel: 25,
    equipSlot: "legs",
    stats: { magicBonus: 7, defenceBonus: 4, manaBonus: 2 }
  }
};

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  ...LOG_DEFS,
  ...ORE_DEFS,
  ...BAR_DEFS,
  ...SHAFT_DEFS,
  ...ARROWTIPS_DEFS,
  ...LOOT_DEFS,
  ...FISH_AND_ROD_DEFS,
  ...COOKED_FOOD_DEFS,
  ...ACCESSORY_DEFS,
  ...CRAFTING_DEFS,
  ...MAGIC_DEFS,
  ...buildEquipmentDefs()
} as Record<ItemId, ItemDef>;

export const WORLD_OBJECT_DEFS: Record<WorldObjectKind, WorldObjectDef> = {
  pine_tree: {
    kind: "pine_tree",
    name: "Pine tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 1,
    chopIntervalTicks: 4,
    baseChopChance: 0.45,
    chopChancePerLevel: 0.015,
    respawnTicks: 8,
    xpReward: 25,
    logItemId: "pine_logs"
  },
  oak_tree: {
    kind: "oak_tree",
    name: "Oak tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 15,
    chopIntervalTicks: 4,
    baseChopChance: 0.35,
    chopChancePerLevel: 0.012,
    respawnTicks: 12,
    xpReward: 37.5,
    logItemId: "oak_logs"
  },
  willow_tree: {
    kind: "willow_tree",
    name: "Willow tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 30,
    chopIntervalTicks: 4,
    baseChopChance: 0.3,
    chopChancePerLevel: 0.011,
    respawnTicks: 14,
    xpReward: 67.5,
    logItemId: "willow_logs"
  },
  cherry_tree: {
    kind: "cherry_tree",
    name: "Cherry tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 45,
    chopIntervalTicks: 4,
    baseChopChance: 0.26,
    chopChancePerLevel: 0.01,
    respawnTicks: 16,
    xpReward: 92.5,
    logItemId: "cherry_logs"
  },
  maple_tree: {
    kind: "maple_tree",
    name: "Maple tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 60,
    chopIntervalTicks: 4,
    baseChopChance: 0.22,
    chopChancePerLevel: 0.009,
    respawnTicks: 20,
    xpReward: 120,
    logItemId: "maple_logs"
  },
  yew_tree: {
    kind: "yew_tree",
    name: "Yew tree",
    solid: true,
    interactLabel: "Chop down",
    woodcuttingLevel: 75,
    chopIntervalTicks: 4,
    baseChopChance: 0.18,
    chopChancePerLevel: 0.008,
    respawnTicks: 28,
    xpReward: 175,
    logItemId: "yew_logs"
  },
  copper_rock: {
    kind: "copper_rock",
    name: "Copper rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 1,
    mineIntervalTicks: 4,
    baseMineChance: 0.5,
    mineChancePerLevel: 0.015,
    respawnTicks: 6,
    xpReward: 17.5,
    oreItemId: "copper_ore"
  },
  tin_rock: {
    kind: "tin_rock",
    name: "Tin rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 1,
    mineIntervalTicks: 4,
    baseMineChance: 0.5,
    mineChancePerLevel: 0.015,
    respawnTicks: 6,
    xpReward: 17.5,
    oreItemId: "tin_ore"
  },
  iron_rock: {
    kind: "iron_rock",
    name: "Iron rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 15,
    mineIntervalTicks: 4,
    baseMineChance: 0.36,
    mineChancePerLevel: 0.012,
    respawnTicks: 9,
    xpReward: 35,
    oreItemId: "iron_ore"
  },
  silver_rock: {
    kind: "silver_rock",
    name: "Silver rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 20,
    mineIntervalTicks: 4,
    baseMineChance: 0.32,
    mineChancePerLevel: 0.011,
    respawnTicks: 12,
    xpReward: 40,
    oreItemId: "silver_ore"
  },
  gold_rock: {
    kind: "gold_rock",
    name: "Gold rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 40,
    mineIntervalTicks: 4,
    baseMineChance: 0.24,
    mineChancePerLevel: 0.009,
    respawnTicks: 16,
    xpReward: 65,
    oreItemId: "gold_ore"
  },
  coal_rock: {
    kind: "coal_rock",
    name: "Coal rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 30,
    mineIntervalTicks: 4,
    baseMineChance: 0.28,
    mineChancePerLevel: 0.01,
    respawnTicks: 14,
    xpReward: 50,
    oreItemId: "coal_ore"
  },
  mithril_rock: {
    kind: "mithril_rock",
    name: "Mithril rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 55,
    mineIntervalTicks: 4,
    baseMineChance: 0.2,
    mineChancePerLevel: 0.008,
    respawnTicks: 22,
    xpReward: 80,
    oreItemId: "mithril_ore"
  },
  shrimp_spot: {
    kind: "shrimp_spot",
    name: "Shrimp spot",
    solid: true,
    interactLabel: "Fish",
    fishingLevel: 1,
    fishIntervalTicks: 4,
    baseFishChance: 0.55,
    fishChancePerLevel: 0.015,
    xpReward: 10,
    fishItemId: "raw_shrimp"
  },
  trout_spot: {
    kind: "trout_spot",
    name: "Trout spot",
    solid: true,
    interactLabel: "Fish",
    fishingLevel: 15,
    fishIntervalTicks: 4,
    baseFishChance: 0.38,
    fishChancePerLevel: 0.012,
    xpReward: 25,
    fishItemId: "raw_trout"
  },
  salmon_spot: {
    kind: "salmon_spot",
    name: "Salmon spot",
    solid: true,
    interactLabel: "Fish",
    fishingLevel: 30,
    fishIntervalTicks: 4,
    baseFishChance: 0.3,
    fishChancePerLevel: 0.01,
    xpReward: 45,
    fishItemId: "raw_salmon"
  },
  lobster_spot: {
    kind: "lobster_spot",
    name: "Lobster spot",
    solid: true,
    interactLabel: "Fish",
    fishingLevel: 45,
    fishIntervalTicks: 4,
    baseFishChance: 0.24,
    fishChancePerLevel: 0.008,
    xpReward: 70,
    fishItemId: "raw_lobster"
  },
  shark_spot: {
    kind: "shark_spot",
    name: "Shark spot",
    solid: true,
    interactLabel: "Fish",
    fishingLevel: 60,
    fishIntervalTicks: 4,
    baseFishChance: 0.18,
    fishChancePerLevel: 0.007,
    xpReward: 110,
    fishItemId: "raw_shark"
  },
  furnace: {
    kind: "furnace",
    name: "Furnace",
    solid: true,
    interactLabel: "Use"
  },
  anvil: {
    kind: "anvil",
    name: "Anvil",
    solid: true,
    interactLabel: "Use"
  },
  potter_wheel: {
    kind: "potter_wheel",
    name: "Potter's wheel",
    solid: true,
    interactLabel: "Shape clay at"
  },
  clay_rock: {
    kind: "clay_rock",
    name: "Clay rock",
    solid: true,
    interactLabel: "Mine",
    miningLevel: 1,
    mineIntervalTicks: 4,
    baseMineChance: 0.58,
    mineChancePerLevel: 0.015,
    respawnTicks: 5,
    xpReward: 10,
    oreItemId: "clay"
  },
  altar: {
    kind: "altar",
    name: "Altar",
    solid: true,
    interactLabel: "Pray at"
  },
  well: {
    kind: "well",
    name: "Town well",
    solid: true,
    interactLabel: "Soften clay at"
  },
  grain_mill: {
    kind: "grain_mill",
    name: "Grain mill",
    solid: true,
    interactLabel: "Mill wheat at"
  },
  wheat: {
    kind: "wheat",
    name: "Wheat",
    solid: false,
    interactLabel: "Pick",
    respawnTicks: 10
  },
  chest: {
    kind: "chest",
    name: "Personal chest",
    solid: true,
    interactLabel: "Open"
  },
  bank_booth: {
    kind: "bank_booth",
    name: "Bank booth",
    solid: true,
    interactLabel: "Open bank"
  },
  town_wall: {
    kind: "town_wall",
    name: "Stone wall",
    solid: true
  },
  timber_wall: {
    kind: "timber_wall",
    name: "Timber wall",
    solid: true
  },
  fence: {
    kind: "fence",
    name: "Wooden fence",
    solid: true
  },
  lantern: {
    kind: "lantern",
    name: "Street lantern",
    solid: true
  },
  ship: {
    kind: "ship",
    name: "Royal Merchant Ship",
    solid: true
  },
  rail_track: {
    kind: "rail_track",
    name: "Mine cart track",
    solid: false
  },
  mine_cart: {
    kind: "mine_cart",
    name: "Mine cart",
    solid: true
  },
  hay_bale: {
    kind: "hay_bale",
    name: "Hay bale",
    solid: true
  },
  crate: {
    kind: "crate",
    name: "Wooden crate",
    solid: true
  },
  barrel: {
    kind: "barrel",
    name: "Oak barrel",
    solid: true
  },
  market_stall: {
    kind: "market_stall",
    name: "Market stall",
    solid: true
  },
  range: {
    kind: "range",
    name: "Cooking range",
    solid: true,
    interactLabel: "Cook"
  },
  carpet: {
    kind: "carpet",
    name: "Royal carpet",
    solid: false
  },
  dining_table: {
    kind: "dining_table",
    name: "Banquet table",
    solid: true
  },
  chair: {
    kind: "chair",
    name: "Oak chair",
    solid: true
  },
  throne: {
    kind: "throne",
    name: "Royal throne",
    solid: true
  },
  armor_stand: {
    kind: "armor_stand",
    name: "Knight's armor",
    solid: true
  },
  cupboard: {
    kind: "cupboard",
    name: "Kitchen cupboard",
    solid: true
  },
  shelf: {
    kind: "shelf",
    name: "Pantry shelves",
    solid: true
  },
  bookshelf: {
    kind: "bookshelf",
    name: "Library bookshelf",
    solid: true
  },
  stairs_up: {
    kind: "stairs_up",
    name: "Castle stairs",
    solid: true,
    interactLabel: "Climb-up"
  },
  stairs_down: {
    kind: "stairs_down",
    name: "Castle stairs",
    solid: true,
    interactLabel: "Climb-down"
  },
  rock: {
    kind: "rock",
    name: "Rock",
    solid: true
  },
  campfire: {
    kind: "campfire",
    name: "Campfire",
    solid: true,
    interactLabel: "Cook at"
  }
};

/**
 * Compute the cumulative XP required to reach a given level using the OSRS
 * exponential experience curve (levels 1 through 99).
 */
export function xpForLevel(level: number): number {
  let points = 0;
  for (let lvl = 1; lvl < level; lvl++) {
    points += Math.floor(lvl + 300 * Math.pow(2, lvl / 7));
  }
  return Math.floor(points / 4);
}

/**
 * Derive the current skill level (1-99) from cumulative XP.
 */
export function levelForXp(xp: number): number {
  for (let lvl = 99; lvl >= 1; lvl--) {
    if (xp >= xpForLevel(lvl)) {
      return lvl;
    }
  }
  return 1;
}

/**
 * Compute the player's OSRS-style Combat Level (3..126).
 */
export function computeCombatLevel(skills: {
  readonly attack: { readonly level: number };
  readonly strength: { readonly level: number };
  readonly defence: { readonly level: number };
  readonly hitpoints: { readonly level: number };
  readonly prayer: { readonly level: number };
  readonly ranged: { readonly level: number };
  readonly magic: { readonly level: number };
}): number {
  const base =
    0.25 *
    (skills.defence.level + skills.hitpoints.level + Math.floor(skills.prayer.level / 2));
  const melee = 0.325 * (skills.attack.level + skills.strength.level);
  const ranged = 0.325 * Math.floor(skills.ranged.level * 1.5);
  const magic = 0.325 * Math.floor(skills.magic.level * 1.5);
  return Math.max(3, Math.floor(base + Math.max(melee, ranged, magic)));
}

/**
 * Return the classic OSRS threat-level hex color for an enemy relative to the
 * player's current combat level.
 */
export function getThreatColor(playerCombatLevel: number, enemyCombatLevel: number): string {
  const diff = enemyCombatLevel - playerCombatLevel;
  if (diff <= -10) return "#22d645";
  if (diff <= -4) return "#7ee830";
  if (diff <= -1) return "#c8f030";
  if (diff === 0) return "#ffd93b";
  if (diff <= 3) return "#ffa226";
  if (diff <= 6) return "#ff6426";
  return "#ff2c2c";
}

/**
 * Compute the tick interval between +1 HP regenerations (out of combat).
 * Scales from 19 ticks (Lvl 10) down to 6 ticks (Lvl 99), floored at 4 ticks.
 *
 * :param hitpointsLevel: Current Hitpoints skill level (1-99).
 * :return: Number of simulation ticks per +1 HP recovered.
 */
export function computeHpRegenIntervalTicks(hitpointsLevel: number): number {
  return Math.max(4, Math.round(20 - Math.max(1, hitpointsLevel) / 7));
}
