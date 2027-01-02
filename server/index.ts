import crypto from "node:crypto";
import http from "node:http";
import path from "node:path";
import type { Duplex } from "node:stream";

import { TICK_MS } from "../src/shared/data.ts";
import type { ClientCommand, GameEvent } from "../src/shared/protocol.ts";
import { parseChatCommand, type ChatTextColor } from "../src/shared/social.ts";
import { GameSimulation } from "../src/sim/simulation.ts";
import { AuthStore, sanitizeUsername } from "./auth.ts";
import { PlayerStore } from "./store.ts";

const PORT = Number(process.env.PORT ?? 8080);
const WORLD_SEED = Number(process.env.WORLD_SEED ?? 2032);
const SAVE_FILE = process.env.SAVE_FILE ?? path.join("data", "players.json");
const ACCOUNTS_FILE = process.env.ACCOUNTS_FILE ?? path.join("data", "accounts.json");
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "*";
const AUTO_SAVE_INTERVAL_TICKS = 20;
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

interface ClientSession {
  readonly id: string;
  name: string;
  authenticated: boolean;
  isGuest: boolean;
  accountId: string | undefined;
  saveKey: string | undefined;
  token: string | undefined;
  readonly socket: Duplex;
  readonly pendingEvents: GameEvent[];
  lastSentChunkKey: string | undefined;
  buffer: Buffer;
}

/** Single shared authoritative world for all connected multiplayer clients. */
const sharedSim = new GameSimulation(WORLD_SEED, true);
const playerStore = new PlayerStore(SAVE_FILE);
playerStore.load();
const authStore = new AuthStore(ACCOUNTS_FILE);
authStore.load();

const sessions = new Map<string, ClientSession>();
const onlineAccountIds = new Map<string, string>();
let nextPlayerNum = 1;
let nextGuestNum = 1;
let serverTickCounter = 0;

function saveSessionState(session: ClientSession, flushNow = false): void {
  if (!session.authenticated || session.isGuest || !session.saveKey) {
    return;
  }
  const save = sharedSim.exportSaveFor(session.id);
  if (!save) {
    return;
  }
  playerStore.set(session.saveKey, save);
  if (flushNow) {
    playerStore.flush();
  }
}

function saveAllOnlinePlayers(): void {
  for (const session of sessions.values()) {
    saveSessionState(session, false);
  }
  playerStore.flush();
}

/**
 * Encode a UTF-8 text string as an unmasked RFC 6455 WebSocket frame.
 */
