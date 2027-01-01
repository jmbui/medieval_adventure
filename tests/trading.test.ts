import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseChatCommand } from "../src/shared/social.ts";
import { GameSimulation } from "../src/sim/simulation.ts";

describe("Player-to-player trading", () => {
  it("parses /trade chat commands", () => {
    assert.deepEqual(parseChatCommand("/trade Alice"), { kind: "trade", targetName: "Alice" });
    assert.deepEqual(parseChatCommand('/trade "Guest 2"'), { kind: "trade", targetName: "Guest 2" });
    assert.deepEqual(parseChatCommand("/trade"), { kind: "trade_usage" });
  });

  it("opens, resets acceptance on edit, and atomically swaps items and coins", () => {
    const sim = new GameSimulation(2032, true);
    sim.addPlayer("p1", "Alice");
    sim.addPlayer("p2", "Bob");

    // Seed coins & items via save load
    const s1 = sim.exportSaveFor("p1")!;
    s1.coins = 100;
    s1.inventory[0] = { itemId: "copper_ore", quantity: 1 };
    sim.enqueueCommandFor("p1", { type: "load_save", save: s1 });

    const s2 = sim.exportSaveFor("p2")!;
    s2.coins = 25;
    s2.inventory[0] = { itemId: "cooked_shrimp", quantity: 1 };
    sim.enqueueCommandFor("p2", { type: "load_save", save: s2 });

    // Mutual trade request opens the trade window
    sim.requestTradeFor("p1", "Bob");
    assert.equal(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade, null);
    sim.requestTradeFor("p2", "Alice");
    assert.equal(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade?.partnerName, "Bob");
    assert.equal(sim.getSnapshotFor("p2")!.snapshot.player.activeTrade?.partnerName, "Alice");

    // Offer items and coins
    sim.enqueueCommandFor("p1", { type: "trade_add_item", slotIndex: 0, quantity: 1 });
    sim.enqueueCommandFor("p1", { type: "trade_set_coins", amount: 40 });
    sim.enqueueCommandFor("p2", { type: "trade_add_item", slotIndex: 0, quantity: 1 });

    // Alice accepts; Bob modifies offer -> resets Alice's accept!
    sim.enqueueCommandFor("p1", { type: "trade_accept" });
    assert.equal(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade?.myAccepted, true);
    sim.enqueueCommandFor("p2", { type: "trade_set_coins", amount: 5 });
    assert.equal(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade?.myAccepted, false);

    // Both accept -> atomic swap
    sim.enqueueCommandFor("p1", { type: "trade_accept" });
    sim.enqueueCommandFor("p2", { type: "trade_accept" });

    const p1After = sim.getSnapshotFor("p1")!.snapshot.player;
    const p2After = sim.getSnapshotFor("p2")!.snapshot.player;
    assert.equal(p1After.activeTrade, null);
    assert.equal(p2After.activeTrade, null);
    assert.equal(p1After.coins, 65); // 100 - 40 + 5
    assert.equal(p2After.coins, 60); // 25 - 5 + 40
    assert.ok(p1After.inventory.some((s) => s?.itemId === "cooked_shrimp"));
    assert.ok(p2After.inventory.some((s) => s?.itemId === "copper_ore"));
  });

  it("cancels active trade cleanly on player disconnect", () => {
    const sim = new GameSimulation(2032, true);
    sim.addPlayer("p1", "Alice");
    sim.addPlayer("p2", "Bob");
    sim.requestTradeFor("p1", "Bob");
    sim.requestTradeFor("p2", "Alice");
    assert.ok(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade);

    sim.removePlayer("p2");
    assert.equal(sim.getSnapshotFor("p1")!.snapshot.player.activeTrade, null);
  });
});
