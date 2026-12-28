import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { loadFromLocalStorage, saveToLocalStorage } from "../src/client/storage.ts";
import { INVENTORY_SIZE, SPAWN_TILE } from "../src/shared/data.ts";
import type { SavedGameState } from "../src/shared/types.ts";

class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

const SAMPLE_SAVE: SavedGameState = {
  version: 1,
  tick: 42,
  playerX: SPAWN_TILE.x,
  playerZ: SPAWN_TILE.z,
  inventory: new Array(INVENTORY_SIZE).fill(null),
  equipment: {
    head: null,
    cape: null,
    necklace: null,
    chest: null,
    weapon: null,
    shield: null,
    legs: null,
    ammo: null
  },
  toolBelt: {
    wood_axe: { itemId: "copper_axe", quantity: 1 },
    pickaxe: null,
    knife: null,
    fishing_rod: null
  },
  furnaceFuel: 4,
  skills: {
    woodcutting: { xp: 100, level: 2 },
    mining: { xp: 0, level: 1 },
    smithing: { xp: 0, level: 1 },
    fletching: { xp: 0, level: 1 },
    fishing: { xp: 0, level: 1 },
    cooking: { xp: 0, level: 1 },
    attack: { xp: 0, level: 1 },
    strength: { xp: 0, level: 1 },
    defence: { xp: 0, level: 1 },
    ranged: { xp: 0, level: 1 },
    hitpoints: { xp: 1154, level: 10 }
  }
};

describe("storage persistence", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "localStorage", {
      value: new MemoryStorage(),
      configurable: true,
      writable: true
    });
  });

  it("returns null when no save exists", () => {
    assert.equal(loadFromLocalStorage(), null);
  });

  it("round-trips a valid save state", () => {
    saveToLocalStorage(SAMPLE_SAVE);
    assert.deepEqual(loadFromLocalStorage(), SAMPLE_SAVE);
  });

  it("returns null for corrupt JSON", () => {
    globalThis.localStorage.setItem("osrs_browser_rpg_save_v1", "{bad-json");
    assert.equal(loadFromLocalStorage(), null);
  });

  it("returns null for unsupported save versions", () => {
    globalThis.localStorage.setItem(
      "osrs_browser_rpg_save_v1",
      JSON.stringify({ ...SAMPLE_SAVE, version: 99 })
    );
    assert.equal(loadFromLocalStorage(), null);
  });
});
