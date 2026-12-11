import { randomUUID } from "node:crypto";
import { appendFile, access, unlink } from "node:fs/promises";
import { basename, normalize, resolve } from "node:path";

/** Min ms between background welcome/catalog scans (CPU guard). */
const WELCOME_SCAN_INTERVAL_MS = 30_000;
/** Session files whose headers the sidebar/welcome history reads per refresh: the most recently written ones. */
const CATALOG_FILES_READ = 80;
const FAVORITE_MODELS_STORAGE_KEY = "piAgent.favoriteModels.v1";

import type { RpcExtensionUiResponse, StreamingBehavior, ThinkingLevel } from "@frostime/pi-rpc";
import * as vscode from "vscode";

import type { WebviewImageInput } from "../../shared/bridge/webviewToHost.js";
import {
  BOT_MEMORY_FILE_ENV,
  BOT_NAME_ENV,
  buildBotSystemPrompt,
} from "../../shared/bot-memory/botMemoryFormat.js";
import type {
  BotCreateInput,
  BotDetailsView,
  BotProfileView,
  BotUpdateInput,
} from "../../shared/model/botModel.js";
import type { QuestionDraftSubmission } from "../../shared/question-tool/questionToolProtocol.js";
import type { CatalogSessionSummaryView, SessionRuntimeStatus, SessionSummaryView, SessionViewModel, WorkspaceViewModel } from "../../shared/model/sessionViewModel.js";
import { BotStore, type StoredBotRecord } from "../bots/BotStore.js";
import { readConfiguration } from "../configuration/readConfiguration.js";
import { workspaceUriForPath } from "../configuration/workspaceScope.js";
import type { DiagnosticLogger } from "../diagnostics/DiagnosticLogger.js";
import { ProxySecretStore } from "../network/ProxySecretStore.js";
import { showWindowsToast } from "../notifications/showWindowsToast.js";
import { readPiSessionMetadata, sessionCwdInWorkspace, workspacePiSessionRoots, type PiSessionCatalogEntry } from "./catalog/SessionCatalog.js";
import { browsePiSessionFile } from "./catalog/SessionCatalogPicker.js";
import { newestSessionFiles } from "./catalog/newestFiles.js";
import { IdleSessionReaper, isIdleSession, type ReapCandidate } from "./IdleSessionReaper.js";
import { parseLaunchArguments } from "./parseLaunchArguments.js";
import { isInsideDirectory, planNewSessionDirectories, type PlannedNewSessionDirectory } from "./NewSessionDirectories.js";
import { SessionPersistence } from "./SessionPersistence.js";
import {
  discoverSessionWorkingDirectories,
  findSessionWorkingDirectory,
  type SessionWorkingDirectory,
} from "./SessionWorkingDirectories.js";
import { confirmDraftReplacement, pickBranchEnd, pickBranchSummary } from "./tree/SessionTreePicker.js";
import { normalizePiSlashPrompt } from "./normalizePiSlashPrompt.js";
import { SessionRuntime, type BotLaunchSpec } from "./SessionRuntime.js";
import type { PersistedSessionRecord } from "./sessionTypes.js";

export interface RegistryToast {
  level: "info" | "warning" | "error";
  message: string;
}

type SystemNotificationEvent = "inputRequired" | "failed" | "completed";
type DiscoverSessionWorkingDirectories = typeof discoverSessionWorkingDirectories;

export type ForkResultSelection = "select-result" | "preserve-sidebar-selection";

interface ForkOperation {
  phase: "waiting-for-pi" | "reconciling";
  sourceId: string;
  forkId: string;
  runtime: SessionRuntime;
  resultSelection: ForkResultSelection;
  cancelRequested: boolean;
  stopPromise?: Promise<void>;
}

