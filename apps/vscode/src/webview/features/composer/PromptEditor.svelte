<script lang="ts">
  import {
    acceptCompletion,
    autocompletion,
    completionKeymap,
    startCompletion,
  } from "@codemirror/autocomplete";
  import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
  import { Compartment, EditorState } from "@codemirror/state";
  import { EditorView, keymap, placeholder as editorPlaceholder, tooltips } from "@codemirror/view";
  import type { RpcCommandDescriptor, StreamingBehavior } from "@frostime/pi-rpc";
  import { onMount } from "svelte";

  import { promptCompletionConfigurationKey, shouldStartPromptCompletion } from "./completionPolicy";
  import { withFrostUiCommands } from "./frostuiCommands";
  import { indentPromptWithTab, insertPromptNewline, outdentPromptWithShiftTab } from "./promptEditing";
  import { promptHistoryLength, recallPromptHistory } from "./promptHistoryStore";
  import { promptSyntax } from "./promptSyntax";
  import { commandBadgeLabel, commandCompletion, type CommandBadgeKind } from "./commandCompletion";
  import { workspaceFileCompletion } from "./workspaceFileCompletion";

  let {
    sessionId,
    value,
    commands,
    placeholder,
    onchange,
    currentStreamingBehavior,
    onsubmit,
    onpasteimages,
  }: {
    sessionId: string;
    value: string;
    commands: RpcCommandDescriptor[];
    placeholder: string;
    onchange: (value: string) => void;
    currentStreamingBehavior: StreamingBehavior;
    onsubmit: (streamingBehavior: StreamingBehavior) => void;
    onpasteimages: (files: File[]) => void | Promise<void>;
  } = $props();

  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let applyingExternal = false;
  let configuredCompletionKey: string | null = null;
  const syntaxCompartment = new Compartment();
  const completionCompartment = new Compartment();

  export function focus(): void {
    view?.focus();
  }

  export function focusAtEnd(): void {
    const editor = view;
    if (!editor) return;
    const end = editor.state.doc.length;
    editor.dispatch({ selection: { anchor: end }, scrollIntoView: true });
    editor.focus();
  }

  onMount(() => {
    view = createEditor();
    return () => view?.destroy();
  });

  $effect(() => {
    const editor = view;
    if (!editor) return;
    const current = editor.state.doc.toString();
    if (current === value) return;
    applyingExternal = true;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    applyingExternal = false;
  });

  $effect(() => {
    const allCommands = withFrostUiCommands(commands);
    const activeSessionId = sessionId;
    const editor = view;
    if (!editor) return;
    const completionKey = promptCompletionConfigurationKey(activeSessionId, allCommands);
    if (completionKey === configuredCompletionKey) return;
    configuredCompletionKey = completionKey;
    editor.dispatch({
      effects: [
        syntaxCompartment.reconfigure(promptSyntax(allCommands)),
        completionCompartment.reconfigure(completionExtension(allCommands, activeSessionId)),
      ],
    });
  });

  function createEditor(): EditorView {
    return new EditorView({ state: createState(value), parent: host });
  }

  function applyHistoryText(text: string): boolean {
    const editor = view;
    if (!editor) return false;
    applyingExternal = true;
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: text },
      selection: { anchor: text.length },
      scrollIntoView: true,
    });
    applyingExternal = false;
    onchange(text);
    editor.focus();
    return true;
  }

  function runHistoryRecall(direction: "up" | "down"): boolean {
    const editor = view;
    if (!editor) return false;
    if (editor.composing) return false;
    if (promptHistoryLength(sessionId) === 0) return false;
    const state = editor.state;
    const doc = state.doc.toString();
    const sel = state.selection.main;
    const empty = doc.length === 0;
    const caretAtStart = sel.empty && sel.from === 0;
    const caretAtEnd = sel.empty && sel.to === state.doc.length;
    // Shell-like: ↑ when empty or caret at start; ↓ when empty or caret at end (while browsing).
    if (direction === "up" && !empty && !caretAtStart) return false;
    if (direction === "down" && !empty && !caretAtEnd) return false;
    const next = recallPromptHistory(sessionId, direction, doc);
    if (next === null) return false;
    return applyHistoryText(next);
  }

  function createState(doc: string): EditorState {
    const allCommands = withFrostUiCommands(commands);
    return EditorState.create({
      doc,
      extensions: [
        history(),
        // Mount completion outside the editor so composer/editor geometry cannot clip long lists.
        tooltips({ parent: document.body }),
        keymap.of([
          // Prompt history (↑/↓) — before defaultKeymap so cursor-move does not win.
          { key: "ArrowUp", run: () => runHistoryRecall("up") },
          { key: "ArrowDown", run: () => runHistoryRecall("down") },
          ...completionKeymap,
          { key: "Tab", run: acceptCompletion },
          { key: "Tab", run: indentPromptWithTab, shift: outdentPromptWithShiftTab },
          { key: "Alt-Enter", run: () => { onsubmit("followUp"); return true; } },
          // Copilot-style: Enter submits; Shift+Enter inserts newline. IME composition never submits.
          { key: "Shift-Enter", run: insertPromptNewline },
          {
            key: "Enter",
            run: (view) => {
              if (view.composing) return false;
              if (acceptCompletion(view)) return true;
              onsubmit(currentStreamingBehavior);
              return true;
            },
          },
          ...historyKeymap,
          { key: "Mod-Enter", run: () => { onsubmit(currentStreamingBehavior); return true; } },
          ...defaultKeymap,
        ]),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ "aria-label": "Message Pi" }),
        editorPlaceholder(placeholder),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged || applyingExternal) return;
          onchange(update.state.doc.toString());
          const cursor = update.state.selection.main.head;
          if (shouldStartPromptCompletion(update.state.doc.toString(), cursor)) {
            queueMicrotask(() => {
              const editor = update.view;
              const currentCursor = editor.state.selection.main.head;
              if (shouldStartPromptCompletion(editor.state.doc.toString(), currentCursor)) startCompletion(editor);
            });
          }
        }),
        EditorView.domEventHandlers({
          paste: (event) => {
            const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/"));
            if (!files.length) return false;
            event.preventDefault();
            void onpasteimages(files);
            return true;
          },
        }),
        syntaxCompartment.of(promptSyntax(allCommands)),
        completionCompartment.of(completionExtension(allCommands, sessionId)),
        EditorView.theme({
          "&": { backgroundColor: "transparent", color: "var(--frost-text)" },
          ".cm-scroller": {
            fontFamily: "var(--vscode-font-family, var(--font-ui))",
            fontSize: "var(--vscode-font-size, 13px)",
            lineHeight: "1.45",
            overflowX: "hidden",
            overflowY: "auto",
            userSelect: "text",
          },
          ".cm-content": {
            minHeight: "48px",
            padding: "10px 12px 8px",
            caretColor: "var(--frost-text)",
            fontSize: "inherit",
            userSelect: "text",
          },
          ".cm-line": { padding: "0" },
          ".cm-gutters": { display: "none" },
          ".cm-activeLine": { backgroundColor: "transparent" },
          ".cm-selectionBackground, ::selection": { backgroundColor: "var(--vscode-editor-selectionBackground) !important" },
        }),
      ],
    });
  }
</script>

<div class="prompt-editor" bind:this={host}></div>

<script lang="ts" module>
  const COMMAND_BADGE_KINDS = new Set<CommandBadgeKind>(["skill", "prompt", "extension", "builtin"]);

  function completionExtension(commands: RpcCommandDescriptor[], sessionId: string) {
    return autocompletion({
      activateOnTyping: true,
      activateOnTypingDelay: 40,
      maxRenderedOptions: 100,
      icons: false,
      optionClass: (completion) => completion.type === "frostui-status" ? "frostui-completion-status" : "",
      addToOptions: [
        {
          position: 90,
          render(completion) {
            if (!completion.type?.startsWith("cmd-")) return null;
            const kind = completion.type.slice(4) as CommandBadgeKind;
            if (!COMMAND_BADGE_KINDS.has(kind)) return null;
            const badge = document.createElement("span");
            badge.className = `cm-completion-badge cm-completion-badge-${kind}`;
            badge.textContent = commandBadgeLabel(kind);
            return badge;
          },
        },
      ],
      override: [commandCompletion(commands), workspaceFileCompletion(sessionId)],
    });
  }

</script>
