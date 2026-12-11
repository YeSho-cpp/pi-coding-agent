import { homedir } from "node:os";

import * as vscode from "vscode";

import type { HostToWebviewPayload } from "../../shared/bridge/hostToWebview.js";
import type { WebviewToHostMessage } from "../../shared/bridge/webviewToHost.js";
import type { ComposerDraftView } from "../../shared/model/composerDraftModel.js";
import { resolveReferencePath } from "../_shared/paths/expandHome.js";
import { captureActiveFileReference } from "../composer/mentions/captureActiveFile.js";
import { captureActiveSelection } from "../composer/mentions/captureSelection.js";
import { captureContextItems, contextId, pickContextItemsQuickPick } from "../composer/mentions/contextAttachPicker.js";
import { fileIconDataUri } from "../composer/mentions/fileIcons.js";
import { highlightFence } from "../highlight/codeHighlighter.js";
import { formatFileMention } from "../composer/mentions/formatFileMention.js";
import type { ContextAttachItemView } from "../../shared/model/contextAttachModel.js";
import { listEditorMentionSpecials } from "../composer/mentions/editorMentionSpecials.js";
import { readMcpServers } from "../mcp/readMcpServers.js";
import { applyMcpServerEnabled } from "../mcp/writeMcpServerEnabled.js";
import type { WorkspaceFileSearch } from "../fd/WorkspaceFileSearch.js";
import { workspaceFileBoosts, workspaceFileExcludeRules } from "../composer/mentions/workspaceFileSearchContext.js";
import { configurePiExecutable } from "../configuration/configurePiExecutable.js";
import { readConfiguration } from "../configuration/readConfiguration.js";
import { workspaceUriForPath } from "../configuration/workspaceScope.js";
import { openReferencedLocation } from "../conversation/openReferencedLocation.js";
import { sessionToolPaths } from "../conversation/sessionPathEvidence.js";
import { exportDiagnostics } from "../diagnostics/exportDiagnostics.js";
import type { DiagnosticLogger } from "../diagnostics/DiagnosticLogger.js";
import { openFileDiff } from "../file-changes/GitBaseContentProvider.js";
import { openEditBaseDiff } from "../file-changes/EditBaseContentProvider.js";
import type { ComposerExternalEditorOpenResult } from "../composer/ComposerExternalEditor.js";
import type { SessionRegistry } from "../sessions/SessionRegistry.js";
import type { ComposerDraftCache } from "./ComposerDraftCache.js";
import { resolveLocalMarkdownImage } from "./markdown-images/MarkdownImageResolver.js";
import type { ConnectionContext } from "./webviewTypes.js";

export interface DispatchConnection extends ConnectionContext {
  readonly fileSearch: WorkspaceFileSearch;
  post(message: HostToWebviewPayload): void;
  insertPromptText(text: string): void;
}

export interface WebviewActionDispatcherDependencies {
  registry: SessionRegistry;
  logger: DiagnosticLogger;
  drafts: ComposerDraftCache;
  openPanel(sessionId: string, draft?: ComposerDraftView): void | Promise<void>;
  revealPanel(sessionId: string): void | Promise<void>;
  openComposerEditor(sessionId: string, text: string): Promise<ComposerExternalEditorOpenResult>;
  setEditorChipAttached?(attached: boolean): void;
}

const SIDEBAR_ONLY_ACTIONS = new Set<WebviewToHostMessage["type"]>([
  "openFolder",
  "createSession",
  "createSessionWithArguments",
  "resumeSession",
  "activateSession",
  "closeSession",
  "renameSession",
  "openSessionPanel",
  "revealSessionPanel",
  "openSettings",
  "openProxySettings",
  "restartSession",
  "configureExecutable",
  "exportDiagnostics",
  "retryStart",
  "checkPiIntegration",
  "readMcpServers",
  "setMcpServerEnabled",
  "refreshCommands",
  "openBot",
  "createBot",
  "updateBot",
  "deleteBot",
  "startNewBotPart",
  "openBotPastPart",
]);

