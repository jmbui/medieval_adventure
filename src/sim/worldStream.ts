import {
  ACTIVE_CHUNK_RADIUS,
  CHUNK_SIZE,
  WORLD_CHUNKS_X,
  WORLD_CHUNKS_Z
} from "../shared/data.ts";
import type {
  BuildingRoof,
  NpcState,
  TileData,
  WorldChunk,
  WorldObjectState
} from "../shared/types.ts";
import {
  generateWorldChunk,
  type GlobalChunkResult,
  type WorldRegionInfo
} from "./worldMap.ts";

/**
 * Manages lazy generation and a sliding 3x3 active chunk window across the
 * 10x10 (400x400 tile) world map while preserving mutated chunk state.
 */
export class WorldStream {
  private readonly seed: number;
  private readonly radius: number;
  private readonly cache = new Map<string, GlobalChunkResult>();

  public centerCx = -1;
  public centerCz = -1;
  public activeChunks: GlobalChunkResult[] = [];
  public activeTiles: TileData[] = [];
  public activeObjects: WorldObjectState[] = [];
  public activeNpcs: NpcState[] = [];
  public activeRoofs: BuildingRoof[] = [];

  constructor(seed = 2032, radius = ACTIVE_CHUNK_RADIUS) {
    this.seed = seed;
    this.radius = radius;
  }

  public getChunkKey(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }

  public getChunk(cx: number, cz: number): GlobalChunkResult | undefined {
    if (cx < 0 || cz < 0 || cx >= WORLD_CHUNKS_X || cz >= WORLD_CHUNKS_Z) {
      return undefined;
    }
    const key = this.getChunkKey(cx, cz);
    let chunk = this.cache.get(key);
    if (!chunk) {
      chunk = generateWorldChunk(cx, cz, this.seed);
      this.cache.set(key, chunk);
    }
    return chunk;
  }

  public getTile(gx: number, gz: number): TileData | undefined {
    if (gx < 0 || gz < 0) {
      return undefined;
    }
    const cx = Math.floor(gx / CHUNK_SIZE);
    const cz = Math.floor(gz / CHUNK_SIZE);
    const chunk = this.getChunk(cx, cz);
    if (!chunk) {
      return undefined;
    }
    const lx = gx - chunk.originX;
    const lz = gz - chunk.originZ;
    return chunk.tiles[lz * chunk.size + lx];
  }

  public getRegionAt(gx: number, gz: number): WorldRegionInfo {
    const cx = Math.max(0, Math.min(WORLD_CHUNKS_X - 1, Math.floor(gx / CHUNK_SIZE)));
    const cz = Math.max(0, Math.min(WORLD_CHUNKS_Z - 1, Math.floor(gz / CHUNK_SIZE)));
    return this.getChunk(cx, cz)!.region;
  }

  /**
   * Ensure the active 3x3 chunk neighborhood is centered on `(gx, gz)`.
   * Returns `true` if the active chunk window changed.
   */
  public ensureWindowAround(gx: number, gz: number): boolean {
    const cx = Math.max(0, Math.min(WORLD_CHUNKS_X - 1, Math.floor(gx / CHUNK_SIZE)));
    const cz = Math.max(0, Math.min(WORLD_CHUNKS_Z - 1, Math.floor(gz / CHUNK_SIZE)));
    if (cx === this.centerCx && cz === this.centerCz && this.activeChunks.length > 0) {
      return false;
    }

    this.centerCx = cx;
    this.centerCz = cz;
    const chunks: GlobalChunkResult[] = [];
    const tiles: TileData[] = [];
    const objects: WorldObjectState[] = [];
    const npcs: NpcState[] = [];
    const roofs: BuildingRoof[] = [];

    for (let dz = -this.radius; dz <= this.radius; dz++) {
      for (let dx = -this.radius; dx <= this.radius; dx++) {
        const chunk = this.getChunk(cx + dx, cz + dz);
        if (!chunk) {
          continue;
        }
        chunks.push(chunk);
        tiles.push(...chunk.tiles);
        objects.push(...chunk.objects);
        npcs.push(...chunk.npcs);
        if (chunk.roofs) {
          roofs.push(...chunk.roofs);
        }
      }
    }

    this.activeChunks = chunks;
    this.activeTiles = tiles;
    this.activeObjects = objects;
    this.activeNpcs = npcs;
    this.activeRoofs = roofs;
    return true;
  }

  /**
   * Return a WorldChunk-compatible snapshot of the currently active 3x3 window.
   */
  public toActiveWorldChunk(): WorldChunk {
    return {
      size: WORLD_CHUNKS_X * CHUNK_SIZE,
      tiles: this.activeTiles,
      objects: this.activeObjects,
      npcs: this.activeNpcs,
      roofs: this.activeRoofs
    };
  }
}
