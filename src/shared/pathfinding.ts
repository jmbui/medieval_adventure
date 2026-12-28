import type { TileCoord } from "./types.ts";

const CARDINAL_AND_DIAGONAL_DIRS: readonly TileCoord[] = [
  { x: 0, z: -1 },
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
  { x: 1, z: -1 },
  { x: 1, z: 1 },
  { x: -1, z: 1 },
  { x: -1, z: -1 }
];

export type WalkabilityCheck = (x: number, z: number) => boolean;

/**
 * Compute a shortest path on a square tile grid using Breadth-First Search
 * (BFS) with diagonal corner-cutting prevention.
 *
 * Returns an array of tiles excluding `start` and including `goal`, or an
 * empty array when no valid path exists.
 */
export function findPath(
  start: TileCoord,
  goal: TileCoord,
  worldSize: number,
  isWalkable: WalkabilityCheck,
  maxVisited = 2000
): TileCoord[] {
  if (start.x === goal.x && start.z === goal.z) {
    return [];
  }

  const key = (x: number, z: number): number => z * worldSize + x;
  const startKey = key(start.x, start.z);
  const goalKey = key(goal.x, goal.z);

  const visited = new Uint8Array(worldSize * worldSize);
  const parent = new Int32Array(worldSize * worldSize);
  parent.fill(-1);

  const queue: TileCoord[] = [start];
  visited[startKey] = 1;

  let head = 0;
  let found = false;

  while (head < queue.length && head < maxVisited) {
    const current = queue[head++];
    const currentKey = key(current.x, current.z);

    if (currentKey === goalKey) {
      found = true;
      break;
    }

    for (const dir of CARDINAL_AND_DIAGONAL_DIRS) {
      const nx = current.x + dir.x;
      const nz = current.z + dir.z;

      if (nx < 0 || nz < 0 || nx >= worldSize || nz >= worldSize) {
        continue;
      }

      const nKey = key(nx, nz);
      if (visited[nKey] === 1) {
        continue;
      }

      if (!isWalkable(nx, nz)) {
        continue;
      }

      // Prevent squeezing diagonally between two blocked tiles.
      if (dir.x !== 0 && dir.z !== 0) {
        if (!isWalkable(current.x + dir.x, current.z) || !isWalkable(current.x, current.z + dir.z)) {
          continue;
        }
      }

      visited[nKey] = 1;
      parent[nKey] = currentKey;
      queue.push({ x: nx, z: nz });
    }
  }

  if (!found) {
    return [];
  }

  const path: TileCoord[] = [];
  let trace = goalKey;
  while (trace !== startKey && trace !== -1) {
    const x = trace % worldSize;
    const z = Math.floor(trace / worldSize);
    path.push({ x, z });
    trace = parent[trace];
  }

  path.reverse();
  return path;
}

/**
 * Find the nearest walkable tile adjacent (cardinally) to an object tile.
 */
export function findNearestAdjacentTile(
  start: TileCoord,
  objectTile: TileCoord,
  worldSize: number,
  isWalkable: WalkabilityCheck
): TileCoord | null {
  const candidates: TileCoord[] = [
    { x: objectTile.x, z: objectTile.z - 1 },
    { x: objectTile.x + 1, z: objectTile.z },
    { x: objectTile.x, z: objectTile.z + 1 },
    { x: objectTile.x - 1, z: objectTile.z }
  ].filter(
    (c) => c.x >= 0 && c.z >= 0 && c.x < worldSize && c.z < worldSize && isWalkable(c.x, c.z)
  );

  if (candidates.length === 0) {
    return null;
  }

  let best: TileCoord | null = null;
  let bestDist = Number.POSITIVE_INFINITY;

  for (const c of candidates) {
    if (c.x === start.x && c.z === start.z) {
      return c;
    }
    const dist = Math.hypot(c.x - start.x, c.z - start.z);
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }

  return best;
}
