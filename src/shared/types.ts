export interface TileCoord {
  readonly x: number;
  readonly z: number;
}

export type TerrainType = "grass" | "dirt" | "water" | "bridge" | "stone";

export interface TileData {
  readonly x: number;
  readonly z: number;
  readonly terrain: TerrainType;
  readonly elevation: number;
  readonly walkable: boolean;
}

export type WorldObjectKind =
  | "pine_tree"
  | "oak_tree"
  | "willow_tree"
  | "cherry_tree"
  | "maple_tree"
  | "yew_tree"
  | "copper_rock"
  | "tin_rock"
  | "iron_rock"
  | "silver_rock"
  | "coal_rock"
  | "gold_rock"
  | "mithril_rock"
  | "clay_rock"
  | "shrimp_spot"
  | "trout_spot"
  | "salmon_spot"
  | "lobster_spot"
  | "shark_spot"
  | "furnace"
  | "anvil"
  | "potter_wheel"
  | "altar"
  | "well"
  | "grain_mill"
  | "wheat"
  | "chest"
  | "bank_booth"
  | "town_wall"
  | "timber_wall"
  | "fence"
  | "lantern"
  | "ship"
  | "rail_track"
  | "mine_cart"
  | "hay_bale"
  | "crate"
  | "barrel"
  | "market_stall"
  | "range"
  | "carpet"
  | "dining_table"
  | "chair"
  | "throne"
  | "armor_stand"
  | "cupboard"
  | "shelf"
  | "bookshelf"
  | "stairs_up"
  | "stairs_down"
  | "rock"
  | "campfire";

export interface WorldObjectDef {
  readonly kind: WorldObjectKind;
  readonly name: string;
  readonly solid: boolean;
  readonly interactLabel?: string;
  readonly woodcuttingLevel?: number;
  /** Ticks between each harvest success roll while chopping. */
  readonly chopIntervalTicks?: number;
  /** Base harvest success probability at the tree's minimum level (0-1). */
  readonly baseChopChance?: number;
  /** Bonus success probability per Woodcutting level above the requirement. */
  readonly chopChancePerLevel?: number;
  readonly logItemId?: ItemId;
  readonly miningLevel?: number;
  /** Ticks between each harvest success roll while mining. */
  readonly mineIntervalTicks?: number;
  /** Base harvest success probability at the rock's minimum level (0-1). */
  readonly baseMineChance?: number;
  /** Bonus success probability per Mining level above the requirement. */
  readonly mineChancePerLevel?: number;
  readonly oreItemId?: ItemId;
  readonly fishingLevel?: number;
  readonly fishIntervalTicks?: number;
  readonly baseFishChance?: number;
  readonly fishChancePerLevel?: number;
  readonly fishItemId?: ItemId;
  readonly respawnTicks?: number;
  readonly xpReward?: number;
}

export interface WorldObjectState {
  readonly id: number;
  readonly kind: WorldObjectKind;
  readonly x: number;
  readonly z: number;
  depleted: boolean;
  respawnAtTick: number;
}

export type MetalMaterial =
  | "copper"
  | "bronze"
  | "iron"
  | "steel"
  | "dwarven_steel"
  | "mithril";

export type WoodMaterial = "pine" | "oak" | "willow" | "cherry" | "maple" | "yew";

export type ItemCategory =
  | "log"
  | "ore"
  | "bar"
  | "arrow_shaft"
  | "arrowtips"
  | "loot"
  | "fish"
  | "food"
  | "fishing_rod"
  | "tinderbox"
  | "chisel"
  | "needle"
  | "clay"
  | "pottery"
  | "hide"
  | "crop"
  | "gem"
  | "pickaxe"
  | "wood_axe"
  | "knife"
  | "bow"
  | "arrow"
  | "sword"
  | "mace"
  | "round_shield"
  | "battle_shield"
  | "kite_shield"
  | "battle_axe"
  | "helmet"
  | "platebody"
  | "platelegs"
  | "cape"
  | "necklace"
  | "rune"
  | "rune_pouch"
  | "coins"
  | "coin_pouch"
  | "staff"
  | "spellbook"
  | "robe_hat"
  | "robe_top"
  | "robe_bottom";

