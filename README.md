# Banereach

A browser-based, tile-driven 3D role-playing game set in the **Kingdom of Banereach**—a realm forged by risk, peril, and adventure. Built with **TypeScript**, **Vite**, and **Three.js**, with planned world expansions adding new towns, cities, villages, and dangerous wilderness to explore.

- **Play solo (GitHub Pages)**: https://jmbui.github.io/medieval_adventure/
- **Documentation**: [SESSION_SUMMARY.md](file:///Users/justin/Documents/OSRS%20Clone/SESSION_SUMMARY.md) • [docs/game_design_report.pdf](file:///Users/justin/Documents/OSRS%20Clone/docs/game_design_report.pdf)

## Highlights

- **15 Skills & Combat Level**: Combat (Attack, Strength, Defence, Ranged, Magic, Hitpoints) with OSRS combat level (`computeCombatLevel`), threat-colored enemy labels/minimap dots, and style-colored hit-splats (dark red melee, green ranged, blue magic); Gathering (Woodcutting, Mining, Fishing); Artisan/Utility (Firemaking, Smithing, Crafting/Pottery, Fletching, Cooking w/ pot-over-fire icon, Prayer).
- **118 Equipment Items & 16 Enemies**: 6 metal × 6 wood tiers (including **maces**, **4 wands**, swords, battle axes, bows, armor, staves, spellbooks, robes, and enchanted amulets), plus 16 creatures spanning Combat Levels `1–28`.
- **7 Playable Quests & Interactive NPC Dialogue**: Data-driven quests from **Starter Town** (**The Campfire Feast**, **Forging Bronze**) to **Royal Port**, **Capital City**, **Mine Cave**, and **King's Castle** (**Royal Port Charter**, **Awakening the Amulet**, **The Missing Grimoire**, **Echoes of Mithril**, **Crown's Bounty**), complete with an interactive NPC dialogue window, enforced skill requirements, progressive Quest Log tab (hidden until started, stripped on completion), and bobbing overhead `!` / `?` quest-giver markers.
- **Magic Unlocked at Spawn**: New players start with Magic unlocked and `10` of each elemental rune inside the attached Rune Pouch; **Mage Alaric** resides in the **Capital City Arcane Emporium** with a one-time starter rune bundle (`20/20/15/15` + `wooden_staff`).
- **`10 × 10` Open World (`400 × 400` tiles)**: Lazy `3 × 3` chunk streaming across **Starter Town** (8 standalone buildings, **Bank Vault Basement**, Town Well, Altar), **Local Farm** (pickable wheat, rotating-sail Grain Mill, fenced Chicken Coop & Cow Pasture), **Monster Forest**, **Mine Cave** (rails & mine carts), **Capital City** (6 specialty shops, **Grand Bank + Vault Basement**, Tavern w/ cooking range, Blacksmith, Pottery), **two-floor King's Castle** (Royal Library w/ **Archivist Elara**, Great Hall, Royal Kitchen, Throne Room w/ **King Aldric**), and **Royal Port** (pier fishing & moored ships).
- **Economy, Social & Multiplayer**: `coins` + auto-collecting **Coin Pouch**, **7 Shops**, **Personal Chest**, **Bank Vault** (`100 gp` unlock), circular **2D click-to-walk Minimap** with clickable `X online` badge, `/who`, direct whispers (`/w <name> <msg>`), separated **All | Game | Chat** log filters with unread counter, player-to-player **trading**, shared authoritative WebSocket server (`server/index.ts`), `scrypt` username/password auth, guest play, and atomic JSON persistence.
- **Hosting**: Static client auto-deploys to GitHub Pages via `.github/workflows/deploy.yml`. Optional zero-dependency WebSocket server (`npm run server`) enables real-time shared multiplayer.

## Running Locally

```bash
npm install
npm run dev      # Solo client (Vite dev server)
npm test         # Run unit tests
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
| Minimap navigation | Left-click anywhere on the top-left 2D minimap to walk |
| World Chat / Whispers / Who | Use the Game Log chat bar (`/w <name> <msg>`, `/who`, filter **All \| Game \| Chat**) |
| Use Bag item | Left-click (`deposit` in chest, `sell` in shop, `eat`, `bury`, `soften`/`tan`, `light fire`, `store rune`/`coins`/`tool`, `equip`) |
| Drop Bag item | `Shift`-click or Right-click item slot |
| Rotate / pitch camera | Right-mouse drag, middle-mouse drag, or `WASD` / Arrow keys |
| Zoom camera | Mouse wheel |
| Quick tabs / drawers | Click top-right `gp`, `Mp`, or `Pry` status pills |
