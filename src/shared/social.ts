export const MAX_SOCIAL_LIST_SIZE = 50;

export type ChatTextColor = "red" | "grn" | "blu";

export const CHAT_COLOR_BUBBLE_HEX: Record<ChatTextColor, string> = {
  red: "#c62828",
  grn: "#2e7d32",
  blu: "#1565c0"
};

export const CHAT_COLOR_LOG_HEX: Record<ChatTextColor, string> = {
  red: "#ff6b6b",
  grn: "#58d66d",
  blu: "#66b2ff"
};

/**
 * Extracts a secret color tag (`@red@`, `@grn@`, `@blu@`) anywhere in a chat
 * string and removes the tag from the visible message text.
 *
 * :param raw: Raw chat text.
 * :return: Extracted color code (if any) and cleaned text.
 */
export function extractChatColor(raw: string): {
  readonly color?: ChatTextColor;
  readonly text: string;
} {
  let color: ChatTextColor | undefined;
  const cleaned = raw.replace(/@(red|grn|blu)@/gi, (_match, code: string) => {
    color = code.toLowerCase() as ChatTextColor;
    return "";
  });
  return {
    ...(color ? { color } : {}),
    text: cleaned.trim()
  };
}

export type ParsedChatCommand =
  | { readonly kind: "empty" }
  | { readonly kind: "say"; readonly body: string; readonly color?: ChatTextColor }
  | { readonly kind: "who" }
  | { readonly kind: "friends" }
  | { readonly kind: "ignores" }
  | { readonly kind: "add_friend"; readonly targetName: string }
  | { readonly kind: "add_friend_usage" }
  | { readonly kind: "remove_friend"; readonly targetName: string }
  | { readonly kind: "remove_friend_usage" }
  | { readonly kind: "add_ignore"; readonly targetName: string }
  | { readonly kind: "add_ignore_usage" }
  | { readonly kind: "remove_ignore"; readonly targetName: string }
  | { readonly kind: "remove_ignore_usage" }
  | { readonly kind: "trade"; readonly targetName: string }
  | { readonly kind: "trade_usage" }
  | { readonly kind: "whisper"; readonly targetName: string; readonly body: string }
  | { readonly kind: "whisper_usage" };

/**
 * Strips quotes and invalid characters from a player name input.
 *
 * :param raw: Raw player name from chat command or saved data.
 * :return: Normalized player name (at most 18 characters).
 */
export function normalizePlayerName(raw: string): string {
  const trimmed = raw.trim();
  const unquoted =
    trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length > 2
      ? trimmed.slice(1, -1).trim()
      : trimmed;
  return unquoted.replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 18).trim();
}

/**
 * Deduplicates and sanitizes a saved friends or ignore list.
 *
 * :param list: Unknown value loaded from persistent storage.
 * :return: Sanitized, case-insensitively unique player name array.
 */
export function sanitizeSocialList(list: unknown): string[] {
  if (!Array.isArray(list)) {
    return [];
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of list) {
    if (typeof entry !== "string") {
      continue;
    }
    const clean = normalizePlayerName(entry);
    if (!clean) {
      continue;
    }
    const key = clean.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_SOCIAL_LIST_SIZE) {
      break;
    }
  }
  return result;
}

function parseSingleNameArg(rest: string): string {
  const trimmed = rest.trim();
  if (trimmed.length === 0) {
    return "";
  }
  return normalizePlayerName(trimmed);
}

/**
 * Parses a raw chat bar submission into a public message, `/who` query,
 * `/trade <name>` request, social list command, or direct whisper
 * (`/w`, `/whisper`, `/msg`, `/tell`). Supports quoted multi-word names
 * such as `/w "Guest 2" hello`.
 *
 * :param raw: Raw text entered into the chat input.
 * :return: Parsed command descriptor.
 */
export function parseChatCommand(raw: string): ParsedChatCommand {
  const trimmed = raw.trim().slice(0, 140);
  if (trimmed.length === 0) {
    return { kind: "empty" };
  }

  if (/^\/who$/i.test(trimmed)) {
    return { kind: "who" };
  }

  if (/^\/friends$/i.test(trimmed)) {
    return { kind: "friends" };
  }

  if (/^\/(?:ignorelist|ignores)$/i.test(trimmed)) {
    return { kind: "ignores" };
  }

  const addFriendMatch = trimmed.match(/^\/(?:addfriend|friend)\b\s*(.*)$/i);
  if (addFriendMatch) {
    const targetName = parseSingleNameArg(addFriendMatch[1]);
    return targetName ? { kind: "add_friend", targetName } : { kind: "add_friend_usage" };
  }

  const removeFriendMatch = trimmed.match(/^\/(?:unfriend|removefriend)\b\s*(.*)$/i);
  if (removeFriendMatch) {
    const targetName = parseSingleNameArg(removeFriendMatch[1]);
    return targetName ? { kind: "remove_friend", targetName } : { kind: "remove_friend_usage" };
  }

  const addIgnoreMatch = trimmed.match(/^\/(?:ignore|block)\b\s*(.*)$/i);
  if (addIgnoreMatch) {
    const targetName = parseSingleNameArg(addIgnoreMatch[1]);
    return targetName ? { kind: "add_ignore", targetName } : { kind: "add_ignore_usage" };
  }

  const removeIgnoreMatch = trimmed.match(/^\/(?:unignore|unblock)\b\s*(.*)$/i);
  if (removeIgnoreMatch) {
    const targetName = parseSingleNameArg(removeIgnoreMatch[1]);
    return targetName ? { kind: "remove_ignore", targetName } : { kind: "remove_ignore_usage" };
  }

  const tradeMatch = trimmed.match(/^\/trade\b\s*(.*)$/i);
  if (tradeMatch) {
    const targetName = parseSingleNameArg(tradeMatch[1]);
    return targetName ? { kind: "trade", targetName } : { kind: "trade_usage" };
  }

  const whisperMatch = trimmed.match(/^\/(?:w|whisper|msg|tell)\b\s*(.*)$/i);
  if (whisperMatch) {
    const rest = whisperMatch[1].trim();
    if (rest.length === 0) {
      return { kind: "whisper_usage" };
    }

    if (rest.startsWith('"')) {
      const closingQuote = rest.indexOf('"', 1);
      if (closingQuote <= 1) {
        return { kind: "whisper_usage" };
      }
      const targetName = rest.slice(1, closingQuote).trim();
      const body = rest.slice(closingQuote + 1).trim();
      if (!targetName || !body) {
        return { kind: "whisper_usage" };
      }
      return { kind: "whisper", targetName, body };
    }

    const firstSpace = rest.search(/\s/);
    if (firstSpace === -1) {
      return { kind: "whisper_usage" };
    }
    const targetName = rest.slice(0, firstSpace).trim();
    const body = rest.slice(firstSpace + 1).trim();
    if (!targetName || !body) {
      return { kind: "whisper_usage" };
    }
    return { kind: "whisper", targetName, body };
  }

  const extracted = extractChatColor(trimmed);
  if (extracted.text.length === 0) {
    return { kind: "empty" };
  }
  return {
    kind: "say",
    body: extracted.text,
    ...(extracted.color ? { color: extracted.color } : {})
  };
}