export class SessionRegistry implements vscode.Disposable {
  readonly #runtimes = new Map<string, SessionRuntime>();
  readonly #records = new Map<string, PersistedSessionRecord>();
  readonly #persistence: SessionPersistence;
  readonly #logger: DiagnosticLogger;
  readonly #proxySecrets: ProxySecretStore;
  readonly #changeEmitter = new vscode.EventEmitter<void>();
  readonly #toastEmitter = new vscode.EventEmitter<RegistryToast>();
  readonly #setComposerTextEmitter = new vscode.EventEmitter<{ sessionId: string; text: string }>();
  readonly #lastStatuses = new Map<string, SessionRuntimeStatus>();
  readonly #lastPendingUiCounts = new Map<string, number>();
  #sessionRunningContext: boolean | undefined;
  readonly #lastActiveAt = new Map<string, number>();
  #pinnedSessions: () => Iterable<string> = () => [];
  readonly #reaper = new IdleSessionReaper({
    idleMs: () => Math.max(0, vscode.workspace.getConfiguration("piAgent").get<number>("session.idleStopMinutes", 30)) * 60_000,
    candidates: () => this.#reapCandidates(),
    stop: (sessionId) => this.#stopIfIdle(sessionId),
  });
  readonly #temporarySessionIds = new Set<string>();
  readonly #retainedProvisionalSessionIds = new Set<string>();
  readonly #startJobs = new Map<string, Promise<void>>();
  readonly #historyJobs = new Map<string, Promise<void>>();
  readonly #treeInteractionSessions = new Set<string>();
  readonly #workingDirectoriesByCwd = new Map<string, SessionWorkingDirectory>();
  readonly #discoverWorkingDirectories: DiscoverSessionWorkingDirectories;
  readonly #sessionTreeArtifactPath: string | undefined;
  readonly #questionToolArtifactPath: string | undefined;
  readonly #botMemoryArtifactPath: string | undefined;
  readonly #botStore = new BotStore();
  readonly #globalState: vscode.Memento | undefined;
  #bots: StoredBotRecord[] = [];
  #botMemoryCounts = new Map<string, number>();
  #favoriteModelIds: string[] = [];

  #activeSessionId: string | null = null;
  #forkOperation: ForkOperation | null = null;
  #sessionCreationInProgress = 0;
  #startQueue: Promise<void> = Promise.resolve();
  #historyQueue: Promise<void> = Promise.resolve();
  #persistenceQueue: Promise<void> = Promise.resolve();
  #emitTimer: ReturnType<typeof setTimeout> | null = null;
  #disposed = false;

  readonly onDidChange = this.#changeEmitter.event;
  readonly onDidToast = this.#toastEmitter.event;
  readonly onDidSetComposerText = this.#setComposerTextEmitter.event;

  constructor(
    context: vscode.ExtensionContext,
    logger: DiagnosticLogger,
    discoverWorkingDirectories: DiscoverSessionWorkingDirectories = discoverSessionWorkingDirectories,
  ) {
    this.#persistence = new SessionPersistence(context.workspaceState);
    this.#globalState = context.globalState;
    const rawFavorites = this.#globalState?.get<unknown>(FAVORITE_MODELS_STORAGE_KEY);
    if (Array.isArray(rawFavorites)) {
      this.#favoriteModelIds = [...new Set(rawFavorites.filter((item): item is string => typeof item === "string" && item.trim().length > 0))];
    }
    this.#logger = logger;
    this.#discoverWorkingDirectories = discoverWorkingDirectories;
    this.#sessionTreeArtifactPath = typeof context.asAbsolutePath === "function"
      ? context.asAbsolutePath("dist/pi-extensions/session-tree.js")
      : undefined;
    this.#questionToolArtifactPath = typeof context.asAbsolutePath === "function"
      ? context.asAbsolutePath("dist/pi-extensions/question-tool.js")
      : undefined;
    this.#botMemoryArtifactPath = typeof context.asAbsolutePath === "function"
      ? context.asAbsolutePath("dist/pi-extensions/bot-memory.js")
      : undefined;
    this.#proxySecrets = new ProxySecretStore(context.secrets);
    const stored = this.#persistence.load();
    // Lazy restore: keep records only; SessionRuntime objects are created on demand.
    for (const record of stored.sessions) this.#records.set(record.id, record);
    this.#activeSessionId = stored.activeSessionId && this.#records.has(stored.activeSessionId)
      ? stored.activeSessionId
      : stored.sessions[0]?.id ?? null;
    void this.refreshBots();
  }

  get activeSessionId(): string | null {
    return this.#activeSessionId;
  }

  /** Sessions shown outside the sidebar selection (editor tabs); they are never stopped for being idle. */
  setPinnedSessions(probe: () => Iterable<string>): void {
    this.#pinnedSessions = probe;
  }

  get extensionVersion(): string {
    try {
      const ext = vscode.extensions.getExtension("yesho.pi-coding-agent-vscode")
        ?? vscode.extensions.getExtension("yesho.pi-coding-agent")
        ?? vscode.extensions.getExtension("yesho.frostui");
      const version = (ext?.packageJSON as { version?: string } | undefined)?.version;
      return version || "dev";
    } catch {
      return "dev";
    }
  }

  async ensureInitialSession(): Promise<void> {
    if (!vscode.workspace.workspaceFolders?.length) return;
    // Lightweight startup: do not git-reconcile, scan catalogs, or repair every title here.
    // Welcome list loads when the Pi sidebar attaches; titles repair when a session opens.
    const activeId = this.#activeSessionId;
    const activeRecord = activeId ? this.#records.get(activeId) : undefined;
    if (activeRecord && readConfiguration(workspaceUriForPath(this.#configurationScopeCwd(activeRecord.cwd))).startSessionOnOpen) {
      const runtime = this.#requireRuntime(activeRecord.id);
      await this.#startRuntime(runtime).catch(() => undefined);
    }
  }

  hasSession(sessionId: string): boolean {
    return this.#records.has(sessionId) || this.#runtimes.has(sessionId);
  }

  /** Create SessionRuntime on first use. Safe for already-created runtimes. */
  #ensureRuntime(sessionId: string): SessionRuntime | undefined {
    const existing = this.#runtimes.get(sessionId);
    if (existing) return existing;
    const record = this.#records.get(sessionId);
    if (!record) return undefined;
    const runtime = this.#createRuntime(record);
    this.#runtimes.set(sessionId, runtime);
    return runtime;
  }

  sessionView(sessionId: string): SessionViewModel | null {
    const runtime = this.#ensureRuntime(sessionId);
    return runtime ? this.#withWorkingDirectoryLabel(runtime.view) : null;
  }

  retainProvisionalSession(sessionId: string): void {
    this.#requireRuntime(sessionId);
    if (this.#temporarySessionIds.has(sessionId)) this.#retainedProvisionalSessionIds.add(sessionId);
  }

  snapshot(): WorkspaceViewModel {
    const folder = activeWorkspaceFolder();
    const active = this.#activeSessionId ? this.#runtimes.get(this.#activeSessionId) : undefined;
    const activeView = active ? this.#withWorkingDirectoryLabel(active.view) : null;
    const sessions: SessionSummaryView[] = [...this.#records.values()].map((record) => {
      const runtime = this.#runtimes.get(record.id);
      if (runtime) {
        const view = runtime.view;
        const sessionFile = view.sessionFile ?? record.sessionFile;
        return {
          id: view.id,
          title: view.title,
          cwd: view.cwd,
          ...this.#workingDirectoryLabel(view.cwd),
          status: view.status,
          isActive: view.id === this.#activeSessionId,
          isEphemeral: view.isEphemeral,
          ...(view.model ? { modelLabel: view.model.name ?? `${view.model.provider}/${view.model.id}` } : {}),
          thinkingLevel: view.thinkingLevel,
          historyStatus: view.historyStatus,
          requiresUserInput: view.pendingExtensionUi.length > 0,
          ...(sessionFile ? { sessionFile } : {}),
          ...(record.botId ? { botId: record.botId } : {}),
          updatedAt: record.updatedAt,
        };
      }
      // Persisted but not started this window (lazy runtime).
      return {
        id: record.id,
        title: record.title,
        cwd: record.cwd,
        ...this.#workingDirectoryLabel(record.cwd),
        status: "stopped" as const,
        isActive: record.id === this.#activeSessionId,
        isEphemeral: record.ephemeral === true,
        historyStatus: "deferred" as const,
        requiresUserInput: false,
        ...(record.sessionFile ? { sessionFile: record.sessionFile } : {}),
        ...(record.botId ? { botId: record.botId } : {}),
        updatedAt: record.updatedAt,
      };
    });
    const workspaceFolders = (vscode.workspace.workspaceFolders ?? []).map((item) => ({
      name: item.name,
      path: item.uri.fsPath,
    }));
    const bots = this.#bots.map((bot) => this.#botProfileView(bot));
    const botOwnedFiles = new Set<string>();
    for (const bot of this.#bots) {
      if (bot.currentSessionFile) botOwnedFiles.add(normalizedPath(bot.currentSessionFile));
      for (const part of bot.pastParts) botOwnedFiles.add(normalizedPath(part.path));
    }
    const catalogSessions = botOwnedFiles.size > 0
      ? this.#catalogSessions.filter((item) => !botOwnedFiles.has(normalizedPath(item.path)))
      : this.#catalogSessions;
    const piError = activeView?.status === "failed" ? activeView.error : undefined;
    return {
      workspaceName: folder?.name ?? "No workspace",
      workspacePath: folder?.uri.fsPath ?? "",
      workspaceFolders,
      sessions,
      catalogSessions,
      bots,
      favoriteModelIds: [...this.#favoriteModelIds],
      welcomeSkills: this.#welcomeSkills,
      welcomeExtensions: this.#welcomeExtensions,
      activeSessionId: this.#activeSessionId,
      activeSession: activeView,
      piAvailable: !piError,
      ...(piError ? { piError } : {}),
    };
  }

  async refreshBots(): Promise<void> {
    try {
      const bots = await this.#botStore.list();
      const counts = new Map<string, number>();
      await Promise.all(
        bots.map(async (bot) => {
          const memories = await this.#botStore.readMemories(bot.id);
          counts.set(bot.id, memories.length);
        }),
      );
      this.#bots = bots;
      this.#botMemoryCounts = counts;
      this.#emitChange();
    } catch (error) {
      this.#logger.error("Failed to refresh persistent bots", error);
    }
  }

  #botProfileView(bot: StoredBotRecord): BotProfileView {
    const liveRecord = [...this.#records.values()].find((record) => record.botId === bot.id);
    const liveRuntime = liveRecord ? this.#runtimes.get(liveRecord.id) : undefined;
    return {
      id: bot.id,
      name: bot.name,
      role: bot.role,
      instructions: bot.instructions,
      color: bot.color,
      ...(bot.cwd ? { cwd: bot.cwd } : {}),
      ...(bot.model ? { model: bot.model } : {}),
      ...(bot.thinkingLevel ? { thinkingLevel: bot.thinkingLevel } : {}),
      ...(liveRecord ? { currentSessionId: liveRecord.id } : {}),
      ...(bot.currentSessionFile ? { currentSessionFile: bot.currentSessionFile } : {}),
      pastParts: bot.pastParts,
      memoryCount: this.#botMemoryCounts.get(bot.id) ?? 0,
      ...(liveRuntime ? {
        status: liveRuntime.view.status,
        requiresUserInput: liveRuntime.view.pendingExtensionUi.length > 0,
      } : {}),
      updatedAt: liveRecord ? Math.max(bot.updatedAt, liveRecord.updatedAt) : bot.updatedAt,
    };
  }

  async openBot(botId: string): Promise<string> {
    this.#assertNoForkOperation();
    const existing = [...this.#records.values()].find((record) => record.botId === botId);
    if (existing) {
      await this.activateSession(existing.id);
      return existing.id;
    }
    const bot = await this.#botStore.get(botId);
    if (!bot) throw new Error("Bot 不存在或已被删除。");

    let cwd = bot.cwd;
    if (cwd && !await pathIsDirectory(cwd)) {
      this.#toastEmitter.fire({ level: "warning", message: `Bot 绑定的目录不存在（${cwd}），将使用当前工作区。` });
      cwd = undefined;
    }
    cwd ??= activeWorkspaceFolder()?.uri.fsPath;
    if (!cwd) throw new Error("请先打开一个工作区目录，或为该 Bot 绑定默认工作目录。");

    let sessionFile = bot.currentSessionFile;
    if (sessionFile) {
      try {
        await access(sessionFile);
      } catch {
        sessionFile = undefined;
      }
    }

    await this.#discardActiveTemporarySession();
    const id = randomUUID();
    const record: PersistedSessionRecord = {
      id,
      title: bot.name,
      cwd,
      botId: bot.id,
      ...(sessionFile ? { sessionFile } : {}),
      updatedAt: Date.now(),
    };
    this.#records.set(id, record);
    const runtime = this.#createRuntime(record);
    this.#runtimes.set(id, runtime);
    this.#activeSessionId = id;
    await this.#persist();
    this.#emitChange();
    await this.#startRuntime(runtime, true, true);
    return id;
  }

  async createBot(input: BotCreateInput): Promise<BotProfileView> {
    const created = await this.#botStore.create(input);
    await this.refreshBots();
    try {
      await this.openBot(created.id);
    } catch (error) {
      this.#logger.error(`Created bot ${created.id} but could not open immediately`, error);
    }
    const refreshed = this.#bots.find((bot) => bot.id === created.id) ?? created;
    return this.#botProfileView(refreshed);
  }

  async updateBot(botId: string, patch: BotUpdateInput): Promise<BotDetailsView> {
    const updated = await this.#botStore.update(botId, patch);
    const liveRecord = [...this.#records.values()].find((record) => record.botId === botId);
    if (liveRecord) {
      liveRecord.title = updated.name;
      this.#runtimes.get(liveRecord.id)?.setDisplayTitle(updated.name);
      await this.#persist();
      const liveRuntime = this.#runtimes.get(liveRecord.id);
      if (liveRuntime && liveRuntime.view.status !== "stopped"
        && (patch.instructions !== undefined || patch.role !== undefined || patch.model !== undefined || patch.thinkingLevel !== undefined || patch.cwd !== undefined)) {
        this.#toastEmitter.fire({ level: "info", message: "Bot 资料已保存，重启会话或开启新段后生效。" });
      }
    }
    await this.refreshBots();
    return this.botDetails(botId);
  }

  async deleteBot(botId: string): Promise<void> {
    const bot = await this.#botStore.get(botId);
    if (!bot) return;
    const confirmed = await vscode.window.showWarningMessage(
      `确定删除 Bot「${bot.name}」吗？其档案与长期记忆将被移除。`,
      { modal: true },
      "删除 Bot",
    );
    if (confirmed !== "删除 Bot") return;
    const liveRecord = [...this.#records.values()].find((record) => record.botId === botId);
    if (liveRecord) {
      const runtime = this.#runtimes.get(liveRecord.id);
      if (runtime) await runtime.dispose();
      this.#removeSession(liveRecord.id);
      if (this.#activeSessionId === liveRecord.id) {
        this.#activeSessionId = [...this.#records.keys()].at(-1) ?? null;
      }
      await this.#persist();
    }
    await this.#botStore.delete(botId);
    await this.refreshBots();
  }

  async startNewBotPart(botId: string): Promise<void> {
    this.#assertNoForkOperation();
    const bot = await this.#botStore.get(botId);
    if (!bot) throw new Error("Bot 不存在。");
    const liveRecord = [...this.#records.values()].find((record) => record.botId === botId);
    const liveRuntime = liveRecord ? this.#runtimes.get(liveRecord.id) : undefined;
    if (liveRuntime?.view.isStreaming) {
      throw new Error("请先停止当前回复，再开启新段。");
    }
    const currentFile = liveRuntime?.view.sessionFile ?? liveRecord?.sessionFile ?? bot.currentSessionFile;
    if (currentFile) {
      await this.#botStore.setCurrentSession(botId, currentFile);
    }
    if (liveRecord) {
      if (liveRuntime) await liveRuntime.dispose();
      this.#removeSession(liveRecord.id);
      if (this.#activeSessionId === liveRecord.id) this.#activeSessionId = null;
      await this.#persist();
    }
    const partTitle = `${bot.name} · ${new Date().toLocaleString()}`;
    await this.#botStore.archiveCurrentPart(botId, partTitle);
    await this.refreshBots();
    await this.openBot(botId);
    this.#toastEmitter.fire({ level: "info", message: `「${bot.name}」已开启新段，长期记忆已保留。` });
  }

  async openBotPastPart(botId: string, path: string): Promise<string> {
    const bot = await this.#botStore.get(botId);
    if (!bot || !bot.pastParts.some((part) => samePath(part.path, path))) {
      throw new Error("未找到该 Bot 的历史片段。");
    }
    return this.openCatalogSessionByPath(path);
  }

  async botDetails(botId: string): Promise<BotDetailsView> {
    const bot = await this.#botStore.get(botId);
    if (!bot) throw new Error("Bot 不存在。");
    const memories = await this.#botStore.readMemories(botId);
    this.#botMemoryCounts.set(botId, memories.length);
    return {
      bot: this.#botProfileView(bot),
      memories,
      memoryFilePath: this.#botStore.memoryFilePath(botId),
    };
  }

  async addBotMemory(botId: string, text: string): Promise<BotDetailsView> {
    await this.#botStore.addMemory(botId, text);
    await this.refreshBots();
    return this.botDetails(botId);
  }

  async editBotMemory(botId: string, memoryId: string, text: string): Promise<BotDetailsView> {
    await this.#botStore.editMemory(botId, memoryId, text);
    await this.refreshBots();
    return this.botDetails(botId);
  }

  async deleteBotMemory(botId: string, memoryId: string): Promise<BotDetailsView> {
    await this.#botStore.deleteMemory(botId, memoryId);
    await this.refreshBots();
    return this.botDetails(botId);
  }

  async openBotMemoryFile(botId: string): Promise<void> {
    const bot = await this.#botStore.get(botId);
    if (!bot) throw new Error("Bot 不存在。");
    const filePath = this.#botStore.memoryFilePath(botId);
    await vscode.window.showTextDocument(vscode.Uri.file(filePath), { preview: false });
  }

  #catalogSessions: CatalogSessionSummaryView[] = [];
  #catalogRefreshInFlight = false;
  #welcomeSkills: string[] = [];
  #welcomeExtensions: string[] = [];
  #welcomeScanLastMs = 0;

  get welcomeSkills(): string[] {
    return this.#welcomeSkills;
  }

  get welcomeExtensions(): string[] {
    return this.#welcomeExtensions;
  }

  /** Throttled scan for sidebar attach — no unbounded emit loop. */
  refreshWelcomeLists(): void {
    const now = Date.now();
    if (now - this.#welcomeScanLastMs < WELCOME_SCAN_INTERVAL_MS) return;
    this.#welcomeScanLastMs = now;
    void this.refreshCatalogSessions();
    void this.#scanWelcomeResourcesQuiet();
  }

  async #scanWelcomeResourcesQuiet(): Promise<void> {
    const prevSkills = this.#welcomeSkills.join("\n");
    const prevExt = this.#welcomeExtensions.join("\n");
    await this.refreshWelcomeResources();
    if (
      this.#welcomeSkills.join("\n") !== prevSkills
      || this.#welcomeExtensions.join("\n") !== prevExt
    ) {
      this.#emitChange();
    }
  }

  /** Scan Pi skills/extensions dirs for the welcome top bar; cache into snapshot. */
  async refreshWelcomeResources(): Promise<void> {
    try {
      const { readdir, stat, readFile } = await import("node:fs/promises");
      const { homedir } = await import("node:os");
      const { join } = await import("node:path");
      const home = homedir() || process.env.HOME || process.env.USERPROFILE || "";
      const skillsPaths = [
        join(home, ".pi", "agent", "skills"),
        join(home, ".agents", "skills"),
        ...(vscode.workspace.workspaceFolders?.map((f) => join(f.uri.fsPath, ".agents", "skills")) ?? []),
      ];
      const extensionsPaths = [
        join(home, ".pi", "agent", "extensions"),
        ...(vscode.workspace.workspaceFolders?.map((f) => join(f.uri.fsPath, ".pi", "extensions")) ?? []),
      ];
      const listDirNames = async (dirs: readonly string[]): Promise<string[]> => {
        const names = new Set<string>();
        for (const dir of dirs) {
          if (!dir) continue;
          let entries: Awaited<ReturnType<typeof readdir>>;
          try {
            entries = await readdir(dir, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const entry of entries) {
            if (entry.name.startsWith(".")) continue;
            const full = join(dir, entry.name);
            let isDir = entry.isDirectory();
            if (!isDir) {
              try {
                isDir = (await stat(full)).isDirectory();
              } catch {
                isDir = false;
              }
            }
            if (isDir) names.add(entry.name);
          }
        }
        return [...names];
      };
      const skills = await listDirNames(skillsPaths);
      try {
        const lockRaw = await readFile(join(home, ".agents", ".skill-lock.json"), "utf8");
        const lock = JSON.parse(lockRaw) as { skills?: Record<string, unknown> };
        for (const name of Object.keys(lock.skills ?? {})) {
          if (name && !name.startsWith(".")) skills.push(name);
        }
      } catch { /* optional */ }
      const extensions = await listDirNames(extensionsPaths);
      this.#welcomeSkills = [...new Set(skills)].sort((a, b) => a.localeCompare(b));
      this.#welcomeExtensions = [...new Set(extensions)].sort((a, b) => a.localeCompare(b));
    } catch {
      /* keep previous cache */
    }
  }

  /** Discover on-disk Pi sessions for every open workspace folder (multi-root windows included). */
  async refreshCatalogSessions(): Promise<void> {
    if (this.#catalogRefreshInFlight) return;
    this.#catalogRefreshInFlight = true;
    try {
      const prevKey = this.#catalogSessions
        .map((s) => `${s.path}|${s.title}|${s.updatedAt}`)
        .join("\n");
      const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
      if (!folders.length) {
        if (this.#catalogSessions.length) {
          this.#catalogSessions = [];
          this.#emitChange();
        }
        return;
      }

      const runtimeFiles = new Set(
        [...this.#records.values()].map((r) => r.sessionFile).filter(Boolean) as string[],
      );
      const byPath = new Map<string, CatalogSessionSummaryView>();

      const inWorkspace = (sessionCwd: string): boolean => sessionCwdInWorkspace(sessionCwd, folders);

      const pushEntries = (entries: readonly PiSessionCatalogEntry[]): void => {
        for (const entry of entries) {
          if (!entry?.path || !entry.cwd || !inWorkspace(entry.cwd)) continue;
          if (runtimeFiles.has(entry.path) || byPath.has(entry.path)) continue;
          byPath.set(entry.path, {
            path: entry.path,
            title: entry.title || "未命名会话",
            cwd: entry.cwd,
            updatedAt: entry.updatedAt,
            ...(entry.sessionId ? { sessionId: entry.sessionId } : {}),
            ...(entry.preview ? { preview: entry.preview } : {}),
          });
        }
      };

      // Workspace session folder only: readdir + metadata. No git-worktree walk,
      // no ripgrep over the agent sessions tree (CPU guard).
      try {
        const sessionRoots = [...new Set(folders.flatMap((folder) => workspacePiSessionRoots(folder)))];
        const entries = await Promise.all(
          (await newestSessionFiles(sessionRoots, CATALOG_FILES_READ)).map((path) => readPiSessionMetadata(path)),
        );
        pushEntries(entries.filter((e): e is PiSessionCatalogEntry => Boolean(e)));
      } catch { /* ignore */ }

      this.#catalogSessions = [...byPath.values()]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 80);
      const nextKey = this.#catalogSessions
        .map((s) => `${s.path}|${s.title}|${s.updatedAt}`)
        .join("\n");
      if (nextKey !== prevKey) this.#emitChange();
    } catch {
      // Catalog is optional for welcome UI; keep previous list on failure.
    } finally {
      this.#catalogRefreshInFlight = false;
    }
  }

  /** Open a historical session by absolute JSONL path. */
  async openCatalogSessionByPath(path: string): Promise<string> {
    const entry = await readPiSessionMetadata(path);
    if (!entry) throw new Error("The selected Pi session file could not be read.");
    const directory = findSessionWorkingDirectory(await this.#discoverWorkspaceDirectories(), entry.cwd);
    return this.#openSession(entry, Boolean(directory), directory);
  }

  /** Rename an on-disk (catalog) session by appending Pi `session_info`. */
  async renameCatalogSession(path: string, name: string): Promise<void> {
    const normalized = name.trim();
    if (!normalized) throw new Error("Session name cannot be empty.");
    const existing = [...this.#records.values()].find((record) => record.sessionFile && samePath(record.sessionFile, path));
    if (existing?.id && this.#runtimes.has(existing.id)) {
      await this.rename(existing.id, normalized);
      await this.refreshCatalogSessions();
      return;
    }
    const line = JSON.stringify({
      type: "session_info",
      id: Math.random().toString(16).slice(2, 10),
      timestamp: new Date().toISOString(),
      name: normalized,
    });
    await appendFile(path, `${line}\n`, "utf8");
    this.#catalogSessions = this.#catalogSessions.map((item) =>
      item.path === path ? { ...item, title: normalized } : item);
    this.#emitChange();
  }

  /** Delete an on-disk (catalog) session file; closes the live runtime if any. */
  async deleteCatalogSession(path: string): Promise<void> {
    const existing = [...this.#records.values()].find((record) => record.sessionFile && samePath(record.sessionFile, path));
    if (existing?.id) {
      const runtime = this.#runtimes.get(existing.id);
      if (runtime) await runtime.dispose();
      this.#removeSession(existing.id);
      if (this.#activeSessionId === existing.id) {
        this.#activeSessionId = [...this.#records.keys()].at(-1) ?? null;
      }
      await this.#persist();
    }
    try {
      await unlink(path);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT") throw error;
    }
    this.#catalogSessions = this.#catalogSessions.filter((item) => item.path !== path);
    this.#emitChange();
  }

  async createSession(ephemeral = false, targetCwd?: string): Promise<string | undefined> {
    return this.#withSessionCreation(async () => {
      const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
      if (!folders.length) {
        throw new Error("Open a workspace folder before creating a Pi session.");
      }
      const planned = await this.#planNewSessionDirectories();
      let directory: SessionWorkingDirectory | undefined;
      if (targetCwd) {
        directory = planned.find((entry) => samePath(entry.directory.cwd, targetCwd))?.directory;
        if (!directory && sessionCwdInWorkspace(targetCwd, folders) && await pathIsDirectory(targetCwd)) {
          const workspaceFolderCwd = folders.find((folder) => sessionCwdInWorkspace(targetCwd, [folder])) ?? targetCwd;
          directory = {
            cwd: targetCwd,
            workspaceFolderCwd,
            directoryName: basename(targetCwd) || targetCwd,
            isCurrent: true,
          };
        }
      }
      directory ??= await pickSessionWorkingDirectory(planned);
      if (!directory) return undefined;
      return this.#createSessionInDirectory(directory, ephemeral);
    });
  }

  async createSessionWithCustomArguments(): Promise<string | undefined> {
    return this.#withSessionCreation(async () => {
      if (!vscode.workspace.workspaceFolders?.length) {
        throw new Error("Open a workspace folder before creating a Pi session.");
      }
      // Deliberately no validation or sanitization of these arguments anywhere in Pi Coding Agent;
      // the Pi CLI owns interpretation and failures surface via the startup-failure path.
      // See the custom-launch-arguments paragraph in session-lifecycle.SPEC.md.
      const raw = await vscode.window.showInputBox({
        title: "New Pi session · custom arguments",
        placeHolder: 'e.g. --model sonnet --system-prompt "focus on tests"',
        prompt:
          "Extra Pi CLI arguments appended to this launch as-is. Whitespace separates arguments; double quotes group one argument. Not validated.",
      });
      if (raw === undefined) return undefined;
      const customArguments = parseLaunchArguments(raw);
      if (customArguments.length === 0 || customArguments.every((argument) => argument.length === 0)) return undefined;
      const planned = await this.#planNewSessionDirectories();
      const directory = await pickSessionWorkingDirectory(planned);
      if (!directory) return undefined;
      return this.#createSessionInDirectory(directory, false, customArguments);
    });
  }

  async resumeSession(): Promise<string | undefined> {
    this.#assertNoForkOperation();
    const cwd = activeWorkspaceFolder()?.uri.fsPath;
    if (!cwd) throw new Error("Open a workspace folder before opening a Pi session file.");
    const directories = await this.#discoverWorkspaceDirectories();
    const entry = await browsePiSessionFile(directories);
    if (!entry) return undefined;
    const directory = findSessionWorkingDirectory(directories, entry.cwd);
    return this.#openSession(entry, true, directory);
  }

  async openSession(entry: PiSessionCatalogEntry): Promise<string> {
    return this.#openSession(entry, false);
  }

  async #openSession(
    entry: PiSessionCatalogEntry,
    workingDirectoryValidated: boolean,
    workingDirectory?: SessionWorkingDirectory,
  ): Promise<string> {
    this.#assertNoForkOperation();
    const existing = [...this.#records.values()].find((record) => record.sessionFile && samePath(record.sessionFile, entry.path));
    if (existing) {
      if (workingDirectory) this.#rememberWorkingDirectory(workingDirectory);
      if (existing.id !== this.#activeSessionId) await this.#discardActiveTemporarySession();
      await this.activateSession(existing.id);
      return existing.id;
    }

    await this.#discardActiveTemporarySession();
    const id = randomUUID();
    const record: PersistedSessionRecord = {
      id,
      title: entry.title,
      cwd: entry.cwd,
      sessionFile: entry.path,
      updatedAt: entry.updatedAt,
    };
    this.#records.set(id, record);
    this.#catalogSessions = this.#catalogSessions.filter((item) => !samePath(item.path, entry.path));
    if (workingDirectory) this.#rememberWorkingDirectory(workingDirectory);
    const runtime = this.#createRuntime(record);
    this.#runtimes.set(id, runtime);
    this.#activeSessionId = id;
    await this.#persist();
    this.#emitChange();
    await this.#startRuntime(runtime, workingDirectoryValidated, true);
    return id;
  }

  async #createSessionInDirectory(
    directory: SessionWorkingDirectory,
    ephemeral: boolean,
    customArguments?: readonly string[],
  ): Promise<string> {
    await this.#discardActiveTemporarySession();
    const id = randomUUID();
    const record: PersistedSessionRecord = {
      id,
      title: "New session",
      cwd: directory.cwd,
      ...(ephemeral ? { ephemeral: true } : {}),
      updatedAt: Date.now(),
    };
    this.#records.set(id, record);
    this.#rememberWorkingDirectory(directory);
    if (!ephemeral) this.#temporarySessionIds.add(id);
    const runtime = this.#createRuntime(record, customArguments);
    this.#runtimes.set(id, runtime);
    this.#activeSessionId = id;
    await this.#persist();
    this.#emitChange();
    await this.#startRuntime(runtime, true);
    return id;
  }

  async activateSession(sessionId: string): Promise<void> {
    this.#assertNoForkOperation();
    const runtime = this.#requireRuntime(sessionId);
    if (sessionId !== this.#activeSessionId) await this.#discardActiveTemporarySession();
    this.#activeSessionId = sessionId;
    await this.#persist();
    this.#emitChange();
    if (runtime.view.status === "stopped" && !runtime.isEphemeral) await this.#startRuntime(runtime, false, true);
  }

  async closeSession(sessionId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#ensureRuntime(sessionId);
    const closedFile = this.#records.get(sessionId)?.sessionFile;
    if (!runtime) {
      this.#removeSession(sessionId);
      if (this.#activeSessionId === sessionId) {
        this.#activeSessionId = [...this.#records.keys()].at(-1) ?? null;
      }
      await this.#persist();
      this.#emitChange();
      if (closedFile) void this.refreshCatalogSessions();
      return;
    }
    if (!await confirmClose(runtime)) return;
    const closedSessionFile = runtime.view.sessionFile ?? closedFile;
    await runtime.dispose();
    this.#removeSession(sessionId);
    if (this.#activeSessionId === sessionId) {
      this.#activeSessionId = [...this.#records.keys()].at(-1) ?? null;
    }
    await this.#persist();
    this.#emitChange();
    if (closedSessionFile && !runtime.isEphemeral) void this.refreshCatalogSessions();
  }

  async retrySession(sessionId?: string): Promise<void> {
    const targetId = sessionId ?? this.#requireActiveId();
    this.#assertSessionOutsideFork(targetId);
    const runtime = this.#requireRuntime(targetId);
    if (runtime.isEphemeral) throw new Error("Temporary sessions cannot be restarted.");
    if (!await confirmRestart([runtime])) return;
    await this.#restartRuntime(runtime);
  }

  async restartAllSessions(): Promise<void> {
    this.#assertNoForkOperation();
    const runtimes = [...this.#runtimes.values()];
    const restartable = runtimes.filter((runtime) => !runtime.isEphemeral);
    const skipped = runtimes.length - restartable.length;
    if (restartable.length === 0) {
      this.#toastEmitter.fire({ level: "info", message: "There are no sessions to restart." });
      return;
    }
    if (!await confirmRestart(restartable)) return;
    for (const runtime of restartable) await this.#restartRuntime(runtime);
    if (skipped > 0) {
      this.#toastEmitter.fire({
        level: "info",
        message: `Skipped ${skipped} temporary ${skipped === 1 ? "session" : "sessions"}.`,
      });
    }
  }

  refreshConfigurationState(forceRestartRequired = false): void {
    for (const runtime of this.#runtimes.values()) runtime.refreshConfigurationState(forceRestartRequired);
  }

  async sendPrompt(sessionId: string, text: string, images: WebviewImageInput[], streamingBehavior?: StreamingBehavior): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    if (!text.trim() && images.length === 0) return;
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    if (runtime.view.historyStatus === "queued" || runtime.view.historyStatus === "loading") {
      throw new Error("Wait for conversation history to finish loading before sending a prompt.");
    }
    if (runtime.view.isCompacting) throw new Error("Wait for context compaction to finish before sending a prompt.");
    const compactInstructions = compactCommandInstructions(text);
    if (compactInstructions !== null && images.length > 0) throw new Error("/compact does not support image attachments.");
    if (compactInstructions !== null) await runtime.compact(compactInstructions || undefined);
    else await runtime.sendPrompt(text, images, streamingBehavior);
    runtime.clearComposerSeed();
    if (compactInstructions === null && this.#temporarySessionIds.delete(sessionId)) {
      this.#retainedProvisionalSessionIds.delete(sessionId);
      await this.#persist();
    }
  }

  async abort(sessionId = this.#requireActiveId()): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    await this.#requireRuntime(sessionId).abort();
  }

  async cancelFork(sessionId: string): Promise<void> {
    const operation = this.#forkOperation;
    if (!operation || (sessionId !== operation.sourceId && sessionId !== operation.forkId)) {
      throw new Error("No Fork operation is active for this session.");
    }
    operation.cancelRequested = true;
    operation.stopPromise ??= operation.runtime.stop();
    await operation.stopPromise;
  }

  async forkMessage(
    sessionId: string,
    entryId: string,
    resultSelection: ForkResultSelection = "select-result",
  ): Promise<{ cancelled: boolean; forkSessionId?: string }> {
    this.#assertNoForkOperation();
    this.#assertNoSessionCreation();
    if (resultSelection === "select-result" && sessionId !== this.#activeSessionId) {
      throw new Error("Activate the session before forking one of its messages.");
    }
    const runtime = this.#requireRuntime(sessionId);
    const original = this.#records.get(sessionId);
    if (original?.ephemeral) throw new Error("Temporary sessions do not support Fork.");
    if (!original?.sessionFile) throw new Error("Wait for Pi to save this session before forking.");
    await access(original.sessionFile).catch(() => {
      throw new Error("Wait for Pi to finish saving this session before forking.");
    });
    const operation: ForkOperation = {
      phase: "waiting-for-pi",
      sourceId: sessionId,
      forkId: randomUUID(),
      runtime,
      resultSelection,
      cancelRequested: false,
    };
    this.#assertNoSessionCreation();
    this.#forkOperation = operation;
    const forkName = forkSessionName(runtime.view.title);

    let result: Awaited<ReturnType<SessionRuntime["executeFork"]>>;
    try {
      result = await runtime.executeFork(entryId);
    } catch (error) {
      await this.#restoreOriginalAfterFork(operation);
      if (operation.cancelRequested) return { cancelled: true };
      throw error;
    }
    if (operation.cancelRequested) {
      await this.#restoreOriginalAfterFork(operation);
      return { cancelled: true };
    }
    if (result.cancelled) {
      this.#finishForkOperation(operation);
      this.#emitChange();
      return { cancelled: true };
    }

    try {
      if (this.#startJobs.has(operation.sourceId) || this.#historyJobs.has(operation.sourceId)) {
        throw new Error("Session lifecycle work was still pending when Pi committed the Fork.");
      }
      operation.phase = "reconciling";
      this.#replaceRuntimeWithFork(operation, original, forkName);
      await runtime.reconcileFork(forkName, {
        id: operation.forkId,
        text: result.text,
        images: result.images,
      });
    } catch (error) {
      await this.#restoreOriginalAfterFork(operation);
      if (operation.cancelRequested) return { cancelled: true };
      throw error;
    }

    const forkFile = runtime.view.sessionFile;
    this.#records.set(operation.forkId, {
      id: operation.forkId,
      title: forkName,
      cwd: runtime.cwd,
      ...(forkFile ? { sessionFile: forkFile } : {}),
      updatedAt: Date.now(),
    });
    this.#finishForkOperation(operation);
    await Promise.resolve(this.#persist()).catch((error: unknown) => this.#logger.error("Failed to persist session collection after Fork", error));
    this.#emitChange();
    return { cancelled: false, forkSessionId: operation.forkId };
  }

  async branchHere(sessionId: string, entryId: string, hasDraft: boolean): Promise<{ cancelled: boolean }> {
    return this.#withTreeInteraction(sessionId, async () => {
      this.#assertNoForkOperation();
      const runtime = this.#requireRuntime(sessionId);
      await this.#ensureRunning(runtime);
      if (hasDraft && !await confirmDraftReplacement()) return { cancelled: true };
      const summary = await pickBranchSummary();
      if (!summary) return { cancelled: true };
      const result = await runtime.navigateTree(entryId, summary);
      if (result.seed) runtime.setComposerSeed(result.seed);
      return { cancelled: result.cancelled };
    });
  }

  async switchBranch(
    sessionId: string,
    branchPointId: string | null,
    hasDraft: boolean,
  ): Promise<{ cancelled: boolean }> {
    return this.#withTreeInteraction(sessionId, async () => {
      this.#assertNoForkOperation();
      const runtime = this.#requireRuntime(sessionId);
      await this.#ensureRunning(runtime);
      const selected = await pickBranchEnd(await runtime.listBranchEnds(branchPointId));
      if (!selected || selected.isCurrent) return { cancelled: true };
      if (selected.isEditable && hasDraft && !await confirmDraftReplacement()) return { cancelled: true };
      const summary = await pickBranchSummary();
      if (!summary) return { cancelled: true };
      const result = await runtime.navigateTree(selected.targetId, summary);
      if (result.seed) runtime.setComposerSeed(result.seed);
      return { cancelled: result.cancelled };
    });
  }

  async rename(sessionId: string, name: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await runtime.rename(name);
    if (this.#temporarySessionIds.delete(sessionId)) {
      this.#retainedProvisionalSessionIds.delete(sessionId);
      await this.#persist();
    }
  }

  async setModel(sessionId: string, provider: string, modelId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await runtime.setModel(provider, modelId);
  }

  async setThinkingLevel(sessionId: string, level: ThinkingLevel): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await runtime.setThinkingLevel(level);
  }

  async refreshModels(sessionId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await runtime.refreshModels();
  }

  async toggleFavoriteModel(modelKey: string): Promise<string[]> {
    const key = modelKey.trim();
    if (!key) return [...this.#favoriteModelIds];
    const index = this.#favoriteModelIds.indexOf(key);
    if (index >= 0) this.#favoriteModelIds.splice(index, 1);
    else this.#favoriteModelIds.push(key);
    await this.#globalState?.update(FAVORITE_MODELS_STORAGE_KEY, [...this.#favoriteModelIds]);
    this.#emitChange();
    return [...this.#favoriteModelIds];
  }

  async refreshCommands(sessionId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await runtime.refreshCommands();
  }

  async checkPiIntegration(sessionId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    const result = await runtime.probePiIntegration();
    if (result.available) {
      await vscode.window.showInformationMessage(
        `Pi integration connected. Session tree adapter is available as /${result.commandName}.`,
      );
      return;
    }
    await vscode.window.showWarningMessage(
      "Pi integration unavailable. Restart the session or export diagnostics to inspect the bundled adapter.",
    );
  }

  async loadHistory(sessionId: string): Promise<void> {
    this.#assertSessionOutsideFork(sessionId);
    const runtime = this.#requireRuntime(sessionId);
    await this.#ensureRunning(runtime);
    await this.#queueHistory(runtime, true);
  }

  async respondExtensionUi(sessionId: string, requestId: string, response: RpcExtensionUiResponse): Promise<void> {
    await this.#requireRuntime(sessionId).respondExtensionUi(requestId, response);
  }

  async respondQuestion(sessionId: string, requestId: string, response: QuestionDraftSubmission | { cancelled: true }): Promise<void> {
    await this.#requireRuntime(sessionId).respondQuestion(requestId, response);
  }

  diagnosticsSummary(): string {
    const sessions = [...this.#runtimes.values()];
    const operation = this.#forkOperation;
    return [
      `Registry active session: ${this.#activeSessionId ?? "<none>"}`,
      `Registry session count: ${sessions.length}`,
      `Fork operation: ${operation ? `${operation.phase} source=${operation.sourceId} target=${operation.forkId}` : "<none>"}`,
      "",
      ...sessions.flatMap((runtime) => [runtime.diagnosticsSummary(), ""]),
    ].join("\n");
  }

  async dispose(): Promise<void> {
    if (this.#disposed) return;
    this.#disposed = true;
    if (this.#emitTimer) clearTimeout(this.#emitTimer);
    this.#reaper.dispose();
    await Promise.allSettled([...this.#runtimes.values()].map((runtime) => runtime.dispose()));
    this.#changeEmitter.dispose();
    this.#toastEmitter.dispose();
    this.#setComposerTextEmitter.dispose();
  }

  #restoreRecord(record: PersistedSessionRecord): void {
    this.#records.set(record.id, record);
  }

  #discoverOpenWorkspaceDirectories() {
    return Promise.all((vscode.workspace.workspaceFolders ?? []).map((folder) => this.#discoverWorkingDirectories(folder.uri.fsPath)));
  }

  /** Working directories across every open workspace folder, de-duplicated by path. */
  async #discoverWorkspaceDirectories(): Promise<SessionWorkingDirectory[]> {
    const seen = new Set<string>();
    return (await this.#discoverOpenWorkspaceDirectories())
      .flatMap((group) => group.directories)
      .filter((directory) => {
        const key = normalizedPath(directory.cwd);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }

  /**
   * New-session candidates across every open folder: workspace roots (current folder first),
   * project directories already used by sessions, then worktrees — the picker's three groups.
   */
  async #planNewSessionDirectories(): Promise<PlannedNewSessionDirectory[]> {
    const folders = (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath);
    const discoveries = await Promise.all(
      folders.map(async (folderCwd) => ({
        folderCwd,
        directories: (await this.#discoverWorkingDirectories(folderCwd)).directories,
      })),
    );
    const knownCwds = [
      ...[...this.#records.values()].map((record) => record.cwd),
      ...this.#catalogSessions.map((item) => item.cwd),
      ...[...this.#workingDirectoriesByCwd.values()].map((directory) => directory.cwd),
    ];
    const planned = await planNewSessionDirectories({
      folderCwds: folders,
      discoveries,
      knownCwds,
      isDirectory: pathIsDirectory,
    });
    // Suggested row: the active editor's folder root leads the list so Enter keeps the
    // old single-discovery behaviour.
    const activeRoot = activeWorkspaceFolder()?.uri.fsPath;
    if (!activeRoot) return planned;
    const activeIndex = planned.findIndex(
      (entry) => entry.kind === "workspace" && samePath(entry.directory.cwd, activeRoot),
    );
    if (activeIndex > 0) {
      const next = [...planned];
      const [active] = next.splice(activeIndex, 1);
      next.unshift(active!);
      return next;
    }
    return planned;
  }

  /** A surviving subdirectory of an open folder: sessions may live deeper than the folder root. */
  async #projectWorkingDirectory(cwd: string): Promise<SessionWorkingDirectory | undefined> {
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      const root = folder.uri.fsPath;
      if (samePath(root, cwd) || !isInsideDirectory(root, cwd)) continue;
      if (!await pathIsDirectory(cwd)) continue;
      return { cwd: resolve(cwd), workspaceFolderCwd: root, directoryName: basename(cwd), isCurrent: false };
    }
    return undefined;
  }

  async #reconcilePersistedWorkingDirectories(): Promise<void> {
    const externalRecords = [...this.#records.values()].filter((record) => !isOpenWorkspaceFolder(record.cwd));
    if (!externalRecords.length) return;
    const discoveries = await this.#discoverOpenWorkspaceDirectories();
    if (!discoveries.length || discoveries.some((discovery) => !discovery.authoritative)) return;
    const allowed = discoveries.flatMap((discovery) => discovery.directories);
    const stale: PersistedSessionRecord[] = [];
    for (const record of externalRecords) {
      const directory = findSessionWorkingDirectory(allowed, record.cwd)
        ?? await this.#projectWorkingDirectory(record.cwd);
      if (!directory) {
        stale.push(record);
        continue;
      }
      this.#rememberWorkingDirectory(directory);
      this.#runtimes.get(record.id)?.refreshConfigurationState();
    }
    if (!stale.length) return;

    for (const record of stale) {
      const runtime = this.#runtimes.get(record.id);
      if (runtime) await runtime.dispose();
      this.#removeSession(record.id);
    }
    if (this.#activeSessionId && !this.#records.has(this.#activeSessionId)) {
      this.#activeSessionId = [...this.#records.keys()].at(-1) ?? null;
    }
    await this.#persist();
    this.#logger.info(`Removed ${stale.length} Pi session record(s) for deleted worktrees.`);
    this.#emitChange();
  }

  async #validateRuntimeWorkingDirectory(runtime: SessionRuntime): Promise<boolean> {
    if (isOpenWorkspaceFolder(runtime.cwd)) return true;
    const discoveries = await this.#discoverOpenWorkspaceDirectories();
    const allowed = discoveries.flatMap((discovery) => discovery.directories);
    const directory = findSessionWorkingDirectory(allowed, runtime.cwd)
      ?? await this.#projectWorkingDirectory(runtime.cwd);
    if (directory) {
      this.#rememberWorkingDirectory(directory);
      runtime.refreshConfigurationState();
      return true;
    }
    if (!discoveries.length || discoveries.some((discovery) => !discovery.authoritative)) {
      throw new Error(`Unable to verify ${runtime.cwd} because Git worktree discovery failed.`);
    }

    await runtime.dispose();
    this.#removeSession(runtime.id);
    if (this.#activeSessionId === runtime.id) this.#activeSessionId = [...this.#runtimes.keys()].at(-1) ?? null;
    await this.#persist();
    this.#logger.info("Removed a Pi session record for a deleted worktree before process start.");
    this.#toastEmitter.fire({ level: "warning", message: "The session was removed because its worktree no longer exists." });
    this.#emitChange();
    return false;
  }

  async #repairGeneratedTitles(): Promise<void> {
    let changed = false;
    for (const record of this.#records.values()) {
      if (!record.sessionFile || !looksLikeGeneratedSessionName(record.title)) continue;
      const metadata = await readPiSessionMetadata(record.sessionFile);
      const title = metadata?.title && !looksLikeGeneratedSessionName(metadata.title) ? metadata.title : "New session";
      record.title = title;
      this.#runtimes.get(record.id)?.setDisplayTitle(title);
      changed = true;
    }
    if (changed) await this.#persist();
  }

  #createRuntime(record: PersistedSessionRecord, customArguments?: readonly string[]): SessionRuntime {
    const botSpec = record.botId ? this.#botLaunchSpec(record.botId) : undefined;
    return new SessionRuntime(
      record.id,
      record.cwd,
      record.title,
      () => readConfiguration(workspaceUriForPath(this.#configurationScopeCwd(record.cwd))),
      this.#proxySecrets,
      this.#logger,
      {
        onChange: (runtime) => this.#handleRuntimeChange(runtime),
        onAgentTurnCompleted: (runtime) => this.#showSystemNotification(runtime, "completed"),
        onExtensionCommandCompletionUnconfirmed: (_runtime, message) => this.#toastEmitter.fire({ level: "warning", message }),
        onEditorText: (runtime, text) => this.#setComposerTextEmitter.fire({ sessionId: runtime.id, text }),
      },
      this.#sessionTreeArtifactPath,
      this.#questionToolArtifactPath,
      record.ephemeral === true,
      customArguments,
      botSpec,
    );
  }

  #botLaunchSpec(botId: string): BotLaunchSpec {
    return {
      botId,
      prepareLaunch: async () => {
        const bot = await this.#botStore.get(botId);
        if (!bot) return { args: [], env: {} };
        const memories = await this.#botStore.readMemories(botId);
        this.#botMemoryCounts.set(botId, memories.length);
        const args: string[] = ["--append-system-prompt", buildBotSystemPrompt(bot, memories)];
        if (bot.model) args.push("--model", bot.model);
        if (bot.thinkingLevel) args.push("--thinking", bot.thinkingLevel);
        if (this.#botMemoryArtifactPath) {
          try {
            await access(this.#botMemoryArtifactPath);
            args.push("-e", this.#botMemoryArtifactPath);
          } catch { /* bundled extension absent in unit test environment */ }
        }
        return {
          args,
          env: {
            [BOT_MEMORY_FILE_ENV]: this.#botStore.memoryFilePath(botId),
            [BOT_NAME_ENV]: bot.name,
          },
        };
      },
    };
  }

  async #startRuntime(runtime: SessionRuntime, workingDirectoryValidated = false, loadLargeHistory = false): Promise<void> {
    const pending = this.#startJobs.get(runtime.id);
    if (pending) return pending;
    if (!workingDirectoryValidated && !await this.#validateRuntimeWorkingDirectory(runtime)) return;

    const sessionFile = this.#records.get(runtime.id)?.sessionFile;
    runtime.markWaitingToStart();
    const job = this.#startQueue.catch(() => undefined).then(async () => {
      if (this.#runtimes.get(runtime.id) !== runtime) return;
      try {
        await runtime.start(sessionFile);
        if (sessionFile) void this.#queueHistory(runtime, loadLargeHistory).catch(() => undefined);
      } catch (error) {
        if (this.#runtimes.get(runtime.id) !== runtime) return;
        const message = error instanceof Error ? error.message : String(error);
        this.#toastEmitter.fire({ level: "error", message: `Unable to start Pi: ${message}` });
        throw error;
      }
    });
    this.#startQueue = job.catch(() => undefined);
    this.#startJobs.set(runtime.id, job);
    try {
      await job;
      this.#reaper.ensureRunning();
    } finally {
      if (this.#startJobs.get(runtime.id) === job) this.#startJobs.delete(runtime.id);
    }
  }

  /** Runtimes with a live Pi process that nobody is looking at. In-use sessions restart their idle clock. */
  #reapCandidates(): ReapCandidate[] {
    const now = Date.now();
    const candidates: ReapCandidate[] = [];
    for (const [id, runtime] of this.#runtimes) {
      if (!this.#mayReap(id, runtime)) {
        this.#lastActiveAt.set(id, now);
        continue;
      }
      const lastActiveAt = this.#lastActiveAt.get(id) ?? now;
      this.#lastActiveAt.set(id, lastActiveAt);
      candidates.push({ id, lastActiveAt });
    }
    return candidates;
  }

  #mayReap(sessionId: string, runtime: SessionRuntime): boolean {
    if (runtime.isEphemeral || this.#temporarySessionIds.has(sessionId)) return false;
    if (this.#forkOperation || this.#startJobs.has(sessionId) || this.#historyJobs.has(sessionId)) return false;
    if (this.#treeInteractionSessions.has(sessionId) || sessionId === this.#activeSessionId) return false;
    if ([...this.#pinnedSessions()].includes(sessionId)) return false;
    return isIdleSession(runtime.view);
  }

  async #stopIfIdle(sessionId: string): Promise<void> {
    const runtime = this.#runtimes.get(sessionId);
    if (!runtime || !this.#mayReap(sessionId, runtime)) return;
    this.#logger.info(`Stopping idle Pi session ${sessionId}; it restarts when selected or sent a prompt.`);
    await runtime.stop();
  }

  #replaceRuntimeWithFork(
    operation: ForkOperation,
    original: PersistedSessionRecord,
    forkName: string,
  ): void {
    const originalRuntime = this.#createRuntime(original);
    const previousStatus = this.#lastStatuses.get(operation.sourceId) ?? operation.runtime.view.status;
    const pendingUiCount = operation.runtime.view.pendingExtensionUi.length;
    operation.runtime.rebindSessionId(operation.forkId);

    this.#runtimes.delete(operation.sourceId);
    this.#lastStatuses.delete(operation.sourceId);
    this.#lastPendingUiCounts.delete(operation.sourceId);

    this.#runtimes.set(operation.forkId, operation.runtime);
    this.#lastStatuses.set(operation.forkId, previousStatus);
    this.#lastPendingUiCounts.set(operation.forkId, pendingUiCount);
    this.#records.set(operation.forkId, {
      id: operation.forkId,
      title: forkName,
      cwd: original.cwd,
      updatedAt: Date.now(),
    });
    this.#temporarySessionIds.add(operation.forkId);

    this.#runtimes.set(operation.sourceId, originalRuntime);
    this.#lastStatuses.set(operation.sourceId, "stopped");
    this.#lastPendingUiCounts.set(operation.sourceId, 0);
    if (operation.resultSelection === "select-result") this.#activeSessionId = operation.forkId;
    else this.#ensureValidActiveSelection();
  }

  async #restoreOriginalAfterFork(operation: ForkOperation): Promise<void> {
    operation.stopPromise ??= operation.runtime.stop();
    await operation.stopPromise.catch(() => undefined);

    if (operation.phase === "reconciling") {
      await operation.runtime.dispose().catch(() => undefined);
      this.#removeSession(operation.forkId);
    }
    if (operation.resultSelection === "select-result") this.#activeSessionId = operation.sourceId;
    else this.#ensureValidActiveSelection();

    const originalRuntime = this.#requireRuntime(operation.sourceId);
    let restartError: unknown;
    try {
      await this.#startRuntime(originalRuntime, false, true);
    } catch (error) {
      restartError = error;
    }
    await Promise.resolve(this.#persist()).catch((error: unknown) => this.#logger.error("Failed to persist session collection after Fork recovery", error));
    this.#finishForkOperation(operation);
    this.#emitChange();
    if (restartError) throw restartError instanceof Error ? restartError : new Error("Unable to restart the original session after Fork recovery.", { cause: restartError });
  }

  #finishForkOperation(operation: ForkOperation): void {
    if (this.#forkOperation === operation) this.#forkOperation = null;
  }

  async #withTreeInteraction<T>(sessionId: string, operation: () => Promise<T>): Promise<T> {
    if (this.#treeInteractionSessions.has(sessionId)) throw new Error("Finish the current session-tree interaction first.");
    this.#treeInteractionSessions.add(sessionId);
    try {
      return await operation();
    } finally {
      this.#treeInteractionSessions.delete(sessionId);
    }
  }

  #assertNoForkOperation(): void {
    if (this.#forkOperation) throw new Error("Wait for the current session Fork to finish or cancel it first.");
  }

  #assertNoSessionCreation(): void {
    if (this.#sessionCreationInProgress > 0) throw new Error("Wait for the current session creation to finish.");
  }

  async #withSessionCreation<T>(operation: () => Promise<T>): Promise<T> {
    this.#assertNoForkOperation();
    this.#assertNoSessionCreation();
    this.#sessionCreationInProgress += 1;
    try {
      return await operation();
    } finally {
      this.#sessionCreationInProgress -= 1;
    }
  }

  #assertSessionOutsideFork(sessionId: string): void {
    const operation = this.#forkOperation;
    if (operation && (sessionId === operation.sourceId || sessionId === operation.forkId)) {
      throw new Error("Wait for the current session Fork to finish or cancel it first.");
    }
  }

  async #restartRuntime(runtime: SessionRuntime): Promise<void> {
    if (runtime.isEphemeral) throw new Error("Temporary sessions cannot be restarted.");
    if (!await this.#validateRuntimeWorkingDirectory(runtime)) return;
    await runtime.stop().catch(() => undefined);
    await this.#startRuntime(runtime, true, true);
  }

  async #ensureRunning(runtime: SessionRuntime): Promise<void> {
    const status = runtime.view.status;
    if (runtime.isEphemeral && (status === "stopped" || status === "failed")) {
      throw new Error("This temporary session has stopped and cannot be restarted. Close it and create a new session.");
    }
    if (status === "queued" || status === "stopped" || status === "failed") await this.#startRuntime(runtime);
    if (!this.#runtimes.has(runtime.id)) throw new Error("The session's worktree is no longer available.");
  }

  async #queueHistory(runtime: SessionRuntime, force: boolean): Promise<void> {
    const pending = this.#historyJobs.get(runtime.id);
    // An automatic load may already have decided to skip a large file; an explicit load must not
    // be answered by that decision, so it queues behind it instead of reusing it.
    if (pending && !force) return pending;
    if (!pending) runtime.markHistoryWaiting();
    const prior = pending ?? this.#historyQueue;
    const job = prior.catch(() => undefined).then(async () => {
      if (this.#runtimes.get(runtime.id) !== runtime) return;
      await runtime.loadHistory(force);
    });
    this.#historyQueue = job.catch(() => undefined);
    this.#historyJobs.set(runtime.id, job);
    try {
      await job;
    } finally {
      if (this.#historyJobs.get(runtime.id) === job) this.#historyJobs.delete(runtime.id);
    }
  }

  #handleRuntimeChange(runtime: SessionRuntime): void {
    if (this.#disposed) return;
    this.#lastActiveAt.set(runtime.id, Date.now());
    const view = runtime.view;
    const previous = this.#records.get(runtime.id);
    const previousStatus = this.#lastStatuses.get(runtime.id);
    this.#lastStatuses.set(runtime.id, view.status);
    const previousPendingUiCount = this.#lastPendingUiCounts.get(runtime.id) ?? 0;
    this.#lastPendingUiCounts.set(runtime.id, view.pendingExtensionUi.length);
    const inputRequired = previousPendingUiCount === 0 && view.pendingExtensionUi.length > 0;
    if (runtime.id !== this.#activeSessionId && inputRequired) {
      this.#toastEmitter.fire({ level: "info", message: "A background Pi session is waiting for input." });
    }
    if (inputRequired) this.#showSystemNotification(runtime, "inputRequired");
    if (previousStatus && previousStatus !== "failed" && view.status === "failed") {
      this.#showSystemNotification(runtime, "failed");
    }
    const metadataChanged = Boolean(previous && (
      previous.title !== view.title ||
      (view.sessionFile !== undefined && previous.sessionFile !== view.sessionFile) ||
      previous.cwd !== view.cwd
    ));
    const runSettled = Boolean(
      previousStatus && ["starting", "running", "stopping"].includes(previousStatus)
      && ["ready", "failed", "stopped"].includes(view.status),
    );
    if (previous && (metadataChanged || runSettled)) {
      const sessionFile = view.sessionFile ?? previous.sessionFile;
      this.#records.set(runtime.id, {
        id: runtime.id,
        title: view.title,
        cwd: view.cwd,
        ...(previous.ephemeral ? { ephemeral: true } : {}),
        ...(sessionFile && !previous.ephemeral ? { sessionFile } : {}),
        ...(previous.botId ? { botId: previous.botId } : {}),
        updatedAt: Date.now(),
      });
      void this.#persist();
      if (previous.botId) {
        const botId = previous.botId;
        if (sessionFile && sessionFile !== previous.sessionFile) {
          void this.#botStore.setCurrentSession(botId, sessionFile).then(() => this.refreshBots()).catch(() => undefined);
        } else if (runSettled) {
          void this.#botStore.touch(botId).then(() => this.refreshBots()).catch(() => undefined);
        }
      }
    }
    if (runtime.id === this.#activeSessionId && this.#sessionRunningContext !== view.isStreaming) {
      this.#sessionRunningContext = view.isStreaming;
      void vscode.commands.executeCommand("setContext", "piAgent.sessionRunning", view.isStreaming);
    }
    this.#scheduleChange();
  }

  #showSystemNotification(runtime: SessionRuntime, event: SystemNotificationEvent): void {
    if (vscode.window.state.focused) return;
    const scope = workspaceUriForPath(this.#configurationScopeCwd(runtime.view.cwd));
    if (!readConfiguration(scope).experimentalNotificationsEnabled) return;
    const backgroundSession = runtime.id !== this.#activeSessionId;
    const message = event === "inputRequired"
      ? backgroundSession ? "A background Pi session is waiting for input." : "Pi is waiting for your input."
      : event === "completed"
        ? backgroundSession ? "A background Pi session completed an agent turn." : "Pi completed an agent turn."
        : "A Pi session failed. Open VS Code for details.";
    const title = event === "completed" ? "Pi turn completed" : "Pi needs your attention";
    const nativeOptions = vscode.env.remoteName === undefined ? {} : { remoteName: vscode.env.remoteName };
    void showWindowsToast(title, message, nativeOptions).then((shown) => {
      if (!shown && !vscode.window.state.focused) this.#showVsCodeNotification(event, message);
    });
  }

  #showVsCodeNotification(event: SystemNotificationEvent, message: string): void {
    if (event === "failed") void vscode.window.showErrorMessage(message);
    else void vscode.window.showInformationMessage(message);
  }

  #scheduleChange(): void {
    if (this.#emitTimer) return;
    this.#emitTimer = setTimeout(() => {
      this.#emitTimer = null;
      this.#emitChange();
    }, 24);
  }

  #emitChange(): void {
    this.#changeEmitter.fire();
  }

  /** Force a welcome/history list refresh (e.g. when the Pi webview becomes visible). */
  async forceCatalogRefresh(): Promise<void> {
    this.#catalogRefreshInFlight = false;
    await Promise.all([this.refreshCatalogSessions(), this.refreshBots()]);
  }

  #persist(): Thenable<void> {
    const sessions = [...this.#records.values()].filter((record) => !record.ephemeral && !this.#temporarySessionIds.has(record.id));
    const activeRecord = this.#activeSessionId ? this.#records.get(this.#activeSessionId) : undefined;
    const activeSessionId = this.#activeSessionId && !activeRecord?.ephemeral && !this.#temporarySessionIds.has(this.#activeSessionId)
      ? this.#activeSessionId
      : null;
    const job = this.#persistenceQueue.catch(() => undefined).then(() => this.#persistence.save(activeSessionId, sessions));
    this.#persistenceQueue = job;
    return job;
  }

  async #discardActiveTemporarySession(): Promise<void> {
    const sessionId = this.#activeSessionId;
    if (
      !sessionId
      || !this.#temporarySessionIds.has(sessionId)
      || this.#retainedProvisionalSessionIds.has(sessionId)
    ) return;
    const runtime = this.#runtimes.get(sessionId);
    if (runtime) await runtime.dispose();
    this.#removeSession(sessionId);
    this.#activeSessionId = null;
  }

  #removeSession(sessionId: string): void {
    this.#runtimes.delete(sessionId);
    this.#records.delete(sessionId);
    this.#temporarySessionIds.delete(sessionId);
    this.#retainedProvisionalSessionIds.delete(sessionId);
    this.#lastStatuses.delete(sessionId);
    this.#lastPendingUiCounts.delete(sessionId);
    this.#lastActiveAt.delete(sessionId);
    this.#startJobs.delete(sessionId);
    this.#historyJobs.delete(sessionId);
    this.#treeInteractionSessions.delete(sessionId);
  }

  #rememberWorkingDirectory(directory: SessionWorkingDirectory): void {
    this.#workingDirectoriesByCwd.set(normalizedPath(directory.cwd), directory);
  }

  #configurationScopeCwd(cwd: string): string {
    return this.#workingDirectoriesByCwd.get(normalizedPath(cwd))?.workspaceFolderCwd ?? cwd;
  }

  #withWorkingDirectoryLabel(view: SessionRuntime["view"]): SessionRuntime["view"] {
    const label = this.#workingDirectoryLabel(view.cwd);
    return label.workingDirectoryLabel ? { ...view, ...label } : view;
  }

  #workingDirectoryLabel(cwd: string): { workingDirectoryLabel?: string } {
    if (isOpenWorkspaceFolder(cwd)) return {};
    return { workingDirectoryLabel: this.#workingDirectoriesByCwd.get(normalizedPath(cwd))?.directoryName ?? basename(cwd) };
  }

  #ensureValidActiveSelection(): void {
    if (this.#activeSessionId && this.#records.has(this.#activeSessionId)) return;
    const ids = [...this.#runtimes.keys(), ...this.#records.keys()];
    const unique = [...new Set(ids)];
    this.#activeSessionId = unique.at(-1) ?? null;
  }

  #requireRuntime(sessionId: string): SessionRuntime {
    const runtime = this.#ensureRuntime(sessionId);
    if (!runtime) throw new Error(`Unknown Pi session: ${sessionId}`);
    return runtime;
  }

  #requireActiveId(): string {
    if (!this.#activeSessionId) throw new Error("No active Pi session");
    return this.#activeSessionId;
  }
}

