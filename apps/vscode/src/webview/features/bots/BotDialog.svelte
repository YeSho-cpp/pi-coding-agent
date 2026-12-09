<script lang="ts">
  import type { ThinkingLevel } from "@frostime/pi-rpc";
  import {
    BOT_COLOR_PALETTE,
    BOT_TEMPLATES,
    type BotCreateInput,
    type BotDetailsView,
    type BotProfileView,
    type BotTemplate,
    type BotUpdateInput,
  } from "$shared/model/botModel";
  import type { WorkspaceFolderView } from "$shared/model/sessionViewModel";

  let {
    mode,
    bot = null,
    details = null,
    workspaceFolders = [],
    onclose,
    oncreate,
    onupdate,
    ondelete,
    onnewpart,
    onopenpastpart,
    onaddmemory,
    oneditmemory,
    ondeletememory,
    onopenmemoryfile,
  }: {
    mode: "create" | "details";
    bot?: BotProfileView | null;
    details?: BotDetailsView | null;
    workspaceFolders?: WorkspaceFolderView[];
    onclose: () => void;
    oncreate: (input: BotCreateInput) => void;
    onupdate: (botId: string, patch: BotUpdateInput) => void;
    ondelete: (botId: string) => void;
    onnewpart: (botId: string) => void;
    onopenpastpart: (botId: string, path: string) => void;
    onaddmemory: (botId: string, text: string) => void;
    oneditmemory: (botId: string, memoryId: string, text: string) => void;
    ondeletememory: (botId: string, memoryId: string) => void;
    onopenmemoryfile: (botId: string) => void;
  } = $props();

  type TabKey = "memory" | "profile" | "history";
  let activeTab = $state<TabKey>("memory");

  let name = $state("");
  let role = $state("");
  let instructions = $state("");
  let color = $state<string>(BOT_COLOR_PALETTE[0]);
  let cwd = $state("");
  let model = $state("");
  let thinkingLevel = $state<ThinkingLevel | "">("");

  let newMemoryText = $state("");
  let editingMemoryId = $state<string | null>(null);
  let editingMemoryDraft = $state("");
  let hydratedBotId = $state<string | null>(null);

  const currentBot = $derived(details?.bot ?? bot);
  const memories = $derived(details?.memories ?? []);

  $effect(() => {
    if (mode === "create") {
      if (hydratedBotId !== "__create__") {
        hydratedBotId = "__create__";
        name = "";
        role = "";
        instructions = "";
        color = BOT_COLOR_PALETTE[0];
        cwd = "";
        model = "";
        thinkingLevel = "";
      }
      return;
    }
    const target = currentBot;
    if (target && hydratedBotId !== target.id) {
      hydratedBotId = target.id;
      activeTab = "memory";
      name = target.name;
      role = target.role;
      instructions = target.instructions;
      color = target.color;
      cwd = target.cwd ?? "";
      model = target.model ?? "";
      thinkingLevel = target.thinkingLevel ?? "";
    }
  });

  function applyTemplate(template: BotTemplate): void {
    name = template.name;
    role = template.role;
    color = template.color;
    instructions = template.instructions;
  }

  function submitCreate(event: SubmitEvent): void {
    event.preventDefault();
    if (!name.trim()) return;
    oncreate({
      name: name.trim(),
      role: role.trim(),
      instructions: instructions.trim(),
      color,
      ...(cwd.trim() ? { cwd: cwd.trim() } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
      ...(thinkingLevel ? { thinkingLevel } : {}),
    });
    onclose();
  }

  function submitUpdate(event: SubmitEvent): void {
    event.preventDefault();
    if (!currentBot || !name.trim()) return;
    onupdate(currentBot.id, {
      name: name.trim(),
      role: role.trim(),
      instructions: instructions.trim(),
      color,
      cwd: cwd.trim(),
      model: model.trim(),
      thinkingLevel,
    });
  }

  function submitNewMemory(event: SubmitEvent): void {
    event.preventDefault();
    if (!currentBot) return;
    const trimmed = newMemoryText.trim();
    if (!trimmed) return;
    onaddmemory(currentBot.id, trimmed);
    newMemoryText = "";
  }

  function startEditMemory(id: string, text: string): void {
    editingMemoryId = id;
    editingMemoryDraft = text;
  }

  function commitEditMemory(id: string): void {
    if (!currentBot || editingMemoryId !== id) return;
    const trimmed = editingMemoryDraft.trim();
    editingMemoryId = null;
    if (!trimmed) return;
    oneditmemory(currentBot.id, id, trimmed);
  }

  function avatarChar(label: string): string {
    return Array.from(label.trim())[0]?.toUpperCase() || "B";
  }
</script>

<svelte:window onkeydown={(event) => {
  if (event.key === "Escape") onclose();
}} />

<div class="bot-modal-backdrop" role="presentation" onclick={(event) => { if (event.target === event.currentTarget) onclose(); }}>
  <div class="bot-modal" role="dialog" aria-modal="true" aria-label={mode === "create" ? "新建 Bot" : `${currentBot?.name ?? "Bot"} 详情`}>
    <header class="bot-modal-head">
      {#if mode === "create"}
        <div class="bot-modal-title-group">
          <span class="bot-avatar lg" style={`background:${color}`}>{avatarChar(name || "B")}</span>
          <div>
            <h3>新建专属 Bot</h3>
            <p>拥有固定身份、独立人设与跨对话长期记忆</p>
          </div>
        </div>
      {:else if currentBot}
        <div class="bot-modal-title-group">
          <span class="bot-avatar lg" style={`background:${currentBot.color}`}>{avatarChar(currentBot.name)}</span>
          <div class="bot-modal-meta">
            <h3>{currentBot.name}</h3>
            <p>{currentBot.role || "未填写角色简介"}</p>
          </div>
        </div>
        <div class="bot-modal-head-actions">
          <button
            type="button"
            class="bot-btn secondary"
            title="归档当前对话并开启干净的新一段，长期记忆保持不变"
            onclick={() => { onnewpart(currentBot.id); onclose(); }}
          >
            <span class="codicon codicon-new-file" aria-hidden="true"></span>
            <span>开启新段</span>
          </button>
        </div>
      {/if}
      <button type="button" class="bot-modal-close" aria-label="关闭" onclick={onclose}>
        <span class="codicon codicon-close" aria-hidden="true"></span>
      </button>
    </header>

    {#if mode === "create"}
      <form class="bot-form" onsubmit={submitCreate}>
        <div class="bot-templates">
          <span class="bot-field-label">快捷模板</span>
          <div class="bot-template-row">
            {#each BOT_TEMPLATES as template (template.id)}
              <button type="button" class="bot-template-chip" onclick={() => applyTemplate(template)}>
                <span class="bot-template-dot" style={`background:${template.color}`}></span>
                <span>{template.label}</span>
              </button>
            {/each}
          </div>
        </div>

        <div class="bot-field-row">
          <label class="bot-field grow">
            <span>名称 *</span>
            <input type="text" bind:value={name} placeholder="例如：Mori 内核助手" required maxlength="120" />
          </label>
          <div class="bot-field">
            <span>头像色</span>
            <div class="bot-color-row">
              {#each BOT_COLOR_PALETTE as swatch (swatch)}
                <button
                  type="button"
                  class="bot-swatch"
                  class:selected={color === swatch}
                  style={`background:${swatch}`}
                  aria-label={`选择颜色 ${swatch}`}
                  aria-pressed={color === swatch}
                  onclick={() => { color = swatch; }}
                ></button>
              {/each}
            </div>
          </div>
        </div>

        <label class="bot-field">
          <span>角色简介</span>
          <input type="text" bind:value={role} placeholder="一句话说明它的职责，如：负责 Mori 算子排查与性能分析" maxlength="240" />
        </label>

        <label class="bot-field">
          <span>系统指令</span>
          <textarea bind:value={instructions} rows="4" placeholder="写入该 Bot 的工作方式、回答风格、关注重点…"></textarea>
        </label>

        <div class="bot-field-row">
          <label class="bot-field grow">
            <span>默认工作目录（可选）</span>
            <select bind:value={cwd}>
              <option value="">跟随当前打开的工作区</option>
              {#each workspaceFolders as folder (folder.path)}
                <option value={folder.path}>{folder.name} ({folder.path})</option>
              {/each}
            </select>
          </label>
          <label class="bot-field">
            <span>思考档位</span>
            <select bind:value={thinkingLevel}>
              <option value="">默认</option>
              <option value="off">off</option>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
              <option value="xhigh">xhigh</option>
            </select>
          </label>
        </div>

        <label class="bot-field">
          <span>默认模型（可选）</span>
          <input type="text" bind:value={model} placeholder="留空跟随默认，例如：anthropic/claude-opus-4-6" maxlength="256" />
        </label>

        <footer class="bot-modal-foot">
          <button type="button" class="bot-btn ghost" onclick={onclose}>取消</button>
          <button type="submit" class="bot-btn primary" disabled={!name.trim()}>创建并打开</button>
        </footer>
      </form>
    {:else if currentBot}
      <div class="bot-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={activeTab === "memory"} class:active={activeTab === "memory"} onclick={() => { activeTab = "memory"; }}>
          长期记忆 <span class="bot-tab-count">{memories.length}</span>
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "profile"} class:active={activeTab === "profile"} onclick={() => { activeTab = "profile"; }}>
          资料与人设
        </button>
        <button type="button" role="tab" aria-selected={activeTab === "history"} class:active={activeTab === "history"} onclick={() => { activeTab = "history"; }}>
          往期片段 <span class="bot-tab-count">{currentBot.pastParts.length}</span>
        </button>
      </div>

      {#if activeTab === "memory"}
        <div class="bot-panel">
          <form class="bot-memory-add" onsubmit={submitNewMemory}>
            <input
              type="text"
              bind:value={newMemoryText}
              placeholder="手动添加一条长期记忆（模型对话时也会自主记录）…"
              aria-label="添加长期记忆"
              maxlength="600"
            />
            <button type="submit" class="bot-btn primary" disabled={!newMemoryText.trim()}>添加</button>
          </form>

          {#if memories.length === 0}
            <div class="bot-empty-note">还没有长期记忆。你可以在上面手动记录，或让 Bot 在对话里帮你记住常用约定。</div>
          {:else}
            <ul class="bot-memory-list">
              {#each memories as item (item.id)}
                <li class="bot-memory-item">
                  {#if editingMemoryId === item.id}
                    <input
                      type="text"
                      class="bot-memory-edit-input"
                      bind:value={editingMemoryDraft}
                      aria-label="编辑记忆"
                      onkeydown={(event) => {
                        if (event.key === "Enter") { event.preventDefault(); commitEditMemory(item.id); }
                        if (event.key === "Escape") { event.preventDefault(); editingMemoryId = null; }
                      }}
                      onblur={() => commitEditMemory(item.id)}
                    />
                  {:else}
                    <span class="bot-memory-text">{item.text}</span>
                    <span class="bot-memory-actions">
                      <button type="button" class="bot-icon-btn" aria-label="编辑记忆" title="编辑" onclick={() => startEditMemory(item.id, item.text)}>
                        <span class="codicon codicon-edit" aria-hidden="true"></span>
                      </button>
                      <button type="button" class="bot-icon-btn danger" aria-label="删除记忆" title="删除" onclick={() => ondeletememory(currentBot.id, item.id)}>
                        <span class="codicon codicon-trash" aria-hidden="true"></span>
                      </button>
                    </span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}

          <div class="bot-panel-foot">
            <button type="button" class="bot-link-btn" onclick={() => onopenmemoryfile(currentBot.id)}>
              <span class="codicon codicon-go-to-file" aria-hidden="true"></span>
              <span>在编辑器中打开 memory.md</span>
            </button>
          </div>
        </div>
      {:else if activeTab === "profile"}
        <form class="bot-form" onsubmit={submitUpdate}>
          <div class="bot-field-row">
            <label class="bot-field grow">
              <span>名称 *</span>
              <input type="text" bind:value={name} required maxlength="120" />
            </label>
            <div class="bot-field">
              <span>头像色</span>
              <div class="bot-color-row">
                {#each BOT_COLOR_PALETTE as swatch (swatch)}
                  <button
                    type="button"
                    class="bot-swatch"
                    class:selected={color === swatch}
                    style={`background:${swatch}`}
                    aria-label={`选择颜色 ${swatch}`}
                    aria-pressed={color === swatch}
                    onclick={() => { color = swatch; }}
                  ></button>
                {/each}
              </div>
            </div>
          </div>

          <label class="bot-field">
            <span>角色简介</span>
            <input type="text" bind:value={role} maxlength="240" />
          </label>

          <label class="bot-field">
            <span>系统指令</span>
            <textarea bind:value={instructions} rows="4"></textarea>
          </label>

          <div class="bot-field-row">
            <label class="bot-field grow">
              <span>默认工作目录</span>
              <select bind:value={cwd}>
                <option value="">跟随当前打开的工作区</option>
                {#if cwd && !workspaceFolders.some((f) => f.path === cwd)}
                  <option value={cwd}>{cwd}</option>
                {/if}
                {#each workspaceFolders as folder (folder.path)}
                  <option value={folder.path}>{folder.name} ({folder.path})</option>
                {/each}
              </select>
            </label>
            <label class="bot-field">
              <span>思考档位</span>
              <select bind:value={thinkingLevel}>
                <option value="">默认</option>
                <option value="off">off</option>
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
                <option value="xhigh">xhigh</option>
              </select>
            </label>
          </div>

          <label class="bot-field">
            <span>默认模型</span>
            <input type="text" bind:value={model} placeholder="留空跟随默认" maxlength="256" />
          </label>

          <footer class="bot-modal-foot spread">
            <button type="button" class="bot-btn danger" onclick={() => { ondelete(currentBot.id); onclose(); }}>
              删除 Bot
            </button>
            <div class="bot-modal-foot-right">
              <button type="button" class="bot-btn ghost" onclick={onclose}>关闭</button>
              <button type="submit" class="bot-btn primary" disabled={!name.trim()}>保存更改</button>
            </div>
          </footer>
        </form>
      {:else}
        <div class="bot-panel">
          {#if currentBot.pastParts.length === 0}
            <div class="bot-empty-note">还没有归档的往期片段。点击右上角「开启新段」后，旧对话会保存在这里随时回看。</div>
          {:else}
            <ul class="bot-part-list">
              {#each currentBot.pastParts as part (part.path)}
                <li>
                  <button type="button" class="bot-part-row" onclick={() => { onopenpastpart(currentBot.id, part.path); onclose(); }}>
                    <span class="codicon codicon-history" aria-hidden="true"></span>
                    <span class="bot-part-title">{part.title}</span>
                    <span class="bot-part-time">{new Date(part.archivedAt).toLocaleDateString()}</span>
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
  .bot-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.48);
  }
  .bot-modal {
    width: min(460px, 100%);
    max-height: min(560px, calc(100vh - 32px));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--frost-surface-raised);
    border: 1px solid var(--frost-border);
    border-radius: 10px;
    box-shadow: var(--frost-shadow-popover, 0 14px 36px rgba(0, 0, 0, 0.36));
    color: var(--frost-text);
  }
  .bot-modal-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-bottom: 1px solid var(--frost-border-soft);
  }
  .bot-modal-title-group {
    min-width: 0;
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .bot-modal-meta { min-width: 0; }
  .bot-modal-head h3 { margin: 0; font-size: 13px; font-weight: 600; color: var(--frost-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bot-modal-head p { margin: 2px 0 0; font-size: 11px; color: var(--frost-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bot-modal-head-actions { flex: 0 0 auto; }
  .bot-modal-close {
    flex: 0 0 auto;
    width: 24px;
    height: 24px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 5px;
    background: transparent;
    color: var(--frost-muted);
    cursor: pointer;
  }
  .bot-modal-close:hover { background: var(--frost-hover); color: var(--frost-text); }

  .bot-avatar.lg {
    flex: 0 0 auto;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: #fff;
    font-size: 13px;
    font-weight: 600;
  }

  .bot-tabs {
    display: flex;
    gap: 4px;
    padding: 6px 12px 0;
    border-bottom: 1px solid var(--frost-border-soft);
  }
  .bot-tabs button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--frost-muted);
    font-size: 11.5px;
    cursor: pointer;
  }
  .bot-tabs button:hover { color: var(--frost-text); }
  .bot-tabs button.active { color: var(--frost-text); font-weight: 500; border-bottom-color: var(--frost-focus); }
  .bot-tab-count {
    padding: 0 5px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--frost-text) 10%, transparent);
    font-size: 10px;
    font-variant-numeric: tabular-nums;
  }

  .bot-form, .bot-panel {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px 14px;
  }
  .bot-templates { display: flex; flex-direction: column; gap: 5px; }
  .bot-template-row { display: flex; flex-wrap: wrap; gap: 6px; }
  .bot-template-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border: 1px solid var(--frost-border-soft);
    border-radius: 999px;
    background: var(--frost-surface);
    color: var(--frost-text);
    font-size: 11px;
    cursor: pointer;
  }
  .bot-template-chip:hover { background: var(--frost-hover); }
  .bot-template-dot { width: 7px; height: 7px; border-radius: 50%; }

  .bot-field-row { display: flex; gap: 10px; align-items: flex-end; }
  .bot-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--frost-muted); }
  .bot-field.grow { flex: 1 1 auto; min-width: 0; }
  .bot-field-label { font-size: 11px; color: var(--frost-muted); }
  .bot-field input,
  .bot-field textarea,
  .bot-field select {
    width: 100%;
    box-sizing: border-box;
    padding: 5px 8px;
    border: 1px solid var(--frost-input-border, var(--frost-border));
    border-radius: 6px;
    background: var(--frost-input-bg);
    color: var(--frost-text);
    font-family: inherit;
    font-size: 12px;
    outline: none;
  }
  .bot-field textarea { resize: vertical; line-height: 1.45; }
  .bot-field input:focus,
  .bot-field textarea:focus,
  .bot-field select:focus { border-color: var(--frost-focus); }

  .bot-color-row { display: flex; align-items: center; gap: 6px; height: 28px; }
  .bot-swatch {
    width: 18px;
    height: 18px;
    border: 2px solid transparent;
    border-radius: 50%;
    cursor: pointer;
    padding: 0;
  }
  .bot-swatch.selected { border-color: var(--frost-text); transform: scale(1.1); }

  .bot-memory-add { display: flex; gap: 6px; }
  .bot-memory-add input {
    flex: 1 1 auto;
    min-width: 0;
    padding: 5px 8px;
    border: 1px solid var(--frost-input-border, var(--frost-border));
    border-radius: 6px;
    background: var(--frost-input-bg);
    color: var(--frost-text);
    font-size: 12px;
    outline: none;
  }
  .bot-memory-add input:focus { border-color: var(--frost-focus); }

  .bot-empty-note {
    padding: 20px 8px;
    text-align: center;
    color: var(--frost-faint);
    font-size: 11.5px;
    line-height: 1.5;
  }
  .bot-memory-list, .bot-part-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .bot-memory-item {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 8px;
    border: 1px solid var(--frost-border-soft);
    border-radius: 6px;
    background: var(--frost-surface);
    font-size: 11.5px;
    line-height: 1.45;
  }
  .bot-memory-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .bot-memory-actions { flex: 0 0 auto; display: inline-flex; gap: 2px; }
  .bot-memory-edit-input {
    width: 100%;
    padding: 3px 6px;
    border: 1px solid var(--frost-focus);
    border-radius: 4px;
    background: var(--frost-input-bg);
    color: var(--frost-text);
    font-size: 11.5px;
    outline: none;
  }
  .bot-icon-btn {
    width: 22px;
    height: 22px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--frost-muted);
    cursor: pointer;
  }
  .bot-icon-btn:hover { background: var(--frost-hover); color: var(--frost-text); }
  .bot-icon-btn.danger:hover { color: var(--frost-error); }

  .bot-part-row {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 8px;
    border: 1px solid var(--frost-border-soft);
    border-radius: 6px;
    background: var(--frost-surface);
    color: var(--frost-text);
    font-size: 11.5px;
    text-align: left;
    cursor: pointer;
  }
  .bot-part-row:hover { background: var(--frost-hover); }
  .bot-part-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bot-part-time { flex: 0 0 auto; color: var(--frost-faint); font-size: 10.5px; font-variant-numeric: tabular-nums; }

  .bot-panel-foot { padding-top: 4px; border-top: 1px solid var(--frost-border-soft); }
  .bot-link-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 4px;
    border: 0;
    background: transparent;
    color: var(--frost-link);
    font-size: 11px;
    cursor: pointer;
  }
  .bot-link-btn:hover { text-decoration: underline; }

  .bot-modal-foot {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--frost-border-soft);
  }
  .bot-modal-foot.spread { justify-content: space-between; }
  .bot-modal-foot-right { display: flex; gap: 8px; }

  .bot-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 12px;
    border: 0;
    border-radius: 6px;
    font-size: 11.5px;
    cursor: pointer;
  }
  .bot-btn.primary { background: var(--frost-accent); color: var(--frost-accent-text); }
  .bot-btn.primary:hover:not(:disabled) { background: var(--frost-accent-hover); }
  .bot-btn.primary:disabled { opacity: 0.45; cursor: default; }
  .bot-btn.secondary { background: var(--frost-secondary-bg); color: var(--frost-text); }
  .bot-btn.secondary:hover { background: var(--frost-secondary-hover); }
  .bot-btn.ghost { background: transparent; color: var(--frost-muted); }
  .bot-btn.ghost:hover { background: var(--frost-hover); color: var(--frost-text); }
  .bot-btn.danger { background: transparent; color: var(--frost-error); }
  .bot-btn.danger:hover { background: color-mix(in srgb, var(--frost-error) 14%, transparent); }
</style>
