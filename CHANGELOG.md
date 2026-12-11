# Changelog

All notable changes to this project will be documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/2.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.41] - 2026-12-11

### Added

- **Model Picker Favorites.** Star any model in the Model Picker (persisted globally in VS
  Code `globalState` across workspaces) to pin a **★ Favorites** group at the very top of the
  picker; starring or unstarring keeps the picker open for quick batch curation.
- **Active skill/command chip & upgraded `/` autocomplete.** The `/` completion list now uses
  an OpenChamber-style three-column layout (name, description, and colored `SKILL`/`PROMPT`/`EXT`/`CMD`
  badge). Selecting a skill or command shows a removable chip in the composer's top chip bar
  alongside stronger inline highlighting.

### Changed

- **Cleaner pasted-image strip with lightbox preview.** Pasted images now render as crisp
  64×64 rounded thumbnails without the dark filename overlay; hovering reveals a circular
  remove button and clicking opens a full-size lightbox preview.
- **15% wider reading & composer column.** Raised `--content-max-width` from `820px` to
  `940px` to match GitHub Copilot's reading density on wide VS Code panels.
- **Direct "Open Session File…" file picker.** Kept the native `.jsonl` file browser as
  `browsePiSessionFile`: clicking **打开会话文件…** at the bottom of the left sidebar (or
  running `Pi Coding Agent: Open Session File…` / `/resume`) now opens VS Code's file dialog
  directly instead of scanning into a QuickPick list first.

### Fixed

- **Markdown tables no longer split short identifiers mid-word.** Inherited `overflow-wrap: anywhere`
  from `.markdown-body` and inline `code` shrank column min-content widths to one character,
  crushing short columns (`true` → `tru / e`, `kCopyWarps` → `kCopyW / arps`). Table headers and
  in-cell inline `code` now keep `white-space: nowrap`, cells use word-boundary wrapping, and
  tables scroll horizontally inside `.frost-table-scroll` beneath the sticky `Copy table` bar.
- **Removed legacy `frost-ui-` filename prefixes from saved message images.** Saved answer/user
  screenshots now default to `pi-answer-*` / `pi-user-*` / `pi-message-*`.

### Removed

- **Legacy session-list dropdown popover and Resume QuickPick list.** Now that the left
  project-grouped sidebar handles session browsing, search, and switching, the redundant header
  dropdown (`SessionList.svelte`), its CSS rules, and the full-catalog Resume QuickPick list in
  `SessionCatalogPicker.ts` have been removed. The header title is now a clean non-dropdown
  heading, and the `+` menu drops its redundant Resume entry.

## [1.1.40] - 2026-12-09

### Fixed

- **KaTeX stretchy math symbols (`\sqrt`, `\widehat`, `\overrightarrow`, `\underbrace`, `\cancel`, …) now render.** `renderMarkdownHtml` sanitized Markdown with DOMPurify's `html`-only profile, which stripped the inline `<svg><path>` / `<line>` glyphs KaTeX uses for square roots and other extensible notations in both user prompts and assistant replies (fixes #1). DOMPurify now allows the `svg` profile while forbidding `foreignObject`, external references (`use`, `image`, `feImage`), and SMIL animation tags; raw user HTML remains escaped by `markdown-it`.

## [1.1.39] - 2026-12-09

### Added

- **Persistent role-based Bots with long-term memory.** A collapsible `Bots` section now sits
  at the top of the left sidebar with a `+` creation modal (including quick templates for
  general assistant, code review, and debugging). Each Bot stores its profile (`profile.json`)
  and editable long-term memory (`memory.md`) globally under `~/.pi/agent/bots/<id>/`, carries
  its own instructions, avatar color, optional working directory, model, and thinking level,
  and continues one conversation instead of spawning a new session on every click.
- **Built-in `bot-memory` Pi extension and New Part handoff.** Bot sessions automatically load
  a bundled `bot-memory.js` extension exposing `bot_memory_read`, `bot_memory_remember`, and
  `bot_memory_forget`, and inject current memories into `--append-system-prompt` on each launch.
  The Bot details modal lets you add/edit/delete memories (or open `memory.md` directly in VS
  Code), edit profile settings, archive the current thread via **开启新段** (starting a clean
  part while keeping long-term memory), and reopen archived past parts. Bot-owned sessions are
  excluded from the project tree below so they never appear twice.

## [1.1.38] - 2026-12-03

### Added

- **Left project-grouped session sidebar with a top-left toggle.** Inspired by OpenChamber's
  VS Code layout, live and on-disk sessions (up to 80 recent files across every open workspace
  folder) now sit together in a searchable project tree on the left, with single-line rows,
  selection highlighting, inline rename, per-project `+` creation (skipping the directory
  QuickPick), and hover actions. Panels ≥ 640px dock the sidebar open by default with a
  3px drag-resize handle (180–360px) and persist both width and collapsed state; narrower
  panels keep it collapsed and open the same list as a slide-over drawer that closes after
  picking a session. A top-left sidebar toggle button replaces the separate bar-hide button
  and shows a badge when a background session is running or waiting for input.

### Fixed

- **`text` fences scroll again, and `md`/`tex` fences actually wrap.** A fence tagged `text`,
  `txt` or `plaintext` was clipped on the right and could not be scrolled: it carried the wrap
  class, whose `pre-wrap` on the scroll wrapper is overridden by `pre code { white-space: pre }`,
  while `overflow-x: hidden` on that wrapper removed the scrollbar too, so the rest of every long
  line was unreachable. Those languages now scroll like untagged fences, which keeps
  column-aligned diagrams — the way models draw them — lined up. Fences tagged `md`, `markdown`,
  `tex` or `latex` still wrap, and now do so on the `code` element itself, so a long line folds
  instead of being clipped.

## [1.1.37] - 2026-11-24

### Fixed

- **Reopening a large session no longer lands on an empty conversation.** A history over 8 MiB was
  skipped when the session opened, announced by a one-line notice that offered no way to load it;
  the only entry point was the `…` menu. Opening or selecting a session from the list, the welcome
  page or Resume now loads its history whatever its size. A session restored automatically when the
  window opens still stays under the size cap; for that case the conversation shows a **加载历史**
  card with a button, and a failed load shows **重试**. Clicking load right after opening also wins
  over an automatic load that had already decided to skip, instead of being dropped.

### Added

- **The session list shows when each session was last used.** Rows carry a compact right-aligned
  age — `now`, `12m`, `3h`, `2d`, and from 30 days on the date (`9/5`, or `2024/9/5` in an earlier
  year) — and the list opens most recently used first. A running session, or one waiting for your
  input, reads `now`. The age gives way to the row's open/close buttons on hover and keyboard
  focus, so the title keeps its width, and the order is fixed while the list is open so rows do not
  move under the pointer.

## [1.1.36] - 2026-11-04

### Fixed

- **File chips for another project's files now open.** When the agent read files from a different
  project (for example `cd ../DeepEP && sed -n 1,120p tests/elastic/test_ep.py` from a session
  in `mori`) and cited them relative to that project, clicking `tests/elastic/test_ep.py:65`
  failed with "cannot open file:///…/mori/tests/elastic/test_ep.py": the path was only ever
  tried under the session's working directory. A reference that is missing there is now looked
  up where the session's own tool calls were working (the directories the agent changed into,
  the paths its tools named, and the folders above them) before the workspace search. Bare file
  names (`test_ep.py:483`) and folders resolve the same way. When several projects contain the
  file, the one used most recently wins. `~`, absolute and `../` references are left as written.

## [1.1.35] - 2026-11-04

### Fixed

- **Files the agent names with `~` now open.** Clicking a file chip such as
  `~/.cache/mori-rmac/upstream/issue.md` failed with "cannot open file:///<project>/~/.cache/…":
  `~` was not recognised as the home directory, so the project folder was put in front of it.
  The host now resolves paths the way Pi does: `~` and `~/…` (and the shell spellings `$HOME/…`
  and `${HOME}/…`) are the home directory, absolute paths stay as they are, and everything else
  is relative to the session's working directory. This covers file links, the file chip and
  "Open file" button on tool rows, the changed-files card's diff, Markdown images, and folder
  icons. `~name/…` is not expanded, as in Pi.
