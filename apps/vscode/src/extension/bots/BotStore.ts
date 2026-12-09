import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import type { ThinkingLevel } from "@frostime/pi-rpc";

import {
  formatBotMemoryMarkdown,
  MAX_BOT_MEMORIES,
  normalizeMemoryText,
  parseBotMemoryMarkdown,
} from "../../shared/bot-memory/botMemoryFormat.js";
import {
  BOT_COLOR_PALETTE,
  type BotCreateInput,
  type BotMemoryItem,
  type BotPastPartView,
  type BotUpdateInput,
} from "../../shared/model/botModel.js";

export interface StoredBotRecord {
  id: string;
  name: string;
  role: string;
  instructions: string;
  color: string;
  cwd?: string;
  model?: string;
  thinkingLevel?: ThinkingLevel;
  currentSessionFile?: string;
  pastParts: BotPastPartView[];
  createdAt: number;
  updatedAt: number;
}

const VALID_ID = /^[a-zA-Z0-9_-]{3,64}$/;
const MAX_PAST_PARTS = 50;

export function defaultBotsRoot(): string {
  const agentDir = process.env.PI_CODING_AGENT_DIR?.trim() || join(homedir(), ".pi", "agent");
  return resolve(agentDir, "bots");
}

function assertBotId(botId: string): void {
  if (!VALID_ID.test(botId)) throw new Error(`Invalid bot id: ${botId}`);
}

function newId(prefix: string): string {
  return `${prefix}_${randomBytes(5).toString("hex")}`;
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  await writeFile(tmpPath, content, "utf8");
  await rename(tmpPath, filePath);
}

function parseProfile(raw: unknown): StoredBotRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Record<string, unknown>;
  if (typeof candidate.id !== "string" || !VALID_ID.test(candidate.id)) return null;
  if (typeof candidate.name !== "string" || !candidate.name.trim()) return null;
  const pastParts: BotPastPartView[] = Array.isArray(candidate.pastParts)
    ? candidate.pastParts
        .filter((entry): entry is BotPastPartView =>
          Boolean(entry) && typeof entry === "object"
          && typeof (entry as BotPastPartView).path === "string"
          && typeof (entry as BotPastPartView).title === "string"
          && typeof (entry as BotPastPartView).archivedAt === "number")
    : [];
  return {
    id: candidate.id,
    name: candidate.name.trim(),
    role: typeof candidate.role === "string" ? candidate.role : "",
    instructions: typeof candidate.instructions === "string" ? candidate.instructions : "",
    color: typeof candidate.color === "string" && candidate.color.trim() ? candidate.color.trim() : BOT_COLOR_PALETTE[0],
    ...(typeof candidate.cwd === "string" && candidate.cwd.trim() ? { cwd: candidate.cwd.trim() } : {}),
    ...(typeof candidate.model === "string" && candidate.model.trim() ? { model: candidate.model.trim() } : {}),
    ...(typeof candidate.thinkingLevel === "string" && candidate.thinkingLevel.trim()
      ? { thinkingLevel: candidate.thinkingLevel as ThinkingLevel }
      : {}),
    ...(typeof candidate.currentSessionFile === "string" && candidate.currentSessionFile.trim()
      ? { currentSessionFile: candidate.currentSessionFile.trim() }
      : {}),
    pastParts,
    createdAt: typeof candidate.createdAt === "number" ? candidate.createdAt : Date.now(),
    updatedAt: typeof candidate.updatedAt === "number" ? candidate.updatedAt : Date.now(),
  };
}

export class BotStore {
  readonly #rootProvider: () => string;
  readonly #writeQueues = new Map<string, Promise<unknown>>();

  constructor(rootProvider: () => string = defaultBotsRoot) {
    this.#rootProvider = rootProvider;
  }

  #serialized<T>(botId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.#writeQueues.get(botId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(operation);
    this.#writeQueues.set(botId, next);
    const cleanup = (): void => {
      if (this.#writeQueues.get(botId) === next) this.#writeQueues.delete(botId);
    };
    void next.then(cleanup, cleanup);
    return next;
  }

  get root(): string {
    return this.#rootProvider();
  }

  botDirectory(botId: string): string {
    assertBotId(botId);
    return join(this.root, botId);
  }

