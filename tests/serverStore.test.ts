import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { GameSimulation } from "../src/sim/simulation.ts";
import { normalizePlayerKey, PlayerStore } from "../server/store.ts";

describe("PlayerStore server-side JSON persistence", () => {
  it("normalizes player keys consistently", () => {
    assert.equal(normalizePlayerKey("  Alice  "), "alice");
    assert.equal(normalizePlayerKey("Sir   Galahad"), "sir galahad");
  });

  it("handles missing files cleanly", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "osrs-store-"));
    const storePath = path.join(tmpDir, "missing.json");
    const store = new PlayerStore(storePath);
    store.load();
    assert.equal(store.count, 0);
    assert.equal(store.get("Alice"), undefined);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("round-trips player saves atomically and handles renames", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "osrs-store-"));
    const storePath = path.join(tmpDir, "players.json");
    const sim = new GameSimulation(2032, true);
    sim.addPlayer("p-1", "Alice");
    const save = sim.exportSaveFor("p-1")!;
    save.coins = 250;

    const store = new PlayerStore(storePath);
    store.set("Alice", save);
    store.flush();
    assert.equal(fs.existsSync(storePath), true);

    const reloaded = new PlayerStore(storePath);
    reloaded.load();
    assert.equal(reloaded.count, 1);
    const alice = reloaded.get("alice");
    assert.ok(alice);
    assert.equal(alice.name, "Alice");
    assert.equal(alice.save.coins, 250);

    reloaded.rename("Alice", "Lady Alice", alice.save);
    reloaded.flush();

    const afterRename = new PlayerStore(storePath);
    afterRename.load();
    assert.equal(afterRename.get("Alice"), undefined);
    assert.equal(afterRename.get("lady alice")?.name, "Lady Alice");

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("ignores corrupt JSON gracefully", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "osrs-store-"));
    const storePath = path.join(tmpDir, "players.json");
    fs.writeFileSync(storePath, "{broken json", "utf8");

    const store = new PlayerStore(storePath);
    store.load();
    assert.equal(store.count, 0);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
