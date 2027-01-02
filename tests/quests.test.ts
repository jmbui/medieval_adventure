import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ITEM_DEFS } from "../src/shared/data.ts";
import { NPC_DEFS } from "../src/shared/npcs.ts";
import {
  QUEST_DEFS,
  QUEST_IDS,
  areQuestObjectivesComplete,
  getMissingQuestRequirements,
  getQuestsForNpc,
  isBronzeForgedItem
} from "../src/shared/quests.ts";
import { GameSimulation } from "../src/sim/simulation.ts";

describe("Quest definitions and helpers", () => {
  it("defines all 13 quests with valid NPC givers and reward items", () => {
    assert.equal(QUEST_IDS.length, 13);
    for (const id of QUEST_IDS) {
      const def = QUEST_DEFS[id];
      assert.ok(def, `Missing quest def for ${id}`);
      assert.ok(NPC_DEFS[def.giverNpc], `Invalid giverNpc ${def.giverNpc} for ${id}`);
      assert.ok(def.objectives.length > 0, `Quest ${id} has no objectives`);
      for (const item of def.rewards.items ?? []) {
        assert.ok(ITEM_DEFS[item.itemId], `Invalid reward item ${item.itemId} for ${id}`);
      }
      for (const obj of def.objectives) {
        if (obj.itemId) {
          assert.ok(ITEM_DEFS[obj.itemId], `Invalid objective item ${obj.itemId} for ${id}`);
        }
        if (obj.npcKind) {
          assert.ok(NPC_DEFS[obj.npcKind], `Invalid objective npc ${obj.npcKind} for ${id}`);
        }
      }
    }
  });

  it("matches bronze forged items accurately", () => {
    assert.equal(isBronzeForgedItem("bronze_sword"), true);
    assert.equal(isBronzeForgedItem("bronze_platebody"), true);
    assert.equal(isBronzeForgedItem("iron_sword"), false);
    assert.equal(isBronzeForgedItem("copper_mace"), false);
  });

  it("checks both counter and delivery objectives", () => {
    const charter = QUEST_DEFS.royal_port_charter;
    assert.equal(
      areQuestObjectivesComplete(charter, { status: "in_progress", progress: {} }, () => 0),
      false
    );
    assert.equal(
      areQuestObjectivesComplete(
        charter,
        { status: "in_progress", progress: {} },
        (itemId) => (itemId === "bread" ? 3 : itemId === "hearty_pie" ? 1 : itemId === "cooked_lobster" ? 2 : 0)
      ),
      true
    );

    const feast = QUEST_DEFS.campfire_feast;
    assert.equal(
      areQuestObjectivesComplete(
        feast,
        { status: "in_progress", progress: { cook_shrimp: 2, cook_chicken: 1 } },
        () => 0
      ),
      false
    );
    assert.equal(
      areQuestObjectivesComplete(
        feast,
        { status: "in_progress", progress: { cook_shrimp: 2, cook_chicken: 2 } },
        () => 0
      ),
      true
    );
  });

  it("maps quest givers back to their quests", () => {
    assert.equal(getQuestsForNpc("fisher")[0]?.id, "campfire_feast");
    assert.equal(getQuestsForNpc("blacksmith")[0]?.id, "forging_bronze");
    assert.equal(getQuestsForNpc("sailor")[0]?.id, "royal_port_charter");
    assert.equal(getQuestsForNpc("rune_merchant")[0]?.id, "awakening_the_amulet");
    assert.equal(getQuestsForNpc("librarian")[0]?.id, "missing_grimoire");
    assert.equal(getQuestsForNpc("innkeeper")[0]?.id, "echoes_of_mithril");
    assert.equal(getQuestsForNpc("king")[0]?.id, "crowns_bounty");
    assert.equal(getQuestsForNpc("woodsman")[0]?.id, "timberfall_lumber_run");
    assert.equal(getQuestsForNpc("shopkeeper")[0]?.id, "saltmere_tide");
    assert.equal(getQuestsForNpc("priest")[0]?.id, "willowford_vigil");
    assert.equal(getQuestsForNpc("armorer")[0]?.id, "redwatch_steel_requisition");
    assert.equal(getQuestsForNpc("fletcher")[0]?.id, "outer_ruins_purge");
    assert.equal(getQuestsForNpc("shieldsmith")[0]?.id, "blightspire_reckoning");
  });
});

