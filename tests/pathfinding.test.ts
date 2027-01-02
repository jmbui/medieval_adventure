import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { findNearestAdjacentTile, findPath } from "../src/shared/pathfinding.ts";

function makeGrid(size: number, blocked: [number, number][]): (x: number, z: number) => boolean {
  const blockedSet = new Set(blocked.map(([x, z]) => `${x},${z}`));
  return (x: number, z: number): boolean =>
    x >= 0 && z >= 0 && x < size && z < size && !blockedSet.has(`${x},${z}`);
}

describe("findPath", () => {
  it("returns an empty path when start equals goal", () => {
    const isWalkable = makeGrid(10, []);
    assert.deepEqual(findPath({ x: 3, z: 3 }, { x: 3, z: 3 }, 10, isWalkable), []);
  });

  it("finds a shortest diagonal path on an open grid", () => {
    const isWalkable = makeGrid(10, []);
    const path = findPath({ x: 0, z: 0 }, { x: 3, z: 3 }, 10, isWalkable);
    assert.equal(path.length, 3);
    assert.deepEqual(path[path.length - 1], { x: 3, z: 3 });
  });

  it("routes around a solid wall", () => {
    const isWalkable = makeGrid(6, [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3]
    ]);
    const path = findPath({ x: 0, z: 1 }, { x: 4, z: 1 }, 6, isWalkable);
    assert.ok(path.length > 0);
    assert.deepEqual(path[path.length - 1], { x: 4, z: 1 });
    for (const step of path) {
      assert.ok(isWalkable(step.x, step.z), `step (${step.x}, ${step.z}) should be walkable`);
    }
  });

  it("prevents diagonal corner-cutting between two blocked tiles", () => {
    // Diagonal gap between (1, 0) and (0, 1) must not be crossed directly from (0, 0) to (1, 1).
    const isWalkable = makeGrid(5, [
      [1, 0],
      [0, 1]
    ]);
    const path = findPath({ x: 0, z: 0 }, { x: 1, z: 1 }, 5, isWalkable);
    assert.deepEqual(path, []);
  });

  it("returns an empty path for completely enclosed goals", () => {
    const isWalkable = makeGrid(5, [
      [2, 1],
      [3, 2],
      [2, 3],
      [1, 2]
    ]);
    const path = findPath({ x: 0, z: 0 }, { x: 2, z: 2 }, 5, isWalkable);
    assert.deepEqual(path, []);
  });

  it("finds long-distance routes across open maps well beyond the old BFS range", () => {
    const isWalkable = makeGrid(120, []);
    const path = findPath({ x: 10, z: 10 }, { x: 85, z: 70 }, 120, isWalkable);
    assert.equal(path.length, 75);
    assert.deepEqual(path[path.length - 1], { x: 85, z: 70 });
  });

  it("navigates around a long wall barrier using A* octile routing", () => {
    const blocked: [number, number][] = [];
    for (let z = 10; z <= 55; z++) {
      blocked.push([40, z]);
    }
    const isWalkable = makeGrid(80, blocked);
    const path = findPath({ x: 20, z: 30 }, { x: 60, z: 30 }, 80, isWalkable);
    assert.ok(path.length > 0);
    assert.deepEqual(path[path.length - 1], { x: 60, z: 30 });
    for (const step of path) {
      assert.ok(isWalkable(step.x, step.z));
    }
  });
});

describe("findNearestAdjacentTile", () => {
  it("picks the closest walkable cardinal neighbor", () => {
    const isWalkable = makeGrid(10, []);
    const adj = findNearestAdjacentTile({ x: 1, z: 5 }, { x: 5, z: 5 }, 10, isWalkable);
    assert.deepEqual(adj, { x: 4, z: 5 });
  });

  it("returns the current tile if already cardinally adjacent", () => {
    const isWalkable = makeGrid(10, []);
    const adj = findNearestAdjacentTile({ x: 5, z: 4 }, { x: 5, z: 5 }, 10, isWalkable);
    assert.deepEqual(adj, { x: 5, z: 4 });
  });

  it("returns null when all cardinal neighbors are blocked", () => {
    const isWalkable = makeGrid(10, [
      [5, 4],
      [6, 5],
      [5, 6],
      [4, 5]
    ]);
    const adj = findNearestAdjacentTile({ x: 0, z: 0 }, { x: 5, z: 5 }, 10, isWalkable);
    assert.equal(adj, null);
  });
});
