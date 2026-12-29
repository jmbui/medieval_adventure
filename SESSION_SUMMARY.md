# OSRS Browser RPG — Session Summary

> **Live Client (GitHub Pages)**: `https://jmbui.github.io/medieval_adventure/`  
> **Repository**: `https://github.com/jmbui/medieval_adventure`  
> **Stack**: TypeScript + Vite 6 + Three.js + zero-dependency Node.js RFC 6455 WebSocket server  
> **Default World Seed**: `2032` (`10 × 10` chunks, `400 × 400` tiles, `3 × 3` streamed)  
> **Run Tests**: `npm test` (`80` tests, `21` suites passing)  
> **Build & Type Check**: `npm run build` (`tsc --noEmit && vite build` — `0` errors, `817.02 kB` JS)

---

## 1. Architecture & Hosting

| Layer | Directory / Service | Responsibility |
| :--- | :--- | :--- |
| **Shared** | `src/shared/` | Pure types, data tables, recipes, shops, combat-level & threat-color math, pathfinding, magic/regen formulas, and command/event protocol (zero DOM / Three.js imports). |
| **Simulation** | `src/sim/` | Authoritative `600 ms` tick loop (`GameSimulation`), `10 × 10` world map (`worldMap.ts`), and `3 × 3` lazy chunk streaming (`worldStream.ts`). |
| **Transport** | `src/transport/` | `IGameTransport` with `LocalTransport(seed, openWorld)` (default solo/offline) and `WebSocketTransport(url, name)` (when `?server=` or `VITE_WS_URL` is set). |
| **Server** | `server/` | Zero-dependency Node.js RFC 6455 WebSocket server (`index.ts`), single shared authoritative `GameSimulation`, atomic JSON player persistence (`store.ts`), and `scrypt` username/password auth + sessions (`auth.ts`, guest play, duplicate-login rejection). |
| **Client** | `src/client/` | Three.js renderer (material pooling, ACES tone mapping, thin auto-connecting walls, per-tile oak/flagstone floors, multi-story facades & castle turrets, Phases A–D procedural animations & FX trails, remote player rigs & nameplates), circular 2D minimap, login/guest modal & logout overlay, 6-tab HUD with chat bar, reusable Shop UI, and `localStorage` persistence. |
| **Deployment** | `.github/workflows/deploy.yml` | Automated GitHub Pages CI/CD (`base: "./"` in `vite.config.ts`). Runs `npm ci` → `npm test` → `npm run build` → deploys `dist/` on every push to `main`. |
| **Tests** | `tests/` | Zero-dependency `node:test` + `node:assert/strict` suites (`80` passing tests across `21` suites). |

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

## 3. Phase 3 Complete — Next Steps
Phase 3 (**Shared Multiplayer, Auth, World Polish, Castle Rework & Animations**) is complete:
- **Shared Authoritative World & Persistence**: Single shared `GameSimulation` in `server/index.ts`, `PlayerStore` (`data/players.json`, atomic temp-file writes), auto-save every 20 ticks + logout/shutdown.
- **Auth & Sessions**: `AuthStore` (`data/accounts.json`, `crypto.scryptSync` + `timingSafeEqual`, 7-day tokens, rate limiting), duplicate-login rejection (`409` / `auth_error`), guest play option, login modal (`src/client/auth.ts`), and **Log Out** flow (removed `reset_player`).
- **Jewelry Enchantment & Dialogue Hooks**: Added `enchant_sapphire` (`amulet_of_magic`), `enchant_emerald` (`amulet_of_defence`), and `enchant_ruby` (`amulet_of_strength`); added quest-hook dialogue for **King Aldric**, **Captain Corvus**, **Barkeep Maren**, **Archmage Vaelen**, and **Archivist Elara**.
- **World & Building Polish**: Flat uniform elevation for towns/cities/castle/port quay; thin auto-connecting walls; per-tile oak/flagstone interior floors; **2-story** facades (both Banks, Tavern, Arcane Emporium, Harbor Warehouse) and **3-story crenellated King's Castle** with corner turrets; **Bank Vault Basements** in both banks; props (`rail_track`, `mine_cart`, `hay_bale`, `crate`, `barrel`, `market_stall`, `range`, `cupboard`, `shelf`, `bookshelf`, `chair`, `throne`, `dining_table`, `armor_stand`, `carpet`, `stairs_up`/`stairs_down`).
- **Grand Two-Floor King's Castle**: Floor 1 features the **Royal Library** (**Archivist Elara**), Great Hall continuous banquet table w/ chairs, compact **Royal Kitchen** (twin ranges, cupboards, shelves, prep tables), Knight's Armor Hall, and royal carpet; Floor 2 houses the formal **Royal Throne**, **King Aldric**, and guards.
- **Procedural Animations (Phases A–D)**: Articulated leg/arm pivots with damped walk/idle blending (local & remote players), walk-end slide fix, Magic invocation & station poses, hit recoil, NPC death collapse, weapon/tool swing arc trail, and Magic cast glow ring.

### Recommended Next Steps (Phase 4)
1. **Playable Quest System**: Turn dialogue hooks from **Archivist Elara**, **King Aldric**, and **Captain Corvus** into tracked quests with rewards.
2. **Multiplayer Social Features**: Direct whisper/PMs, online player count indicator, and optional player-to-player trading.
3. **Production Server Deployment**: Configure `ALLOWED_ORIGIN=https://jmbui.github.io` with TLS (`wss://`) and automated backups for `data/accounts.json` and `data/players.json`.