- A home-directory file that does not exist now reports that, instead of opening an unrelated
  file with the same name found elsewhere in the project.
- Diffs of files that a tool addressed with `~/` open the right file on both sides.
- **The welcome page's history no longer drops your newest sessions.** Only the first 30 session
  files of a project were read, and the folder lists them oldest first, so a project with more
  than 30 sessions showed its oldest and hid its latest. It now reads the 30 most recently
  modified files across all open folders.
- **Renaming a session on the welcome page works from the keyboard.** The row swallowed every
  Space and Enter pressed inside it, so a name could not contain a space and confirming with
  Enter also opened the session. Keys pressed in the rename box or on the row's "…" button now
  stay with them; Enter or Space on the row itself still opens it.

### Changed

- One resolver now decides what `~` means for file references, `PI_CODING_AGENT_DIR`, session
  directories and the edit-base snapshot, replacing three private copies. The snapshot copy used
  to turn `~name` into a path under the home directory; it no longer does. A directory that is
  literally named `~` is reached with `./~/…`, as in a shell.

## [1.1.34] - 2026-10-29

### Changed

- **The changed-files card folds from its header.** Clicking the summary line (with its new
  chevron) folds the whole card to one 50px row, so a turn that touched a handful of files
  no longer takes 160px of the conversation; clicking again reopens it. A list longer than
  five files keeps its separate "全部 N 个文件" fold inside the opened card. The fold animates
  over 170ms and is skipped under reduced motion. Cards start folded, so a turn's changed files
  cost one line until opened.

## [1.1.33] - 2026-10-29

### Fixed

Performance and process fixes from an audit for what makes the machine lag. No leaks or
infinite loops were found; these were avoidable CPU, memory and process costs.

- **Streaming no longer resends the whole turn.** A running turn now travels as a patch: only
  the activities that changed go over the wire, never again the user's message with its
  attached screenshots or the earlier tool outputs. Before, every token (up to ~40 a second)
  reserialized all of it; in a long session whose prompts carry screenshots that was tens of
  MB per second. (Host/Webview bridge 3.2.)
- **A finished turn no longer resends and re-renders the whole conversation.** The branch
  control refresh at each turn end built a new object for every turn, so every turn looked
  changed.
- **Streaming markdown stays one mounted block** instead of being rebuilt per token, repaints
  at most 10 times a second (the last text always lands), and asks the host to highlight a
  code fence only once it stops changing; answers are cached so finished fences repaint
  without another round trip.
- **Closed tool and reasoning rows build nothing until first opened.** They used to render
  and syntax-highlight their whole body at mount, which made opening a long session slow.
- **Session tree validation is linear.** It walked every entry's ancestors at each turn end,
  so cost grew with the square of the session: 10,000 entries took 2.1 s of blocked
  extension host, now 3 ms.
- The `piAgent.sessionRunning` context key is set only when it changes, not on every Pi event,
  and diff line counts are computed once per tool call instead of once per update.

### Added

- **Idle sessions stop their Pi process.** Every session you start keeps its own Pi process
  and MCP servers. A session that is not selected, not open in an editor tab, and has been
  idle for `piAgent.session.idleStopMinutes` (default 30; 0 keeps everything running) is
  stopped; selecting it or sending it a prompt starts it again from its session file.

## [1.1.32] - 2026-10-29

### Changed

- **Many more file types become chips.** Inline-code paths ending in `.cu`, `.cuh`, `.proto`,
  `.tf`, `.cmake`, `.jsonl`, `.ipynb`, `.sbatch`, `.tpl`, `.service` and about a hundred
  other source, build, config, schema and data extensions now render as file chips, as do
  extension-less build files such as `Jenkinsfile`, `Procfile`, `go.mod` and `go.sum`.
  Extensions that double as everyday identifiers (`process.env`, `np.sum`, `this.props`,
  `mock.patch`) deliberately stay plain code, and binaries, archives and media still do not
  chip.

## [1.1.31] - 2026-10-29

### Changed

- **A running turn unfolds only the step in progress.** Every step (Thinking, bash, any
  tool) stays a one-line row; the last one still running opens by itself, showing the
  reasoning as it is written, or the tool's command and live output tailing to the newest
  line. It folds back the moment it ends, and the finished turn still collapses into the
  "Completed" summary. A step must stay in progress for 0.35s before it opens, so instant
  tools never flash open; rows you opened or folded yourself are left alone. Opening and
  folding animate (skipped with reduced motion).
- Reasoning text is now actually muted and 11.5px, as its styles always intended.
- The "Thinking" shimmer follows the reasoning being written, not its whole message, so it
  stops once the model moves on to a tool call or the reply.

### Fixed

- A path like `/…/gburn-amd.Dockerfile` in inline code rendered as a plain code span instead
  of a file chip, because `.Dockerfile` was not a recognised extension. `name.Dockerfile`,
  `Dockerfile.variant` and `Containerfile` now chip like `Dockerfile` does.

## [1.1.30] - 2026-10-29

### Changed

- **Conversation area polish** (shapes and opacities borrowed from dsh, colors stay on
  theme tokens): the user bubble uses a rounder 18px shape with a hairline ring instead of a
  border; message action rows are 28px icon-only buttons, visible on the newest turn and
  revealed on hover for earlier turns; the changed-files card has a tinted header tile, flat
  rows and a fold toggle after five files; expanded tool sections render as one card with
  the Input/Output tab strip joined to its body.

## [1.1.29] - 2026-10-29

### Added

- **Session bar starts collapsed.** New setting `piAgent.session.barCollapsedByDefault`
  (default on) hides the top session bar when a session opens; a sidebar-toggle button at
  the top of the chat shows it again and keeps the needs-input badge and background-run count.

### Changed

- **Work trace header shows what changed.** The collapsed header now ends with the number of
  changed files and the total `+added -removed` line counts, next to steps and duration.

## [1.1.28] - 2026-10-28

### Changed

- **Softer surface texture.** Borders on the composer, popovers, code blocks, tables and
  tool output are now 0.5px hairlines with a soft glow instead of 1px strokes; shared
  hairline, elevation and overlay tokens live in `tokens.css` (light and dark).
- **Composer.** The input card is rounder, glows with the accent colour on focus, and the
  send/stop buttons are circular.
- **Context usage.** The ring animates smoothly; the popover leads with the percentage and
  token count and shows a usage bar (red from 80%).
- **Tool cards.** Section tabs are a segmented control; diff lines carry a 3px edge bar.
- **Permission chips** use hairline tags.
- **Thinking.** The running "Thinking" label has a shimmer sweep (off under reduced motion).

## [1.1.27] - 2026-10-28

### Added

- **Syntax-coloured tool output.** The output of a `read` call or a bash `sed -n`/`cat`/
  `head`/`tail` of a file is highlighted by the file's language (same two-stage
  highlight.js then host TextMate pass as chat code blocks), in the card and in the
  Open dialog. `write`/`edit` file content in Input is coloured too.
- **File chip for reads.** A `read`, or a bash command that only prints part of one
  file, shows that file in the row header (icon, name, `:start-end`) instead of a
  clipped command, and offers the Open file action.

### Fixed

- Syntax colours are now defined globally with a light-theme palette, so code outside
  the markdown body is coloured and light themes no longer get the dark palette.

## [1.1.26] - 2026-10-28

### Changed

- **Flat, quiet work trace.** Tool and reasoning rows lose their card border and
  background and read as grey single-line rows; the arrow appears on hover, the success
  tick is gone (running dot and error mark stay), and an expanded trace is joined by a
  thin left rail. Only the expanded output/diff blocks keep a border. The collapsed
  header and the "reply" divider are flatter, and the divider only shows while the trace
  is open.