function encodeWsText(text: string): Buffer {
  const payload = Buffer.from(text, "utf8");
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81; // FIN + text frame
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

/**
 * Send a JSON message safely to a connected client socket.
 */
function sendJson(session: ClientSession, data: unknown): void {
  if (session.socket.destroyed || !session.socket.writable) {
    return;
  }
  try {
    session.socket.write(encodeWsText(JSON.stringify(data)));
  } catch {
    // Socket closed mid-write; cleanup runs on close event.
  }
}

function getOnlineFriendsFor(session: ClientSession): string[] {
  const friends = sharedSim.getFriendsFor(session.id);
  if (friends.length === 0) return [];
  const onlineByLower = new Map<string, string>();
  for (const s of sessions.values()) {
    if (s.authenticated) {
      onlineByLower.set(s.name.toLowerCase(), s.name);
    }
  }
  const online: string[] = [];
  for (const name of friends) {
    const match = onlineByLower.get(name.toLowerCase());
    if (match) {
      online.push(match);
    }
  }
  return online;
}

/**
 * Broadcast a discrete GameEvent to all connected players.
 */
function broadcastEvent(
  message: string,
  category: GameEvent["category"] = "info",
  channel: GameEvent["channel"] = "chat",
  extra?: {
    readonly speakerName?: string;
    readonly chatText?: string;
    readonly chatColor?: ChatTextColor;
    readonly filterIgnoredBy?: string;
  }
): void {
  for (const s of sessions.values()) {
    if (extra?.filterIgnoredBy && s.authenticated && sharedSim.isIgnoringFor(s.id, extra.filterIgnoredBy)) {
      continue;
    }
    s.pendingEvents.push({
      tick: 0,
      category,
      channel,
      message,
      ...(extra?.speakerName ? { speakerName: extra.speakerName } : {}),
      ...(extra?.chatText ? { chatText: extra.chatText } : {}),
      ...(extra?.chatColor ? { chatColor: extra.chatColor } : {})
    });
  }
}

function sendPrivateEvent(
  session: ClientSession,
  message: string,
  category: GameEvent["category"] = "info",
  channel: GameEvent["channel"] = "chat"
): void {
  session.pendingEvents.push({ tick: 0, category, channel, message });
}

/**
 * Decode complete RFC 6455 masked client frames from a rolling buffer.
 */
function drainWsFrames(session: ClientSession): void {
  while (session.buffer.length >= 2) {
    const first = session.buffer[0];
    const opcode = first & 0x0f;
    const second = session.buffer[1];
    const masked = (second & 0x80) !== 0;
    let payloadLen = second & 0x7f;
    let offset = 2;

    if (payloadLen === 126) {
      if (session.buffer.length < 4) return;
      payloadLen = session.buffer.readUInt16BE(2);
      offset = 4;
    } else if (payloadLen === 127) {
      if (session.buffer.length < 10) return;
      payloadLen = Number(session.buffer.readBigUInt64BE(2));
      offset = 10;
    }

    const maskLen = masked ? 4 : 0;
    if (session.buffer.length < offset + maskLen + payloadLen) {
      return;
    }

    let payload = session.buffer.subarray(offset + maskLen, offset + maskLen + payloadLen);
    if (masked) {
      const mask = session.buffer.subarray(offset, offset + 4);
      const unmasked = Buffer.alloc(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        unmasked[i] = payload[i] ^ mask[i % 4];
      }
      payload = unmasked;
    }
    session.buffer = session.buffer.subarray(offset + maskLen + payloadLen);

    if (opcode === 0x08) {
      session.socket.end();
      return;
    }
    if (opcode === 0x09) {
      // Respond to ping with pong
      const pong = Buffer.concat([Buffer.from([0x8a, payload.length]), payload]);
      session.socket.write(pong);
      continue;
    }
    if (opcode === 0x01) {
      handleClientMessage(session, payload.toString("utf8"));
    }
  }
}

function handleClientMessage(session: ClientSession, raw: string): void {
  let msg: Record<string, unknown>;
  try {
    msg = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }

  if (msg.type === "auth") {
    if (session.authenticated) return;
    const token = String(msg.token ?? "").trim();
    const account = authStore.verifyToken(token);
    if (!account) {
      sendJson(session, {
        type: "auth_error",
        message: "Invalid or expired session. Please log in again."
      });
      session.socket.end();
      return;
    }
    if (onlineAccountIds.has(account.id)) {
      sendJson(session, {
        type: "auth_error",
        message: "That account is already logged in."
      });
      session.socket.end();
      return;
    }

    session.authenticated = true;
    session.isGuest = false;
    session.accountId = account.id;
    session.saveKey = account.id;
    session.token = token;
    session.name = account.username;
    onlineAccountIds.set(account.id, session.id);

    // Check by immutable account.id first; fall back to legacy username save for seamless migration.
    const existing = playerStore.get(account.id) ?? playerStore.get(account.username);
    const initData = sharedSim.addPlayer(session.id, session.name, existing?.save);
    session.lastSentChunkKey = initData.snapshot.chunkKey;

    if (!existing) {
      saveSessionState(session, true);
    }

    sendJson(session, {
      type: "init",
      playerId: session.id,
      isGuest: false,
      world: initData.world,
      payload: {
        snapshot: {
          ...initData.snapshot,
          onlineFriends: getOnlineFriendsFor(session)
        },
        events: [
          {
            tick: initData.snapshot.tick,
            category: "info",
            message: existing
              ? `Welcome back, ${session.name}! Your progress has been restored.`
              : `Welcome to the shared world, ${session.name}!`
          }
        ]
      }
    });
    broadcastEvent(`${session.name} joined the shared world.`);
    return;
  }

  if (msg.type === "guest" || msg.type === "join") {
    if (session.authenticated) return;
    const requested = sanitizeUsername(String(msg.name ?? ""));
    const guestName =
      requested.length >= 2 && !requested.toLowerCase().startsWith("guest ")
        ? `Guest ${requested}`.slice(0, 18)
        : `Guest ${nextGuestNum++}`;

    session.authenticated = true;
    session.isGuest = true;
    session.name = guestName;

    const initData = sharedSim.addPlayer(session.id, guestName);
    session.lastSentChunkKey = initData.snapshot.chunkKey;

    sendJson(session, {
      type: "init",
      playerId: session.id,
      isGuest: true,
      world: initData.world,
      payload: {
        snapshot: {
          ...initData.snapshot,
          onlineFriends: getOnlineFriendsFor(session)
        },
        events: [
          {
            tick: initData.snapshot.tick,
            category: "info",
            message: `Playing as ${guestName} (guest progress is not saved on the server).`
          }
        ]
      }
    });
    broadcastEvent(`${session.name} joined as a guest.`);
    return;
  }

  // Reject any gameplay or chat command before authentication / guest acceptance.
  if (!session.authenticated) {
    return;
  }

  if (msg.type === "set_name") {
    const cleanName = sanitizeUsername(String(msg.name ?? ""));
    if (cleanName.length > 0 && cleanName !== session.name) {
      const oldName = session.name;
      session.name = cleanName;
      sharedSim.setPlayerNameFor(session.id, cleanName);
      saveSessionState(session, true);
      broadcastEvent(`${oldName} is now known as ${cleanName}.`);
    }
    return;
  }

  if (msg.type === "chat_say") {
    const parsed = parseChatCommand(String(msg.message ?? ""));
    if (parsed.kind === "empty") {
      return;
    }
    if (parsed.kind === "who") {
      const onlineNames = [...sessions.values()]
        .filter((s) => s.authenticated)
        .map((s) => s.name);
      sendPrivateEvent(
        session,
        `Online (${onlineNames.length}): ${onlineNames.join(", ")}`,
        "info"
      );
      return;
    }
    if (parsed.kind === "friends") {
      const friends = sharedSim.getFriendsFor(session.id);
      if (friends.length === 0) {
        sendPrivateEvent(session, "Your friends list is empty.", "info");
      } else {
        const onlineSet = new Set(getOnlineFriendsFor(session).map((n) => n.toLowerCase()));
        const formatted = friends.map((n) => (onlineSet.has(n.toLowerCase()) ? `${n} (online)` : n));
        sendPrivateEvent(session, `Friends (${friends.length}): ${formatted.join(", ")}`, "info");
      }
      return;
    }
    if (parsed.kind === "ignores") {
      sharedSim.enqueueCommandFor(session.id, { type: "chat_say", message: "/ignorelist" });
      return;
    }
    if (parsed.kind === "add_friend") {
      if (sharedSim.addFriendFor(session.id, parsed.targetName)) {
        saveSessionState(session, true);
      }
      return;
    }
    if (parsed.kind === "add_friend_usage") {
      sendPrivateEvent(session, "Usage: /addfriend <player name>", "warning");
      return;
    }
    if (parsed.kind === "remove_friend") {
      if (sharedSim.removeFriendFor(session.id, parsed.targetName)) {
        saveSessionState(session, true);
      }
      return;
    }
    if (parsed.kind === "remove_friend_usage") {
      sendPrivateEvent(session, "Usage: /unfriend <player name>", "warning");
      return;
    }
    if (parsed.kind === "add_ignore") {
      if (sharedSim.addIgnoreFor(session.id, parsed.targetName)) {
        saveSessionState(session, true);
      }
      return;
    }
    if (parsed.kind === "add_ignore_usage") {
      sendPrivateEvent(session, "Usage: /ignore <player name>", "warning");
      return;
    }
    if (parsed.kind === "remove_ignore") {
      if (sharedSim.removeIgnoreFor(session.id, parsed.targetName)) {
        saveSessionState(session, true);
      }
      return;
    }
    if (parsed.kind === "remove_ignore_usage") {
      sendPrivateEvent(session, "Usage: /unignore <player name>", "warning");
      return;
    }
    if (parsed.kind === "trade_usage") {
      sendPrivateEvent(session, "Usage: /trade <player name>", "warning");
      return;
    }
    if (parsed.kind === "trade") {
      sharedSim.requestTradeFor(session.id, parsed.targetName);
      return;
    }
    if (parsed.kind === "whisper_usage") {
      sendPrivateEvent(
        session,
        'Usage: /w <name> <message> (or /w "Guest 2" hello)',
        "warning"
      );
      return;
    }
    if (parsed.kind === "whisper") {
      const targetLower = parsed.targetName.toLowerCase();
      const target = [...sessions.values()].find(
        (s) => s.authenticated && s.name.toLowerCase() === targetLower
      );
      if (!target) {
        sendPrivateEvent(session, `Player "${parsed.targetName}" is not online.`, "warning");
        return;
      }
      if (target.id === session.id) {
        sendPrivateEvent(session, "You can't whisper to yourself.", "warning");
        return;
      }
      if (sharedSim.isIgnoringFor(target.id, session.name)) {
        sendPrivateEvent(session, `${target.name} is not accepting messages right now.`, "warning");
        return;
      }
      sendPrivateEvent(session, `[To ${target.name}]: ${parsed.body}`, "skill");
      sendPrivateEvent(target, `[From ${session.name}]: ${parsed.body}`, "skill");
      return;
    }
    broadcastEvent(`${session.name}: ${parsed.body}`, "info", "chat", {
      speakerName: session.name,
      chatText: parsed.body,
      ...(parsed.color ? { chatColor: parsed.color } : {}),
      filterIgnoredBy: session.name
    });
    return;
  }

  if (msg.type === "add_friend" && typeof msg.name === "string") {
    if (sharedSim.addFriendFor(session.id, msg.name)) {
      saveSessionState(session, true);
    }
    return;
  }
  if (msg.type === "remove_friend" && typeof msg.name === "string") {
    if (sharedSim.removeFriendFor(session.id, msg.name)) {
      saveSessionState(session, true);
    }
    return;
  }
  if (msg.type === "add_ignore" && typeof msg.name === "string") {
    if (sharedSim.addIgnoreFor(session.id, msg.name)) {
      saveSessionState(session, true);
    }
    return;
  }
  if (msg.type === "remove_ignore" && typeof msg.name === "string") {
    if (sharedSim.removeIgnoreFor(session.id, msg.name)) {
      saveSessionState(session, true);
    }
    return;
  }

  if (msg.type === "logout") {
    if (session.token) {
      authStore.revokeToken(session.token);
    }
    session.socket.end();
    return;
  }

  sharedSim.enqueueCommandFor(session.id, msg as unknown as ClientCommand);
}

function sendHttpJson(
  res: http.ServerResponse,
  statusCode: number,
  data: unknown
): void {
  res.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization"
  });
  res.end(JSON.stringify(data));
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown> | null> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > 16_384) {
        req.destroy();
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null);
      } catch {
        resolve(null);
      }
    });
    req.on("error", () => resolve(null));
  });
}

