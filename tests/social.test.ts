import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_SOCIAL_LIST_SIZE,
  extractChatColor,
  parseChatCommand,
  sanitizeSocialList
} from "../src/shared/social.ts";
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

  it("parses friends and ignore slash commands including quoted names", () => {
    assert.deepEqual(parseChatCommand("/friends"), { kind: "friends" });
    assert.deepEqual(parseChatCommand("/ignorelist"), { kind: "ignores" });
    assert.deepEqual(parseChatCommand("/addfriend Alice"), { kind: "add_friend", targetName: "Alice" });
    assert.deepEqual(parseChatCommand('/friend "Guest 2"'), { kind: "add_friend", targetName: "Guest 2" });
    assert.deepEqual(parseChatCommand("/addfriend"), { kind: "add_friend_usage" });
    assert.deepEqual(parseChatCommand("/unfriend Alice"), { kind: "remove_friend", targetName: "Alice" });
    assert.deepEqual(parseChatCommand("/ignore Bob"), { kind: "add_ignore", targetName: "Bob" });
    assert.deepEqual(parseChatCommand("/block"), { kind: "add_ignore_usage" });
    assert.deepEqual(parseChatCommand("/unignore Bob"), { kind: "remove_ignore", targetName: "Bob" });
  });

  it("sanitizes, deduplicates, and caps social lists", () => {
    assert.deepEqual(sanitizeSocialList(["Alice", "alice", "  Bob  ", "", 42, "Bob"]), ["Alice", "Bob"]);
    const huge = Array.from({ length: MAX_SOCIAL_LIST_SIZE + 10 }, (_, i) => `Player${i}`);
    assert.equal(sanitizeSocialList(huge).length, MAX_SOCIAL_LIST_SIZE);
  });

  it("emits speakerName and chatText for public chat bubbles", () => {
    const sim = new GameSimulation(2032, false);
    const seen: { speakerName?: string; chatText?: string; message: string }[] = [];
    const unsub = sim.subscribe((payload) => {
      for (const e of payload.events) {
        seen.push({ speakerName: e.speakerName, chatText: e.chatText, message: e.message });
      }
    });
    sim.enqueueCommand({ type: "set_name", name: "Alden" });
    sim.stepTick();
    sim.enqueueCommand({ type: "chat_say", message: "Meet at the bank!" });
    sim.stepTick();
    unsub();

    const bubbleEvent = seen.find((e) => e.chatText === "Meet at the bank!");
    assert.ok(bubbleEvent);
    assert.equal(bubbleEvent.speakerName, "Alden");
  });

  it("persists friends and ignore lists across save/load and enforces mutual exclusion", () => {
    const sim = new GameSimulation(2032, false);
    sim.enqueueCommand({ type: "set_name", name: "Alden" });
    sim.enqueueCommand({ type: "add_friend", name: "Alden" }); // self-add rejected
    sim.enqueueCommand({ type: "add_friend", name: "Kara" });
    sim.enqueueCommand({ type: "add_ignore", name: "Vex" });
    sim.enqueueCommand({ type: "add_ignore", name: "Kara" }); // moves Kara from friends to ignore
    sim.stepTick();

    const exported = sim.exportSave();
    assert.deepEqual(exported.friends, []);
    assert.deepEqual(exported.ignoreList, ["Vex", "Kara"]);

    const restored = new GameSimulation(2032, false);
    restored.enqueueCommand({ type: "load_save", save: exported });
    restored.enqueueCommand({ type: "add_friend", name: "Kara" }); // moves Kara back to friends
    restored.stepTick();
    const snap = restored.getSnapshot();
    assert.deepEqual(snap.player.friends, ["Kara"]);
    assert.deepEqual(snap.player.ignoreList, ["Vex"]);
  });

  it("supports shared multiplayer ignore checks and friends queries", () => {
    const sim = new GameSimulation(2032, true);
    sim.addPlayer("p1", "Alice");
    sim.addPlayer("p2", "Bob");
    assert.equal(sim.addFriendFor("p1", "Bob"), true);
    assert.deepEqual(sim.getFriendsFor("p1"), ["Bob"]);
    assert.equal(sim.isIgnoringFor("p1", "Bob"), false);

    assert.equal(sim.addIgnoreFor("p1", "Bob"), true);
    assert.deepEqual(sim.getFriendsFor("p1"), []);
    assert.equal(sim.isIgnoringFor("p1", "bob"), true);
  });

  it("extracts secret @red@, @grn@, and @blu@ chat color tags and strips them", () => {
    assert.deepEqual(extractChatColor("@red@Watch out!"), {
      color: "red",
      text: "Watch out!"
    });
    assert.deepEqual(parseChatCommand("@grn@Meet at bank"), {
      kind: "say",
      body: "Meet at bank",
      color: "grn"
    });
    assert.deepEqual(parseChatCommand("@BLU@Trading rune"), {
      kind: "say",
      body: "Trading rune",
      color: "blu"
    });
    assert.deepEqual(parseChatCommand("@red@"), { kind: "empty" });

    const sim = new GameSimulation(2032, false);
    const seen: { chatText?: string; chatColor?: string; message: string }[] = [];
    const unsub = sim.subscribe((payload) => {
      for (const e of payload.events) {
        seen.push({ chatText: e.chatText, chatColor: e.chatColor, message: e.message });
      }
    });
    sim.enqueueCommand({ type: "set_name", name: "Alden" });
    sim.enqueueCommand({ type: "chat_say", message: "@red@Dragon spotted!" });
    sim.stepTick();
    unsub();

    const evt = seen.find((e) => e.chatText === "Dragon spotted!");
    assert.ok(evt);
    assert.equal(evt.chatColor, "red");
    assert.equal(evt.message, "Alden: Dragon spotted!");
  });
});