export type EquipmentSlot =
  | "head"
  | "cape"
  | "necklace"
  | "chest"
  | "weapon"
  | "shield"
  | "legs"
  | "ammo";

export type ToolBeltSlot =
  | "wood_axe"
  | "pickaxe"
  | "knife"
  | "fishing_rod"
  | "tinderbox"
  | "chisel"
  | "needle"
  | "rune_pouch"
  | "coin_pouch";

export interface ItemStats {
  readonly attackBonus?: number;
  readonly strengthBonus?: number;
  readonly rangedBonus?: number;
  readonly magicBonus?: number;
  readonly manaBonus?: number;
  readonly defenceBonus?: number;
  readonly chopChanceBonus?: number;
  readonly miningChanceBonus?: number;
}

export type LogItemId = `${WoodMaterial}_logs`;
export type PickaxeItemId = `${MetalMaterial}_pickaxe`;
export type WoodAxeItemId = `${MetalMaterial}_axe`;
export type KnifeItemId = `${MetalMaterial}_knife`;
export type SwordItemId = `${MetalMaterial}_sword`;
export type MaceItemId = `${MetalMaterial}_mace`;
export type BattleAxeItemId = `${MetalMaterial}_battle_axe`;
export type RoundShieldItemId = `${WoodMaterial}_round_shield`;
export type BattleShieldItemId = `${MetalMaterial}_battle_shield`;
export type KiteShieldItemId = `${MetalMaterial}_kite_shield`;
export type HelmetItemId = `${MetalMaterial}_helmet`;
export type PlatebodyItemId = `${MetalMaterial}_platebody`;
export type PlatelegsItemId = `${MetalMaterial}_platelegs`;
export type BowItemId = `${WoodMaterial}_bow`;
export type ArrowItemId = `${WoodMaterial}_${MetalMaterial}_arrow`;

export type OreItemId =
  | "copper_ore"
  | "tin_ore"
  | "iron_ore"
  | "silver_ore"
  | "coal_ore"
  | "gold_ore"
  | "mithril_ore"
  | "clay";

export type BarItemId = `${MetalMaterial}_bar` | "silver_bar" | "gold_bar";
export type ArrowShaftItemId = `${WoodMaterial}_shaft`;
export type ArrowtipsItemId = `${MetalMaterial}_arrowtips`;

export type LootItemId = "bones" | "big_bones" | "raw_chicken" | "raw_meat";
export type FishItemId =
  | "raw_shrimp"
  | "raw_trout"
  | "raw_salmon"
  | "raw_lobster"
  | "raw_shark";

export type CookedItemId =
  | "cooked_shrimp"
  | "cooked_chicken"
  | "cooked_meat"
  | "cooked_trout"
  | "cooked_salmon"
  | "cooked_lobster"
  | "cooked_shark"
  | "pickled_shrimp"
  | "chicken_stew"
  | "meat_pie"
  | "fish_stew"
  | "bread"
  | "meat_pasty"
  | "fish_pie"
  | "hearty_pie"
  | "lobster_pie"
  | "burnt_food";

export type PotteryItemId =
  | "soft_clay"
  | "unfired_pot"
  | "unfired_jar"
  | "unfired_pie_dish"
  | "unfired_bowl"
  | "pot"
  | "jar"
  | "pie_dish"
  | "bowl";

export type CraftingMaterialItemId =
  | "cowhide"
  | "leather"
  | "uncut_sapphire"
  | "uncut_emerald"
  | "uncut_ruby"
  | "sapphire"
  | "emerald"
  | "ruby";

export type CraftedGearItemId =
  | "leather_cowl"
  | "leather_body"
  | "leather_chaps"
  | "leather_cape"
  | "sapphire_amulet"
  | "emerald_amulet"
  | "ruby_amulet"
  | "amulet_of_magic"
  | "amulet_of_defence"
  | "amulet_of_strength";

export type RuneItemId =
  | "air_rune"
  | "water_rune"
  | "earth_rune"
  | "fire_rune";

export type MagicGearItemId =
  | "wooden_staff"
  | "apprentice_staff"
  | "apprentice_wand"
  | "oak_wand"
  | "willow_wand"
  | "arcane_wand"
  | "staff_of_air"
  | "staff_of_water"
  | "staff_of_earth"
  | "staff_of_fire"
  | "novice_tome"
  | "scholars_grimoire"
  | "wizard_hat"
  | "wizard_robe"
  | "wizard_skirt"
  | "wizard_cape"
  | "mystic_hat"
  | "mystic_robe"
  | "mystic_skirt";

