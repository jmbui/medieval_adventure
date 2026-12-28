# OSRS Browser RPG — Session Summary

> **Stack**: TypeScript + Vite + Three.js (single-player first; decoupled `src/shared/` + `src/sim/` core ready for a future WebSocket/Node.js server).  
> **Project Path**: `/Users/justin/Documents/OSRS Clone`  
> **Default World Seed**: `2032` (`10 × 10` chunks, `400 × 400` tiles, `3 × 3` streaming)  
> **Run Dev Server**: `npm run dev`  
> **Run Tests**: `npm test` (`node --test tests/*.test.ts` — `66` tests, `18` suites passing)  
> **Build & Type Check**: `npm run build` (`tsc --noEmit && vite build` — passing, `0` errors, `728.45 kB` JS)

---

## 1. Architecture Overview

| Layer | Directory | Responsibility |
| :--- | :--- | :--- |
| **Shared** | `src/shared/` | Pure types, data tables, recipes, shops, pathfinding, magic/regen formulas, and command/event protocol (zero DOM / Three.js imports). |
| **Simulation** | `src/sim/` | Authoritative `600 ms` tick loop (`GameSimulation`), `10 × 10` world map (`worldMap.ts`), `3 × 3` lazy chunk streaming (`worldStream.ts`), NPC AI, gathering, crafting, fires, prayers, magic, mana, currency, shops, storage, and combat. |
| **Transport** | `src/transport/` | `IGameTransport` interface and `LocalTransport(seed, openWorld)` wrapper (swappable for WebSockets later). |
| **Client** | `src/client/` | Three.js low-poly renderer with auto-hiding building roofs & hanging doorway lanterns, circular 2D minimap, 6-tab HUD, reusable Shop UI, dynamic SVG item/skill icons, spell projectile VFX, and `localStorage` / JSON save persistence. |
| **Tests** | `tests/` | Zero-dependency unit tests using Node `node:test` + `node:assert/strict` running `.ts` natively. |