const NEW_SESSION_GROUP_LABEL: Record<PlannedNewSessionDirectory["kind"], string> = {
  workspace: "工作区文件夹",
  project: "已有项目目录",
  worktree: "Git worktrees",
};

async function pickSessionWorkingDirectory(
  planned: readonly PlannedNewSessionDirectory[],
): Promise<SessionWorkingDirectory | undefined> {
  if (!planned.length) return undefined;
  if (planned.length === 1) return planned[0]!.directory;
  type Item = vscode.QuickPickItem & { directory?: SessionWorkingDirectory };
  const items: Item[] = [];
  let lastKind: PlannedNewSessionDirectory["kind"] | undefined;
  for (const entry of planned) {
    // Separator only *between* groups: the first row must stay a selectable entry.
    if (lastKind !== undefined && entry.kind !== lastKind) {
      items.push({ kind: vscode.QuickPickItemKind.Separator, label: NEW_SESSION_GROUP_LABEL[entry.kind] });
    }
    lastKind = entry.kind;
    const { directory } = entry;
    items.push({
      label: newSessionItemLabel(entry),
      description: newSessionItemDescription(entry),
      detail: directory.cwd,
      directory,
    });
  }
  const title = planned.find((entry) => entry.kind === "workspace")?.directory.directoryName ?? "workspace";
  const selected = await vscode.window.showQuickPick(items, {
    title: `New Pi session · ${title}`,
    placeHolder: "Choose where Pi should run",
    matchOnDescription: true,
    matchOnDetail: true,
    ignoreFocusOut: true,
  });
  return selected?.directory;
}

