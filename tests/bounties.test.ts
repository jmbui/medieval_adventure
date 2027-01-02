import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { BOUNTY_POOL, rollBountyContract } from "../src/shared/bounties.ts";
import { ITEM_DEFS } from "../src/shared/data.ts";
import { NPC_DEFS } from "../src/shared/npcs.ts";
import { GameSimulation } from "../src/sim/simulation.ts";
import { generateWorldChunk } from "../src/sim/worldMap.ts";

describe("New area-specific mobs and repeatable bosses", () => {
  it("defines 8 new mobs spanning levels 3 to 25 with valid drops", () => {
    const newMobs = [
      "field_mouse",
      "barn_fox",
      "mud_slime",
      "dock_smuggler",
      "briar_archer",
      "mine_crawler",
      "swamp_leech",
      "ironback_troll"
    ] as const;

    const levels = newMobs.map((kind) => NPC_DEFS[kind].combatLevel ?? 0);
    assert.equal(Math.min(...levels), 3);
    assert.equal(Math.max(...levels), 25);

    for (const kind of newMobs) {
      const def = NPC_DEFS[kind];
      assert.equal(def.role, "creature");
      assert.ok((def.maxHp ?? 0) > 0, `${kind} should have maxHp`);
      for (const drop of def.drops ?? []) {
        assert.ok(ITEM_DEFS[drop.itemId], `${kind} drop ${drop.itemId} must exist`);
      }
    }
  });

  it("spawns both repeatable bosses in deep forest and deep mine chunks", () => {
    assert.equal(NPC_DEFS.grimfang_alpha.isBoss, true);
    assert.equal(NPC_DEFS.obsidian_colossus.isBoss, true);

    const deepForest = generateWorldChunk(0, 6, 2032);
    assert.ok(
      deepForest.npcs.some((n) => n.kind === "grimfang_alpha"),
      "Grimfang Alpha boss should spawn in deep Monster Forest (0, 6)"
    );

    const deepMine = generateWorldChunk(1, 5, 2032);
    assert.ok(
      deepMine.npcs.some((n) => n.kind === "obsidian_colossus"),
      "Obsidian Colossus boss should spawn in deep Mine Cave (1, 5)"
    );
  });

  it("references only valid NPC definitions in the bounty pool", () => {
    for (const entry of BOUNTY_POOL) {
      const def = NPC_DEFS[entry.kind];
      assert.ok(def, `Missing NPC def for ${entry.kind}`);
      assert.equal(def.role, "creature");
    }
  });

  it("scales bounty tier by combat level and coins by streak", () => {
    const novice = rollBountyContract(3, 0, () => 0.1);
    assert.equal(novice.tier, 1);

    const vet = rollBountyContract(12, 0, () => 0.1);
    assert.equal(vet.tier, 2);

    const champNoStreak = rollBountyContract(25, 0, () => 0.1);
    const champStreak = rollBountyContract(25, 5, () => 0.1);
    assert.equal(champNoStreak.tier, 3);
    assert.ok(champStreak.coinReward > champNoStreak.coinReward);

    const elite = rollBountyContract(35, 0, () => 0.1);
    assert.equal(elite.tier, 4);
  });

  it("defines 9 ruin monsters and Malakor the Undying (Lv 50) spanning levels 10 to 50", () => {
    const ruinKinds = [
      "ruin_cultist",
      "bone_archer",
      "cracked_sentinel",
      "ruin_wraith",
      "crypt_knight",
      "ash_warlock",
      "dread_warden",
      "rune_golem",
      "blight_reaver",
      "malakor_the_undying"
    ] as const;
    for (const kind of ruinKinds) {
      const def = NPC_DEFS[kind];
      assert.ok(def, `Missing NPC def for ${kind}`);
      assert.ok(def.combatLevel >= 10 && def.combatLevel <= 50, `${kind} level ${def.combatLevel} out of 10-50 range`);
    }
    assert.equal(NPC_DEFS.malakor_the_undying.isBoss, true);
    assert.equal(NPC_DEFS.malakor_the_undying.combatLevel, 50);
  });

  it("persists active bounty, streak, and completed count across save/load", () => {
    const sim = new GameSimulation(2032, true);
    const base = sim.exportSave();
    const withBounty = {
      ...base,
      bountyStreak: 3,
      bountiesCompleted: 7,
      activeBounty: {
        targetKind: "field_mouse" as const,
        targetName: "Field mouse",
        regionHint: "Wayward Farms",
        required: 5,
        killed: 2,
        coinReward: 59,
        xpReward: 75,
        tier: 1 as const
      }
    };
    sim.enqueueCommand({ type: "load_save", save: withBounty });
    sim["stepTick"]();

    const snap = sim.getSnapshot();
    assert.equal(snap.player.bountyStreak, 3);
    assert.equal(snap.player.bountiesCompleted, 7);
    assert.equal(snap.player.activeBounty?.targetKind, "field_mouse");
    assert.equal(snap.player.activeBounty?.killed, 2);
  });
});
