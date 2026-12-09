import type { BotMemoryItem } from "../model/botModel.js";

export const BOT_MEMORY_FILE_ENV = "PI_BOT_MEMORY_FILE";
export const BOT_NAME_ENV = "PI_BOT_NAME";
export const MAX_BOT_MEMORIES = 80;
export const MAX_BOT_MEMORY_TEXT_LENGTH = 600;

const ENTRY_PATTERN = /^\s*[-*]\s+(?:\[([a-zA-Z0-9_-]{3,32})\]\s+)?(.+?)\s*$/;

function stableFallbackId(text: string, index: number): string {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `m${(hash >>> 0).toString(36)}${index}`;
}

export function normalizeMemoryText(raw: string): string {
  return raw.replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_BOT_MEMORY_TEXT_LENGTH);
}

/**
 * Parses `memory.md` into structured items. Accepts both `- [id] text` and hand-edited `- text`
 * bullet lines so users can freely edit the file in VS Code without breaking sync.
 */
export function parseBotMemoryMarkdown(raw: string, fallbackTimestamp = 0): BotMemoryItem[] {
  const items: BotMemoryItem[] = [];
  const seenIds = new Set<string>();
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const match = ENTRY_PATTERN.exec(lines[i] ?? "");
    if (!match) continue;
    const text = normalizeMemoryText(match[2] ?? "");
    if (!text) continue;
    let id = match[1] ?? stableFallbackId(text, i);
    while (seenIds.has(id)) id = `${id}_${i}`;
    seenIds.add(id);
    items.push({ id, text, updatedAt: fallbackTimestamp });
  }
  return items;
}

export function formatBotMemoryMarkdown(botName: string, items: readonly BotMemoryItem[]): string {
  const safeName = botName.trim() || "Bot";
  const header = `# ${safeName} · Memory\n\n<!-- Managed by Pi Coding Agent. Each bullet is one long-term memory entry. -->\n`;
  if (items.length === 0) return `${header}\n`;
  const body = items.map((item) => `- [${item.id}] ${normalizeMemoryText(item.text)}`).join("\n");
  return `${header}\n${body}\n`;
}

export function buildBotSystemPrompt(
  profile: { name: string; role: string; instructions: string },
  memories: readonly BotMemoryItem[],
): string {
  const lines: string[] = [
    `[Persistent Bot Identity]`,
    `Name: ${profile.name}`,
  ];
  if (profile.role.trim()) lines.push(`Role: ${profile.role.trim()}`);
  if (profile.instructions.trim()) {
    lines.push("", "Instructions:", profile.instructions.trim());
  }
  lines.push(
    "",
    "Long-term memory tools:",
    "- You have persistent memory across conversation parts via `bot_memory_read`, `bot_memory_remember`, and `bot_memory_forget`.",
    "- Save durable facts, user preferences, project conventions, and recurring gotchas when they emerge. Avoid saving transient single-turn details.",
  );
  if (memories.length > 0) {
    lines.push("", "Current long-term memories:");
    for (const item of memories) lines.push(`- [${item.id}] ${item.text}`);
  }
  return lines.join("\n");
}
