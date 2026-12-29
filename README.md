# OSRS Browser RPG

A browser-based, tile-driven 3D role-playing game modeled after Old School RuneScape (OSRS), built with **TypeScript**, **Vite**, and **Three.js**.

For the full technical breakdown, world layout, and roadmap, see [SESSION_SUMMARY.md](file:///Users/justin/Documents/OSRS%20Clone/SESSION_SUMMARY.md) and [docs/game_design_report.pdf](file:///Users/justin/Documents/OSRS%20Clone/docs/game_design_report.pdf).

## Current Status (Phase 3 Complete)

- **Shared Multiplayer World, Persistence & Auth**: Single authoritative `GameSimulation` server (`server/index.ts`), atomic JSON save persistence (`server/store.ts`, auto-save every 20 ticks + logout/shutdown), zero-dependency username/password auth (`server/auth.ts`, `scrypt` + session tokens + rate limiting + duplicate login rejection), **guest play** option, and clean **Log Out** flow (replaced Reset Progress).
- **15 Skills & Enchantment**: Combat (Attack, Strength, Defence, Ranged, Magic + **Jewelry Enchantment**, Hitpoints), Gathering (Woodcutting, Mining, Fishing), Artisan/Utility (Firemaking, Smithing, Crafting/Pottery, Fletching, Cooking + Flour Baking + **Cooking Ranges**, Prayer).
- **`10 × 10` Open World (`400 × 400` tiles)**: Flat uniform town/city/castle plateaus, lazy **`3 × 3` chunk streaming**, **Starter Town** (8 buildings + **Bank Vault Basement**), **Local Farm** (hay bales, grain mill, wheat, chicken coop, cow pasture), **Monster Forest** (16-monster roster), **Mine Cave** (rail tracks, ore mine carts, guide lanterns), **Capital City** (2-story **Grand Bank** w/ **Vault Basement**, Royal Square w/ market stalls, 2-story **The Golden Flagon Tavern** w/ kitchen range, Blacksmith, Pottery w/ well, 5 NPC houses, 6 specialty shops incl. 2-story Arcane Emporium), **King's Castle** (towering 3-story crenellated keep w/ turrets, two walled floors linked by stairs, **Royal Library** & **Archivist Elara**, Great Hall banquet table w/ chairs, compact Royal Kitchen, **Knight's Armor** halls, royal crimson carpet, and Floor 2 Throne Room w/ **King Aldric** & guards), and **Royal Port** (2-story Warehouse, extended pier, sailor, estuary/deep-sea fishing spots, bobbing moored ships).
- **Building Polish & Procedural Animations (Phases A–D)**: Thin auto-connecting walls, per-tile oak/flagstone interior floors, multi-story upper facades & castle battlements, articulated local & remote player walk/idle stride rigs with damped blending, Magic invocation & station poses, hit recoil, NPC death collapse, weapon/tool swing arc trails, and Magic cast glow rings.
- **Verification**: `80` passing unit tests (`21` suites) and clean `tsc --noEmit && vite build` (`817.02 kB` JS).

## Setup & Running Locally

```bash
npm install
npm run dev      # Start Vite dev server
npm run server   # Start shared authoritative multiplayer server (ws://0.0.0.0:8080)
npm test         # Run node:test suite (80 tests)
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
