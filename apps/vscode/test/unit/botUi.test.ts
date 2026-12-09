// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { BotDetailsView, BotProfileView } from "../../src/shared/model/botModel.js";
import type { SessionSummaryView, WorkspaceFolderView } from "../../src/shared/model/sessionViewModel.js";

vi.mock("../../src/webview/bridge/vscodeBridge.js", () => ({
  postToHost: vi.fn(),
  onHostMessage: vi.fn(() => () => undefined),
  readWebviewState: vi.fn(() => ({})),
  patchWebviewState: vi.fn(),
}));

import BotDialog from "../../src/webview/features/bots/BotDialog.svelte";
import SessionSidebar from "../../src/webview/features/sessions/SessionSidebar.svelte";

const now = Date.now();
const folders: WorkspaceFolderView[] = [{ name: "mori", path: "/work/mori" }];

const sampleBot: BotProfileView = {
  id: "bot_1",
  name: "Mori 内核助手",
  role: "MI350X 算子分析",
  instructions: "先给结论",
  color: "#3b82f6",
  cwd: "/work/mori",
  pastParts: [{ path: "/pi/past-1.jsonl", title: "Mori 内核助手 · 昨天", archivedAt: now - 86_400_000 }],
  memoryCount: 1,
  status: "ready",
  updatedAt: now - 60_000,
};

const sampleDetails: BotDetailsView = {
  bot: sampleBot,
  memories: [{ id: "mem_1", text: "优先检查 SDMA 路径", updatedAt: now - 30_000 }],
  memoryFilePath: "/home/.pi/agent/bots/bot_1/memory.md",
};

const botOwnedSession: SessionSummaryView = {
  id: "s-bot",
  title: "Mori 内核助手",
  cwd: "/work/mori",
  status: "ready",
  isActive: true,
  isEphemeral: false,
  historyStatus: "loaded",
  requiresUserInput: false,
  botId: "bot_1",
  updatedAt: now - 60_000,
};

const regularSession: SessionSummaryView = {
  id: "s-normal",
  title: "普通会话",
  cwd: "/work/mori",
  status: "ready",
  isActive: false,
  isEphemeral: false,
  historyStatus: "loaded",
  requiresUserInput: false,
  updatedAt: now - 120_000,
};

afterEach(() => {
  cleanup();
});

describe("SessionSidebar Bots section", () => {
  it("renders bots at the top and excludes bot-owned sessions from project groups", async () => {
    const onopenbot = vi.fn();
    const oninspectbot = vi.fn();
    render(SessionSidebar, {
      props: {
        sessions: [botOwnedSession, regularSession],
        catalogSessions: [],
        workspaceFolders: folders,
        bots: [sampleBot],
        activeId: "s-bot",
        activeBotId: "bot_1",
        onselect: vi.fn(),
        onopencatalog: vi.fn(),
        oncreate: vi.fn(),
        onclose: vi.fn(),
        onexternalize: vi.fn(),
        onrename: vi.fn(),
        onrenamecatalog: vi.fn(),
        ondeletecatalog: vi.fn(),
        onresume: vi.fn(),
        onopenbot,
        oncreatebot: vi.fn(),
        oninspectbot,
      },
    });

    // Appears once (in the Bots section), not duplicated inside the mori project group.
    expect(screen.getAllByText("Mori 内核助手")).toHaveLength(1);
    expect(screen.getByText("普通会话")).toBeTruthy();

    await fireEvent.click(screen.getByText("Mori 内核助手"));
    expect(onopenbot).toHaveBeenCalledWith("bot_1");

    await fireEvent.click(screen.getByLabelText("管理 Mori 内核助手"));
    expect(oninspectbot).toHaveBeenCalledWith("bot_1");
  });
});

describe("BotDialog", () => {
  it("fills from a template and submits createBot", async () => {
    const oncreate = vi.fn();
    const onclose = vi.fn();
    render(BotDialog, {
      props: {
        mode: "create",
        workspaceFolders: folders,
        onclose,
        oncreate,
        onupdate: vi.fn(),
        ondelete: vi.fn(),
        onnewpart: vi.fn(),
        onopenpastpart: vi.fn(),
        onaddmemory: vi.fn(),
        oneditmemory: vi.fn(),
        ondeletememory: vi.fn(),
        onopenmemoryfile: vi.fn(),
      },
    });

    await fireEvent.click(screen.getByText("代码评审"));
    await fireEvent.click(screen.getByRole("button", { name: "创建并打开" }));

    expect(oncreate).toHaveBeenCalledWith(expect.objectContaining({ name: "代码评审", color: "#8b5cf6" }));
    expect(onclose).toHaveBeenCalled();
  });

  it("manages memories, past parts, and starting a new part in details mode", async () => {
    const onaddmemory = vi.fn();
    const ondeletememory = vi.fn();
    const onnewpart = vi.fn();
    const onopenpastpart = vi.fn();
    render(BotDialog, {
      props: {
        mode: "details",
        bot: sampleBot,
        details: sampleDetails,
        workspaceFolders: folders,
        onclose: vi.fn(),
        oncreate: vi.fn(),
        onupdate: vi.fn(),
        ondelete: vi.fn(),
        onnewpart,
        onopenpastpart,
        onaddmemory,
        oneditmemory: vi.fn(),
        ondeletememory,
        onopenmemoryfile: vi.fn(),
      },
    });

    expect(screen.getByText("优先检查 SDMA 路径")).toBeTruthy();

    await fireEvent.input(screen.getByLabelText("添加长期记忆"), { target: { value: "记住禁用自动格式化" } });
    await fireEvent.click(screen.getByRole("button", { name: "添加" }));
    expect(onaddmemory).toHaveBeenCalledWith("bot_1", "记住禁用自动格式化");

    await fireEvent.click(screen.getByLabelText("删除记忆"));
    expect(ondeletememory).toHaveBeenCalledWith("bot_1", "mem_1");

    await fireEvent.click(screen.getByRole("tab", { name: /往期片段/ }));
    await fireEvent.click(screen.getByText("Mori 内核助手 · 昨天"));
    expect(onopenpastpart).toHaveBeenCalledWith("bot_1", "/pi/past-1.jsonl");

    await fireEvent.click(screen.getByRole("button", { name: /开启新段/ }));
    expect(onnewpart).toHaveBeenCalledWith("bot_1");
  });
});