export type SpellId =
  | "home_teleport"
  | "enchant_sapphire"
  | "enchant_emerald"
  | "enchant_ruby"
  | "wind_strike"
  | "water_strike"
  | "earth_strike"
  | "fire_strike"
  | "mud_strike"
  | "smoke_strike"
  | "storm_strike"
  | "ice_strike"
  | "wind_bolt"
  | "water_bolt"
  | "earth_bolt"
  | "fire_bolt"
  | "mud_bolt"
  | "smoke_bolt"
  | "storm_bolt"
  | "ice_bolt";

export interface SpellCastState {
  readonly id: number;
  readonly spellId: SpellId;
  readonly color: string;
  readonly fromX: number;
  readonly fromZ: number;
  readonly toX: number;
  readonly toZ: number;
  readonly castAtTick: number;
}

export type ItemId =
  | LogItemId
  | OreItemId
  | BarItemId
  | ArrowShaftItemId
  | ArrowtipsItemId
  | LootItemId
  | FishItemId
  | CookedItemId
  | PotteryItemId
  | CraftingMaterialItemId
  | CraftedGearItemId
  | RuneItemId
  | MagicGearItemId
  | "fishing_rod"
  | "tinderbox"
  | "chisel"
  | "needle"
  | "rune_pouch"
  | "coins"
  | "coin_pouch"
  | "wheat"
  | "flour"
  | "royal_grimoire"
  | PickaxeItemId
  | WoodAxeItemId
  | KnifeItemId
  | SwordItemId
  | MaceItemId
  | BattleAxeItemId
  | RoundShieldItemId
  | BattleShieldItemId
  | KiteShieldItemId
  | HelmetItemId
  | PlatebodyItemId
  | PlatelegsItemId
  | "traveler_cape"
  | "bone_amulet"
  | BowItemId
  | ArrowItemId;

export interface ItemDef {
  readonly id: ItemId;
  readonly name: string;
  readonly description: string;
  readonly category: ItemCategory;
  readonly color: string;
  readonly accentColor?: string;
  readonly metalMaterial?: MetalMaterial;
  readonly woodMaterial?: WoodMaterial;
  readonly tier?: number;
  readonly requiredLevel?: number;
  readonly equipSlot?: EquipmentSlot;
  readonly toolBeltSlot?: ToolBeltSlot;
  readonly twoHanded?: boolean;
  readonly stackable?: boolean;
  readonly healAmount?: number;
  readonly returnsItemId?: ItemId;
  readonly stats?: ItemStats;
}