function newSessionItemLabel(entry: PlannedNewSessionDirectory): string {
  const { directory } = entry;
  if (entry.kind === "workspace") {
    return directory.isCurrent
      ? "$(folder-active) Current workspace"
      : `$(folder) ${directory.directoryName}`;
  }
  if (entry.kind === "project") return `$(folder-opened) ${directory.directoryName}`;
  return `$(git-branch) ${directory.branch ?? (directory.detached ? "Detached HEAD" : directory.directoryName)}`;
}

function newSessionItemDescription(entry: PlannedNewSessionDirectory): string {
  const { directory } = entry;
  if (entry.kind === "workspace") {
    return directory.branch && directory.isCurrent
      ? `${directory.branch} · ${directory.directoryName}`
      : directory.directoryName;
  }
  if (entry.kind === "project") return basename(directory.workspaceFolderCwd);
  return directory.directoryName;
}

async function pathIsDirectory(path: string): Promise<boolean> {
  try {
    const stat = await vscode.workspace.fs.stat(vscode.Uri.file(path));
    return Boolean(stat.type & vscode.FileType.Directory);
  } catch {
    return false;
  }
}

function isOpenWorkspaceFolder(cwd: string): boolean {
  return Boolean(vscode.workspace.workspaceFolders?.some((folder) => samePath(folder.uri.fsPath, cwd)));
}

