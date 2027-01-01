# Banereach — Session Summary

> **Setting**: The Kingdom of Banereach (risk, peril, and adventure across towns, cities, villages, and untamed wilderness)

> **Live Client (GitHub Pages)**: `https://jmbui.github.io/medieval_adventure/`  
> **Repository**: `https://github.com/jmbui/medieval_adventure`  
> **Stack**: TypeScript + Vite 6 + Three.js + zero-dependency Node.js RFC 6455 WebSocket server  
> **Default World Seed**: `2032` (`10 × 10` chunks, `400 × 400` tiles, `3 × 3` streamed)  
> **Run Tests**: `npm test` (`96` tests, `25` suites passing)  
> **Build & Type Check**: `npm run build` (`tsc --noEmit && vite build` — `0` errors, `851.24 kB` JS)

---

## 1. Architecture & Hosting

| Layer | Directory / Service | Responsibility |
| :--- | :--- | :--- |
| **Shared** | `src/shared/` | Pure types, data tables, recipes, shops, combat-level & threat-color math, pathfinding, magic/regen formulas, and command/event protocol (zero DOM / Three.js imports). |
| **Simulation** | `src/sim/` | Authoritative `600 ms` tick loop (`GameSimulation`), `10 × 10` world map (`worldMap.ts`), and `3 × 3` lazy chunk streaming (`worldStream.ts`). |
| **Transport** | `src/transport/` | `IGameTransport` with `LocalTransport(seed, openWorld)` (default solo/offline) and `WebSocketTransport(url, name)` (when `?server=` or `VITE_WS_URL` is set). |
| **Server** | `server/` | Zero-dependency Node.js RFC 6455 WebSocket server (`index.ts`), single shared authoritative `GameSimulation`, atomic JSON player persistence (`store.ts`), and `scrypt` username/password auth + sessions (`auth.ts`, guest play, duplicate-login rejection). |
| **Client** | `src/client/` | Three.js renderer (material pooling, ACES tone mapping, thin auto-connecting walls, per-tile oak/flagstone floors, multi-story facades & castle turrets, Phases A–D procedural animations & FX trails, overhead quest-giver markers, remote player rigs & nameplates), circular 2D minimap with online count badge, login/guest modal & logout overlay, 7-tab HUD with channel-filtered chat bar, NPC dialogue popup, reusable Shop UI, Player-to-Player Trade UI, and `localStorage` persistence. |
| **Deployment** | `.github/workflows/deploy.yml` | Automated GitHub Pages CI/CD (`base: "./"` in `vite.config.ts`). Runs `npm ci` → `npm test` → `npm run build` → deploys `dist/` on every push to `main`. |
| **Tests** | `tests/` | Zero-dependency `node:test` + `node:assert/strict` suites (`96` passing tests across `25` suites). |

### Multiplayer Connection Flow
- **Solo (default)**: Open `https://jmbui.github.io/medieval_adventure/` (`localStorage` saves).
- **Local / Wi-Fi**: Run `npm run server` + `npm run dev -- --host` and connect via `?server=ws://<HOST>:8080&name=<Name>`.
- **Internet**: Run `npm run server` + `cloudflared tunnel --url http://localhost:8080`, then share `https://jmbui.github.io/medieval_adventure/?server=wss://<TUNNEL_URL>&name=<Name>`.

---

## 2. Implemented Features Summary

### Skills, Gear & Combat
- **15 Skills**: Attack, Strength, Defence, Ranged, Magic (Mana + 4 elemental runes, 16 Strike/Bolt spells + Home Teleport, Rune Pouch, unlocked via Mage Alaric), Hitpoints, Woodcutting, Firemaking, Mining, Smithing, Crafting (incl. pottery), Fletching, Fishing, Cooking, Prayer.
- **Equipment (`118` combat/tool items, `72` forging recipes)**: 6 metal tiers (`copper` → `mithril`) × 6 wood tiers (`pine` → `yew`), including **maces** (1H, `+15%` Str, `85%` Atk, `+1` Def, forgeable for `2` bars, custom SVG icon & forward-facing 3D flanged mesh) and **4 one-handed wands** (`apprentice_wand`, `oak_wand`, `willow_wand`, `arcane_wand` with star-tipped SVG icon).
- **Tool Belt (`9` slots)**: `wood_axe`, `pickaxe`, `tinderbox`, `fishing_rod`, `knife`, `needle`, `chisel`, `rune_pouch`, `coin_pouch`.
- **Player Combat Level, Threat Colors & Hit-Splats**:
  - `computeCombatLevel(skills)` (OSRS formula, starts at Lvl `3`), shown in the **Skills** header (`Cmb X • Total Y`).
  - `getThreatColor(playerCmb, enemyCmb)` color-codes enemy `(Lvl X)` hover tooltips and 2D minimap dots (`#22d645` trivial → `#ffd93b` equal → `#ff2c2c` deadly).
  - **Floating combat hit-splats** color-coded by `HitStyle`: dark red melee (`#8b1111`), green ranged (`#1e7e34`), blue magic (`#1958b8`), and slate gray `0` miss/block (`#5c6773`).
