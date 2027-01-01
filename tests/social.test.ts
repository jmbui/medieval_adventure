import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseChatCommand } from "../src/shared/social.ts";
import { GameSimulation } from "../src/sim/simulation.ts";

describe("Social chat command parsing", () => {
  it("parses public chat and empty messages", () => {
    assert.deepEqual(parseChatCommand("   "), { kind: "empty" });
    assert.deepEqual(parseChatCommand("hello world"), { kind: "say", body: "hello world" });
  });

  it("parses /who queries case-insensitively", () => {
    assert.deepEqual(parseChatCommand("/who"), { kind: "who" });
    assert.deepEqual(parseChatCommand("  /WHO  "), { kind: "who" });
  });

  it("parses direct whispers with aliases and quoted multi-word names", () => {
    assert.deepEqual(parseChatCommand("/w Alice hey there"), {
      kind: "whisper",
      targetName: "Alice",
      body: "hey there"
    });
    assert.deepEqual(parseChatCommand("/whisper Bob hi"), {
      kind: "whisper",
      targetName: "Bob",
      body: "hi"
    });
    assert.deepEqual(parseChatCommand("/msg Carol meet at bank"), {
      kind: "whisper",
      targetName: "Carol",
      body: "meet at bank"
    });
    assert.deepEqual(parseChatCommand("/tell Dave gg"), {
      kind: "whisper",
      targetName: "Dave",
      body: "gg"
    });
    assert.deepEqual(parseChatCommand('/w "Guest 2" hello friend'), {
      kind: "whisper",
      targetName: "Guest 2",
      body: "hello friend"
    });
  });

  it("flags incomplete whisper commands with usage hint", () => {
    assert.deepEqual(parseChatCommand("/w"), { kind: "whisper_usage" });
    assert.deepEqual(parseChatCommand("/w Alice"), { kind: "whisper_usage" });
    assert.deepEqual(parseChatCommand('/w "Guest 2"'), { kind: "whisper_usage" });
    assert.deepEqual(parseChatCommand('/w "unclosed'), { kind: "whisper_usage" });
  });

  it("handles /who and /w gracefully in solo mode", () => {
    const sim = new GameSimulation(2032, false);
    const events: { message: string; channel?: string }[] = [];
    const unsub = sim.subscribe((payload) => {
      for (const e of payload.events) events.push({ message: e.message, channel: e.channel });
    });
    sim.enqueueCommand({ type: "chat_say", message: "/who" });
    sim.stepTick();
    sim.enqueueCommand({ type: "chat_say", message: "/w Alice hi" });
    sim.stepTick();
    unsub();

    assert.ok(events.some((e) => e.channel === "chat" && e.message.includes("Online (1):") && e.message.includes("solo mode")));
    assert.ok(events.some((e) => e.channel === "chat" && e.message.includes("Whispers are available")));
  });
});
