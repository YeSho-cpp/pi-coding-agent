import type { BotProfileView } from "./botModel.js";
import type {
  CatalogSessionSummaryView,
  SessionSummaryView,
  SessionViewModel,
  WorkspaceFolderView,
} from "./sessionViewModel.js";

export type WebviewSurface =
  | { kind: "sidebar" }
  | { kind: "panel"; sessionId: string };

export interface WebviewPresentationView {
  surface: WebviewSurface;
  workspaceName: string;
  workspacePath: string;
  /** All open workspace folders in VS Code order so the sidebar can group by project. */
  workspaceFolders?: WorkspaceFolderView[];
  sessions: SessionSummaryView[];
  /** On-disk Pi sessions for the welcome/history list. */
  catalogSessions?: CatalogSessionSummaryView[];
  /** Persistent role-based Bots. */
  bots?: BotProfileView[];
  /** User-starred model keys (`provider/id`), persisted globally. */
  favoriteModelIds?: string[];
  /** Welcome top bar lists (host-scanned). */
  welcomeSkills?: string[];
  welcomeExtensions?: string[];
  /** The sidebar selection. Panel focus never changes this value. */
  activeSessionId: string | null;
  displayedSession: SessionViewModel | null;
  composerDraftAuthority: "webview" | "host";
  sidebarSessionExternalized: boolean;
  piAvailable: boolean;
  piError?: string;
  /** VS Code extension package version (welcome header). */
  extensionVersion?: string;
  /** `piAgent.session.barCollapsedByDefault`: whether the session bar starts hidden. */
  sessionBarCollapsedByDefault?: boolean;
}