### Key New & Updated Phase 2 Files
- [worldMap.ts](file:///Users/justin/Documents/OSRS%20Clone/src/sim/worldMap.ts) — Deterministic `10 × 10` chunk generator (`400 × 400` tiles), organic curving roads (starting outside Starter Town), river flowing into the **Northern Sea** estuary, **Royal Port** pier, **Starter Town** (8 standalone buildings, roofs, 10 NPCs, Town Well), **Local Farm**, **Monster Forest**, and **Mine Cave**.
- [worldStream.ts](file:///Users/justin/Documents/OSRS%20Clone/src/sim/worldStream.ts) — Lazy chunk cache and sliding `3 × 3` active neighborhood preserving mutated chunk state across chunk swaps.
- [shops.ts](file:///Users/justin/Documents/OSRS%20Clone/src/shared/shops.ts) — Reusable `SHOPS` catalog (`general_store` / **Mara's General Store**) and `getItemSellValue()` helper shared by all current and future shops.
- [minimap.ts](file:///Users/justin/Documents/OSRS%20Clone/src/client/minimap.ts) — Circular `61 × 61`-tile 2D `<canvas>` minimap with terrain/wall/object colors, gold NPC & red creature dots, live region label, and click-to-walk.

---

## 2. Implemented Features (Phase 1 + Phase 2 Core Complete)

### Phase 1 Systems
- **15 Skills**: Woodcutting, Firemaking, Mining, Smithing, Crafting (incl. pottery), Fletching, Fishing, Cooking, Prayer, Magic (unlocked via Mage Alaric, Mana + 4 elemental runes, 16 Strike/Bolt spells + Home Teleport, Rune Pouch), Attack, Strength, Defence, Ranged, Hitpoints.
- **Equipment & Tool Belt**: `108` tiered gear items across 6 metal × 6 wood tiers, all rendered on the 3D player mesh. **9-slot Tool Belt** (`wood_axe`, `pickaxe`, `tinderbox`, `fishing_rod`, `knife`, `needle`, `chisel`, `rune_pouch`, `coin_pouch`).
- **Level-Scaled Regen (Option A)**: HP $\max(4, \operatorname{round}(20 - L_{\text{HP}}/7))$ ticks (out of combat); Mana $\max(3, \operatorname{round}(12 - L_{\text{Magic}}/12))$ ticks (continuous once unlocked).
- **Currency & Storage**: `coins` + auto-collecting **Coin Pouch**, **Personal Chest** (`16` slots per chest, expandable for `50 × chestCount gp`), and **Bank Vault** (`120` slots, unlockable for `100 gp`).

### Phase 2 World & Economy
| Zone / System | Chunks `(cx, cz)` | Key Features |
| :--- | :--- | :--- |
| **Open-World Streaming** | `0..9 × 0..9` (`400 × 400` tiles) | Seamless `3 × 3` chunk streaming, region-entry toast messages, directional sunlight/shadow tracking, and legacy `0..39 → (+280, +320)` save migration. |
| **Starter Town** | `(7, 8)` (spawn `(298, 340)`) | **8 standalone buildings** with auto-hiding pitched **roofs** (`tile`, `slate`, `thatch`) and **hanging doorway lanterns**: General Store, Bank Hall, Smithy, Fisher's Hut, Potter's/Storage Shed, Woodsman Cottage, Miner Cottage, Mage's Study. **10 friendly NPCs** (Shopkeeper Mara, Dorin, Rowan, Father Alden, Greta, Angler Tomas, Banker Beatrice, Potter Clara, Guard Bram, Mage Alaric). Central square with Campfire, Altar, **Town Well** (softens dry clay), and 4 street lanterns. Roads start cleanly outside town. |
| **Reusable Shop UI** | Shared across all towns/cities | Data-driven `SHOPS` catalog + `buy_item` / `sell_item` commands. Live Coin Pouch balance, `Shift`-click to buy `×5`, and Bag left-click to sell with exact prices in tooltips. |
| **2D Minimap** | Top-left viewport | Circular `61 × 61`-tile `<canvas>` showing terrain, walls, stations, crops, trees, rocks, NPCs (gold), creatures (red), live region label, and click-to-walk. |
| **Local Farm** | `(7..8, 5..6)` | NW **Grain Mill** `(7, 5)` (grinds `wheat` → `flour`, `+5` Cooking XP each), SW fenced **Wheat Field** `(7, 6)` (pickable golden `wheat`), SE fenced **Chicken Coop** `(8, 6)` (roof + 6 chickens), NE fenced **Cow Pasture** `(8, 5)` (6 **Cows** dropping `bones`, `cowhide`, `raw_meat`, `coins`). |
| **Monster Forest** | `(0..3, 2..9)` | Tiered dense forest (`pine`/`oak`/`willow` → `cherry`/`maple` → `yew`) with winding trails and escalating combat: `giant_rat`, `goblin`, **`wolf`** (Lvl 8), **`skeleton`** (Lvl 12, `big_bones`). |
| **Mine Cave** | `(1..2, 4..5)` inside Forest | Organic cavern with eastern mouth, stone rim, guide **lanterns**, tiered ore veins (`copper`/`tin`/`iron`/`coal` → `silver`/`gold`/`mithril`), and **`rock_golem`** (Lvl 18, `big_bones`) guardians. |

---

## 3. Unit Tests (`tests/`, 66 Total, 18 Suites)
- `tests/shared.test.ts` — Constants, XP curve, equipment, recipes, Magic/regen math, `coins`/`coin_pouch`.
- `tests/pathfinding.test.ts` — BFS shortest path, obstacles, corner-cutting prevention.
- `tests/world.test.ts` — Legacy single-chunk starter determinism & placement.
- `tests/worldMap.test.ts` — `10 × 10` region classification, all 100 chunk generation, `WorldStream` lazy loading & state persistence, open-world spawn & legacy save migration, Starter Town (10 NPCs, well, 8 roofs), Local Farm (mill, wheat, coop, cows), Monster Forest & Mine Cave (lanterns, wolves/skeletons, rock golems).
- `tests/simulation.test.ts` — Full gameplay loops, Firemaking, Prayer, Crafting/Pottery, Magic/Rune Pouch, Coin Pouch, Personal Chest / Bank unlock / extra chest purchase, reusable Shop buy/sell, save/load & reset.
- `tests/storage.test.ts` — `localStorage` persistence & error recovery.

---

## 4. Next Steps (Remaining Phase 2 / Polish)
1. **Capital City & King's Castle** (`(3..5, 0..2)`) — Flesh out the walled stone capital with standalone Market District, **City Shops** (Rune Shop, Smithing/Armor Shop reusing `SHOPS`), Grand Bank, Royal Square, and **King's Castle** keep/throne room.
2. **Royal Port** (`(6, 2)`) — Harbor pier, fishing spots, ship props, and sailor NPC.
3. **Baking Recipes for `flour`** — Bread, improved pies, and cakes connecting the Local Farm's **Grain Mill** directly to **Cooking** & **Pottery**.
4. **Hit-splats & Utility Magic** — Floating combat damage numbers, **Superheat Item**, and **Enchant Jewellery**.
5. **Multiplayer Transport** — Swap `LocalTransport` for a WebSocket client connected to a Node.js host running `GameSimulation`.
