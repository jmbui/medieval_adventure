import "./client/styles.css";
import {
  AUTH_TOKEN_STORAGE_KEY,
  authLogout,
  authVerifyToken,
  showAuthModal,
  wsUrlToHttpBase,
  type AuthChoice
} from "./client/auth.ts";
import { GameHud } from "./client/hud.ts";
import { MinimapWidget } from "./client/minimap.ts";
import { GameRenderer } from "./client/renderer.ts";
import { downloadSaveJson, loadFromLocalStorage, saveToLocalStorage } from "./client/storage.ts";
import { LocalTransport } from "./transport/localTransport.ts";
import type { IGameTransport } from "./transport/transport.ts";
import { WebSocketTransport } from "./transport/wsTransport.ts";

async function bootstrap(): Promise<void> {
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

  let authToken: string | undefined;
  let httpBase: string | undefined;
  let isGuest = false;
  let transport: IGameTransport;

  if (serverUrl) {
    httpBase = wsUrlToHttpBase(serverUrl);
    let choice: AuthChoice | null = null;
    const storedToken = window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
    if (storedToken) {
      const account = await authVerifyToken(httpBase, storedToken);
      if (account) {
        choice = { mode: "account", token: storedToken, account };
      } else {
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
      }
    }
    if (!choice) {
      choice = await showAuthModal(hudRoot, httpBase);
    }
    if (choice.mode === "account") {
      authToken = choice.token;
    } else {
      isGuest = true;
    }

    transport = new WebSocketTransport(serverUrl, {
      token: authToken,
      guestName: choice.mode === "guest" ? choice.guestName : undefined,
      onAuthError: (message) => {
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        authToken = undefined;
        transport.stop();
        void showAuthModal(hudRoot, httpBase!, message).then(() => {
          window.location.reload();
        });
      }
    });
  } else {
    transport = new LocalTransport(2032, true);
  }

  const saveCurrentGame = (): void => {
    if (isGuest) {
      return;
    }
    try {
      saveToLocalStorage(transport.exportSave());
    } catch {
      // No snapshot received yet; skip saving.
    }
  };

  let loggedOut = false;

  const showLogoutOverlay = (): void => {
    let overlay = document.getElementById("logout-overlay");
    if (overlay) {
      overlay.hidden = false;
      return;
    }
    overlay = document.createElement("div");
    overlay.id = "logout-overlay";
    overlay.className = "logout-overlay";
    const currentName = window.localStorage.getItem("osrs_player_name")?.trim() || playerName;
    overlay.innerHTML = serverUrl
      ? `
      <div class="logout-card">
        <h2>You have logged out</h2>
        <p>${isGuest ? "Your guest session has ended." : "Your progress has been saved to the server."}</p>
        <button id="logout-return-btn" type="button" class="logout-btn-primary">Return to Login</button>
      </div>
    `
      : `
      <div class="logout-card">
        <h2>You have logged out</h2>
        <p>Your progress has been saved to browser storage.</p>
        <form id="logout-login-form" class="logout-form">
          <label for="logout-name-input">Player Name</label>
          <input id="logout-name-input" type="text" maxlength="18" value="${currentName.replace(/"/g, "&quot;")}" autocomplete="off" />
          <button type="submit" class="logout-btn-primary">Play Again</button>
        </form>
      </div>
    `;
    hudRoot.appendChild(overlay);

    const returnBtn = overlay.querySelector("#logout-return-btn");
    if (returnBtn) {
      returnBtn.addEventListener("click", () => window.location.reload());
      return;
    }
    const form = overlay.querySelector("#logout-login-form") as HTMLFormElement;
    const input = overlay.querySelector("#logout-name-input") as HTMLInputElement;
    form.addEventListener("submit", (evt) => {
      evt.preventDefault();
      const clean = input.value
        .trim()
        .replace(/[^a-zA-Z0-9 _-]/g, "")
        .slice(0, 18);
      if (clean.length > 0) {
        window.localStorage.setItem("osrs_player_name", clean);
      }
      window.location.reload();
    });
  };

  const hud = new GameHud(hudRoot, {
    onCommand: (cmd) => transport.send(cmd),
    onSave: () => {
      saveCurrentGame();
      hud.appendEvents([
        {
          tick: 0,
          category: "info",
          message: isGuest
            ? "Guest progress is not saved. Create an account to keep your progress."
            : "Game saved to browser storage."
        }
      ]);
    },
    onExport: () => {
      downloadSaveJson(transport.exportSave());
    },
    onLogout: () => {
      if (loggedOut) return;
      loggedOut = true;
      saveCurrentGame();
      if (httpBase && authToken) {
        void authLogout(httpBase, authToken);
        window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
        authToken = undefined;
      }
      transport.stop();
      hud.appendEvents([{ tick: 0, category: "info", message: "You have logged out." }]);
      showLogoutOverlay();
    }
  });

  const minimap = new MinimapWidget(hudRoot, (cmd) => transport.send(cmd));

  const renderer = new GameRenderer(
    canvas,
    transport.world,
    (cmd) => transport.send(cmd),
    (label) => hud.setHoverLabel(label),
    (target) => (target ? hud.openPlayerContextMenu(target) : hud.closePlayerContextMenu())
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
      for (const evt of payload.events) {
        if (evt.speakerName && evt.chatText) {
          renderer.showPlayerChatBubble(evt.speakerName, evt.chatText, evt.chatColor);
        }
      }
    }
  });

  if (!serverUrl) {
    const existingSave = loadFromLocalStorage();
    if (existingSave) {
      transport.send({ type: "load_save", save: existingSave });
    }
    if (playerName) {
      transport.send({ type: "set_name", name: playerName });
    }
  }

  transport.start();
  renderer.start();
}

bootstrap();
