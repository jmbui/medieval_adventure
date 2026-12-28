import "./client/styles.css";
import { GameHud } from "./client/hud.ts";
import { MinimapWidget } from "./client/minimap.ts";
import { GameRenderer } from "./client/renderer.ts";
import { downloadSaveJson, loadFromLocalStorage, saveToLocalStorage } from "./client/storage.ts";
import { LocalTransport } from "./transport/localTransport.ts";
import type { IGameTransport } from "./transport/transport.ts";
import { WebSocketTransport } from "./transport/wsTransport.ts";

function bootstrap(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;
  const hudRoot = document.getElementById("hud-root");
  if (!canvas || !hudRoot) {
    throw new Error("Missing #game-canvas or #hud-root element.");
  }

  const params = new URLSearchParams(window.location.search);
  const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const serverUrl = params.get("server") || metaEnv?.VITE_WS_URL;
  const savedName = window.localStorage.getItem("osrs_player_name")?.trim();
  const playerName = params.get("name")?.trim() || savedName || "Adventurer";

  const transport: IGameTransport = serverUrl
    ? new WebSocketTransport(serverUrl, playerName)
    : new LocalTransport(2032, true);

  const hud = new GameHud(hudRoot, {
    onCommand: (cmd) => transport.send(cmd),
    onSave: () => {
      saveToLocalStorage(transport.exportSave());
      hud.appendEvents([{ tick: 0, category: "info", message: "Game saved to browser storage." }]);
    },
    onExport: () => {
      downloadSaveJson(transport.exportSave());
    }
  });

  const minimap = new MinimapWidget(hudRoot, (cmd) => transport.send(cmd));

  const renderer = new GameRenderer(
    canvas,
    transport.world,
    (cmd) => transport.send(cmd),
    (label) => hud.setHoverLabel(label)
  );

  transport.onTick((payload) => {
    if (payload.snapshot.player) {
      renderer.applySnapshot(payload.snapshot, transport.world);
      minimap.render(payload.snapshot, transport.world);
      hud.renderSnapshot(payload.snapshot);
      // Auto-save periodically every 20 ticks (~12 seconds) in single-player mode.
      if (!serverUrl && payload.snapshot.tick > 0 && payload.snapshot.tick % 20 === 0) {
        saveToLocalStorage(transport.exportSave());
      }
    }
    if (payload.events.length > 0) {
      hud.appendEvents(payload.events);
    }
  });

  if (!serverUrl) {
    const existingSave = loadFromLocalStorage();
    if (existingSave) {
      transport.send({ type: "load_save", save: existingSave });
    }
  }

  transport.start();
  renderer.start();
}

bootstrap();
