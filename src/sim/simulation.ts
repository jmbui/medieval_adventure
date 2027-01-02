import { rollBountyContract } from "../shared/bounties.ts";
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
  CHUNK_SIZE,
  EXTRA_CHEST_BASE_COST,
  GROUND_ITEM_DESPAWN_TICKS,
  INVENTORY_SIZE,
  ITEM_DEFS,
  SPAWN_TILE,
  STARTER_CHUNK,
  TICK_MS,
  WORLD_OBJECT_DEFS,
  computeCombatLevel,
  computeHpRegenIntervalTicks,
  levelForXp
} from "../shared/data.ts";
import { EQUIPMENT_SLOTS, TOOL_BELT_SLOTS } from "../shared/equipment.ts";
import { getFiremakingRecipe } from "../shared/firemaking.ts";
import { getArrowAssemblyInfo, WOODCRAFT_RECIPES } from "../shared/fletching.ts";
import {
  HOME_TELEPORT_COOLDOWN_TICKS,
  JEWELRY_ENCHANT_RECIPES,
  MAGIC_COMBAT_RANGE,
  SPELL_BY_ID,
  STAFF_INFINITE_RUNES,
  computeMagicHitChance,
  computeManaRegenIntervalTicks,
  computeMaxMana,
  computeSpellMaxHit
} from "../shared/magic.ts";
import { NPC_DEFS } from "../shared/npcs.ts";
import { findNearestAdjacentTile, findPath } from "../shared/pathfinding.ts";
import { getBoneDef, getPrayerDef } from "../shared/prayer.ts";
import {
  QUEST_DEFS,
  QUEST_IDS,
  areQuestObjectivesComplete,
  getMissingQuestRequirements,
  getQuestsForNpc,
  isBronzeForgedItem
} from "../shared/quests.ts";
import { getItemSellValue, SHOPS } from "../shared/shops.ts";
import {
  MAX_SOCIAL_LIST_SIZE,
  normalizePlayerName,
  parseChatCommand,
  sanitizeSocialList
} from "../shared/social.ts";
import type { ClientCommand, GameEvent, TickPayload } from "../shared/protocol.ts";
import {
  FORGING_RECIPES,
  FUEL_VALUES,
  PRECIOUS_SMELTING_RECIPES,
  SMELTING_RECIPES
} from "../shared/smithing.ts";
import type {
  ActiveTradeState,
  DialogueOption,
  EquipmentSlot,
  FireState,
  GameSnapshot,
  GroundItemState,
  InventorySlot,
  ItemId,
  NpcKind,
  NpcState,
  PlayerState,
  QuestId,
  QuestProgressState,
  RemotePlayerSnapshot,
  RuneItemId,
  SavedGameState,
  SkillId,
  SpellCastState,
  TileCoord,
  TileData,
  ToolBeltSlot,
  WorldChunk,
  WorldObjectState
} from "../shared/types.ts";
import { generateStarterChunk } from "./world.ts";
import { getGlobalSpawnTile } from "./worldMap.ts";
import { WorldStream } from "./worldStream.ts";

interface PlayerRuntime {
  readonly id: string;
  player: PlayerState;
  walkQueue: TileCoord[];
  pendingObjectId: number | null;
  pendingFireId: number | null;
  pendingNpcId: number | null;
  combatNpcId: number | null;
  attackCooldownTicks: number;
  npcRetaliateCooldownTicks: number;
  pendingGroundItemId: number | null;
  npcDialogueIndex: Map<number, number>;
  chopProgressTicks: number;
  prayerDrainAccum: number;
  currentRegionLabel: string;
  commandQueue: ClientCommand[];
  eventsThisTick: GameEvent[];
}

/**
 * Authoritative tick-based game simulation.
 *
 * This class contains zero browser/DOM/WebGL imports so it can run unchanged
 * inside a Web Worker or on a future Node.js multiplayer server.
 */
export class GameSimulation {
  public world: WorldChunk;
  private readonly openWorld: boolean;
  private readonly worldStream: WorldStream | null;
  private readonly spawnTile: TileCoord;
  private currentRegionLabel = "";
  private tick = 0;
  private commandQueue: ClientCommand[] = [];
  private eventsThisTick: GameEvent[] = [];
  private readonly listeners = new Set<(payload: TickPayload) => void>();

  private player: PlayerState;
  private walkQueue: TileCoord[] = [];
  private pendingObjectId: number | null = null;
  private pendingFireId: number | null = null;
  private pendingNpcId: number | null = null;
  private combatNpcId: number | null = null;
  private attackCooldownTicks = 0;
  private npcRetaliateCooldownTicks = 0;
  private pendingGroundItemId: number | null = null;
  private npcDialogueIndex = new Map<number, number>();
  private chopProgressTicks = 0;
  private prayerDrainAccum = 0;
  private fires: FireState[] = [];
  private nextFireId = 1;
  private groundItems: GroundItemState[] = [];
  private nextGroundItemId = 1;
  private spellCasts: SpellCastState[] = [];
  private nextSpellCastId = 1;
  private readonly sharedPlayers = new Map<string, PlayerRuntime>();
  private readonly activeTrades = new Map<
    string,
    {
      aId: string;
      bId: string;
      aOffer: Map<ItemId, number>;
      bOffer: Map<ItemId, number>;
      aCoins: number;
      bCoins: number;
      aAccepted: boolean;
      bAccepted: boolean;
    }
  >();
  private readonly pendingTradeRequests = new Map<string, string>();

  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor(seed = 2032, openWorld = false) {
    this.openWorld = openWorld;
    if (openWorld) {
      this.spawnTile = getGlobalSpawnTile();
      this.worldStream = new WorldStream(seed);
      this.worldStream.ensureWindowAround(this.spawnTile.x, this.spawnTile.z);
      this.world = this.worldStream.toActiveWorldChunk();
      this.currentRegionLabel = this.worldStream.getRegionAt(
        this.spawnTile.x,
        this.spawnTile.z
      ).label;
    } else {
      this.spawnTile = SPAWN_TILE;
      this.worldStream = null;
      this.world = generateStarterChunk(seed);
    }
    this.player = this.createDefaultPlayer();
  }

  private createEmptyEquipment(): Record<EquipmentSlot, InventorySlot | null> {
    return {
      head: null,
      cape: null,
      necklace: null,
      chest: null,
      weapon: null,
      shield: null,
      legs: null,
      ammo: null
    };
  }

  private createEmptyToolBelt(): Record<ToolBeltSlot, InventorySlot | null> {
    return {
      wood_axe: null,
      pickaxe: null,
      knife: null,
      fishing_rod: null,
      tinderbox: null,
      chisel: null,
      needle: null,
      rune_pouch: null,
      coin_pouch: null
    };
  }

  private cloneToolBelt(
    belt: Record<ToolBeltSlot, InventorySlot | null>
  ): Record<ToolBeltSlot, InventorySlot | null> {
    return {
      wood_axe: belt.wood_axe ? { ...belt.wood_axe } : null,
      pickaxe: belt.pickaxe ? { ...belt.pickaxe } : null,
      knife: belt.knife ? { ...belt.knife } : null,
      fishing_rod: belt.fishing_rod ? { ...belt.fishing_rod } : null,
      tinderbox: belt.tinderbox ? { ...belt.tinderbox } : null,
      chisel: belt.chisel ? { ...belt.chisel } : null,
      needle: belt.needle ? { ...belt.needle } : null,
      rune_pouch: belt.rune_pouch ? { ...belt.rune_pouch } : null,
      coin_pouch: belt.coin_pouch ? { ...belt.coin_pouch } : null
    };
  }

  private createDefaultPlayer(): PlayerState {
    const inventory: (InventorySlot | null)[] = new Array(INVENTORY_SIZE).fill(null);
    inventory[0] = { itemId: "copper_sword", quantity: 1 };
    inventory[1] = { itemId: "pine_round_shield", quantity: 1 };
    inventory[2] = { itemId: "pine_bow", quantity: 1 };
    inventory[3] = { itemId: "pine_copper_arrow", quantity: 15 };

    const toolBelt = this.createEmptyToolBelt();
    toolBelt.wood_axe = { itemId: "copper_axe", quantity: 1 };
    toolBelt.pickaxe = { itemId: "copper_pickaxe", quantity: 1 };
    toolBelt.knife = { itemId: "copper_knife", quantity: 1 };
    toolBelt.fishing_rod = { itemId: "fishing_rod", quantity: 1 };
    toolBelt.tinderbox = { itemId: "tinderbox", quantity: 1 };
    toolBelt.chisel = { itemId: "chisel", quantity: 1 };
    toolBelt.needle = { itemId: "needle", quantity: 1 };
    toolBelt.coin_pouch = { itemId: "coin_pouch", quantity: 1 };
    toolBelt.rune_pouch = { itemId: "rune_pouch", quantity: 1 };

    return {
      id: "local-player",
      name: "Adventurer",
      x: this.spawnTile.x,
      z: this.spawnTile.z,
      prevX: this.spawnTile.x,
      prevZ: this.spawnTile.z,
      facingAngle: 0,
      action: "idle",
      targetObjectId: null,
      activeStation: null,
      activeShopId: null,
      activeDialogue: null,
      furnaceFuel: 0,
      currentHp: 10,
      currentPrayer: 1,
      activePrayers: [],
      magicUnlocked: true,
      claimedMagePack: false,
      currentMana: computeMaxMana(1, 0),
      runePouch: {
        air_rune: 10,
        water_rune: 10,
        earth_rune: 10,
        fire_rune: 10
      },
      coins: 0,
      selectedSpell: null,
      homeTeleportReadyTick: 0,
      chestCount: 1,
      chest: {},
      bankUnlocked: false,
      bank: {},
      targetNpcId: null,
      lastHitTick: -10,
      lastHitDamage: 0,
      inventory,
      equipment: this.createEmptyEquipment(),
      toolBelt,
      skills: {
        woodcutting: { xp: 0, level: 1 },
        firemaking: { xp: 0, level: 1 },
        mining: { xp: 0, level: 1 },
        smithing: { xp: 0, level: 1 },
        crafting: { xp: 0, level: 1 },
        fletching: { xp: 0, level: 1 },
        fishing: { xp: 0, level: 1 },
        cooking: { xp: 0, level: 1 },
        prayer: { xp: 0, level: 1 },
        attack: { xp: 0, level: 1 },
        strength: { xp: 0, level: 1 },
        defence: { xp: 0, level: 1 },
        ranged: { xp: 0, level: 1 },
        magic: { xp: 0, level: 1 },
        hitpoints: { xp: 1154, level: 10 }
      },
      quests: {},
      activeBounty: null,
      bountyStreak: 0,
      bountiesCompleted: 0,
      friends: [],
      ignoreList: []
    };
  }

  public start(): void {
    if (this.intervalId !== null) {
      return;
    }
    this.emitTick();
    this.intervalId = setInterval(() => this.stepTick(), TICK_MS);
  }

