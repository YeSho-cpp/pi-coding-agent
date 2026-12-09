<script lang="ts">
  import type {
    CatalogSessionSummaryView,
    SessionSummaryView,
    WorkspaceFolderView,
  } from "$shared/model/sessionViewModel";

  import { patchWebviewState, readWebviewState } from "../../bridge/vscodeBridge";
  import { buildSidebarProjectGroups, type SidebarProjectGroup, type SidebarSessionItem } from "./sessionSidebarModel";

  let {
    sessions,
    catalogSessions = [],
    workspaceFolders = [],
    activeId,
    onselect,
    onopencatalog,
    oncreate,
    onclose,
    onexternalize,
    onrename,
    onrenamecatalog,
    ondeletecatalog,
    onresume,
    onpick,
  }: {
    sessions: SessionSummaryView[];
    catalogSessions?: CatalogSessionSummaryView[];
    workspaceFolders?: WorkspaceFolderView[];
    activeId: string | null;
    onselect: (sessionId: string) => void;
    onopencatalog: (path: string) => void;
    oncreate: (cwd?: string) => void;
    onclose: (sessionId: string) => void;
    onexternalize: (sessionId: string) => void;
    onrename: (sessionId: string, name: string) => void;
    onrenamecatalog: (path: string, name: string) => void;
    ondeletecatalog: (path: string) => void;
    onresume: () => void;
    onpick?: () => void;
  } = $props();

  const rawCollapsed = readWebviewState().collapsedProjectMap;
  let collapsedOverrides = $state<Record<string, boolean>>(
    rawCollapsed && typeof rawCollapsed === "object"
      ? Object.fromEntries(
          Object.entries(rawCollapsed).filter((entry): entry is [string, boolean] => typeof entry[1] === "boolean"),
        )
      : {},
  );

  let query = $state("");
  let searchInput = $state<HTMLInputElement | null>(null);
  let editingKey = $state<string | null>(null);
  let editDraft = $state("");
  let renameInput = $state<HTMLInputElement | null>(null);

  const groups = $derived(
    buildSidebarProjectGroups({
      sessions,
      catalogSessions,
      workspaceFolders,
      activeSessionId: activeId,
      query,
    }),
  );

  const searching = $derived(query.trim().length > 0);
  const firstNonEmptyKey = $derived(groups.find((group) => group.items.length > 0)?.key ?? groups[0]?.key ?? null);

  $effect(() => {
    if (editingKey) requestAnimationFrame(() => { renameInput?.focus(); renameInput?.select(); });
  });

  function isGroupExpanded(group: SidebarProjectGroup): boolean {
    if (searching) return true;
    const override = collapsedOverrides[group.key];
    if (override !== undefined) return !override;
    if (groups.length <= 1) return true;
    if (group.hasActive) return true;
    if (!activeId && group.key === firstNonEmptyKey) return true;
    return false;
  }

  function toggleGroup(group: SidebarProjectGroup): void {
    const nextCollapsed = isGroupExpanded(group);
    collapsedOverrides = { ...collapsedOverrides, [group.key]: nextCollapsed };
    patchWebviewState({ collapsedProjectMap: collapsedOverrides });
  }

  function pickItem(item: SidebarSessionItem): void {
    if (editingKey === item.key) return;
    if (item.kind === "live") onselect(item.id);
    else onopencatalog(item.path);
    onpick?.();
  }

  function startRename(item: SidebarSessionItem, event: Event): void {
    event.stopPropagation();
    editingKey = item.key;
    editDraft = item.title;
  }

  function commitRename(item: SidebarSessionItem): void {
    if (editingKey !== item.key) return;
    const trimmed = editDraft.trim();
    editingKey = null;
    if (!trimmed || trimmed === item.title) return;
    if (item.kind === "live") onrename(item.id, trimmed);
    else onrenamecatalog(item.path, trimmed);
  }

  function cancelRename(): void {
    editingKey = null;
  }

  function handleCreateInGroup(group: SidebarProjectGroup, event: Event): void {
    event.stopPropagation();
    if (!isGroupExpanded(group)) {
      collapsedOverrides = { ...collapsedOverrides, [group.key]: false };
      patchWebviewState({ collapsedProjectMap: collapsedOverrides });
    }
    oncreate(group.path);
    onpick?.();
  }

  function statusDotClass(item: SidebarSessionItem): string | null {
    if (item.kind !== "live") return null;
    if (item.requiresUserInput) return "attention";
    if (item.status === "running" || item.status === "starting") return "running";
    if (item.status === "failed") return "failed";
    return null;
  }
</script>