export interface InventorySlot {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface GroundItemState {
  readonly id: number;
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly x: number;
  readonly z: number;
  readonly droppedAtTick: number;
  readonly despawnAtTick: number;
}

export interface FireState {
  readonly id: number;
  readonly x: number;
  readonly z: number;
  readonly logItemId: LogItemId;
  readonly litAtTick: number;
  readonly extinguishAtTick: number;
}

export type PrayerId =
  | "thick_skin"
  | "burst_of_strength"
  | "clarity_of_thought"
  | "protect_from_melee";

export type SkillId =
  | "woodcutting"
  | "firemaking"
  | "mining"
  | "smithing"
  | "crafting"
  | "fletching"
  | "fishing"
  | "cooking"
  | "prayer"
  | "attack"
  | "strength"
  | "defence"
  | "ranged"
  | "magic"
  | "hitpoints";

export interface SkillState {
  xp: number;
  level: number;
}

export type PlayerActionKind =
  | "idle"
  | "walking"
  | "chopping"
  | "mining"
  | "fishing"
  | "fighting";

export type ShopId =
  | "general_store"
  | "rune_magic_shop"
  | "armor_shop"
  | "shield_shop"
  | "axe_shop"
  | "archers_hut"
  | "sword_shop";

export type StationKind =
  | "furnace"
  | "anvil"
  | "potter_wheel"
  | "crafting"
  | "fletching"
  | "cooking"
  | "chest"
  | "bank"
  | "shop";

export type QuestId =
  | "campfire_feast"
  | "forging_bronze"
  | "royal_port_charter"
  | "awakening_the_amulet"
  | "missing_grimoire"
  | "echoes_of_mithril"
  | "crowns_bounty"
  | "timberfall_lumber_run"
  | "saltmere_tide"
  | "willowford_vigil"
  | "redwatch_steel_requisition"
  | "outer_ruins_purge"
  | "blightspire_reckoning";

export type QuestStatus = "not_started" | "in_progress" | "completed";

export interface QuestProgressState {
  status: QuestStatus;
  progress: Record<string, number>;
}

export interface DialogueOption {
  readonly id: string;
  readonly label: string;
  readonly action:
    | "accept_quest"
    | "complete_quest"
    | "accept_bounty"
    | "claim_bounty"
    | "abandon_bounty"
    | "decline"
    | "next"
    | "open_shop"
    | "close";
  readonly questId?: QuestId;
}

export interface ActiveBounty {
  readonly targetKind: NpcKind;
  readonly targetName: string;
  readonly regionHint: string;
  readonly required: number;
  killed: number;
  readonly coinReward: number;
  readonly xpReward: number;
  readonly tier: 1 | 2 | 3 | 4;
}

export interface ActiveDialogueState {
  readonly npcId: number;
  readonly npcKind: NpcKind;
  readonly speakerName: string;
  readonly text: string;
  readonly options: readonly DialogueOption[];
}

export interface TradeOfferItem {
  readonly itemId: ItemId;
  readonly quantity: number;
}

export interface ActiveTradeState {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly myOffer: readonly TradeOfferItem[];
  readonly theirOffer: readonly TradeOfferItem[];
  readonly myCoins: number;
  readonly theirCoins: number;
  readonly myAccepted: boolean;
  readonly theirAccepted: boolean;
}

export type HitStyle = "melee" | "ranged" | "magic";

export interface PlayerState {
  readonly id: string;
  readonly name: string;
  x: number;
  z: number;
  /** Previous tile for smooth client-side interpolation between ticks. */
  prevX: number;
  prevZ: number;
  facingAngle: number;
  action: PlayerActionKind;
  targetObjectId: number | null;
  activeStation: StationKind | null;
  activeShopId: ShopId | null;
  activeDialogue: ActiveDialogueState | null;
  activeTrade?: ActiveTradeState | null;
  furnaceFuel: number;
  currentHp: number;
  currentPrayer: number;
  activePrayers: PrayerId[];
  magicUnlocked: boolean;
  claimedMagePack?: boolean;
  currentMana: number;
  runePouch: Record<RuneItemId, number>;
  coins: number;
  selectedSpell: SpellId | null;
  homeTeleportReadyTick: number;
  chestCount: number;
  chest: Partial<Record<ItemId, number>>;
  bankUnlocked: boolean;
  bank: Partial<Record<ItemId, number>>;
  targetNpcId: number | null;
  lastHitTick: number;
  lastHitDamage: number;
  lastHitStyle?: HitStyle;
  inventory: (InventorySlot | null)[];
  equipment: Record<EquipmentSlot, InventorySlot | null>;
  toolBelt: Record<ToolBeltSlot, InventorySlot | null>;
  skills: Record<SkillId, SkillState>;
  quests: Partial<Record<QuestId, QuestProgressState>>;
  activeBounty?: ActiveBounty | null;
  bountyStreak?: number;
  bountiesCompleted?: number;
  friends?: string[];
  ignoreList?: string[];
}

export type NpcKind =
  | "woodsman"
  | "blacksmith"
  | "miner"
  | "mage_trainer"
  | "shopkeeper"
  | "priest"
  | "fisher"
  | "banker"
  | "potter"
  | "guard"
  | "sailor"
  | "rune_merchant"
  | "armorer"
  | "shieldsmith"
  | "axemaker"
  | "fletcher"
  | "swordsmith"
  | "innkeeper"
  | "king"
  | "librarian"
  | "citizen"
  | "chicken"
  | "cow"
  | "crab"
  | "imp"
  | "boar"
  | "thug"
  | "goblin"
  | "giant_rat"
  | "wolf"
  | "skeleton"
  | "rock_golem"
  | "cave_spider"
  | "bandit"
  | "dark_wizard"
  | "bear"
  | "hill_giant"
  | "field_mouse"
  | "barn_fox"
  | "mud_slime"
  | "dock_smuggler"
  | "briar_archer"
  | "mine_crawler"
  | "swamp_leech"
  | "ironback_troll"
  | "grimfang_alpha"
  | "obsidian_colossus"
  | "ruin_cultist"
  | "bone_archer"
  | "cracked_sentinel"
  | "ruin_wraith"
  | "crypt_knight"
  | "ash_warlock"
  | "dread_warden"
  | "rune_golem"
  | "blight_reaver"
  | "malakor_the_undying";

export interface NpcDrop {
  readonly itemId: ItemId;
  readonly quantity: number;
  readonly chance: number;
}

export interface NpcDef {
  readonly kind: NpcKind;
  readonly name: string;
  readonly role: "friendly" | "creature";
  readonly interactLabel: string;
  readonly examine: string;
  readonly wanderRadius: number;
  readonly shopId?: ShopId;
  readonly dialogue?: readonly string[];
  readonly combatLevel?: number;
  readonly maxHp?: number;
  readonly maxHit?: number;
  readonly defenceLevel?: number;
  readonly respawnTicks?: number;
  readonly drops?: readonly NpcDrop[];
  readonly isBoss?: boolean;
}

export interface NpcState {
  readonly id: number;
  readonly kind: NpcKind;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  readonly homeX: number;
  readonly homeZ: number;
  facingAngle: number;
  wanderCooldownTicks: number;
  hp: number;
  maxHp: number;
  dead: boolean;
  respawnAtTick: number;
  lastHitTick: number;
  lastHitDamage: number;
  lastHitStyle?: HitStyle;
}

export interface BuildingRoof {
  readonly x0: number;
  readonly z0: number;
  readonly x1: number;
  readonly z1: number;
  readonly style: "thatch" | "slate" | "tile";
  readonly stories?: 1 | 2 | 3;
  readonly doorX: number;
  readonly doorZ: number;
}

export interface WorldChunk {
  readonly size: number;
  readonly tiles: TileData[];
  readonly objects: WorldObjectState[];
  readonly npcs: NpcState[];
  readonly roofs?: readonly BuildingRoof[];
}

export interface RemotePlayerSnapshot {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly prevX: number;
  readonly prevZ: number;
  readonly facingAngle: number;
  readonly action: PlayerActionKind;
  readonly currentHp: number;
  readonly maxHp: number;
}

export interface GameSnapshot {
  readonly tick: number;
  readonly tickMs: number;
  readonly worldSize: number;
  readonly chunkKey?: string;
  readonly regionName?: string;
  readonly player: PlayerState;
  readonly otherPlayers?: readonly RemotePlayerSnapshot[];
  readonly onlineFriends?: readonly string[];
  readonly objects: readonly WorldObjectState[];
  readonly fires: readonly FireState[];
  readonly groundItems: readonly GroundItemState[];
  readonly npcs: readonly NpcState[];
  readonly spellCasts: readonly SpellCastState[];
}

export interface SavedGameState {
  readonly version: 1;
  readonly tick: number;
  readonly playerX: number;
  readonly playerZ: number;
  readonly inventory: (InventorySlot | null)[];
  readonly equipment?: Record<EquipmentSlot, InventorySlot | null>;
  readonly toolBelt?: Record<ToolBeltSlot, InventorySlot | null>;
  readonly furnaceFuel?: number;
  readonly currentPrayer?: number;
  readonly magicUnlocked?: boolean;
  readonly claimedMagePack?: boolean;
  readonly currentMana?: number;
  readonly runePouch?: Partial<Record<RuneItemId, number>>;
  readonly coins?: number;
  readonly selectedSpell?: SpellId | null;
  readonly chestCount?: number;
  readonly chest?: Partial<Record<ItemId, number>>;
  readonly bankUnlocked?: boolean;
  readonly bank?: Partial<Record<ItemId, number>>;
  readonly quests?: Partial<Record<QuestId, QuestProgressState>>;
  readonly activeBounty?: ActiveBounty | null;
  readonly bountyStreak?: number;
  readonly bountiesCompleted?: number;
  readonly friends?: string[];
  readonly ignoreList?: string[];
  readonly skills: Record<SkillId, SkillState>;
}
