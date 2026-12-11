import { z } from "zod";

import {
  MAX_QUESTION_COUNT,
  MAX_QUESTION_OPTIONS,
  type QuestionDraftSubmission,
} from "../question-tool/questionToolProtocol.js";
import { BRIDGE_VERSION } from "./bridgeVersion.js";

const MAX_IMAGE_BYTES = 50 * 1024 * 1024;
const MAX_ENCODED_IMAGE_CHARS = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 8;

const imageSchema = z.object({
  id: z.string().min(1).max(128),
  name: z.string().min(1).max(255),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  data: z.string().min(1).max(MAX_ENCODED_IMAGE_CHARS),
  size: z.number().int().nonnegative().max(MAX_IMAGE_BYTES),
});

const questionDraftSubmissionSchema: z.ZodType<QuestionDraftSubmission> = z.object({
  answers: z.array(z.object({
    id: z.string().min(1).max(128),
    value: z.string().min(1).max(32_768),
    label: z.string().min(1).max(32_768),
    wasCustom: z.boolean(),
    index: z.number().int().min(1).max(MAX_QUESTION_OPTIONS).optional(),
  })).min(1).max(MAX_QUESTION_COUNT),
  extraNote: z.string().max(64 * 1024).optional(),
});

const openFileSchema = z.object({
  type: z.literal("openFile"),
  path: z.string().min(1).max(32_768),
  line: z.number().int().positive().optional(),
  column: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
}).superRefine((message, context) => {
  if (message.column !== undefined && message.line === undefined) {
    context.addIssue({ code: "custom", message: "column requires line", path: ["column"] });
  }
  if (message.endLine !== undefined && message.line === undefined) {
    context.addIssue({ code: "custom", message: "endLine requires line", path: ["endLine"] });
  }
  if (message.endLine !== undefined && message.line !== undefined && message.endLine < message.line) {
    context.addIssue({ code: "custom", message: "endLine must not precede line", path: ["endLine"] });
  }
  if (message.endLine !== undefined && message.column !== undefined) {
    context.addIssue({ code: "custom", message: "line ranges cannot include a column", path: ["column"] });
  }
});

const payloadSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("openFolder") }),
  z.object({
    type: z.literal("createSession"),
    ephemeral: z.boolean().optional(),
    cwd: z.string().min(1).max(4096).optional(),
  }),
  z.object({ type: z.literal("createSessionWithArguments") }),
  z.object({ type: z.literal("resumeSession") }),
  z.object({
    type: z.literal("openSessionPanel"),
    sessionId: z.string().min(1).max(128),
    draft: z.object({
      revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      text: z.string().max(2_000_000),
      images: z.array(imageSchema).max(12),
    }),
  }),
  z.object({ type: z.literal("revealSessionPanel"), sessionId: z.string().min(1).max(128) }),
  z.object({
    type: z.literal("updateComposerDraft"),
    sessionId: z.string().min(1).max(128),
    draft: z.object({
      revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
      text: z.string().max(2_000_000),
      imageIds: z.array(z.string().min(1).max(128)).max(12),
      addedImages: z.array(imageSchema).max(12),
    }),
  }),
  z.object({
    type: z.literal("openComposerEditor"),
    sessionId: z.string().min(1).max(128),
    text: z.string().max(2_000_000),
  }),
  z.object({ type: z.literal("activateSession"), sessionId: z.string().min(1).max(128) }),
  z.object({
    type: z.literal("openCatalogSession"),
    path: z.string().min(1).max(4096),
  }),
  z.object({
    type: z.literal("renameCatalogSession"),
    path: z.string().min(1).max(4096),
    name: z.string().min(1).max(160),
  }),
  z.object({
    type: z.literal("deleteCatalogSession"),
    path: z.string().min(1).max(4096),
  }),
  z.object({ type: z.literal("closeSession"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("renameSession"), sessionId: z.string().min(1).max(128), name: z.string().max(160) }),
  z.object({ type: z.literal("copyText"), text: z.string().min(1).max(2_000_000) }),
  z.object({
    type: z.literal("loadMarkdownImage"),
    requestId: z.string().min(1).max(128),
    sessionId: z.string().min(1).max(128),
    source: z.string().min(1).max(32_768),
  }),
  z.object({
    type: z.literal("sendPrompt"),
    requestId: z.string().min(1).max(128),
    sessionId: z.string().min(1).max(128),
    text: z.string().max(2_000_000),
    images: z.array(imageSchema).max(12),
    draftRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
    streamingBehavior: z.enum(["steer", "followUp"]),
  }),
  z.object({ type: z.literal("abort"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("cancelFork"), sessionId: z.string().min(1).max(128) }),
  z.object({
    type: z.literal("branchHere"),
    sessionId: z.string().min(1).max(128),
    entryId: z.string().min(1).max(128),
    hasDraft: z.boolean(),
  }),
  z.object({
    type: z.literal("switchBranch"),
    sessionId: z.string().min(1).max(128),
    branchPointId: z.string().min(1).max(128).nullable(),
    hasDraft: z.boolean(),
  }),
  z.object({
    type: z.literal("forkMessage"),
    requestId: z.string().min(1).max(128),
    sessionId: z.string().min(1).max(128),
    entryId: z.string().min(1).max(128),
  }),
  z.object({
    type: z.literal("setModel"),
    sessionId: z.string().min(1).max(128),
    provider: z.string().min(1).max(256),
    modelId: z.string().min(1).max(512),
  }),
  z.object({
    type: z.literal("setThinkingLevel"),
    sessionId: z.string().min(1).max(128),
    level: z.enum(["off", "minimal", "low", "medium", "high", "xhigh", "max"]),
  }),
  z.object({
    type: z.literal("respondExtensionUi"),
    sessionId: z.string().min(1).max(128),
    requestId: z.string().min(1).max(256),
    response: z.union([
      z.object({ value: z.string().max(2_000_000) }),
      z.object({ confirmed: z.boolean() }),
      z.object({ cancelled: z.literal(true) }),
    ]),
  }),
  z.object({
    type: z.literal("respondQuestion"),
    sessionId: z.string().min(1).max(128),
    requestId: z.string().min(1).max(256),
    response: z.union([questionDraftSubmissionSchema, z.object({ cancelled: z.literal(true) })]),
  }),
  z.object({ type: z.literal("addSelection") }),
  z.object({ type: z.literal("addCurrentFile") }),
  z.object({
    type: z.literal("captureContext"),
    kind: z.enum(["file", "selection"]),
  }),
  z.object({
    type: z.literal("setEditorChipAttached"),
    attached: z.boolean(),
  }),
  z.object({
    type: z.literal("pickContext"),
    mode: z.enum(["filesAndFolders", "folder", "files"]),
  }),
  openFileSchema,
  z.object({
    type: z.literal("openDiff"),
    path: z.string().min(1).max(32_768),
    /** Snapshot of the file just before this tool's edit; falls back to Git HEAD when missing. */
    baseToolCallId: z.string().min(1).max(128).optional(),
  }),
  z.object({ type: z.literal("openExternal"), url: z.string().url().max(2_048) }),
  z.object({ type: z.literal("refreshCommands"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("checkPiIntegration"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("readMcpServers"), sessionId: z.string().min(1).max(128) }),
  z.object({
    type: z.literal("highlightCode"),
    requestId: z.string().min(1).max(128),
    lang: z.string().min(1).max(64),
    code: z.string().max(500_000),
  }),
  z.object({
    type: z.literal("fileIcon"),
    requestId: z.string().min(1).max(128),
    path: z.string().min(1).max(4096),
  }),
  z.object({
    type: z.literal("setMcpServerEnabled"),
    sessionId: z.string().min(1).max(128),
    server: z.string().min(1).max(256),
    enabled: z.boolean(),
  }),
  z.object({ type: z.literal("refreshModels"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("toggleFavoriteModel"), modelKey: z.string().min(1).max(256) }),
  z.object({ type: z.literal("loadHistory"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("searchWorkspaceFiles"), requestId: z.string().min(1).max(128), sessionId: z.string().min(1).max(128), query: z.string().max(1_024), limit: z.number().int().min(1).max(50) }),
  z.object({ type: z.literal("openSettings") }),
  z.object({
    type: z.literal("setStreamingBehavior"),
    behavior: z.enum(["steer", "followUp"]),
  }),
  z.object({ type: z.literal("listWelcomeResources") }),
  z.object({ type: z.literal("revealPath"), path: z.string().min(1).max(4096) }),
  z.object({
    type: z.literal("saveImage"),
    requestId: z.string().min(1).max(128),
    fileName: z.string().min(1).max(255),
    dataUrl: z.string().min(32).max(24_000_000),
  }),
  z.object({
    type: z.literal("openShellInTerminal"),
    command: z.string().min(1).max(4000),
  }),
  z.object({
    type: z.literal("setAgentPermissionMode"),
    mode: z.enum(["ask", "autoConfirm", "restricted"]),
  }),
  z.object({ type: z.literal("openProxySettings") }),
  z.object({ type: z.literal("restartSession"), sessionId: z.string().min(1).max(128) }),
  z.object({ type: z.literal("configureExecutable") }),
  z.object({ type: z.literal("exportDiagnostics") }),
  z.object({ type: z.literal("retryStart"), sessionId: z.string().min(1).max(128).optional() }),
  z.object({ type: z.literal("openBot"), botId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal("createBot"),
    name: z.string().min(1).max(120),
    role: z.string().max(240),
    instructions: z.string().max(32_000),
    color: z.string().min(1).max(32),
    cwd: z.string().max(4096).optional(),
    model: z.string().max(256).optional(),
    thinkingLevel: z.enum(["off", "minimal", "low", "medium", "high", "xhigh", "max"]).optional(),
  }),
  z.object({
    type: z.literal("updateBot"),
    botId: z.string().min(1).max(64),
    name: z.string().min(1).max(120).optional(),
    role: z.string().max(240).optional(),
    instructions: z.string().max(32_000).optional(),
    color: z.string().min(1).max(32).optional(),
    cwd: z.string().max(4096).optional(),
    model: z.string().max(256).optional(),
    thinkingLevel: z.enum(["off", "minimal", "low", "medium", "high", "xhigh", "max", ""]).optional(),
  }),
  z.object({ type: z.literal("deleteBot"), botId: z.string().min(1).max(64) }),
  z.object({ type: z.literal("startNewBotPart"), botId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal("openBotPastPart"),
    botId: z.string().min(1).max(64),
    path: z.string().min(1).max(4096),
  }),
  z.object({ type: z.literal("requestBotDetails"), botId: z.string().min(1).max(64) }),
  z.object({
    type: z.literal("addBotMemory"),
    botId: z.string().min(1).max(64),
    text: z.string().min(1).max(1000),
  }),
  z.object({
    type: z.literal("editBotMemory"),
    botId: z.string().min(1).max(64),
    memoryId: z.string().min(1).max(64),
    text: z.string().min(1).max(1000),
  }),
  z.object({
    type: z.literal("deleteBotMemory"),
    botId: z.string().min(1).max(64),
    memoryId: z.string().min(1).max(64),
  }),
  z.object({ type: z.literal("openBotMemoryFile"), botId: z.string().min(1).max(64) }),
]);

export const webviewToHostSchema = z.intersection(
  z.object({ bridgeVersion: z.literal(BRIDGE_VERSION) }),
  payloadSchema,
);

export type WebviewToHostMessage = z.infer<typeof webviewToHostSchema>;
export type WebviewToHostPayload = z.infer<typeof payloadSchema>;
export type WebviewImageInput = z.infer<typeof imageSchema>;
