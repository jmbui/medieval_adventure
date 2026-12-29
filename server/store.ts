import fs from "node:fs";
import path from "node:path";

import type { SavedGameState } from "../src/shared/types.ts";

export interface StoredPlayerRecord {
  readonly name: string;
  readonly updatedAt: string;
  readonly save: SavedGameState;
}

interface StoreFileShape {
  readonly version: 1;
  readonly players: Record<string, StoredPlayerRecord>;
}

/**
 * Normalize a display name into a stable case-insensitive storage key.
 */
export function normalizePlayerKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function isValidSave(value: unknown): value is SavedGameState {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === 1 &&
    typeof candidate.playerX === "number" &&
    typeof candidate.playerZ === "number" &&
    Array.isArray(candidate.inventory) &&
    typeof candidate.skills === "object" &&
    candidate.skills !== null
  );
}

/**
 * Lightweight zero-dependency JSON file store for multiplayer player saves.
 * Writes are performed atomically via temp-file rename to avoid corruption.
 */
export class PlayerStore {
  private readonly filePath: string;
  private readonly players = new Map<string, StoredPlayerRecord>();
  private dirty = false;

  constructor(filePath: string = path.join("data", "players.json")) {
    this.filePath = filePath;
  }

  public get count(): number {
    return this.players.size;
  }

  public load(): void {
    this.players.clear();
    this.dirty = false;
    if (!fs.existsSync(this.filePath)) {
      return;
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, "utf8");
    } catch (err) {
      console.warn(`[PlayerStore] Failed to read ${this.filePath}:`, err);
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      console.warn(`[PlayerStore] Corrupt JSON in ${this.filePath}; starting with empty store.`);
      return;
    }

    if (!parsed || typeof parsed !== "object") {
      return;
    }
    const obj = parsed as Partial<StoreFileShape>;
    if (obj.version !== 1 || !obj.players || typeof obj.players !== "object") {
      return;
    }

    for (const [rawKey, record] of Object.entries(obj.players)) {
      if (
        record &&
        typeof record === "object" &&
        typeof record.name === "string" &&
        isValidSave(record.save)
      ) {
        const key = normalizePlayerKey(rawKey || record.name);
        this.players.set(key, {
          name: record.name,
          updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : new Date().toISOString(),
          save: record.save
        });
      }
    }
  }

  public get(name: string): StoredPlayerRecord | undefined {
    const key = normalizePlayerKey(name);
    if (!key) return undefined;
    return this.players.get(key);
  }

  public set(name: string, save: SavedGameState): void {
    const key = normalizePlayerKey(name);
    if (!key) return;
    this.players.set(key, {
      name: name.trim(),
      updatedAt: new Date().toISOString(),
      save
    });
    this.dirty = true;
  }

  public rename(oldName: string, newName: string, save: SavedGameState): void {
    const oldKey = normalizePlayerKey(oldName);
    const newKey = normalizePlayerKey(newName);
    if (oldKey && oldKey !== newKey) {
      this.players.delete(oldKey);
    }
    this.set(newName, save);
  }

  public flush(force = false): void {
    if (!this.dirty && !force) {
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });

    const serializedPlayers: Record<string, StoredPlayerRecord> = {};
    for (const [key, record] of this.players.entries()) {
      serializedPlayers[key] = record;
    }
    const payload: StoreFileShape = {
      version: 1,
      players: serializedPlayers
    };

    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
    this.dirty = false;
  }
}