- **Flour Baking Recipes (`BAKING_RECIPES`)**: Connects the Local Farm's Grain Mill (`wheat` → `flour`) to Cooking & Pottery: `bread`, `meat_pasty`, `fish_pie`, `hearty_pie`, `lobster_pie` (pie recipes return their empty `pie_dish` when eaten).
- **Level-Scaled Regen (Option A)**: HP $\max(4, \operatorname{round}(20 - L_{\text{HP}}/7))$ ticks (out of combat); Mana $\max(3, \operatorname{round}(12 - L_{\text{Magic}}/12))$ ticks (continuous once unlocked).

### Currency, Storage, Shops & HUD
- **Coins & Coin Pouch**: Auto-collecting single currency (`coins`), top-right `X gp` pill, `store_coins` / `withdraw_coins`.
- **Personal Chest (`16` slots/chest)** at Starter Town shed, expandable for `50 × chestCount gp`.
- **Bank Vault (`120` slots)** at Starter Town Bank Hall & Capital City Grand Bank, unlockable for `100 gp`.
- **Reusable Shop UI** (`src/shared/shops.ts`): `7` active shops — **Mara's General Store** (Starter Town) plus `6` Capital City specialty shops (**Arcane Emporium**, **Royal Armor Shop**, **Bastion Shield Shop**, **Ironbark Axe Shop**, **Archer's Hut**, **Crown Blade Shop**). Supports `buy_item` / `sell_item`, `Shift`-click `×5`, and Bag left-click to sell. Centered in the viewport (`z-index: 40`) above the minimap.
- **2D Minimap** (`src/client/minimap.ts`): Circular `61 × 61`-tile `<canvas>` with terrain/structures, gold NPC dots, threat-colored creature dots, cyan remote player dots, live region label, and click-to-walk.
- **Player Name & Chat Bar**: Set/persist name in **Menu** (`set_name` updates live remote nameplates) and chat in the Game Log footer (`chat_say`). Keyboard camera controls pause while typing in inputs.

### World Regions (`10 × 10` Chunks, `seed = 2032`)
| Region | Chunks `(cx, cz)` | Key Features |
| :--- | :--- | :--- |
| **Starter Town** | `(7, 8)` (spawn `(298, 340)`) | 8 standalone buildings with auto-hiding pitched roofs & hanging doorway lanterns, 4 street lanterns, Town Well (softens clay), Campfire, Altar, **10 NPCs**, General Store, Bank Hall, Smithy, Fisher's Hut, Potter's/Storage Shed, 3 cottages. Roads start cleanly outside town. |
| **Local Farm** | `(7..8, 5..6)` | Rotating-sail **Grain Mill** (`wheat` → `flour`, `+5` Cooking XP), auto-connected fenced **Wheat Field**, fenced **Chicken Coop** (`6` chickens), fenced **Cow Pasture** (`6` cows). |
| **Monster Forest** | `(0..3, 2..9)` | Tiered dense woods (`pine` → `yew`) with winding trails and escalating creatures. |
| **Mine Cave** | `(1..2, 4..5)` | Walled cavern inside the Monster Forest with guide lanterns, tiered ores (`copper`/`tin`/`iron`/`coal` → `silver`/`gold`/`mithril`), spiders, skeletons, and rock golems. |
| **Capital City** | `(3..5, 1..2)` | Walled stone grid with **Royal Square** (fountain/well), **Grand Bank** (2 booths), **The Golden Flagon Tavern** (usable kitchen `campfire` + `well`), **Blacksmith's Shop** (`furnace` + `anvil`), **Pottery Building** (`potter_wheel` + `well`), `5` NPC houses, and all `6` specialty shops (`rune_magic_shop`, `armor_shop`, `shield_shop`, `axe_shop`, `archers_hut`, `sword_shop`). |
| **King's Castle** | `(4..5, 0)` | Walled keep with Throne Hall (**King Aldric**, royal altar, guards), Guardhouse (`chest`, `guard`), and Noble Quarters (`citizen`). |
| **Royal Port & Sea** | `(6..8, 2)`, `(7..9, 0..3)` | Harbor Warehouse (auto-hiding slate roof, `chest`), quay `campfire`, **Captain Corvus** (`sailor`), **Angler Tomas** (`fisher`), extended pier (`gx: 278..356`) bridging across the river estuary into deep water with fishing spots (`shrimp` → `shark`), and `2` bobbing moored Royal Merchant Ships. |

