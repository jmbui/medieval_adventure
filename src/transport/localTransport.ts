import type { ClientCommand, TickPayload } from "../shared/protocol.ts";
import type { SavedGameState, WorldChunk } from "../shared/types.ts";
import { GameSimulation } from "../sim/simulation.ts";
import type { IGameTransport } from "./transport.ts";

/**
 * In-process single-player transport wrapping the authoritative simulation.
 */
export class LocalTransport implements IGameTransport {
  private readonly sim: GameSimulation;

  constructor(seed = 2032, openWorld = false) {
    this.sim = new GameSimulation(seed, openWorld);
  }

  public get world(): WorldChunk {
    return this.sim.world;
  }

  public start(): void {
    this.sim.start();
  }

  public stop(): void {
    this.sim.stop();
  }

  public send(command: ClientCommand): void {
    this.sim.enqueueCommand(command);
  }

  public onTick(listener: (payload: TickPayload) => void): () => void {
    return this.sim.subscribe(listener);
  }

  public exportSave(): SavedGameState {
    return this.sim.exportSave();
  }
}