function extractBearerToken(req: http.IncomingMessage): string {
  const header = req.headers.authorization ?? "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return "";
}

const server = http.createServer(async (req, res) => {
  const method = req.method ?? "GET";
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const clientIp = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "unknown")
    .split(",")[0]!
    .trim();

  if (method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    });
    res.end();
    return;
  }

  if (method === "POST" && url.pathname === "/auth/register") {
    if (!authStore.checkRateLimit(clientIp)) {
      sendHttpJson(res, 429, { error: "Too many attempts. Please wait a minute." });
      return;
    }
    const body = await readJsonBody(req);
    const result = authStore.register(
      String(body?.username ?? ""),
      String(body?.password ?? "")
    );
    if (!result.ok) {
      sendHttpJson(res, result.status, { error: result.error });
      return;
    }
    sendHttpJson(res, 201, { token: result.token, account: result.account });
    return;
  }

  if (method === "POST" && url.pathname === "/auth/login") {
    if (!authStore.checkRateLimit(clientIp)) {
      sendHttpJson(res, 429, { error: "Too many attempts. Please wait a minute." });
      return;
    }
    const body = await readJsonBody(req);
    const result = authStore.login(
      String(body?.username ?? ""),
      String(body?.password ?? "")
    );
    if (!result.ok) {
      sendHttpJson(res, result.status, { error: result.error });
      return;
    }
    if (onlineAccountIds.has(result.account.id)) {
      authStore.revokeToken(result.token);
      sendHttpJson(res, 409, { error: "That account is already logged in." });
      return;
    }
    sendHttpJson(res, 200, { token: result.token, account: result.account });
    return;
  }

  if (method === "POST" && url.pathname === "/auth/logout") {
    const token = extractBearerToken(req);
    if (token) {
      authStore.revokeToken(token);
    }
    sendHttpJson(res, 200, { ok: true });
    return;
  }

  if (method === "GET" && url.pathname === "/auth/me") {
    const token = extractBearerToken(req);
    const account = authStore.verifyToken(token);
    if (!account) {
      sendHttpJson(res, 401, { error: "Invalid or expired session." });
      return;
    }
    sendHttpJson(res, 200, { account });
    return;
  }

  sendHttpJson(res, 200, {
    ok: true,
    service: "banereach-server",
    sharedWorld: true,
    playersOnline: sessions.size,
    savedPlayers: playerStore.count,
    registeredAccounts: authStore.count,
    tickMs: TICK_MS,
    seed: WORLD_SEED
  });
});