### Enemy Roster (`16` Total)
`Chicken (1)`, `Cow (2)`, `River crab (2)`, `Giant rat (3)`, `Imp (3)`, `Wild boar (4)`, `Goblin (5)`, `Street thug (6)`, `Forest wolf (8)`, `Giant spider (10)`, `Skeleton (12)`, `Bandit (15)`, `Rock golem (18)`, `Dark wizard (20)`, `Grizzly bear (22)`, `Hill giant (28)`.

### Graphics & Performance Polish
- **Terrain material & geometry pooling** (`~14,400` per-tile materials → `~9` shared materials via `terrainMaterialCache` + `sharedTileGeo`).
- **ACES Filmic tone mapping** (`toneMappingExposure = 1.08`).
- **Auto-connecting fences** along N/S/E/W edges and corners.
- **Rotating Grain Mill sails**, **idle breathing bob**, and **smooth remote player interpolation**.

---

## 3. Phase 4 Progress (In Progress)
- **Playable Quest System (`src/shared/quests.ts`)**: All `7` quests spanning Starter Town (**The Campfire Feast**, **Forging Bronze**), Royal Port (**Royal Port Charter**), Capital City (**Awakening the Amulet**, **Echoes of Mithril**), and King's Castle (**The Missing Grimoire**, **Crown's Bounty**), with enforced `minSkills`, `recommendedCombat`, guaranteed `royal_grimoire` drop from Dark wizards, progressive **Quests** tab (difficulty in parentheses; details hidden until started; objectives & reward cleared on completion), and bobbing overhead `!` / `?` quest-giver markers in `src/client/renderer.ts`.
- **Interactive NPC Dialogue Window**: Centered medieval dialogue popup with player response buttons (`Accept Quest`, `Not right now`, `Complete Quest`, `Browse shop`, `Tell me more`, `Goodbye`) wired via `dialogue_choice` / `close_dialogue` commands.
- **Magic Rework**: Magic now starts **unlocked** with `10` of each elemental rune inside the attached Rune Pouch; **Mage Alaric** moved from Starter Town to the **Capital City Arcane Emporium** (`cx: 3, cz: 1`) and grants a one-time bundle (`20/20/15/15` runes + `wooden_staff`) guarded by `claimedMagePack`.
- **Bank Vault Basement Stairs Fix**: Removed stray `town_wall` tiles blocking `stairs_up` in both **Starter Town Bank Vault Basement** (`312, 327`) and **Grand Bank Vault Basement** (`163, 47`), added flat stone flooring to the Starter Town basement, and added an end-to-end round-trip regression test.
- **Multiplayer Social Features**: Added `src/shared/social.ts` (`/who`, `/w`, `/whisper`, `/msg`, `/tell` with quoted multi-word names), private server events, clickable `X online` badge on the minimap, and **All | Game | Chat** log channel filter pills with unread counter (`channel?: "game" | "chat"`).
- **Player-to-Player Trading**: Implemented authoritative two-party trading on the shared WebSocket server (`/trade <name>`, `trade_request`, `trade_add_item`, `trade_remove_item`, `trade_set_coins`, `trade_accept`, `trade_cancel`), anti-scam acceptance reset on edits, atomic item/coin verification & bag-space swap, disconnect cleanup, and centered `.hud-trade` window (`z-index: 46`).
- **HUD Polish**: Updated the **Cooking** skill icon to a cast-iron pot with steam over crossed logs and flames.

### Remaining Phase 4 Items
1. **Production Server Deployment**: Configure `ALLOWED_ORIGIN=https://jmbui.github.io` with TLS (`wss://`) and automated backups for `data/accounts.json` and `data/players.json`.
