# Banereach

A browser-based, tile-driven 3D role-playing game set in the **Kingdom of Banereach**—a realm forged by risk, peril, and adventure. Built with **TypeScript**, **Vite**, and **Three.js**, featuring an expansive `10 × 10` open world, authoritative WebSocket multiplayer, quests, bounties, bosses, and player-to-player trading.

- **Play solo (GitHub Pages)**: https://jmbui.github.io/medieval_adventure/
- **Documentation**: [SESSION_SUMMARY.md](file:///Users/justin/Documents/OSRS%20Clone/SESSION_SUMMARY.md) • [docs/game_design_report.pdf](file:///Users/justin/Documents/OSRS%20Clone/docs/game_design_report.pdf)

## Highlights

- **15 Skills & Combat Level**: Combat (Attack, Strength, Defence, Ranged, Magic, Hitpoints) with OSRS combat level (`computeCombatLevel`), threat-colored enemy labels/minimap dots, Defence XP awarded on every damaging hit, and style-colored hit-splats (dark red melee, green ranged, blue magic); Gathering (Woodcutting, Mining, Fishing); Artisan/Utility (Firemaking, Smithing, Crafting/Pottery, Fletching, Cooking w/ pot-over-fire icon, Prayer).
- **118 Equipment Items, 36 Enemies & 3 Repeatable Bosses**: 6 metal × 6 wood tiers (including **maces**, **4 wands**, swords, battle axes, bows, armor, staves, spellbooks, robes, and enchanted amulets), plus 36 creatures spanning Combat Levels `1–50` including **Grimfang Alpha (32)**, **Obsidian Colossus (35)**, and **Malakor the Undying (50)**.
- **13 Playable Quests & Repeatable Bounty Loop**: Data-driven quests from **Millerton** (**The Campfire Feast**, **Forging Bronze**) to **Royal Port**, **Highplane**, **Mine Cave**, **King's Castle**, and the **Banereach Expansion** (**Timberfall Supply Run**, **Saltmere Tide's Bounty**, **The Willowford Vigil**, **Redwatch Garrison Arms**, **Shadows of Blightspire**, **Reckoning at Blightspire**), with an interactive NPC dialogue window, enforced skill requirements, progressive Quest Log tab, bobbing overhead `!` / `?` markers, and **Tier 1–4 Guard Bounty Contracts** with streak bonuses.
- **Magic Unlocked at Spawn**: New players start with Magic unlocked and `10` of each elemental rune inside the attached Rune Pouch; **Mage Alaric** resides in the **Highplane Arcane Emporium** with a one-time starter rune bundle (`20/20/15/15` + `wooden_staff`).
- **`10 × 10` Open World (`400 × 400` tiles)**: Lazy `3 × 3` chunk streaming across **Millerton** (starter village w/ **Bank Vault Basement**), **Wayward Farms** (wheat & Grain Mill west of road; cow pasture & chicken coop east), **Monster Forest**, **Mine Cave**, **Highplane** (walled main city with **Grand Bank + Vault Basement**, **Royal Promenade** & centered market, 6 specialty shops, Tavern, Blacksmith, Pottery), **two-floor King's Castle** (shared wall with Highplane), **Royal Port** (pier fishing & moored ships), plus the **Banereach Expansion**: **Redwatch** (walled southern garrison city w/ **Bank + Vault Basement**), **Willowford** (riverlands crossroads town), **Timberfall** (palisaded logging/mining outpost), **Saltmere** (coastal fishing village), and **Blightspire Ruins** (3-tier ruined citadel, monsters Lv `10–50`).
- **Navigation & Visual Polish**: **A\* pathfinding** with octile heuristic and `maxVisited = 8000` for long single-click walks across the minimap, continuous height-blended terrain with convexity-smoothed sandy shorelines, vertex-shared water quads, crossed 5-blade instanced grass tufts, organic players/NPCs, and distinct low-poly monster silhouettes.
- **Economy, Social & Multiplayer**: `coins` + auto-collecting **Coin Pouch**, **7 Shops**, **Personal Chest**, **Bank Vault** (`100 gp` unlock), circular **2D click-to-walk Minimap** with clickable `X online` badge, **Social** tab (persisted **Friends** & **Ignore** lists), zoom-scaled cream **overhead chat bubbles**, secret chat color tags (`@red@`, `@grn@`, `@blu@`), `/who`, direct whispers (`/w <name> <msg>`), separated **All | Game | Chat** log filters with unread counter, right-click player context menu, player-to-player **trading**, shared authoritative WebSocket server (`server/index.ts`), `scrypt` username/password auth, guest play, and atomic JSON persistence.
- **Hosting**: Static client auto-deploys to GitHub Pages via `.github/workflows/deploy.yml` (code-split into app + `three` bundles). Optional zero-dependency WebSocket server (`npm run server`) enables real-time shared multiplayer.

## Running Locally

```bash
npm install
npm run dev      # Solo client (Vite dev server)
npm test         # Run unit tests (112 passing across 26 suites)
npm run build    # Typecheck + production build (dist/)
```

### Hosting Multiplayer on Your Machine

```bash
# Terminal 1: Start WebSocket server (ws://0.0.0.0:8080)
npm run server

# Terminal 2 (optional, for internet friends): Start Cloudflare Tunnel
cloudflared tunnel --url http://localhost:8080
```

Share the GitHub Pages URL with `?server=wss://<TUNNEL_URL>&name=<Name>` (or `?server=ws://localhost:8080&name=<Name>` locally).

## Controls

| Action | Control |
| :--- | :--- |
| Walk / Interact / Attack / Talk / Trade | Left-click tile, object, ground item, NPC, or creature |
| Player context menu | Right-click another player (Trade, Whisper, Add Friend, Ignore) |
| Minimap navigation | Left-click anywhere on the top-left 2D minimap to walk (A\* long-range) |
| World Chat / Whispers / Colors | Use the Game Log chat bar (`/w <name> <msg>`, `/who`, `/friends`, `/trade`, `@red@`, `@grn@`, `@blu@`) |
| Use Bag item | Left-click (`deposit` in chest, `sell` in shop, `eat`, `bury`, `soften`/`tan`, `light fire`, `store rune`/`coins`/`tool`, `equip`) |
| Drop Bag item | `Shift`-click or Right-click item slot |
| Rotate / pitch camera | Right-mouse drag, middle-mouse drag, or `WASD` / Arrow keys |
| Zoom camera | Mouse wheel |
| Quick tabs / drawers | Click top-right `gp`, `Mp`, or `Pry` status pills |
