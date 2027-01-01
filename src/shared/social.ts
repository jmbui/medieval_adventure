export type ParsedChatCommand =
  | { readonly kind: "empty" }
  | { readonly kind: "say"; readonly body: string }
  | { readonly kind: "who" }
  | { readonly kind: "trade"; readonly targetName: string }
  | { readonly kind: "trade_usage" }
  | { readonly kind: "whisper"; readonly targetName: string; readonly body: string }
  | { readonly kind: "whisper_usage" };

/**
 * Parses a raw chat bar submission into a public message, `/who` query,
 * `/trade <name>` request, or direct whisper (`/w`, `/whisper`, `/msg`, `/tell`).
 * Supports quoted multi-word names such as `/w "Guest 2" hello`.
 */
export function parseChatCommand(raw: string): ParsedChatCommand {
  const trimmed = raw.trim().slice(0, 140);
  if (trimmed.length === 0) {
    return { kind: "empty" };
  }

  if (/^\/who$/i.test(trimmed)) {
    return { kind: "who" };
  }

  const tradeMatch = trimmed.match(/^\/trade\b\s*(.*)$/i);
  if (tradeMatch) {
    const rest = tradeMatch[1].trim();
    if (rest.length === 0) {
      return { kind: "trade_usage" };
    }
    const cleanTarget = rest.startsWith('"') && rest.endsWith('"') && rest.length > 2
      ? rest.slice(1, -1).trim()
      : rest;
    if (!cleanTarget) {
      return { kind: "trade_usage" };
    }
    return { kind: "trade", targetName: cleanTarget };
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

  return { kind: "say", body: trimmed };
}
