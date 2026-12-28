# OSRS Browser RPG

A browser-based, tile-driven 3D role-playing game modeled after Old School RuneScape (OSRS), built with **TypeScript**, **Vite**, and **Three.js**.

For the full technical breakdown, world layout, and roadmap, see [SESSION_SUMMARY.md](file:///Users/justin/Documents/OSRS%20Clone/SESSION_SUMMARY.md) and [docs/game_design_report.pdf](file:///Users/justin/Documents/OSRS%20Clone/docs/game_design_report.pdf).

## Current Status

- **15 Skills**: Combat (Attack, Strength, Defence, Ranged, Magic, Hitpoints), Gathering (Woodcutting, Mining, Fishing), Artisan/Utility (Firemaking, Smithing, Crafting/Pottery, Fletching, Cooking, Prayer).
- **`10 × 10` Open World (`400 × 400` tiles)**: Lazy **`3 × 3` chunk streaming**, organic curved roads, river flowing to the **Northern Sea**, **Starter Town** (8 standalone buildings w/ auto-hiding roofs, hanging lanterns, Town Well, 10 NPCs), **Local Farm** (pickable wheat, Grain Mill, fenced Chicken Coop & Cow Pasture), **Monster Forest** (wolves, skeletons), and **Mine Cave** (guide lanterns, tiered ores, rock golems).
- **Economy & UI**: `coins` + auto-collecting **Coin Pouch** (9-slot tool belt), **Reusable Shop UI** (**Mara's General Store**), **Personal Chest** (`16` slots/chest, expandable), **Bank Vault** (`120` slots, `100 gp` unlock), **circular 2D click-to-walk Minimap**, and 6-tab HUD.
- **Verification**: `66` passing unit tests (`18` suites) and clean `tsc --noEmit && vite build` (`728.45 kB` JS).

## Setup & Running Locally

```bash
npm install
npm run dev      # Start Vite dev server
npm test         # Run node:test suite (66 tests)
npm run build    # Typecheck + production build
```

## Controls

| Action | Control |
| :--- | :--- |
| Walk / Interact / Attack / Trade | Left-click tile, object, ground item, NPC, or creature |
| Minimap navigation | Left-click anywhere on the top-left 2D minimap to walk |
| Use Bag item | Left-click (`deposit` in chest, `sell` in shop, `eat`, `bury`, `soften`/`tan`, `light fire`, `store rune`/`coins`/`tool`, `equip`) |
| Drop Bag item | `Shift`-click or Right-click item slot |
| Rotate / pitch camera | Right-mouse drag, middle-mouse drag, or `WASD` / Arrow keys |
| Zoom camera | Mouse wheel |
| Quick tabs / drawers | Click top-right `gp`, `Mp`, or `Pry` status pills |
| Persist progress | Auto-saves periodically, or click **Save Game** / **Export JSON** in **Menu** |
