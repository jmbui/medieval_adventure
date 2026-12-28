import crypto from "node:crypto";
import http from "node:http";
import type { Duplex } from "node:stream";

import { TICK_MS } from "../src/shared/data.ts";
import type { ClientCommand, GameEvent } from "../src/shared/protocol.ts";
import type { RemotePlayerSnapshot } from "../src/shared/types.ts";
import { GameSimulation } from "../src/sim/simulation.ts";

const PORT = Number(process.env.PORT ?? 8080);
const WORLD_SEED = Number(process.env.WORLD_SEED ?? 2032);
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

interface ClientSession {
  readonly id: string;
  name: string;
  readonly socket: Duplex;
  readonly sim: GameSimulation;
  readonly pendingEvents: GameEvent[];
  lastSentChunkKey: string | undefined;
  buffer: Buffer;
}

const sessions = new Map<string, ClientSession>();
let nextPlayerNum = 1;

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

/**
 * Broadcast a discrete GameEvent to all connected players.
 */
function broadcastEvent(message: string, category: GameEvent["category"] = "info"): void {
  for (const s of sessions.values()) {
    s.pendingEvents.push({ tick: 0, category, message });
  }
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

  if (msg.type === "join") {
    const cleanName = String(msg.name ?? "")
      .trim()
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .slice(0, 18);
    if (cleanName.length > 0) {
      session.name = cleanName;
    }
    broadcastEvent(`${session.name} joined the world.`);
    return;
  }

  if (msg.type === "set_name") {
    const cleanName = String(msg.name ?? "")
      .trim()
      .replace(/[^a-zA-Z0-9 _-]/g, "")
      .slice(0, 18);
    if (cleanName.length > 0 && cleanName !== session.name) {
      const oldName = session.name;
      session.name = cleanName;
      session.sim.enqueueCommand({ type: "set_name", name: cleanName });
      broadcastEvent(`${oldName} is now known as ${cleanName}.`);
    }
    return;
  }

  if (msg.type === "chat_say") {
    const text = String(msg.message ?? "").trim().slice(0, 140);
    if (text.length > 0) {
      broadcastEvent(`${session.name}: ${text}`);
    }
    return;
  }

  session.sim.enqueueCommand(msg as unknown as ClientCommand);
}

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "application/json" });
  res.end(
    JSON.stringify({
      ok: true,
      service: "osrs-browser-rpg-server",
      playersOnline: sessions.size,
      tickMs: TICK_MS,
      seed: WORLD_SEED
    })
  );
  void req;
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
  const sim = new GameSimulation(WORLD_SEED, true);
  const session: ClientSession = {
    id,
    name: `Player ${nextPlayerNum - 1}`,
    socket,
    sim,
    pendingEvents: [],
    lastSentChunkKey: undefined,
    buffer: Buffer.alloc(0)
  };
  sessions.set(id, session);

  // Send initial snapshot + world immediately on connect.
  const initSnap = sim.getSnapshot();
  session.lastSentChunkKey = initSnap.chunkKey;
  sendJson(session, {
    type: "init",
    playerId: id,
    world: sim.world,
    payload: {
      snapshot: { ...initSnap, otherPlayers: [] },
      events: [{ tick: initSnap.tick, category: "info", message: `Connected to server (${sessions.size} online).` }]
    }
  });

  socket.on("data", (chunk: Buffer) => {
    session.buffer = Buffer.concat([session.buffer, chunk]);
    drainWsFrames(session);
  });

  const cleanup = (): void => {
    if (!sessions.has(id)) return;
    sessions.delete(id);
    broadcastEvent(`${session.name} left the world.`);
  };
  socket.on("close", cleanup);
  socket.on("error", cleanup);
});

// Shared authoritative 600ms tick loop broadcasting per-player state + remote players
setInterval(() => {
  if (sessions.size === 0) {
    return;
  }

  // Step every connected player's simulation tick
  const snapshots = new Map<string, { snap: ReturnType<GameSimulation["getSnapshot"]>; events: GameEvent[] }>();
  for (const s of sessions.values()) {
    const events: GameEvent[] = [];
    const unsub = s.sim.subscribe((payload) => {
      events.push(...payload.events);
    });
    // Advance one deterministic simulation tick via private stepTick
    (s.sim as unknown as { stepTick: () => void }).stepTick();
    unsub();
    if (s.pendingEvents.length > 0) {
      events.push(...s.pendingEvents);
      s.pendingEvents.length = 0;
    }
    snapshots.set(s.id, { snap: s.sim.getSnapshot(), events });
  }

  // Build remote-player list and send each client its own snapshot + otherPlayers
  for (const target of sessions.values()) {
    const own = snapshots.get(target.id);
    if (!own) continue;

    const otherPlayers: RemotePlayerSnapshot[] = [];
    for (const other of sessions.values()) {
      if (other.id === target.id) continue;
      const os = snapshots.get(other.id)?.snap;
      if (!os) continue;
      otherPlayers.push({
        id: other.id,
        name: other.name,
        x: os.player.x,
        z: os.player.z,
        prevX: os.player.prevX,
        prevZ: os.player.prevZ,
        facingAngle: os.player.facingAngle,
        action: os.player.action,
        currentHp: os.player.currentHp,
        maxHp: os.player.skills.hitpoints.level
      });
    }

    const chunkChanged = own.snap.chunkKey !== target.lastSentChunkKey;
    if (chunkChanged) {
      target.lastSentChunkKey = own.snap.chunkKey;
    }

    sendJson(target, {
      type: "tick",
      world: chunkChanged ? target.sim.world : undefined,
      payload: {
        snapshot: { ...own.snap, otherPlayers },
        events: own.events
      }
    });
  }
}, TICK_MS);

server.listen(PORT, "0.0.0.0", () => {
  console.log(`OSRS Browser RPG WebSocket server listening on ws://0.0.0.0:${PORT} (seed=${WORLD_SEED})`);
});
