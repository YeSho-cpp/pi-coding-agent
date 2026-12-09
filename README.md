<p align="center">
  <img src="apps/vscode/assets/icon.png" alt="Pi Coding Agent UI" width="96">
</p>

<h1 align="center">Pi Coding Agent UI</h1>

<p align="center">
  <strong>A native VS Code workspace for <a href="https://github.com/earendil-works/pi">Pi Coding Agent</a></strong><br>
  Project-grouped session sidebar, persistent role-based Bots with long-term memory, cross-repo file chips, and rich diff/diagram surfaces — powered directly by your local <code>pi</code> CLI.
</p>

<p align="center">
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/YeSho-cpp/pi-coding-agent/releases/latest"><img src="https://img.shields.io/github/v/release/YeSho-cpp/pi-coding-agent?style=flat-square&label=Release&color=2563EB&labelColor=1F2430" alt="Latest Release"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=yesho.pi-coding-agent-vscode"><img src="https://img.shields.io/visual-studio-marketplace/v/yesho.pi-coding-agent-vscode?style=flat-square&label=Marketplace&color=007ACC&labelColor=1F2430&logo=visual-studio-code&logoColor=white" alt="VS Code Marketplace"></a>
  <img src="https://img.shields.io/badge/VS%20Code-1.99%2B-007ACC?style=flat-square&labelColor=1F2430" alt="VS Code 1.99+">
  <img src="https://img.shields.io/github/license/YeSho-cpp/pi-coding-agent?style=flat-square&color=10B981&labelColor=1F2430" alt="AGPL-3.0">
  <a href="https://github.com/YeSho-cpp/pi-coding-agent/stargazers"><img src="https://img.shields.io/github/stars/YeSho-cpp/pi-coding-agent?style=flat-square&label=Stars&color=F59E0B&labelColor=1F2430&logo=github&logoColor=white" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#persistent-bots-with-long-term-memory">Persistent Bots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#composer-shortcuts">Shortcuts</a> ·
  <a href="#settings--commands">Settings &amp; Commands</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-workspace-dark.png">
    <img src="assets/screenshots/hero-workspace-light.png" alt="Pi Coding Agent UI workspace in VS Code" width="100%">
  </picture>
</p>

---

## Why Pi Coding Agent UI?

