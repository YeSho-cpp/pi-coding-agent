import type { ThinkingLevel } from "@frostime/pi-rpc";

import type { SessionRuntimeStatus } from "./sessionViewModel.js";

export interface BotMemoryItem {
  id: string;
  text: string;
  updatedAt: number;
}

export interface BotPastPartView {
  path: string;
  title: string;
  archivedAt: number;
}

export interface BotProfileView {
  id: string;
  name: string;
  role: string;
  instructions: string;
  color: string;
  /** Optional fixed working directory; omitted means the current workspace folder. */
  cwd?: string;
  /** Optional model selector forwarded to `pi --model`. */
  model?: string;
  thinkingLevel?: ThinkingLevel;
  currentSessionId?: string;
  currentSessionFile?: string;
  pastParts: BotPastPartView[];
  memoryCount: number;
  status?: SessionRuntimeStatus;
  requiresUserInput?: boolean;
  updatedAt: number;
}

export interface BotDetailsView {
  bot: BotProfileView;
  memories: BotMemoryItem[];
  memoryFilePath: string;
}

export interface BotCreateInput {
  name: string;
  role: string;
  instructions: string;
  color: string;
  cwd?: string;
  model?: string;
  thinkingLevel?: ThinkingLevel;
}

export interface BotUpdateInput {
  name?: string;
  role?: string;
  instructions?: string;
  color?: string;
  /** Empty string clears the bound folder back to the active workspace. */
  cwd?: string;
  /** Empty string clears the fixed model back to default. */
  model?: string;
  thinkingLevel?: ThinkingLevel | "";
}

export const BOT_COLOR_PALETTE = [
  "#3b82f6",
  "#10b981",
  "#8b5cf6",
  "#f59e0b",
  "#ec4899",
  "#06b6d4",
] as const;

export interface BotTemplate {
  id: string;
  label: string;
  name: string;
  role: string;
  color: string;
  instructions: string;
}

export const BOT_TEMPLATES: readonly BotTemplate[] = [
  {
    id: "assistant",
    label: "通用助手",
    name: "专属助手",
    role: "日常开发与资料梳理",
    color: "#3b82f6",
    instructions: "你是用户的长期开发助手。回答简洁直接、先给结论再给细节；遇到用户的长期偏好、常用命令或项目约定，主动用记忆工具记录下来。",
  },
  {
    id: "reviewer",
    label: "代码评审",
    name: "代码评审",
    role: "PR / 架构与边界风险把关",
    color: "#8b5cf6",
    instructions: "你负责代码审查与方案评估。重点排查边界条件、并发竞态、回退风险和测试盲区；直接指出问题和最小修改建议，不写空话。",
  },
  {
    id: "debugger",
    label: "排障专家",
    name: "排障专家",
    role: "定位线上故障与性能瓶颈",
    color: "#f59e0b",
    instructions: "你是根因排查专家。先收集可验证证据（日志、指标、源码），再给出结论和修复步骤；把踩过的坑和环境特征记进长期记忆，下次直接复用。",
  },
];
