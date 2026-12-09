import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import botMemoryExtension from "../../pi-extensions/bot-memory.js";
import { BotStore } from "../../src/extension/bots/BotStore.js";
import {
  BOT_MEMORY_FILE_ENV,
  BOT_NAME_ENV,
  buildBotSystemPrompt,
  parseBotMemoryMarkdown,
} from "../../src/shared/bot-memory/botMemoryFormat.js";

let root: string;
let store: BotStore;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "pi-bot-store-"));
  store = new BotStore(() => join(root, "bots"));
});

afterEach(async () => {
  delete process.env[BOT_MEMORY_FILE_ENV];
  delete process.env[BOT_NAME_ENV];
  await rm(root, { recursive: true, force: true });
});

describe("botMemoryFormat", () => {
  it("parses both structured and hand-edited markdown bullets", () => {
    const parsed = parseBotMemoryMarkdown([
      "# Mori 助手 · Memory",
      "",
      "- [mem_a1] 默认使用 MI350X bench 脚本",
      "- 手动写的条目没有 id",
      "* 星号条目也支持",
    ].join("\n"));

    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({ id: "mem_a1", text: "默认使用 MI350X bench 脚本" });
    expect(parsed[1]?.id).toMatch(/^m[a-z0-9]+$/);
    expect(parsed[1]?.text).toBe("手动写的条目没有 id");
    expect(parsed[2]?.text).toBe("星号条目也支持");
  });

  it("embeds identity, instructions, and current memories into the system prompt", () => {
    const prompt = buildBotSystemPrompt(
      { name: "Mori 助手", role: "内核性能分析", instructions: "回答先给结论" },
      [{ id: "mem_1", text: "优先检查 SDMA 路径", updatedAt: 1 }],
    );

    expect(prompt).toContain("Name: Mori 助手");
    expect(prompt).toContain("Role: 内核性能分析");
    expect(prompt).toContain("回答先给结论");
    expect(prompt).toContain("- [mem_1] 优先检查 SDMA 路径");
    expect(prompt).toContain("bot_memory_remember");
  });
});

describe("BotStore", () => {
  it("creates, updates, archives parts, manages memories, and deletes a bot", async () => {
    const created = await store.create({
      name: "Mori 内核助手",
      role: "MI350X 算子分析",
      instructions: "先查源码再结论",
      color: "#3b82f6",
      cwd: "/work/mori",
      model: "anthropic/claude-opus-4-6",
      thinkingLevel: "high",
    });

    expect(await store.list()).toHaveLength(1);
    const updated = await store.update(created.id, { cwd: "", role: "内核排障" });
    expect(updated.cwd).toBeUndefined();
    expect(updated.role).toBe("内核排障");

    const added = await store.addMemory(created.id, "SDMA 与 LSA 拐点在 N=64");
    const dup = await store.addMemory(created.id, "sdma 与 lsa 拐点在 n=64");
    expect(dup.items).toHaveLength(1);
    expect(dup.item.id).toBe(added.item.id);

    const edited = await store.editMemory(created.id, added.item.id, "SDMA 与 LSA 拐点在 N=32~64");
    expect(edited[0]?.text).toBe("SDMA 与 LSA 拐点在 N=32~64");

    await store.setCurrentSession(created.id, "/pi/part-1.jsonl");
    const archived = await store.archiveCurrentPart(created.id, "第一段");
    expect(archived?.currentSessionFile).toBeUndefined();
    expect(archived?.pastParts).toHaveLength(1);
    expect(archived?.pastParts[0]).toMatchObject({ path: "/pi/part-1.jsonl", title: "第一段" });

    const remaining = await store.deleteMemory(created.id, added.item.id);
    expect(remaining).toHaveLength(0);

    expect(await store.delete(created.id)).toBe(true);
    expect(await store.list()).toHaveLength(0);
  });

  it("rejects path-traversal bot ids", async () => {
    expect(await store.get("../escape")).toBeNull();
    expect(await store.delete("../escape")).toBe(false);
    expect(() => store.memoryFilePath("../escape")).toThrow("Invalid bot id");
  });
});

describe("bot-memory pi extension", () => {
  it("reads, remembers, deduplicates, and forgets memories on the same memory.md file", async () => {
    const bot = await store.create({
      name: "排障专家",
      role: "CloudML",
      instructions: "",
      color: "#f59e0b",
    });
    const memoryFile = store.memoryFilePath(bot.id);
    process.env[BOT_MEMORY_FILE_ENV] = memoryFile;
    process.env[BOT_NAME_ENV] = bot.name;

    type RegisteredTool = {
      name: string;
      execute(id: string, params: Record<string, unknown>): Promise<{ content: { type: "text"; text: string }[]; details?: unknown }>;
    };
    const tools = new Map<string, RegisteredTool>();
    botMemoryExtension({
      registerTool(tool) {
        tools.set(tool.name, {
          name: tool.name,
          execute: (id, params) => tool.execute(id, params as never),
        });
      },
    });

    expect([...tools.keys()]).toEqual(["bot_memory_read", "bot_memory_remember", "bot_memory_forget"]);

    const saveRes = await tools.get("bot_memory_remember")!.execute("c1", { text: "优先用 aie-apiserver 查排队" });
    expect(saveRes.content[0]?.text).toContain("Remembered");
    const dupRes = await tools.get("bot_memory_remember")!.execute("c2", { text: "优先用 aie-apiserver 查排队" });
    expect(dupRes.content[0]?.text).toContain("Already remembered");

    const readRes = await tools.get("bot_memory_read")!.execute("c3", { query: "aie-apiserver" });
    expect(readRes.content[0]?.text).toContain("优先用 aie-apiserver 查排队");

    const persisted = await store.readMemories(bot.id);
    expect(persisted).toHaveLength(1);
    const rawMd = await readFile(memoryFile, "utf8");
    expect(rawMd).toContain("优先用 aie-apiserver 查排队");

    const forgetRes = await tools.get("bot_memory_forget")!.execute("c4", { id: persisted[0]!.id });
    expect(forgetRes.content[0]?.text).toContain("Removed 1");
    expect(await store.readMemories(bot.id)).toHaveLength(0);
  });
});