server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  if (!key || Array.isArray(key)) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash("sha1").update(key + WS_GUID).digest("base64");
  socket.write(
    [
      "HTTP/1.1 101 Switching Protocols",
      "Upgrade: websocket",
      "Connection: Upgrade",
      `Sec-WebSocket-Accept: ${accept}`,
      "",
      ""
    ].join("\r\n")
  );

  const id = `p-${nextPlayerNum++}`;
  const session: ClientSession = {
    id,
    name: `Player ${nextPlayerNum - 1}`,
    authenticated: false,
    isGuest: false,
    accountId: undefined,
    saveKey: undefined,
    token: undefined,
    socket,
    pendingEvents: [],
    lastSentChunkKey: undefined,
    buffer: Buffer.alloc(0)
  };
  sessions.set(id, session);

  socket.on("data", (chunk: Buffer) => {
    session.buffer = Buffer.concat([session.buffer, chunk]);
    drainWsFrames(session);
  });

  const cleanup = (): void => {
    if (!sessions.has(id)) return;
    if (session.authenticated) {
      saveSessionState(session, true);
      sharedSim.removePlayer(id);
      if (session.accountId && onlineAccountIds.get(session.accountId) === id) {
        onlineAccountIds.delete(session.accountId);
      }
      broadcastEvent(`${session.name} logged out.`);
    }
    sessions.delete(id);
  };
  socket.on("close", cleanup);
  socket.on("error", cleanup);
});

