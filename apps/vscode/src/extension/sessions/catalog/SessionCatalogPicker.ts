import * as vscode from "vscode";

import { workspaceUriForPath } from "../../configuration/workspaceScope.js";
import {
  findSessionWorkingDirectory,
  type SessionWorkingDirectory,
} from "../SessionWorkingDirectories.js";
import {
  readPiSessionMetadata,
  type PiSessionCatalogEntry,
} from "./SessionCatalog.js";

/** Opens VS Code's native file dialog to pick and validate a Pi JSONL session file. */
export async function browsePiSessionFile(
  directories: readonly SessionWorkingDirectory[],
): Promise<PiSessionCatalogEntry | undefined> {
  const current = directories[0];
  if (!current) return undefined;

  const files = await vscode.window.showOpenDialog({
    title: "Open Pi session file",
    canSelectFiles: true,
    canSelectFolders: false,
    canSelectMany: false,
    filters: { "Pi session": ["jsonl"] },
    defaultUri: workspaceUriForPath(current.cwd),
  });
  if (!files?.[0]) return undefined;

  const entry = await readPiSessionMetadata(files[0].fsPath);
  if (!entry) throw new Error("The selected file is not a readable Pi session.");
  if (!findSessionWorkingDirectory(directories, entry.cwd)) {
    const choice = await vscode.window.showWarningMessage(
      `This session belongs to ${entry.cwd}, which is not an available worktree for this workspace.`,
      "Open folder",
    );
    if (choice === "Open folder") {
      await vscode.commands.executeCommand("vscode.openFolder", workspaceUriForPath(entry.cwd));
    }
    return undefined;
  }
  return entry;
}