describe("Quest simulation lifecycle and persistence", () => {
  it("tracks bronze forging quest progress and persists across save/load", () => {
    const sim = new GameSimulation(2032, false);
    const snap0 = sim.getSnapshot();
    const save = sim.exportSave();
    save.quests = {
      campfire_feast: {
        status: "in_progress",
        progress: { cook_shrimp: 2, cook_chicken: 1 }
      },
      forging_bronze: {
        status: "completed",
        progress: { mine_copper: 2, mine_tin: 2, smelt_bronze: 2, forge_bronze_gear: 1 }
      }
    };

    const sim2 = new GameSimulation(2032, false);
    sim2.enqueueCommand({ type: "load_save", save });
    const snap2 = sim2.getSnapshot();

    assert.equal(snap0.player.quests.campfire_feast, undefined);
    assert.equal(snap2.player.quests.campfire_feast?.status, "in_progress");
    assert.equal(snap2.player.quests.campfire_feast?.progress.cook_shrimp, 2);
    assert.equal(snap2.player.quests.campfire_feast?.progress.cook_chicken, 1);
    assert.equal(snap2.player.quests.forging_bronze?.status, "completed");

    const reExport = sim2.exportSave();
    assert.equal(reExport.quests?.forging_bronze?.status, "completed");
    assert.equal(reExport.quests?.campfire_feast?.progress.cook_chicken, 1);
  });

  it("handles starting and completing The Campfire Feast via NPC turn-in", () => {
    const sim = new GameSimulation(2032, true);
    const world = sim.getSnapshot();
    const fisher = world.npcs.find((n) => n.kind === "fisher");
    assert.ok(fisher, "Starter Town should include Angler Tomas");

    // Place player adjacent to Angler Tomas via save load
    const save = sim.exportSave();
    save.playerX = fisher.x + 1;
    save.playerZ = fisher.z;
    sim.enqueueCommand({ type: "load_save", save });

    // Talk to Angler Tomas: opens dialogue popup instead of auto-assigning
    sim.enqueueCommand({ type: "interact_npc", npcId: fisher.id });
    sim.stepTick();
    const offerDlg = sim.getSnapshot().player.activeDialogue;
    assert.ok(offerDlg, "Dialogue popup should open when talking to Angler Tomas");
    assert.equal(sim.getSnapshot().player.quests.campfire_feast, undefined);

    // Decline first: quest should remain unstarted
    sim.enqueueCommand({ type: "dialogue_choice", optionId: "decline" });
    sim.stepTick();
    assert.equal(sim.getSnapshot().player.activeDialogue, null);
    assert.equal(sim.getSnapshot().player.quests.campfire_feast, undefined);

    // Talk again and accept the quest
    sim.enqueueCommand({ type: "interact_npc", npcId: fisher.id });
    sim.stepTick();
    sim.enqueueCommand({ type: "dialogue_choice", optionId: "accept" });
    sim.stepTick();
    assert.equal(sim.getSnapshot().player.quests.campfire_feast?.status, "in_progress");

    // Complete via saved objective progress and talk again to turn in
    const readySave = sim.exportSave();
    readySave.playerX = fisher.x + 1;
    readySave.playerZ = fisher.z;
    readySave.quests = {
      campfire_feast: { status: "in_progress", progress: { cook_shrimp: 2, cook_chicken: 2 } }
    };
    const coinsBefore = readySave.coins ?? 0;
    sim.enqueueCommand({ type: "load_save", save: readySave });
    sim.enqueueCommand({ type: "interact_npc", npcId: fisher.id });
    sim.stepTick();
    assert.ok(sim.getSnapshot().player.activeDialogue, "Turn-in dialogue popup should open");
    sim.enqueueCommand({ type: "dialogue_choice", optionId: "complete" });
    sim.stepTick();

    const after = sim.getSnapshot();
    assert.equal(after.player.quests.campfire_feast?.status, "completed");
    assert.equal(after.player.coins, coinsBefore + 40);
    assert.ok(after.player.skills.cooking.xp >= 120);
    assert.ok(after.player.skills.fishing.xp >= 100);
    const troutSlots = after.player.inventory.filter((s) => s?.itemId === "cooked_trout");
    assert.equal(troutSlots.length, 2);
    assert.ok(troutSlots.every((s) => s?.quantity === 1));
  });

  it("enforces skill level requirements when talking to a quest giver", () => {
    const sim = new GameSimulation(2032, true);
    const snap = sim.getSnapshot();
    const missing = getMissingQuestRequirements(QUEST_DEFS.royal_port_charter, snap.player.skills);
    assert.deepEqual(missing, ["Fishing 45", "Cooking 45"]);

    const missingMithril = getMissingQuestRequirements(
      QUEST_DEFS.echoes_of_mithril,
      snap.player.skills
    );
    assert.deepEqual(missingMithril, ["Mining 55"]);

    const missingAmulet = getMissingQuestRequirements(
      QUEST_DEFS.awakening_the_amulet,
      snap.player.skills
    );
    assert.deepEqual(missingAmulet, ["Magic 7"]);

    const missingTimberfall = getMissingQuestRequirements(
      QUEST_DEFS.timberfall_lumber_run,
      snap.player.skills
    );
    assert.deepEqual(missingTimberfall, ["Woodcutting 15"]);

    const missingSaltmere = getMissingQuestRequirements(
      QUEST_DEFS.saltmere_tide,
      snap.player.skills
    );
    assert.deepEqual(missingSaltmere, ["Fishing 20", "Cooking 20"]);

    const missingRedwatch = getMissingQuestRequirements(
      QUEST_DEFS.redwatch_steel_requisition,
      snap.player.skills
    );
    assert.deepEqual(missingRedwatch, ["Mining 30", "Smithing 30"]);
  });
});
