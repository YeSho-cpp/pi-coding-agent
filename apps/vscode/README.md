# Pi Coding Agent UI

**A native VS Code workspace for [Pi Coding Agent](https://github.com/earendil-works/pi)** — project-grouped session sidebar, persistent role-based Bots with long-term memory, cross-repo file chips, and rich diff/diagram surfaces, powered directly by your local `pi` CLI.

[GitHub Repository](https://github.com/YeSho-cpp/pi-coding-agent) · [中文文档](https://github.com/YeSho-cpp/pi-coding-agent/blob/master/README.zh-CN.md) · [Latest Releases](https://github.com/YeSho-cpp/pi-coding-agent/releases/latest)

![Pi Coding Agent UI workspace in VS Code](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/screenshots/hero-workspace-dark.png)

## Highlights

- **Project-Grouped Session Sidebar & Responsive Drawer**: Live and on-disk sessions (up to 80 recent files across multi-root workspace folders) merge into one searchable left tree with per-project `+` creation, compact last-used ages, and inline rename. Panels ≥ 640 px dock the sidebar open with a 4 px drag-resize handle (`180–360 px`); narrower panels open the same tree as a slide-over drawer from the top-left toggle.
- **Persistent Bots with Long-Term Memory**: Pin specialized assistants (Code Reviewer, Incident Triage, etc.) at the top of the sidebar. Profiles (`profile.json`) and editable long-term memories (`memory.md`) live globally under `~/.pi/agent/bots/<id>/`. Bot sessions automatically inject the bundled `bot-memory` Pi extension (`bot_memory_read`, `bot_memory_remember`, `bot_memory_forget`) and support **New Part** archiving so you can reset context without losing memories.
- **Native VS Code Adaptation**: Clickable file chips (including `~/` and sibling-repo relative paths), active editor/selection attach, collapsible Changed-Files cards with VS Code Diff, `Ctrl/Cmd+F` in-conversation find, live Mermaid/HTML/SVG previews, MCP server toggles, session tree & fork, and daily Pi CLI update checks.

![Persistent Bot memory modal](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/screenshots/bots-memory-dark.png)

## Architecture

![Pi Coding Agent UI architecture](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/diagrams/architecture-dark.png)

This extension does **not** replace the Pi CLI — it runs your installed `pi --mode rpc` and reuses `~/.pi/agent` (models, sessions, skills, MCP servers, and Bot memory).

## Prerequisites

1. **VS Code 1.99+** in a **Trusted Workspace**
2. **Pi CLI** on `PATH` (or configured in `piAgent.pi.executable`):

   ```bash
   npm install -g @earendil-works/pi-coding-agent
   pi --version
   ```

3. Models configured with Pi (`~/.pi/agent`).

## Composer Shortcuts

| Input / Key | Behavior |
| --- | --- |
| `@path` | Fuzzy-attach workspace files or folders |
| `/command` | Run Pi slash commands, skills, or prompt templates |
| `! <cmd>` | Run a shell command and include output in conversation context |
| `!! <cmd>` | Run a shell command without adding output to model context |
| `Ctrl/Cmd + F` | Find inside the active conversation |
| `Esc` | Dismiss menus, drawer, or attached editor chip |

## Key Settings (`piAgent.*`)

Search **Pi Coding Agent** in VS Code Settings to configure all 20 options, including:

| Setting | Default | Description |
| --- | --- | --- |
| `piAgent.pi.executable` | `""` | Custom path to `pi` if not on `PATH` |
| `piAgent.session.startOnOpen` | `true` | Auto-start the restored active session on workspace open |
| `piAgent.session.autoRename` | `true` | Name sessions from the first prompt |
| `piAgent.session.idleStopMinutes` | `30` | Stop idle background `pi` processes after N minutes |
| `piAgent.composer.streamingBehavior` | `"steer"` | `steer` (interrupt) or `followUp` (queue) while streaming |
| `piAgent.conversation.collapseTurnTrace` | `true` | Fold intermediate tool/reasoning trace on completed turns |
| `piAgent.agent.permissionMode` | `"ask"` | `ask` / `autoConfirm` / `restricted` |
| `piAgent.updates.check` | `true` | Daily Pi CLI update check with status-bar badge |

## Fork Notice & License

Forked from [frostime/pi-vscode-ui](https://github.com/frostime/pi-vscode-ui) (**FrostPi / Frost UI**, AGPL-3.0) with UI inspiration from [OpenChamber](https://github.com/openchamber/openchamber) and [DS Bot](https://github.com/Fei2411/DeepSeek-Bot). Distributed under **AGPL-3.0**.
