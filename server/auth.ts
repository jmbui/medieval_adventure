import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { normalizePlayerKey } from "./store.ts";

export interface AccountRecord {
  readonly id: string;
  readonly username: string;
  readonly passwordHash: string;
  readonly createdAt: string;
  lastLoginAt: string;
}

export interface AccountPublic {
  readonly id: string;
  readonly username: string;
}

interface SessionRecord {
  readonly accountId: string;
  readonly expiresAtMs: number;
}

interface AccountsFileShape {
  readonly version: 1;
  readonly accounts: Record<string, AccountRecord>;
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 15;
const MIN_PASSWORD_LEN = 6;
const MIN_USERNAME_LEN = 2;
const MAX_USERNAME_LEN = 18;

export function sanitizeUsername(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9 _-]/g, "")
    .replace(/\s+/g, " ")
    .slice(0, MAX_USERNAME_LEN);
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) {
    return false;
  }
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) {
    return false;
  }
  let storedKey: Buffer;
  try {
    storedKey = Buffer.from(keyHex, "hex");
  } catch {
    return false;
  }
  const derived = crypto.scryptSync(password, salt, 64);
  if (derived.length !== storedKey.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedKey);
}

export type AuthResult =
  | { readonly ok: true; readonly account: AccountPublic; readonly token: string }
  | { readonly ok: false; readonly status: 400 | 401 | 409; readonly error: string };

/**
 * Lightweight zero-dependency account & session manager backed by an atomic
 * JSON file (`data/accounts.json`). Uses Node's built-in `crypto.scryptSync`.
 */
export class AuthStore {
  private readonly filePath: string;
  private readonly accountsByKey = new Map<string, AccountRecord>();
  private readonly accountsById = new Map<string, AccountRecord>();
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly rateBuckets = new Map<string, number[]>();
  private dirty = false;

  constructor(filePath: string = path.join("data", "accounts.json")) {
    this.filePath = filePath;
  }

  public get count(): number {
    return this.accountsByKey.size;
  }

  public load(): void {
    this.accountsByKey.clear();
    this.accountsById.clear();
    this.dirty = false;
    if (!fs.existsSync(this.filePath)) {
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
    } catch {
      console.warn(`[AuthStore] Corrupt JSON in ${this.filePath}; starting with empty store.`);
      return;
    }

    if (!parsed || typeof parsed !== "object") {
      return;
    }
    const obj = parsed as Partial<AccountsFileShape>;
    if (obj.version !== 1 || !obj.accounts || typeof obj.accounts !== "object") {
      return;
    }

    for (const record of Object.values(obj.accounts)) {
      if (
        record &&
        typeof record === "object" &&
        typeof record.id === "string" &&
        typeof record.username === "string" &&
        typeof record.passwordHash === "string"
      ) {
        const key = normalizePlayerKey(record.username);
        if (!key) continue;
        this.accountsByKey.set(key, record);
        this.accountsById.set(record.id, record);
      }
    }
  }

  public flush(force = false): void {
    if (!this.dirty && !force) {
      return;
    }
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });

    const serialized: Record<string, AccountRecord> = {};
    for (const [key, record] of this.accountsByKey.entries()) {
      serialized[key] = record;
    }
    const payload: AccountsFileShape = {
      version: 1,
      accounts: serialized
    };

    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpPath, this.filePath);
    this.dirty = false;
  }

  public checkRateLimit(ip: string, nowMs = Date.now()): boolean {
    const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
    const history = (this.rateBuckets.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (history.length >= RATE_LIMIT_MAX_ATTEMPTS) {
      this.rateBuckets.set(ip, history);
      return false;
    }
    history.push(nowMs);
    this.rateBuckets.set(ip, history);
    return true;
  }

  public register(rawUsername: string, password: string): AuthResult {
    const username = sanitizeUsername(rawUsername);
    if (username.length < MIN_USERNAME_LEN) {
      return {
        ok: false,
        status: 400,
        error: `Username must be at least ${MIN_USERNAME_LEN} characters.`
      };
    }
    if (typeof password !== "string" || password.length < MIN_PASSWORD_LEN) {
      return {
        ok: false,
        status: 400,
        error: `Password must be at least ${MIN_PASSWORD_LEN} characters.`
      };
    }

    const key = normalizePlayerKey(username);
    if (this.accountsByKey.has(key)) {
      return {
        ok: false,
        status: 409,
        error: "That username is already registered."
      };
    }

    const nowIso = new Date().toISOString();
    const record: AccountRecord = {
      id: crypto.randomUUID(),
      username,
      passwordHash: hashPassword(password),
      createdAt: nowIso,
      lastLoginAt: nowIso
    };
    this.accountsByKey.set(key, record);
    this.accountsById.set(record.id, record);
    this.dirty = true;
    this.flush();

    const token = this.createSession(record.id);
    return {
      ok: true,
      account: { id: record.id, username: record.username },
      token
    };
  }

  public login(rawUsername: string, password: string): AuthResult {
    const username = sanitizeUsername(rawUsername);
    const key = normalizePlayerKey(username);
    const record = this.accountsByKey.get(key);
    if (!record || typeof password !== "string" || !verifyPassword(password, record.passwordHash)) {
      return {
        ok: false,
        status: 401,
        error: "Invalid username or password."
      };
    }

    record.lastLoginAt = new Date().toISOString();
    this.dirty = true;
    this.flush();

    const token = this.createSession(record.id);
    return {
      ok: true,
      account: { id: record.id, username: record.username },
      token
    };
  }

  public createSession(accountId: string, nowMs = Date.now()): string {
    const token = crypto.randomBytes(32).toString("hex");
    this.sessions.set(token, {
      accountId,
      expiresAtMs: nowMs + SESSION_TTL_MS
    });
    return token;
  }

  public verifyToken(token: string, nowMs = Date.now()): AccountPublic | undefined {
    if (!token) {
      return undefined;
    }
    const session = this.sessions.get(token);
    if (!session) {
      return undefined;
    }
    if (nowMs >= session.expiresAtMs) {
      this.sessions.delete(token);
      return undefined;
    }
    const record = this.accountsById.get(session.accountId);
    if (!record) {
      this.sessions.delete(token);
      return undefined;
    }
    return { id: record.id, username: record.username };
  }

  public revokeToken(token: string): void {
    if (token) {
      this.sessions.delete(token);
    }
  }
}
