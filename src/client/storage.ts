import type { SavedGameState } from "../shared/types.ts";

const STORAGE_KEY = "osrs_browser_rpg_save_v1";

/**
 * Persist save data to browser localStorage.
 */
export function saveToLocalStorage(save: SavedGameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch (err) {
    console.warn("Failed to write save data to localStorage:", err);
  }
}

/**
 * Load save data from browser localStorage, returning null if none exists or
 * the stored JSON is invalid.
 */
export function loadFromLocalStorage(): SavedGameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as SavedGameState;
    if (parsed && parsed.version === 1 && Array.isArray(parsed.inventory)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Trigger a browser download of the player's save state as a JSON file.
 */
export function downloadSaveJson(save: SavedGameState): void {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `osrs-save-tick-${save.tick}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
