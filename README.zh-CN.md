<p align="center">
  <img src="apps/vscode/assets/icon.png" alt="Pi Coding Agent UI" width="96">
</p>

<h1 align="center">Pi Coding Agent UI</h1>

<p align="center">
  <strong>面向 Visual Studio Code 的 <a href="https://github.com/earendil-works/pi">Pi Coding Agent</a> 原生工作台</strong><br>
  左侧项目分组会话树、带长期记忆的专属角色 Bot、跨仓库文件 Chip 与丰富的 Diff/图表视图 —— 直接驱动本机 <code>pi</code> CLI。
</p>

<p align="center">
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p align="center">
  <a href="https://github.com/YeSho-cpp/pi-coding-agent/releases/latest"><img src="https://img.shields.io/github/v/release/YeSho-cpp/pi-coding-agent?style=flat-square&label=Release&color=2563EB&labelColor=1F2430" alt="最新版本"></a>
  <a href="https://marketplace.visualstudio.com/items?itemName=yesho.pi-coding-agent-vscode"><img src="https://img.shields.io/visual-studio-marketplace/v/yesho.pi-coding-agent-vscode?style=flat-square&label=Marketplace&color=007ACC&labelColor=1F2430&logo=visual-studio-code&logoColor=white" alt="VS Code Marketplace"></a>
  <img src="https://img.shields.io/badge/VS%20Code-1.99%2B-007ACC?style=flat-square&labelColor=1F2430" alt="VS Code 1.99+">
  <img src="https://img.shields.io/github/license/YeSho-cpp/pi-coding-agent?style=flat-square&color=10B981&labelColor=1F2430" alt="AGPL-3.0">
  <a href="https://github.com/YeSho-cpp/pi-coding-agent/stargazers"><img src="https://img.shields.io/github/stars/YeSho-cpp/pi-coding-agent?style=flat-square&label=Stars&color=F59E0B&labelColor=1F2430&logo=github&logoColor=white" alt="GitHub Stars"></a>
</p>

<p align="center">
  <a href="#安装">安装</a> ·
  <a href="#核心功能">核心功能</a> ·
  <a href="#专属角色-bot-与跨段长期记忆">专属 Bot</a> ·
  <a href="#架构说明">架构说明</a> ·
  <a href="#输入框语法速查">快捷键</a> ·
  <a href="#完整配置与命令">配置与命令</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/hero-workspace-dark.png">
    <img src="assets/screenshots/hero-workspace-light.png" alt="Pi Coding Agent UI 在 VS Code 中的主界面" width="100%">
  </picture>
</p>

---

## 为什么选择 Pi Coding Agent UI？