<aside class="session-sidebar" aria-label="会话列表">
  <div class="sidebar-search-wrap">
    <span class="codicon codicon-search sidebar-search-icon" aria-hidden="true"></span>
    <input
      bind:this={searchInput}
      bind:value={query}
      type="text"
      class="sidebar-search-input"
      placeholder="搜索会话..."
      aria-label="搜索会话"
      onkeydown={(event) => {
        if (event.key === "Escape" && query) {
          event.preventDefault();
          event.stopPropagation();
          query = "";
        }
      }}
    />
    {#if query}
      <button
        type="button"
        class="sidebar-search-clear"
        aria-label="清空搜索"
        title="清空搜索"
        onclick={() => { query = ""; searchInput?.focus(); }}
      >
        <span class="codicon codicon-close" aria-hidden="true"></span>
      </button>
    {/if}
  </div>

  <div class="sidebar-scroll" role="navigation" aria-label="项目与会话">
    {#if groups.length === 0}
      <div class="sidebar-empty">
        {#if searching}
          没有匹配的会话
        {:else}
          暂无会话
        {/if}
      </div>
    {:else}
      {#each groups as group (group.key)}
        {@const expanded = isGroupExpanded(group)}
        <section class="sidebar-group" data-project-group={group.key}>
          <div class="sidebar-group-head">
            <button
              type="button"
              class="sidebar-group-toggle"
              aria-expanded={expanded}
              title={group.path}
              onclick={() => toggleGroup(group)}
            >
              <span
                class="codicon sidebar-folder-icon"
                class:codicon-folder-opened={expanded}
                class:codicon-folder={!expanded}
                aria-hidden="true"
              ></span>
              <span class="sidebar-group-name">{group.name}</span>
              <span
                class="codicon sidebar-group-chevron"
                class:codicon-chevron-down={expanded}
                class:codicon-chevron-right={!expanded}
                aria-hidden="true"
              ></span>
              {#if !expanded && group.needsAttention}
                <span class="sidebar-dot attention" title="等待处理" aria-label="等待处理"></span>
              {:else if !expanded && group.hasRunning}
                <span class="sidebar-dot running" title="运行中" aria-label="运行中"></span>
              {/if}
            </button>
            <button
              type="button"
              class="sidebar-group-add"
              aria-label={`在 ${group.name} 新建会话`}
              title={`在 ${group.name} 新建会话`}
              onclick={(event) => handleCreateInGroup(group, event)}
            >
              <span class="codicon codicon-add" aria-hidden="true"></span>
            </button>
          </div>

          {#if expanded}
            {#if group.items.length === 0}
              <div class="sidebar-group-empty">暂无会话</div>
            {:else}
              <div class="sidebar-group-items" role="list">
                {#each group.items as item (item.key)}
                  {@const dot = statusDotClass(item)}
                  <div
                    class="sidebar-row"
                    class:active={item.isActive}
                    class:editing={editingKey === item.key}
                    role="listitem"
                    data-session-key={item.key}
                  >
                    {#if editingKey === item.key}
                      <input
                        bind:this={renameInput}
                        bind:value={editDraft}
                        type="text"
                        class="sidebar-rename-input"
                        aria-label="重命名会话"
                        onkeydown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitRename(item);
                          } else if (event.key === "Escape") {
                            event.preventDefault();
                            cancelRename();
                          }
                        }}
                        onblur={() => commitRename(item)}
                      />
                    {:else}
                      <button
                        type="button"
                        class="sidebar-row-select"
                        aria-current={item.isActive ? "page" : undefined}
                        title={item.title}
                        onclick={() => pickItem(item)}
                        ondblclick={(event) => startRename(item, event)}
                      >
                        {#if dot}
                          <span class={`sidebar-dot ${dot}`} aria-hidden="true"></span>
                        {/if}
                        <span class="sidebar-row-title">{item.title}</span>
                        {#if item.kind === "live" && item.isEphemeral}
                          <span class="sidebar-ephemeral">临时</span>
                        {/if}
                      </button>

                      {#if item.ageLabel}
                        <span class="sidebar-row-age" aria-hidden="true">{item.ageLabel}</span>
                      {/if}

                      <span class="sidebar-row-actions">
                        {#if item.kind === "live"}
                          <button
                            type="button"
                            class="sidebar-row-btn"
                            aria-label={`在编辑器标签页打开 ${item.title}`}
                            title="在编辑器标签页打开"
                            onclick={(event) => { event.stopPropagation(); onexternalize(item.id); }}
                          >
                            <span class="codicon codicon-layout" aria-hidden="true"></span>
                          </button>
                          <button
                            type="button"
                            class="sidebar-row-btn"
                            aria-label={`重命名 ${item.title}`}
                            title="重命名"
                            onclick={(event) => startRename(item, event)}
                          >
                            <span class="codicon codicon-edit" aria-hidden="true"></span>
                          </button>
                          <button
                            type="button"
                            class="sidebar-row-btn"
                            aria-label={`关闭 ${item.title}`}
                            title="关闭会话"
                            onclick={(event) => { event.stopPropagation(); onclose(item.id); }}
                          >
                            <span class="codicon codicon-close" aria-hidden="true"></span>
                          </button>
                        {:else}
                          <button
                            type="button"
                            class="sidebar-row-btn"
                            aria-label={`重命名 ${item.title}`}
                            title="重命名"
                            onclick={(event) => startRename(item, event)}
                          >
                            <span class="codicon codicon-edit" aria-hidden="true"></span>
                          </button>
                          <button
                            type="button"
                            class="sidebar-row-btn danger"
                            aria-label={`删除 ${item.title}`}
                            title="删除会话"
                            onclick={(event) => { event.stopPropagation(); ondeletecatalog(item.path); }}
                          >
                            <span class="codicon codicon-trash" aria-hidden="true"></span>
                          </button>
                        {/if}
                      </span>
                    {/if}
                  </div>
                {/each}
              </div>
            {/if}
          {/if}
        </section>
      {/each}
    {/if}
  </div>

  <div class="sidebar-footer">
    <button
      type="button"
      class="sidebar-footer-btn"
      title="从磁盘历史中搜索全部会话"
      onclick={() => { onresume(); onpick?.(); }}
    >
      <span class="codicon codicon-history" aria-hidden="true"></span>
      <span>更多历史会话…</span>
    </button>
  </div>
</aside>