- **Reasoning rows preview their content.** A collapsed row shows the first line of the
  thought (streaming rows show the latest finished paragraph), faded at the right edge.
- **Bash rows drop the leading `cd <dir> &&`** from the displayed command; the tooltip
  and output dialog still show the full command.

## [1.1.25] - 2026-10-28

### Added

- **Mermaid Preview/Source toggle, Mermaid-Chart palettes.** Diagram blocks gain a
  preview/source segmented control in the toolbar (default preview, one shared knob for
  the transcript) next to Copy. Rendering uses Mermaid-Chart-flavoured base themes picked
  side by side against the stock ones — soft blue on light VS Code themes, slate on dark
  — re-initialized per render so a theme switch recolors the next diagram.
- **HTML and SVG fence previews.** Complete ```html and ```svg fences now mount a
  preview component (same Preview/Source toggle, default preview) instead of a plain code
  block; incomplete fences still stream as source. HTML is DOMPurify-sanitized static
  markup — scripts, frames, and form controls are forbidden, `<style>` bodies are kept
  (wrapped so leading style tags survive body serialization); SVG reuses the Mermaid SVG
  sanitizer, which strips implicit remote references. Previews are height-capped with
  internal scrolling.
- **Mermaid labels survive sanitization.** DOMPurify 3.x defaults its HTML integration
  points to MathML's `annotation-xml` only, so every HTML label inside mermaid's
  `<foreignObject>` (all node and subgraph text) was stripped — diagrams rendered as
  empty boxes. The sanitizer now re-allows `foreignObject` as the spec's SVG→HTML
  integration point; its HTML children still pass the regular html allowlist.

## [1.1.24] - 2026-10-28

### Changed

- **MiMo model icon is a circle.** The MiMo model icon now uses a circular badge with the
  MiMo mark on a dark ground, matching MiMo Desktop (mark at 50% optical size inside the
  circle), instead of the previous square treatment.

## [1.1.23] - 2026-10-18

### Changed

- **MiMo models wear the MiMo app icon.** The model picker previously drew the LobeHub
  XiaomiMiMo glyph for `mimo*` models; it now uses the official MiMo Desktop app icon
  (vendored from the desktop bundle), rendered full-bleed in the avatar slot.
- **Plain-text fences are labelled `text`.** Untagged and indented code blocks showed a
  `txt` language chip; the label is now `text` (wrap behaviour is unchanged — still
  scroll), and the TextMate upgrade skips both `txt` and `text`.

## [1.1.22] - 2026-10-18

### Fixed

- **Copy table copies a real Markdown table.** The button joined the cell text with `|`
  but never emitted the mandatory `---` delimiter row, so the paste rendered as plain
  lines in every Markdown surface. The copy now produces a complete GFM table — header,
  delimiter, body — with edge pipes, cells padded to the header width, and `|` inside
  cells escaped.

## [1.1.21] - 2026-10-18

### Fixed

- **Edit snapshots resolve relative paths.** Pi's edit tool accepts a relative `path` and
  resolves it against the session cwd internally; the snapshot recorder treated only
  absolute paths as recordable, so the common relative-path edit skipped the snapshot and
  the change strip fell back to the Git HEAD view again. The recorder now mirrors Pi's
  resolution (`~` expansion, then session cwd) and still recovers the args from the bound
  tool view when the end event omits them.

## [1.1.20] - 2026-10-14

### Fixed

- **Turn-scoped diffs actually capture the base.** Pi's `tool_execution_end` event carries
  the result but never repeats the tool arguments — the snapshot recorder was reading args
  straight off the end event, getting nothing, and every click fell back to the Git HEAD
  view. The path is now recovered from the bound tool view (which already merges the args
  from `tool_execution_start`), so clicking a change-strip row opens "AI edit ↔ current"
  as designed. Untracked files included.

## [1.1.19] - 2026-10-14

### Added

- **New-session picker lists every place you actually work.** "Choose where Pi should run"
  previously offered only the active workspace folder's root plus its git worktrees. It now
  shows three groups — every open workspace folder (the VS Code new-terminal picker style),
  project directories already used by session records and Pi history (so a monorepo's
  `projects/rccl`-style subfolders appear the way OpenChamber scopes projects), and the
  worktrees. The active editor's folder root stays first, so pressing Enter behaves as
  before. Sessions created in a subfolder no longer get garbage-collected at the next
  startup: the record reconciliation accepts a surviving directory inside an open folder
  instead of demanding an exact folder/worktree root match.

## [1.1.18] - 2026-10-14

### Added

- **Turn-scoped diffs from the change strip.** When a click lands, the host reconstructs the
  file as it was just before that edit — Pi's tool result carries the unified patch, and at
  result time the disk still holds the edit's output, so reverse-applying the patch (jsdiff)
  recovers the exact base with no read-before-write race. The strip now opens
  "AI edit ↔ current" from that snapshot; when the snapshot is gone (window reload, an old
  turn) it falls back to the previous Git HEAD view. Snapshots are held in a 50-entry LRU
  per live tool result; replayed history never records them.

### Fixed

- **Clear actually clears QuickPick chips.** An `@file` attached from the Quick Pick mirrors
  its chip into a `__pending__` list that the composer strip also renders, but Clear only
  emptied the session list — the row kept showing the mirrors, which read as "the button
  does nothing". Clear now empties every mirror, matching what the per-chip `×` already did.

## [1.1.17] - 2026-10-14

### Fixed

- **Folder mentions chip like file mentions.** An `@folder` attached from the Quick Pick was
  sent without a trailing slash, so the parser's extension whitelist rejected it and history
  showed the raw absolute path as plain inline code. The picker now marks directories with a
  trailing separator; the parser also accepts directory-shaped references (trailing separator,
  or an absolute path whose final segment has no extension); the `fileIcon` bridge stats the
  path so folder artwork resolves even for old messages; and clicking a directory reveals it
  in the Explorer instead of failing to open it as a document.

## [1.1.16] - 2026-10-14

### Added

- **Per-turn changed-files strip.** After a turn whose edit tool calls carry a path and a
  display diff, the chat now shows a compact card — "已更改 N 个文件 +x -y" with one row per
  file (icon-theme artwork, name, `+N -M` summed from the tool diffs). Clicking a row opens
  the editor's two-pane diff (Git HEAD ↔ working tree) over the existing `openDiff` bridge;
  brand-new files open with an empty left pane instead of a Git error dump. Bash-driven edits
  have no tool diff and stay invisible, same as any other agent summary UI.

## [1.1.15] - 2026-10-09

### Fixed

- **MCP panel switches speak Pi 1.x's spelling.** The panel wrote the adapter-era `disabled: true`
  into `mcp.json` when turning a server off, but Pi 1.1.0's built-in MCP only reads
  `enabled: false` (`config.enabled !== false`), so a server switched off in the panel still
  started on the next session. The switch now writes `enabled: false` and drops any leftover
  `disabled` key; the reader already accepted both spellings, and enabling still just removes
  the flags.

## [1.1.14] - 2026-09-26

### Fixed

- **Code fences keep box-drawing lines aligned.** The fence font was
  `var(--vscode-editor-font-family, …)` — VS Code injects `editor.fontFamily` verbatim, so the
  fallbacks behind the `var()` never applied, and a font list with no installed family (or a
  proportional one) silently broke ASCII-art tables: Latin fell back to a proportional font,
  `│ ─ ┌` to a full-width CJK fallback, and columns drifted by row (measured spread: 280px).
  `--font-mono` now keeps an always-resolvable mono tail (`Menlo, Monaco, Consolas, …`) after
  the user's font, matching what VS Code itself does for chat code via `--monaco-monospace-font`.
- **File chips show the file name, not the whole path.** A message that starts with an attached
  `@file` used to render its chip as the full absolute path. Inline-code file references now
  display just the final segment (line suffix kept — `sync.go`, `file.ts:42`), with the raw
  path in the hover tooltip; clicking still opens via the parsed `data-file-path`, and copied
  message text keeps the original full path. Each chip also gets the active icon-theme
  artwork in front of the label — the same lookup the composer chips use, resolved lazily
  through the host — and the chip itself wears the composer's context-chip chrome (border,
  fill, 8px radius, 24px pill, 10.5px mono label) minus the remove button, so a file reads
  identically before and after send.

