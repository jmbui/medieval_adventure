import type { ClientCommand, TickPayload } from "../shared/protocol.ts";
import type { SavedGameState, WorldChunk } from "../shared/types.ts";

/**
 * Abstract message bus between client UI/renderer and the simulation.
 *
 * Swap `LocalTransport` for a `WebSocketTransport` when migrating from
 * single-player to multiplayer.
 */
export interface IGameTransport {
  readonly world: WorldChunk;
  start(): void;
  stop(): void;
  send(command: ClientCommand): void;
  onTick(listener: (payload: TickPayload) => void): () => void;
  exportSave(): SavedGameState;
}
