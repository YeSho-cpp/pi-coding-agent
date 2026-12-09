<script lang="ts">
  import type {
    CatalogSessionSummaryView,
    SessionSummaryView,
    SessionViewModel,
    WorkspaceFolderView,
  } from "$shared/model/sessionViewModel";
  import { onDestroy, onMount } from "svelte";

  import { patchWebviewState, postToHost, readWebviewState } from "../bridge/vscodeBridge";
  import { draftForHost } from "../features/composer/composerDraftSync";
  import OnboardingView from "../features/onboarding/OnboardingView.svelte";
  import ExternalizedSessionView from "../features/sessions/ExternalizedSessionView.svelte";
  import SessionHeader from "../features/sessions/SessionHeader.svelte";
  import SessionSidebar from "../features/sessions/SessionSidebar.svelte";
  import SessionInteraction from "./SessionInteraction.svelte";

  const SIDEBAR_WIDE_THRESHOLD = 640;
  const SIDEBAR_MIN_WIDTH = 180;
  const SIDEBAR_MAX_WIDTH = 360;
  const SIDEBAR_DEFAULT_WIDTH = 220;

  function clampWidth(value: number): number {
    return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, Math.round(value)));
  }

  let {
    sessions,
    session,
    externalized,
    draftAuthority,
    catalogSessions = [],
    workspaceFolders = [],
  }: {
    sessions: SessionSummaryView[];
    session: SessionViewModel;
    externalized: boolean;
    draftAuthority: "webview" | "host";
    catalogSessions?: CatalogSessionSummaryView[];
    workspaceFolders?: WorkspaceFolderView[];
  } = $props();

  const saved = readWebviewState();
  let wideOpen = $state<boolean>(typeof saved.sidebarOpenWide === "boolean" ? saved.sidebarOpenWide : true);
  let drawerOpen = $state(false);
  let sidebarWidth = $state<number>(
    typeof saved.sidebarWidth === "number" && Number.isFinite(saved.sidebarWidth)
      ? clampWidth(saved.sidebarWidth)
      : SIDEBAR_DEFAULT_WIDTH,
  );
  let containerWidth = $state(0);
  let resizing = $state(false);

  let shellEl = $state<HTMLDivElement | null>(null);
  let resizeObserver: ResizeObserver | null = null;
  let dragPointerId: number | null = null;
  let dragStartX = 0;
  let dragStartWidth = SIDEBAR_DEFAULT_WIDTH;

  const isWide = $derived(containerWidth >= SIDEBAR_WIDE_THRESHOLD);
  const sidebarOpen = $derived(isWide ? wideOpen : drawerOpen);

  $effect(() => {
    if (isWide && drawerOpen) drawerOpen = false;
  });

  onMount(() => {
    if (!shellEl) return;
    containerWidth = shellEl.clientWidth;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) containerWidth = entry.contentRect.width;
      });
      resizeObserver.observe(shellEl);
    }
  });

  onDestroy(() => {
    resizeObserver?.disconnect();
  });

  function toggleSidebar(): void {
    if (isWide) {
      wideOpen = !wideOpen;
      patchWebviewState({ sidebarOpenWide: wideOpen });
    } else {
      drawerOpen = !drawerOpen;
    }
  }

  function closeDrawer(): void {
    if (drawerOpen) drawerOpen = false;
  }

  function onResizePointerDown(event: PointerEvent): void {
    if (!isWide) return;
    dragPointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartWidth = sidebarWidth;
    resizing = true;
    try {
      (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    } catch { /* pointer capture unsupported in tests */ }
    event.preventDefault();
  }

  function onResizePointerMove(event: PointerEvent): void {
    if (dragPointerId !== event.pointerId) return;
    sidebarWidth = clampWidth(dragStartWidth + (event.clientX - dragStartX));
  }

  function onResizePointerEnd(event: PointerEvent): void {
    if (dragPointerId !== event.pointerId) return;
    dragPointerId = null;
    resizing = false;
    try {
      (event.currentTarget as HTMLElement).releasePointerCapture(event.pointerId);
    } catch { /* ignore */ }
    patchWebviewState({ sidebarWidth });
  }

  function selectSession(sessionId: string): void {
    postToHost({ type: "activateSession", sessionId });
  }

  function openCatalogSession(path: string): void {
    postToHost({ type: "openCatalogSession", path });
  }

  function createSession(cwd?: string): void {
    postToHost(cwd ? { type: "createSession", cwd } : { type: "createSession" });
  }

  function closeSession(sessionId: string): void {
    postToHost({ type: "closeSession", sessionId });
  }

  function externalizeSession(sessionId: string): void {
    postToHost({ type: "openSessionPanel", sessionId, draft: draftForHost(sessionId) });
  }

  function renameSession(sessionId: string, name: string): void {
    postToHost({ type: "renameSession", sessionId, name });
  }

  function renameCatalogSession(path: string, name: string): void {
    postToHost({ type: "renameCatalogSession", path, name });
  }

  function deleteCatalogSession(path: string): void {
    postToHost({ type: "deleteCatalogSession", path });
  }

  function resumeSession(): void {
    postToHost({ type: "resumeSession" });
  }
</script>

<svelte:window onkeydown={(event) => {
  if (event.key === "Escape" && drawerOpen) closeDrawer();
}} />

<div class="workspace-shell" class:resizing bind:this={shellEl}>
  {#if isWide && wideOpen}
    <div
      class="sidebar-pane docked"
      style={`width:${sidebarWidth}px;min-width:${sidebarWidth}px;max-width:${sidebarWidth}px;`}
    >
      <SessionSidebar
        {sessions}
        {catalogSessions}
        {workspaceFolders}
        activeId={session.id}
        onselect={selectSession}
        onopencatalog={openCatalogSession}
        oncreate={createSession}
        onclose={closeSession}
        onexternalize={externalizeSession}
        onrename={renameSession}
        onrenamecatalog={renameCatalogSession}
        ondeletecatalog={deleteCatalogSession}
        onresume={resumeSession}
      />
      <div
        class="sidebar-resize-handle"
        class:active={resizing}
        role="separator"
        aria-orientation="vertical"
        aria-label="调整会话侧栏宽度"
        onpointerdown={onResizePointerDown}
        onpointermove={onResizePointerMove}
        onpointerup={onResizePointerEnd}
        onpointercancel={onResizePointerEnd}
        onlostpointercapture={onResizePointerEnd}
      ></div>
    </div>
  {/if}

  <div class="workspace-main">
    <div class="app-shell">
      <SessionHeader
        {sessions}
        active={session}
        {sidebarOpen}
        ontogglesidebar={toggleSidebar}
      />
      {#if externalized}
        <ExternalizedSessionView {session} />
      {:else if session.status === "failed"}
        <OnboardingView {session} {sessions} {catalogSessions} />
      {:else}
        <SessionInteraction {session} surfaceKind="sidebar" {draftAuthority} />
      {/if}
    </div>
  </div>

  {#if !isWide && drawerOpen}
    <button
      type="button"
      class="sidebar-drawer-backdrop"
      aria-label="关闭会话侧栏"
      onclick={closeDrawer}
    ></button>
    <div class="sidebar-pane drawer">
      <SessionSidebar
        {sessions}
        {catalogSessions}
        {workspaceFolders}
        activeId={session.id}
        onselect={selectSession}
        onopencatalog={openCatalogSession}
        oncreate={createSession}
        onclose={closeSession}
        onexternalize={externalizeSession}
        onrename={renameSession}
        onrenamecatalog={renameCatalogSession}
        ondeletecatalog={deleteCatalogSession}
        onresume={resumeSession}
        onpick={closeDrawer}
      />
    </div>
  {/if}
</div>
