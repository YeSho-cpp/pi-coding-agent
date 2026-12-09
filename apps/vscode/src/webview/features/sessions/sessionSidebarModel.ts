import type {
  CatalogSessionSummaryView,
  SessionRuntimeStatus,
  SessionSummaryView,
  WorkspaceFolderView,
} from "$shared/model/sessionViewModel";

import { formatSessionAge, sessionLastUsedAt } from "./sessionAge";

export type SidebarSessionItem =
  | {
      kind: "live";
      key: string;
      id: string;
      title: string;
      cwd: string;
      status: SessionRuntimeStatus;
      isActive: boolean;
      isEphemeral: boolean;
      requiresUserInput: boolean;
      updatedAt: number;
      ageLabel: string | null;
      sortTime: number;
    }
  | {
      kind: "catalog";
      key: string;
      path: string;
      title: string;
      cwd: string;
      preview?: string;
      isActive: false;
      updatedAt: number;
      ageLabel: string | null;
      sortTime: number;
    };

export interface SidebarProjectGroup {
  key: string;
  name: string;
  path: string;
  isWorkspaceFolder: boolean;
  items: SidebarSessionItem[];
  hasActive: boolean;
  hasRunning: boolean;
  needsAttention: boolean;
}

export interface BuildSidebarGroupsInput {
  sessions: readonly SessionSummaryView[];
  catalogSessions: readonly CatalogSessionSummaryView[];
  workspaceFolders: readonly WorkspaceFolderView[];
  activeSessionId: string | null;
  query: string;
  now?: number;
}

export function normalizePathKey(rawPath: string): string {
  const slashes = rawPath.replace(/\\/g, "/");
  if (slashes === "/") return "/";
  return slashes.replace(/\/+$/, "");
}

function pathBaseName(rawPath: string): string {
  const normalized = normalizePathKey(rawPath);
  if (!normalized || normalized === "/") return normalized || "Workspace";
  const lastSlash = normalized.lastIndexOf("/");
  return lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
}

function isWithinFolder(cwdKey: string, folderKey: string): boolean {
  if (!cwdKey || !folderKey) return false;
  if (cwdKey === folderKey) return true;
  if (folderKey === "/") return cwdKey.startsWith("/");
  return cwdKey.startsWith(`${folderKey}/`);
}

function matchWorkspaceFolder(
  cwd: string,
  folders: readonly { key: string; name: string; path: string }[],
): { key: string; name: string; path: string } | undefined {
  const cwdKey = normalizePathKey(cwd);
  let best: { key: string; name: string; path: string } | undefined;
  for (const folder of folders) {
    if (!isWithinFolder(cwdKey, folder.key)) continue;
    if (!best || folder.key.length > best.key.length) best = folder;
  }
  return best;
}

function matchesQuery(item: SidebarSessionItem, groupName: string, needle: string): boolean {
  if (item.title.toLowerCase().includes(needle)) return true;
  if (groupName.toLowerCase().includes(needle)) return true;
  if (item.cwd.toLowerCase().includes(needle)) return true;
  if (item.kind === "catalog" && item.preview?.toLowerCase().includes(needle)) return true;
  return false;
}

/**
 * Merges live and on-disk sessions into project groups ordered by VS Code's open folders,
 * deduplicating any catalog file already backed by a live session.
 */
export function buildSidebarProjectGroups(input: BuildSidebarGroupsInput): SidebarProjectGroup[] {
  const now = input.now ?? Date.now();
  const needle = input.query.trim().toLowerCase();
  const searching = needle.length > 0;

  const folderEntries = input.workspaceFolders
    .filter((folder) => Boolean(folder.path))
    .map((folder) => ({
      key: normalizePathKey(folder.path),
      name: folder.name || pathBaseName(folder.path),
      path: folder.path,
    }));

  const groups = new Map<string, SidebarProjectGroup>();
  for (const folder of folderEntries) {
    if (groups.has(folder.key)) continue;
    groups.set(folder.key, {
      key: folder.key,
      name: folder.name,
      path: folder.path,
      isWorkspaceFolder: true,
      items: [],
      hasActive: false,
      hasRunning: false,
      needsAttention: false,
    });
  }

  const ensureGroup = (cwd: string, fallbackLabel?: string): SidebarProjectGroup => {
    const matched = matchWorkspaceFolder(cwd, folderEntries);
    if (matched) return groups.get(matched.key)!;
    const key = normalizePathKey(cwd) || "__unknown__";
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        name: fallbackLabel || pathBaseName(cwd),
        path: cwd,
        isWorkspaceFolder: false,
        items: [],
        hasActive: false,
        hasRunning: false,
        needsAttention: false,
      };
      groups.set(key, group);
    }
    return group;
  };

  const liveFiles = new Set<string>();
  const allEntries: { group: SidebarProjectGroup; item: SidebarSessionItem; index: number }[] = [];
  let sequence = 0;

  for (const session of input.sessions) {
    if (session.sessionFile) liveFiles.add(normalizePathKey(session.sessionFile));
    if (session.botId) continue;
    const group = ensureGroup(session.cwd, session.workingDirectoryLabel);
    const sortTime = sessionLastUsedAt(session, now);
    const item: SidebarSessionItem = {
      kind: "live",
      key: `live:${session.id}`,
      id: session.id,
      title: session.title || "未命名会话",
      cwd: session.cwd,
      status: session.status,
      isActive: session.id === input.activeSessionId,
      isEphemeral: session.isEphemeral,
      requiresUserInput: session.requiresUserInput,
      updatedAt: session.updatedAt,
      ageLabel: formatSessionAge(sortTime, now),
      sortTime: Number.isFinite(sortTime) ? sortTime : 0,
    };
    allEntries.push({ group, item, index: sequence++ });
  }

  for (const catalog of input.catalogSessions) {
    if (!catalog?.path) continue;
    if (liveFiles.has(normalizePathKey(catalog.path))) continue;
    const group = ensureGroup(catalog.cwd);
    const sortTime = Number.isFinite(catalog.updatedAt) ? catalog.updatedAt : 0;
    const item: SidebarSessionItem = {
      kind: "catalog",
      key: `catalog:${catalog.path}`,
      path: catalog.path,
      title: catalog.title || "未命名会话",
      cwd: catalog.cwd,
      ...(catalog.preview ? { preview: catalog.preview } : {}),
      isActive: false,
      updatedAt: catalog.updatedAt,
      ageLabel: formatSessionAge(catalog.updatedAt, now),
      sortTime,
    };
    allEntries.push({ group, item, index: sequence++ });
  }

  const perGroupEntries = new Map<string, { item: SidebarSessionItem; index: number }[]>();
  for (const entry of allEntries) {
    if (searching && !matchesQuery(entry.item, entry.group.name, needle)) continue;
    const list = perGroupEntries.get(entry.group.key) ?? [];
    list.push({ item: entry.item, index: entry.index });
    perGroupEntries.set(entry.group.key, list);
  }

  const result: SidebarProjectGroup[] = [];
  for (const group of groups.values()) {
    const raw = perGroupEntries.get(group.key) ?? [];
    raw.sort((a, b) => b.item.sortTime - a.item.sortTime || a.index - b.index);
    const items = raw.map((entry) => entry.item);
    if (searching && items.length === 0) continue;
    const hasActive = items.some((item) => item.isActive);
    const hasRunning = items.some((item) => item.kind === "live" && item.status === "running");
    const needsAttention = items.some((item) => item.kind === "live" && item.requiresUserInput);
    result.push({
      ...group,
      items,
      hasActive,
      hasRunning,
      needsAttention,
    });
  }

  return result;
}
