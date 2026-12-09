import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import {
  BOT_MEMORY_FILE_ENV,
  BOT_NAME_ENV,
  formatBotMemoryMarkdown,
  MAX_BOT_MEMORIES,
  normalizeMemoryText,
  parseBotMemoryMarkdown,
} from "../src/shared/bot-memory/botMemoryFormat.js";
import type { BotMemoryItem } from "../src/shared/model/botModel.js";

interface ExtensionApi {
  registerTool<Params extends Record<string, unknown>>(tool: {
    name: string;
    label: string;
    description: string;
    parameters: Record<string, unknown>;
    execute(toolCallId: string, params: Params): Promise<{ content: { type: "text"; text: string }[]; details?: unknown }>;
  }): void;
}

async function readItems(memoryFile: string): Promise<BotMemoryItem[]> {
  try {
    return parseBotMemoryMarkdown(await readFile(memoryFile, "utf8"), Date.now());
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return [];
    throw error;
  }
}

async function writeItems(memoryFile: string, botName: string, items: readonly BotMemoryItem[]): Promise<void> {
  await mkdir(dirname(memoryFile), { recursive: true });
  const tmpPath = `${memoryFile}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmpPath, formatBotMemoryMarkdown(botName, items), "utf8");
  await rename(tmpPath, memoryFile);
}

function textResult(text: string, details?: unknown) {
  return { content: [{ type: "text" as const, text }], ...(details !== undefined ? { details } : {}) };
}

export default function botMemoryExtension(pi: ExtensionApi) {
  const memoryFile = process.env[BOT_MEMORY_FILE_ENV]?.trim();
  if (!memoryFile) return;
  const botName = process.env[BOT_NAME_ENV]?.trim() || "Bot";

  pi.registerTool<{ query?: string }>({
    name: "bot_memory_read",
    label: "Read Bot Memory",
    description: "Read this Bot's persistent long-term memories. Optional substring query filters entries.",
    parameters: {
      type: "object",
      properties: {
        query: { type: "string", description: "Optional case-insensitive substring filter" },
      },
      additionalProperties: false,
    },
    async execute(_toolCallId, params) {
      const items = await readItems(memoryFile);
      const needle = params?.query?.trim().toLowerCase() ?? "";
      const matched = needle ? items.filter((item) => item.text.toLowerCase().includes(needle)) : items;
      if (matched.length === 0) {
        return textResult(needle ? `No memories matching "${params.query}".` : "No long-term memories recorded yet.", { count: 0 });
      }
      const lines = matched.map((item) => `- [${item.id}] ${item.text}`).join("\n");
      return textResult(lines, { count: matched.length, total: items.length });
    },
  });

  pi.registerTool<{ text: string }>({
    name: "bot_memory_remember",
    label: "Save Bot Memory",
    description: "Save one concise durable fact, preference, or project convention into this Bot's long-term memory.",
    parameters: {
      type: "object",
      properties: {
        text: { type: "string", description: "Single-line durable fact to remember across future conversations" },
      },
      required: ["text"],
      additionalProperties: false,
    },
    async execute(_toolCallId, params) {
      const text = normalizeMemoryText(params.text ?? "");
      if (!text) return textResult("Error: memory text cannot be empty.");
      const items = await readItems(memoryFile);
      const duplicate = items.find((item) => item.text.toLowerCase() === text.toLowerCase());
      if (duplicate) return textResult(`Already remembered as [${duplicate.id}]: ${duplicate.text}`, { id: duplicate.id, duplicated: true });
      const entry: BotMemoryItem = { id: `mem_${randomBytes(5).toString("hex")}`, text, updatedAt: Date.now() };
      const next = [...items, entry].slice(-MAX_BOT_MEMORIES);
      await writeItems(memoryFile, botName, next);
      return textResult(`Remembered [${entry.id}]: ${entry.text}`, { id: entry.id, total: next.length });
    },
  });

  pi.registerTool<{ id?: string; match?: string }>({
    name: "bot_memory_forget",
    label: "Forget Bot Memory",
    description: "Remove an outdated memory by exact id (preferred) or case-insensitive substring match.",
    parameters: {
      type: "object",
      properties: {
        id: { type: "string", description: "Exact memory id shown in brackets, e.g. mem_a1b2c3d4e5" },
        match: { type: "string", description: "Case-insensitive substring to remove matching entries" },
      },
      additionalProperties: false,
    },
    async execute(_toolCallId, params) {
      const id = params?.id?.trim();
      const match = params?.match?.trim().toLowerCase();
      if (!id && !match) return textResult("Error: provide either `id` or `match`.");
      const items = await readItems(memoryFile);
      const next = items.filter((item) => {
        if (id && item.id === id) return false;
        if (match && item.text.toLowerCase().includes(match)) return false;
        return true;
      });
      const removed = items.length - next.length;
      if (removed === 0) return textResult("No matching memory entry found.", { removed: 0 });
      await writeItems(memoryFile, botName, next);
      return textResult(`Removed ${removed} memory ${removed === 1 ? "entry" : "entries"}.`, { removed, total: next.length });
    },
  });
}