**Pi Coding Agent UI** (`yesho.pi-coding-agent-vscode`) brings [Pi](https://github.com/earendil-works/pi) into VS Code without inventing a separate backend or locking in your history. It launches your installed `pi --mode rpc` binary and shares `~/.pi/agent` (sessions, models, skills, MCP servers, and Bot memory) with terminal `pi`.

- **No session clutter**: live and on-disk sessions across every open workspace folder merge into one searchable left sidebar.
- **No copy-pasting paths**: editor files, line selections, `~/` paths, and even relative paths from sibling repositories open straight in VS Code when clicked.
- **No lost context**: create long-lived role-based **Bots** with editable Markdown memory (`memory.md`) that survives across fresh conversation parts.
- **Native IDE feel**: follows your VS Code dark/light color theme, respects Trusted Workspaces, and keeps streaming fast with incremental turn patches.

---

## Features

### Project-Grouped Session Sidebar & Responsive Drawer

Inspired by OpenChamber's VS Code layout, live sessions and up to **80** recent on-disk histories across multi-root workspace folders sit in one tree on the left:

- **Instant search**: filter by title, project name, path, or preview text; matching project groups auto-expand.
- **Per-project `+`**: start a new session directly inside a workspace folder without stepping through a Quick Pick.
- **Single-line density**: native VS Code selection highlight, compact last-used age (`now`, `12m`, `2d`, `10/24`), and hover actions for inline rename, open in editor tab, close, or delete.
- **Adaptive width**: panels **≥ 640 px** dock the sidebar open with a draggable 4 px resize handle (`180–360 px`) and remember your width and collapsed groups; narrower panels keep it tucked away and slide the same tree out as a drawer from the top-left toggle button.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/sidebar-drawer-dark.png">
    <img src="assets/screenshots/sidebar-drawer-light.png" alt="Responsive slide-over sidebar drawer on narrow panels" width="460">
  </picture>
</p>

---

### Persistent Bots with Long-Term Memory

Pin specialized assistants (for example a **Code Reviewer** or **Incident Triage** helper) right at the top of the left sidebar. Unlike disposable sessions, each Bot keeps a permanent identity, instructions, optional working directory/model/thinking level, and a continuous conversation backed by a Markdown memory file under `~/.pi/agent/bots/<id>/`.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/diagrams/bot-lifecycle-dark.svg">
    <img src="assets/diagrams/bot-lifecycle-light.svg" alt="Persistent Bot lifecycle and memory loop" width="100%">
  </picture>
</p>

- **Autonomous & editable memory**: Bot sessions automatically load the bundled `bot-memory` Pi extension (`bot_memory_read`, `bot_memory_remember`, `bot_memory_forget`) and inject current memories into `--append-system-prompt`. You can also add, edit, or delete entries in the Bot modal — or open `memory.md` directly in VS Code.
- **Start a New Part without forgetting**: when a conversation grows long or you switch topics, click **New Part** (`开启新段`) to archive the old thread into the Bot's past-parts list and start with a clean context while keeping all long-term memories intact.
- **Quick templates**: one-click presets for General Assistant, Code Review, and Debugging when creating a Bot.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/bots-memory-dark.png">
    <img src="assets/screenshots/bots-memory-light.png" alt="Bot details modal with long-term memory editor and New Part" width="100%">
  </picture>
</p>

<details>
<summary>See the Create Bot modal with quick templates</summary>
<br>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/bots-create-dark.png">
    <img src="assets/screenshots/bots-create-light.png" alt="Create persistent Bot dialog" width="92%">
  </picture>
</p>
</details>

---

### Deep VS Code Integration

| Capability | What it does |
| --- | --- |
| **Smart File Chips** | Inline paths like `src/staging.ts:48`, `~/…`, `$HOME/…`, and even files read by the agent in a sibling repo resolve to clickable chips with Material Icon Theme icons. |
| **Editor Context Attach** | Automatically tracks the active file or line selection as an attachable chip; press `Esc` or `×` to detach. |
| **Changed-Files Card & Diffs** | Completed turns summarize modified files in a collapsible card (folded to one line by default) with one-click VS Code diff views. |
| **Rich Markdown & Previews** | Syntax-highlighted code blocks (horizontal scroll for `text` diagrams, true wrap for `md`/`tex`), KaTeX math, live **Mermaid / HTML / SVG** preview toggle, table copy, and save-reply-as-image. |
| **In-Conversation Find** | Press `Ctrl/Cmd+F` inside the chat to search without hijacking the editor's Find widget. |
| **MCP Server Panel** | Inspect and toggle MCP servers from `~/.pi/agent/mcp.json` right in the header bar. |
| **Session Tree & Fork** | Navigate conversation branches, fork from any turn, and steer (`steer`) or queue (`followUp`) prompts while streaming. |
| **Large History Handling** | Explicitly opened or resumed sessions always load full history regardless of size; auto-restored sessions over 8 MiB show an inline **Load History** card instead of a dead end. |
| **Pi CLI Update Notifier** | Daily update check with a persistent status-bar badge (`Pi <version>`) and one-click `pi update --force`. |

<details>
<summary>More feature screenshots (file mentions, model picker, steer/queue, session tree)</summary>
<br>
<table>
  <tr>
    <td><img src="assets/screenshots/at-file.png" alt="@ file mention completion"><br><sub><code>@</code> file mention picker</sub></td>
    <td><img src="assets/screenshots/model-picker.png" alt="Model and thinking level picker"><br><sub>Model &amp; thinking-level picker</sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/steer+queue.png" alt="Steer and follow-up queue while streaming"><br><sub>Steer / follow-up queue while streaming</sub></td>
    <td><img src="assets/screenshots/tree-button.png" alt="Conversation tree navigation"><br><sub>Conversation tree &amp; branch switching</sub></td>
  </tr>
</table>
</details>

---

## Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/diagrams/architecture-dark.svg">
    <img src="assets/diagrams/architecture-light.svg" alt="Pi Coding Agent UI architecture diagram" width="100%">
  </picture>
</p>

The extension uses a three-layer design:

1. **Webview UI (Svelte 5)** renders the sidebar, conversation stream, previews, and composer using VS Code's own CSS theme tokens.
2. **Extension Host (TypeScript)** owns session lifecycles, git worktree discovery, incremental delta patches (Bridge v3.2), cross-project file resolution, and `BotStore`.
3. **Local `pi --mode rpc`** executes the actual agent loop, tools, models, skills, and MCP servers against `~/.pi/agent/`, with three bundled Pi extensions (`session-tree`, `question-tool`, `bot-memory`) injected automatically as needed.

---

## Install

### Prerequisites

1. **VS Code 1.99+** in a **Trusted Workspace**
2. **Pi CLI** installed and available on `PATH` (or configured via `piAgent.pi.executable`):

   ```bash
   npm install -g @earendil-works/pi-coding-agent
   pi --version
   ```

3. At least one model provider configured in `~/.pi/agent` (same as terminal `pi`).

### Option 1: GitHub Releases (Recommended for Latest)

Download the `.vsix` from [GitHub Releases](https://github.com/YeSho-cpp/pi-coding-agent/releases/latest), then install:

```bash
code --install-extension "Pi.Coding.Agent-<version>.vsix" --force
# Reload VS Code: Developer: Reload Window
```

### Option 2: VS Code Marketplace

Install **[Pi Coding Agent UI](https://marketplace.visualstudio.com/items?itemName=yesho.pi-coding-agent-vscode)** directly from the Extensions view, then click **Pi** in the Activity Bar.

### Option 3: Build from Source

```bash
git clone https://github.com/YeSho-cpp/pi-coding-agent.git
cd pi-coding-agent
pnpm install
pnpm package:vsix
code --install-extension "artifacts/Pi Coding Agent-<version>.vsix" --force
```

---

## Composer Shortcuts

| Input / Key | Behavior |
| --- | --- |
| `@path` | Fuzzy-attach workspace files or directories as context chips |
| `/command` | Run Pi slash commands, skills, or prompt templates (e.g. `/compact`) |
| `! <cmd>` | Run a shell command and attach its output to conversation context |
| `!! <cmd>` | Run a shell command locally without injecting output into model context |
| `Ctrl/Cmd + F` | Find text inside the active conversation |
| `Esc` | Dismiss active menus, popups, drawer, or attached editor chip |

---

## Settings & Commands

<details>
<summary><strong>All 20 VS Code Settings (<code>piAgent.*</code>)</strong></summary>

| Setting | Default | Description |
| --- | --- | --- |
| `piAgent.pi.executable` | `""` | Custom path to the `pi` executable if not on `PATH` |
| `piAgent.pi.arguments` | `[]` | Extra CLI flags passed to every `pi` launch |
| `piAgent.session.startOnOpen` | `true` | Automatically start the restored active session when opening a workspace |
| `piAgent.session.autoRename` | `true` | Generate a session title from the first prompt |
| `piAgent.session.barCollapsedByDefault` | `true` | Collapse the legacy session bar by default when no sidebar toggle is mounted |
| `piAgent.session.idleStopMinutes` | `30` | Stop idle background `pi` processes after N minutes (`0` disables) |
| `piAgent.composer.streamingBehavior` | `"steer"` | Mid-turn submission mode: `"steer"` (interrupt/steer) or `"followUp"` (queue) |
| `piAgent.composer.fileMentions.respectSearchExclude` | `true` | Respect VS Code `search.exclude` in `@` file suggestions |
| `piAgent.composer.fileMentions.respectIgnoreFiles` | `true` | Respect `.gitignore` / ignore files in `@` file suggestions |
| `piAgent.composer.fileMentions.followSymlinks` | `true` | Follow symlinks when scanning `@` file candidates |
| `piAgent.conversation.collapseTurnTrace` | `true` | Fold intermediate tool/reasoning trace into a compact summary on completed turns |
| `piAgent.agent.permissionMode` | `"ask"` | Tool confirmation mode: `"ask"`, `"autoConfirm"`, or `"restricted"` |
| `piAgent.questionTool.enabled` | `false` | Inject the bundled interactive `question` tool extension into Pi sessions |
| `piAgent.attachments.maxImageBytes` | `10485760` | Maximum image attachment size in bytes (10 MiB) |
| `piAgent.network.proxy.mode` | `"inherit"` | Proxy strategy: `"inherit"`, `"vscode"`, `"custom"`, or `"direct"` |
| `piAgent.network.proxy.endpoint` | `""` | Custom proxy URL when `mode` is `"custom"` |
| `piAgent.network.proxy.noProxy` | `"localhost,127.0.0.1,::1"` | Comma-separated `NO_PROXY` bypass list |
| `piAgent.updates.check` | `true` | Check daily for a newer Pi CLI release and show a status-bar badge |
| `piAgent.notifications.experimental.enabled` | `false` | Show OS notifications when an unfocused session finishes or needs input |
| `piAgent.diagnostics.level` | `"info"` | Diagnostic output channel verbosity |

</details>

<details>
<summary><strong>All 18 Command Palette Commands (<code>piAgent.*</code>)</strong></summary>

| Command ID | Title |
| --- | --- |
| `piAgent.focus` | Pi Coding Agent: Focus Chat |
| `piAgent.newSession` | Pi Coding Agent: New Session |
| `piAgent.resumeSession` | Pi Coding Agent: Resume Existing Session |
| `piAgent.stop` | Pi Coding Agent: Stop Active Session |
| `piAgent.restartSession` | Pi Coding Agent: Restart Current Session |
| `piAgent.restartAllSessions` | Pi Coding Agent: Restart All Sessions |
| `piAgent.attachEditorFile` | Pi Coding Agent: Attach Current File to Context |
| `piAgent.attachEditorSelection` | Pi Coding Agent: Attach Editor Selection to Context |
| `piAgent.activateEditorChip` | Pi Coding Agent: Activate Editor Context Chip |
| `piAgent.deactivateEditorChip` | Pi Coding Agent: Deactivate Editor Context Chip |
| `piAgent.sendFile` | Pi Coding Agent: Mention Current File in Prompt |
| `piAgent.sendSelection` | Pi Coding Agent: Mention Selection Path in Prompt |
| `piAgent.configureExecutable` | Pi Coding Agent: Configure Pi Executable |
| `piAgent.configureProxy` | Pi Coding Agent: Configure Network Proxy |
| `piAgent.configureProxyCredentials` | Pi Coding Agent: Configure Proxy Credentials |
| `piAgent.checkPiUpdate` | Pi Coding Agent: Check for Pi CLI Update |
| `piAgent.updatePi` | Pi Coding Agent: Update Pi CLI |
| `piAgent.exportDiagnostics` | Pi Coding Agent: Export Diagnostics |

</details>

---

## Fork Notice & Credits

This repository is a VS Code-focused fork and evolution of upstream community work:

| Project | Role | License |
| --- | --- | --- |
| [frostime/pi-vscode-ui](https://github.com/frostime/pi-vscode-ui) (**FrostPi / Frost UI**) | Primary upstream VS Code UI for Pi | AGPL-3.0 |
| [Pi](https://github.com/earendil-works/pi) | Core coding agent CLI & RPC runtime (Mario Zechner) | MIT |
| [OpenChamber](https://github.com/openchamber/openchamber) | Inspiration for the left project sidebar & responsive VS Code layout | see upstream |
| [DS Bot](https://github.com/Fei2411/DeepSeek-Bot) | Inspiration for persistent Bots, long-term memory, and New Part handoffs | Apache-2.0 |
| [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) | File-type icons for context chips & bundled fallback subset | MIT |
| [tintinweb/vscode-pi-model-chat-provider](https://github.com/tintinweb/vscode-pi-model-chat-provider) | Pi brand mark reference | MIT |

- **Extension ID**: `yesho.pi-coding-agent-vscode` · **Settings & Commands**: `piAgent.*`
- Legacy upstream notes are preserved in [`README.frost-ui.md`](README.frost-ui.md).

## License

**AGPL-3.0** — keep derivative source available and retain attribution to FrostPi / Frost UI. See [`LICENSE`](LICENSE) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