// Shared authoritative 600ms tick loop advancing one world for all players
setInterval(() => {
  let activeCount = 0;
  for (const s of sessions.values()) {
    if (s.authenticated) activeCount++;
  }
  if (activeCount === 0) {
    return;
  }

  serverTickCounter += 1;
  const tickResults = sharedSim.stepSharedTick();

  for (const target of sessions.values()) {
    if (!target.authenticated) continue;
    const result = tickResults.get(target.id);
    if (!result) continue;

    const events = result.events.length > 0 ? [...result.events] : [];
    if (target.pendingEvents.length > 0) {
      events.push(...target.pendingEvents);
      target.pendingEvents.length = 0;
    }

    const chunkChanged = result.snapshot.chunkKey !== target.lastSentChunkKey;
    if (chunkChanged) {
      target.lastSentChunkKey = result.snapshot.chunkKey;
    }

    sendJson(target, {
      type: "tick",
      world: chunkChanged ? result.world : undefined,
      payload: {
        snapshot: {
          ...result.snapshot,
          onlineFriends: getOnlineFriendsFor(target)
        },
        events
      }
    });
  }

  if (serverTickCounter % AUTO_SAVE_INTERVAL_TICKS === 0) {
    saveAllOnlinePlayers();
  }
}, TICK_MS);

function handleShutdown(): void {
  saveAllOnlinePlayers();
  authStore.flush();
  process.exit(0);
}
process.on("SIGINT", handleShutdown);
process.on("SIGTERM", handleShutdown);

server.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Banereach WebSocket server listening on ws://0.0.0.0:${PORT} (seed=${WORLD_SEED}, accounts=${authStore.count}, saves=${playerStore.count})`
  );
});