## [1.1.13] - 2026-09-24

### Changed

- **Inline code chips sit tighter in prose.** The chip introduced in `bed10c4` used a fixed
  `2px 6px` padding with a 6px radius, which wrapped short identifiers like `dataDir` in tall
  pills next to Copilot Chat's flatter chips. Padding is proportional again (`.1em .35em`), the
  radius drops to 3px, the tinted fill from 14% to 10%, and chips sit 1px apart instead of 2px.
- **Fence chrome tightened.** The language strip is 24px (was 26) and its label now starts on the
  code column (16px left padding, matching the body — it was misaligned by 2px), the block radius
  follows the same 6px as the rest of the surfaces (was 8px), and the code area's vertical padding
  is symmetric.

## [1.1.12] - 2026-09-24

### Changed

- **Code fences are tokenized the way the editor does.** Chat code blocks still get their
  instant highlight.js paint, then are upgraded in place by a TextMate pass that reads the
  grammars from *your* VS Code installation — the same files the editor uses, discovered through
  `vscode.env.appRoot` plus the user extension folders — with Oniguruma running on the extension
  host (no webview CSP concerns) and grammar JSON parsed tolerantly. TextMate scopes are mapped
  onto the stylesheet's existing highlight.js classes, so the palette is unchanged, and
  identifiers the grammars leave unscoped — `sock->asyncFlag` in C, which VS Code itself only
  colours through a language server's semantic tokens — are painted as variables, so members read
  blue instead of plain white beside Copilot Chat's blocks. Unknown languages, missing grammars
  and engine failures fall back to the existing highlight.js paint; diff fences keep their
  dedicated renderer. Adds `vscode-oniguruma` and `@shikijs/vscode-textmate` (both MIT, listed in
  THIRD_PARTY_NOTICES).

### Fixed

- Code comments in fences are no longer forced italic; the palette's own token rules decide.

## [1.1.11] - 2026-09-23

### Changed

- **Context-chip icons follow the active file icon theme.** Chips used to read Material Icon
  Theme — and only if it happened to be installed. They now read whichever file icon theme VS Code
  has active (Material, vscode-icons, Symbols, anything that ships SVG artwork), so the chip
  matches the explorer the reader already set up. When no usable theme is active — including VS
  Code's default Seti, which draws from a font rather than files — they fall back to a bundled
  subset of Material Icon Theme (MIT,85 icons covering common extensions, filenames and folders,
  under `assets/icons` with the license alongside), and finally to the plain codicon. Colour icons
  therefore work out of the box, offline, with nothing installed and without touching the user's
  icon-theme choice. Artwork is cached per theme, so switching themes refreshes instead of serving
  the previous theme's icons.

## [1.1.10] - 2026-09-22

### Changed

- **The MCP switch is now global.** It used to run Pi's `/mcp disable`, which writes a
  workspace-scoped override in `<session-cwd>/.pi/mcp.json` — disabling a server in one folder left
  it running in every other folder, which reads as a toggle that does not work. The switch now
  writes the user-level config where the server is defined (`~/.pi/agent/mcp.json`), so one click
  turns it off or on for every session, and it clears this session's local override as well so the
  change shows up immediately instead of being shadowed. Because this is a file edit rather than a
  Pi command, a dormant session can be toggled too, and the row says "everywhere" rather than "for
  this workspace". A workspace that still carries its own override says so, and toggling clears it.

## [1.1.9] - 2026-09-22

### Fixed

- **Attached file references are absolute.** The context chips (current file, selection, the `@`
  search picker, and the editor ghost chip) carried workspace-relative paths, but Pi resolves the
  reference it receives against the *session* working directory. In a multi-root window — or any
  session whose folder differs from the file's — a chip such as `nccl_test/run_sanity_check.sh`
  therefore resolved under the wrong root. Every producer now carries the absolute filesystem path
  end to end, so the reference Pi reads is unambiguous; the chip keeps showing the short filename
  and the full path on hover.
- **The session list and Resume cover every folder of a multi-root (.code-workspace) window.**
  Catalog discovery, the resume picker, and opening a catalog session all discovered sessions for a
  single "active" folder, so sessions living under the workspace's other folders never appeared and
  could not be resumed by folder. All open workspace folders are now scanned and de-duplicated, and
  each row keeps its working-directory pill so folders stay tellable apart.

## [1.1.8] - 2026-09-21

### Fixed

- **Ctrl/Cmd+F no longer opens the editor's find widget alongside the conversation's.** VS Code's
  webview shell forwards every keydown to the workbench as `did-keydown`, where `actions.find`
  dispatches with no when-clause as soon as any editor is open — so one keystroke with focus in the
  conversation opened both find widgets. The conversation now claims the shortcut in the capture
  phase and stops propagation before the shell can forward it: the editor's find stays untouched,
  and the conversation's opens as it should, the way Copilot Chat behaves.

## [1.1.7] - 2026-09-21

### Added

- **Find in the conversation (Ctrl/Cmd+F).** A find widget opens over the conversation, matches the
  rendered message text — user messages, responses, thinking, notices, code and tool output — and
  steps through matches with Enter / Shift+Enter or the arrows, counting `n / m` as you go.
  Matching walks the painted DOM rather than the message store, so collapsed tools and folded turns
  are never matched invisibly, and the count is what the reader can actually see.
  Highlights are painted through the CSS Custom Highlight API: ranges are registered against the
  document without touching it, which is what lets the conversation keep streaming into the find
  results instead of wiping them on every re-render. Colour comes from the editor's own find-match
  tokens, so the widget follows the active theme.
  The keystroke is handled inside the extension's webview, where it only fires while focus is in
  the conversation — the editor's own Ctrl+F is untouched.

## [1.1.6] - 2026-09-21

### Fixed

- **A reply for another session no longer overwrites the list you are looking at.** The MCP read is answered asynchronously; the panel now drops a reply whose `sessionId` is not the displayed session, so switching sessions mid-read can no longer leave the previous session's servers on screen.
- **One session throughout the switch.** The host resolved the config path from whichever session the surface displayed while issuing the command against the requested session. Both now resolve from the same `sessionId`, so a race could not write one session's override and read another's.
- **An unreadable config is reported instead of looking empty.** `readMcpServers` treated every read failure as "file absent"; only `ENOENT` does now, so a permission error surfaces as a warning rather than as a workspace with no MCP servers.
- **A silent project entry no longer re-enables a disabled definition.** Pi's merge keeps the lower layer's flag when an entry is present but carries no `disabled`/`enabled` key, and the panel now matches that: only an explicit key overrides.
- **The switch waits for branch switching.** Toggling while a session-tree navigation is in progress was not guarded, so two extension commands could be in flight at once.
- **The switch is released by the reply that reflects it.** Any refresh used to unlock the control, so a read still in flight could unlock it while the write was still running.

### Changed

- **The MCP panel scrolls instead of running off the bottom of the sidebar**, and the switch's hit target is now 24×24 while the visible track stays 20×12 — drawn on a pseudo-element, so it can no longer be lost to the generic menu-button background.

## [1.1.5] - 2026-09-21

### Fixed

- The MCP switch renders again. The rules added in 1.1.4 were written as `.session-menu .mcp-panel …`,
  which describes `.mcp-panel` as a *descendant* of `.session-menu` — but both classes sit on the same
  element, so none of them matched. The switch fell back to the generic menu-button rule
  (`background: transparent`) and the row fell back to `display: flex`, leaving no switch in either
  state. The panel's rules now use the same-element form `.session-menu.mcp-panel …`, and the layout
  and both switch states have been verified against the built stylesheet in a browser.

## [1.1.4] - 2026-09-21

### Fixed

