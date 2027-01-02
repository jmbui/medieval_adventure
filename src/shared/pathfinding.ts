import type { TileCoord } from "./types.ts";

const DIAGONAL_COST = Math.SQRT2;

interface DirectedStep extends TileCoord {
  cost: number;
}

const CARDINAL_AND_DIAGONAL_DIRS: readonly DirectedStep[] = [
  { x: 0, z: -1, cost: 1 },
  { x: 1, z: 0, cost: 1 },
  { x: 0, z: 1, cost: 1 },
  { x: -1, z: 0, cost: 1 },
  { x: 1, z: -1, cost: DIAGONAL_COST },
  { x: 1, z: 1, cost: DIAGONAL_COST },
  { x: -1, z: 1, cost: DIAGONAL_COST },
  { x: -1, z: -1, cost: DIAGONAL_COST }
];

export type WalkabilityCheck = (x: number, z: number) => boolean;

/**
 * Compute the exact octile heuristic distance between two grid tiles.
 */
function octileDistance(ax: number, az: number, bx: number, bz: number): number {
  const dx = Math.abs(ax - bx);
  const dz = Math.abs(az - bz);
  return (dx + dz) + (DIAGONAL_COST - 2) * Math.min(dx, dz);
}

/**
 * Binary min-heap specialized for A* open-set entries ordered by `(f, h)`.
 */
class AStarMinHeap {
  private keys: number[] = [];
  private fScores: number[] = [];
  private hScores: number[] = [];

  public get size(): number {
    return this.keys.length;
  }

  public push(key: number, f: number, h: number): void {
    const idx = this.keys.length;
    this.keys.push(key);
    this.fScores.push(f);
    this.hScores.push(h);
    this.siftUp(idx);
  }

  public pop(): number {
    const top = this.keys[0];
    const lastIdx = this.keys.length - 1;
    if (lastIdx === 0) {
      this.keys.pop();
      this.fScores.pop();
      this.hScores.pop();
      return top;
    }
    this.keys[0] = this.keys.pop()!;
    this.fScores[0] = this.fScores.pop()!;
    this.hScores[0] = this.hScores.pop()!;
    this.siftDown(0);
    return top;
  }

  private less(i: number, j: number): boolean {
    const fi = this.fScores[i];
    const fj = this.fScores[j];
    if (fi !== fj) {
      return fi < fj;
    }
    return this.hScores[i] < this.hScores[j];
  }

  private swap(i: number, j: number): void {
    const tk = this.keys[i];
    this.keys[i] = this.keys[j];
    this.keys[j] = tk;

    const tf = this.fScores[i];
    this.fScores[i] = this.fScores[j];
    this.fScores[j] = tf;

    const th = this.hScores[i];
    this.hScores[i] = this.hScores[j];
    this.hScores[j] = th;
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(i, parent)) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private siftDown(index: number): void {
    let i = index;
    const len = this.keys.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;
      if (left < len && this.less(left, smallest)) {
        smallest = left;
      }
      if (right < len && this.less(right, smallest)) {
        smallest = right;
      }
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
  }
}

/**
 * Compute a shortest path on a square tile grid using A* with an admissible
 * octile-distance heuristic and diagonal corner-cutting prevention.
 *
 * Returns an array of tiles excluding `start` and including `goal`, or an
 * empty array when no valid path exists.
 */
export function findPath(
  start: TileCoord,
  goal: TileCoord,
  worldSize: number,
  isWalkable: WalkabilityCheck,
  maxVisited = 8000
): TileCoord[] {
  if (start.x === goal.x && start.z === goal.z) {
    return [];
  }

  if (
    start.x < 0 ||
    start.z < 0 ||
    start.x >= worldSize ||
    start.z >= worldSize ||
    goal.x < 0 ||
    goal.z < 0 ||
    goal.x >= worldSize ||
    goal.z >= worldSize
  ) {
    return [];
  }

  if (!isWalkable(goal.x, goal.z)) {
    return [];
  }

  const totalTiles = worldSize * worldSize;
  const key = (x: number, z: number): number => z * worldSize + x;
  const startKey = key(start.x, start.z);
  const goalKey = key(goal.x, goal.z);

  const closed = new Uint8Array(totalTiles);
  const gScore = new Float32Array(totalTiles);
  gScore.fill(Number.POSITIVE_INFINITY);
  const parent = new Int32Array(totalTiles);
  parent.fill(-1);

  const openSet = new AStarMinHeap();
  const startH = octileDistance(start.x, start.z, goal.x, goal.z);
  gScore[startKey] = 0;
  openSet.push(startKey, startH, startH);

  let visitedCount = 0;
  let found = false;

  while (openSet.size > 0 && visitedCount < maxVisited) {
    const currentKey = openSet.pop();
    if (closed[currentKey] === 1) {
      continue;
    }

    if (currentKey === goalKey) {
      found = true;
      break;
    }

    closed[currentKey] = 1;
    visitedCount += 1;

    const cx = currentKey % worldSize;
    const cz = Math.floor(currentKey / worldSize);
    const currentG = gScore[currentKey];

    for (const dir of CARDINAL_AND_DIAGONAL_DIRS) {
      const nx = cx + dir.x;
      const nz = cz + dir.z;

      if (nx < 0 || nz < 0 || nx >= worldSize || nz >= worldSize) {
        continue;
      }

      const nKey = key(nx, nz);
      if (closed[nKey] === 1) {
        continue;
      }

      if (!isWalkable(nx, nz)) {
        continue;
      }

      // Prevent squeezing diagonally between two blocked tiles.
      if (dir.x !== 0 && dir.z !== 0) {
        if (!isWalkable(cx + dir.x, cz) || !isWalkable(cx, cz + dir.z)) {
          continue;
        }
      }

      const tentativeG = currentG + dir.cost;
      if (tentativeG >= gScore[nKey]) {
        continue;
      }

      gScore[nKey] = tentativeG;
      parent[nKey] = currentKey;
      const h = octileDistance(nx, nz, goal.x, goal.z);
      openSet.push(nKey, tentativeG + h, h);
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