  public stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public subscribe(listener: (payload: TickPayload) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public enqueueCommand(command: ClientCommand): void {
    // Immediate state-management commands execute without waiting a full tick.
    if (command.type === "load_save") {
      this.applySave(command.save);
      this.emitTick();
      return;
    }
    if (command.type === "close_station") {
      this.player.activeStation = null;
      this.emitTick();
      return;
    }
    if (command.type === "open_fletching") {
      if (!this.hasKnife()) {
        this.pushEvent("warning", "You need a knife on your tool belt or in your bag to fletch.");
      } else {
        this.player.activeStation = "fletching";
      }
      this.emitTick();
      return;
    }
    if (command.type === "open_crafting") {
      if (!this.hasNeedle() && !this.hasChisel()) {
        this.pushEvent("warning", "You need a needle or chisel on your tool belt or in your bag to craft.");
      } else {
        this.player.activeStation = "crafting";
      }
      this.emitTick();
      return;
    }
    this.commandQueue.push(command);
  }

  private cloneEquipment(
    eq: Record<EquipmentSlot, InventorySlot | null>
  ): Record<EquipmentSlot, InventorySlot | null> {
    return {
      head: eq.head ? { ...eq.head } : null,
      cape: eq.cape ? { ...eq.cape } : null,
      necklace: eq.necklace ? { ...eq.necklace } : null,
      chest: eq.chest ? { ...eq.chest } : null,
      weapon: eq.weapon ? { ...eq.weapon } : null,
      shield: eq.shield ? { ...eq.shield } : null,
      legs: eq.legs ? { ...eq.legs } : null,
      ammo: eq.ammo ? { ...eq.ammo } : null
    };
  }

  public exportSave(): SavedGameState {
    return {
      version: 1,
      tick: this.tick,
      playerX: this.player.x,
      playerZ: this.player.z,
      inventory: this.player.inventory.map((slot) => (slot ? { ...slot } : null)),
      equipment: this.cloneEquipment(this.player.equipment),
      toolBelt: this.cloneToolBelt(this.player.toolBelt),
      furnaceFuel: this.player.furnaceFuel,
      currentPrayer: this.player.currentPrayer,
      magicUnlocked: this.player.magicUnlocked,
      claimedMagePack: this.player.claimedMagePack,
      currentMana: this.player.currentMana,
      runePouch: { ...this.player.runePouch },
      coins: this.player.coins,
      selectedSpell: this.player.selectedSpell,
      chestCount: this.player.chestCount,
      chest: { ...this.player.chest },
      bankUnlocked: this.player.bankUnlocked,
      bank: { ...this.player.bank },
      quests: this.cloneQuests(this.player.quests),
      activeBounty: this.player.activeBounty ? { ...this.player.activeBounty } : null,
      bountyStreak: this.player.bountyStreak ?? 0,
      bountiesCompleted: this.player.bountiesCompleted ?? 0,
      friends: [...(this.player.friends ?? [])],
      ignoreList: [...(this.player.ignoreList ?? [])],
      skills: {
        woodcutting: { ...this.player.skills.woodcutting },
        firemaking: { ...this.player.skills.firemaking },
        mining: { ...this.player.skills.mining },
        smithing: { ...this.player.skills.smithing },
        crafting: { ...this.player.skills.crafting },
        fletching: { ...this.player.skills.fletching },
        fishing: { ...this.player.skills.fishing },
        cooking: { ...this.player.skills.cooking },
        prayer: { ...this.player.skills.prayer },
        attack: { ...this.player.skills.attack },
        strength: { ...this.player.skills.strength },
        defence: { ...this.player.skills.defence },
        ranged: { ...this.player.skills.ranged },
        magic: { ...this.player.skills.magic },
        hitpoints: { ...this.player.skills.hitpoints }
      }
    };
  }

  public getSnapshot(): GameSnapshot {
    return {
      tick: this.tick,
      tickMs: TICK_MS,
      worldSize: this.world.size,
      chunkKey: this.worldStream
        ? this.worldStream.getChunkKey(this.worldStream.centerCx, this.worldStream.centerCz)
        : undefined,
      regionName: this.worldStream ? this.currentRegionLabel : undefined,
      player: {
        ...this.player,
        runePouch: { ...this.player.runePouch },
        chest: { ...this.player.chest },
        bank: { ...this.player.bank },
        activePrayers: [...this.player.activePrayers],
        inventory: this.player.inventory.map((slot) => (slot ? { ...slot } : null)),
        equipment: this.cloneEquipment(this.player.equipment),
        toolBelt: this.cloneToolBelt(this.player.toolBelt),
        skills: {
          woodcutting: { ...this.player.skills.woodcutting },
          firemaking: { ...this.player.skills.firemaking },
          mining: { ...this.player.skills.mining },
          smithing: { ...this.player.skills.smithing },
          crafting: { ...this.player.skills.crafting },
          fletching: { ...this.player.skills.fletching },
          fishing: { ...this.player.skills.fishing },
          cooking: { ...this.player.skills.cooking },
          prayer: { ...this.player.skills.prayer },
          attack: { ...this.player.skills.attack },
          strength: { ...this.player.skills.strength },
          defence: { ...this.player.skills.defence },
          ranged: { ...this.player.skills.ranged },
          magic: { ...this.player.skills.magic },
          hitpoints: { ...this.player.skills.hitpoints }
        },
        quests: this.cloneQuests(this.player.quests),
        activeBounty: this.player.activeBounty ? { ...this.player.activeBounty } : null,
        bountyStreak: this.player.bountyStreak ?? 0,
        bountiesCompleted: this.player.bountiesCompleted ?? 0,
        friends: [...(this.player.friends ?? [])],
        ignoreList: [...(this.player.ignoreList ?? [])],
        activeDialogue: this.player.activeDialogue
          ? {
              ...this.player.activeDialogue,
              options: this.player.activeDialogue.options.map((o) => ({ ...o }))
            }
          : null
      },
      objects: this.world.objects.map((obj) => ({ ...obj })),
      fires: this.fires.map((fire) => ({ ...fire })),
      groundItems: this.groundItems.map((item) => ({ ...item })),
      npcs: this.world.npcs.map((npc) => ({ ...npc })),
      spellCasts: this.spellCasts.map((cast) => ({ ...cast }))
    };
  }

  public getTile(x: number, z: number): TileData | undefined {
    if (this.worldStream) {
      if (x < 0 || z < 0 || x >= this.world.size || z >= this.world.size) {
        return undefined;
      }
      return this.worldStream.getTile(x, z);
    }
    if (x < 0 || z < 0 || x >= this.world.size || z >= this.world.size) {
      return undefined;
    }
    return this.world.tiles[z * this.world.size + x];
  }

  private syncWorldWindow(notify = true): void {
    if (!this.worldStream) {
      return;
    }
    const changed = this.worldStream.ensureWindowAround(this.player.x, this.player.z);
    if (changed) {
      this.world = this.worldStream.toActiveWorldChunk();
    }
    const nextRegion = this.worldStream.getRegionAt(this.player.x, this.player.z).label;
    if (nextRegion !== this.currentRegionLabel) {
      this.currentRegionLabel = nextRegion;
      if (notify) {
        this.pushEvent("info", `You enter ${nextRegion}.`);
      }
    }
  }

  private getObjectById(id: number): WorldObjectState | undefined {
    return this.world.objects.find((obj) => obj.id === id);
  }

  private isTileWalkable = (x: number, z: number): boolean => {
    const tile = this.getTile(x, z);
    if (!tile || !tile.walkable) {
      return false;
    }
    for (const obj of this.world.objects) {
      if (obj.x === x && obj.z === z && WORLD_OBJECT_DEFS[obj.kind].solid) {
        return false;
      }
    }
    return true;
  };

  private pushEvent(
    category: GameEvent["category"],
    message: string,
    channel: GameEvent["channel"] = "game"
  ): void {
    this.eventsThisTick.push({ tick: this.tick, category, channel, message });
  }

  private applySave(save: SavedGameState): void {
    let rawX = Math.round(save.playerX);
    let rawZ = Math.round(save.playerZ);
    // Migrate legacy single-chunk saves (0..39) into the Starter Town chunk (7, 8).
    if (this.openWorld && rawX >= 0 && rawX < CHUNK_SIZE && rawZ >= 0 && rawZ < CHUNK_SIZE) {
      rawX += STARTER_CHUNK.cx * CHUNK_SIZE;
      rawZ += STARTER_CHUNK.cz * CHUNK_SIZE;
    }
    const nextX = Math.max(0, Math.min(this.world.size - 1, rawX));
    const nextZ = Math.max(0, Math.min(this.world.size - 1, rawZ));
    if (this.worldStream) {
      this.worldStream.ensureWindowAround(nextX, nextZ);
      this.world = this.worldStream.toActiveWorldChunk();
    }
    const safeTile = this.isTileWalkable(nextX, nextZ) ? { x: nextX, z: nextZ } : this.spawnTile;

    this.tick = Math.max(0, Math.floor(save.tick));
    this.player.x = safeTile.x;
    this.player.z = safeTile.z;
    this.player.prevX = safeTile.x;
    this.player.prevZ = safeTile.z;
    this.syncWorldWindow(false);
    this.player.action = "idle";
    this.player.targetObjectId = null;
    this.player.activeStation = null;
    this.player.activeDialogue = null;
    this.player.furnaceFuel = Math.max(0, Math.floor(save.furnaceFuel ?? 0));
    this.walkQueue = [];
    this.pendingObjectId = null;
    this.pendingFireId = null;
    this.pendingNpcId = null;
    this.combatNpcId = null;
    this.attackCooldownTicks = 0;
    this.npcRetaliateCooldownTicks = 0;
    this.pendingGroundItemId = null;
    this.chopProgressTicks = 0;
    this.fires = [];
    this.groundItems = [];
    this.spellCasts = [];

    const padded: (InventorySlot | null)[] = new Array(INVENTORY_SIZE).fill(null);
    for (let i = 0; i < Math.min(INVENTORY_SIZE, save.inventory.length); i++) {
      const slot = save.inventory[i];
      if (slot && ITEM_DEFS[slot.itemId]) {
        padded[i] = { itemId: slot.itemId, quantity: Math.max(1, Math.floor(slot.quantity)) };
      }
    }
    this.player.inventory = padded;

    const restoredEq = this.createEmptyEquipment();
    if (save.equipment) {
      for (const slotKey of EQUIPMENT_SLOTS) {
        const savedSlot = save.equipment[slotKey];
        if (savedSlot && ITEM_DEFS[savedSlot.itemId]) {
          restoredEq[slotKey] = {
            itemId: savedSlot.itemId,
            quantity: Math.max(1, Math.floor(savedSlot.quantity))
          };
        }
      }
    }
    this.player.equipment = restoredEq;

    const restoredBelt = this.createEmptyToolBelt();
    if (save.toolBelt) {
      for (const slotKey of TOOL_BELT_SLOTS) {
        const savedSlot = save.toolBelt[slotKey];
        if (savedSlot && ITEM_DEFS[savedSlot.itemId]) {
          restoredBelt[slotKey] = {
            itemId: savedSlot.itemId,
            quantity: Math.max(1, Math.floor(savedSlot.quantity))
          };
        }
      }
      // Backward-compatible migration: older saves lacked the tinderbox/chisel/needle slots.
      if (!("tinderbox" in save.toolBelt)) {
        restoredBelt.tinderbox = { itemId: "tinderbox", quantity: 1 };
      }
      if (!("chisel" in save.toolBelt)) {
        restoredBelt.chisel = { itemId: "chisel", quantity: 1 };
      }
      if (!("needle" in save.toolBelt)) {
        restoredBelt.needle = { itemId: "needle", quantity: 1 };
      }
      if (!("rune_pouch" in save.toolBelt)) {
        restoredBelt.rune_pouch = { itemId: "rune_pouch", quantity: 1 };
      }
      if (!("coin_pouch" in save.toolBelt)) {
        restoredBelt.coin_pouch = { itemId: "coin_pouch", quantity: 1 };
      }
    } else {
      restoredBelt.coin_pouch = { itemId: "coin_pouch", quantity: 1 };
    }
    this.player.toolBelt = restoredBelt;

    this.player.activePrayers = [];
    this.prayerDrainAccum = 0;

    for (const skillId of [
      "woodcutting",
      "firemaking",
      "mining",
      "smithing",
      "crafting",
      "fletching",
      "fishing",
      "cooking",
      "prayer",
      "attack",
      "strength",
      "defence",
      "ranged",
      "magic",
      "hitpoints"
    ] as SkillId[]) {
      const savedSkill = save.skills[skillId];
      if (savedSkill) {
        const xp = Math.max(0, savedSkill.xp);
        this.player.skills[skillId] = { xp, level: levelForXp(xp) };
      }
    }
    this.player.currentHp = this.player.skills.hitpoints.level;
    this.player.currentPrayer =
      save.currentPrayer !== undefined
        ? Math.max(0, Math.min(this.player.skills.prayer.level, Math.floor(save.currentPrayer)))
        : this.player.skills.prayer.level;
    this.player.magicUnlocked = save.magicUnlocked !== false;
    this.player.claimedMagePack = Boolean(save.claimedMagePack);
    this.player.runePouch = {
      air_rune: Math.max(0, Math.floor(save.runePouch?.air_rune ?? 0)),
      water_rune: Math.max(0, Math.floor(save.runePouch?.water_rune ?? 0)),
      earth_rune: Math.max(0, Math.floor(save.runePouch?.earth_rune ?? 0)),
      fire_rune: Math.max(0, Math.floor(save.runePouch?.fire_rune ?? 0))
    };
    this.player.coins = Math.max(0, Math.floor(save.coins ?? 0));
    this.player.selectedSpell =
      save.selectedSpell && SPELL_BY_ID[save.selectedSpell]?.tier !== "utility"
        ? save.selectedSpell
        : null;
    this.player.homeTeleportReadyTick = 0;
    this.player.chestCount = Math.max(1, Math.floor(save.chestCount ?? 1));
    this.player.chest = this.sanitizeStorageMap(save.chest);
    this.player.bankUnlocked = Boolean(save.bankUnlocked);
    this.player.bank = this.sanitizeStorageMap(save.bank);
    this.player.quests = this.cloneQuests(save.quests);
    this.player.activeBounty = save.activeBounty ? { ...save.activeBounty } : null;
    this.player.bountyStreak = Math.max(0, Math.floor(save.bountyStreak ?? 0));
    this.player.bountiesCompleted = Math.max(0, Math.floor(save.bountiesCompleted ?? 0));
    this.player.friends = sanitizeSocialList(save.friends);
    this.player.ignoreList = sanitizeSocialList(save.ignoreList);
    const maxMana = this.getMaxMana();
    this.player.currentMana =
      save.currentMana !== undefined
        ? Math.max(0, Math.min(maxMana, Math.floor(save.currentMana)))
        : maxMana;

    this.pushEvent("info", "Saved game loaded.");
  }

  private stepTick(): void {
    this.tick += 1;
    this.player.prevX = this.player.x;
    this.player.prevZ = this.player.z;

    // 1. Respawn depleted resources whose timer has elapsed.
    for (const obj of this.world.objects) {
      if (obj.depleted && this.tick >= obj.respawnAtTick) {
        obj.depleted = false;
        obj.respawnAtTick = 0;
      }
    }

    // 1b. Despawn dropped ground items whose lifetime has elapsed.
    if (this.groundItems.length > 0) {
      const remaining: GroundItemState[] = [];
      for (const item of this.groundItems) {
        if (this.tick >= item.despawnAtTick) {
          if (this.pendingGroundItemId === item.id) {
            this.pendingGroundItemId = null;
          }
        } else {
          remaining.push(item);
        }
      }
      this.groundItems = remaining;
    }

    // 1b2. Extinguish player-lit ground fires whose burn duration has elapsed.
    if (this.fires.length > 0) {
      const remainingFires: FireState[] = [];
      for (const fire of this.fires) {
        if (this.tick >= fire.extinguishAtTick) {
          if (this.pendingFireId === fire.id) {
            this.pendingFireId = null;
          }
        } else {
          remainingFires.push(fire);
        }
      }
      this.fires = remainingFires;
    }

    // 1c. Respawn defeated NPCs and step wandering NPCs around their home coordinates.
    this.stepNpcs();

    // Remove expired spell projectile traces.
    if (this.spellCasts.length > 0) {
      this.spellCasts = this.spellCasts.filter((cast) => this.tick - cast.castAtTick <= 2);
    }

    // Passive HP regeneration scaled by Hitpoints level when out of combat.
    const hpRegenInterval = computeHpRegenIntervalTicks(this.player.skills.hitpoints.level);
    if (
      this.combatNpcId === null &&
      this.tick % hpRegenInterval === 0 &&
      this.player.currentHp < this.player.skills.hitpoints.level
    ) {
      this.player.currentHp += 1;
    }

    // Passive Mana regeneration scaled by Magic level when Magic is unlocked.
    const maxMana = this.getMaxMana();
    const manaRegenInterval = computeManaRegenIntervalTicks(this.player.skills.magic.level);
    if (this.player.currentMana > maxMana) {
      this.player.currentMana = maxMana;
    } else if (
      this.player.magicUnlocked &&
      this.tick % manaRegenInterval === 0 &&
      this.player.currentMana < maxMana
    ) {
      this.player.currentMana += 1;
    }

    // Drain Prayer points while any prayer is active.
    if (this.player.activePrayers.length > 0) {
      let totalDrain = 0;
      for (const prayerId of this.player.activePrayers) {
        totalDrain += getPrayerDef(prayerId).drainPerTick;
      }
      this.prayerDrainAccum += totalDrain;
      if (this.prayerDrainAccum >= 1) {
        const drop = Math.floor(this.prayerDrainAccum);
        this.prayerDrainAccum -= drop;
        this.player.currentPrayer = Math.max(0, this.player.currentPrayer - drop);
        if (this.player.currentPrayer === 0) {
          this.player.activePrayers = [];
          this.prayerDrainAccum = 0;
          this.pushEvent("warning", "You have run out of Prayer points! Visit the altar to recharge.");
        }
      }
    }

    if (this.attackCooldownTicks > 0) {
      this.attackCooldownTicks -= 1;
    }
    if (this.npcRetaliateCooldownTicks > 0) {
      this.npcRetaliateCooldownTicks -= 1;
    }

    // 2. Process queued client commands (latest movement/interaction wins).
    while (this.commandQueue.length > 0) {
      const cmd = this.commandQueue.shift()!;
      this.handleCommand(cmd);
    }

    // 3. Advance walking by 1 tile per tick.
    if (this.walkQueue.length > 0) {
      const nextStep = this.walkQueue.shift()!;
      if (this.isTileWalkable(nextStep.x, nextStep.z)) {
        const dx = nextStep.x - this.player.x;
        const dz = nextStep.z - this.player.z;
        this.player.facingAngle = Math.atan2(dx, dz);
        this.player.x = nextStep.x;
        this.player.z = nextStep.z;
        this.player.action = "walking";
        this.syncWorldWindow(true);
      } else {
        this.walkQueue = [];
        this.player.action = "idle";
      }
    }

    // 4. Advance combat or pending pickup, NPC interaction, fire interaction, or object interaction.
    if (this.combatNpcId !== null) {
      this.processCombatStep(this.combatNpcId);
    } else if (this.walkQueue.length === 0 && this.pendingGroundItemId !== null) {
      this.processGroundItemPickup(this.pendingGroundItemId);
    } else if (this.walkQueue.length === 0 && this.pendingNpcId !== null) {
      this.processNpcInteraction(this.pendingNpcId);
    } else if (this.walkQueue.length === 0 && this.pendingFireId !== null) {
      this.processFireInteraction(this.pendingFireId);
    } else if (this.walkQueue.length === 0 && this.pendingObjectId !== null) {
      this.processObjectInteraction(this.pendingObjectId);
    } else if (this.walkQueue.length === 0 && this.player.action === "walking") {
      this.player.action = "idle";
    }

    if (this.listeners.size > 0) {
      this.emitTick();
    }
  }

  private loadPlayerContext(ctx: PlayerRuntime): void {
    this.player = ctx.player;
    this.walkQueue = ctx.walkQueue;
    this.pendingObjectId = ctx.pendingObjectId;
    this.pendingFireId = ctx.pendingFireId;
    this.pendingNpcId = ctx.pendingNpcId;
    this.combatNpcId = ctx.combatNpcId;
    this.attackCooldownTicks = ctx.attackCooldownTicks;
    this.npcRetaliateCooldownTicks = ctx.npcRetaliateCooldownTicks;
    this.pendingGroundItemId = ctx.pendingGroundItemId;
    this.npcDialogueIndex = ctx.npcDialogueIndex;
    this.chopProgressTicks = ctx.chopProgressTicks;
    this.prayerDrainAccum = ctx.prayerDrainAccum;
    this.currentRegionLabel = ctx.currentRegionLabel;
    this.commandQueue = ctx.commandQueue;
    this.eventsThisTick = ctx.eventsThisTick;
    if (this.worldStream) {
      this.worldStream.ensureWindowAround(this.player.x, this.player.z);
      this.world = this.worldStream.toActiveWorldChunk();
    }
  }

  private savePlayerContext(ctx: PlayerRuntime): void {
    ctx.player = this.player;
    ctx.walkQueue = this.walkQueue;
    ctx.pendingObjectId = this.pendingObjectId;
    ctx.pendingFireId = this.pendingFireId;
    ctx.pendingNpcId = this.pendingNpcId;
    ctx.combatNpcId = this.combatNpcId;
    ctx.attackCooldownTicks = this.attackCooldownTicks;
    ctx.npcRetaliateCooldownTicks = this.npcRetaliateCooldownTicks;
    ctx.pendingGroundItemId = this.pendingGroundItemId;
    ctx.npcDialogueIndex = this.npcDialogueIndex;
    ctx.chopProgressTicks = this.chopProgressTicks;
    ctx.prayerDrainAccum = this.prayerDrainAccum;
    ctx.currentRegionLabel = this.currentRegionLabel;
    ctx.commandQueue = this.commandQueue;
    ctx.eventsThisTick = this.eventsThisTick;
  }

  public addPlayer(
    id: string,
    name: string,
    save?: SavedGameState
  ): { snapshot: GameSnapshot; world: WorldChunk } {
    const player = this.createDefaultPlayer();
    (player as { id: string }).id = id;
    (player as { name: string }).name = name;
    const ctx: PlayerRuntime = {
      id,
      player,
      walkQueue: [],
      pendingObjectId: null,
      pendingFireId: null,
      pendingNpcId: null,
      combatNpcId: null,
      attackCooldownTicks: 0,
      npcRetaliateCooldownTicks: 0,
      pendingGroundItemId: null,
      npcDialogueIndex: new Map<number, number>(),
      chopProgressTicks: 0,
      prayerDrainAccum: 0,
      currentRegionLabel: this.worldStream
        ? this.worldStream.getRegionAt(player.x, player.z).label
        : "",
      commandQueue: [],
      eventsThisTick: []
    };
    this.sharedPlayers.set(id, ctx);
    if (save) {
      this.loadPlayerContext(ctx);
      this.applySave(save);
      this.eventsThisTick.length = 0;
      this.savePlayerContext(ctx);
    }
    return this.getSnapshotFor(id)!;
  }

  public removePlayer(id: string): void {
    this.cancelTradeFor(id, "disconnected");
    this.pendingTradeRequests.delete(id);
    for (const [targetId, reqId] of this.pendingTradeRequests.entries()) {
      if (reqId === id) {
        this.pendingTradeRequests.delete(targetId);
      }
    }
    this.sharedPlayers.delete(id);
  }

  public setPlayerNameFor(id: string, name: string): void {
    const ctx = this.sharedPlayers.get(id);
    if (!ctx) return;
    (ctx.player as { name: string }).name = name;
  }

  public enqueueCommandFor(id: string, command: ClientCommand): void {
    const ctx = this.sharedPlayers.get(id);
    if (!ctx) return;
    this.loadPlayerContext(ctx);
    if (command.type === "load_save") {
      this.applySave(command.save);
    } else if (command.type === "close_station") {
      this.player.activeStation = null;
    } else if (command.type === "open_fletching") {
      if (!this.hasKnife()) {
        this.pushEvent("warning", "You need a knife on your tool belt or in your bag to fletch.");
      } else {
        this.player.activeStation = "fletching";
      }
    } else if (command.type === "open_crafting") {
      if (!this.hasNeedle() && !this.hasChisel()) {
        this.pushEvent("warning", "You need a needle or chisel on your tool belt or in your bag to craft.");
      } else {
        this.player.activeStation = "crafting";
      }
    } else if (command.type === "trade_request") {
      this.requestTradeFor(id, command.targetName);
    } else if (command.type === "trade_add_item") {
      this.addTradeItemFor(id, command.slotIndex, command.quantity);
    } else if (command.type === "trade_remove_item") {
      this.removeTradeItemFor(id, command.itemId);
    } else if (command.type === "trade_set_coins") {
      this.setTradeCoinsFor(id, command.amount);
    } else if (command.type === "trade_accept") {
      this.acceptTradeFor(id);
    } else if (command.type === "trade_cancel") {
      this.cancelTradeFor(id);
    } else {
      this.commandQueue.push(command);
    }
    this.savePlayerContext(ctx);
  }

  public getSnapshotFor(id: string): { snapshot: GameSnapshot; world: WorldChunk } | undefined {
    const ctx = this.sharedPlayers.get(id);
    if (!ctx) return undefined;
    this.loadPlayerContext(ctx);
    const otherPlayers = this.buildRemotePlayers(id);
    const snap = this.getSnapshot();
    const world = this.world;
    const activeTrade = this.buildActiveTradeFor(id);
    this.savePlayerContext(ctx);
    return {
      snapshot: {
        ...snap,
        player: { ...snap.player, activeTrade },
        otherPlayers
      },
      world
    };
  }

  private buildActiveTradeFor(playerId: string): ActiveTradeState | null {
    const trade = this.activeTrades.get(playerId);
    if (!trade) return null;
    const isA = trade.aId === playerId;
    const partnerId = isA ? trade.bId : trade.aId;
    const partnerCtx = this.sharedPlayers.get(partnerId);
    if (!partnerCtx) return null;
    const myOfferMap = isA ? trade.aOffer : trade.bOffer;
    const theirOfferMap = isA ? trade.bOffer : trade.aOffer;
    return {
      partnerId,
      partnerName: partnerCtx.player.name,
      myOffer: [...myOfferMap.entries()].map(([itemId, quantity]) => ({ itemId, quantity })),
      theirOffer: [...theirOfferMap.entries()].map(([itemId, quantity]) => ({ itemId, quantity })),
      myCoins: isA ? trade.aCoins : trade.bCoins,
      theirCoins: isA ? trade.bCoins : trade.aCoins,
      myAccepted: isA ? trade.aAccepted : trade.bAccepted,
      theirAccepted: isA ? trade.bAccepted : trade.aAccepted
    };
  }

  public getFriendsFor(playerId: string): string[] {
    const ctx = this.sharedPlayers.get(playerId);
    return ctx ? [...(ctx.player.friends ?? [])] : [];
  }

  public isIgnoringFor(playerId: string, senderName: string): boolean {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return false;
    const key = senderName.trim().toLowerCase();
    return (ctx.player.ignoreList ?? []).some((n) => n.toLowerCase() === key);
  }

  public addFriendFor(playerId: string, targetName: string): boolean {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return false;
    this.loadPlayerContext(ctx);
    const ok = this.addFriend(targetName);
    this.savePlayerContext(ctx);
    return ok;
  }

  public removeFriendFor(playerId: string, targetName: string): boolean {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return false;
    this.loadPlayerContext(ctx);
    const ok = this.removeFriend(targetName);
    this.savePlayerContext(ctx);
    return ok;
  }

  public addIgnoreFor(playerId: string, targetName: string): boolean {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return false;
    this.loadPlayerContext(ctx);
    const ok = this.addIgnore(targetName);
    this.savePlayerContext(ctx);
    return ok;
  }

  public removeIgnoreFor(playerId: string, targetName: string): boolean {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return false;
    this.loadPlayerContext(ctx);
    const ok = this.removeIgnore(targetName);
    this.savePlayerContext(ctx);
    return ok;
  }

  private addFriend(rawName: string): boolean {
    const clean = normalizePlayerName(rawName);
    if (!clean) {
      this.pushEvent("warning", "Please enter a valid player name.", "chat");
      return false;
    }
    if (clean.toLowerCase() === this.player.name.toLowerCase()) {
      this.pushEvent("warning", "You can't add yourself as a friend.", "chat");
      return false;
    }
    const friends = this.player.friends ?? (this.player.friends = []);
    const key = clean.toLowerCase();
    if (friends.some((n) => n.toLowerCase() === key)) {
      this.pushEvent("info", `${clean} is already on your friends list.`, "chat");
      return false;
    }
    if (friends.length >= MAX_SOCIAL_LIST_SIZE) {
      this.pushEvent("warning", `Your friends list is full (max ${MAX_SOCIAL_LIST_SIZE}).`, "chat");
      return false;
    }
    if (this.player.ignoreList) {
      this.player.ignoreList = this.player.ignoreList.filter((n) => n.toLowerCase() !== key);
    }
    friends.push(clean);
    this.pushEvent("skill", `Added ${clean} to your friends list.`, "chat");
    return true;
  }

  private removeFriend(rawName: string): boolean {
    const clean = normalizePlayerName(rawName);
    const friends = this.player.friends ?? (this.player.friends = []);
    const key = clean.toLowerCase();
    const next = friends.filter((n) => n.toLowerCase() !== key);
    if (next.length === friends.length) {
      this.pushEvent("warning", `${clean || rawName} is not on your friends list.`, "chat");
      return false;
    }
    this.player.friends = next;
    this.pushEvent("info", `Removed ${clean} from your friends list.`, "chat");
    return true;
  }

  private addIgnore(rawName: string): boolean {
    const clean = normalizePlayerName(rawName);
    if (!clean) {
      this.pushEvent("warning", "Please enter a valid player name.", "chat");
      return false;
    }
    if (clean.toLowerCase() === this.player.name.toLowerCase()) {
      this.pushEvent("warning", "You can't ignore yourself.", "chat");
      return false;
    }
    const ignores = this.player.ignoreList ?? (this.player.ignoreList = []);
    const key = clean.toLowerCase();
    if (ignores.some((n) => n.toLowerCase() === key)) {
      this.pushEvent("info", `${clean} is already on your ignore list.`, "chat");
      return false;
    }
    if (ignores.length >= MAX_SOCIAL_LIST_SIZE) {
      this.pushEvent("warning", `Your ignore list is full (max ${MAX_SOCIAL_LIST_SIZE}).`, "chat");
      return false;
    }
    if (this.player.friends) {
      this.player.friends = this.player.friends.filter((n) => n.toLowerCase() !== key);
    }
    ignores.push(clean);
    this.pushEvent("info", `Added ${clean} to your ignore list.`, "chat");
    return true;
  }

  private removeIgnore(rawName: string): boolean {
    const clean = normalizePlayerName(rawName);
    const ignores = this.player.ignoreList ?? (this.player.ignoreList = []);
    const key = clean.toLowerCase();
    const next = ignores.filter((n) => n.toLowerCase() !== key);
    if (next.length === ignores.length) {
      this.pushEvent("warning", `${clean || rawName} is not on your ignore list.`, "chat");
      return false;
    }
    this.player.ignoreList = next;
    this.pushEvent("info", `Removed ${clean} from your ignore list.`, "chat");
    return true;
  }

  private pushSharedEvent(
    playerId: string,
    category: GameEvent["category"],
    message: string,
    channel: GameEvent["channel"] = "chat"
  ): void {
    const ctx = this.sharedPlayers.get(playerId);
    if (!ctx) return;
    ctx.eventsThisTick.push({ tick: this.tick, category, channel, message });
  }

  public requestTradeFor(requesterId: string, targetName: string): boolean {
    const reqCtx = this.sharedPlayers.get(requesterId);
    if (!reqCtx) return false;
    const cleanTarget = targetName.trim().toLowerCase();
    const targetCtx = [...this.sharedPlayers.values()].find(
      (c) => c.player.name.toLowerCase() === cleanTarget
    );
    if (!targetCtx) {
      this.pushSharedEvent(requesterId, "warning", `Player "${targetName}" is not online.`);
      return false;
    }
    if (targetCtx.id === requesterId) {
      this.pushSharedEvent(requesterId, "warning", "You can't trade with yourself.");
      return false;
    }
    if (this.activeTrades.has(requesterId) || this.activeTrades.has(targetCtx.id)) {
      this.pushSharedEvent(requesterId, "warning", "One of you is already in a trade.");
      return false;
    }
    // If target already requested to trade with requester, open the trade session!
    if (this.pendingTradeRequests.get(requesterId) === targetCtx.id) {
      this.pendingTradeRequests.delete(requesterId);
      this.pendingTradeRequests.delete(targetCtx.id);
      const session = {
        aId: targetCtx.id,
        bId: requesterId,
        aOffer: new Map<ItemId, number>(),
        bOffer: new Map<ItemId, number>(),
        aCoins: 0,
        bCoins: 0,
        aAccepted: false,
        bAccepted: false
      };
      this.activeTrades.set(session.aId, session);
      this.activeTrades.set(session.bId, session);
      this.pushSharedEvent(session.aId, "skill", `Trading with ${reqCtx.player.name}.`);
      this.pushSharedEvent(session.bId, "skill", `Trading with ${targetCtx.player.name}.`);
      return true;
    }
    this.pendingTradeRequests.set(targetCtx.id, requesterId);
    this.pushSharedEvent(requesterId, "info", `Sent trade request to ${targetCtx.player.name}.`);
    this.pushSharedEvent(
      targetCtx.id,
      "skill",
      `${reqCtx.player.name} wishes to trade with you! Type /trade ${reqCtx.player.name} to accept.`
    );
    return true;
  }

  public addTradeItemFor(playerId: string, slotIndex: number, quantity?: number): void {
    const trade = this.activeTrades.get(playerId);
    const ctx = this.sharedPlayers.get(playerId);
    if (!trade || !ctx) return;
    if (slotIndex < 0 || slotIndex >= INVENTORY_SIZE) return;
    const slot = ctx.player.inventory[slotIndex];
    if (!slot) return;
    const owned = ctx.player.inventory.reduce(
      (sum, s) => (s && s.itemId === slot.itemId ? sum + s.quantity : sum),
      0
    );
    const isA = trade.aId === playerId;
    const offer = isA ? trade.aOffer : trade.bOffer;
    const addQty = Math.max(1, Math.floor(quantity ?? slot.quantity));
    const nextQty = Math.min(owned, (offer.get(slot.itemId) ?? 0) + addQty);
    if (nextQty > 0) {
      offer.set(slot.itemId, nextQty);
      trade.aAccepted = false;
      trade.bAccepted = false;
    }
  }

  public removeTradeItemFor(playerId: string, itemId: ItemId): void {
    const trade = this.activeTrades.get(playerId);
    if (!trade) return;
    const isA = trade.aId === playerId;
    const offer = isA ? trade.aOffer : trade.bOffer;
    if (offer.delete(itemId)) {
      trade.aAccepted = false;
      trade.bAccepted = false;
    }
  }

  public setTradeCoinsFor(playerId: string, amount: number): void {
    const trade = this.activeTrades.get(playerId);
    const ctx = this.sharedPlayers.get(playerId);
    if (!trade || !ctx) return;
    const clamped = Math.max(0, Math.min(ctx.player.coins, Math.floor(Number.isFinite(amount) ? amount : 0)));
    if (trade.aId === playerId) {
      trade.aCoins = clamped;
    } else {
      trade.bCoins = clamped;
    }
    trade.aAccepted = false;
    trade.bAccepted = false;
  }

  public cancelTradeFor(playerId: string, reason?: string): void {
    const trade = this.activeTrades.get(playerId);
    if (!trade) return;
    this.activeTrades.delete(trade.aId);
    this.activeTrades.delete(trade.bId);
    const msg = reason ? `Trade cancelled (${reason}).` : "Trade declined.";
    this.pushSharedEvent(trade.aId, "info", msg);
    this.pushSharedEvent(trade.bId, "info", msg);
  }

  private countPlayerBagItem(player: PlayerState, itemId: ItemId): number {
    return player.inventory.reduce((sum, s) => (s && s.itemId === itemId ? sum + s.quantity : sum), 0);
  }

  private freeSlotsAfterSwap(
    player: PlayerState,
    outgoing: Map<ItemId, number>,
    incoming: Map<ItemId, number>
  ): boolean {
    const simBag = player.inventory.map((s) => (s ? { ...s } : null));
    for (const [itemId, qty] of outgoing.entries()) {
      let rem = qty;
      for (let i = 0; i < simBag.length && rem > 0; i++) {
        const s = simBag[i];
        if (!s || s.itemId !== itemId) continue;
        const take = Math.min(s.quantity, rem);
        s.quantity -= take;
        rem -= take;
        if (s.quantity <= 0) simBag[i] = null;
      }
      if (rem > 0) return false;
    }
    for (const [itemId, qty] of incoming.entries()) {
      const def = ITEM_DEFS[itemId];
      if (!def) return false;
      if (def.stackable) {
        const existingIdx = simBag.findIndex((s) => s?.itemId === itemId);
        if (existingIdx >= 0) {
          simBag[existingIdx]!.quantity += qty;
        } else {
          const emptyIdx = simBag.findIndex((s) => s === null);
          if (emptyIdx === -1) return false;
          simBag[emptyIdx] = { itemId, quantity: qty };
        }
      } else {
        for (let q = 0; q < qty; q++) {
          const emptyIdx = simBag.findIndex((s) => s === null);
          if (emptyIdx === -1) return false;
          simBag[emptyIdx] = { itemId, quantity: 1 };
        }
      }
    }
    return true;
  }

  private applyTradeSwap(
    player: PlayerState,
    outgoing: Map<ItemId, number>,
    incoming: Map<ItemId, number>,
    outCoins: number,
    inCoins: number
  ): void {
    player.coins = player.coins - outCoins + inCoins;
    for (const [itemId, qty] of outgoing.entries()) {
      let rem = qty;
      for (let i = 0; i < player.inventory.length && rem > 0; i++) {
        const s = player.inventory[i];
        if (!s || s.itemId !== itemId) continue;
        const take = Math.min(s.quantity, rem);
        if (s.quantity - take <= 0) {
          player.inventory[i] = null;
        } else {
          player.inventory[i] = { itemId, quantity: s.quantity - take };
        }
        rem -= take;
      }
    }
    for (const [itemId, qty] of incoming.entries()) {
      const def = ITEM_DEFS[itemId];
      if (def.stackable) {
        const existingIdx = player.inventory.findIndex((s) => s?.itemId === itemId);
        if (existingIdx >= 0) {
          const cur = player.inventory[existingIdx]!;
          player.inventory[existingIdx] = { itemId, quantity: cur.quantity + qty };
        } else {
          const emptyIdx = player.inventory.findIndex((s) => s === null);
          if (emptyIdx >= 0) player.inventory[emptyIdx] = { itemId, quantity: qty };
        }
      } else {
        for (let q = 0; q < qty; q++) {
          const emptyIdx = player.inventory.findIndex((s) => s === null);
          if (emptyIdx >= 0) player.inventory[emptyIdx] = { itemId, quantity: 1 };
        }
      }
    }
  }

  public acceptTradeFor(playerId: string): boolean {
    const trade = this.activeTrades.get(playerId);
    if (!trade) return false;
    if (trade.aId === playerId) trade.aAccepted = true;
    else trade.bAccepted = true;
    if (!trade.aAccepted || !trade.bAccepted) return false;

    const aCtx = this.sharedPlayers.get(trade.aId);
    const bCtx = this.sharedPlayers.get(trade.bId);
    if (!aCtx || !bCtx) {
      this.cancelTradeFor(playerId, "disconnected");
      return false;
    }

    const aValid =
      aCtx.player.coins >= trade.aCoins &&
      [...trade.aOffer.entries()].every(([id, q]) => this.countPlayerBagItem(aCtx.player, id) >= q);
    const bValid =
      bCtx.player.coins >= trade.bCoins &&
      [...trade.bOffer.entries()].every(([id, q]) => this.countPlayerBagItem(bCtx.player, id) >= q);
    if (!aValid || !bValid) {
      trade.aAccepted = false;
      trade.bAccepted = false;
      this.pushSharedEvent(trade.aId, "warning", "Trade failed: offered items or coins are no longer available.");
      this.pushSharedEvent(trade.bId, "warning", "Trade failed: offered items or coins are no longer available.");
      return false;
    }

    if (
      !this.freeSlotsAfterSwap(aCtx.player, trade.aOffer, trade.bOffer) ||
      !this.freeSlotsAfterSwap(bCtx.player, trade.bOffer, trade.aOffer)
    ) {
      trade.aAccepted = false;
      trade.bAccepted = false;
      this.pushSharedEvent(trade.aId, "warning", "Trade failed: not enough free bag space.");
      this.pushSharedEvent(trade.bId, "warning", "Trade failed: not enough free bag space.");
      return false;
    }

    this.applyTradeSwap(aCtx.player, trade.aOffer, trade.bOffer, trade.aCoins, trade.bCoins);
    this.applyTradeSwap(bCtx.player, trade.bOffer, trade.aOffer, trade.bCoins, trade.aCoins);
    this.activeTrades.delete(trade.aId);
    this.activeTrades.delete(trade.bId);
    this.pushSharedEvent(trade.aId, "skill", `Trade with ${bCtx.player.name} completed!`);
    this.pushSharedEvent(trade.bId, "skill", `Trade with ${aCtx.player.name} completed!`);
    return true;
  }

  public exportSaveFor(id: string): SavedGameState | undefined {
    const ctx = this.sharedPlayers.get(id);
    if (!ctx) return undefined;
    this.loadPlayerContext(ctx);
    const save = this.exportSave();
    this.savePlayerContext(ctx);
    return save;
  }

  private buildRemotePlayers(excludeId: string): RemotePlayerSnapshot[] {
    const list: RemotePlayerSnapshot[] = [];
    for (const other of this.sharedPlayers.values()) {
      if (other.id === excludeId) continue;
      list.push({
        id: other.id,
        name: other.player.name,
        x: other.player.x,
        z: other.player.z,
        prevX: other.player.prevX,
        prevZ: other.player.prevZ,
        facingAngle: other.player.facingAngle,
        action: other.player.action,
        currentHp: other.player.currentHp,
        maxHp: other.player.skills.hitpoints.level
      });
    }
    return list;
  }

  /**
   * Advance the shared authoritative world by one tick across all connected players.
   * All players share depleted resources, NPCs, ground items, lit fires, and spell casts.
   */
  public stepSharedTick(): Map<string, { snapshot: GameSnapshot; events: GameEvent[]; world: WorldChunk }> {
    const results = new Map<string, { snapshot: GameSnapshot; events: GameEvent[]; world: WorldChunk }>();
    if (this.sharedPlayers.size === 0) {
      return results;
    }

    this.tick += 1;

    // Gather unique world objects and NPCs across all active player chunk windows.
    const uniqueObjects = new Set<WorldObjectState>();
    const uniqueNpcs = new Set<NpcState>();
    const busyNpcIds = new Set<number>();
    const occupiedPlayerTiles = new Set<string>();

    for (const ctx of this.sharedPlayers.values()) {
      ctx.player.prevX = ctx.player.x;
      ctx.player.prevZ = ctx.player.z;
      occupiedPlayerTiles.add(`${ctx.player.x},${ctx.player.z}`);
      if (ctx.pendingNpcId !== null) busyNpcIds.add(ctx.pendingNpcId);
      if (ctx.combatNpcId !== null) busyNpcIds.add(ctx.combatNpcId);
      if (this.worldStream) {
        this.worldStream.ensureWindowAround(ctx.player.x, ctx.player.z);
        for (const obj of this.worldStream.activeObjects) {
          uniqueObjects.add(obj);
        }
        for (const npc of this.worldStream.activeNpcs) {
          uniqueNpcs.add(npc);
        }
      }
    }

    const objectsToTick = this.worldStream ? uniqueObjects : this.world.objects;
    for (const obj of objectsToTick) {
      if (obj.depleted && this.tick >= obj.respawnAtTick) {
        obj.depleted = false;
        obj.respawnAtTick = 0;
      }
    }

    // Despawn expired ground items once globally and clear matching pending refs.
    if (this.groundItems.length > 0) {
      const remaining: GroundItemState[] = [];
      const expiredIds = new Set<number>();
      for (const item of this.groundItems) {
        if (this.tick >= item.despawnAtTick) {
          expiredIds.add(item.id);
        } else {
          remaining.push(item);
        }
      }
      if (expiredIds.size > 0) {
        for (const ctx of this.sharedPlayers.values()) {
          if (ctx.pendingGroundItemId !== null && expiredIds.has(ctx.pendingGroundItemId)) {
            ctx.pendingGroundItemId = null;
          }
        }
      }
      this.groundItems = remaining;
    }

    // Extinguish expired fires once globally and clear matching pending refs.
    if (this.fires.length > 0) {
      const remainingFires: FireState[] = [];
      const expiredFireIds = new Set<number>();
      for (const fire of this.fires) {
        if (this.tick >= fire.extinguishAtTick) {
          expiredFireIds.add(fire.id);
        } else {
          remainingFires.push(fire);
        }
      }
      if (expiredFireIds.size > 0) {
        for (const ctx of this.sharedPlayers.values()) {
          if (ctx.pendingFireId !== null && expiredFireIds.has(ctx.pendingFireId)) {
            ctx.pendingFireId = null;
          }
        }
      }
      this.fires = remainingFires;
    }

    // Step shared NPCs once across all loaded player windows.
    const npcsArray = this.worldStream ? Array.from(uniqueNpcs) : this.world.npcs;
    this.stepSharedNpcs(npcsArray, busyNpcIds, occupiedPlayerTiles);

    // Expire old spell projectile traces once globally.
    if (this.spellCasts.length > 0) {
      this.spellCasts = this.spellCasts.filter((cast) => this.tick - cast.castAtTick <= 2);
    }

    // Advance each player's actions, combat, regeneration, and movement against shared state.
    for (const ctx of this.sharedPlayers.values()) {
      this.loadPlayerContext(ctx);
      this.stepPlayerTickBody();
      this.savePlayerContext(ctx);
    }

    // Emit fresh snapshots including up-to-date positions of all other players.
    for (const ctx of this.sharedPlayers.values()) {
      this.loadPlayerContext(ctx);
      const otherPlayers = this.buildRemotePlayers(ctx.id);
      const snap = this.getSnapshot();
      const events = this.eventsThisTick.splice(0);
      const world = this.world;
      this.savePlayerContext(ctx);
      results.set(ctx.id, {
        snapshot: { ...snap, otherPlayers },
        events,
        world
      });
    }

    return results;
  }

  private stepPlayerTickBody(): void {
    // Passive HP regeneration scaled by Hitpoints level when out of combat.
    const hpRegenInterval = computeHpRegenIntervalTicks(this.player.skills.hitpoints.level);
    if (
      this.combatNpcId === null &&
      this.tick % hpRegenInterval === 0 &&
      this.player.currentHp < this.player.skills.hitpoints.level
    ) {
      this.player.currentHp += 1;
    }

    // Passive Mana regeneration scaled by Magic level when Magic is unlocked.
    const maxMana = this.getMaxMana();
    const manaRegenInterval = computeManaRegenIntervalTicks(this.player.skills.magic.level);
    if (this.player.currentMana > maxMana) {
      this.player.currentMana = maxMana;
    } else if (
      this.player.magicUnlocked &&
      this.tick % manaRegenInterval === 0 &&
      this.player.currentMana < maxMana
    ) {
      this.player.currentMana += 1;
    }

    // Drain Prayer points while any prayer is active.
    if (this.player.activePrayers.length > 0) {
      let totalDrain = 0;
      for (const prayerId of this.player.activePrayers) {
        totalDrain += getPrayerDef(prayerId).drainPerTick;
      }
      this.prayerDrainAccum += totalDrain;
      if (this.prayerDrainAccum >= 1) {
        const drop = Math.floor(this.prayerDrainAccum);
        this.prayerDrainAccum -= drop;
        this.player.currentPrayer = Math.max(0, this.player.currentPrayer - drop);
        if (this.player.currentPrayer === 0) {
          this.player.activePrayers = [];
          this.prayerDrainAccum = 0;
          this.pushEvent("warning", "You have run out of Prayer points! Visit the altar to recharge.");
        }
      }
    }

    if (this.attackCooldownTicks > 0) {
      this.attackCooldownTicks -= 1;
    }
    if (this.npcRetaliateCooldownTicks > 0) {
      this.npcRetaliateCooldownTicks -= 1;
    }

    // Process queued client commands (latest movement/interaction wins).
    while (this.commandQueue.length > 0) {
      const cmd = this.commandQueue.shift()!;
      this.handleCommand(cmd);
    }

    // Advance walking by 1 tile per tick.
    if (this.walkQueue.length > 0) {
      const nextStep = this.walkQueue.shift()!;
      if (this.isTileWalkable(nextStep.x, nextStep.z)) {
        const dx = nextStep.x - this.player.x;
        const dz = nextStep.z - this.player.z;
        this.player.facingAngle = Math.atan2(dx, dz);
        this.player.x = nextStep.x;
        this.player.z = nextStep.z;
        this.player.action = "walking";
        this.syncWorldWindow(true);
      } else {
        this.walkQueue = [];
        this.player.action = "idle";
      }
    }

    // Advance combat or pending pickup, NPC interaction, fire interaction, or object interaction.
    if (this.combatNpcId !== null) {
      this.processCombatStep(this.combatNpcId);
    } else if (this.walkQueue.length === 0 && this.pendingGroundItemId !== null) {
      this.processGroundItemPickup(this.pendingGroundItemId);
    } else if (this.walkQueue.length === 0 && this.pendingNpcId !== null) {
      this.processNpcInteraction(this.pendingNpcId);
    } else if (this.walkQueue.length === 0 && this.pendingFireId !== null) {
      this.processFireInteraction(this.pendingFireId);
    } else if (this.walkQueue.length === 0 && this.pendingObjectId !== null) {
      this.processObjectInteraction(this.pendingObjectId);
    } else if (this.walkQueue.length === 0 && this.player.action === "walking") {
      this.player.action = "idle";
    }
  }

  private handleCommand(cmd: ClientCommand): void {
    switch (cmd.type) {
      case "walk_to": {
        this.pendingObjectId = null;
        this.pendingFireId = null;
        this.pendingNpcId = null;
        this.combatNpcId = null;
        this.player.targetNpcId = null;
        this.player.activeDialogue = null;
        this.pendingGroundItemId = null;
        this.player.targetObjectId = null;
        this.player.activeStation = null;
        this.chopProgressTicks = 0;
        const path = findPath(
          { x: this.player.x, z: this.player.z },
          cmd.target,
          this.world.size,
          this.isTileWalkable
        );
        this.walkQueue = path;
        if (path.length === 0 && (cmd.target.x !== this.player.x || cmd.target.z !== this.player.z)) {
          this.pushEvent("warning", "I can't reach that.");
        }
        break;
      }

      case "interact_object": {
        const obj = this.getObjectById(cmd.objectId);
        if (!obj) {
          return;
        }
        const def = WORLD_OBJECT_DEFS[obj.kind];
        const isStation =
          obj.kind === "furnace" ||
          obj.kind === "anvil" ||
          obj.kind === "potter_wheel" ||
          obj.kind === "campfire" ||
          obj.kind === "range" ||
          obj.kind === "stairs_up" ||
          obj.kind === "stairs_down" ||
          obj.kind === "altar" ||
          obj.kind === "well" ||
          obj.kind === "grain_mill" ||
          obj.kind === "wheat" ||
          obj.kind === "chest" ||
          obj.kind === "bank_booth";
        if (!def.logItemId && !def.oreItemId && !def.fishItemId && !isStation) {
          this.pushEvent("info", `Nothing interesting happens with the ${def.name.toLowerCase()}.`);
          return;
        }
        if (!isStation && !def.fishItemId && obj.depleted) {
          this.pushEvent(
            "info",
            def.oreItemId
              ? "There is no ore left in this rock."
              : "That tree has already been cut down."
          );
          return;
        }

        const adjacent = findNearestAdjacentTile(
          { x: this.player.x, z: this.player.z },
          { x: obj.x, z: obj.z },
          this.world.size,
          this.isTileWalkable
        );
        if (!adjacent) {
          this.pushEvent("warning", "I can't reach that.");
          return;
        }

        this.player.activeStation = null;
        this.pendingObjectId = obj.id;
        this.pendingFireId = null;
        this.pendingNpcId = null;
        this.combatNpcId = null;
        this.player.targetNpcId = null;
        this.pendingGroundItemId = null;
        this.player.targetObjectId = obj.id;
        this.chopProgressTicks = 0;
        this.walkQueue = findPath(
          { x: this.player.x, z: this.player.z },
          adjacent,
          this.world.size,
          this.isTileWalkable
        );
        break;
      }

      case "interact_fire": {
        const fire = this.fires.find((f) => f.id === cmd.fireId);
        if (!fire) {
          this.pushEvent("info", "That fire has already gone out.");
          return;
        }
        const adj = findNearestAdjacentTile(
          { x: this.player.x, z: this.player.z },
          { x: fire.x, z: fire.z },
          this.world.size,
          this.isTileWalkable
        );
        if (!adj) {
          this.pushEvent("warning", "I can't reach that fire.");
          return;
        }
        this.player.activeStation = null;
        this.pendingObjectId = null;
        this.pendingNpcId = null;
        this.combatNpcId = null;
        this.player.targetNpcId = null;
        this.pendingGroundItemId = null;
        this.player.targetObjectId = null;
        this.chopProgressTicks = 0;
        this.pendingFireId = fire.id;
        const dist = Math.abs(fire.x - this.player.x) + Math.abs(fire.z - this.player.z);
        if (dist <= 1) {
          this.walkQueue = [];
        } else {
          this.walkQueue = findPath(
            { x: this.player.x, z: this.player.z },
            adj,
            this.world.size,
            this.isTileWalkable
          );
        }
        break;
      }

      case "interact_npc": {
        const npc = this.world.npcs.find((n) => n.id === cmd.npcId);
        if (!npc || npc.dead) {
          return;
        }
        const def = NPC_DEFS[npc.kind];
        this.pendingObjectId = null;
        this.pendingFireId = null;
        this.pendingGroundItemId = null;
        this.player.targetObjectId = null;
        this.player.activeStation = null;
        this.chopProgressTicks = 0;

        if (def.role === "creature") {
          this.pendingNpcId = null;
          this.combatNpcId = npc.id;
          this.player.targetNpcId = npc.id;
          this.player.action = "fighting";
          const dist = Math.max(Math.abs(npc.x - this.player.x), Math.abs(npc.z - this.player.z));
          const range = this.isUsingBow() ? 6 : 1;
          if (dist <= range) {
            this.walkQueue = [];
          } else {
            const adj = findNearestAdjacentTile(
              { x: this.player.x, z: this.player.z },
              { x: npc.x, z: npc.z },
              this.world.size,
              this.isTileWalkable
            );
            if (adj) {
              this.walkQueue = findPath(
                { x: this.player.x, z: this.player.z },
                adj,
                this.world.size,
                this.isTileWalkable
              );
            }
          }
          return;
        }

        this.combatNpcId = null;
        this.player.targetNpcId = null;
        const dist = Math.abs(npc.x - this.player.x) + Math.abs(npc.z - this.player.z);
        this.pendingNpcId = npc.id;
        if (dist <= 1) {
          this.walkQueue = [];
        } else {
          const adj = findNearestAdjacentTile(
            { x: this.player.x, z: this.player.z },
            { x: npc.x, z: npc.z },
            this.world.size,
            this.isTileWalkable
          );
          if (!adj) {
            this.pendingNpcId = null;
            this.pushEvent("warning", "I can't reach them right now.");
            return;
          }
          this.walkQueue = findPath(
            { x: this.player.x, z: this.player.z },
            adj,
            this.world.size,
            this.isTileWalkable
          );
        }
        break;
      }

      case "pickup_item": {
        const groundItem = this.groundItems.find((item) => item.id === cmd.groundItemId);
        if (!groundItem) {
          this.pushEvent("info", "That item is no longer there.");
          return;
        }

        this.pendingObjectId = null;
        this.pendingFireId = null;
        this.player.targetObjectId = null;
        this.chopProgressTicks = 0;
        this.pendingGroundItemId = groundItem.id;

        if (this.player.x === groundItem.x && this.player.z === groundItem.z) {
          this.walkQueue = [];
        } else {
          const path = findPath(
            { x: this.player.x, z: this.player.z },
            { x: groundItem.x, z: groundItem.z },
            this.world.size,
            this.isTileWalkable
          );
          if (path.length === 0) {
            this.pendingGroundItemId = null;
            this.pushEvent("warning", "I can't reach that.");
            return;
          }
          this.walkQueue = path;
        }
        break;
      }

      case "equip_item": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const def = ITEM_DEFS[slot.itemId];
        if (!def.equipSlot) {
          this.pushEvent("info", `You can't equip the ${def.name.toLowerCase()}.`);
          return;
        }

        const reqLvl = def.requiredLevel ?? 1;
        if (def.category === "wood_axe" && this.player.skills.woodcutting.level < reqLvl) {
          this.pushEvent(
            "warning",
            `You need a Woodcutting level of ${reqLvl} to wield a ${def.name.toLowerCase()}.`
          );
          return;
        }
        if (def.category === "pickaxe" && this.player.skills.mining.level < reqLvl) {
          this.pushEvent(
            "warning",
            `You need a Mining level of ${reqLvl} to wield a ${def.name.toLowerCase()}.`
          );
          return;
        }
        if (
          (def.category === "helmet" ||
            def.category === "platebody" ||
            def.category === "platelegs") &&
          this.player.skills.defence.level < reqLvl
        ) {
          this.pushEvent(
            "warning",
            `You need a Defence level of ${reqLvl} to wear a ${def.name.toLowerCase()}.`
          );
          return;
        }

        const targetSlot = def.equipSlot;
        const currentlyEquipped = this.player.equipment[targetSlot];

        // Two-handed weapon displaces any equipped shield.
        if (targetSlot === "weapon" && def.twoHanded && this.player.equipment.shield) {
          const displacedShield = this.player.equipment.shield;
          if (!currentlyEquipped) {
            // The inventory slot being vacated by the 2H weapon receives the shield.
            this.player.equipment.weapon = { ...slot };
            this.player.equipment.shield = null;
            this.player.inventory[cmd.slotIndex] = { ...displacedShield };
          } else if (this.hasFreeInventorySlot()) {
            this.player.equipment.weapon = { ...slot };
            this.player.equipment.shield = null;
            this.player.inventory[cmd.slotIndex] = { ...currentlyEquipped };
            this.addItemToInventory(displacedShield.itemId, displacedShield.quantity);
          } else {
            this.pushEvent(
              "warning",
              "You need an extra free inventory slot to unequip your shield."
            );
            return;
          }
          if (this.combatNpcId === null && this.player.selectedSpell !== null) {
            this.player.selectedSpell = null;
          }
          this.pushEvent("info", `You equip the ${def.name.toLowerCase()}.`);
          break;
        }

        // Equipping a shield displaces any currently wielded two-handed weapon.
        if (
          targetSlot === "shield" &&
          this.player.equipment.weapon &&
          ITEM_DEFS[this.player.equipment.weapon.itemId].twoHanded
        ) {
          const displacedWeapon = this.player.equipment.weapon;
          if (!currentlyEquipped) {
            this.player.equipment.shield = { ...slot };
            this.player.equipment.weapon = null;
            this.player.inventory[cmd.slotIndex] = { ...displacedWeapon };
          } else if (this.hasFreeInventorySlot()) {
            this.player.equipment.shield = { ...slot };
            this.player.equipment.weapon = null;
            this.player.inventory[cmd.slotIndex] = { ...currentlyEquipped };
            this.addItemToInventory(displacedWeapon.itemId, displacedWeapon.quantity);
          } else {
            this.pushEvent(
              "warning",
              "You need an extra free inventory slot to unequip your two-handed weapon."
            );
            return;
          }
          if (this.combatNpcId === null && this.player.selectedSpell !== null) {
            this.player.selectedSpell = null;
          }
          this.pushEvent("info", `You equip the ${def.name.toLowerCase()}.`);
          break;
        }

        if (def.stackable && currentlyEquipped && currentlyEquipped.itemId === slot.itemId) {
          this.player.equipment[targetSlot] = {
            itemId: currentlyEquipped.itemId,
            quantity: currentlyEquipped.quantity + slot.quantity
          };
          this.player.inventory[cmd.slotIndex] = null;
        } else {
          this.player.equipment[targetSlot] = { ...slot };
          this.player.inventory[cmd.slotIndex] = currentlyEquipped ? { ...currentlyEquipped } : null;
        }

        if (
          targetSlot === "weapon" &&
          this.combatNpcId === null &&
          this.player.selectedSpell !== null
        ) {
          this.player.selectedSpell = null;
        }
        this.pushEvent("info", `You equip the ${def.name.toLowerCase()}.`);
        break;
      }

      case "unequip_item": {
        const equipped = this.player.equipment[cmd.slot];
        if (!equipped) {
          return;
        }
        if (!this.canHoldItem(equipped.itemId)) {
          this.pushEvent("warning", "Your inventory is too full to unequip that.");
          return;
        }
        this.addItemToInventory(equipped.itemId, equipped.quantity);
        this.player.equipment[cmd.slot] = null;
        if (
          cmd.slot === "weapon" &&
          this.combatNpcId === null &&
          this.player.selectedSpell !== null
        ) {
          this.player.selectedSpell = null;
        }
        const def = ITEM_DEFS[equipped.itemId];
        this.pushEvent("info", `You unequip the ${def.name.toLowerCase()}.`);
        break;
      }

      case "store_tool": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const def = ITEM_DEFS[slot.itemId];
        if (!def.toolBeltSlot) {
          this.pushEvent("info", `The ${def.name.toLowerCase()} doesn't fit on your tool belt.`);
          return;
        }
        const previousTool = this.player.toolBelt[def.toolBeltSlot];
        this.player.toolBelt[def.toolBeltSlot] = { ...slot };
        this.player.inventory[cmd.slotIndex] = previousTool ? { ...previousTool } : null;
        this.pushEvent("info", `You attach the ${def.name.toLowerCase()} to your tool belt.`);
        break;
      }

      case "retrieve_tool": {
        const stored = this.player.toolBelt[cmd.slot];
        if (!stored) {
          return;
        }
        if (!this.canHoldItem(stored.itemId)) {
          this.pushEvent("warning", "Your inventory is too full to remove that tool.");
          return;
        }
        this.addItemToInventory(stored.itemId, stored.quantity);
        this.player.toolBelt[cmd.slot] = null;
        const def = ITEM_DEFS[stored.itemId];
        this.pushEvent("info", `You move the ${def.name.toLowerCase()} to your bag.`);
        break;
      }

      case "close_station": {
        this.player.activeStation = null;
        this.player.activeShopId = null;
        break;
      }

      case "close_dialogue": {
        this.player.activeDialogue = null;
        break;
      }

      case "dialogue_choice": {
        const dlg = this.player.activeDialogue;
        if (!dlg) {
          break;
        }
        const opt = dlg.options.find((o) => o.id === cmd.optionId);
        if (!opt) {
          break;
        }
        const def = NPC_DEFS[dlg.npcKind];
        if (opt.action === "accept_quest" && opt.questId) {
          const qDef = QUEST_DEFS[opt.questId];
          const existing = this.player.quests[opt.questId];
          if (qDef && (!existing || existing.status === "not_started")) {
            const missing = getMissingQuestRequirements(qDef, this.player.skills);
            if (qDef.requiresMagicUnlocked && !this.player.magicUnlocked) {
              this.pushEvent(
                "warning",
                `Speak with Mage Alaric at the Arcane Emporium to unlock Magic before starting ${qDef.name}.`
              );
            } else if (missing.length > 0) {
              this.pushEvent(
                "warning",
                `You need ${missing.join(", ")} to start ${qDef.name}.`
              );
            } else {
              this.player.quests[opt.questId] = { status: "in_progress", progress: {} };
              this.pushEvent("skill", `Quest started: ${qDef.name}!`);
            }
          }
          this.player.activeDialogue = null;
          break;
        }
        if (opt.action === "complete_quest" && opt.questId) {
          const qDef = QUEST_DEFS[opt.questId];
          const existing = this.player.quests[opt.questId];
          if (
            qDef &&
            existing?.status === "in_progress" &&
            areQuestObjectivesComplete(qDef, existing, (itemId) => this.countItemInInventory(itemId))
          ) {
            for (const obj of qDef.objectives) {
              if (obj.kind === "deliver" && obj.consumeOnTurnIn && obj.itemId) {
                this.consumeItemFromInventory(obj.itemId, obj.target);
              }
            }
            existing.status = "completed";
            this.grantQuestRewards(qDef.id);
          }
          this.player.activeDialogue = null;
          break;
        }
        if (opt.action === "accept_bounty") {
          if (!this.player.activeBounty) {
            const cmb = computeCombatLevel(this.player.skills);
            const contract = rollBountyContract(cmb, this.player.bountyStreak ?? 0);
            this.player.activeBounty = contract;
            this.pushEvent(
              "skill",
              `Bounty assigned: Defeat ${contract.required}× ${contract.targetName} (${contract.regionHint}).`
            );
          }
          this.player.activeDialogue = null;
          break;
        }
        if (opt.action === "claim_bounty") {
          const b = this.player.activeBounty;
          if (b && b.killed >= b.required) {
            this.player.coins += b.coinReward;
            this.player.bountyStreak = (this.player.bountyStreak ?? 0) + 1;
            this.player.bountiesCompleted = (this.player.bountiesCompleted ?? 0) + 1;
            const splitXp = Math.max(1, Math.round(b.xpReward / 4));
            this.grantXp("attack", splitXp);
            this.grantXp("strength", splitXp);
            this.grantXp("defence", splitXp);
            this.grantXp("hitpoints", splitXp);
            this.pushEvent(
              "skill",
              `Bounty complete! Earned ${b.coinReward} gp and ${b.xpReward} combat XP (Streak: ${this.player.bountyStreak}).`
            );
            this.player.activeBounty = null;
          }
          this.player.activeDialogue = null;
          break;
        }
        if (opt.action === "abandon_bounty") {
          if (this.player.activeBounty) {
            this.player.activeBounty = null;
            this.player.bountyStreak = 0;
            this.pushEvent("warning", "Bounty contract abandoned. Your streak has been reset.");
          }
          this.player.activeDialogue = null;
          break;
        }
        if (opt.action === "open_shop" && def.shopId) {
          this.player.activeDialogue = null;
          this.player.activeStation = "shop";
          this.player.activeShopId = def.shopId;
          break;
        }
        if (opt.action === "next" && def.dialogue && def.dialogue.length > 0) {
          const idx = this.npcDialogueIndex.get(dlg.npcId) ?? 0;
          const nextLine = def.dialogue[idx % def.dialogue.length];
          this.npcDialogueIndex.set(dlg.npcId, idx + 1);
          this.player.activeDialogue = {
            ...dlg,
            text: nextLine
          };
          break;
        }
        this.player.activeDialogue = null;
        break;
      }

      case "add_fuel": {
        if (this.player.activeStation !== "furnace") {
          this.pushEvent("warning", "Walk to the furnace to add fuel.");
          return;
        }
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const fuelGain = FUEL_VALUES[slot.itemId];
        if (!fuelGain) {
          this.pushEvent("warning", "Only logs or coal can fuel the furnace.");
          return;
        }
        const item = ITEM_DEFS[slot.itemId];
        if (slot.quantity > 1) {
          this.player.inventory[cmd.slotIndex] = {
            itemId: slot.itemId,
            quantity: slot.quantity - 1
          };
        } else {
          this.player.inventory[cmd.slotIndex] = null;
        }
        this.player.furnaceFuel += fuelGain;
        this.pushEvent(
          "info",
          `You toss ${item.name.toLowerCase()} into the furnace (+${fuelGain} fuel, total ${this.player.furnaceFuel}).`
        );
        break;
      }

      case "smelt_bar": {
        if (this.player.activeStation !== "furnace") {
          this.pushEvent("warning", "Walk to the furnace to smelt bars.");
          return;
        }
        const recipe = [...SMELTING_RECIPES, ...PRECIOUS_SMELTING_RECIPES].find(
          (r) => r.barId === cmd.barId
        );
        if (!recipe) {
          return;
        }
        if (this.player.skills.smithing.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Smithing level of ${recipe.requiredLevel} to smelt a ${recipe.name.toLowerCase()}.`
          );
          return;
        }
        if (this.player.furnaceFuel < recipe.fuelCost) {
          this.pushEvent(
            "warning",
            `The furnace needs ${recipe.fuelCost} fuel (${this.player.furnaceFuel} available). Add logs or coal!`
          );
          return;
        }
        for (const ing of recipe.ingredients) {
          if (this.countItemInInventory(ing.itemId) < ing.quantity) {
            this.pushEvent(
              "warning",
              `You need ${ing.quantity}× ${ITEM_DEFS[ing.itemId].name.toLowerCase()} to smelt a ${recipe.name.toLowerCase()}.`
            );
            return;
          }
        }
        for (const ing of recipe.ingredients) {
          this.consumeItemFromInventory(ing.itemId, ing.quantity);
        }
        this.player.furnaceFuel -= recipe.fuelCost;
        this.addItemToInventory(recipe.barId, 1);
        this.grantXp("smithing", recipe.xpReward);
        this.pushEvent("info", `You smelt a ${recipe.name.toLowerCase()}.`);
        this.recordQuestProgress("smelt", { itemId: recipe.barId });
        break;
      }

      case "forge_item": {
        if (this.player.activeStation !== "anvil") {
          this.pushEvent("warning", "Walk to the anvil to forge items.");
          return;
        }
        const recipe = FORGING_RECIPES.find((r) => r.outputItemId === cmd.itemId);
        if (!recipe) {
          return;
        }
        const outDef = ITEM_DEFS[recipe.outputItemId];
        if (this.player.skills.smithing.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Smithing level of ${recipe.requiredLevel} to forge a ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.barId) < recipe.barCost) {
          this.pushEvent(
            "warning",
            `You need ${recipe.barCost}× ${ITEM_DEFS[recipe.barId].name.toLowerCase()} to forge a ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        this.consumeItemFromInventory(recipe.barId, recipe.barCost);
        this.addItemToInventory(recipe.outputItemId, recipe.outputQuantity);
        this.grantXp("smithing", recipe.xpReward);
        const qtyText = recipe.outputQuantity > 1 ? `${recipe.outputQuantity}× ` : "a ";
        this.pushEvent("info", `You forge ${qtyText}${outDef.name.toLowerCase()}!`);
        this.recordQuestProgress("forge", { itemId: recipe.outputItemId });
        break;
      }

      case "open_fletching":
      case "open_crafting": {
        break;
      }

      case "soften_clay": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        if (slot.itemId === "clay") {
          this.player.inventory[cmd.slotIndex] = { itemId: "soft_clay", quantity: slot.quantity };
          this.pushEvent("info", "You soften the clay with water.");
        } else if (slot.itemId === "cowhide") {
          this.player.inventory[cmd.slotIndex] = { itemId: "leather", quantity: slot.quantity };
          this.pushEvent("info", "You tan the cowhide into supple leather.");
        }
        break;
      }

      case "shape_pottery": {
        if (this.player.activeStation !== "potter_wheel") {
          this.pushEvent("warning", "Walk to the potter's wheel to shape clay.");
          return;
        }
        const recipe = POTTERY_RECIPES.find((r) => r.unfiredItemId === cmd.unfiredItemId);
        if (!recipe) {
          return;
        }
        if (this.player.skills.crafting.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Crafting level of ${recipe.requiredLevel} to shape a ${recipe.label.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory("soft_clay") < 1) {
          this.pushEvent("warning", "You need soft clay to shape pottery.");
          return;
        }
        this.consumeItemFromInventory("soft_clay", 1);
        this.addItemToInventory(recipe.unfiredItemId, 1);
        this.grantXp("crafting", recipe.wheelXp);
        this.pushEvent(
          "info",
          `You shape the soft clay into an unfired ${recipe.label.toLowerCase()}.`
        );
        break;
      }

      case "fire_pottery": {
        if (this.player.activeStation !== "furnace") {
          this.pushEvent("warning", "Walk to the furnace to fire pottery.");
          return;
        }
        const recipe = POTTERY_RECIPES.find((r) => r.unfiredItemId === cmd.unfiredItemId);
        if (!recipe) {
          return;
        }
        if (this.player.skills.crafting.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Crafting level of ${recipe.requiredLevel} to fire a ${recipe.label.toLowerCase()}.`
          );
          return;
        }
        if (this.player.furnaceFuel < recipe.fuelCost) {
          this.pushEvent(
            "warning",
            `The furnace needs at least ${recipe.fuelCost} fuel to fire pottery.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.unfiredItemId) < 1) {
          this.pushEvent(
            "warning",
            `You don't have an unfired ${recipe.label.toLowerCase()} to fire.`
          );
          return;
        }
        this.consumeItemFromInventory(recipe.unfiredItemId, 1);
        this.player.furnaceFuel -= recipe.fuelCost;
        this.addItemToInventory(recipe.firedItemId, 1);
        this.grantXp("crafting", recipe.fireXp);
        this.pushEvent("info", `You fire the ${recipe.label.toLowerCase()} in the furnace!`);
        break;
      }

      case "craft_item": {
        const recipe = CRAFTING_RECIPES.find((r) => r.outputItemId === cmd.itemId);
        if (!recipe) {
          return;
        }
        const toolOk = recipe.requiredTool === "needle" ? this.hasNeedle() : this.hasChisel();
        if (!toolOk) {
          this.pushEvent(
            "warning",
            `You need a ${recipe.requiredTool} on your tool belt or in your bag.`
          );
          return;
        }
        const outDef = ITEM_DEFS[recipe.outputItemId];
        if (this.player.skills.crafting.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Crafting level of ${recipe.requiredLevel} to craft ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        for (const ing of recipe.ingredients) {
          if (this.countItemInInventory(ing.itemId) < ing.quantity) {
            this.pushEvent(
              "warning",
              `You need ${ing.quantity}× ${ITEM_DEFS[ing.itemId].name.toLowerCase()}.`
            );
            return;
          }
        }
        for (const ing of recipe.ingredients) {
          this.consumeItemFromInventory(ing.itemId, ing.quantity);
        }
        this.addItemToInventory(recipe.outputItemId, 1);
        this.grantXp("crafting", recipe.xpReward);
        this.pushEvent("info", `You craft a ${outDef.name.toLowerCase()}.`);
        break;
      }

      case "cook_dish": {
        if (this.player.activeStation !== "cooking") {
          this.pushEvent("warning", "Walk to a fire or campfire to cook this dish.");
          return;
        }
        const recipe = POTTERY_COOKING_RECIPES.find((r) => r.outputItemId === cmd.outputItemId);
        if (!recipe) {
          return;
        }
        const outDef = ITEM_DEFS[recipe.outputItemId];
        if (this.player.skills.cooking.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Cooking level of ${recipe.requiredLevel} to make ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.rawItemId) < 1) {
          this.pushEvent(
            "warning",
            `You need ${ITEM_DEFS[recipe.rawItemId].name.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.containerItemId) < 1) {
          this.pushEvent(
            "warning",
            `You need a ${ITEM_DEFS[recipe.containerItemId].name.toLowerCase()}.`
          );
          return;
        }
        this.consumeItemFromInventory(recipe.rawItemId, 1);
        this.consumeItemFromInventory(recipe.containerItemId, 1);
        this.addItemToInventory(recipe.outputItemId, 1);
        this.grantXp("cooking", recipe.xpReward);
        this.pushEvent("info", `You prepare a delicious ${outDef.name.toLowerCase()}!`);
        break;
      }

      case "bake_item": {
        if (this.player.activeStation !== "cooking") {
          this.pushEvent("warning", "Walk to a fire or campfire to bake this item.");
          return;
        }
        const recipe = BAKING_RECIPES.find((r) => r.outputItemId === cmd.outputItemId);
        if (!recipe) {
          return;
        }
        const outDef = ITEM_DEFS[recipe.outputItemId];
        if (this.player.skills.cooking.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Cooking level of ${recipe.requiredLevel} to bake ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        for (const ing of recipe.ingredients) {
          if (this.countItemInInventory(ing.itemId) < ing.quantity) {
            this.pushEvent(
              "warning",
              `You need ${ing.quantity}× ${ITEM_DEFS[ing.itemId].name.toLowerCase()} to bake ${outDef.name.toLowerCase()}.`
            );
            return;
          }
        }
        for (const ing of recipe.ingredients) {
          this.consumeItemFromInventory(ing.itemId, ing.quantity);
        }
        this.addItemToInventory(recipe.outputItemId, 1);
        this.grantXp("cooking", recipe.xpReward);
        this.pushEvent("info", `You bake a fresh ${outDef.name.toLowerCase()}!`);
        break;
      }

      case "fletch_item": {
        if (!this.hasKnife()) {
          this.pushEvent("warning", "You need a knife on your tool belt or in your bag to fletch.");
          return;
        }

        if (cmd.recipeKind === "arrow") {
          if (!cmd.metal) {
            return;
          }
          const info = getArrowAssemblyInfo(cmd.wood, cmd.metal);
          if (this.player.skills.fletching.level < info.requiredLevel) {
            this.pushEvent(
              "warning",
              `You need a Fletching level of ${info.requiredLevel} to make ${ITEM_DEFS[info.outputItemId].name.toLowerCase()}.`
            );
            return;
          }
          const shafts = this.countItemInInventory(info.shaftItemId);
          const tips = this.countItemInInventory(info.tipsItemId);
          const batch = Math.min(info.maxBatch, shafts, tips);
          if (batch <= 0) {
            this.pushEvent(
              "warning",
              `You need ${ITEM_DEFS[info.shaftItemId].name.toLowerCase()} and ${ITEM_DEFS[info.tipsItemId].name.toLowerCase()}.`
            );
            return;
          }
          if (!this.canHoldItem(info.outputItemId)) {
            this.pushEvent("warning", "Your inventory is too full to hold those arrows.");
            return;
          }
          this.consumeItemFromInventory(info.shaftItemId, batch);
          this.consumeItemFromInventory(info.tipsItemId, batch);
          this.addItemToInventory(info.outputItemId, batch);
          this.grantXp("fletching", info.xpPerArrow * batch);
          this.pushEvent(
            "info",
            `You attach arrowtips to make ${batch}× ${ITEM_DEFS[info.outputItemId].name.toLowerCase()}.`
          );
          break;
        }

        const recipe = WOODCRAFT_RECIPES.find(
          (r) => r.kind === cmd.recipeKind && r.wood === cmd.wood
        );
        if (!recipe) {
          return;
        }
        const outDef = ITEM_DEFS[recipe.outputItemId];
        if (this.player.skills.fletching.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Fletching level of ${recipe.requiredLevel} to craft ${outDef.name.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.logItemId) < recipe.logCost) {
          this.pushEvent(
            "warning",
            `You need ${recipe.logCost}× ${ITEM_DEFS[recipe.logItemId].name.toLowerCase()}.`
          );
          return;
        }
        this.consumeItemFromInventory(recipe.logItemId, recipe.logCost);
        this.addItemToInventory(recipe.outputItemId, recipe.outputQuantity);
        this.grantXp("fletching", recipe.xpReward);
        const qtyLabel = recipe.outputQuantity > 1 ? `${recipe.outputQuantity}× ` : "a ";
        this.pushEvent("info", `You carve ${qtyLabel}${outDef.name.toLowerCase()}.`);
        break;
      }

      case "light_fire": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        if (!this.hasTinderbox()) {
          this.pushEvent("warning", "You need a tinderbox on your tool belt or in your bag to light a fire.");
          return;
        }
        const recipe = getFiremakingRecipe(slot.itemId);
        if (!recipe) {
          this.pushEvent("info", "You can't light that.");
          return;
        }
        if (this.player.skills.firemaking.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Firemaking level of ${recipe.requiredLevel} to light ${ITEM_DEFS[slot.itemId].name.toLowerCase()}.`
          );
          return;
        }
        if (this.fires.some((f) => f.x === this.player.x && f.z === this.player.z)) {
          this.pushEvent("warning", "You can't light a fire here; one is already burning.");
          return;
        }
        if (!this.isTileWalkable(this.player.x, this.player.z)) {
          this.pushEvent("warning", "You can't light a fire here.");
          return;
        }

        // Consume one log and spawn the ground fire on the current tile.
        if (slot.quantity <= 1) {
          this.player.inventory[cmd.slotIndex] = null;
        } else {
          this.player.inventory[cmd.slotIndex] = {
            itemId: slot.itemId,
            quantity: slot.quantity - 1
          };
        }

        const fire: FireState = {
          id: this.nextFireId++,
          x: this.player.x,
          z: this.player.z,
          logItemId: recipe.logItemId,
          litAtTick: this.tick,
          extinguishAtTick: this.tick + recipe.burnDurationTicks
        };
        this.fires.push(fire);

        // Clear ongoing movement/gathering and step onto an adjacent open tile (OSRS west-first order).
        this.walkQueue = [];
        this.pendingObjectId = null;
        this.pendingFireId = null;
        this.pendingNpcId = null;
        this.combatNpcId = null;
        this.player.targetNpcId = null;
        this.pendingGroundItemId = null;
        this.player.targetObjectId = null;
        this.player.activeStation = null;
        this.chopProgressTicks = 0;

        const stepCandidates: TileCoord[] = [
          { x: this.player.x - 1, z: this.player.z },
          { x: this.player.x + 1, z: this.player.z },
          { x: this.player.x, z: this.player.z - 1 },
          { x: this.player.x, z: this.player.z + 1 }
        ];
        const stepTile = stepCandidates.find(
          (t) =>
            this.isTileWalkable(t.x, t.z) &&
            !this.fires.some((f) => f.x === t.x && f.z === t.z)
        );
        if (stepTile) {
          this.player.facingAngle = Math.atan2(fire.x - stepTile.x, fire.z - stepTile.z);
          this.player.x = stepTile.x;
          this.player.z = stepTile.z;
        }
        this.player.action = "idle";

        this.grantXp("firemaking", recipe.xpReward);
        this.pushEvent("info", `The fire catches and the ${ITEM_DEFS[recipe.logItemId].name.toLowerCase()} begin to burn.`);
        break;
      }

      case "cook_item": {
        if (this.player.activeStation !== "cooking") {
          this.pushEvent("warning", "Walk to the campfire to cook food.");
          return;
        }
        const recipe = COOKING_RECIPES.find((r) => r.rawItemId === cmd.rawItemId);
        if (!recipe) {
          return;
        }
        const rawDef = ITEM_DEFS[recipe.rawItemId];
        if (this.player.skills.cooking.level < recipe.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Cooking level of ${recipe.requiredLevel} to cook ${rawDef.name.toLowerCase()}.`
          );
          return;
        }
        if (this.countItemInInventory(recipe.rawItemId) < 1) {
          this.pushEvent("warning", `You don't have any ${rawDef.name.toLowerCase()}.`);
          return;
        }
        this.consumeItemFromInventory(recipe.rawItemId, 1);
        const lvlAdv = Math.max(0, this.player.skills.cooking.level - recipe.requiredLevel);
        const burnChance = Math.max(0, recipe.baseBurnChance - lvlAdv * 0.015);

        if (Math.random() < burnChance) {
          this.addItemToInventory("burnt_food", 1);
          this.pushEvent("warning", `Oops! You accidentally burn the ${rawDef.name.toLowerCase()}.`);
        } else {
          this.addItemToInventory(recipe.cookedItemId, 1);
          this.grantXp("cooking", recipe.xpReward);
          this.pushEvent(
            "info",
            `You successfully cook the ${ITEM_DEFS[recipe.cookedItemId].name.toLowerCase()}.`
          );
          this.recordQuestProgress("cook", { itemId: recipe.cookedItemId });
        }
        break;
      }

      case "bury_bones": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const boneDef = getBoneDef(slot.itemId);
        if (!boneDef) {
          this.pushEvent("info", "You can't bury that.");
          return;
        }
        if (slot.quantity <= 1) {
          this.player.inventory[cmd.slotIndex] = null;
        } else {
          this.player.inventory[cmd.slotIndex] = {
            itemId: slot.itemId,
            quantity: slot.quantity - 1
          };
        }
        this.grantXp("prayer", boneDef.xpReward);
        this.pushEvent("info", `You bury the ${ITEM_DEFS[slot.itemId].name.toLowerCase()}.`);
        break;
      }

