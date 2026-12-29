import type { ClientCommand, TickPayload } from "../shared/protocol.ts";
import type { SavedGameState, WorldChunk } from "../shared/types.ts";
import type { IGameTransport } from "./transport.ts";

export interface WebSocketTransportOptions {
  readonly token?: string;
  readonly guestName?: string;
  readonly onAuthError?: (message: string) => void;
}

/**
 * WebSocket transport connecting the static browser client to a hosted
 * `server/index.ts` multiplayer server.
 */
export class WebSocketTransport implements IGameTransport {
  private readonly url: string;
  private readonly options: WebSocketTransportOptions;
  private ws: WebSocket | null = null;
  private readonly listeners = new Set<(payload: TickPayload) => void>();
  private lastSave: SavedGameState | null = null;
  private activeWorld: WorldChunk = { size: 400, tiles: [], objects: [], npcs: [] };

  constructor(url: string, options: WebSocketTransportOptions = {}) {
    this.url = url;
    this.options = options;
  }

  public get world(): WorldChunk {
    return this.activeWorld;
  }

  public start(): void {
    if (this.ws) {
      return;
    }
    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      if (this.options.token) {
        ws.send(JSON.stringify({ type: "auth", token: this.options.token }));
      } else {
        ws.send(JSON.stringify({ type: "guest", name: this.options.guestName }));
      }
    });

    ws.addEventListener("message", (evt) => {
      let msg: { type: string; message?: string; world?: WorldChunk; payload?: TickPayload };
      try {
        msg = JSON.parse(String(evt.data));
      } catch {
        return;
      }
      if (msg.type === "auth_error") {
        this.options.onAuthError?.(msg.message ?? "Authentication failed.");
        return;
      }
      if (msg.world) {
        this.activeWorld = msg.world;
      }
      if ((msg.type === "init" || msg.type === "tick") && msg.payload) {
        const p = msg.payload.snapshot.player;
        this.lastSave = {
          version: 1,
          tick: msg.payload.snapshot.tick,
          playerX: p.x,
          playerZ: p.z,
          inventory: p.inventory,
          equipment: p.equipment,
          toolBelt: p.toolBelt,
          furnaceFuel: p.furnaceFuel,
          currentPrayer: p.currentPrayer,
          magicUnlocked: p.magicUnlocked,
          currentMana: p.currentMana,
          runePouch: p.runePouch,
          coins: p.coins,
          selectedSpell: p.selectedSpell,
          chestCount: p.chestCount,
          chest: p.chest,
          bankUnlocked: p.bankUnlocked,
          bank: p.bank,
          skills: p.skills
        };
        for (const listener of this.listeners) {
          listener(msg.payload);
        }
      }
    });

    ws.addEventListener("close", () => {
      for (const listener of this.listeners) {
        listener({
          snapshot: {
            tick: 0,
            tickMs: 600,
            worldSize: this.activeWorld.size,
            player: undefined as never,
            objects: [],
            fires: [],
            groundItems: [],
            npcs: [],
            spellCasts: []
          },
          events: [{ tick: 0, category: "warning", message: "Disconnected from multiplayer server." }]
        });
      }
    });
  }

  public stop(): void {
    this.ws?.close();
    this.ws = null;
  }

  public send(command: ClientCommand): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(command));
    }
  }

  public onTick(listener: (payload: TickPayload) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public exportSave(): SavedGameState {
    if (this.lastSave) {
      return this.lastSave;
    }
    throw new Error("No save state received from server yet.");
  }
}