function forkSessionName(title: string): string {
  const source = title.trim();
  return (source ? `Fork: ${source}` : "Fork session").slice(0, 160);
}

function compactCommandInstructions(text: string): string | null {
  const normalized = normalizePiSlashPrompt(text);
  if (normalized === "/compact") return "";
  return normalized.startsWith("/compact ") ? normalized.slice("/compact ".length).trim() : null;
}

async function confirmClose(runtime: SessionRuntime): Promise<boolean> {
  const view = runtime.view;
  const ephemeralWithPrompt = view.isEphemeral
    && view.conversationItems.some((item) => item.type === "turn" && item.userMessage?.role === "user");
  if (!ephemeralWithPrompt && !view.isStreaming && view.pendingExtensionUi.length === 0) return true;
  const choice = await vscode.window.showWarningMessage(
    ephemeralWithPrompt
      ? "Closing this temporary session will permanently discard its conversation. This cannot be undone."
      : view.pendingExtensionUi.length > 0
        ? "Closing this Pi session will cancel its pending user interaction and stop its Pi process. Persisted Pi history is retained."
        : "Closing this Pi session will stop its active response and tools. Persisted Pi history is retained.",
    { modal: true },
    "Close session",
  );
  return choice === "Close session";
}

async function confirmRestart(runtimes: readonly SessionRuntime[]): Promise<boolean> {
  const disruptive = runtimes.some((runtime) => runtime.view.isStreaming || runtime.view.pendingExtensionUi.length > 0);
  if (!disruptive) return true;
  const choice = await vscode.window.showWarningMessage(
    runtimes.length > 1
      ? "Restarting all Pi sessions will stop active responses, tools, and pending extension UI requests. Persisted Pi history is retained."
      : "Restarting this Pi session will stop its active response, tools, and pending extension UI requests. Persisted Pi history is retained.",
    { modal: true },
    runtimes.length > 1 ? "Restart all sessions" : "Restart session",
  );
  return Boolean(choice);
}

function activeWorkspaceFolder(): vscode.WorkspaceFolder | undefined {
  const editorUri = vscode.window.activeTextEditor?.document.uri;
  return (editorUri ? vscode.workspace.getWorkspaceFolder(editorUri) : undefined) ?? vscode.workspace.workspaceFolders?.[0];
}

function samePath(left: string, right: string): boolean {
  return normalizedPath(left) === normalizedPath(right);
}

function normalizedPath(path: string): string {
  const value = normalize(resolve(path));
  return process.platform === "win32" ? value.toLowerCase() : value;
}

function looksLikeGeneratedSessionName(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d+)?Z?_[0-9a-f-]{8,}$/i.test(value);
}