- The MCP panel's switch now survives being switched off. The generic `.session-menu button` rule
  sets `background: transparent` at a higher specificity than the switch's own rule, so turning a
  server off left the control invisible — the switch could be used once and then never found again.
  The off state is now an opaque track, the row's dimming no longer reaches the switch, and the
  switch's own dimensions outrank the generic menu buttons.
- A switch no longer fails silently when the session cannot accept a command. The control stays
  clickable and Pi's own guard answers with a visible toast naming the reason; previously the
  control was disabled and the reason only appeared as a tooltip.

## [1.1.3] - 2026-09-21

### Added

- **MCP server panel in the session header.** A `$(server)` button lists every MCP server the session can see, read from the same files Pi itself reads: the user layer (`~/.pi/agent/mcp.json`), the per-workspace override (`<cwd>/.pi/mcp.json`) and the adapter's tool-catalog cache (`~/.pi/agent/mcp-cache.json`). Each row shows where the server was defined and whether it is off, and expands to the resolved command and a searchable list of the tools in its cached catalog. A switch turns a server off **for that workspace only**, by running Pi's own `/mcp enable|disable` — the adapter rewrites just the override file, never the server definition or its credentials, and the panel re-reads the file afterwards so the row reflects what was actually written. Because Pi applies the override when it starts, the panel says the change lands on the next session start instead of offering the `/reload` its TUI would. It reports **catalog** state, not connection state: Pi exposes live connections only inside its own TUI, so the panel says whether a catalog is cached and how fresh it is rather than implying a health check.

## [1.1.2] - 2026-09-21

### Added

- **Pi CLI update check.** Pi only looks for its own updates from its interactive TUI, so a Pi driven over RPC — which is how this extension runs it — never reports a release. The extension now probes `pi --version`, compares it against `pi.dev/api/latest-version`, and offers **Update / Later / Skip This Version**, with a `$(cloud-download)` status bar entry that stays until the update is taken or the version is skipped. Updating runs `pi update`, so install-method detection, the Windows native-dependency quarantine and managed installations stay with the CLI. Suppressed by `PI_OFFLINE` and `PI_SKIP_VERSION_CHECK`; new setting `piAgent.updates.check`; new commands **Check for Pi CLI Update** and **Update Pi CLI**.

### Fixed

- The update check no longer stamps its once-a-day interval when the request never completed, and a stamp written by an older build no longer silences the check for that build's whole window.
- Update-check diagnostics log at `info`; at the default level the `debug` lines were discarded, so the output channel could not confirm what the check had done.

## [1.1.1] - 2026-09-21

### Fixed

- A pending release stays discoverable after its notification is dismissed: the status bar entry persists until the update is taken or the version is skipped.
- A failed check no longer suppresses the next attempt for a day.

## [1.1.0] - 2026-09-21

### Added

- Detect a newer Pi CLI release and update it from the notification.

## [1.0.28] - 2026-09-21

### Changed

- Inline code is a chip: soft tinted fill, no border, `--radius-sm`, and it may wrap. The previous `white-space: nowrap` meant a single long path could not break and ran out of the bubble.

## [1.0.27] - 2026-09-21

### Fixed

- `h5` and `h6` headings hold body size and step the weight down (500 / 400) instead of falling back to the browser's own defaults, which rendered them smaller than body copy with oversized margins.

## [1.0.26] - 2026-09-21

### Changed

- Remove the per-block Wrap toggle; the wrapping default still follows the fence language.
- Untagged fences and indented code blocks are labelled `txt`, so the Copy action always sits in the header.

## [1.0.25] - 2026-09-21

### Changed

- Code blocks follow `--vscode-editor-font-size`, a notch below it.

## [1.0.24] - 2026-09-21

### Changed

- Reading rhythm: line-height 1.5 → 1.7, paragraph gap .6em → .85em, and more room around and inside code blocks.

## [1.0.23] - 2026-09-21

### Fixed

- Fences carry a real header now: the language label had rules but nothing ever rendered the element, and the hover actions were absolutely positioned over the first line of code.

## [1.0.22] - 2026-09-21

### Fixed

- Panels, overlays and the user bubble no longer collapse into the page background, and the warm-black literals that made the user bubble, code actions and the table bar nearly black on light themes are gone.

## [1.0.21] - 2026-09-21

### Changed

- Collapse the theme layer onto a single token source: `vscode-theme.css` removed, 33 duplicated custom properties eliminated. No visual change.

## [1.0.20] - 2026-09-21

### Added

- Composer prompt history: **↑ / ↓** recalls previous inputs (bash/Copilot-style), per session.

## [1.0.19] - 2026-09-21

### Changed

- Remove redundant Steer/Queue buttons from the session header; keep the composer ⚡ send-mode control only.

## [1.0.18] - 2026-09-20

### Added

- Conversation header **Steer / Queue** toggle for `piAgent.composer.streamingBehavior` (writes global VS Code setting).

## [1.0.17] - 2026-09-20

### Changed

- Default `piAgent.composer.streamingBehavior` is now **steer** (插队/转向) instead of followUp/Queue.

## [1.0.16] - 2026-09-20

### Changed

- Lazy SessionRuntime: do not instantiate every persisted session on activation; create when opened/started.
- Skip boot-time git worktree reconcile + bulk title repair; welcome catalog uses readdir of the current workspace session dir only (no rg).
- Cache Material icon data-URIs; history deferred until session starts.

## [1.0.15] - 2026-09-20

### Fixed

- Session catalog no longer ripgreps the entire `~/.pi/agent/sessions` tree (only the current workspace folder).
- Debounce editor selection → context-chip updates.
- Raise welcome catalog scan throttle to 30s.

## [1.0.14] - 2026-09-19

### Fixed

- Welcome skills/extensions ride on presentation snapshot (registry cache) so the top-bar list cannot stay empty when a webview message is dropped.

## [1.0.13] - 2026-09-19

### Fixed

- Welcome skills list: follow directory symlinks (`~/.agents/skills/ego-browser`) and merge `~/.agents/.skill-lock.json` names.

## [1.0.12] - 2026-09-19

### Changed

- Welcome top bar: left **version / extensions / skills**, right **settings**.
- Session `…` menu slimmed: proxy, diagnostics, refresh-commands moved to welcome settings.

## [1.0.11] - 2026-09-19

### Fixed

- Opening a session no longer flashes the welcome/π empty UI: pending open shows a short loading state.
- Removed legacy conversation empty watermark (π + PI CODING AGENT); simple empty/loading text instead.

## [1.0.10] - 2026-09-19

### Fixed

- Welcome session `…` menu closes on **Esc** or click outside (no need to toggle `…` again).
- Dismissed rename input no longer commits on blur.

## [1.0.9] - 2026-09-19

### Added

- Welcome session row `…` menu: **重命名会话** / **删除会话**.
- Catalog rename appends Pi `session_info` to the JSONL; delete removes the session file (and closes a live runtime if open).

## [1.0.8] - 2026-09-19

### Changed

- Welcome history list shows **only sessions for the current VS Code folder** (e.g. vscode_log), not all projects under ~/.pi/agent.
- Path filter + workspace catalog fallback so the list still fills when git worktree discovery is empty.

## [1.0.7] - 2026-09-19

### Fixed

- Welcome session list rendered empty because Svelte `$derived(() => …)` stored a function, not an array. Use `$derived.by`.
- Refresh Pi catalog sessions when the sidebar attaches / registry changes.

## [1.0.6] - 2026-09-19

### Changed

- Welcome session list includes recent Pi sessions from all workspaces under ~/.pi/agent (like a global history), not only the current folder.

## [1.0.5] - 2026-09-19

### Fixed

- Welcome session list now includes on-disk Pi sessions (`~/.pi/agent`) for the workspace, not only live runtimes.
- Open a historical session directly from the welcome list.

## [1.0.4] - 2026-09-19

### Fixed

- Welcome view receives the session list from the sidebar presentation store.

## [1.0.3] - 2026-09-19

### Changed

- Redesign empty/welcome view: large Pi logo, session list (collapse after 5 with 更多), composer strip at bottom.

