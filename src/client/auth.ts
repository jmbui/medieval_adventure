import banereachLogoUrl from "../assets/banereach-logo.jpg";

export interface AuthAccount {
  readonly id: string;
  readonly username: string;
}

export interface AuthSuccess {
  readonly ok: true;
  readonly token: string;
  readonly account: AuthAccount;
}

export interface AuthFailure {
  readonly ok: false;
  readonly error: string;
}

export type AuthChoice =
  | { readonly mode: "account"; readonly token: string; readonly account: AuthAccount }
  | { readonly mode: "guest"; readonly guestName?: string };

export const AUTH_TOKEN_STORAGE_KEY = "osrs_auth_token";

/**
 * Derive the HTTP API base URL from a WebSocket server URL.
 */
export function wsUrlToHttpBase(wsUrl: string): string {
  const url = new URL(wsUrl);
  url.protocol = url.protocol === "wss:" ? "https:" : "http:";
  url.pathname = "";
  url.search = "";
  url.hash = "";
  return url.toString().replace(/\/+$/, "");
}

async function postAuth(
  httpBase: string,
  route: "/auth/login" | "/auth/register",
  username: string,
  password: string
): Promise<AuthSuccess | AuthFailure> {
  try {
    const res = await fetch(`${httpBase}${route}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password })
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      account?: AuthAccount;
      error?: string;
    };
    if (!res.ok || !data.token || !data.account) {
      return { ok: false, error: data.error ?? `Authentication failed (${res.status}).` };
    }
    return { ok: true, token: data.token, account: data.account };
  } catch {
    return { ok: false, error: "Could not reach the multiplayer server." };
  }
}

export function authLogin(
  httpBase: string,
  username: string,
  password: string
): Promise<AuthSuccess | AuthFailure> {
  return postAuth(httpBase, "/auth/login", username, password);
}

export function authRegister(
  httpBase: string,
  username: string,
  password: string
): Promise<AuthSuccess | AuthFailure> {
  return postAuth(httpBase, "/auth/register", username, password);
}

export async function authVerifyToken(httpBase: string, token: string): Promise<AuthAccount | null> {
  try {
    const res = await fetch(`${httpBase}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { account?: AuthAccount };
    return data.account ?? null;
  } catch {
    return null;
  }
}

export async function authLogout(httpBase: string, token: string): Promise<void> {
  try {
    await fetch(`${httpBase}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });
  } catch {
    // Ignore network errors during logout cleanup.
  }
}

/**
 * Show the medieval Log In / Create Account / Play as Guest modal for multiplayer.
 */
export function showAuthModal(
  parent: HTMLElement,
  httpBase: string,
  initialError?: string
): Promise<AuthChoice> {
  return new Promise((resolve) => {
    const existing = document.getElementById("auth-overlay");
    if (existing) {
      existing.remove();
    }

    let mode: "login" | "register" = "login";
    const overlay = document.createElement("div");
    overlay.id = "auth-overlay";
    overlay.className = "logout-overlay";
    const savedName = window.localStorage.getItem("osrs_player_name")?.trim() ?? "";

    overlay.innerHTML = `
      <div class="logout-card">
        <img class="auth-logo" src="${banereachLogoUrl}" alt="Banereach" />
        <p>Log in to save your character on the server, or jump in as a guest.</p>
        <div class="auth-tabs" role="tablist">
          <button type="button" class="auth-tab is-active" data-mode="login">Log In</button>
          <button type="button" class="auth-tab" data-mode="register">Create Account</button>
        </div>
        <div id="auth-error" class="auth-error" ${initialError ? "" : "hidden"}>${initialError ?? ""}</div>
        <form id="auth-form" class="logout-form">
          <label for="auth-username">Username</label>
          <input id="auth-username" type="text" maxlength="18" value="${savedName.replace(/"/g, "&quot;")}" autocomplete="username" required />
          <label for="auth-password">Password</label>
          <input id="auth-password" type="password" minlength="6" autocomplete="current-password" required />
          <button id="auth-submit" type="submit" class="logout-btn-primary">Log In</button>
        </form>
        <div class="auth-divider"><span>or</span></div>
        <button id="auth-guest-btn" type="button" class="logout-btn-secondary">Play as Guest</button>
      </div>
    `;
    parent.appendChild(overlay);

    const tabs = Array.from(overlay.querySelectorAll(".auth-tab")) as HTMLButtonElement[];
    const submitBtn = overlay.querySelector("#auth-submit") as HTMLButtonElement;
    const errorEl = overlay.querySelector("#auth-error") as HTMLElement;
    const form = overlay.querySelector("#auth-form") as HTMLFormElement;
    const userInput = overlay.querySelector("#auth-username") as HTMLInputElement;
    const passInput = overlay.querySelector("#auth-password") as HTMLInputElement;
    const guestBtn = overlay.querySelector("#auth-guest-btn") as HTMLButtonElement;

    const setError = (msg: string): void => {
      errorEl.textContent = msg;
      errorEl.hidden = msg.length === 0;
    };

    for (const tab of tabs) {
      tab.addEventListener("click", () => {
        mode = tab.dataset.mode === "register" ? "register" : "login";
        for (const t of tabs) {
          t.classList.toggle("is-active", t === tab);
        }
        submitBtn.textContent = mode === "register" ? "Create Account" : "Log In";
        passInput.autocomplete = mode === "register" ? "new-password" : "current-password";
        setError("");
      });
    }

    form.addEventListener("submit", async (evt) => {
      evt.preventDefault();
      setError("");
      submitBtn.disabled = true;
      guestBtn.disabled = true;
      const username = userInput.value.trim();
      const password = passInput.value;

      const result =
        mode === "register"
          ? await authRegister(httpBase, username, password)
          : await authLogin(httpBase, username, password);

      if (!result.ok) {
        submitBtn.disabled = false;
        guestBtn.disabled = false;
        setError(result.error);
        return;
      }

      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, result.token);
      window.localStorage.setItem("osrs_player_name", result.account.username);
      overlay.remove();
      resolve({ mode: "account", token: result.token, account: result.account });
    });

    guestBtn.addEventListener("click", () => {
      overlay.remove();
      resolve({ mode: "guest" });
    });
  });
}