**Pi Coding Agent UI**（`yesho.pi-coding-agent-vscode`）把 [Pi](https://github.com/earendil-works/pi) 完整接入你每天写代码的 VS Code，不另起炉灶，也不锁定你的数据。它直接拉起本机已安装的 `pi --mode rpc`，与终端里的 `pi` 共享同一份 `~/.pi/agent`（会话记录、模型、技能、MCP 配置与 Bot 记忆）。

- **告别混乱的会话切换**：多工作区（multi-root）下所有已打开会话与磁盘历史合并成一棵可搜索的左侧项目树。
- **点哪里开哪里**：编辑器文件、选区行号、`~/` 路径，甚至 Agent 在相邻仓库里读过的相对路径，点一下文件 Chip 直接在编辑器中定位打开。
- **长期记忆不断档**：可创建常驻的**专属角色 Bot**，配有可直接编辑的 Markdown 长期记忆（`memory.md`），上下文满时一键「开启新段」保留记忆、清空包袱。
- **原生 IDE 手感**：自动跟随 VS Code 深/浅配色主题，遵守受信任工作区安全边界，流式输出走增量 Turn Patch，长对话依旧丝滑。

---

## 核心功能

### 左侧项目分组会话栏 & 宽窄自适应抽屉

参考 OpenChamber 的 VS Code 布局，将当前运行中的会话与磁盘最近 **80** 条历史记录（覆盖 multi-root 所有打开目录）合并去重，按项目文件夹分组呈现：

- **实时搜索**：按标题、项目名、路径或摘要实时过滤，搜索时自动展开命中项目。
- **按项目一键新建**：每个项目组右侧带 `+` 按钮，点一下直接在该目录开新会话，不再多弹一次目录选择器。
- **紧凑单行 + 相对时间**：单行标题配 VS Code 原生选区高亮与右侧最近使用时间（`now`、`12m`、`2d`、`10/24`）；悬停时时间淡出，露出原地重命名、编辑器标签页打开、关闭/删除按钮。
- **宽屏常驻 / 窄屏抽屉**：面板宽度 **≥ 640 px** 时左栏默认常驻，右缘 4 px 可拖拽调宽（`180–360 px`）并持久化宽度与折叠状态；**< 640 px** 时默认收起，点左上角同一颗折叠按钮滑出抽屉遮罩，选完会话自动收起。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/sidebar-drawer-dark.png">
    <img src="assets/screenshots/sidebar-drawer-light.png" alt="窄侧栏模式下的滑出式会话抽屉" width="460">
  </picture>
</p>

---

### 专属角色 Bot 与跨段长期记忆

在左侧栏顶部固定你的专职助手（例如「代码评审」「排障专家」「内核性能助手」）。与用完即关的普通会话不同，每个 Bot 拥有持久身份、系统指令、可选绑定目录/默认模型/思考档位，以及存放在 `~/.pi/agent/bots/<id>/` 下的独立 `profile.json` 与 `memory.md`（跨工作区可用）。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/diagrams/bot-lifecycle-dark.svg">
    <img src="assets/diagrams/bot-lifecycle-light.svg" alt="专属 Bot 生命周期与跨段长期记忆闭环" width="100%">
  </picture>
</p>

- **模型自主记 + 人工随时改**：Bot 会话自动加载内置的 `bot-memory` Pi 扩展（提供 `bot_memory_read`、`bot_memory_remember`、`bot_memory_forget` 三个工具），每次启动自动把最新记忆注入 `--append-system-prompt`。你也可以在详情弹窗里手动增删改，或一键在 VS Code 编辑器中打开 `memory.md`。
- **一键「开启新段」**：聊久了上下文太重或要切新任务时，点顶栏/详情里的**开启新段**，旧对话自动归档进该 Bot 的「往期片段」随时回看，同时用同一份人设和完整长期记忆开启干净新段。
- **快捷模板**：新建 Bot 时内置「通用助手 / 代码评审 / 排障专家」一键填充模板。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/bots-memory-dark.png">
    <img src="assets/screenshots/bots-memory-light.png" alt="Bot 详情弹窗：长期记忆管理、开启新段与往期片段" width="100%">
  </picture>
</p>

<details>
<summary>查看「新建专属 Bot」弹窗（含快捷模板与色板）</summary>
<br>
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/bots-create-dark.png">
    <img src="assets/screenshots/bots-create-light.png" alt="新建专属 Bot 弹窗" width="92%">
  </picture>
</p>
</details>

---

### 为 VS Code 深度打磨的编码细节

| 能力 | 实际体验 |
| --- | --- |
| **智能文件 Chip 跳转** | 对话里的 `src/staging.ts:48`、`~/…`、`$HOME/…`，甚至 Agent 切到相邻项目读取的相对路径，点击 Chip 直接在编辑器精准跳行；支持 Material Icon Theme 图标。 |
| **编辑器上下文自动附着** | 实时感知当前打开的文件与选中行范围，自动挂成上下文 Chip；按 `Esc` 或点 `×` 立即取消。 |
| **改动文件折叠卡与 Diff** | 每轮结束把修改过的文件汇总在顶部折叠卡（默认收成一行，点击展开），一键对比 VS Code Diff。 |
| **丰富 Markdown 与实时预览** | 代码块语法高亮（`text` 列对齐图保持横向滚动，`md`/`tex` 真正折行）、KaTeX 公式、**Mermaid / HTML / SVG** 实时预览切换、表格一键复制、回复保存长图。 |
| **对话内查找** | 在对话区按 `Ctrl/Cmd+F` 独立搜索当前对话，不和编辑器自身的查找框冲突。 |
| **MCP 服务管理面板** | 顶栏一键查看并开关 `~/.pi/agent/mcp.json` 中的 MCP 服务。 |
| **分支树与流式插队** | 支持从任意历史轮次 Fork 或切换分支；生成过程中支持 **Steer（插队纠偏）** 或 **Follow-up（排队追问）**。 |
| **大历史会话无痛恢复** | 手动打开或 Resume 的会话无视体积上限直接载入；窗口启动自动恢复的超 8 MiB 会话展示正文「加载历史」按钮，不再落入空白死胡同。 |
| **Pi CLI 更新提醒** | 每日后台检测 Pi CLI 新版本，通过状态栏常驻徽标（`Pi <version>`）一键升级。 |

<details>
<summary>查看更多功能截图（@ 文件补全、模型选择、Steer 排队、会话分支树）</summary>
<br>
<table>
  <tr>
    <td><img src="assets/screenshots/at-file.png" alt="@ 文件引用补全"><br><sub><code>@</code> 文件引用补全</sub></td>
    <td><img src="assets/screenshots/model-picker.png" alt="模型与思考档位选择"><br><sub>模型与思考档位选择</sub></td>
  </tr>
  <tr>
    <td><img src="assets/screenshots/steer+queue.png" alt="流式生成中 Steer 与 Follow-up 排队"><br><sub>流式生成中插队与排队</sub></td>
    <td><img src="assets/screenshots/tree-button.png" alt="会话分支树切换"><br><sub>会话分支树导航与 Fork</sub></td>
  </tr>
</table>
</details>

---

## 架构说明

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/diagrams/architecture-dark.svg">
    <img src="assets/diagrams/architecture-light.svg" alt="Pi Coding Agent UI 整体架构图" width="100%">
  </picture>
</p>

整体分三层解耦：

1. **Webview 界面层（Svelte 5）**：负责左侧项目树、专属 Bot 面板、流式对话、图表预览与输入框，样式完全遵循 VS Code 原生主题变量。
2. **扩展宿主层（TypeScript）**：负责多会话生命周期、Git worktree 发现、增量桥接协议（Bridge v3.2）、跨仓库路径解析与 `BotStore` 串行存储。
3. **本机 `pi --mode rpc`**：直接调用你本机安装的 Pi 运行时，复用 `~/.pi/agent/` 的模型、MCP 与技能，并按需注入内置的三款 Pi 扩展（`session-tree`、`question-tool`、`bot-memory`）。

---

## 安装

### 环境要求

1. **VS Code 1.99+**，且在**受信任工作区**中打开项目
2. 系统 `PATH` 已安装 **Pi CLI**（或在设置 `piAgent.pi.executable` 中指定路径）：

   ```bash
   npm install -g @earendil-works/pi-coding-agent
   pi --version
   ```

3. 已按终端 `pi` 的方式在 `~/.pi/agent` 配好至少一个模型提供方。

### 方式一：GitHub Releases（推荐，获取最新版本）

前往 [GitHub Releases](https://github.com/YeSho-cpp/pi-coding-agent/releases/latest) 下载 `.vsix` 安装包，执行：

```bash
code --install-extension "Pi.Coding.Agent-<version>.vsix" --force
# 安装后在 VS Code 执行：Developer: Reload Window
```

### 方式二：VS Code Marketplace

在 VS Code 扩展面板搜索 **[Pi Coding Agent UI](https://marketplace.visualstudio.com/items?itemName=yesho.pi-coding-agent-vscode)** 点击安装，完成后在左侧活动栏点击 **Pi** 图标即可。

### 方式三：源码构建

```bash
git clone https://github.com/YeSho-cpp/pi-coding-agent.git
cd pi-coding-agent
pnpm install
pnpm package:vsix
code --install-extension "artifacts/Pi Coding Agent-<version>.vsix" --force
```

---

## 输入框语法速查

| 输入 / 快捷键 | 作用 |
| --- | --- |
| `@路径` | 模糊搜索并附着工作区文件或目录为上下文 Chip |
| `/命令` | 调用 Pi 斜杠命令、技能或提示词模板（如 `/compact`） |
| `! <命令>` | 执行 Shell 命令，并将结果注入当前对话上下文 |
| `!! <命令>` | 仅在本地执行 Shell 命令，不把输出塞进模型上下文 |
| `Ctrl/Cmd + F` | 在当前对话内查找关键词 |
| `Esc` | 关闭当前菜单、弹窗、窄屏抽屉或取消编辑器上下文附着 |

---

## 完整配置与命令

<details>
<summary><strong>全部 20 项 VS Code 设置（<code>piAgent.*</code>）</strong></summary>

| 设置项 | 默认值 | 说明 |
| --- | --- | --- |
| `piAgent.pi.executable` | `""` | `pi` 不在 `PATH` 时的自定义可执行文件路径 |
| `piAgent.pi.arguments` | `[]` | 每次启动 `pi` 时追加的额外命令行参数 |
| `piAgent.session.startOnOpen` | `true` | 打开工作区时自动恢复并启动上次活跃会话 |
| `piAgent.session.autoRename` | `true` | 根据首轮对话自动生成会话标题 |
| `piAgent.session.barCollapsedByDefault` | `true` | 无侧栏折叠按钮时是否默认隐藏旧版顶栏 |
| `piAgent.session.idleStopMinutes` | `30` | 后台空闲 `pi` 进程自动停止时长（分钟，`0` 表示关闭） |
| `piAgent.composer.streamingBehavior` | `"steer"` | 生成中发消息行为：`"steer"`（插队）或 `"followUp"`（排队） |
| `piAgent.composer.fileMentions.respectSearchExclude` | `true` | `@` 文件补全遵守 VS Code `search.exclude` |
| `piAgent.composer.fileMentions.respectIgnoreFiles` | `true` | `@` 文件补全遵守 `.gitignore` 等忽略规则 |
| `piAgent.composer.fileMentions.followSymlinks` | `true` | `@` 文件扫描时是否跟随符号链接 |
| `piAgent.conversation.collapseTurnTrace` | `true` | 轮次结束后将中间工具/思考过程折叠为一行摘要 |
| `piAgent.agent.permissionMode` | `"ask"` | 工具权限模式：`"ask"` / `"autoConfirm"` / `"restricted"` |
| `piAgent.questionTool.enabled` | `false` | 是否注入内置交互式 `question` 提问工具扩展 |
| `piAgent.attachments.maxImageBytes` | `10485760` | 单张图片附件体积上限（默认 10 MiB） |
| `piAgent.network.proxy.mode` | `"inherit"` | 网络代理模式：`"inherit"` / `"vscode"` / `"custom"` / `"direct"` |
| `piAgent.network.proxy.endpoint` | `""` | `mode` 为 `"custom"` 时的代理地址 |
| `piAgent.network.proxy.noProxy` | `"localhost,127.0.0.1,::1"` | 逗号分隔的 `NO_PROXY` 直连白名单 |
| `piAgent.updates.check` | `true` | 每日检查 Pi CLI 新版本并在状态栏提醒 |
| `piAgent.notifications.experimental.enabled` | `false` | 窗口失焦时，后台会话完成或需确认时弹系统通知 |
| `piAgent.diagnostics.level` | `"info"` | 诊断日志输出级别 |

</details>

<details>
<summary><strong>全部 18 条命令面板指令（<code>piAgent.*</code>）</strong></summary>

| 命令 ID | 命令标题 |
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

## Fork 说明与致谢

本仓库是基于社区项目面向 VS Code 场景持续演进的分支版本：

| 项目 | 角色与参考 | 许可证 |
| --- | --- | --- |
| [frostime/pi-vscode-ui](https://github.com/frostime/pi-vscode-ui)（**FrostPi / Frost UI**） | 主要上游 VS Code UI 底座 | AGPL-3.0 |
| [Pi](https://github.com/earendil-works/pi) | 核心编码智能体 CLI 与 RPC 运行时（Mario Zechner） | MIT |
| [OpenChamber](https://github.com/openchamber/openchamber) | 左侧项目树会话栏与 VS Code 响应式布局参考 | 见上游 |
| [DS Bot](https://github.com/Fei2411/DeepSeek-Bot) | 专属常驻 Bot、长期记忆与「开启新段」设计灵感 | Apache-2.0 |
| [Material Icon Theme](https://github.com/material-extensions/vscode-material-icon-theme) | 上下文 Chip 文件类型图标与内置兜底子集 | MIT |
| [tintinweb/vscode-pi-model-chat-provider](https://github.com/tintinweb/vscode-pi-model-chat-provider) | Pi 品牌标识参考 | MIT |

- **扩展 ID**：`yesho.pi-coding-agent-vscode` · **设置与命令前缀**：`piAgent.*`
- 上游原始说明保留于 [`README.frost-ui.md`](README.frost-ui.md)。

## 许可证

遵循 **AGPL-3.0** 协议，衍生作品需开源并保留对 FrostPi / Frost UI 的署名。详见 [`LICENSE`](LICENSE) 与 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
