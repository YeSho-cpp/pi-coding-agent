// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  CatalogSessionSummaryView,
  SessionSummaryView,
  SessionViewModel,
  WorkspaceFolderView,
} from "../../src/shared/model/sessionViewModel.js";

const bridgeState = vi.hoisted((): { posted: unknown[]; state: Record<string, unknown> } => ({
  posted: [],
  state: {},
}));

vi.mock("../../src/webview/bridge/vscodeBridge.js", () => ({
  postToHost: vi.fn((message: unknown) => { bridgeState.posted.push(message); }),
  onHostMessage: vi.fn(() => () => undefined),
  readWebviewState: vi.fn(() => ({ ...bridgeState.state })),
  patchWebviewState: vi.fn((patch: Record<string, unknown>) => {
    bridgeState.state = { ...bridgeState.state, ...patch };
  }),
}));

import SessionSidebar from "../../src/webview/features/sessions/SessionSidebar.svelte";
import SidebarShell from "../../src/webview/shell/SidebarShell.svelte";

const now = Date.now();
const HOUR = 3_600_000;

const folders: WorkspaceFolderView[] = [
  { name: "DeepEP", path: "/work/DeepEP" },
  { name: "mori", path: "/work/mori" },
];

function summary(id: string, title: string, cwd: string, overrides: Partial<SessionSummaryView> = {}): SessionSummaryView {
  return {
    id,
    title,
    cwd,
    status: "ready",
    isActive: false,
    isEphemeral: false,
    historyStatus: "loaded",
    requiresUserInput: false,
    updatedAt: now - HOUR,
    ...overrides,
  };
}

function activeSession(id: string, title: string, cwd: string): SessionViewModel {
  return {
    id,
    title,
    cwd,
    status: "ready",
    isStreaming: false,
    isCompacting: false,
    isForking: false,
    isNavigatingTree: false,
    isSummarizingTree: false,
    isEphemeral: false,
    historyStatus: "loaded",
    model: null,
    thinkingLevel: "off",
    availableModels: [],
    scopedModelIds: [],
    commands: [],
    attachmentLimits: { maxImageBytes: 1024, maxImages: 4 },
    collapseTurnTrace: true,
    agentPermissionMode: "ask",
    composerStreamingBehavior: "followUp",
    networkProxy: { mode: "inherit", label: "Inherit", restartRequired: false },
    questionTool: { configuredEnabled: false, appliedEnabled: false, restartRequired: false },
    conversationItems: [],
    queuedSteers: [],
    queuedFollowUps: [],
    pendingExtensionUi: [],
    extensionStatuses: [],
    extensionWidgets: [],
    sessionTreeAvailable: false,
    conversationContentRevision: 0,
  };
}

const catalogItems: CatalogSessionSummaryView[] = [
  { path: "/pi/deep-old.jsonl", title: "DeepEP old run", cwd: "/work/DeepEP", updatedAt: now - 3 * HOUR },
  { path: "/pi/mori-old.jsonl", title: "MI350X EP SDMA", cwd: "/work/mori", updatedAt: now - 2 * HOUR },
];

globalThis.ResizeObserver ??= class {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  bridgeState.posted.length = 0;
  bridgeState.state = {};
});

describe("SessionSidebar", () => {
  it("expands only the active project by default and creates a session in a clicked group", async () => {
    const oncreate = vi.fn();
    const onopencatalog = vi.fn();
    render(SessionSidebar, {
      props: {
        sessions: [summary("s1", "Mori EP v2", "/work/mori", { isActive: true })],
        catalogSessions: catalogItems,
        workspaceFolders: folders,
        activeId: "s1",
        onselect: vi.fn(),
        onopencatalog,
        oncreate,
        onclose: vi.fn(),
        onexternalize: vi.fn(),
        onrename: vi.fn(),
        onrenamecatalog: vi.fn(),
        ondeletecatalog: vi.fn(),
        onresume: vi.fn(),
      },
    });

    expect(screen.getByText("Mori EP v2")).toBeTruthy();
    expect(screen.getByText("MI350X EP SDMA")).toBeTruthy();
    expect(screen.queryByText("DeepEP old run")).toBeNull();

    await fireEvent.click(screen.getByLabelText("在 DeepEP 新建会话"));
    expect(oncreate).toHaveBeenCalledWith("/work/DeepEP");

    await fireEvent.click(screen.getByText("MI350X EP SDMA"));
    expect(onopencatalog).toHaveBeenCalledWith("/pi/mori-old.jsonl");
  });

  it("auto-expands matching groups while searching and supports inline rename", async () => {
    const onrename = vi.fn();
    render(SessionSidebar, {
      props: {
        sessions: [summary("s1", "Mori EP v2", "/work/mori", { isActive: true })],
        catalogSessions: catalogItems,
        workspaceFolders: folders,
        activeId: "s1",
        onselect: vi.fn(),
        onopencatalog: vi.fn(),
        oncreate: vi.fn(),
        onclose: vi.fn(),
        onexternalize: vi.fn(),
        onrename,
        onrenamecatalog: vi.fn(),
        ondeletecatalog: vi.fn(),
        onresume: vi.fn(),
      },
    });

    const search = screen.getByPlaceholderText("搜索会话...");
    await fireEvent.input(search, { target: { value: "DeepEP" } });
    expect(screen.getByText("DeepEP old run")).toBeTruthy();

    await fireEvent.input(search, { target: { value: "" } });
    await fireEvent.click(screen.getByLabelText("重命名 Mori EP v2"));
    const input = screen.getByLabelText("重命名会话");
    await fireEvent.input(input, { target: { value: "Mori EP v3" } });
    await fireEvent.keyDown(input, { key: "Enter" });
    expect(onrename).toHaveBeenCalledWith("s1", "Mori EP v3");
  });
});

describe("SidebarShell", () => {
  function mountShell(width: number) {
    const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
    try {
      return render(SidebarShell, {
        props: {
          sessions: [summary("s1", "Mori EP v2", "/work/mori", { isActive: true })],
          session: activeSession("s1", "Mori EP v2", "/work/mori"),
          externalized: false,
          draftAuthority: "webview",
          catalogSessions: catalogItems,
          workspaceFolders: folders,
        },
      });
    } finally {
      if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClientWidth);
      else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
    }
  }

  it("docks the sidebar open on wide panels and toggles it from the top-left button", async () => {
    mountShell(900);
    expect(document.querySelector(".sidebar-pane.docked")).not.toBeNull();

    await fireEvent.click(screen.getByLabelText("收起会话侧栏"));
    expect(document.querySelector(".sidebar-pane.docked")).toBeNull();
    expect(bridgeState.state.sidebarOpenWide).toBe(false);

    await fireEvent.click(screen.getByLabelText("展开会话侧栏"));
    expect(document.querySelector(".sidebar-pane.docked")).not.toBeNull();
  });

  it("keeps the sidebar collapsed on narrow panels and slides out a drawer that closes on pick", async () => {
    mountShell(380);
    expect(document.querySelector(".sidebar-pane")).toBeNull();

    await fireEvent.click(screen.getByLabelText("展开会话侧栏"));
    expect(document.querySelector(".sidebar-pane.drawer")).not.toBeNull();

    await fireEvent.click(screen.getByText("MI350X EP SDMA"));
    expect(document.querySelector(".sidebar-pane.drawer")).toBeNull();
    expect(bridgeState.posted).toContainEqual({ type: "openCatalogSession", path: "/pi/mori-old.jsonl" });
  });
});
