# Banereach — Session Summary

> **Setting**: The Kingdom of Banereach (risk, peril, and adventure across towns, cities, villages, ruins, and untamed wilderness)

> **Live Client (GitHub Pages)**: `https://jmbui.github.io/medieval_adventure/`  
> **Repository**: `https://github.com/jmbui/medieval_adventure`  
> **Stack**: TypeScript + Vite 6 + Three.js + zero-dependency Node.js RFC 6455 WebSocket server  
> **Default World Seed**: `2032` (`10 × 10` chunks, `400 × 400` tiles, `3 × 3` streamed)  
> **Run Tests**: `npm test` (`112` tests, `26` suites passing)  
> **Build & Type Check**: `npm run build` (`tsc --noEmit && vite build` — `0` errors; `index` `451.95 kB` + `three` `488.65 kB` split bundles)

---

## 1. Architecture & Hosting

| Layer | Directory / Service | Responsibility |
| :--- | :--- | :--- |
| **Shared** | `src/shared/` | Pure types, data tables, recipes, shops, quests, bounties (`bounties.ts`), social commands & color tags (`social.ts`), combat-level & threat-color math, **A\* pathfinding** (`pathfinding.ts`), magic/regen formulas, and command/event protocol (zero DOM / Three.js imports). |
| **Simulation** | `src/sim/` | Authoritative `600 ms` tick loop (`GameSimulation`), `10 × 10` world map (`worldMap.ts`), and `3 × 3` lazy chunk streaming (`worldStream.ts`). |
| **Transport** | `src/transport/` | `IGameTransport` with `LocalTransport(seed, openWorld)` (default solo/offline) and `WebSocketTransport(url, name)` (when `?server=` or `VITE_WS_URL` is set). |
| **Server** | `server/` | Zero-dependency Node.js RFC 6455 WebSocket server (`index.ts`), single shared authoritative `GameSimulation`, atomic JSON player persistence (`store.ts`), and `scrypt` username/password auth + sessions (`auth.ts`, guest play, duplicate-login rejection). |
| **Client** | `src/client/` | Three.js renderer (continuous height-blended terrain, convexity-smoothed sandy shorelines, vertex-shared water quads, crossed 5-blade instanced grass tufts, ACES tone mapping, auto-connecting walls, multi-story facades, organic players/NPCs, distinct silhouettes for `36` creatures & `3` bosses, overhead quest-giver markers, zoom-scaled cream chat bubbles), circular 2D minimap with online count badge, login/guest modal with custom Banereach logo, 8-tab HUD (incl. **Social** tab), right-click player context menu, channel-filtered chat bar, NPC dialogue popup, reusable Shop UI, Player-to-Player Trade UI, and `localStorage` persistence. |
| **Deployment** | `.github/workflows/deploy.yml` | Automated GitHub Pages CI/CD (`base: "./"` in `vite.config.ts`). Runs `npm ci` → `npm test` → `npm run build` → deploys `dist/` on every push to `main`. |
| **Tests** | `tests/` | Zero-dependency `node:test` + `node:assert/strict` suites (`112` passing tests across `26` suites). |

### Multiplayer Connection Flow
- **Solo (default)**: Open `https://jmbui.github.io/medieval_adventure/` (`localStorage` saves).
- **Local / Wi-Fi**: Run `npm run server` + `npm run dev -- --host` and connect via `?server=ws://<HOST>:8080&name=<Name>`.
- **Internet**: Run `npm run server` + `cloudflared tunnel --url http://localhost:8080`, then share `https://jmbui.github.io/medieval_adventure/?server=wss://<TUNNEL_URL>&name=<Name>`.

---

## 2. World Map (`10 × 10` Chunks, `400 × 400` Tiles, `seed = 2032`)

| Region | Chunks `(cx, cz)` | Key Features |
| :--- | :--- | :--- |
| **Millerton** *(Starter Village)* | `(7..8, 7..8)` (spawn `(298, 340)`) | 8 standalone buildings, **Bank Vault Basement** with round-trip stairs, Town Well, Campfire, Altar, General Store, Smithy, Fisher's Hut, Potter's/Storage Shed, and starter quests. |
| **Wayward Farms** | `(7..8, 5..6)` | Cleaned up along straight central north–south avenue (`gx: 315..317`): **Grain Mill** & fenced **Wheat Field** on the west; **Cow Pasture** & **Chicken Coop** on the east. |
| **Highplane** *(Main City)* | `(3..5, 1..2)` | Ashlar `town_wall` (`gx: 128..230, gz: 48..112`) with 4 open 7-tile gates, **shared north wall with King's Castle** (`gz = 48`), **Grand Bank & Vault Basement** (`gx: 162..174, gz: 54..62` & `65..72`), **decorated Royal Promenade** (crimson carpet, armor stands, guards, lanterns, cherry trees) leading to the **centered Royal Square Market**, 6 specialty shops (incl. **Arcane Emporium** w/ Mage Alaric), Tavern, Blacksmith, and Pottery. |
| **King's Castle** | `(4..5, 0)` | Ashlar perimeter wall touching Highplane at `gz = 48`, 2-story keep with Royal Library (**Archivist Elara**), Great Hall, Royal Kitchen, and Throne Room (**King Aldric**). |
| **Royal Port & Northern Sea** | `(6, 2)`, `(7..9, 0..3)` | Harbor Warehouse, quay campfire, **Captain Corvus**, **Angler Tomas**, extended pier with fishing spots, and 2 moored Royal Merchant Ships. |
| **Redwatch** *(City)* | `(4..5, 8..9)` | Fortified southern garrison city with ashlar `town_wall` (`gx: 166..232, gz: 324..388`), open N/E/W gates, **Redwatch Bank & Vault Basement** (`stairs_down` `(186, 334)` ↔ `stairs_up` `(177, 353)`), **Garrison Barracks**, **The Iron Anchor Tavern**, **Foundry & Armory**, and central market square. |
| **Willowford** *(Town)* | `(5, 3..4)` | Riverlands crossroads town with **Willowford Inn**, **General Trader**, small chapel (`altar` + priest), central well, market stalls, campfire, chest, and guard post. |
| **Timberfall** *(Town)* | `(2..3, 6..7)` | Palisaded `timber_wall` frontier town (`gx: 92..148, gz: 252..308`) south of the Mine Cave with **Sawmill / Lumber Yard**, **Outpost Smithy**, **Ranger's Lodge**, trader cottage, and well. |
| **Saltmere** *(Village)* | `(9, 4..5)` | Quiet eastern coastal fishing hamlet east of Wayward Farms with thatched cottages, shopkeeper, fisher, storage chest, well, and campfire. |
| **Blightspire Ruins** *(Lv 10–50)* | `(0..2, 0..1)` | 3-tier ruined citadel NW of Highplane linked by a westbound causeway: **Outer Ruins** (`cx: 2`, Lv `12–18`), **Fallen Cloister** (`cx: 1`, Lv `22–32`), and **Blightspire Sanctum** (`cx: 0`, Lv `38–50` incl. corrupted altar & boss **Malakor the Undying**). |
| **Monster Forest & Mine Cave** | `(0..3, 2..9)`, `(1..2, 4..5)` | Tiered dense woods (`pine` → `yew`) with winding trails, walled cavern with tiered ores, lanterns, and deep boss arenas for **Grimfang Alpha** (`0, 6`) and **Obsidian Colossus** (`1, 5`). |

