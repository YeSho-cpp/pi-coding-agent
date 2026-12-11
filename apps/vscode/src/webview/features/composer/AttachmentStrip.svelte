<script lang="ts">
  import type { DraftImage } from "../../features/composer/composerDraftStore.svelte";

  let { images, onremove }: { images: DraftImage[]; onremove: (id: string) => void } = $props();
  let previewImage = $state<DraftImage | null>(null);

  $effect(() => {
    if (previewImage && !images.some((image) => image.id === previewImage?.id)) {
      previewImage = null;
    }
  });
</script>

<svelte:window onkeydown={(event) => {
  if (event.key === "Escape" && previewImage) {
    event.preventDefault();
    previewImage = null;
  }
}} />

{#if images.length}
  <div class="attachment-strip" role="list" aria-label="已粘贴图片附件">
    {#each images as image (image.id)}
      <div class="attachment-item" role="listitem">
        <button
          type="button"
          class="attachment-thumb"
          title={`${image.name} (${formatSize(image.size)}) · 点击查看大图`}
          aria-label={`预览图片 ${image.name}`}
          onclick={() => { previewImage = image; }}
        >
          <img src={image.dataUrl} alt={image.name} />
        </button>
        <button
          type="button"
          class="attachment-remove"
          aria-label={`Remove ${image.name}`}
          title={`移除 ${image.name}`}
          onclick={(event) => { event.stopPropagation(); onremove(image.id); }}
        >
          <span class="codicon codicon-close" aria-hidden="true"></span>
        </button>
      </div>
    {/each}
  </div>
{/if}

{#if previewImage}
  <div
    class="attachment-lightbox-backdrop"
    role="presentation"
    onclick={(event) => { if (event.target === event.currentTarget) previewImage = null; }}
  >
    <div class="attachment-lightbox" role="dialog" aria-modal="true" aria-label={`图片预览 ${previewImage.name}`}>
      <div class="attachment-lightbox-head">
        <span class="attachment-lightbox-name">{previewImage.name}</span>
        <span class="attachment-lightbox-size">{formatSize(previewImage.size)}</span>
        <button type="button" class="attachment-lightbox-close" aria-label="关闭预览" onclick={() => { previewImage = null; }}>
          <span class="codicon codicon-close" aria-hidden="true"></span>
        </button>
      </div>
      <div class="attachment-lightbox-body">
        <img src={previewImage.dataUrl} alt={previewImage.name} />
      </div>
    </div>
  </div>
{/if}

<script lang="ts" module>
  function formatSize(size: number): string {
    return size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`;
  }
</script>

<style>
.attachment-strip {
  display: flex;
  gap: 8px;
  min-width: 0;
  width: 100%;
  max-width: 100%;
  padding: 2px 2px 8px;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
}
.attachment-item {
  position: relative;
  flex: 0 0 64px;
  width: 64px;
  height: 64px;
}
.attachment-thumb {
  display: block;
  width: 100%;
  height: 100%;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--frost-border-soft);
  border-radius: 8px;
  background: var(--frost-surface);
  cursor: zoom-in;
  transition: border-color var(--motion-fast, 120ms), box-shadow var(--motion-fast, 120ms);
}
.attachment-thumb:hover {
  border-color: var(--frost-border);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.18);
}
.attachment-thumb :global(img) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--motion-fast, 120ms);
}
.attachment-thumb:hover :global(img) { transform: scale(1.04); }
.attachment-remove {
  position: absolute;
  z-index: 2;
  top: -5px;
  right: -5px;
  width: 18px;
  height: 18px;
  padding: 0;
  display: grid;
  place-items: center;
  border: 1px solid var(--frost-border);
  border-radius: 999px;
  background: var(--frost-surface-raised);
  color: var(--frost-text);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  cursor: pointer;
  opacity: 0;
  transition: opacity var(--motion-fast, 120ms), background var(--motion-fast, 120ms), color var(--motion-fast, 120ms);
}
.attachment-item:hover .attachment-remove,
.attachment-item:focus-within .attachment-remove { opacity: 1; }
.attachment-remove:hover {
  background: var(--frost-error);
  border-color: var(--frost-error);
  color: #ffffff;
}
.attachment-remove :global(.codicon) { font-size: 11px; }

.attachment-lightbox-backdrop {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.65);
}
.attachment-lightbox {
  max-width: min(820px, calc(100vw - 40px));
  max-height: calc(100vh - 40px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid var(--frost-border);
  border-radius: 10px;
  background: var(--frost-surface-raised);
  box-shadow: var(--frost-shadow-popover, 0 16px 40px rgba(0, 0, 0, 0.45));
}
.attachment-lightbox-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--frost-border-soft);
  font-size: 11.5px;
}
.attachment-lightbox-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  color: var(--frost-text);
}
.attachment-lightbox-size {
  flex: 0 0 auto;
  color: var(--frost-faint);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}
.attachment-lightbox-close {
  flex: 0 0 auto;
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
.attachment-lightbox-close:hover { background: var(--frost-hover); color: var(--frost-text); }
.attachment-lightbox-body {
  min-height: 0;
  overflow: auto;
  display: grid;
  place-items: center;
  padding: 12px;
  background: var(--frost-bg);
}
.attachment-lightbox-body :global(img) {
  display: block;
  max-width: 100%;
  max-height: calc(100vh - 120px);
  object-fit: contain;
  border-radius: 4px;
}
</style>