const SIDEBAR_COLLECTION_TARGET_ACTIONS = new Set<WebviewToHostMessage["type"]>([
  "activateSession",
  "closeSession",
  "renameSession",
  "revealSessionPanel",
  "restartSession",
  "retryStart",
  "checkPiIntegration",
  "readMcpServers",
  "setMcpServerEnabled",
  "refreshCommands",
]);

export class WebviewActionDispatcher {
  readonly #registry: SessionRegistry;
  readonly #logger: DiagnosticLogger;
  readonly #drafts: ComposerDraftCache;
  readonly #openPanel: (sessionId: string, draft?: ComposerDraftView) => void | Promise<void>;
  readonly #revealPanel: (sessionId: string) => void | Promise<void>;
  readonly #openComposerEditor: (sessionId: string, text: string) => Promise<ComposerExternalEditorOpenResult>;
  readonly #setEditorChipAttached: (attached: boolean) => void;

  constructor(dependencies: WebviewActionDispatcherDependencies) {
    this.#registry = dependencies.registry;
    this.#logger = dependencies.logger;
    this.#drafts = dependencies.drafts;
    this.#openPanel = (sessionId, draft) => draft
      ? dependencies.openPanel(sessionId, draft)
      : dependencies.openPanel(sessionId);
    this.#revealPanel = (sessionId) => dependencies.revealPanel(sessionId);
    this.#openComposerEditor = (sessionId, text) => dependencies.openComposerEditor(sessionId, text);
    this.#setEditorChipAttached = (attached) => dependencies.setEditorChipAttached?.(attached);
  }

