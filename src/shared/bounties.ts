import { NPC_DEFS } from "./npcs.ts";
import type { ActiveBounty, NpcKind } from "./types.ts";

export interface BountyCandidate {
  readonly kind: NpcKind;
  readonly regionHint: string;
  readonly minKills: number;
  readonly maxKills: number;
  readonly baseCoins: number;
  readonly baseXp: number;
  readonly tier: 1 | 2 | 3 | 4;
}

export const BOUNTY_POOL: readonly BountyCandidate[] = [
  // Tier 1 — Novice (Combat 3+)
  { kind: "field_mouse", regionHint: "Wayward Farms", minKills: 5, maxKills: 7, baseCoins: 45, baseXp: 65, tier: 1 },
  { kind: "barn_fox", regionHint: "Wayward Farms", minKills: 4, maxKills: 6, baseCoins: 55, baseXp: 80, tier: 1 },
  { kind: "crab", regionHint: "Royal Port / Riverlands", minKills: 4, maxKills: 6, baseCoins: 50, baseXp: 75, tier: 1 },
  { kind: "goblin", regionHint: "Monster Forest", minKills: 4, maxKills: 6, baseCoins: 65, baseXp: 95, tier: 1 },
  { kind: "mud_slime", regionHint: "Riverlands", minKills: 4, maxKills: 6, baseCoins: 70, baseXp: 105, tier: 1 },
  { kind: "dock_smuggler", regionHint: "Royal Port", minKills: 4, maxKills: 6, baseCoins: 80, baseXp: 120, tier: 1 },

  // Tier 2 — Veteran (Combat 10+)
  { kind: "briar_archer", regionHint: "Monster Forest", minKills: 5, maxKills: 7, baseCoins: 125, baseXp: 170, tier: 2 },
  { kind: "ruin_cultist", regionHint: "Outer Ruins", minKills: 4, maxKills: 6, baseCoins: 130, baseXp: 180, tier: 2 },
  { kind: "skeleton", regionHint: "Deep Monster Forest", minKills: 5, maxKills: 7, baseCoins: 135, baseXp: 185, tier: 2 },
  { kind: "bone_archer", regionHint: "Outer Ruins", minKills: 4, maxKills: 6, baseCoins: 145, baseXp: 200, tier: 2 },
  { kind: "bandit", regionHint: "Monster Forest", minKills: 4, maxKills: 6, baseCoins: 150, baseXp: 210, tier: 2 },
  { kind: "mine_crawler", regionHint: "Mine Cave", minKills: 4, maxKills: 6, baseCoins: 165, baseXp: 225, tier: 2 },
  { kind: "cracked_sentinel", regionHint: "Outer Ruins", minKills: 4, maxKills: 5, baseCoins: 175, baseXp: 240, tier: 2 },
  { kind: "dark_wizard", regionHint: "Deep Monster Forest", minKills: 4, maxKills: 5, baseCoins: 180, baseXp: 250, tier: 2 },
  { kind: "swamp_leech", regionHint: "Riverlands", minKills: 4, maxKills: 6, baseCoins: 190, baseXp: 265, tier: 2 },

  // Tier 3 — Champion & Bosses (Combat 18+)
  { kind: "bear", regionHint: "Deep Monster Forest", minKills: 4, maxKills: 5, baseCoins: 260, baseXp: 340, tier: 3 },
  { kind: "ruin_wraith", regionHint: "Fallen Cloister", minKills: 4, maxKills: 6, baseCoins: 270, baseXp: 360, tier: 3 },
  { kind: "ironback_troll", regionHint: "Deep Monster Forest", minKills: 4, maxKills: 5, baseCoins: 290, baseXp: 380, tier: 3 },
  { kind: "crypt_knight", regionHint: "Fallen Cloister", minKills: 3, maxKills: 5, baseCoins: 310, baseXp: 410, tier: 3 },
  { kind: "hill_giant", regionHint: "Deep Monster Forest", minKills: 3, maxKills: 5, baseCoins: 320, baseXp: 420, tier: 3 },
  { kind: "grimfang_alpha", regionHint: "Deep Monster Forest (Boss)", minKills: 1, maxKills: 1, baseCoins: 400, baseXp: 520, tier: 3 },
  { kind: "obsidian_colossus", regionHint: "Deep Mine Cave (Boss)", minKills: 1, maxKills: 1, baseCoins: 460, baseXp: 600, tier: 3 },

  // Tier 4 — Blightspire Elite & Sovereign Boss (Combat 30+)
  { kind: "ash_warlock", regionHint: "Fallen Cloister", minKills: 4, maxKills: 5, baseCoins: 480, baseXp: 640, tier: 4 },
  { kind: "dread_warden", regionHint: "Blightspire Sanctum", minKills: 3, maxKills: 5, baseCoins: 540, baseXp: 720, tier: 4 },
  { kind: "rune_golem", regionHint: "Blightspire Sanctum", minKills: 3, maxKills: 4, baseCoins: 600, baseXp: 800, tier: 4 },
  { kind: "blight_reaver", regionHint: "Blightspire Sanctum", minKills: 3, maxKills: 4, baseCoins: 660, baseXp: 880, tier: 4 },
  { kind: "malakor_the_undying", regionHint: "Blightspire Sanctum (Boss)", minKills: 1, maxKills: 1, baseCoins: 900, baseXp: 1200, tier: 4 }
];

/**
 * Generates a level-appropriate repeatable bounty contract with streak bonus scaling.
 *
 * :param combatLevel: Player's current combat level.
 * :param streak: Current consecutive bounty streak.
 * :param rng: Random number generator returning [0, 1).
 * :return: Newly assigned ActiveBounty contract.
 */
export function rollBountyContract(
  combatLevel: number,
  streak: number,
  rng: () => number = Math.random
): ActiveBounty {
  const maxTier: 1 | 2 | 3 | 4 =
    combatLevel >= 30 ? 4 : combatLevel >= 18 ? 3 : combatLevel >= 10 ? 2 : 1;
  const eligible = BOUNTY_POOL.filter((c) => c.tier <= maxTier);
  // Bias slightly toward the highest unlocked tier for better progression feel.
  const topTier = eligible.filter((c) => c.tier === maxTier);
  const pickPool = topTier.length > 0 && rng() < 0.65 ? topTier : eligible;
  const chosen = pickPool[Math.floor(rng() * pickPool.length)] ?? BOUNTY_POOL[0];

  const killSpan = chosen.maxKills - chosen.minKills + 1;
  const required = chosen.minKills + Math.floor(rng() * killSpan);
  const streakMultiplier = 1 + Math.min(1.0, Math.max(0, streak) * 0.1);
  const coinReward = Math.round(chosen.baseCoins * streakMultiplier);
  const xpReward = Math.round(chosen.baseXp * (1 + Math.min(0.5, Math.max(0, streak) * 0.05)));

  return {
    targetKind: chosen.kind,
    targetName: NPC_DEFS[chosen.kind].name,
    regionHint: chosen.regionHint,
    required,
    killed: 0,
    coinReward,
    xpReward,
    tier: chosen.tier
  };
}
