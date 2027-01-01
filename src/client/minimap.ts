import { computeCombatLevel, getThreatColor } from "../shared/data.ts";
import { NPC_DEFS } from "../shared/npcs.ts";
import type { ClientCommand } from "../shared/protocol.ts";
import type { GameSnapshot, WorldChunk } from "../shared/types.ts";

const MAP_PX = 148;
const VIEW_RADIUS_TILES = 30; // 61x61 tile window centered on the player

/**
 * Circular OSRS-style 2D minimap displaying streamed terrain, buildings,
 * resources, NPCs, creatures, and click-to-walk navigation.
 */
export class MinimapWidget {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly regionLabelEl: HTMLElement;
  private readonly onlineBadgeEl: HTMLButtonElement;
  private readonly onCommand: (cmd: ClientCommand) => void;

  private lastSnapshot: GameSnapshot | null = null;
  private tileLookup = new Map<string, string>();
  private lastChunkKey: string | undefined = "__init__";

  constructor(root: HTMLElement, onCommand: (cmd: ClientCommand) => void) {
    this.onCommand = onCommand;

    this.container = document.createElement("div");
    this.container.className = "hud-minimap";
    this.container.innerHTML = `
      <div class="hud-minimap-ring">
        <canvas class="hud-minimap-canvas" width="${MAP_PX}" height="${MAP_PX}"></canvas>
        <span class="hud-minimap-north" aria-hidden="true">N</span>
      </div>
      <div class="hud-minimap-region">Starter Town</div>
      <button class="hud-minimap-online" type="button" title="Click to list online players (/who)">
        <span class="hud-online-dot" aria-hidden="true"></span>
        <span class="hud-online-count">1 online</span>
      </button>
    `;
    root.appendChild(this.container);

    this.canvas = this.container.querySelector(".hud-minimap-canvas")!;
    this.ctx = this.canvas.getContext("2d")!;
    this.regionLabelEl = this.container.querySelector(".hud-minimap-region")!;
    this.onlineBadgeEl = this.container.querySelector(".hud-minimap-online")!;

    this.canvas.addEventListener("click", (evt) => this.handleClick(evt));
    this.onlineBadgeEl.addEventListener("click", () => {
      this.onCommand({ type: "chat_say", message: "/who" });
    });
  }

  private handleClick(evt: MouseEvent): void {
    if (!this.lastSnapshot) {
      return;
    }
    const rect = this.canvas.getBoundingClientRect();
    const nx = (evt.clientX - rect.left) / rect.width;
    const ny = (evt.clientY - rect.top) / rect.height;
    const dx = Math.round((nx - 0.5) * VIEW_RADIUS_TILES * 2);
    const dz = Math.round((ny - 0.5) * VIEW_RADIUS_TILES * 2);
    const targetX = Math.max(0, Math.min(this.lastSnapshot.worldSize - 1, this.lastSnapshot.player.x + dx));
    const targetZ = Math.max(0, Math.min(this.lastSnapshot.worldSize - 1, this.lastSnapshot.player.z + dz));
    this.onCommand({ type: "walk_to", target: { x: targetX, z: targetZ } });
  }

  private rebuildTileCache(world: WorldChunk): void {
    this.tileLookup.clear();
    for (const tile of world.tiles) {
      this.tileLookup.set(`${tile.x},${tile.z}`, tile.terrain);
    }
  }