## [1.0.2] - 2026-09-19

### Changed

- Scale the Pi brand mark to about 75% of the rounded icon tile.

## [1.0.1] - 2026-09-19

### Changed

- Enlarge the Pi brand mark in the marketplace icon and Activity Bar tile so it reads clearly at small sizes.

## [1.0.0] - 2026-09-19

### Changed

- **Rebrand** Frost UI / FrostPi → **Pi Coding Agent** (sidebar label: **Pi**).
- Extension ID: `yesho.frostui` → **`yesho.pi-coding-agent`**.
- Settings prefix: `frostui.*` → **`piAgent.*`**.
- Commands and views: `frostui.*` → **`piAgent.*`**; command titles now use **Pi Coding Agent:**.
- Marketplace and gallery icon aligned with the official **Pi** brand mark.
- GitHub home moved to [YeSho-cpp/pi-coding-agent](https://github.com/YeSho-cpp/pi-coding-agent); README documents AGPL-3.0 fork lineage from FrostPi.

### Added (recent UI, still in this tree)

- Editor context chip active/inactive states; Esc / × detach; Clear wipes all chips.
- Material Icon Theme icons in QuickPick/chips when that extension is installed.
- Composer shell shortcuts `!` / `!!`, context ring, permission bar.

## [Unreleased]

## [0.14.3] - 2026-09-16

### Added

- Highlight `diff` and `patch` fenced Markdown code blocks with theme-aware full-line additions and removals, plus changed-substring emphasis for similar replacement lines; edit-tool change previews use the same presentation.
- Toggle soft wrapping independently on each fenced Markdown code block while preserving the default wrapped behavior for prose-like languages.

### Changed

- Present an expanded tool call as one section at a time — Changes, Input, or Output — behind a single-row switcher that also carries its file action, and open the card on the section that explains the outcome: the diff for a successful change, the written content for a successful `write` call, the result otherwise. The section is fixed when the card is first expanded, so a tool that streams in its diff or result cannot move the reader.
- Narrow the left inset reserved by reasoning and tool cards, and align an expanded body with the row's leading icon instead of its title text.

## [0.14.2] - 2026-09-11

### Added

- Show significant Pi prompt-cache misses as warning notices in live and restored conversations when Pi's `showCacheMissNotices` setting is enabled.

### Changed

- Honor Pi's global and project settings, project trust, and `PI_CODING_AGENT_DIR` when resolving model scope and discovering existing sessions.

## [0.14.1] - 2026-09-11

### Added

- Open file links whose path does not resolve — a bare filename or a stale path — by jumping to the best fd workspace match with the referenced line and column applied; the original error remains when nothing plausible matches.
- Show each Pi tool result's provided diff inside its expanded activity card, including restored history, with themed additions and removals that cover the full horizontally scrollable width.
- Support rendering Markdown images in conversations.

## [0.14.0] - 2026-09-05

### Added

- Show a compact timestamp in the hover action rows of user prompts and assistant responses: time only for today, a locale "yesterday" marker for the previous day, and the date (plus year) for older messages. Streaming responses and malformed timestamps render no label.
- Annotate finalized assistant responses in a temporary review workspace, collect source-linked notes, and insert the resulting annotation block before the existing Composer draft without sending it automatically.

### Fixed

- Render midnight on the running-turn timing bar as 00:xx instead of 24:xx in locales where the previous 24-hour formatting produced that.

## [0.13.2] - 2026-08-29
### Added

- Add a hover Copy button to fenced code blocks that copies the block's raw code to the clipboard.
- Add a "New session with arguments…" launcher variant that prompts for extra Pi CLI arguments and appends them to that launch as-is; they are not validated, logged, or persisted, survive session restarts, and are dropped after a window reload.

### Changed

- Wrap prose-like code fences (plain text, Markdown, TeX) by default so long lines stay readable; other code blocks keep horizontal scrolling.
- Rework the session launcher menu: "New session" now creates a session immediately, and an expandable variant section with "New temporary session" replaces the one-shot Temporary mode checkbox.
- Drop the standalone response streaming spinner; streaming progress is already conveyed by growing text, the thinking pulse, and the tool status dot.
- Always play UI animations on systems reporting reduced motion; the previous suppression only froze small fades and pulses into misleading static states.

### Fixed

- Fix the tool-call "in progress" indicator freezing after one turn on systems reporting reduced motion: the rotating arc is now a small breathing status dot.
- Stop tool calls from failed agent attempts from keeping an endless "in progress" indicator; they now show as cancelled while Pi retries.

## [0.13.1] - 2026-08-25

### Added

- Show the active Agent turn's start time and live elapsed duration while streaming; settled turns keep their total duration in the collapsed work trace.

### Fixed

- Keep Session Tab Webviews alive while hidden so returning to a conversation no longer briefly shows the workspace onboarding screen.

## [0.13.0] - 2026-08-24

### Added

- Support opening any Session in an editor tab and keeping several conversations visible side by side, with the sidebar remaining the single place to manage them.

### Changed

- Rework the single Webview bridge into per-presentation connections owned by a session coordinator, so each Session Tab projects its own conversation independently.

## [0.12.0] - 2026-08-23

### Changed

- Present the extension as **Pi VS Code UI — FrostPi**, migrate the canonical repository to `frostime/pi-vscode-ui`, and refresh the Marketplace and Activity Bar branding while preserving the `frostime.frostpi` extension identity and `frostpi.*` settings.

## [0.11.4] - 2026-08-20

### Fixed

- Keep the selected `@` workspace and `/` command completion visible when results refresh, and avoid restarting completion for equivalent session updates.
- Place the cursor after the closing backtick when accepting a directory completion.
- Keep the expanded Composer open across session-state updates and collapse it only when switching sessions or explicitly minimizing it.

## [0.11.3] - 2026-08-17

### Fixed

- Prevent stats and other session-state refreshes from being counted as new conversation updates.

## [0.11.2] - 2026-08-16

### Fixed

- Keep long Pi extension confirmation messages in a scrollable card while leaving the No and Yes actions visible and reachable.

## [0.11.1] - 2026-08-15

### Added

- Choose Steer or Queue for each prompt submitted while Pi is streaming, with per-session delivery memory, dedicated shortcuts, and visible pending states for both queues.

## [0.11.0] - 2026-08-10

### Added

- Support Pi 0.84 assistant streaming events, rendering text, thinking, and tool-call arguments as they arrive.
- Keep each streamed tool call as one activity while it moves from argument preparation to execution and persisted result.

### Fixed

- Reconcile live streamed assistant messages with final and persisted history without duplicating content or allowing late updates to overwrite the final response.

## [0.10.4] - 2026-08-08

### Added

- Mirror Pi's `--models`/`enabledModels` model scope in the picker with a read-only default `Scoped` view and an `All`-models toggle.

### Changed

- Improve model picker scope spacing and make the provider control default to collapsing expanded providers.

### Fixed

- Stop unresolved tool cards from remaining or returning to a running state after history restoration or session termination; preserve partial output and indicate that the final tool result was not recorded.
- Prevent invalid project `enabledModels` values from falling through to global scope, resolve relative `PI_CODING_AGENT_DIR` paths from the session directory, and keep picker scope labels synchronized when scoped models disappear.

## [0.10.3] - 2026-08-06

### Added

- Add a Temporary mode launcher switch that creates ephemeral Pi conversations started with `--no-session`: Pi writes no session file, FrostPi persists no record, and the conversation is gone when VS Code closes. Temporary sessions show a badge, cannot be restarted or forked, and closing one that contains a prompt asks for confirmation.
- Show the prompt-cache hit rate for the latest assistant response in the session usage panel.

### Fixed

- Show a warning, rather than a failed command, when a Pi extension command has not confirmed completion before FrostPi's prompt-response deadline; clarify that Pi may still be waiting for input or finish later.
- Clear the cache hit rate when the latest assistant response does not provide cache usage data instead of retaining an older value.

### Changed

- Expand slash-command completion to render up to 100 options and raise workspace `@` file candidates to 32, making larger skill and file lists easier to browse.
- Reorganize the context and session usage panel into compact, grouped sections with clearer hierarchy and more readable values.

## [0.10.2] - 2026-08-03

### Changed

- Optimize Resume discovery with ripgrep when available, recovering titles from `session_info` records anywhere in a Pi session file while retaining bounded metadata fallback.
- File path completion now inserts relative paths as Markdown code spans (`` `path` `` / `` `path:start-end` ``) instead of `@`-prefixed mentions; `@` remains only as the completion trigger. The built-in `Selection`/`CurrentFile` rows and the editor context commands use the same format. Paths with whitespace stay inside one code span.

### Fixed

- Keep a Pi request and its automatic retries in one conversation turn, preserve failed attempts in the expandable work trace, and prevent the final response from appearing twice during history reconciliation or reload.

## [0.10.1] - 2026-07-28

### Changed

- REFACTOR: Reorganize source ownership by feature without user-visible behavior changes. Session catalog data and picker UI split into separate modules; proxy and executable configuration move into their owning `network`/`configuration` modules; proxy types and defaults consolidate in one place. Commands, settings, session behavior, and the proxy workflow are unchanged. Documentation contracts move into `docs/architecture/overview.md` and the nearest module `*.SPEC.md` files.

## [0.10.0] - 2026-07-27

### Added

- Copy the active Pi session file's absolute path from Session actions for use with Pi's terminal `--session` option.
- Show a native Windows notification when an agent turn completes, a session fails, or FrostPi waits for user input while the VS Code window is unfocused or minimized. Disabled by default; enable with `frostpi.notifications.experimental.enabled`. FrostPi reuses the system-registered PowerShell AUMID by now, only windows is supported now.
- Render Pi branch summaries and every displayable custom message, including text and images, at their persisted positions on the selected session path.

### Changed

- REFACTOR: Rebuild conversation history from Pi's complete session-entry tree and active leaf instead of its compaction-aware model context. The Extension Host now supplies one authoritative order for turns, tool activity, branch controls, summaries, compaction boundaries, and custom messages.

### Fixed

- Keep pre-compaction history scrollable after resume or reload, and preserve live turn identity and order as optimistic and queued prompts reconcile with persisted entries without matching text or timestamps.

## [0.9.0] - 2026-07-25

### Added

- Add an optional FrostPi-bundled Pi `question` tool (off by default via `frostpi.questionTool.enabled`) that renders clarification prompts inside the Webview and returns structured answers through the standard Pi Extension UI response. The bundled extension is injected only into newly started or restarted Pi processes; project/global `question` registrations keep Pi's load-order priority. Document that third-party question extensions can inspect `PI_INSIDE_FROSTPI` to skip their own registration when users prefer FrostPi's bundled tool.
- Inject `PI_INSIDE_FROSTPI` and `PI_INSIDE_FROSTPI_VERSION` environment variables into every Pi child process so Pi extensions can detect they are running under FrostPi.

### Changed

- Extract shared content max-width and composer editor size constants into CSS variables.
- Densify the Question tool panel (header, tabs, options, review rows, and action bar) and limit its expanded height so more conversation remains visible while answering; custom-answer and overall-note textareas now start at a single line and can still be resized vertically.
- Collapse the work trace of settled turns that ended abnormally: aborted turns now use a "Stopped" header and error turns use a "Failed" header (previously stayed fully expanded). Also fold turns that were interrupted mid-tool or before the assistant produced a final response; in that case the last activity is treated as the visible outcome and the break label is "Last step". The running turn remains flat.

### Fixed

- Keep the composer width constrained when expanded so it grows upward instead of stretching to full viewport width.

## [0.8.0] - 2026-07-24

### Added

- Branch a conversation from any completed user message with **Branch here**, which edits and resubmits the prompt in the same Pi session and FrostPi session file.
- Switch existing branches through a grouped VS Code QuickPick that shows current/other paths, message count, last update, and a bounded ending preview.
- Represent branch points as centered timeline milestones in the conversation view.
- Show Pi session-tree adapter availability in the Session actions menu; activating it performs a fresh capability probe.
- Package the private session-tree Pi extension as `dist/pi-extensions/session-tree.js` and inject it per Runtime with an isolated token and temporary result directory.
- Constrain Markdown inline-code file links to known text extensions so unrelated code tokens are not treated as file references.

### Changed

- Keep **Fork** as a distinct workflow that creates an independent FrostPi/Pi session while reusing the same composer seed extraction.

### Fixed

- Refresh context and session stats during active turns instead of only when a turn settles.

## [0.7.2] - 2026-07-24

### Added

- Open Markdown file links and exact inline-code file references in VS Code, including line, column, and line-range navigation resolved from the active session working directory.

### Changed

- Keep plain-text filenames as text instead of automatically rendering them as links.

## [0.7.1] - 2026-07-23

### Added

- Follow VS Code Chat `fontFamily`, `fontSize`, `editor.fontFamily`, and `editor.fontSize` settings for conversation messages and the composer.

### Changed

- Make composer `Tab` and `Shift+Tab` indent and outdent by two spaces, and continue simple `-` and `*` Markdown lists when pressing `Enter`.

## [0.7.0] - 2026-07-22

### Added

- Run Pi sessions in existing same-repository Git worktrees from one VS Code window. New offers a worktree picker when more than one is available; Resume discovers sessions across those worktrees. FrostPi does not create, delete, or manage worktrees.

### Changed

- Mark sessions outside the open workspace folders with a compact directory capsule on the status line.
- In Resume, list linked-worktree groups before the current workspace, ordered by recent activity, and use a branch icon on worktree rows.

### Fixed

- Show Pi provider and authentication errors in live and restored conversations when the failed assistant message contains no response text.
- Keep user-message code blocks inside the Webview while preserving horizontal scrolling within the code block.

## [0.6.2] - 2026-07-21

### Added

- Complete workspace files and directories through `@` using bounded, query-driven `fd` searches; selecting a directory continues completion within it.

### Changed

- Replace the cached 50,000-path mention catalog with cancellable per-query searches that respect ignore files, VS Code excludes, and configurable symlink handling.

### Fixed

- Keep file completion available with fd versions older than 10 while disabling unsupported directory rows, warn once about upgrading, and stop searches that exceed seven seconds.

## [0.6.1] - 2026-07-21

### Changed

- Let `Tab` accept the highlighted `/` and `@` completion option in the composer.
- Move Extension UI dismiss from a bottom Cancel button to a top-right close control on `select`, `input`, and `editor` cards.

### Fixed

- Keep the open-session dropdown order stable while multiple sessions stream; stop re-sorting by high-frequency view updates, and pick the most recently opened remaining session when the active one closes.
- Keep turn traces visible while Pi continues through tool iterations; collapse them only after the agent run settles, with the full turn duration.
- Honor Pi extension `set_editor_text` by replacing the session composer draft instead of appending through the selection-insert path.
- Keep composer text filled by extension commands such as `/input-file` after submit: clear the draft on send, and do not clear it again when `promptResult` succeeds.

## [0.6.0] - 2026-07-20

### Added

- Add a local `/editor` command that opens the composer draft in a temporary markdown tab and writes the saved buffer back when the tab closes.
- Add a composer expand control that fills the FrostPi panel for long drafts; Escape or the same control restores the normal layout.
- Collapse completed-turn tool, reasoning, and interim replies into one "Worked" summary above the final reply, with a labeled Reply break (`frostpi.conversation.collapseTurnTrace`, default on).

### Changed

- Move single-owner Webview styles into component-scoped Svelte stylesheets, and split remaining global CSS into `tokens`, `sessions`, `composer`, and `pickers` sheets for clearer ownership.

## [0.5.0] - 2026-07-20

### Added

- Render KaTeX math (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`) and complete Mermaid fences in conversation messages. Incomplete Mermaid fences stay as source text while streaming.
- Copy the original Markdown text from user messages and individual assistant responses.
- Fork a conversation from any completed user message using its exact Pi session entry. FrostPi keeps the original session and Composer draft, opens a temporary named fork, and restores the selected text and images for editing before submission.

### Fixed

- Keep ModelPicker and Thinking Level menus compact and anchored within narrow VS Code sidebars, and keep the current model visible when opening ModelPicker.
- Keep the composer within the available Webview width when multiple images are pasted; compact attachment cards now keep filenames, sizes, and remove actions visible.

## [0.4.2] - 2026-07-19

### Fixed

- Prevent the model picker from auto-scrolling back to the current model when expanding or collapsing other provider groups; the initial scroll now only happens on first open.

## [0.4.1] - 2026-07-18

### Changed

- Custom proxy now uses one endpoint in Settings and the guided wizard. `host:port` or `http(s)://…` covers both HTTP and HTTPS traffic; `socks5://…` sets the SOCKS proxy. Older split `http` / `https` / `all` values are still read when the new endpoint is empty.

### Fixed

- Extension slash commands with arguments (for example `/toggle-web-proxy status`) run instead of being sent to the model when the separator after the command is a special space such as a non-breaking space.
- Resume discovers sessions when Pi `sessionDir` is a workspace-relative path such as `.pi/sessions`.
- Early auto-generated session titles stay visible after long follow-up turns; later renames still win.
- The model picker opens on the current model and keeps that row in view when space allows.

## [0.4.0] - 2026-07-18

### Added

- Show an ephemeral "Compacting context" status while `/compact` runs.
- Show follow-up prompts accepted during an active run as temporary "Queued" bubbles, then promote them into the conversation when Pi accepts them. Clear the queue on abort, stop, or process failure.
- Add `@Selection` and `@CurrentFile` as top mention completion items that insert path/line references only.

### Changed

- Open FrostPi on the onboarding home when no session is selected instead of auto-creating a new session.
- Remove the composer Add Context (+) menu; use `@` mentions for editor path/line references.
- Insert editor selection as `@path:start-end` without embedding selected code.
- Tighten the context usage hover card layout and labels.
- Keep a single root `CHANGELOG.md`; packaging copies it into the extension VSIX.
- License the product as AGPL-3.0-only and mark the VS Code extension package as publishable.
- Simplify proxy setup: accept bare `host:port`, default local loopback in `NO_PROXY`, and apply a single HTTP proxy to HTTPS when HTTPS is unset.

### Fixed

- Extension slash commands with arguments complete cleanly without waiting for a model turn.
- Keep `/` and `@` completion selection in view by scrolling the option list.
- Accept bare `host:port` values in the guided proxy wizard, matching Settings.

## [0.3.0] - 2026-07-17

### Added

- Add a compact, hideable session bar with session switching, closing, background activity, and required-input indicators.
- Add explicit loading for large or previously failed conversation histories.
- Add Pi-compatible `/compact [instructions]` handling with expandable compaction records in the conversation timeline.

### Changed

- Keep running sessions active in the background when creating, resuming, or selecting another session.
- Serialize Pi process startup and conversation-history loading to limit Extension Host resource spikes, and defer automatic loading for histories larger than 8 MiB.
- Treat unused new sessions as temporary until they accept a prompt or are renamed.
- Consolidate session actions in the Webview instead of duplicating them in the VS Code View title menu.

### Fixed

- Preserve Pi events received while prior conversation history is being loaded and replaced.
- Preserve the selected Pi session file while a resumed session waits to start.
- Keep the composer anchored to the bottom when the session bar is hidden.
- Correct code-block horizontal banding by preventing double translucent background stacking in `pre > code`.
- Correct composer text flush against the edge by reclaiming padding control from the VS Code Webview default reset.
- Correct CI failure in the `Verify VSIX` job by adding the missing `pnpm build` step.

## [0.2.2] - 2026-07-17

### Changed

- Display Pi extension notifications as severity-aware, multiline notices in the owning session conversation instead of transient Webview toasts.
- Present tool input arguments as compact inline values or readable blocks, and increase composer spacing.

### Fixed

- Preserve the first-observed order of notices within active turns so retries and extension messages appear between the surrounding thinking, tool, and response activity.
- Restore the context-usage detail card on hover by preventing metrics-row clipping and removing conflicting click toggling.

## [0.2.1] - 2026-07-17

### Added

- Add turn-based streaming conversation projection, pause-aware output following, and compact reasoning, tool, and response activity views.
- Add a CodeMirror composer with slash-command highlighting, text-only `@file` completion, and workspace file indexing.
- Add compact model and thinking-level pickers, detailed context usage, and process-start proxy modes with guided configuration.

### Changed

- Use incremental Webview bridge updates with explicit compatibility validation.
- Remove hover-driven model-row reflow and normalize model, thinking-level, and command typography.

### Fixed

- Correct `@file` completion activation and expose no-result and search-error states.
- Add a Webview-safe ID fallback for environments without `crypto.randomUUID`.
- Correct CodeMirror height, scrolling, focus-border, and hidden live-region behavior.
- Correct provider collapse and expansion state, including global expand and collapse controls.

## [0.1.1] - 2026-07-16

### Added

- Add model-aware thinking-level options and a dedicated selector.
- Add existing-session discovery, resume selection, `/resume` completion, and direct JSONL browsing.

### Changed

- Rework the header, conversation, composer, menus, and popovers for narrow sidebars.
- Consolidate editor selection and current-file actions into the Add Context menu.

### Fixed

- Correct Codicon font asset resolution inside VS Code Webviews.
- Strip ANSI terminal escape sequences from extension status, widget, title, and notification text.
- Avoid using generated Pi session filenames as FrostPi titles unless Pi or the user supplies a name.

## [0.1.0] - 2026-07-16

### Added

- Add the Pi RPC subprocess client with strict JSONL framing and failure recovery.
- Add the multi-session VS Code interface with restoration, streaming conversation, tool activity, images, models, thinking levels, commands, and extension UI.
- Add editor context capture, file navigation, Git-base diffs, diagnostics export, CSP, and trusted-workspace constraints.
- Add production builds, tests, VSIX verification, release scripts, and maintenance documentation.

[Unreleased]: https://github.com/frostime/pi-vscode-ui/compare/v0.14.3...HEAD
[0.14.3]: https://github.com/frostime/pi-vscode-ui/compare/v0.14.2...v0.14.3
[0.14.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.14.1...v0.14.2
[0.14.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.14.0...v0.14.1
[0.13.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.13.1...v0.13.2
[0.13.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.13.0...v0.13.1
[0.13.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.12.0...v0.13.0
[0.12.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.11.4...v0.12.0
[0.11.4]: https://github.com/frostime/pi-vscode-ui/compare/v0.11.3...v0.11.4
[0.11.3]: https://github.com/frostime/pi-vscode-ui/compare/v0.11.2...v0.11.3
[0.11.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.11.1...v0.11.2
[0.11.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.10.4...v0.11.0
[0.10.4]: https://github.com/frostime/pi-vscode-ui/compare/v0.10.3...v0.10.4
[0.10.3]: https://github.com/frostime/pi-vscode-ui/compare/v0.10.2...v0.10.3
[0.10.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.10.1...v0.10.2
[0.10.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.10.0...v0.10.1
[0.10.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.9.0...v0.10.0
[0.7.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.7.1...v0.7.2
[0.7.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.7.0...v0.7.1
[0.7.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.6.2...v0.7.0
[0.6.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.6.1...v0.6.2
[0.6.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.4.2...v0.5.0
[0.4.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/frostime/pi-vscode-ui/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/frostime/pi-vscode-ui/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/frostime/pi-vscode-ui/compare/v0.1.1...v0.2.1
[0.1.1]: https://github.com/frostime/pi-vscode-ui/compare/10ca43a728ae697fe5b6fbfbf1bb40b607e5edcb...v0.1.1
[0.1.0]: https://github.com/frostime/pi-vscode-ui/commit/10ca43a728ae697fe5b6fbfbf1bb40b607e5edcb

