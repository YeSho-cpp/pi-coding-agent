<script lang="ts">
  import type { RpcModel } from "@frostime/pi-rpc";

  import ModelIcon from "./ModelIcon.svelte";

  let {
    provider,
    models,
    selected,
    open,
    toggle,
    onselect,
    favorites = new Set<string>(),
    ontogglefavorite,
    isFavoritesGroup = false,
  }: {
    provider: string;
    models: RpcModel[];
    selected: RpcModel | null;
    open: boolean;
    toggle: () => void;
    onselect: (model: RpcModel) => void;
    favorites?: ReadonlySet<string>;
    ontogglefavorite?: (modelKey: string) => void;
    isFavoritesGroup?: boolean;
  } = $props();

  const first = $derived(models[0]);

  function modelKey(item: RpcModel): string {
    return `${item.provider}/${item.id}`;
  }
</script>

<section class="provider-group" class:favorites-group={isFavoritesGroup}>
  <button class="provider-trigger" type="button" aria-expanded={open} onclick={toggle}>
    <span class={`codicon codicon-chevron-${open ? "down" : "right"}`}></span>
    {#if isFavoritesGroup}
      <span class="codicon codicon-star-full favorites-group-star" aria-hidden="true"></span>
    {:else}
      <ModelIcon name={first?.name ?? first?.id} provider={provider} size={22} />
    {/if}
    <span class="provider-name">{provider}</span>
    <span class="provider-count">{models.length}</span>
  </button>
  {#if open}
    <div class="provider-models">
      {#each models as model (`${isFavoritesGroup ? "fav:" : ""}${model.provider}/${model.id}`)}
        {@const key = modelKey(model)}
        {@const starred = favorites.has(key)}
        {@const isSelected = selected?.provider === model.provider && selected?.id === model.id}
        <div class="model-option-row" class:selected={isSelected}>
          <button
            class:selected={isSelected}
            class="model-option"
            type="button"
            title={key}
            aria-label={`${model.name ?? model.id}, ${key}`}
            onclick={() => onselect(model)}
          >
            <ModelIcon name={model.name ?? model.id} provider={model.provider} size={22} />
            <span class="model-option-main">
              <span class="model-option-name">{model.name ?? model.id}</span>
              <span class="model-option-meta">{model.provider}</span>
            </span>
            <span class="model-capabilities">
              {#if model.reasoning}<span title="Reasoning model" class="codicon codicon-lightbulb"></span>{/if}
              {#if model.supportsImages === true || (Array.isArray(model.input) && model.input.includes("image"))}
                <span title="Supports images" class="codicon codicon-file-media"></span>
              {/if}
              {#if isSelected}<span class="codicon codicon-check"></span>{/if}
            </span>
          </button>
          {#if ontogglefavorite}
            <button
              type="button"
              class="model-star-btn"
              class:starred
              aria-label={starred ? `取消收藏 ${model.name ?? model.id}` : `收藏 ${model.name ?? model.id}`}
              aria-pressed={starred}
              title={starred ? "取消收藏" : "收藏模型"}
              onclick={(event) => { event.stopPropagation(); ontogglefavorite(key); }}
            >
              <span class={`codicon ${starred ? "codicon-star-full" : "codicon-star-empty"}`} aria-hidden="true"></span>
            </button>
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .provider-trigger {
    grid-template-columns: 14px 22px minmax(0, 1fr) auto !important;
  }
  .favorites-group {
    margin-bottom: 4px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--frost-border-soft);
  }
  .favorites-group-star {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    color: var(--frost-warning);
    font-size: 13px;
  }
  .model-option-row {
    display: flex;
    align-items: center;
    border-radius: 5px;
    transition: background var(--motion-fast, 120ms);
  }
  .model-option-row:hover { background: var(--frost-hover); }
  .model-option-row.selected { background: color-mix(in srgb, var(--frost-active) 45%, transparent); }
  .model-option {
    flex: 1 1 auto;
    min-width: 0;
    grid-template-columns: 22px minmax(0, 1fr) auto !important;
    padding-left: 8px !important;
    gap: 8px !important;
    background: transparent !important;
  }
  .model-option-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .model-option-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .model-option-meta {
    color: var(--frost-faint);
    font-size: 9px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .model-star-btn {
    flex: 0 0 auto;
    width: 24px;
    height: 24px;
    margin-right: 4px;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--frost-faint);
    opacity: 0;
    cursor: pointer;
    transition: opacity var(--motion-fast, 120ms), color var(--motion-fast, 120ms);
  }
  .model-option-row:hover .model-star-btn,
  .model-option-row:focus-within .model-star-btn,
  .model-star-btn.starred {
    opacity: 1;
  }
  .model-star-btn:hover { color: var(--frost-warning); background: var(--frost-hover); }
  .model-star-btn.starred { color: var(--frost-warning); }
</style>