  profileFilePath(botId: string): string {
    return join(this.botDirectory(botId), "profile.json");
  }

  memoryFilePath(botId: string): string {
    return join(this.botDirectory(botId), "memory.md");
  }

  async list(): Promise<StoredBotRecord[]> {
    let entries: string[];
    try {
      entries = await readdir(this.root);
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return [];
      throw error;
    }
    const records = await Promise.all(
      entries.filter((entry) => VALID_ID.test(entry)).map((entry) => this.get(entry)),
    );
    return records
      .filter((record): record is StoredBotRecord => record !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
  }

  async get(botId: string): Promise<StoredBotRecord | null> {
    if (!VALID_ID.test(botId)) return null;
    try {
      const raw = await readFile(this.profileFilePath(botId), "utf8");
      return parseProfile(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  async create(input: BotCreateInput): Promise<StoredBotRecord> {
    const name = input.name.trim();
    if (!name) throw new Error("Bot name cannot be empty.");
    const now = Date.now();
    const record: StoredBotRecord = {
      id: newId("bot"),
      name,
      role: input.role.trim(),
      instructions: input.instructions.trim(),
      color: input.color.trim() || BOT_COLOR_PALETTE[0],
      ...(input.cwd?.trim() ? { cwd: input.cwd.trim() } : {}),
      ...(input.model?.trim() ? { model: input.model.trim() } : {}),
      ...(input.thinkingLevel ? { thinkingLevel: input.thinkingLevel } : {}),
      pastParts: [],
      createdAt: now,
      updatedAt: now,
    };
    const dir = this.botDirectory(record.id);
    await mkdir(dir, { recursive: true });
    await atomicWrite(this.profileFilePath(record.id), `${JSON.stringify(record, null, 2)}\n`);
    await atomicWrite(this.memoryFilePath(record.id), formatBotMemoryMarkdown(record.name, []));
    return record;
  }

  async update(botId: string, patch: BotUpdateInput): Promise<StoredBotRecord> {
    return this.#serialized(botId, async () => {
      const current = await this.get(botId);
      if (!current) throw new Error(`Bot not found: ${botId}`);
      const nextName = patch.name !== undefined ? patch.name.trim() : current.name;
      if (!nextName) throw new Error("Bot name cannot be empty.");
      const nextCwd = patch.cwd !== undefined ? patch.cwd.trim() || undefined : current.cwd;
      const nextModel = patch.model !== undefined ? patch.model.trim() || undefined : current.model;
      const nextThinking = patch.thinkingLevel !== undefined
        ? (patch.thinkingLevel || undefined)
        : current.thinkingLevel;

      const updated: StoredBotRecord = {
        ...current,
        name: nextName,
        role: patch.role !== undefined ? patch.role.trim() : current.role,
        instructions: patch.instructions !== undefined ? patch.instructions.trim() : current.instructions,
        color: patch.color !== undefined ? (patch.color.trim() || current.color) : current.color,
        updatedAt: Date.now(),
      };
      if (nextCwd) updated.cwd = nextCwd;
      else delete updated.cwd;
      if (nextModel) updated.model = nextModel;
      else delete updated.model;
      if (nextThinking) updated.thinkingLevel = nextThinking;
      else delete updated.thinkingLevel;

      await atomicWrite(this.profileFilePath(botId), `${JSON.stringify(updated, null, 2)}\n`);
      return updated;
    });
  }

  async delete(botId: string): Promise<boolean> {
    if (!VALID_ID.test(botId)) return false;
    return this.#serialized(botId, async () => {
      const existing = await this.get(botId);
      if (!existing) return false;
      await rm(this.botDirectory(botId), { recursive: true, force: true });
      return true;
    });
  }

