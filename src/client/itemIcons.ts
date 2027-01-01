import { ITEM_DEFS } from "../shared/data.ts";
import type { ItemId } from "../shared/types.ts";

/**
 * Generate a crisp inline SVG icon for any item in ITEM_DEFS using its
 * category silhouette and primary/accent material colors.
 */
export function renderItemIconSvg(itemId: ItemId): string {
  const def = ITEM_DEFS[itemId];
  const color = def.color;
  const accent = def.accentColor ?? "#e2d4b7";

  switch (def.category) {
    case "log":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3.5" y="10" width="17" height="6.8" rx="3" fill="${color}" stroke="#2b1b0e" stroke-width="1.2"/>
        <ellipse cx="5.9" cy="13.4" rx="2.1" ry="3.1" fill="${accent}" stroke="#2b1b0e" stroke-width="1"/>
        <rect x="6.5" y="6.5" width="12.5" height="5" rx="2.2" fill="${color}" stroke="#2b1b0e" stroke-width="1.2"/>
        <ellipse cx="8.2" cy="9" rx="1.5" ry="2.2" fill="${accent}" stroke="#2b1b0e" stroke-width="1"/>
      </svg>`;

    case "ore":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 16.5 L4.2 11.2 L8.8 5.5 L15.4 5 L19.6 10.4 L18.4 17 L12.2 19 Z" fill="${color}" stroke="#201d1a" stroke-width="1.3"/>
        <path d="M8.5 9.2 L11.4 7.6 L12.2 10.6 L9.4 11.8 Z" fill="${accent}" stroke="#201d1a" stroke-width="0.6"/>
        <path d="M13.2 12.2 L16.4 11.2 L16.8 14.2 L13.8 15.2 Z" fill="${accent}" stroke="#201d1a" stroke-width="0.6"/>
        <circle cx="9.2" cy="14.8" r="1.4" fill="${accent}"/>
      </svg>`;

    case "bar":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 14.5 L8.5 7.5 H19.5 L15 14.5 Z" fill="${accent}" stroke="#221912" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M4 14.5 H15 V18 H4 Z" fill="${color}" stroke="#221912" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M15 14.5 L19.5 7.5 V11 L15 18 Z" fill="${color}" stroke="#221912" stroke-width="1.2" stroke-linejoin="round"/>
      </svg>`;

    case "arrow_shaft":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <line x1="5" y1="18" x2="17" y2="6" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
        <line x1="7" y1="19" x2="19" y2="7" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
        <line x1="4" y1="15.5" x2="16" y2="3.5" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;

    case "arrowtips":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9.5 4.5 L5.5 13 L9.5 11.2 L13.5 13 Z" fill="${color}" stroke="#221912" stroke-width="1"/>
        <path d="M15.5 9.5 L11.5 18 L15.5 16.2 L19.5 18 Z" fill="${accent}" stroke="#221912" stroke-width="1"/>
      </svg>`;

    case "loot":
      if (itemId === "raw_chicken") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.2 17.8 L9.8 14.2" stroke="#ebe4d5" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="5.2" cy="18.2" r="1.8" fill="#ebe4d5" stroke="#3a2a22" stroke-width="0.9"/>
          <circle cx="6.8" cy="19.6" r="1.6" fill="#ebe4d5" stroke="#3a2a22" stroke-width="0.9"/>
          <path d="M8.8 13.8 C7.8 9.8 11.4 5.6 15.8 6 C19 6.3 20.4 9.2 18.8 12.6 C17.5 15.3 13.5 16.8 10.6 15.2 Z" fill="${color}" stroke="#4a2824" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M12.5 8.8 Q15.2 7.8 16.8 9.8" stroke="${accent}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
        </svg>`;
      }
      if (itemId === "raw_meat") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5.2 12.8 C5 8.2 9 5.8 13.8 6.4 C18.2 7 20.2 10.4 18.8 14.4 C17.6 17.6 13.4 18.8 9.4 17.8 C6.8 17.1 5.3 15.2 5.2 12.8 Z" fill="${color}" stroke="#3d1817" stroke-width="1.2"/>
          <circle cx="10.2" cy="11.8" r="2.2" fill="#f0eadb" stroke="#5c2824" stroke-width="1"/>
          <path d="M13.8 9.6 Q16.2 10.6 16.4 13.2" stroke="${accent}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 15.5 L15.5 6.5" stroke="${color}" stroke-width="4" stroke-linecap="round"/>
        <circle cx="5.5" cy="14.5" r="2.2" fill="${color}" stroke="#2c241b" stroke-width="0.9"/>
        <circle cx="7.5" cy="17" r="2.2" fill="${color}" stroke="#2c241b" stroke-width="0.9"/>
        <circle cx="15" cy="5.5" r="2.2" fill="${accent}" stroke="#2c241b" stroke-width="0.9"/>
        <circle cx="17.4" cy="7.4" r="2.2" fill="${accent}" stroke="#2c241b" stroke-width="0.9"/>
      </svg>`;

    case "fishing_rod":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 19.5 Q10.5 10.5 18 5" fill="none" stroke="${color}" stroke-width="2.3" stroke-linecap="round"/>
        <line x1="18" y1="5" x2="18.5" y2="16.5" stroke="${accent}" stroke-width="1"/>
        <circle cx="18.5" cy="17.5" r="1.5" fill="#e0665c" stroke="#221912" stroke-width="0.7"/>
      </svg>`;

    case "tinderbox":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4.5" y="10.5" width="13" height="8" rx="1.8" fill="${color}" stroke="#26180d" stroke-width="1.2"/>
        <rect x="6.5" y="8" width="9" height="3.2" rx="1" fill="#a67549" stroke="#26180d" stroke-width="1"/>
        <path d="M16.5 4.2 C18.2 6 19.8 7.6 19.8 9.8 C19.8 11.4 18.4 12.6 16.6 12.6 C15 12.6 13.8 11.4 13.8 9.8 C13.8 8.2 15.2 6.8 16.5 4.2 Z" fill="${accent}" stroke="#3b1d08" stroke-width="0.9"/>
      </svg>`;

    case "chisel":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 18 L11 13" stroke="#7d5330" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M10 12 L16.5 5.5 L18.5 7.5 L12 14 Z" fill="${color}" stroke="#1f2429" stroke-width="1.1"/>
        <path d="M16.5 5.5 L18.5 7.5" stroke="${accent}" stroke-width="1.4"/>
      </svg>`;

    case "needle":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <line x1="5.5" y1="18.5" x2="18.5" y2="5.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="17.2" cy="6.8" rx="1.5" ry="0.9" transform="rotate(-45 17.2 6.8)" fill="#1f2429"/>
        <path d="M17.5 6.5 Q21 9 18 13" fill="none" stroke="${accent}" stroke-width="1" stroke-linecap="round"/>
      </svg>`;

    case "clay":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 15.5 C4.5 10.5 8 6.5 13 6.8 C17.5 7 19.8 11 18.8 15.5 C17.8 18.5 13.5 19.2 10 18.8 C6.8 18.4 5.2 17.2 5 15.5 Z" fill="${color}" stroke="#2e2014" stroke-width="1.2"/>
        <ellipse cx="11" cy="10.8" rx="3.2" ry="1.8" fill="${accent}" opacity="0.55"/>
      </svg>`;

    case "pottery":
      if (itemId.includes("pie_dish")) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="13.5" rx="8.2" ry="4.4" fill="${color}" stroke="#2e1b0f" stroke-width="1.2"/>
          <ellipse cx="12" cy="12" rx="6.4" ry="2.8" fill="${accent}" stroke="#2e1b0f" stroke-width="0.9"/>
        </svg>`;
      }
      if (itemId.includes("bowl")) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 10.5 H19.5 C19.2 16 15.8 18.8 12 18.8 C8.2 18.8 4.8 16 4.5 10.5 Z" fill="${color}" stroke="#2e1b0f" stroke-width="1.2"/>
          <ellipse cx="12" cy="10.5" rx="7.5" ry="2.2" fill="${accent}" stroke="#2e1b0f" stroke-width="1"/>
        </svg>`;
      }
      if (itemId.includes("jar")) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="8.2" y="5" width="7.6" height="2.6" rx="1" fill="${accent}" stroke="#2e1b0f" stroke-width="1"/>
          <path d="M8.5 7.6 H15.5 L17.4 13.5 C17.4 17 15.2 19 12 19 C8.8 19 6.6 17 6.6 13.5 Z" fill="${color}" stroke="#2e1b0f" stroke-width="1.2"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8.2 6 H15.8 L14.8 8.6 C17 10 18 12.2 17.6 15 C17.2 17.6 14.8 19 12 19 C9.2 19 6.8 17.6 6.4 15 C6 12.2 7 10 9.2 8.6 Z" fill="${color}" stroke="#2e1b0f" stroke-width="1.2"/>
        <ellipse cx="12" cy="6" rx="3.8" ry="1.4" fill="${accent}" stroke="#2e1b0f" stroke-width="0.9"/>
      </svg>`;

    case "hide":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 6 L10 7.2 L14 7.2 L17.5 6 L18.5 11.5 L17 18 L12 17 L7 18 L5.5 11.5 Z" fill="${color}" stroke="#2b1c0e" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M8.8 10.2 H15.2 M9.2 13.8 H14.8" stroke="${accent}" stroke-width="1" stroke-linecap="round" opacity="0.7"/>
      </svg>`;

    case "crop":
      if (itemId === "flour") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7.5 7.5 H16.5 L18 18.5 H6 Z" fill="${color}" stroke="#594f40" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M8 10.5 Q12 8.5 16 10.5" fill="none" stroke="${accent}" stroke-width="1.4"/>
          <circle cx="12" cy="14" r="2.2" fill="#d9b44a" opacity="0.7"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20 V6" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="9.2" cy="13.5" rx="2.8" ry="1.4" transform="rotate(-35 9.2 13.5)" fill="${accent}" stroke="#5c4514" stroke-width="0.9"/>
        <ellipse cx="14.8" cy="12" rx="2.8" ry="1.4" transform="rotate(35 14.8 12)" fill="${accent}" stroke="#5c4514" stroke-width="0.9"/>
        <ellipse cx="9.2" cy="9.5" rx="2.6" ry="1.3" transform="rotate(-35 9.2 9.5)" fill="${accent}" stroke="#5c4514" stroke-width="0.9"/>
        <ellipse cx="14.8" cy="8" rx="2.6" ry="1.3" transform="rotate(35 14.8 8)" fill="${accent}" stroke="#5c4514" stroke-width="0.9"/>
      </svg>`;

    case "gem":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <polygon points="12,3.8 18.5,9.5 15.6,19.2 8.4,19.2 5.5,9.5" fill="${color}" stroke="#1a1f24" stroke-width="1.2" stroke-linejoin="round"/>
        <polygon points="12,5.6 15.5,9.8 12,15.8 8.5,9.8" fill="${accent}" opacity="0.55"/>
      </svg>`;

    case "fish":
      if (itemId === "raw_shrimp") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 15.5 C4.2 11.2 7.2 6.4 12.6 6.8 C16.6 7.1 19 10 18.2 13.4 C17.6 15.8 15.4 16.4 14 14.8 C14.8 12.8 14 10.6 11.8 10.4 C9.6 10.2 8.4 12.2 9.4 14.6 Z" fill="${color}" stroke="#3d221c" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M8.8 15.4 L5.2 17.6 L7.6 18.8 Z" fill="${accent}" stroke="#3d221c" stroke-width="0.9"/>
          <circle cx="15.8" cy="10.4" r="0.9" fill="#1d1815"/>
        </svg>`;
      }
      if (itemId === "raw_lobster") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="13" rx="4.2" ry="6.2" fill="${color}" stroke="#2e1512" stroke-width="1.2"/>
          <path d="M9.5 18.5 L7.2 21 H16.8 L14.5 18.5 Z" fill="${accent}" stroke="#2e1512" stroke-width="1" stroke-linejoin="round"/>
          <path d="M8.6 9.8 L5 6.8 C4.6 4.8 6.4 3.8 8.2 5.2 L9.6 7.8 Z" fill="${color}" stroke="#2e1512" stroke-width="1"/>
          <path d="M15.4 9.8 L19 6.8 C19.4 4.8 17.6 3.8 15.8 5.2 L14.4 7.8 Z" fill="${color}" stroke="#2e1512" stroke-width="1"/>
        </svg>`;
      }
      if (itemId === "raw_shark") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.8 13 C7 7.8 13.8 7.6 18.2 12 C13.8 16.4 7 16.2 3.8 13 Z" fill="${color}" stroke="#1c242c" stroke-width="1.2"/>
          <path d="M9.5 9 L12 4.8 L14 8.8 Z" fill="${color}" stroke="#1c242c" stroke-width="1" stroke-linejoin="round"/>
          <path d="M17.8 12 L21.4 7.6 L20 12 L21.4 16.4 Z" fill="${accent}" stroke="#1c242c" stroke-width="1" stroke-linejoin="round"/>
          <circle cx="7.4" cy="12" r="0.9" fill="#182026"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 12 C7.5 6.5 14 6.5 17.5 12 C14 17.5 7.5 17.5 4 12 Z" fill="${color}" stroke="#1f2429" stroke-width="1.2"/>
        <path d="M17.2 12 L21 8.5 V15.5 Z" fill="${accent}" stroke="#1f2429" stroke-width="1"/>
        <circle cx="8" cy="11" r="1.2" fill="#182026"/>
      </svg>`;

    case "food":
      if (itemId === "bread") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 14.5 C4.5 9.2 8 6.8 12 6.8 C16 6.8 19.5 9.2 19.5 14.5 C19.5 16.5 17.8 17.5 15.8 17.5 H8.2 C6.2 17.5 4.5 16.5 4.5 14.5 Z" fill="${color}" stroke="#3a210f" stroke-width="1.2"/>
          <path d="M8.5 9.8 L10 12.2 M12 9.2 L13 12 M15.2 10 L15.8 12.4" stroke="${accent}" stroke-width="1.3" stroke-linecap="round"/>
        </svg>`;
      }
      if (itemId === "meat_pasty") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 15.5 C4.5 9.5 8 7 12 7 C16 7 19.5 9.5 20 15.5 C16.5 17.2 7.5 17.2 4 15.5 Z" fill="${color}" stroke="#3a210f" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M5.5 14.8 Q12 16.3 18.5 14.8" fill="none" stroke="${accent}" stroke-width="1.2" stroke-linecap="round" stroke-dasharray="2 1.6"/>
        </svg>`;
      }
      if (itemId.endsWith("_pie")) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="13.8" rx="8.6" ry="4.5" fill="#7d644c" stroke="#2c1d11" stroke-width="1.2"/>
          <ellipse cx="12" cy="12" rx="7.6" ry="3.8" fill="${color}" stroke="#3a210f" stroke-width="1.1"/>
          <ellipse cx="12" cy="11.6" rx="5.2" ry="2.2" fill="${accent}" opacity="0.65"/>
          <path d="M9.5 11.4 L14.5 11.4 M12 9.8 L12 13.2" stroke="#6e3c1b" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>
        </svg>`;
      }
      if (itemId === "cooked_shrimp") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 15.5 C4.2 11.2 7.2 6.4 12.6 6.8 C16.6 7.1 19 10 18.2 13.4 C17.6 15.8 15.4 16.4 14 14.8 C14.8 12.8 14 10.6 11.8 10.4 C9.6 10.2 8.4 12.2 9.4 14.6 Z" fill="${color}" stroke="#4a2214" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M10.5 7.4 L11.2 10.2 M14.2 7.6 L13.4 10.4" stroke="${accent}" stroke-width="1.1" stroke-linecap="round"/>
          <path d="M8.8 15.4 L5.2 17.6 L7.6 18.8 Z" fill="${accent}" stroke="#4a2214" stroke-width="0.9"/>
        </svg>`;
      }
      if (itemId === "cooked_chicken") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6.2 17.8 L9.8 14.2" stroke="#ebe4d5" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="5.2" cy="18.2" r="1.8" fill="#ebe4d5" stroke="#3a210f" stroke-width="0.9"/>
          <circle cx="6.8" cy="19.6" r="1.6" fill="#ebe4d5" stroke="#3a210f" stroke-width="0.9"/>
          <path d="M8.8 13.8 C7.8 9.8 11.4 5.6 15.8 6 C19 6.3 20.4 9.2 18.8 12.6 C17.5 15.3 13.5 16.8 10.6 15.2 Z" fill="${color}" stroke="#3a210f" stroke-width="1.2" stroke-linejoin="round"/>
          <path d="M12.2 8.8 Q15 7.5 17 9.8" stroke="${accent}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
        </svg>`;
      }
      if (itemId === "cooked_meat") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5.2 12.8 C5 8.2 9 5.8 13.8 6.4 C18.2 7 20.2 10.4 18.8 14.4 C17.6 17.6 13.4 18.8 9.4 17.8 C6.8 17.1 5.3 15.2 5.2 12.8 Z" fill="${color}" stroke="#2e150c" stroke-width="1.2"/>
          <circle cx="10.2" cy="11.8" r="2.1" fill="#ebe4d5" stroke="#3a210f" stroke-width="1"/>
          <path d="M13.5 9.2 L16.2 14.2 M15.6 8.4 L17.6 12" stroke="#3a1c10" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
        </svg>`;
      }
      if (itemId === "cooked_trout" || itemId === "cooked_salmon") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12 C7.5 6.8 14 6.8 17.5 12 C14 17.2 7.5 17.2 4 12 Z" fill="${color}" stroke="#2f1c12" stroke-width="1.2"/>
          <path d="M17.2 12 L21 8.5 V15.5 Z" fill="${accent}" stroke="#2f1c12" stroke-width="1"/>
          <path d="M9.5 9.5 L11 14.5 M12.5 9 L14 15" stroke="#4f2915" stroke-width="1.1" stroke-linecap="round" opacity="0.75"/>
          <circle cx="7.4" cy="11.2" r="1" fill="#182026"/>
        </svg>`;
      }
      if (itemId === "cooked_lobster") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <ellipse cx="12" cy="13" rx="4.2" ry="6.2" fill="${color}" stroke="#3a140e" stroke-width="1.2"/>
          <path d="M9.5 18.5 L7.2 21 H16.8 L14.5 18.5 Z" fill="${accent}" stroke="#3a140e" stroke-width="1" stroke-linejoin="round"/>
          <path d="M8.6 9.8 L5 6.8 C4.6 4.8 6.4 3.8 8.2 5.2 L9.6 7.8 Z" fill="${color}" stroke="#3a140e" stroke-width="1"/>
          <path d="M15.4 9.8 L19 6.8 C19.4 4.8 17.6 3.8 15.8 5.2 L14.4 7.8 Z" fill="${color}" stroke="#3a140e" stroke-width="1"/>
          <path d="M9.4 12 H14.6 M9.6 15 H14.4" stroke="#661d14" stroke-width="1"/>
        </svg>`;
      }
      if (itemId === "cooked_shark") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.8 13 C7 7.8 13.8 7.6 18.2 12 C13.8 16.4 7 16.2 3.8 13 Z" fill="${color}" stroke="#2f1c12" stroke-width="1.2"/>
          <path d="M9.5 9 L12 4.8 L14 8.8 Z" fill="${color}" stroke="#2f1c12" stroke-width="1" stroke-linejoin="round"/>
          <path d="M17.8 12 L21.4 7.6 L20 12 L21.4 16.4 Z" fill="${accent}" stroke="#2f1c12" stroke-width="1" stroke-linejoin="round"/>
          <path d="M9.5 10.2 L11 14.8 M13 9.8 L14.4 14.8" stroke="#4a2815" stroke-width="1.1" stroke-linecap="round"/>
        </svg>`;
      }
      if (itemId === "chicken_stew" || itemId === "fish_stew") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4.5 11.5 H19.5 C19.2 17 16 19.5 12 19.5 C8 19.5 4.8 17 4.5 11.5 Z" fill="#826247" stroke="#2c1d11" stroke-width="1.2"/>
          <ellipse cx="12" cy="11.5" rx="7.2" ry="2.8" fill="${color}" stroke="#3a210f" stroke-width="1.1"/>
          <circle cx="9.6" cy="11.2" r="1.2" fill="${accent}"/>
          <circle cx="13.8" cy="11.6" r="1.3" fill="${accent}"/>
          <path d="M9.5 7.8 Q10.2 6.2 9.5 5 M13.5 7.6 Q14.2 6 13.5 4.8" stroke="#e6dfd1" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0.75"/>
        </svg>`;
      }
      if (itemId === "pickled_shrimp") {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="7" y="7.5" width="10" height="12" rx="3" fill="#c7d6d8" fill-opacity="0.45" stroke="#3a2f28" stroke-width="1.2"/>
          <rect x="8.2" y="10.2" width="7.6" height="8" rx="1.6" fill="${color}" opacity="0.9"/>
          <rect x="8" y="4.8" width="8" height="3" rx="0.9" fill="#8c6239" stroke="#2c1d11" stroke-width="1.1"/>
          <path d="M10 13.6 Q12 11.6 14 13.6" stroke="${accent}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 13 C5 9.2 8.2 7 12 7.4 C15.8 7 19 9.2 18.5 13 C18.8 16.2 15.8 17.8 12 17.4 C8.2 17.8 5.2 16.2 5.5 13 Z" fill="${color}" stroke="#1c1816" stroke-width="1.2"/>
        <path d="M8.5 11.5 Q12 9.5 15.5 11.5" stroke="${accent}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0.6"/>
      </svg>`;

    case "wood_axe":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19 L14.5 9.5" stroke="#7d5330" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M12.5 7.5 L17 4.5 C19.5 6.8 19.5 10.2 17 12.5 L13 9.5 Z" fill="${color}" stroke="#221912" stroke-width="1.2"/>
        <path d="M16.5 5.4 C18.1 7.1 18.1 9.6 16.5 11.4" stroke="${accent}" stroke-width="1.1" fill="none"/>
      </svg>`;

    case "pickaxe":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 19 L14.5 9.5" stroke="#7d5330" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M8.5 6.2 Q14.5 3.2 20 8.8 L18.2 10.6 Q14.2 6.8 10.2 8.2 Z" fill="${color}" stroke="#221912" stroke-width="1.1"/>
        <path d="M9.6 6.8 Q14.4 4.8 18.4 8.7" stroke="${accent}" stroke-width="0.9" fill="none"/>
      </svg>`;

    case "knife":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 18.5 L10 14" stroke="#6b4527" stroke-width="3" stroke-linecap="round"/>
        <path d="M9.5 14.5 L18.5 5.5 L19.2 8.2 L12 15.5 Z" fill="${color}" stroke="#221912" stroke-width="1.1"/>
        <path d="M10.8 13.8 L17.8 6.8" stroke="${accent}" stroke-width="0.9"/>
      </svg>`;

    case "sword":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19 L8.5 15.5" stroke="#6b4527" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M7 13 L11 17" stroke="${accent}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M9.2 14.8 L18.6 5.4 L19.6 4.4 L18.6 7.4 L10.6 16.2 Z" fill="${color}" stroke="#221912" stroke-width="1.1"/>
        <path d="M10.6 14.2 L17.6 7.2" stroke="${accent}" stroke-width="0.9"/>
      </svg>`;

    case "mace":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19 L14 10" stroke="#6b4527" stroke-width="2.7" stroke-linecap="round"/>
        <circle cx="16.2" cy="7.8" r="4.1" fill="${color}" stroke="#221912" stroke-width="1.2"/>
        <path d="M16.2 2.4 L17.1 5 M21.6 7.8 L19 8.7 M12.2 3.8 L14 5.8 M20.2 11.8 L18.2 9.8" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="15.2" cy="6.8" r="1.2" fill="${accent}" opacity="0.7"/>
      </svg>`;

    case "battle_axe":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19 L17 7" stroke="#5e3d24" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M11 6.5 C13.5 3.8 17.5 4.2 19.5 7 L16 10.5 Z" fill="${color}" stroke="#221912" stroke-width="1.1"/>
        <path d="M17.5 13 C20.2 10.5 19.8 6.5 17 4.5 L13.5 8 Z" fill="${color}" stroke="#221912" stroke-width="1.1"/>
        <circle cx="15" cy="9" r="1.4" fill="${accent}"/>
      </svg>`;

    case "round_shield":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="${color}" stroke="#2c1d11" stroke-width="1.5"/>
        <circle cx="12" cy="12" r="5.5" fill="none" stroke="${accent}" stroke-width="1" stroke-dasharray="2 2"/>
        <circle cx="12" cy="12" r="2.2" fill="#8b9198" stroke="#221912" stroke-width="1"/>
      </svg>`;

    case "battle_shield":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 5.5 H18.5 V11.5 C18.5 15.8 15.5 18.8 12 20 C8.5 18.8 5.5 15.8 5.5 11.5 Z" fill="${color}" stroke="#1f1a15" stroke-width="1.3"/>
        <path d="M12 6.8 V18.5" stroke="${accent}" stroke-width="1.2"/>
        <path d="M7 11.2 H17" stroke="${accent}" stroke-width="1.2"/>
      </svg>`;

    case "kite_shield":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 4.2 H17.5 L16.2 13.5 L12 21 L7.8 13.5 Z" fill="${color}" stroke="#1f1a15" stroke-width="1.3"/>
        <path d="M8.5 6.2 H15.5 L14.5 13 L12 18.2 L9.5 13 Z" fill="none" stroke="${accent}" stroke-width="1"/>
        <circle cx="12" cy="9.5" r="1.4" fill="${accent}"/>
      </svg>`;

    case "bow":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14.5 4 C7.5 7 7.5 17 14.5 20" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M14.5 4 C9 7.2 9 16.8 14.5 20" fill="none" stroke="${accent}" stroke-width="0.9" stroke-linecap="round"/>
        <line x1="14.5" y1="4.4" x2="14.5" y2="19.6" stroke="#e5dcc8" stroke-width="1.2"/>
      </svg>`;

    case "arrow":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <line x1="5.5" y1="18.5" x2="16.8" y2="7.2" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M19.5 4.5 L13.8 6.4 L17.6 10.2 Z" fill="${accent}" stroke="#1f1912" stroke-width="0.9"/>
        <path d="M5.2 18.8 L3.2 16.6 M5.2 18.8 L7.4 20.8" stroke="#e8e0d2" stroke-width="1.4" stroke-linecap="round"/>
      </svg>`;

    case "helmet":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 13.5 C6 8 8.7 4.8 12 4.8 C15.3 4.8 18 8 18 13.5 V18.2 H14.5 V13.8 H9.5 V18.2 H6 Z" fill="${color}" stroke="#1f1a15" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M8.5 9.2 H15.5" stroke="${accent}" stroke-width="1.2" stroke-linecap="round"/>
        <rect x="9.5" y="10.8" width="5" height="2" rx="0.6" fill="#1e1b18"/>
      </svg>`;

    case "platebody":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5.2 L4.2 7.5 L5.5 12.2 L8 11.4 V19 H16 V11.4 L18.5 12.2 L19.8 7.5 L16 5.2 L14.2 6.8 H9.8 Z" fill="${color}" stroke="#1f1a15" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M12 7 V18.2" stroke="${accent}" stroke-width="1.1"/>
        <path d="M8.5 10.8 H15.5" stroke="${accent}" stroke-width="1.1"/>
      </svg>`;

    case "platelegs":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.5 4.8 H16.5 L17.2 19 H13.4 L12 10.8 L10.6 19 H6.8 Z" fill="${color}" stroke="#1f1a15" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M7.8 7.4 H16.2" stroke="${accent}" stroke-width="1.1"/>
      </svg>`;

    case "cape":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 4.8 H15 L17.8 19.5 L12 17.5 L6.2 19.5 Z" fill="${color}" stroke="#1d241e" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M9.6 5.6 H14.4" stroke="${accent}" stroke-width="1.5" stroke-linecap="round"/>
        <circle cx="12" cy="6.2" r="1.2" fill="${accent}"/>
      </svg>`;

    case "necklace":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7.2 5.5 C7.2 12.5 16.8 12.5 16.8 5.5" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M12 11.2 L14.8 15 L12 18.8 L9.2 15 Z" fill="${color}" stroke="#2b2118" stroke-width="1.2" stroke-linejoin="round"/>
      </svg>`;

    case "rune":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 7.5 C6.5 5 9 4 12 4 C15 4 17.5 5 17.5 7.5 L18.2 16 C18.2 18.5 15.5 20 12 20 C8.5 20 5.8 18.5 5.8 16 Z" fill="${color}" stroke="#2b2a29" stroke-width="1.3" stroke-linejoin="round"/>
        <circle cx="12" cy="12" r="3.4" fill="${accent}" opacity="0.9"/>
        <path d="M12 9.4 L14 12 L12 14.6 L10 12 Z" fill="#ffffff" opacity="0.55"/>
      </svg>`;

    case "rune_pouch":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9.2 5.2 L12 6.8 L14.8 5.2 L13.8 8 H10.2 Z" fill="${color}" stroke="#1f1726" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M8.5 8 H15.5 C17.8 10 18.8 13.4 18 16.5 C17.2 18.8 14.8 19.8 12 19.8 C9.2 19.8 6.8 18.8 6 16.5 C5.2 13.4 6.2 10 8.5 8 Z" fill="${color}" stroke="#1f1726" stroke-width="1.3" stroke-linejoin="round"/>
        <line x1="8.6" y1="8.5" x2="15.4" y2="8.5" stroke="${accent}" stroke-width="1.3"/>
        <path d="M12 11.4 L14 14 L12 16.6 L10 14 Z" fill="${accent}" opacity="0.92"/>
      </svg>`;

    case "coins":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="10.2" cy="14.2" rx="5.5" ry="4.4" fill="${color}" stroke="#3b2b08" stroke-width="1.2"/>
        <ellipse cx="10.2" cy="13" rx="3.8" ry="2.6" fill="${accent}" opacity="0.6"/>
        <ellipse cx="14" cy="10" rx="5.5" ry="4.4" fill="${color}" stroke="#3b2b08" stroke-width="1.2"/>
        <ellipse cx="14" cy="9.2" rx="3.6" ry="2.4" fill="${accent}" opacity="0.72"/>
        <circle cx="14" cy="9.2" r="1.4" fill="${color}" opacity="0.8"/>
      </svg>`;

    case "coin_pouch":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9.2 5.2 L12 6.8 L14.8 5.2 L13.8 8 H10.2 Z" fill="${color}" stroke="#2b1b0a" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M8.5 8 H15.5 C17.8 10 18.8 13.4 18 16.5 C17.2 18.8 14.8 19.8 12 19.8 C9.2 19.8 6.8 18.8 6 16.5 C5.2 13.4 6.2 10 8.5 8 Z" fill="${color}" stroke="#2b1b0a" stroke-width="1.3" stroke-linejoin="round"/>
        <line x1="8.6" y1="8.5" x2="15.4" y2="8.5" stroke="${accent}" stroke-width="1.3"/>
        <circle cx="12" cy="14" r="3" fill="${accent}" stroke="#3b2b08" stroke-width="0.9"/>
      </svg>`;

    case "staff":
      if (itemId.endsWith("_wand")) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true">
          <line x1="6.8" y1="18.6" x2="15.6" y2="9.2" stroke="${color}" stroke-width="2" stroke-linecap="round"/>
          <polygon points="17.5,4.2 18.7,7 21.5,7.2 19.3,9 20,11.8 17.5,10.2 15,11.8 15.7,9 13.5,7.2 16.3,7" fill="${accent}" stroke="#242024" stroke-width="0.8" stroke-linejoin="round"/>
        </svg>`;
      }
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <line x1="6.2" y1="19.2" x2="15.8" y2="7.6" stroke="${color}" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="17.2" cy="5.8" r="3.1" fill="${accent}" stroke="#242024" stroke-width="1.1"/>
        <circle cx="16.4" cy="4.9" r="1" fill="#ffffff" opacity="0.7"/>
      </svg>`;

    case "spellbook":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="6" y="4.5" width="12" height="15" rx="1.6" fill="${color}" stroke="#1f1b24" stroke-width="1.3"/>
        <line x1="8.6" y1="4.5" x2="8.6" y2="19.5" stroke="${accent}" stroke-width="1.2"/>
        <path d="M13 8.5 L15.4 12 L13 15.5 L10.6 12 Z" fill="${accent}" opacity="0.9"/>
      </svg>`;

    case "robe_hat":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="17.2" rx="8.2" ry="2.6" fill="${color}" stroke="#1a1f2b" stroke-width="1.2"/>
        <path d="M7.5 16.5 L12.6 4.2 L16.5 16.5 Z" fill="${color}" stroke="#1a1f2b" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M8.8 14.5 H15.6" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>
      </svg>`;

    case "robe_top":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 5.2 L5 8.5 L6.8 11.4 L8.4 10.2 V19.2 H15.6 V10.2 L17.2 11.4 L19 8.5 L16 5.2 L12 6.8 Z" fill="${color}" stroke="#1a1f2b" stroke-width="1.2" stroke-linejoin="round"/>
        <line x1="12" y1="6.8" x2="12" y2="19.2" stroke="${accent}" stroke-width="1.3"/>
      </svg>`;

    case "robe_bottom":
      return `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 4.8 H16 L18 19.2 H6 Z" fill="${color}" stroke="#1a1f2b" stroke-width="1.2" stroke-linejoin="round"/>
        <path d="M7.6 7.8 H16.4" stroke="${accent}" stroke-width="1.4"/>
        <line x1="12" y1="8.2" x2="12" y2="18.8" stroke="${accent}" stroke-width="1" opacity="0.7"/>
      </svg>`;
  }
}