  public render(snapshot: GameSnapshot, world: WorldChunk): void {
    this.lastSnapshot = snapshot;
    if (snapshot.chunkKey !== this.lastChunkKey) {
      this.lastChunkKey = snapshot.chunkKey;
      this.rebuildTileCache(world);
    }

    const p = snapshot.player;
    this.regionLabelEl.textContent = snapshot.regionName ?? "Wilderness";

    const ctx = this.ctx;
    const scale = MAP_PX / (VIEW_RADIUS_TILES * 2 + 1);

    ctx.fillStyle = "#18211b";
    ctx.fillRect(0, 0, MAP_PX, MAP_PX);

    // Terrain tiles
    for (let dz = -VIEW_RADIUS_TILES; dz <= VIEW_RADIUS_TILES; dz++) {
      for (let dx = -VIEW_RADIUS_TILES; dx <= VIEW_RADIUS_TILES; dx++) {
        const tx = p.x + dx;
        const tz = p.z + dz;
        const terrain = this.tileLookup.get(`${tx},${tz}`);
        if (!terrain) {
          continue;
        }
        if (terrain === "grass") ctx.fillStyle = "#4d8a38";
        else if (terrain === "dirt") ctx.fillStyle = "#9c7b52";
        else if (terrain === "water") ctx.fillStyle = "#2c6fa3";
        else if (terrain === "stone") ctx.fillStyle = "#8c8d8e";
        else if (terrain === "bridge") ctx.fillStyle = "#8c6138";
        else continue;

        const sx = (dx + VIEW_RADIUS_TILES) * scale;
        const sy = (dz + VIEW_RADIUS_TILES) * scale;
        ctx.fillRect(sx, sy, Math.ceil(scale), Math.ceil(scale));
      }
    }

    // World objects (buildings, trees, rocks, stations)
    for (const obj of snapshot.objects) {
      const dx = obj.x - p.x;
      const dz = obj.z - p.z;
      if (Math.abs(dx) > VIEW_RADIUS_TILES || Math.abs(dz) > VIEW_RADIUS_TILES) {
        continue;
      }
      if (obj.kind === "town_wall") ctx.fillStyle = "#424246";
      else if (obj.kind === "timber_wall") ctx.fillStyle = "#dfd2b4";
      else if (obj.kind === "fence") ctx.fillStyle = "#6e4828";
      else if (obj.kind === "lantern" || obj.kind === "campfire") ctx.fillStyle = "#ffd15c";
      else if (obj.kind === "well" || obj.kind.endsWith("_spot")) ctx.fillStyle = "#70dcff";
      else if (obj.kind === "wheat") ctx.fillStyle = "#e0c250";
      else if (obj.kind === "grain_mill") ctx.fillStyle = "#f2ead6";
      else if (obj.kind === "altar") ctx.fillStyle = "#f5f2e6";
      else if (obj.kind === "bank_booth" || obj.kind === "chest") ctx.fillStyle = "#f2c14e";
      else if (obj.kind.endsWith("_tree")) ctx.fillStyle = "#285e2a";
      else if (obj.kind.endsWith("_rock")) ctx.fillStyle = "#947056";
      else ctx.fillStyle = "#756a5c";

      const sx = (dx + VIEW_RADIUS_TILES) * scale;
      const sy = (dz + VIEW_RADIUS_TILES) * scale;
      ctx.fillRect(sx, sy, Math.max(2, Math.ceil(scale)), Math.max(2, Math.ceil(scale)));
    }

    // NPCs (gold dots) and creatures (threat-color-coded dots)
    const playerCombatLevel = computeCombatLevel(p.skills);
    for (const npc of snapshot.npcs) {
      if (npc.dead) {
        continue;
      }
      const dx = npc.x - p.x;
      const dz = npc.z - p.z;
      if (Math.abs(dx) > VIEW_RADIUS_TILES || Math.abs(dz) > VIEW_RADIUS_TILES) {
        continue;
      }
      const npcDef = NPC_DEFS[npc.kind];
      ctx.fillStyle =
        npcDef.role === "creature"
          ? getThreatColor(playerCombatLevel, npcDef.combatLevel ?? 1)
          : "#ffe25c";
      const sx = (dx + VIEW_RADIUS_TILES + 0.5) * scale;
      const sy = (dz + VIEW_RADIUS_TILES + 0.5) * scale;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Remote multiplayer players (bright cyan dots)
    const onlineCount = 1 + (snapshot.otherPlayers?.length ?? 0);
    const countSpan = this.onlineBadgeEl.querySelector(".hud-online-count");
    if (countSpan) {
      countSpan.textContent = `${onlineCount} online`;
    }
    this.onlineBadgeEl.classList.toggle("is-multi", onlineCount > 1);
    if (snapshot.otherPlayers) {
      ctx.fillStyle = "#48f0ff";
      for (const other of snapshot.otherPlayers) {
        const dx = other.x - p.x;
        const dz = other.z - p.z;
        if (Math.abs(dx) > VIEW_RADIUS_TILES || Math.abs(dz) > VIEW_RADIUS_TILES) {
          continue;
        }
        const sx = (dx + VIEW_RADIUS_TILES + 0.5) * scale;
        const sy = (dz + VIEW_RADIUS_TILES + 0.5) * scale;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player center marker (white dot with dark outline)
    const cx = MAP_PX / 2;
    const cy = MAP_PX / 2;
    ctx.fillStyle = "#111";
    ctx.beginPath();
    ctx.arc(cx, cy, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
}