---

## 3. Core Systems & Completed Phases

### Gameplay, Combat & Progression
- **15 Skills & Combat Level**: OSRS combat-level formula, threat-colored tooltips/minimap dots, style-colored hit-splats, and **Defence XP awarded on every damaging hit** (`dmg × 1`) in addition to taking melee damage (`dmg × 2`), bounties, and quests.
- **118 Equipment Items & 72 Forging Recipes**: 6 metal × 6 wood tiers (incl. maces and 4 wands), 9-slot Tool Belt, flour baking recipes, and pottery.
- **36 Creatures & 3 Repeatable Bosses** (`Lv 1–50`): Original 16 creatures, 8 area-specific mobs (`Lv 3–25`: `field_mouse`, `barn_fox`, `mud_slime`, `dock_smuggler`, `briar_archer`, `mine_crawler`, `swamp_leech`, `ironback_troll`), 9 ruin monsters (`Lv 12–47`: `ruin_cultist`, `bone_archer`, `cracked_sentinel`, `ruin_wraith`, `crypt_knight`, `ash_warlock`, `dread_warden`, `rune_golem`, `blight_reaver`), and 3 repeatable bosses (`grimfang_alpha` Lv 32, `obsidian_colossus` Lv 35, `malakor_the_undying` Lv 50).
- **7 Playable Quests & Tier 1–4 Bounty Contracts**: Interactive NPC dialogue popup, progressive Quest Log tab, overhead `!` / `?` quest-giver markers, and Guard bounty officers with streak bonuses (`+10%` coins per streak up to `+100%`; Tier 4 unlocked at Cmb `30+`).
- **Magic Unlocked at Spawn**: Starts with `10` of each elemental rune in the Rune Pouch; **Mage Alaric** resides in Highplane's Arcane Emporium.
- **Inventory Stacking Fix**: Non-stackable items occupy one slot each in `addItemToInventory()` and quest reward loops.

### Navigation, Graphics & Social Polish
- **A\* Pathfinding (`src/shared/pathfinding.ts`)**: Upgraded from BFS (`maxVisited = 2000`) to A\* with a binary min-heap, admissible octile heuristic, diagonal corner-cutting prevention, and `maxVisited = 8000` for seamless minimap-range and long-distance clicks.
- **Visual Overhaul & Shoreline Polish**: Continuous height-blended terrain, convexity-smoothed sandy shorelines (`getShorelineOffset` + 3-tier slope), vertex-shared water quad expansion (zero overlap), crossed 5-blade instanced grass tufts (`createGrassTuftGeometry`), organic players/NPCs, distinct silhouettes for all 36 creatures/bosses, and upgraded food SVG icons.
- **Social Polish & Multiplayer Trading**: Authoritative player-to-player trading (`/trade`, right-click context menu), **Social** HUD tab with persisted **Friends** / **Ignore** lists (mutual exclusion + server-side ignore filtering), zoom-scaled cream **overhead chat bubbles**, secret chat color tags (`@red@`, `@grn@`, `@blu@`), `/who`, whispers (`/w`), and **All | Game | Chat** log filter pills with unread badge.

---

## 4. Remaining Roadmap
1. **Production Server Deployment** *(last Phase 4 item)*: Host `server/index.ts` behind TLS (`wss://`), set `ALLOWED_ORIGIN=https://jmbui.github.io`, add per-socket rate limiting, and configure automated backups for `data/accounts.json` and `data/players.json`.
2. **Mobile / Touch Controls**: Touch camera orbit, pinch zoom, and long-press context menu.
3. **Expansion Quests & Shops**: Add dedicated regional quests and shop inventories for **Redwatch**, **Willowford**, **Timberfall**, **Saltmere**, and **Blightspire Ruins**.
4. **Audio (Deferred)**: Web Audio SFX (`src/client/audio.ts`) intentionally held for a later phase.
5. **World Map Visual Refresh**: Regenerate `world_map.svg.png` and `world_map.md` to illustrate the expanded Banereach settlements and ruins.