  async dispatch(message: WebviewToHostMessage, connection: DispatchConnection): Promise<void> {
    if (connection.surface.kind === "panel" && SIDEBAR_ONLY_ACTIONS.has(message.type)) {
      throw new Error(message.type === "resumeSession"
        ? "Open the Pi sidebar to resume a session."
        : "This action is available only from the Pi sidebar.");
    }
    if (message.type === "loadMarkdownImage") {
      await this.#loadMarkdownImage(message, connection);
      return;
    }
    this.#authorizeSessionTarget(message, connection);

    switch (message.type) {
      case "ready":
        return;
      case "openFolder":
        await vscode.commands.executeCommand("vscode.openFolder");
        return;
      case "createSession":
        await this.#registry.createSession(message.ephemeral ?? false, message.cwd);
        return;
      case "createSessionWithArguments":
        await this.#registry.createSessionWithCustomArguments();
        return;
      case "resumeSession":
        await this.#registry.resumeSession();
        return;
      case "openSessionPanel":
        await this.#openPanel(message.sessionId, message.draft);
        return;
      case "revealSessionPanel":
        await this.#revealPanel(message.sessionId);
        return;
      case "updateComposerDraft":
        if (connection.surface.kind !== "panel" && !this.#drafts.hasPendingSubmission(message.sessionId)) {
          throw new Error("Only an externalized Composer synchronizes drafts to the Host.");
        }
        this.#drafts.applyMutation(message.sessionId, message.draft);
        return;
      case "openComposerEditor":
        if (await this.#openComposerEditor(message.sessionId, message.text) === "already-open") {
          connection.post({ type: "toast", level: "info", message: "Finish the open composer editor tab first." });
        }
        return;
      case "activateSession":
        await this.#registry.activateSession(message.sessionId);
        return;
      case "openCatalogSession":
        await this.#registry.openCatalogSessionByPath(message.path);
        return;
      case "renameCatalogSession":
        await this.#registry.renameCatalogSession(message.path, message.name);
        connection.post({ type: "toast", level: "info", message: "已重命名会话" });
        return;
      case "deleteCatalogSession":
        await this.#registry.deleteCatalogSession(message.path);
        connection.post({ type: "toast", level: "info", message: "已删除会话" });
        return;
      case "closeSession":
        await this.#registry.closeSession(message.sessionId);
        return;
      case "renameSession":
        await this.#registry.rename(message.sessionId, message.name);
        return;
      case "copyText":
        await vscode.env.clipboard.writeText(message.text);
        connection.post({ type: "toast", level: "info", message: "Copied to clipboard." });
        return;
      case "sendPrompt": {
        const hostOwnsDraft = connection.surface.kind === "panel"
          || this.#drafts.hasPendingSubmission(message.sessionId);
        try {
          const submitted = hostOwnsDraft
            ? this.#drafts.beginSubmission(message.sessionId, message.requestId, {
                revision: message.draftRevision,
                text: message.text,
                images: message.images,
              })
            : { text: message.text, images: message.images };
          await this.#registry.sendPrompt(message.sessionId, submitted.text, submitted.images, message.streamingBehavior);
          if (hostOwnsDraft) this.#drafts.resolveSubmission(message.sessionId, message.requestId, true);
          connection.post({ type: "promptResult", requestId: message.requestId, ok: true });
        } catch (error) {
          const errorText = error instanceof Error ? error.message : String(error);
          if (hostOwnsDraft) this.#drafts.resolveSubmission(message.sessionId, message.requestId, false);
          connection.post({ type: "promptResult", requestId: message.requestId, ok: false, error: errorText });
        }
        return;
      }
      case "abort":
        await this.#registry.abort(message.sessionId);
        return;
      case "cancelFork":
        await this.#registry.cancelFork(message.sessionId);
        return;
      case "branchHere":
        await this.#registry.branchHere(message.sessionId, message.entryId, message.hasDraft);
        return;
      case "switchBranch":
        await this.#registry.switchBranch(message.sessionId, message.branchPointId, message.hasDraft);
        return;
      case "forkMessage": {
        let result: Awaited<ReturnType<SessionRegistry["forkMessage"]>>;
        try {
          const selection = connection.surface.kind === "sidebar" ? "select-result" : "preserve-sidebar-selection";
          result = await this.#registry.forkMessage(message.sessionId, message.entryId, selection);
        } catch (error) {
          connection.post({
            type: "forkResult",
            requestId: message.requestId,
            ok: false,
            error: error instanceof Error ? error.message : String(error),
          });
          return;
        }

        connection.post({ type: "forkResult", requestId: message.requestId, ok: true, ...result });
        if (!result.cancelled && result.forkSessionId && connection.surface.kind === "panel") {
          try {
            await this.#openPanel(result.forkSessionId);
          } catch (error) {
            this.#logger.error(`Fork result Session Tab failed to open for ${result.forkSessionId}`, error);
            connection.post({
              type: "toast",
              level: "error",
              message: "Fork succeeded, but its Session Tab could not be opened. Select the Fork result in the sidebar.",
            });
          }
        }
        return;
      }
      case "setModel":
        await this.#registry.setModel(message.sessionId, message.provider, message.modelId);
        return;
      case "setThinkingLevel":
        await this.#registry.setThinkingLevel(message.sessionId, message.level);
        return;
      case "respondExtensionUi":
        await this.#registry.respondExtensionUi(message.sessionId, message.requestId, message.response);
        return;
      case "respondQuestion":
        await this.#registry.respondQuestion(message.sessionId, message.requestId, message.response);
        return;
      case "addSelection": {
        const text = captureActiveSelection();
        if (!text) throw new Error("Open a workspace file first.");
        connection.insertPromptText(`${text} `);
        return;
      }
      case "addCurrentFile": {
        const text = captureActiveFileReference();
        if (!text) throw new Error("Open a workspace file first.");
        connection.insertPromptText(`${text} `);
        return;
      }
      case "captureContext": {
        const items = captureContextItems(message.kind);
        if (!items.length) throw new Error("Open a workspace file in the editor first.");
        const session = this.#displayedSession(connection);
        connection.post({
          type: "contextAttachPicked",
          items,
          ...(session?.id ? { sessionId: session.id } : {}),
        });
        return;
      }
      case "setEditorChipAttached":
        this.#setEditorChipAttached(message.attached);
        return;
      case "pickContext": {
        const session = this.#displayedSession(connection);
        const cwd = session?.cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || process.cwd();
        const mode = message.mode === "files" ? "filesAndFolders" : message.mode;
        const items = await pickContextItemsQuickPick(
          connection.fileSearch.search.bind(connection.fileSearch),
          cwd,
          mode,
        );
        if (!items.length) {
          // Cancel / Esc — do not show a noisy empty-selection toast.
          return;
        }
        const sessionId = session?.id;
        connection.post({
          type: "contextAttachPicked",
          items,
          ...(sessionId ? { sessionId } : {}),
        });
        connection.post({
          type: "toast",
          level: "info",
          message: `已选择 ${items.length} 项，已写入 Composer @引用`,
        });
        return;
      }
      case "openFile": {
        const session = this.#displayedSession(connection);
        // Read lazily: only a reference the session's directory cannot resolve needs the history.
        await openReferencedLocation(
          message,
          session?.cwd,
          session ? () => sessionToolPaths(session.conversationItems, session.cwd) : undefined,
        );
        return;
      }
      case "openDiff": {
        // The Webview sends the path as the tool wrote it, which can be `~/x` or relative to the
        // session; resolving it here uses the session's cwd and this machine's home.
        const path = resolveReferencePath(message.path, this.#displayedSession(connection)?.cwd ?? "");
        const opened = message.baseToolCallId
          ? await openEditBaseDiff(path, message.baseToolCallId)
          : false;
        if (!opened) await openFileDiff(path);
        return;
      }
      case "openExternal": {
        const uri = vscode.Uri.parse(message.url, true);
        if (uri.scheme !== "https" && uri.scheme !== "http") throw new Error("Only HTTP(S) links can be opened.");
        await vscode.env.openExternal(uri);
        return;
      }
      case "refreshCommands":
        await this.#registry.refreshCommands(message.sessionId);
        return;
      case "checkPiIntegration":
        await this.#registry.checkPiIntegration(message.sessionId);
        return;
      case "readMcpServers": {
        // Resolve by the requested session, not by whatever this surface happens to display:
        // the config read, the command target and the echoed id must all be the same session.
        const session = this.#registry.sessionView(message.sessionId);
        if (!session) throw new Error("This Pi session no longer exists.");
        const result = await readMcpServers(session.cwd);
        this.#logger.debug(`MCP servers read from ${result.paths.user}: ${result.servers.length}`);
        connection.post({
          type: "mcpServers",
          sessionId: message.sessionId,
          servers: result.servers,
          ...(result.warning ? { warning: result.warning } : {}),
        });
        return;
      }
      case "highlightCode": {
        const html = await highlightFence(message.lang, message.code);
        connection.post({ type: "highlightCodeResult", requestId: message.requestId, html });
        return;
      }
      case "fileIcon": {
        // Chips carry the parsed reference; folders usually end with a separator, but older
        // messages were sent without one — stat the path so those still get folder artwork.
        let isDirectory = /[\\/]$/.test(message.path);
        if (!isDirectory) {
          try {
            const { stat } = await import("node:fs/promises");
            const resolved = resolveReferencePath(message.path, this.#displayedSession(connection)?.cwd ?? "");
            isDirectory = (await stat(resolved)).isDirectory();
          } catch {
            /* missing path: treat as a file */
          }
        }
        const name = message.path.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";
        const dataUri = name ? fileIconDataUri(name, isDirectory) : undefined;
        connection.post({ type: "fileIconResult", requestId: message.requestId, dataUri: dataUri ?? null });
        return;
      }
      case "setMcpServerEnabled": {
        const session = this.#registry.sessionView(message.sessionId);
        if (!session) throw new Error("This Pi session no longer exists.");
        // A config edit, not a Pi command: no live session is needed, and the running process
        // picks the file up on its next start.
        await applyMcpServerEnabled(session.cwd, message.server, message.enabled, process.env);
        const result = await readMcpServers(session.cwd);
        connection.post({
          type: "mcpServers",
          sessionId: message.sessionId,
          servers: result.servers,
          ...(result.warning ? { warning: result.warning } : {}),
        });
        return;
      }
      case "refreshModels":
        await this.#registry.refreshModels(message.sessionId);
        return;
      case "toggleFavoriteModel":
        await this.#registry.toggleFavoriteModel(message.modelKey);
        return;
      case "loadHistory":
        await this.#registry.loadHistory(message.sessionId);
        return;
      case "searchWorkspaceFiles":
        await this.#searchWorkspaceFiles(message, connection);
        return;
      case "openShellInTerminal": {
        const session = this.#displayedSession(connection);
        const cwd = session?.cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        const terminal =
          vscode.window.terminals.find((t) => t.name === "Pi")
          || vscode.window.createTerminal(cwd ? { name: "Pi", cwd } : { name: "Pi" });
        terminal.show();
        terminal.sendText(message.command, true);
        return;
      }
      case "setAgentPermissionMode": {
        const scope = vscode.workspace.workspaceFolders?.[0]?.uri;
        await vscode.workspace
          .getConfiguration("piAgent", scope)
          .update("agent.permissionMode", message.mode, vscode.ConfigurationTarget.WorkspaceFolder);
        connection.post({
          type: "toast",
          level: "info",
          message: message.mode === "restricted"
            ? "Permission mode: restricted. Restart the session to drop bash/edit/write tools."
            : `Permission mode: ${message.mode}`,
        });
        this.#registry.refreshConfigurationState();
        return;
      }
      case "openSettings":
        await vscode.commands.executeCommand("workbench.action.openSettings", "@ext:yesho.pi-coding-agent-vscode");
        return;
      case "openBot":
        await this.#registry.openBot(message.botId);
        return;
      case "createBot":
        await this.#registry.createBot({
          name: message.name,
          role: message.role,
          instructions: message.instructions,
          color: message.color,
          ...(message.cwd !== undefined ? { cwd: message.cwd } : {}),
          ...(message.model !== undefined ? { model: message.model } : {}),
          ...(message.thinkingLevel !== undefined ? { thinkingLevel: message.thinkingLevel } : {}),
        });
        return;
      case "updateBot": {
        const details = await this.#registry.updateBot(message.botId, {
          ...(message.name !== undefined ? { name: message.name } : {}),
          ...(message.role !== undefined ? { role: message.role } : {}),
          ...(message.instructions !== undefined ? { instructions: message.instructions } : {}),
          ...(message.color !== undefined ? { color: message.color } : {}),
          ...(message.cwd !== undefined ? { cwd: message.cwd } : {}),
          ...(message.model !== undefined ? { model: message.model } : {}),
          ...(message.thinkingLevel !== undefined ? { thinkingLevel: message.thinkingLevel } : {}),
        });
        connection.post({ type: "botDetails", details });
        return;
      }
      case "deleteBot":
        await this.#registry.deleteBot(message.botId);
        return;
      case "startNewBotPart":
        await this.#registry.startNewBotPart(message.botId);
        return;
      case "openBotPastPart":
        await this.#registry.openBotPastPart(message.botId, message.path);
        return;
      case "requestBotDetails": {
        const details = await this.#registry.botDetails(message.botId);
        connection.post({ type: "botDetails", details });
        return;
      }
      case "addBotMemory": {
        const details = await this.#registry.addBotMemory(message.botId, message.text);
        connection.post({ type: "botDetails", details });
        return;
      }
      case "editBotMemory": {
        const details = await this.#registry.editBotMemory(message.botId, message.memoryId, message.text);
        connection.post({ type: "botDetails", details });
        return;
      }
      case "deleteBotMemory": {
        const details = await this.#registry.deleteBotMemory(message.botId, message.memoryId);
        connection.post({ type: "botDetails", details });
        return;
      }
      case "openBotMemoryFile":
        await this.#registry.openBotMemoryFile(message.botId);
        return;
      case "setStreamingBehavior": {
        const behavior = message.behavior;
        const scope = vscode.workspace.workspaceFolders?.[0]?.uri;
        await vscode.workspace
          .getConfiguration("piAgent", scope)
          .update("composer.streamingBehavior", behavior, vscode.ConfigurationTarget.Global);
        this.#registry.refreshConfigurationState();
        connection.post({
          type: "toast",
          level: "info",
          message: behavior === "steer"
            ? "默认发送：Steer（流式中插队/转向）"
            : "默认发送：Queue（等当前任务结束后排队）",
        });
        return;
      }
      case "setStreamingBehavior": {
        const scope = vscode.workspace.workspaceFolders?.[0]?.uri;
        await vscode.workspace
          .getConfiguration("piAgent", scope)
          .update("composer.streamingBehavior", message.behavior, vscode.ConfigurationTarget.Global);
        this.#registry.refreshConfigurationState();
        connection.post({
          type: "toast",
          level: "info",
          message: message.behavior === "steer"
            ? "默认发送：Steer（流式中插队/转向）"
            : "默认发送：Queue（等当前任务结束后排队）",
        });
        return;
      }
      case "revealPath": {
        const { Uri } = await import("vscode");
        const uri = Uri.file(message.path);
        try {
          await vscode.commands.executeCommand("revealInExplorer", uri);
        } catch {
          vscode.window.showInformationMessage(message.path);
        }
        return;
      }
      case "listWelcomeResources": {
        this.#registry.refreshWelcomeLists();
        await this.#registry.refreshWelcomeResources();
        const { readdir, stat, readFile } = await import("node:fs/promises");
        const os = await import("node:os");
        const { join } = await import("node:path");
        const home = os.homedir() || process.env.HOME || process.env.USERPROFILE || "";
        const skillsPaths = [
          join(home, ".pi", "agent", "skills"),
          join(home, ".agents", "skills"),
          ...(vscode.workspace.workspaceFolders?.map((f) => join(f.uri.fsPath, ".agents", "skills")) ?? []),
        ];
        const extensionsPaths = [
          join(home, ".pi", "agent", "extensions"),
          ...(vscode.workspace.workspaceFolders?.map((f) => join(f.uri.fsPath, ".pi", "extensions")) ?? []),
        ];
        const skills = this.#registry.welcomeSkills;
        const extensions = this.#registry.welcomeExtensions;
        connection.post({
          type: "welcomeResources",
          version: this.#registry.extensionVersion,
          skills,
          extensions,
          skillsPaths: skillsPaths.filter(Boolean),
          extensionsPaths: extensionsPaths.filter(Boolean),
        });
        if (skills.length === 0) {
          connection.post({
            type: "toast",
            level: "info",
            message: `未扫描到 skills · HOME=${home || "?"} · 例如 ${skillsPaths[0]}`,
          });
        }
        void readdir; void stat; void readFile;
        return;
      }
      case "saveImage": {
        const base64 = message.dataUrl.slice(message.dataUrl.indexOf(",") + 1);
        const buffer = Buffer.from(base64, "base64");
        // OpenChamber: default to Desktop + friendly title.
        const defaultPath = `${homedir()}/Desktop/${message.fileName}`;
        const uri = await vscode.window.showSaveDialog({
          defaultUri: vscode.Uri.file(defaultPath),
          title: "保存为图片",
          filters: { PNG: ["png"], JPEG: ["jpg", "jpeg"] },
          saveLabel: "Save image",
        });
        if (!uri) {
          connection.post({ type: "saveImageResult", requestId: message.requestId, ok: false, error: "cancelled" });
          return;
        }
        await vscode.workspace.fs.writeFile(uri, new Uint8Array(buffer));
        connection.post({ type: "saveImageResult", requestId: message.requestId, ok: true, path: uri.fsPath });
        connection.post({ type: "toast", level: "info", message: `Image saved: ${uri.fsPath}` });
        return;
      }
      case "openProxySettings":
        await vscode.commands.executeCommand("piAgent.configureProxy");
        return;
      case "restartSession":
        await this.#registry.retrySession(message.sessionId);
        return;
      case "configureExecutable":
        await configurePiExecutable();
        return;
      case "exportDiagnostics":
        await exportDiagnostics(this.#logger, this.#registry.diagnosticsSummary());
        return;
      case "retryStart":
        await this.#registry.retrySession(message.sessionId);
        return;
    }
  }

  async #loadMarkdownImage(
    message: Extract<WebviewToHostMessage, { type: "loadMarkdownImage" }>,
    connection: DispatchConnection,
  ): Promise<void> {
    try {
      this.#authorizeSessionTarget(message, connection);
    } catch {
      connection.post({
        type: "markdownImageResult",
        requestId: message.requestId,
        sessionId: message.sessionId,
        result: { ok: false, reason: "invalidSource" },
      });
      return;
    }

    const session = this.#displayedSession(connection);
    const result = session
      ? await resolveLocalMarkdownImage(message.source, session.cwd, session.attachmentLimits.maxImageBytes)
      : { ok: false as const, reason: "invalidSource" as const };
    connection.post({
      type: "markdownImageResult",
      requestId: message.requestId,
      sessionId: message.sessionId,
      result,
    });
  }

  #authorizeSessionTarget(message: WebviewToHostMessage, connection: ConnectionContext): void {
    if (!("sessionId" in message) || !message.sessionId) return;
    if (connection.surface.kind === "sidebar" && SIDEBAR_COLLECTION_TARGET_ACTIONS.has(message.type)) {
      if (!this.#registry.hasSession(message.sessionId)) throw new Error("This Pi session no longer exists.");
      return;
    }
    if (!connection.sessionId || message.sessionId !== connection.sessionId) {
      throw new Error("The Webview action does not target the Session displayed by this surface.");
    }
    if (!this.#registry.hasSession(message.sessionId)) throw new Error("This Pi session no longer exists.");
  }

  #displayedSession(connection: ConnectionContext) {
    return connection.sessionId ? this.#registry.sessionView(connection.sessionId) : null;
  }

  async #searchWorkspaceFiles(
    message: Extract<WebviewToHostMessage, { type: "searchWorkspaceFiles" }>,
    connection: DispatchConnection,
  ): Promise<void> {
    try {
      const session = this.#displayedSession(connection);
      if (!session) throw new Error("The displayed Session changed before file search completed.");
      const scope = workspaceUriForPath(session.cwd);
      const configuration = readConfiguration(scope);
      const items = await connection.fileSearch.search(
        session.cwd,
        message.query,
        message.limit,
        workspaceFileBoosts(session),
        {
          excludeRules: workspaceFileExcludeRules(scope, configuration.fileMentionRespectSearchExclude),
          respectIgnoreFiles: configuration.fileMentionRespectIgnoreFiles,
          followSymlinks: configuration.fileMentionFollowSymlinks,
        },
      );
      const specials = listEditorMentionSpecials(message.query);
      connection.post({
        type: "workspaceFileSuggestions",
        requestId: message.requestId,
        items,
        ...(specials.length ? { specials } : {}),
      });
    } catch (error) {
      const errorText = error instanceof Error ? error.message : String(error);
      this.#logger.error("Workspace file completion failed", error);
      connection.post({ type: "workspaceFileSuggestions", requestId: message.requestId, items: [], error: errorText });
    }
  }
}
