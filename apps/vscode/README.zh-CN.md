# Pi Coding Agent UI

**面向 Visual Studio Code 的 [Pi Coding Agent](https://github.com/earendil-works/pi) 原生工作台** —— 左侧项目分组会话树、带长期记忆的专属角色 Bot、跨仓库文件 Chip 与丰富的 Diff/图表视图，直接驱动本机 `pi` CLI。

[GitHub 仓库](https://github.com/YeSho-cpp/pi-coding-agent) · [English](https://github.com/YeSho-cpp/pi-coding-agent/blob/master/README.md) · [最新版本下载](https://github.com/YeSho-cpp/pi-coding-agent/releases/latest)

![Pi Coding Agent UI 在 VS Code 中的主界面](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/screenshots/hero-workspace-dark.png)

## 核心亮点

- **左侧项目分组会话栏 & 自适应抽屉**：合并运行中会话与磁盘最近 80 条历史（覆盖 multi-root 所有工作区目录），支持实时搜索、组内 `+` 一键新建、相对时间与原地重命名；面板 ≥ 640 px 默认常驻且可 4 px 拖拽调宽（`180–360 px`），窄侧栏下通过左上角按钮滑出抽屉遮罩。
- **专属角色 Bot 与跨段长期记忆**：在侧栏顶部固定专职助手，档案（`profile.json`）与可编辑 Markdown 长期记忆（`memory.md`）全局保存在 `~/.pi/agent/bots/<id>/`。Bot 会话自动加载内置 `bot-memory` 扩展（`bot_memory_read` / `bot_memory_remember` / `bot_memory_forget`），并支持一键「开启新段」归档旧对话同时保留全部记忆。
- **深度贴合 VS Code**：可点击文件 Chip（支持 `~/` 与跨仓库相对路径）、当前文件/选区附着、改动文件折叠卡与 Diff、`Ctrl/Cmd+F` 对话内查找、Mermaid/HTML/SVG 实时预览、MCP 服务开关、会话分支树与 Fork、每日 Pi CLI 更新检测。

![专属 Bot 长期记忆详情弹窗](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/screenshots/bots-memory-dark.png)

## 架构说明

![Pi Coding Agent UI 整体架构图](https://raw.githubusercontent.com/YeSho-cpp/pi-coding-agent/master/assets/diagrams/architecture-dark.png)

本扩展**不替代** Pi CLI，而是直接拉起本机 `pi --mode rpc`，与终端 `pi` 共用 `~/.pi/agent`（模型、会话、技能、MCP 与 Bot 记忆）。

## 环境要求

1. **VS Code 1.99+**，且处于**受信任工作区**
2. 系统 `PATH` 已安装 **Pi CLI**（或在 `piAgent.pi.executable` 中配置路径）：

   ```bash
   npm install -g @earendil-works/pi-coding-agent
   pi --version
   ```

3. 已在 `~/.pi/agent` 配置好至少一个模型提供方。

## 输入框语法速查

| 输入 / 快捷键 | 作用 |
| --- | --- |
| `@路径` | 模糊搜索并附着工作区文件或目录 |
| `/命令` | 执行 Pi 斜杠命令、技能或提示词模板 |
| `! <命令>` | 执行 Shell 命令并将结果注入上下文 |
| `!! <命令>` | 仅在本地执行 Shell 命令，不进入模型上下文 |
| `Ctrl/Cmd + F` | 在当前对话内查找 |
| `Esc` | 关闭菜单、抽屉或取消编辑器上下文附着 |

## Fork 说明与许可证

基于 [frostime/pi-vscode-ui](https://github.com/frostime/pi-vscode-ui)（**FrostPi / Frost UI**，AGPL-3.0）演进，界面与 Bot 设计参考了 [OpenChamber](https://github.com/openchamber/openchamber) 与 [DS Bot](https://github.com/Fei2411/DeepSeek-Bot)。遵循 **AGPL-3.0** 协议发布。