      case "toggle_prayer": {
        const def = getPrayerDef(cmd.prayerId);
        const idx = this.player.activePrayers.indexOf(cmd.prayerId);
        if (idx !== -1) {
          this.player.activePrayers.splice(idx, 1);
          break;
        }
        if (this.player.skills.prayer.level < def.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Prayer level of ${def.requiredLevel} to use ${def.name}.`
          );
          return;
        }
        if (this.player.currentPrayer <= 0) {
          this.pushEvent("warning", "You have no Prayer points left! Recharge at the altar.");
          return;
        }
        this.player.activePrayers.push(cmd.prayerId);
        this.pushEvent("info", `You activate ${def.name}.`);
        break;
      }

      case "select_spell": {
        if (cmd.spellId === null) {
          this.player.selectedSpell = null;
          this.pushEvent("info", "Autocast cleared.");
          break;
        }
        if (!this.player.magicUnlocked) {
          this.pushEvent("warning", "Speak with Mage Alaric at the Arcane Emporium in Highplane to learn Magic first.");
          return;
        }
        const spell = SPELL_BY_ID[cmd.spellId];
        if (!spell || spell.tier === "utility") {
          return;
        }
        if (this.player.skills.magic.level < spell.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Magic level of ${spell.requiredLevel} to autocast ${spell.name}.`
          );
          return;
        }
        if (this.player.selectedSpell === cmd.spellId) {
          this.player.selectedSpell = null;
          this.pushEvent("info", `Stopped autocasting ${spell.name}.`);
        } else {
          this.player.selectedSpell = cmd.spellId;
          this.pushEvent("info", `Autocasting ${spell.name}.`);
        }
        break;
      }

      case "cast_utility_spell": {
        if (!this.player.magicUnlocked) {
          this.pushEvent(
            "warning",
            "Speak with Mage Alaric at the Arcane Emporium in Highplane to learn Magic first."
          );
          return;
        }
        const spell = SPELL_BY_ID[cmd.spellId];
        if (!spell || spell.tier !== "utility") {
          return;
        }
        if (spell.id === "home_teleport") {
          if (this.tick < this.player.homeTeleportReadyTick) {
            const remainingSec = Math.ceil(
              ((this.player.homeTeleportReadyTick - this.tick) * TICK_MS) / 1000
            );
            this.pushEvent(
              "warning",
              `Home Teleport is recharging (${remainingSec}s remaining).`
            );
            return;
          }
          this.player.homeTeleportReadyTick = this.tick + HOME_TELEPORT_COOLDOWN_TICKS;
          this.walkQueue = [];
          this.pendingObjectId = null;
          this.pendingFireId = null;
          this.pendingNpcId = null;
          this.combatNpcId = null;
          this.player.targetNpcId = null;
          this.player.targetObjectId = null;
          this.player.activeStation = null;
          this.player.action = "idle";
          this.player.x = this.spawnTile.x;
          this.player.z = this.spawnTile.z;
          this.player.prevX = this.spawnTile.x;
          this.player.prevZ = this.spawnTile.z;
          this.syncWorldWindow(true);
          this.pushEvent("skill", "You weave a Home Teleport and return to the courtyard.");
          break;
        }
        const enchant = JEWELRY_ENCHANT_RECIPES[spell.id];
        if (enchant) {
          if (this.player.skills.magic.level < spell.requiredLevel) {
            this.pushEvent(
              "warning",
              `You need Magic level ${spell.requiredLevel} to cast ${spell.name}.`
            );
            break;
          }
          if (this.countItemInInventory(enchant.inputItemId) < 1) {
            const inputDef = ITEM_DEFS[enchant.inputItemId];
            this.pushEvent(
              "warning",
              `You need a ${inputDef.name.toLowerCase()} in your bag to cast ${spell.name}.`
            );
            break;
          }
          if (this.player.currentMana < spell.manaCost) {
            this.pushEvent("warning", `You need ${spell.manaCost} Mana to cast ${spell.name}.`);
            break;
          }
          const weapon = this.player.equipment.weapon;
          const infiniteRune = weapon ? STAFF_INFINITE_RUNES[weapon.itemId] : undefined;
          let missingRune = false;
          for (const rc of spell.runes) {
            if (infiniteRune === rc.runeId) continue;
            if (this.countAvailableRunes(rc.runeId) < rc.quantity) {
              const runeName = ITEM_DEFS[rc.runeId].name.toLowerCase();
              this.pushEvent("warning", `You need ${rc.quantity}× ${runeName} to cast ${spell.name}.`);
              missingRune = true;
              break;
            }
          }
          if (missingRune) break;
          this.player.currentMana -= spell.manaCost;
          for (const rc of spell.runes) {
            if (infiniteRune === rc.runeId) continue;
            this.consumeRunes(rc.runeId, rc.quantity);
          }
          this.consumeItemFromInventory(enchant.inputItemId, 1);
          this.addItemToInventory(enchant.outputItemId, 1);
          this.grantXp("magic", spell.baseXp);
          this.pushEvent(
            "skill",
            `Your spell awakens an ${enchant.label}! (+${spell.baseXp} Magic XP)`
          );
          this.recordQuestProgress("enchant_any", { itemId: enchant.outputItemId });
        }
        break;
      }

      case "store_rune": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const def = ITEM_DEFS[slot.itemId];
        if (def.category !== "rune") {
          return;
        }
        if (!this.hasRunePouch()) {
          this.pushEvent(
            "warning",
            "Speak with Mage Alaric at the Arcane Emporium in Highplane to receive a rune pouch first."
          );
          return;
        }
        const runeId = slot.itemId as RuneItemId;
        this.player.runePouch[runeId] = (this.player.runePouch[runeId] ?? 0) + slot.quantity;
        this.player.inventory[cmd.slotIndex] = null;
        this.pushEvent(
          "info",
          `You store ${slot.quantity}× ${def.name.toLowerCase()} in your rune pouch.`
        );
        break;
      }

      case "withdraw_rune": {
        const stored = this.player.runePouch[cmd.runeId] ?? 0;
        if (stored <= 0) {
          return;
        }
        if (!this.canHoldItem(cmd.runeId)) {
          this.pushEvent("warning", "Your inventory is too full to withdraw runes.");
          return;
        }
        this.player.runePouch[cmd.runeId] = 0;
        this.addItemToInventory(cmd.runeId, stored);
        this.pushEvent(
          "info",
          `You withdraw ${stored}× ${ITEM_DEFS[cmd.runeId].name.toLowerCase()} from your rune pouch.`
        );
        break;
      }

      case "store_coins": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot || slot.itemId !== "coins") {
          return;
        }
        if (!this.hasCoinPouch()) {
          this.pushEvent("warning", "You need a coin pouch to store coins on your tool belt.");
          return;
        }
        this.player.coins += slot.quantity;
        this.player.inventory[cmd.slotIndex] = null;
        this.pushEvent(
          "info",
          `You add ${slot.quantity.toLocaleString()} coin${slot.quantity === 1 ? "" : "s"} to your coin pouch.`
        );
        break;
      }

      case "withdraw_coins": {
        const stored = this.player.coins;
        if (stored <= 0) {
          return;
        }
        const requested =
          cmd.quantity !== undefined ? Math.max(1, Math.floor(cmd.quantity)) : stored;
        const amount = Math.min(stored, requested);
        if (!this.canHoldItem("coins")) {
          this.pushEvent("warning", "Your inventory is too full to withdraw coins.");
          return;
        }
        this.player.coins -= amount;
        this.addItemToInventory("coins", amount);
        this.pushEvent(
          "info",
          `You withdraw ${amount.toLocaleString()} coin${amount === 1 ? "" : "s"} from your coin pouch.`
        );
        break;
      }

      case "deposit_item": {
        this.handleDepositItem(cmd.target, cmd.slotIndex, cmd.quantity);
        break;
      }

      case "withdraw_item": {
        this.handleWithdrawItem(cmd.target, cmd.itemId, cmd.quantity);
        break;
      }

      case "deposit_all": {
        this.handleDepositAll(cmd.target);
        break;
      }

      case "unlock_bank": {
        if (this.player.bankUnlocked) {
          this.pushEvent("info", "Your Bank vault is already unlocked.");
          return;
        }
        if (this.player.coins < BANK_UNLOCK_COST) {
          this.pushEvent(
            "warning",
            `You need ${BANK_UNLOCK_COST} gp in your coin pouch to unlock the Bank vault.`
          );
          return;
        }
        this.player.coins -= BANK_UNLOCK_COST;
        this.player.bankUnlocked = true;
        this.pushEvent(
          "skill",
          `You pay ${BANK_UNLOCK_COST} gp and unlock the Bank vault (${BANK_MAX_SLOTS} slots)!`
        );
        break;
      }

      case "buy_chest": {
        const cost = EXTRA_CHEST_BASE_COST * this.player.chestCount;
        if (this.player.coins < cost) {
          this.pushEvent(
            "warning",
            `You need ${cost} gp in your coin pouch to purchase another personal chest.`
          );
          return;
        }
        this.player.coins -= cost;
        this.player.chestCount += 1;
        this.pushEvent(
          "skill",
          `You buy an extra personal chest for ${cost} gp! Capacity is now ${this.player.chestCount * CHEST_SLOTS_PER_CHEST} slots.`
        );
        break;
      }

      case "buy_item": {
        const shop = SHOPS[cmd.shopId];
        if (!shop) {
          return;
        }
        const entry = shop.items.find((i) => i.itemId === cmd.itemId);
        if (!entry) {
          return;
        }
        const qty = Math.max(1, Math.min(50, Math.floor(cmd.quantity ?? 1)));
        const def = ITEM_DEFS[entry.itemId];
        const totalCost = entry.buyPrice * qty;
        if (this.player.coins < totalCost) {
          this.pushEvent(
            "warning",
            `You need ${totalCost} gp in your coin pouch to buy ${qty}× ${def.name.toLowerCase()}.`
          );
          return;
        }
        if (!this.canHoldItem(entry.itemId)) {
          this.pushEvent("warning", "Your inventory is too full.");
          return;
        }
        if (def.stackable) {
          this.player.coins -= totalCost;
          this.addItemToInventory(entry.itemId, qty);
          this.pushEvent("info", `You buy ${qty}× ${def.name.toLowerCase()} for ${totalCost} gp.`);
        } else {
          let bought = 0;
          for (let i = 0; i < qty; i++) {
            if (!this.canHoldItem(entry.itemId) || this.player.coins < entry.buyPrice) {
              break;
            }
            this.player.coins -= entry.buyPrice;
            this.addItemToInventory(entry.itemId, 1);
            bought += 1;
          }
          if (bought > 0) {
            this.pushEvent(
              "info",
              `You buy ${bought}× ${def.name.toLowerCase()} for ${bought * entry.buyPrice} gp.`
            );
          }
        }
        break;
      }

      case "sell_item": {
        const shop = SHOPS[cmd.shopId];
        if (!shop) {
          return;
        }
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const unitValue = getItemSellValue(slot.itemId, cmd.shopId);
        if (unitValue <= 0) {
          this.pushEvent("warning", "The shop won't buy that item.");
          return;
        }
        const qty =
          cmd.quantity !== undefined
            ? Math.max(1, Math.min(slot.quantity, Math.floor(cmd.quantity)))
            : slot.quantity;
        const payout = unitValue * qty;
        const def = ITEM_DEFS[slot.itemId];
        if (qty >= slot.quantity) {
          this.player.inventory[cmd.slotIndex] = null;
        } else {
          this.player.inventory[cmd.slotIndex] = {
            itemId: slot.itemId,
            quantity: slot.quantity - qty
          };
        }
        if (this.hasCoinPouch()) {
          this.player.coins += payout;
        } else {
          this.addItemToInventory("coins", payout);
        }
        this.pushEvent(
          "info",
          `You sell ${qty}× ${def.name.toLowerCase()} for ${payout.toLocaleString()} gp.`
        );
        break;
      }

      case "eat_item": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const def = ITEM_DEFS[slot.itemId];
        if (!def.healAmount) {
          return;
        }
        const maxHp = this.player.skills.hitpoints.level;
        const prevHp = this.player.currentHp;
        this.player.currentHp = Math.min(maxHp, this.player.currentHp + def.healAmount);
        const healed = this.player.currentHp - prevHp;
        if (slot.quantity > 1) {
          this.player.inventory[cmd.slotIndex] = { itemId: slot.itemId, quantity: slot.quantity - 1 };
          if (def.returnsItemId) {
            this.addItemToInventory(def.returnsItemId, 1);
          }
        } else {
          this.player.inventory[cmd.slotIndex] = def.returnsItemId
            ? { itemId: def.returnsItemId, quantity: 1 }
            : null;
        }
        this.pushEvent(
          "info",
          healed > 0
            ? `You eat the ${def.name.toLowerCase()}. It heals ${healed} HP.`
            : `You eat the ${def.name.toLowerCase()}.`
        );
        break;
      }

      case "drop_item": {
        if (cmd.slotIndex < 0 || cmd.slotIndex >= INVENTORY_SIZE) {
          return;
        }
        const slot = this.player.inventory[cmd.slotIndex];
        if (!slot) {
          return;
        }
        const item = ITEM_DEFS[slot.itemId];
        this.player.inventory[cmd.slotIndex] = null;
        this.groundItems.push({
          id: this.nextGroundItemId++,
          itemId: slot.itemId,
          quantity: slot.quantity,
          x: this.player.x,
          z: this.player.z,
          droppedAtTick: this.tick,
          despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
        });
        this.pushEvent("info", `You drop the ${item.name.toLowerCase()}.`);
        break;
      }

      case "add_friend": {
        this.addFriend(cmd.name);
        break;
      }

      case "remove_friend": {
        this.removeFriend(cmd.name);
        break;
      }

      case "add_ignore": {
        this.addIgnore(cmd.name);
        break;
      }

      case "remove_ignore": {
        this.removeIgnore(cmd.name);
        break;
      }

      case "load_save":
      case "chat_say": {
        if ("message" in cmd) {
          const parsed = parseChatCommand(cmd.message);
          if (parsed.kind === "who") {
            this.pushEvent("info", `Online (1): ${this.player.name} (solo mode)`, "chat");
          } else if (parsed.kind === "friends") {
            const list = this.player.friends ?? [];
            this.pushEvent(
              "info",
              list.length > 0 ? `Friends (${list.length}): ${list.join(", ")}` : "Your friends list is empty.",
              "chat"
            );
          } else if (parsed.kind === "ignores") {
            const list = this.player.ignoreList ?? [];
            this.pushEvent(
              "info",
              list.length > 0 ? `Ignored (${list.length}): ${list.join(", ")}` : "Your ignore list is empty.",
              "chat"
            );
          } else if (parsed.kind === "add_friend") {
            this.addFriend(parsed.targetName);
          } else if (parsed.kind === "add_friend_usage") {
            this.pushEvent("warning", "Usage: /addfriend <player name>", "chat");
          } else if (parsed.kind === "remove_friend") {
            this.removeFriend(parsed.targetName);
          } else if (parsed.kind === "remove_friend_usage") {
            this.pushEvent("warning", "Usage: /unfriend <player name>", "chat");
          } else if (parsed.kind === "add_ignore") {
            this.addIgnore(parsed.targetName);
          } else if (parsed.kind === "add_ignore_usage") {
            this.pushEvent("warning", "Usage: /ignore <player name>", "chat");
          } else if (parsed.kind === "remove_ignore") {
            this.removeIgnore(parsed.targetName);
          } else if (parsed.kind === "remove_ignore_usage") {
            this.pushEvent("warning", "Usage: /unignore <player name>", "chat");
          } else if (parsed.kind === "whisper" || parsed.kind === "whisper_usage") {
            this.pushEvent(
              "warning",
              "Whispers are available when connected to a multiplayer server.",
              "chat"
            );
          } else if (parsed.kind === "trade" || parsed.kind === "trade_usage") {
            this.pushEvent(
              "warning",
              "Trading is available when connected to a multiplayer server.",
              "chat"
            );
          } else if (parsed.kind === "say") {
            this.eventsThisTick.push({
              tick: this.tick,
              category: "info",
              channel: "chat",
              message: `${this.player.name}: ${parsed.body}`,
              speakerName: this.player.name,
              chatText: parsed.body,
              ...(parsed.color ? { chatColor: parsed.color } : {})
            });
          }
        }
        break;
      }

      case "set_name": {
        if ("name" in cmd) {
          const clean = cmd.name
            .trim()
            .replace(/[^a-zA-Z0-9 _-]/g, "")
            .slice(0, 18);
          if (clean.length > 0) {
            (this.player as { name: string }).name = clean;
            this.pushEvent("info", `Player name set to ${clean}.`);
          }
        }
        break;
      }
    }
  }

  private stepNpcs(): void {
    const busyNpcIds = new Set<number>();
    if (this.pendingNpcId !== null) busyNpcIds.add(this.pendingNpcId);
    if (this.combatNpcId !== null) busyNpcIds.add(this.combatNpcId);
    const occupiedPlayerTiles = new Set<string>([`${this.player.x},${this.player.z}`]);
    this.stepSharedNpcs(this.world.npcs, busyNpcIds, occupiedPlayerTiles);
  }

  private stepSharedNpcs(
    npcs: NpcState[],
    busyNpcIds: Set<number>,
    occupiedPlayerTiles: Set<string>
  ): void {
    const dirs: readonly [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    for (const npc of npcs) {
      npc.prevX = npc.x;
      npc.prevZ = npc.z;

      if (npc.dead) {
        if (this.tick >= npc.respawnAtTick) {
          npc.dead = false;
          npc.hp = npc.maxHp;
          npc.x = npc.homeX;
          npc.z = npc.homeZ;
          npc.prevX = npc.homeX;
          npc.prevZ = npc.homeZ;
          npc.respawnAtTick = 0;
        }
        continue;
      }

      // Pause wandering while talking or actively fighting any player.
      if (busyNpcIds.has(npc.id)) {
        continue;
      }

      npc.wanderCooldownTicks -= 1;
      if (npc.wanderCooldownTicks > 0) {
        continue;
      }
      npc.wanderCooldownTicks = 4 + Math.floor(Math.random() * 6);

      const def = NPC_DEFS[npc.kind];
      const candidates: TileCoord[] = [];
      for (const [dx, dz] of dirs) {
        const nx = npc.x + dx;
        const nz = npc.z + dz;
        if (Math.abs(nx - npc.homeX) > def.wanderRadius || Math.abs(nz - npc.homeZ) > def.wanderRadius) {
          continue;
        }
        if (occupiedPlayerTiles.has(`${nx},${nz}`)) {
          continue;
        }
        if (!this.isTileWalkable(nx, nz)) {
          continue;
        }
        const occupiedByNpc = npcs.some(
          (other) => !other.dead && other.id !== npc.id && other.x === nx && other.z === nz
        );
        if (occupiedByNpc) {
          continue;
        }
        candidates.push({ x: nx, z: nz });
      }

      if (candidates.length > 0) {
        const chosen = candidates[Math.floor(Math.random() * candidates.length)];
        npc.facingAngle = Math.atan2(chosen.x - npc.x, chosen.z - npc.z);
        npc.x = chosen.x;
        npc.z = chosen.z;
      }
    }
  }

  private isUsingBow(): boolean {
    const weapon = this.player.equipment.weapon;
    return weapon !== null && ITEM_DEFS[weapon.itemId].category === "bow";
  }

  private getEquipmentBonuses(): {
    atk: number;
    str: number;
    rng: number;
    mag: number;
    mana: number;
    def: number;
  } {
    let atk = 0;
    let str = 0;
    let rng = 0;
    let mag = 0;
    let mana = 0;
    let def = 0;
    for (const slotKey of EQUIPMENT_SLOTS) {
      const slot = this.player.equipment[slotKey];
      if (!slot) continue;
      const stats = ITEM_DEFS[slot.itemId].stats;
      if (!stats) continue;
      atk += stats.attackBonus ?? 0;
      str += stats.strengthBonus ?? 0;
      rng += stats.rangedBonus ?? 0;
      mag += stats.magicBonus ?? 0;
      mana += stats.manaBonus ?? 0;
      def += stats.defenceBonus ?? 0;
    }
    return { atk, str, rng, mag, mana, def };
  }

  private getMaxMana(): number {
    return computeMaxMana(this.player.skills.magic.level, this.getEquipmentBonuses().mana);
  }

  private getInfiniteRuneFromWeapon(): ItemId | null {
    const weapon = this.player.equipment.weapon;
    if (!weapon) {
      return null;
    }
    return STAFF_INFINITE_RUNES[weapon.itemId] ?? null;
  }

  private processCombatStep(npcId: number): void {
    const npc = this.world.npcs.find((n) => n.id === npcId);
    if (!npc || npc.dead) {
      this.combatNpcId = null;
      this.player.targetNpcId = null;
      this.player.action = "idle";
      return;
    }

    const def = NPC_DEFS[npc.kind];
    const dist = Math.max(Math.abs(npc.x - this.player.x), Math.abs(npc.z - this.player.z));
    const activeSpell =
      this.player.magicUnlocked && this.player.selectedSpell
        ? SPELL_BY_ID[this.player.selectedSpell]
        : null;
    const usingMagic = activeSpell !== null && activeSpell.tier !== "utility";
    const usingBow = !usingMagic && this.isUsingBow();
    const maxRange = usingMagic ? MAGIC_COMBAT_RANGE : usingBow ? 6 : 1;

    if (dist > 10) {
      this.combatNpcId = null;
      this.player.targetNpcId = null;
      this.player.action = "idle";
      return;
    }

    if (dist > maxRange) {
      if (this.walkQueue.length === 0) {
        const adj = findNearestAdjacentTile(
          { x: this.player.x, z: this.player.z },
          { x: npc.x, z: npc.z },
          this.world.size,
          this.isTileWalkable
        );
        if (adj) {
          this.walkQueue = findPath(
            { x: this.player.x, z: this.player.z },
            adj,
            this.world.size,
            this.isTileWalkable
          );
        }
      }
      return;
    }

    // In range: stop walking and face the target.
    this.walkQueue = [];
    this.player.facingAngle = Math.atan2(npc.x - this.player.x, npc.z - this.player.z);
    npc.facingAngle = Math.atan2(this.player.x - npc.x, this.player.z - npc.z);
    this.player.action = "fighting";

    const eq = this.getEquipmentBonuses();

    // Player attack roll.
    if (this.attackCooldownTicks <= 0) {
      if (usingMagic && activeSpell) {
        if (this.player.skills.magic.level < activeSpell.requiredLevel) {
          this.pushEvent(
            "warning",
            `You need a Magic level of ${activeSpell.requiredLevel} to cast ${activeSpell.name}.`
          );
          this.combatNpcId = null;
          this.player.targetNpcId = null;
          this.player.action = "idle";
          return;
        }
        if (this.player.currentMana < activeSpell.manaCost) {
          this.pushEvent(
            "warning",
            `Not enough mana to cast ${activeSpell.name} (${this.player.currentMana}/${activeSpell.manaCost}).`
          );
          this.combatNpcId = null;
          this.player.targetNpcId = null;
          this.player.action = "idle";
          return;
        }
        const infiniteRune = this.getInfiniteRuneFromWeapon();
        for (const cost of activeSpell.runes) {
          if (cost.runeId === infiniteRune) {
            continue;
          }
          if (this.countAvailableRunes(cost.runeId) < cost.quantity) {
            this.pushEvent(
              "warning",
              `You need ${cost.quantity}× ${ITEM_DEFS[cost.runeId].name.toLowerCase()} to cast ${activeSpell.name}.`
            );
            this.combatNpcId = null;
            this.player.targetNpcId = null;
            this.player.action = "idle";
            return;
          }
        }
        // Consume mana and non-infinite runes (pouch first, then bag).
        this.player.currentMana -= activeSpell.manaCost;
        for (const cost of activeSpell.runes) {
          if (cost.runeId !== infiniteRune) {
            this.consumeRunes(cost.runeId, cost.quantity);
          }
        }
        this.spellCasts.push({
          id: this.nextSpellCastId++,
          spellId: activeSpell.id,
          color: activeSpell.color,
          fromX: this.player.x,
          fromZ: this.player.z,
          toX: npc.x,
          toZ: npc.z,
          castAtTick: this.tick
        });
      } else if (usingBow) {
        const ammo = this.player.equipment.ammo;
        if (!ammo || ammo.quantity <= 0) {
          this.pushEvent("warning", "You are out of arrows!");
          this.combatNpcId = null;
          this.player.targetNpcId = null;
          this.player.action = "idle";
          return;
        }
        // Consume 1 arrow.
        if (ammo.quantity > 1) {
          this.player.equipment.ammo = { itemId: ammo.itemId, quantity: ammo.quantity - 1 };
        } else {
          this.player.equipment.ammo = null;
        }
      }

      const weaponDef = this.player.equipment.weapon
        ? ITEM_DEFS[this.player.equipment.weapon.itemId]
        : null;
      this.attackCooldownTicks = usingMagic ? 4 : weaponDef?.category === "battle_axe" ? 5 : 4;

      const npcDef = def.defenceLevel ?? 1;
      let dmg = 0;

      if (usingMagic && activeSpell) {
        const hitChance = computeMagicHitChance(this.player.skills.magic.level, eq.mag, npcDef);
        if (Math.random() <= hitChance) {
          const maxHit = computeSpellMaxHit(activeSpell, eq.mag);
          dmg = 1 + Math.floor(Math.random() * maxHit);
        }
      } else {
        const atkMult =
          !usingBow && this.player.activePrayers.includes("clarity_of_thought") ? 1.15 : 1.0;
        const strMult =
          !usingBow && this.player.activePrayers.includes("burst_of_strength") ? 1.15 : 1.0;

        const accuracyStat = usingBow
          ? this.player.skills.ranged.level + eq.rng * 0.5
          : (this.player.skills.attack.level + eq.atk * 0.5) * atkMult;
        const hitChance = Math.max(0.25, Math.min(0.92, accuracyStat / (accuracyStat + npcDef)));

        if (Math.random() <= hitChance) {
          const maxHit = usingBow
            ? Math.max(1, Math.floor(1 + this.player.skills.ranged.level * 0.25 + eq.rng * 0.25))
            : Math.max(
                1,
                Math.floor((1 + this.player.skills.strength.level * 0.25 + eq.str * 0.22) * strMult)
              );
          dmg = 1 + Math.floor(Math.random() * maxHit);
        }
      }

      npc.hp = Math.max(0, npc.hp - dmg);
      npc.lastHitTick = this.tick;
      npc.lastHitDamage = dmg;
      npc.lastHitStyle = usingMagic ? "magic" : usingBow ? "ranged" : "melee";

      if (usingMagic && activeSpell) {
        if (dmg > 0) {
          this.pushEvent(
            "info",
            `Your ${activeSpell.name} hits the ${def.name.toLowerCase()} for ${dmg} damage.`
          );
          this.grantXp("magic", activeSpell.baseXp + dmg * 2);
          this.grantXp("defence", dmg);
          this.grantXp("hitpoints", Math.max(1, Math.round(dmg * 1.33)));
        } else {
          this.pushEvent(
            "info",
            `Your ${activeSpell.name} splashes on the ${def.name.toLowerCase()}.`
          );
          this.grantXp("magic", activeSpell.baseXp);
        }
      } else if (dmg > 0) {
        this.pushEvent("info", `You hit the ${def.name.toLowerCase()} for ${dmg} damage.`);
        if (usingBow) {
          this.grantXp("ranged", dmg * 4);
        } else {
          this.grantXp("attack", dmg * 2);
          this.grantXp("strength", dmg * 2);
        }
        this.grantXp("defence", dmg);
        this.grantXp("hitpoints", Math.max(1, Math.round(dmg * 1.33)));
      } else {
        this.pushEvent("info", `You miss the ${def.name.toLowerCase()}.`);
      }

      if (npc.hp <= 0) {
        npc.dead = true;
        npc.respawnAtTick = this.tick + (def.respawnTicks ?? 18);
        this.combatNpcId = null;
        this.player.targetNpcId = null;
        this.player.action = "idle";
        this.pushEvent("skill", `You defeated the ${def.name.toLowerCase()}!`);
        if (def.isBoss) {
          this.pushEvent(
            "skill",
            `BOSS SLAIN! ${this.player.name} conquered ${def.name}! It will respawn shortly.`,
            "chat"
          );
        }
        this.recordQuestProgress("kill", { npcKind: npc.kind });
        const bounty = this.player.activeBounty;
        if (bounty && bounty.targetKind === npc.kind && bounty.killed < bounty.required) {
          bounty.killed += 1;
          if (bounty.killed >= bounty.required) {
            this.pushEvent(
              "skill",
              `Bounty target reached (${bounty.killed}/${bounty.required} ${bounty.targetName})! Report to any Guard to claim your reward.`
            );
          } else {
            this.pushEvent(
              "info",
              `Bounty progress: ${bounty.killed} / ${bounty.required} ${bounty.targetName}.`
            );
          }
        }

        if (
          npc.kind === "dark_wizard" &&
          this.player.quests.missing_grimoire?.status === "in_progress" &&
          this.countItemInInventory("royal_grimoire") === 0 &&
          (this.player.bank.royal_grimoire ?? 0) === 0 &&
          (this.player.chest.royal_grimoire ?? 0) === 0
        ) {
          this.groundItems.push({
            id: this.nextGroundItemId++,
            itemId: "royal_grimoire",
            quantity: 1,
            x: npc.x,
            z: npc.z,
            droppedAtTick: this.tick,
            despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
          });
          this.pushEvent("skill", "The dark wizard drops the stolen Royal grimoire!");
        }

        if (def.drops) {
          for (const drop of def.drops) {
            if (Math.random() <= drop.chance) {
              this.groundItems.push({
                id: this.nextGroundItemId++,
                itemId: drop.itemId,
                quantity: drop.quantity,
                x: npc.x,
                z: npc.z,
                droppedAtTick: this.tick,
                despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
              });
            }
          }
        }
        return;
      }
    }

    // NPC melee retaliation if adjacent.
    if (dist <= 1 && this.npcRetaliateCooldownTicks <= 0) {
      this.npcRetaliateCooldownTicks = 4;
      const npcMaxHit = def.maxHit ?? 1;
      const defMult = this.player.activePrayers.includes("thick_skin") ? 1.15 : 1.0;
      const playerDefRating = (this.player.skills.defence.level + eq.def * 0.45) * defMult;
      const npcHitChance = Math.max(0.18, Math.min(0.75, 4 / (4 + playerDefRating)));

      if (Math.random() <= npcHitChance) {
        let dmg = 1 + Math.floor(Math.random() * npcMaxHit);
        if (this.player.activePrayers.includes("protect_from_melee")) {
          dmg = Math.floor(dmg * 0.5);
        }
        this.player.currentHp = Math.max(0, this.player.currentHp - dmg);
        this.player.lastHitTick = this.tick;
        this.player.lastHitDamage = dmg;
        this.player.lastHitStyle = "melee";
        this.grantXp("defence", dmg * 2);
        this.pushEvent("warning", `The ${def.name.toLowerCase()} hits you for ${dmg} damage!`);

        if (this.player.currentHp <= 0) {
          this.player.currentHp = this.player.skills.hitpoints.level;
          this.player.activePrayers = [];
          this.prayerDrainAccum = 0;
          this.player.x = this.spawnTile.x;
          this.player.z = this.spawnTile.z;
          this.player.prevX = this.spawnTile.x;
          this.player.prevZ = this.spawnTile.z;
          this.syncWorldWindow(true);
          this.combatNpcId = null;
          this.player.targetNpcId = null;
          this.player.action = "idle";
          this.walkQueue = [];
          this.pushEvent("warning", "Oh dear, you are dead! You wake up back at the courtyard.");
        }
      } else {
        // Record blocked/missed hit so clients can display a 0 hit-splat.
        this.player.lastHitTick = this.tick;
        this.player.lastHitDamage = 0;
        this.player.lastHitStyle = "melee";
      }
    }
  }

  private cloneQuests(
    quests?: Partial<Record<QuestId, QuestProgressState>>
  ): Partial<Record<QuestId, QuestProgressState>> {
    const out: Partial<Record<QuestId, QuestProgressState>> = {};
    if (!quests) {
      return out;
    }
    for (const id of QUEST_IDS) {
      const entry = quests[id];
      if (!entry) {
        continue;
      }
      const status =
        entry.status === "in_progress" || entry.status === "completed"
          ? entry.status
          : "not_started";
      const progress: Record<string, number> = {};
      if (entry.progress && typeof entry.progress === "object") {
        for (const [k, v] of Object.entries(entry.progress)) {
          if (typeof v === "number" && Number.isFinite(v) && v > 0) {
            progress[k] = Math.floor(v);
          }
        }
      }
      out[id] = { status, progress };
    }
    return out;
  }

  private recordQuestProgress(
    kind: "cook" | "mine" | "smelt" | "forge" | "kill" | "enchant_any",
    payload: { itemId?: ItemId; npcKind?: NpcKind }
  ): void {
    for (const id of QUEST_IDS) {
      const state = this.player.quests[id];
      if (!state || state.status !== "in_progress") {
        continue;
      }
      const def = QUEST_DEFS[id];
      for (const obj of def.objectives) {
        if (obj.kind !== kind) {
          continue;
        }
        let matches = false;
        if (kind === "kill") {
          matches = Boolean(obj.npcKind && payload.npcKind === obj.npcKind);
        } else if (kind === "forge") {
          matches = Boolean(payload.itemId && isBronzeForgedItem(payload.itemId));
        } else if (kind === "enchant_any") {
          matches = Boolean(
            payload.itemId && obj.itemIds && obj.itemIds.includes(payload.itemId)
          );
        } else {
          matches = Boolean(obj.itemId && payload.itemId === obj.itemId);
        }
        if (!matches) {
          continue;
        }
        const prev = state.progress[obj.id] ?? 0;
        if (prev >= obj.target) {
          continue;
        }
        const next = Math.min(obj.target, prev + 1);
        state.progress[obj.id] = next;
        this.pushEvent(
          "skill",
          `Quest progress (${def.name}): ${obj.label} (${next}/${obj.target})`
        );
      }
    }
  }

  private grantQuestRewards(questId: QuestId): void {
    const def = QUEST_DEFS[questId];
    const rewards = def.rewards;
    if (rewards.coins && rewards.coins > 0) {
      this.player.coins += rewards.coins;
    }
    if (rewards.xp) {
      for (const [skillId, amount] of Object.entries(rewards.xp) as [SkillId, number][]) {
        if (amount > 0) {
          this.grantXp(skillId, amount);
        }
      }
    }
    if (rewards.items) {
      for (const item of rewards.items) {
        const def = ITEM_DEFS[item.itemId];
        if (def.stackable) {
          if (!this.addItemToInventory(item.itemId, item.quantity)) {
            this.groundItems.push({
              id: this.nextGroundItemId++,
              itemId: item.itemId,
              quantity: item.quantity,
              x: this.player.x,
              z: this.player.z,
              droppedAtTick: this.tick,
              despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
            });
          }
        } else {
          for (let i = 0; i < item.quantity; i++) {
            if (!this.addItemToInventory(item.itemId, 1)) {
              this.groundItems.push({
                id: this.nextGroundItemId++,
                itemId: item.itemId,
                quantity: 1,
                x: this.player.x,
                z: this.player.z,
                droppedAtTick: this.tick,
                despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
              });
            }
          }
        }
      }
    }
    this.pushEvent("skill", `Quest complete: ${def.name}! Rewards: ${def.rewardSummary}.`);
  }

  private handleQuestNpcInteraction(
    npcId: number,
    npcKind: NpcKind,
    npcName: string,
    hasShop: boolean
  ): boolean {
    const quests = getQuestsForNpc(npcKind);
    if (quests.length === 0) {
      return false;
    }

    const shopOption: DialogueOption[] = hasShop
      ? [{ id: "trade", label: "Browse shop", action: "open_shop" }]
      : [];

    for (const def of quests) {
      const state = this.player.quests[def.id];
      if (!state || state.status === "not_started") {
        if (def.requiresMagicUnlocked && !this.player.magicUnlocked) {
          this.player.activeDialogue = {
            npcId,
            npcKind,
            speakerName: npcName,
            text: "Speak with Mage Alaric at the Arcane Emporium first, then return for my quest.",
            options: [...shopOption, { id: "close", label: "Okay", action: "close" }]
          };
          return true;
        }
        const missing = getMissingQuestRequirements(def, this.player.skills);
        if (missing.length > 0) {
          this.player.activeDialogue = {
            npcId,
            npcKind,
            speakerName: npcName,
            text: `I have a task for you (${def.name}), but you need ${missing.join(" and ")} before you're ready. Return once you've trained up!`,
            options: [...shopOption, { id: "close", label: "I'll come back later", action: "close" }]
          };
          return true;
        }
        const recText = def.recommendedCombat
          ? ` (Recommended Combat: ${def.recommendedCombat}+)`
          : "";
        this.player.activeDialogue = {
          npcId,
          npcKind,
          speakerName: npcName,
          text: `${def.startDialogue}${recText}`,
          options: [
            {
              id: "accept",
              label: `Accept Quest: ${def.name}`,
              action: "accept_quest",
              questId: def.id
            },
            { id: "decline", label: "Not right now", action: "decline" },
            ...shopOption
          ]
        };
        return true;
      }

      if (state.status === "in_progress") {
        const ready = areQuestObjectivesComplete(def, state, (itemId) =>
          this.countItemInInventory(itemId)
        );
        if (!ready) {
          this.player.activeDialogue = {
            npcId,
            npcKind,
            speakerName: npcName,
            text: def.inProgressDialogue,
            options: [...shopOption, { id: "close", label: "I'll keep working on it", action: "close" }]
          };
          return true;
        }
        this.player.activeDialogue = {
          npcId,
          npcKind,
          speakerName: npcName,
          text: def.completeDialogue,
          options: [
            {
              id: "complete",
              label: `Complete Quest: ${def.name}`,
              action: "complete_quest",
              questId: def.id
            },
            { id: "decline", label: "Hold on a moment", action: "decline" },
            ...shopOption
          ]
        };
        return true;
      }
    }

    return false;
  }

  private processNpcInteraction(npcId: number): void {
    const npc = this.world.npcs.find((n) => n.id === npcId);
    if (!npc) {
      this.pendingNpcId = null;
      this.player.action = "idle";
      return;
    }

    const dx = npc.x - this.player.x;
    const dz = npc.z - this.player.z;
    const dist = Math.abs(dx) + Math.abs(dz);
    if (dist > 2) {
      this.pendingNpcId = null;
      this.player.action = "idle";
      return;
    }

    this.player.facingAngle = Math.atan2(dx, dz);
    npc.facingAngle = Math.atan2(-dx, -dz);

    const def = NPC_DEFS[npc.kind];
    if (def.shopId) {
      if (this.handleQuestNpcInteraction(npc.id, npc.kind, def.name, true)) {
        this.pendingNpcId = null;
        this.player.action = "idle";
        return;
      }
      this.player.activeStation = "shop";
      this.player.activeShopId = def.shopId;
      this.pendingNpcId = null;
      this.player.action = "idle";
      this.pushEvent("info", `${def.name}: "Take a look at what I have for sale."`);
      return;
    }

    if (npc.kind === "mage_trainer" && !this.player.claimedMagePack) {
      this.player.magicUnlocked = true;
      this.player.claimedMagePack = true;
      this.player.currentMana = this.getMaxMana();
      // Ensure the Rune Pouch is attached to the Tool Belt and fill it with starter runes.
      if (!this.player.toolBelt.rune_pouch) {
        this.player.toolBelt.rune_pouch = { itemId: "rune_pouch", quantity: 1 };
      }
      this.player.runePouch.air_rune += 20;
      this.player.runePouch.water_rune += 20;
      this.player.runePouch.earth_rune += 15;
      this.player.runePouch.fire_rune += 15;

      let droppedStaff = false;
      if (!this.addItemToInventory("wooden_staff", 1)) {
        droppedStaff = true;
        this.groundItems.push({
          id: this.nextGroundItemId++,
          itemId: "wooden_staff",
          quantity: 1,
          x: this.player.x,
          z: this.player.z,
          droppedAtTick: this.tick,
          despawnAtTick: this.tick + GROUND_ITEM_DESPAWN_TICKS
        });
      }
      this.pushEvent(
        "skill",
        `${def.name} hands you an apprentice's rune bundle from the Arcane Emporium!`
      );
      this.pushEvent(
        "info",
        droppedStaff
          ? `${def.name} fills your rune pouch and places a wooden staff at your feet.`
          : `${def.name} gives you a wooden staff and fills your rune pouch with starter runes.`
      );
    } else if (this.handleQuestNpcInteraction(npc.id, npc.kind, def.name, false)) {
      // Quest dialogue popup opened above.
    } else if (npc.kind === "guard") {
      const bounty = this.player.activeBounty;
      if (!bounty) {
        const streak = this.player.bountyStreak ?? 0;
        const streakNote = streak > 0 ? ` Current streak: ${streak} (+${Math.min(100, streak * 10)}% coins).` : "";
        this.player.activeDialogue = {
          npcId: npc.id,
          npcKind: npc.kind,
          speakerName: def.name,
          text: `Looking for paid work, adventurer? I have bounty contracts across Banereach.${streakNote}`,
          options: [
            { id: "accept_bounty", label: "Take bounty contract", action: "accept_bounty" },
            { id: "close", label: "Not right now", action: "close" }
          ]
        };
      } else if (bounty.killed >= bounty.required) {
        this.player.activeDialogue = {
          npcId: npc.id,
          npcKind: npc.kind,
          speakerName: def.name,
          text: `Fine hunting! Ready to turn in your ${bounty.targetName} bounty for ${bounty.coinReward} gp and ${bounty.xpReward} combat XP?`,
          options: [
            { id: "claim_bounty", label: "Claim bounty reward", action: "claim_bounty" },
            { id: "close", label: "Later", action: "close" }
          ]
        };
      } else {
        this.player.activeDialogue = {
          npcId: npc.id,
          npcKind: npc.kind,
          speakerName: def.name,
          text: `Active bounty: ${bounty.targetName} (${bounty.killed}/${bounty.required}) in ${bounty.regionHint}. Reward: ${bounty.coinReward} gp.`,
          options: [
            { id: "abandon_bounty", label: "Abandon bounty (resets streak)", action: "abandon_bounty" },
            { id: "close", label: "Back to hunting", action: "close" }
          ]
        };
      }
    } else if (def.dialogue && def.dialogue.length > 0) {
      const idx = this.npcDialogueIndex.get(npc.id) ?? 0;
      const line = def.dialogue[idx % def.dialogue.length];
      this.npcDialogueIndex.set(npc.id, idx + 1);
      const options: DialogueOption[] =
        def.dialogue.length > 1
          ? [
              { id: "next", label: "Tell me more", action: "next" },
              { id: "close", label: "Goodbye", action: "close" }
            ]
          : [{ id: "close", label: "Goodbye", action: "close" }];
      this.player.activeDialogue = {
        npcId: npc.id,
        npcKind: npc.kind,
        speakerName: def.name,
        text: line,
        options
      };
    } else {
      this.pushEvent("info", `${def.name}: ${def.examine}`);
    }

    this.pendingNpcId = null;
    this.player.action = "idle";
  }

  private processGroundItemPickup(groundItemId: number): void {
    const idx = this.groundItems.findIndex((item) => item.id === groundItemId);
    if (idx === -1) {
      this.pendingGroundItemId = null;
      this.player.action = "idle";
      return;
    }

    const groundItem = this.groundItems[idx];
    if (this.player.x !== groundItem.x || this.player.z !== groundItem.z) {
      this.pendingGroundItemId = null;
      this.player.action = "idle";
      return;
    }

    if (groundItem.itemId === "coins" && this.hasCoinPouch()) {
      this.groundItems.splice(idx, 1);
      this.player.coins += groundItem.quantity;
      this.pushEvent(
        "info",
        `You add ${groundItem.quantity.toLocaleString()} coin${groundItem.quantity === 1 ? "" : "s"} to your coin pouch.`
      );
      this.pendingGroundItemId = null;
      this.player.action = "idle";
      return;
    }

    if (!this.canHoldItem(groundItem.itemId)) {
      this.pushEvent("warning", "You don't have enough inventory space.");
      this.pendingGroundItemId = null;
      this.player.action = "idle";
      return;
    }

    this.groundItems.splice(idx, 1);
    this.addItemToInventory(groundItem.itemId, groundItem.quantity);
    const item = ITEM_DEFS[groundItem.itemId];
    this.pushEvent("info", `You take the ${item.name.toLowerCase()}.`);
    this.pendingGroundItemId = null;
    this.player.action = "idle";
  }

  private processObjectInteraction(objectId: number): void {
    const obj = this.getObjectById(objectId);
    if (!obj || obj.depleted) {
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      this.chopProgressTicks = 0;
      return;
    }

    const dx = obj.x - this.player.x;
    const dz = obj.z - this.player.z;
    const distManhattan = Math.abs(dx) + Math.abs(dz);
    if (distManhattan !== 1) {
      // Not adjacent yet (or blocked).
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      return;
    }

    const def = WORLD_OBJECT_DEFS[obj.kind];
    if (obj.kind === "grain_mill") {
      this.player.facingAngle = Math.atan2(dx, dz);
      this.player.action = "idle";
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.chopProgressTicks = 0;
      let milled = 0;
      for (let i = 0; i < this.player.inventory.length; i++) {
        const slot = this.player.inventory[i];
        if (slot && slot.itemId === "wheat") {
          this.player.inventory[i] = { itemId: "flour", quantity: slot.quantity };
          milled += slot.quantity;
        }
      }
      if (milled > 0) {
        this.grantXp("cooking", milled * 5);
        this.pushEvent(
          "skill",
          `You grind ${milled} wheat into fine flour at the grain mill (+${milled * 5} Cooking XP).`
        );
      } else {
        this.pushEvent("info", "Pick golden wheat from the nearby field to mill into flour.");
      }
      return;
    }

    if (obj.kind === "wheat") {
      this.player.facingAngle = Math.atan2(dx, dz);
      this.player.action = "idle";
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.chopProgressTicks = 0;
      if (!this.canHoldItem("wheat")) {
        this.pushEvent("warning", "Your inventory is too full to pick more wheat.");
        return;
      }
      this.addItemToInventory("wheat", 1);
      obj.depleted = true;
      obj.respawnAtTick = this.tick + (def.respawnTicks ?? 10);
      this.pushEvent("info", "You pick a sheaf of golden wheat.");
      return;
    }

    if (obj.kind === "well") {
      this.player.facingAngle = Math.atan2(dx, dz);
      this.player.action = "idle";
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.chopProgressTicks = 0;
      let softened = 0;
      for (let i = 0; i < this.player.inventory.length; i++) {
        const slot = this.player.inventory[i];
        if (slot && slot.itemId === "clay") {
          this.player.inventory[i] = { itemId: "soft_clay", quantity: slot.quantity };
          softened += slot.quantity;
        }
      }
      if (softened > 0) {
        this.pushEvent(
          "skill",
          `You draw fresh water from the town well and soften ${softened} clay.`
        );
      } else {
        this.pushEvent("info", "Cool, clear water fills the town well. Bring dry clay here to soften it.");
      }
      return;
    }

    if (obj.kind === "altar") {
      this.player.facingAngle = Math.atan2(dx, dz);
      this.player.currentPrayer = this.player.skills.prayer.level;
      this.prayerDrainAccum = 0;
      const maxMana = this.getMaxMana();
      if (this.player.magicUnlocked) {
        this.player.currentMana = maxMana;
      }
      this.player.action = "idle";
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.chopProgressTicks = 0;
      this.pushEvent(
        "skill",
        this.player.magicUnlocked
          ? `You pray at the altar, restoring Prayer (${this.player.currentPrayer}/${this.player.skills.prayer.level}) and Mana (${this.player.currentMana}/${maxMana}).`
          : `You pray at the altar and restore your Prayer points (${this.player.currentPrayer}/${this.player.skills.prayer.level}).`
      );
      return;
    }

    if (obj.kind === "stairs_up" || obj.kind === "stairs_down") {
      let destX = 208;
      let destZ = 26;
      let message = "You climb the stairs to the Upper Floor of King's Castle.";

      if (obj.x >= 300 && obj.z >= 320) {
        // Starter Town Bank Hall <-> Starter Bank Vault Basement
        if (obj.kind === "stairs_down") {
          destX = 313;
          destZ = 327;
          message = "You descend into the Starter Town Bank Vault basement.";
        } else {
          destX = 306;
          destZ = 331;
          message = "You ascend back to the Starter Town Bank Hall.";
        }
      } else if (obj.x >= 160 && obj.x <= 190 && obj.z >= 40 && obj.z <= 75) {
        // Highplane Grand Bank <-> Grand Bank Vault Basement
        if (obj.kind === "stairs_down") {
          destX = 164;
          destZ = 70;
          message = "You descend into the Grand Bank Vault basement.";
        } else {
          destX = 171;
          destZ = 56;
          message = "You ascend back to the Grand Bank.";
        }
      } else if (obj.x >= 170 && obj.x <= 195 && obj.z >= 330 && obj.z <= 360) {
        // Redwatch Bank <-> Redwatch Bank Vault Basement
        if (obj.kind === "stairs_down") {
          destX = 178;
          destZ = 353;
          message = "You descend into the Redwatch Bank Vault basement.";
        } else {
          destX = 185;
          destZ = 334;
          message = "You ascend back to the Redwatch Bank.";
        }
      } else if (obj.kind === "stairs_down") {
        // King's Castle Floor 2 -> Floor 1
        destX = 194;
        destZ = 31;
        message = "You descend the stairs to the Ground Floor of King's Castle.";
      }

      this.walkQueue = [];
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.activeStation = null;
      this.player.action = "idle";
      this.player.x = destX;
      this.player.z = destZ;
      this.player.prevX = destX;
      this.player.prevZ = destZ;
      this.syncWorldWindow(true);
      this.pushEvent("info", message);
      return;
    }

    if (
      obj.kind === "furnace" ||
      obj.kind === "anvil" ||
      obj.kind === "potter_wheel" ||
      obj.kind === "campfire" ||
      obj.kind === "range" ||
      obj.kind === "chest" ||
      obj.kind === "bank_booth"
    ) {
      this.player.facingAngle = Math.atan2(dx, dz);
      this.player.activeStation =
        obj.kind === "campfire" || obj.kind === "range"
          ? "cooking"
          : obj.kind === "bank_booth"
            ? "bank"
            : obj.kind;
      this.player.action = "idle";
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.chopProgressTicks = 0;
      return;
    }

    const isFishing = Boolean(def.fishItemId);
    const isMining = Boolean(def.oreItemId);
    const isWoodcutting = Boolean(def.logItemId);

    if ((!isMining && !isWoodcutting && !isFishing) || !def.xpReward) {
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      return;
    }

    if (isFishing && !this.hasFishingRod()) {
      this.pushEvent(
        "warning",
        "You need a fishing rod on your tool belt or in your bag to fish here."
      );
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      return;
    }

    const rewardItemId = (
      isFishing ? def.fishItemId : isMining ? def.oreItemId : def.logItemId
    )!;
    const intervalTicks =
      (isFishing
        ? def.fishIntervalTicks
        : isMining
          ? def.mineIntervalTicks
          : def.chopIntervalTicks) ?? 3;
    const requiredLevel =
      (isFishing ? def.fishingLevel : isMining ? def.miningLevel : def.woodcuttingLevel) ?? 1;
    const skillId: SkillId = isFishing ? "fishing" : isMining ? "mining" : "woodcutting";
    const skillLabel = isFishing ? "Fishing" : isMining ? "Mining" : "Woodcutting";
    const playerLevel = this.player.skills[skillId].level;

    if (playerLevel < requiredLevel) {
      this.pushEvent(
        "warning",
        isFishing
          ? `You need a ${skillLabel} level of ${requiredLevel} to fish at a ${def.name.toLowerCase()}.`
          : isMining
            ? `You need a ${skillLabel} level of ${requiredLevel} to mine a ${def.name.toLowerCase()}.`
            : `You need a ${skillLabel} level of ${requiredLevel} to chop down a ${def.name.toLowerCase()}.`
      );
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      return;
    }

    if (!this.canHoldItem(rewardItemId)) {
      this.pushEvent(
        "warning",
        isFishing
          ? "Your inventory is too full to hold any more fish."
          : isMining
            ? "Your inventory is too full to hold any more ore."
            : "Your inventory is too full to hold any more logs."
      );
      this.pendingObjectId = null;
      this.player.targetObjectId = null;
      this.player.action = "idle";
      return;
    }

    this.player.facingAngle = Math.atan2(dx, dz);
    this.player.action = isFishing ? "fishing" : isMining ? "mining" : "chopping";

    if (this.chopProgressTicks === 0) {
      this.pushEvent(
        "info",
        isFishing
          ? `You cast your line into the ${def.name.toLowerCase()}.`
          : isMining
            ? `You swing your pick at the ${def.name.toLowerCase()}.`
            : `You swing your axe at the ${def.name.toLowerCase()}.`
      );
    }

    this.chopProgressTicks += 1;
    if (this.chopProgressTicks % intervalTicks !== 0) {
      return;
    }

    // Roll harvest success using base chance + level bonus + best usable tool bonus.
    const baseChance =
      (isFishing ? def.baseFishChance : isMining ? def.baseMineChance : def.baseChopChance) ?? 0.35;
    const perLevelBonus =
      (isFishing
        ? def.fishChancePerLevel
        : isMining
          ? def.mineChancePerLevel
          : def.chopChancePerLevel) ?? 0.01;
    const levelAdvantage = Math.max(0, playerLevel - requiredLevel);
    const toolBonus = isFishing
      ? 0
      : isMining
        ? this.getBestPickaxeBonus()
        : this.getBestWoodAxeBonus();
    const successChance = Math.min(0.95, baseChance + levelAdvantage * perLevelBonus + toolBonus);

    if (Math.random() <= successChance) {
      this.addItemToInventory(rewardItemId, 1);
      this.grantXp(skillId, def.xpReward);
      if (isMining) {
        this.recordQuestProgress("mine", { itemId: rewardItemId });
      }

      const item = ITEM_DEFS[rewardItemId];
      this.pushEvent(
        "info",
        isFishing
          ? `You catch ${item.name.toLowerCase().startsWith("raw shrimp") ? "some" : "a"} ${item.name.toLowerCase()}.`
          : isMining
            ? `You manage to mine some ${item.name.toLowerCase()}.`
            : `You get some ${item.name.toLowerCase()}.`
      );

      // Small chance to uncover an uncut gem while mining metal ores.
      if (isMining && obj.kind !== "clay_rock" && Math.random() < 0.08 && this.hasFreeInventorySlot()) {
        const gemRoll = Math.random();
        const gemId: ItemId =
          gemRoll < 0.6 ? "uncut_sapphire" : gemRoll < 0.9 ? "uncut_emerald" : "uncut_ruby";
        this.addItemToInventory(gemId, 1);
        this.pushEvent("skill", `You find an ${ITEM_DEFS[gemId].name.toLowerCase()} inside the rock!`);
      }

      // Fishing spots persist continuously until inventory fills or player walks away.
      if (!isFishing && def.respawnTicks) {
        this.chopProgressTicks = 0;
        obj.depleted = true;
        obj.respawnAtTick = this.tick + def.respawnTicks;
        this.pendingObjectId = null;
        this.player.targetObjectId = null;
        this.player.action = "idle";
      }
    }
  }

  private getBestPickaxeBonus(): number {
    const playerLevel = this.player.skills.mining.level;
    let bestBonus = 0;

    const candidates: (InventorySlot | null)[] = [
      this.player.toolBelt.pickaxe,
      this.player.equipment.weapon,
      ...this.player.inventory
    ];

    for (const slot of candidates) {
      if (!slot) {
        continue;
      }
      const def = ITEM_DEFS[slot.itemId];
      if (def.category !== "pickaxe") {
        continue;
      }
      const reqLvl = def.requiredLevel ?? 1;
      if (playerLevel < reqLvl) {
        continue;
      }
      const bonus = def.stats?.miningChanceBonus ?? 0;
      if (bonus > bestBonus) {
        bestBonus = bonus;
      }
    }

    return bestBonus;
  }

  private getBestWoodAxeBonus(): number {
    const playerLevel = this.player.skills.woodcutting.level;
    let bestBonus = 0;

    const candidates: (InventorySlot | null)[] = [
      this.player.toolBelt.wood_axe,
      this.player.equipment.weapon,
      ...this.player.inventory
    ];

    for (const slot of candidates) {
      if (!slot) {
        continue;
      }
      const def = ITEM_DEFS[slot.itemId];
      if (def.category !== "wood_axe") {
        continue;
      }
      const reqLvl = def.requiredLevel ?? 1;
      if (playerLevel < reqLvl) {
        continue;
      }
      const bonus = def.stats?.chopChanceBonus ?? 0;
      if (bonus > bestBonus) {
        bestBonus = bonus;
      }
    }

    return bestBonus;
  }

  private hasFishingRod(): boolean {
    if (this.player.toolBelt.fishing_rod) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "fishing_rod"
    );
  }

  private processFireInteraction(fireId: number): void {
    const fire = this.fires.find((f) => f.id === fireId);
    if (!fire) {
      this.pendingFireId = null;
      this.player.action = "idle";
      this.pushEvent("info", "That fire has gone out.");
      return;
    }
    this.player.facingAngle = Math.atan2(fire.x - this.player.x, fire.z - this.player.z);
    this.player.action = "idle";
    this.player.activeStation = "cooking";
    this.pendingFireId = null;
  }

  private hasKnife(): boolean {
    if (this.player.toolBelt.knife) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "knife"
    );
  }

  private hasNeedle(): boolean {
    if (this.player.toolBelt.needle) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "needle"
    );
  }

  private hasChisel(): boolean {
    if (this.player.toolBelt.chisel) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "chisel"
    );
  }

  private sanitizeStorageMap(
    raw: Partial<Record<ItemId, number>> | undefined
  ): Partial<Record<ItemId, number>> {
    const clean: Partial<Record<ItemId, number>> = {};
    if (!raw) {
      return clean;
    }
    for (const [id, qty] of Object.entries(raw)) {
      const itemId = id as ItemId;
      if (ITEM_DEFS[itemId] && typeof qty === "number" && qty > 0) {
        clean[itemId] = Math.floor(qty);
      }
    }
    return clean;
  }

  private getStorageCapacity(target: "chest" | "bank"): number {
    return target === "chest" ? this.player.chestCount * CHEST_SLOTS_PER_CHEST : BANK_MAX_SLOTS;
  }

  private handleDepositItem(
    target: "chest" | "bank",
    slotIndex: number,
    requestedQty?: number
  ): void {
    if (target === "bank" && !this.player.bankUnlocked) {
      this.pushEvent("warning", "Your bank is locked. Opening a bank requires Gold (coming soon).");
      return;
    }
    if (slotIndex < 0 || slotIndex >= INVENTORY_SIZE) {
      return;
    }
    const slot = this.player.inventory[slotIndex];
    if (!slot) {
      return;
    }
    const store = target === "chest" ? this.player.chest : this.player.bank;
    const maxSlots = this.getStorageCapacity(target);
    const existing = store[slot.itemId] ?? 0;
    if (existing <= 0 && Object.keys(store).length >= maxSlots) {
      this.pushEvent(
        "warning",
        target === "chest"
          ? `Your personal chest is full (${maxSlots} unique slots).`
          : `Your bank is full (${maxSlots} unique slots).`
      );
      return;
    }
    const qty = Math.min(slot.quantity, Math.max(1, Math.floor(requestedQty ?? slot.quantity)));
    store[slot.itemId] = existing + qty;
    if (qty >= slot.quantity) {
      this.player.inventory[slotIndex] = null;
    } else {
      this.player.inventory[slotIndex] = { itemId: slot.itemId, quantity: slot.quantity - qty };
    }
    const label = target === "chest" ? "personal chest" : "bank";
    this.pushEvent(
      "info",
      `You deposit ${qty}× ${ITEM_DEFS[slot.itemId].name.toLowerCase()} into your ${label}.`
    );
  }

  private handleDepositAll(target: "chest" | "bank"): void {
    if (target === "bank" && !this.player.bankUnlocked) {
      this.pushEvent("warning", "Your bank is locked. Opening a bank requires Gold (coming soon).");
      return;
    }
    const store = target === "chest" ? this.player.chest : this.player.bank;
    const maxSlots = this.getStorageCapacity(target);
    let depositedItems = 0;
    let blockedByCap = false;

    for (let i = 0; i < INVENTORY_SIZE; i++) {
      const slot = this.player.inventory[i];
      if (!slot) continue;
      const existing = store[slot.itemId] ?? 0;
      if (existing <= 0 && Object.keys(store).length >= maxSlots) {
        blockedByCap = true;
        continue;
      }
      store[slot.itemId] = existing + slot.quantity;
      this.player.inventory[i] = null;
      depositedItems += 1;
    }

    const label = target === "chest" ? "personal chest" : "bank";
    if (depositedItems > 0) {
      this.pushEvent("info", `Deposited ${depositedItems} stack(s) into your ${label}.`);
    }
    if (blockedByCap) {
      this.pushEvent("warning", `Some items could not fit (${maxSlots}-slot limit reached).`);
    }
  }

  private handleWithdrawItem(
    target: "chest" | "bank",
    itemId: ItemId,
    requestedQty?: number
  ): void {
    if (target === "bank" && !this.player.bankUnlocked) {
      this.pushEvent("warning", "Your bank is locked. Opening a bank requires Gold (coming soon).");
      return;
    }
    const store = target === "chest" ? this.player.chest : this.player.bank;
    const stored = store[itemId] ?? 0;
    if (stored <= 0) {
      return;
    }
    const def = ITEM_DEFS[itemId];
    const desired = Math.min(stored, Math.max(1, Math.floor(requestedQty ?? 1)));
    let withdrawn = 0;

    if (def.stackable) {
      if (!this.canHoldItem(itemId)) {
        this.pushEvent("warning", "Your inventory is too full to withdraw that.");
        return;
      }
      this.addItemToInventory(itemId, desired);
      withdrawn = desired;
    } else {
      for (let i = 0; i < desired; i++) {
        if (!this.hasFreeInventorySlot()) {
          break;
        }
        this.addItemToInventory(itemId, 1);
        withdrawn += 1;
      }
    }

    if (withdrawn <= 0) {
      this.pushEvent("warning", "Your inventory is too full to withdraw that.");
      return;
    }

    const remaining = stored - withdrawn;
    if (remaining <= 0) {
      delete store[itemId];
    } else {
      store[itemId] = remaining;
    }
    const label = target === "chest" ? "personal chest" : "bank";
    this.pushEvent(
      "info",
      `You withdraw ${withdrawn}× ${def.name.toLowerCase()} from your ${label}.`
    );
  }

  private hasRunePouch(): boolean {
    if (this.player.toolBelt.rune_pouch) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "rune_pouch"
    );
  }

  private hasCoinPouch(): boolean {
    if (this.player.toolBelt.coin_pouch) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "coin_pouch"
    );
  }

  private hasTinderbox(): boolean {
    if (this.player.toolBelt.tinderbox) {
      return true;
    }
    return this.player.inventory.some(
      (slot) => slot !== null && ITEM_DEFS[slot.itemId].category === "tinderbox"
    );
  }

  private countAvailableRunes(runeId: RuneItemId): number {
    return (this.player.runePouch[runeId] ?? 0) + this.countItemInInventory(runeId);
  }

  private consumeRunes(runeId: RuneItemId, amount: number): void {
    const inPouch = this.player.runePouch[runeId] ?? 0;
    const takeFromPouch = Math.min(inPouch, amount);
    if (takeFromPouch > 0) {
      this.player.runePouch[runeId] = inPouch - takeFromPouch;
    }
    const remaining = amount - takeFromPouch;
    if (remaining > 0) {
      this.consumeItemFromInventory(runeId, remaining);
    }
  }

  private countItemInInventory(itemId: ItemId): number {
    let total = 0;
    for (const slot of this.player.inventory) {
      if (slot && slot.itemId === itemId) {
        total += slot.quantity;
      }
    }
    return total;
  }

  private consumeItemFromInventory(itemId: ItemId, amount: number): void {
    let remaining = amount;
    for (let i = 0; i < this.player.inventory.length && remaining > 0; i++) {
      const slot = this.player.inventory[i];
      if (!slot || slot.itemId !== itemId) {
        continue;
      }
      if (slot.quantity <= remaining) {
        remaining -= slot.quantity;
        this.player.inventory[i] = null;
      } else {
        this.player.inventory[i] = { itemId, quantity: slot.quantity - remaining };
        remaining = 0;
      }
    }
  }

  private hasFreeInventorySlot(): boolean {
    return this.player.inventory.some((slot) => slot === null);
  }

  private canHoldItem(itemId: ItemId): boolean {
    if (ITEM_DEFS[itemId].stackable) {
      if (this.player.inventory.some((slot) => slot?.itemId === itemId)) {
        return true;
      }
    }
    return this.hasFreeInventorySlot();
  }

  private addItemToInventory(itemId: ItemId, quantity: number): boolean {
    if (quantity <= 0) {
      return true;
    }
    if (ITEM_DEFS[itemId].stackable) {
      const existingIdx = this.player.inventory.findIndex((slot) => slot?.itemId === itemId);
      if (existingIdx !== -1) {
        const current = this.player.inventory[existingIdx]!;
        this.player.inventory[existingIdx] = {
          itemId,
          quantity: current.quantity + quantity
        };
        return true;
      }
      const idx = this.player.inventory.findIndex((slot) => slot === null);
      if (idx === -1) {
        return false;
      }
      this.player.inventory[idx] = { itemId, quantity };
      return true;
    }

    const freeIndices: number[] = [];
    for (let i = 0; i < this.player.inventory.length; i++) {
      if (this.player.inventory[i] === null) {
        freeIndices.push(i);
        if (freeIndices.length === quantity) {
          break;
        }
      }
    }
    if (freeIndices.length < quantity) {
      return false;
    }
    for (const idx of freeIndices) {
      this.player.inventory[idx] = { itemId, quantity: 1 };
    }
    return true;
  }

  private grantXp(skillId: SkillId, amount: number): void {
    const skill = this.player.skills[skillId];
    const previousLevel = skill.level;
    skill.xp += amount;
    skill.level = levelForXp(skill.xp);

    if (skill.level > previousLevel) {
      if (skillId === "prayer") {
        this.player.currentPrayer = Math.min(
          skill.level,
          this.player.currentPrayer + (skill.level - previousLevel)
        );
      }
      if (skillId === "magic") {
        const prevMax = computeMaxMana(previousLevel, this.getEquipmentBonuses().mana);
        const newMax = computeMaxMana(skill.level, this.getEquipmentBonuses().mana);
        if (newMax > prevMax) {
          this.player.currentMana = Math.min(
            newMax,
            this.player.currentMana + (newMax - prevMax)
          );
        }
      }
      const label = skillId.charAt(0).toUpperCase() + skillId.slice(1);
      this.pushEvent(
        "skill",
        `Congratulations! You just advanced a ${label} level. Your ${label} level is now ${skill.level}.`
      );
    }
  }

  private emitTick(): void {
    const payload: TickPayload = {
      snapshot: this.getSnapshot(),
      events: this.eventsThisTick.splice(0)
    };
    for (const listener of this.listeners) {
      listener(payload);
    }
  }
}