  async setCurrentSession(botId: string, sessionFile: string): Promise<StoredBotRecord | null> {
    return this.#serialized(botId, async () => {
      const current = await this.get(botId);
      if (!current) return null;
      if (current.currentSessionFile === sessionFile) return current;
      const updated: StoredBotRecord = {
        ...current,
        currentSessionFile: sessionFile,
        pastParts: current.pastParts.filter((part) => part.path !== sessionFile),
        updatedAt: Date.now(),
      };
      await atomicWrite(this.profileFilePath(botId), `${JSON.stringify(updated, null, 2)}\n`);
      return updated;
    });
  }

  async touch(botId: string): Promise<void> {
    await this.#serialized(botId, async () => {
      const current = await this.get(botId);
      if (!current) return;
      const updated: StoredBotRecord = { ...current, updatedAt: Date.now() };
      await atomicWrite(this.profileFilePath(botId), `${JSON.stringify(updated, null, 2)}\n`);
    });
  }

  async archiveCurrentPart(botId: string, title?: string): Promise<StoredBotRecord | null> {
    return this.#serialized(botId, async () => {
      const current = await this.get(botId);
      if (!current) return null;
      const now = Date.now();
      const pastParts = [...current.pastParts];
      if (current.currentSessionFile) {
        const entryTitle = title?.trim() || `历史片段 ${new Date(now).toLocaleString()}`;
        const filtered = pastParts.filter((part) => part.path !== current.currentSessionFile);
        filtered.unshift({ path: current.currentSessionFile, title: entryTitle, archivedAt: now });
        pastParts.splice(0, pastParts.length, ...filtered.slice(0, MAX_PAST_PARTS));
      }
      const updated: StoredBotRecord = {
        ...current,
        pastParts,
        updatedAt: now,
      };
      delete updated.currentSessionFile;
      await atomicWrite(this.profileFilePath(botId), `${JSON.stringify(updated, null, 2)}\n`);
      return updated;
    });
  }

  async readMemories(botId: string): Promise<BotMemoryItem[]> {
    if (!VALID_ID.test(botId)) return [];
    const file = this.memoryFilePath(botId);
    try {
      const [raw, info] = await Promise.all([readFile(file, "utf8"), stat(file)]);
      return parseBotMemoryMarkdown(raw, Math.trunc(info.mtimeMs));
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return [];
      throw error;
    }
  }

  async addMemory(botId: string, rawText: string): Promise<{ item: BotMemoryItem; items: BotMemoryItem[] }> {
    return this.#serialized(botId, async () => {
      const bot = await this.get(botId);
      if (!bot) throw new Error(`Bot not found: ${botId}`);
      const text = normalizeMemoryText(rawText);
      if (!text) throw new Error("Memory text cannot be empty.");
      const items = await this.readMemories(botId);
      const existing = items.find((entry) => entry.text.toLowerCase() === text.toLowerCase());
      if (existing) return { item: existing, items };
      const item: BotMemoryItem = { id: newId("mem"), text, updatedAt: Date.now() };
      const next = [...items, item].slice(-MAX_BOT_MEMORIES);
      await this.#writeMemories(bot, next);
      return { item, items: next };
    });
  }

  async editMemory(botId: string, memoryId: string, rawText: string): Promise<BotMemoryItem[]> {
    return this.#serialized(botId, async () => {
      const bot = await this.get(botId);
      if (!bot) throw new Error(`Bot not found: ${botId}`);
      const text = normalizeMemoryText(rawText);
      if (!text) throw new Error("Memory text cannot be empty.");
      const items = await this.readMemories(botId);
      const index = items.findIndex((entry) => entry.id === memoryId);
      if (index < 0) throw new Error(`Memory not found: ${memoryId}`);
      const next = items.map((entry, idx) => (idx === index ? { ...entry, text, updatedAt: Date.now() } : entry));
      await this.#writeMemories(bot, next);
      return next;
    });
  }

  async deleteMemory(botId: string, memoryId: string): Promise<BotMemoryItem[]> {
    return this.#serialized(botId, async () => {
      const bot = await this.get(botId);
      if (!bot) throw new Error(`Bot not found: ${botId}`);
      const items = await this.readMemories(botId);
      const next = items.filter((entry) => entry.id !== memoryId);
      if (next.length !== items.length) await this.#writeMemories(bot, next);
      return next;
    });
  }

  async #writeMemories(bot: StoredBotRecord, items: readonly BotMemoryItem[]): Promise<void> {
    await mkdir(this.botDirectory(bot.id), { recursive: true });
    await atomicWrite(this.memoryFilePath(bot.id), formatBotMemoryMarkdown(bot.name, items));
  }
}
