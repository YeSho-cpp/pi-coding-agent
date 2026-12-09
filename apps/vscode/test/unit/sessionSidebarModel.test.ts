import { describe, expect, it } from "vitest";

import type {
  CatalogSessionSummaryView,
  SessionSummaryView,
  WorkspaceFolderView,
} from "../../src/shared/model/sessionViewModel.js";
import { buildSidebarProjectGroups } from "../../src/webview/features/sessions/sessionSidebarModel.js";

const now = new Date(2026, 10, 25, 12, 0).getTime();
const HOUR = 3_600_000;

function live(
  id: string,
  title: string,
  cwd: string,
  updatedAt: number,
  overrides: Partial<SessionSummaryView> = {},
): SessionSummaryView {
  return {
    id,
    title,
    cwd,
    status: "ready",
    isActive: false,
    isEphemeral: false,
    historyStatus: "loaded",
    requiresUserInput: false,
    updatedAt,
    ...overrides,
  };
}

function catalog(path: string, title: string, cwd: string, updatedAt: number, preview?: string): CatalogSessionSummaryView {
  return { path, title, cwd, updatedAt, ...(preview ? { preview } : {}) };
}

const folders: WorkspaceFolderView[] = [
  { name: "DeepEP", path: "/work/DeepEP" },
  { name: "MoonEP", path: "/work/MoonEP" },
  { name: "mori", path: "/work/mori" },
  { name: "sglang", path: "/work/sglang" },
];

describe("buildSidebarProjectGroups", () => {
  it("groups live and catalog sessions under open workspace folders and keeps empty folders", () => {
    const groups = buildSidebarProjectGroups({
      workspaceFolders: folders,
      activeSessionId: "s-mori",
      query: "",
      now,
      sessions: [
        live("s-mori", "Mori EP v2 从哪看起", "/work/mori", now - HOUR, { sessionFile: "/pi/mori-1.jsonl" }),
      ],
      catalogSessions: [
        catalog("/pi/mori-1.jsonl", "Duplicate live session", "/work/mori", now - 2 * HOUR),
        catalog("/pi/mori-2.jsonl", "MI350X EP SDMA", "/work/mori/sub", now - 3 * HOUR),
        catalog("/pi/deep-1.jsonl", "DeepEP bench", "/work/DeepEP", now - 4 * HOUR),
      ],
    });

    expect(groups.map((g) => g.name)).toEqual(["DeepEP", "MoonEP", "mori", "sglang"]);
    expect(groups[0]?.items.map((i) => i.title)).toEqual(["DeepEP bench"]);
    expect(groups[1]?.items).toEqual([]);
    expect(groups[2]?.items.map((i) => i.title)).toEqual(["Mori EP v2 从哪看起", "MI350X EP SDMA"]);
    expect(groups[2]?.hasActive).toBe(true);
    expect(groups[3]?.items).toEqual([]);
  });

  it("matches the longest workspace prefix for nested workspace folders", () => {
    const groups = buildSidebarProjectGroups({
      workspaceFolders: [
        { name: "monorepo", path: "/work" },
        { name: "mori", path: "/work/mori" },
      ],
      activeSessionId: null,
      query: "",
      now,
      sessions: [live("s1", "Inside mori", "/work/mori/bench", now - HOUR)],
      catalogSessions: [],
    });

    expect(groups.find((g) => g.name === "monorepo")?.items).toHaveLength(0);
    expect(groups.find((g) => g.name === "mori")?.items.map((i) => i.key)).toEqual(["live:s1"]);
  });

  it("places sessions outside open folders into their own group and sorts running items first", () => {
    const groups = buildSidebarProjectGroups({
      workspaceFolders: [{ name: "mori", path: "/work/mori" }],
      activeSessionId: "s-idle",
      query: "",
      now,
      sessions: [
        live("s-idle", "Idle recent", "/work/mori", now - 60_000),
        live("s-run", "Running older", "/work/mori", now - 10 * HOUR, { status: "running" }),
        live("s-ext", "External task", "/other/repo", now - HOUR, { workingDirectoryLabel: "repo" }),
      ],
      catalogSessions: [],
    });

    expect(groups.map((g) => g.name)).toEqual(["mori", "repo"]);
    expect(groups[0]?.items.map((i) => i.title)).toEqual(["Running older", "Idle recent"]);
    expect(groups[0]?.hasRunning).toBe(true);
  });

  it("filters by title, project name, or preview and drops non-matching groups", () => {
    const groups = buildSidebarProjectGroups({
      workspaceFolders: folders,
      activeSessionId: null,
      query: "sdma",
      now,
      sessions: [live("s1", "Mori EP v2", "/work/mori", now - HOUR)],
      catalogSessions: [
        catalog("/pi/2.jsonl", "Kernel tuning", "/work/mori", now - 2 * HOUR, "compare sdma vs lsa"),
        catalog("/pi/3.jsonl", "Unrelated", "/work/DeepEP", now - 3 * HOUR),
      ],
    });

    expect(groups.map((g) => g.name)).toEqual(["mori"]);
    expect(groups[0]?.items.map((i) => i.title)).toEqual(["Kernel tuning"]);
  });
});
