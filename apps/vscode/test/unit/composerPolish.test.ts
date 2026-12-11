// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import type { RpcCommandDescriptor, RpcModel } from "@frostime/pi-rpc";
import { afterEach, describe, expect, it, vi } from "vitest";

const posted = vi.hoisted(() => [] as unknown[]);

vi.mock("../../src/webview/bridge/vscodeBridge.js", () => ({
  postToHost: vi.fn((message: unknown) => { posted.push(message); }),
  onHostMessage: vi.fn(() => () => undefined),
  readWebviewState: vi.fn(() => ({})),
  patchWebviewState: vi.fn(),
}));

import AttachmentStrip from "../../src/webview/features/composer/AttachmentStrip.svelte";
import {
  commandBadgeKind,
  commandBadgeLabel,
  parseActiveSlashCommand,
  stripLeadingSlashCommand,
} from "../../src/webview/features/composer/commandCompletion.js";
import ModelPicker from "../../src/webview/features/models/ModelPicker.svelte";

const commands: RpcCommandDescriptor[] = [
  { name: "skill:cloudml-logs", source: "skill", description: "Fetch Loki logs for training pods" },
  { name: "review-pr", source: "prompt", description: "Review the current branch diff" },
  { name: "compact", source: "extension", description: "Compact conversation context" },
];

const models: RpcModel[] = [
  { provider: "anthropic", id: "claude-opus-4-6", name: "Claude Opus 4.6", reasoning: true },
  { provider: "openai", id: "gpt-5.4", name: "GPT-5.4", reasoning: true },
  { provider: "deepseek", id: "deepseek-v4", name: "DeepSeek V4", reasoning: true },
];

afterEach(() => {
  cleanup();
  posted.length = 0;
});

describe("skill and command chip helpers", () => {
  it("parses active skill commands with short display name and strips them cleanly", () => {
    const active = parseActiveSlashCommand("/skill:cloudml-logs check pod s-123", commands);
    expect(active).toEqual({
      name: "skill:cloudml-logs",
      displayName: "cloudml-logs",
      source: "skill",
      kind: "skill",
      description: "Fetch Loki logs for training pods",
    });
    expect(commandBadgeKind(commands[0]!)).toBe("skill");
    expect(commandBadgeLabel("skill")).toBe("SKILL");
    expect(stripLeadingSlashCommand("/skill:cloudml-logs check pod s-123")).toBe("check pod s-123");
    expect(parseActiveSlashCommand("hello /skill:cloudml-logs", commands)).toBeNull();
  });
});

describe("AttachmentStrip", () => {
  const sampleImage = {
    id: "img-1",
    name: "screenshot.png",
    mimeType: "image/png" as const,
    data: "abc",
    size: 48 * 1024,
    dataUrl: "data:image/png;base64,abc",
  };

  it("opens a lightbox preview on click and removes without opening preview", async () => {
    const onremove = vi.fn();
    render(AttachmentStrip, { props: { images: [sampleImage], onremove } });

    await fireEvent.click(screen.getByLabelText("预览图片 screenshot.png"));
    expect(screen.getByRole("dialog", { name: "图片预览 screenshot.png" })).toBeTruthy();

    await fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();

    await fireEvent.click(screen.getByLabelText("Remove screenshot.png"));
    expect(onremove).toHaveBeenCalledWith("img-1");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("ModelPicker favorites", () => {
  it("shows a Favorites section first and toggles favorite stars without closing the picker", async () => {
    render(ModelPicker, {
      props: {
        sessionId: "s1",
        model: models[0]!,
        models,
        scopedModelIds: [],
        favoriteModelIds: ["openai/gpt-5.4"],
      },
    });

    await fireEvent.click(screen.getByTitle("anthropic/claude-opus-4-6"));
    const groupNames = [...document.querySelectorAll(".provider-name")].map((el) => el.textContent);
    expect(groupNames[0]).toBe("Favorites");
    expect(screen.getAllByText("GPT-5.4").length).toBeGreaterThanOrEqual(1);

    await fireEvent.click(screen.getByLabelText("收藏 Claude Opus 4.6"));
    expect(posted).toContainEqual({ type: "toggleFavoriteModel", modelKey: "anthropic/claude-opus-4-6" });
    // Picker remains open so users can star/unstar multiple models in one go.
    expect(document.querySelector(".model-picker-panel")).not.toBeNull();
  });
});
