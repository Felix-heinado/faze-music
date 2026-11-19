<template>
  <div class="share-shade" role="dialog" aria-modal="true" aria-labelledby="share-title" @click.self="$emit('close')" @keydown.esc="$emit('close')">
    <div class="share-panel">
      <header><div><small>LYRICS TO KEEP</small><h2 id="share-title">把这一句，分享出去。</h2></div><button ref="close" aria-label="关闭歌词分享" @click="$emit('close')">✕</button></header>
      <div class="share-layout">
        <div class="share-preview"><canvas ref="preview" aria-label="歌词卡片预览" /><span v-if="rendering">正在生成…</span></div>
        <div class="share-options">
          <div class="share-themes" aria-label="卡片样式"><button :aria-pressed="!dark" @click="dark = false">暖白</button><button :aria-pressed="dark" @click="dark = true">夜色</button></div>
          <p class="share-hint">选择 1–6 句歌词 · 已选 {{ selected.length }} 句</p>
          <div class="share-lines"><label v-for="(line, index) in lines" :key="index" :class="{ selected: selected.includes(index) }"><input type="checkbox" :checked="selected.includes(index)" :disabled="selected.length >= 6 && !selected.includes(index)" @change="toggle(index)" /><span>{{ line.content }}</span></label></div>
          <p v-if="error" role="alert">{{ error }}</p>
          <p class="share-hint">{{ artwork ? '包含专辑封面与歌曲信息' : '封面暂不可用，已使用 Heina Radio 标识' }}</p>
          <button class="share-download" :disabled="!selected.length || rendering" @click="download">保存图片 PNG ↓</button>
        </div>
      </div>
    </div>
  </div>
</template>
<script>
import { drawLyricCard } from '@/utils/lyricCard';
import { downloadBlob } from '@/utils/localLibrary';
export default {
  props: { track: Object, lines: Array, initialIndex: Number },
  data() { return { selected: [Math.max(0, Math.min(this.lines.length - 1, this.initialIndex || 0))], dark: false, rendering: false, artwork: false, error: '' }; },
  watch: { selected() { this.render(); }, dark() { this.render(); } },
  mounted() { this.previousFocus = document.activeElement; this.$refs.close.focus(); this.render(); document.addEventListener('keydown', this.trap); },
  beforeDestroy() { this.generation++; document.removeEventListener('keydown', this.trap); this.previousFocus?.focus(); },
  methods: {
    toggle(index) { this.selected = this.selected.includes(index) ? this.selected.filter(i => i !== index) : [...this.selected, index].sort((a, b) => a - b); },
    trap(event) {
      if (event.key === 'Escape') this.$emit('close');
      if (event.key !== 'Tab') return;
      const items = this.$el.querySelectorAll('button:not(:disabled), input:not(:disabled)');
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    },
    async render() {
      const generation = this.generation = (this.generation || 0) + 1;
      this.rendering = true; this.error = '';
      const canvas = document.createElement('canvas');
      try {
        const artwork = await drawLyricCard(canvas, { track: this.track, lines: this.selected.map(i => this.lines[i]?.content || ''), dark: this.dark });
        if (generation !== this.generation) return;
        this.artwork = artwork;
        const preview = this.$refs.preview; preview.width = canvas.width; preview.height = canvas.height;
        preview.getContext('2d').drawImage(canvas, 0, 0);
      } catch { if (generation === this.generation) this.error = '图片生成失败，请重试'; }
      finally { if (generation === this.generation) this.rendering = false; }
    },
    download() {
      this.$refs.preview.toBlob(blob => {
        if (blob) downloadBlob(blob, `Heina-Radio-${(this.track.name || '歌词').replace(/[\\/:*?"<>|]/g, '')}.png`);
        else this.error = '图片导出失败，请重试';
      }, 'image/png');
    },
  },
};
</script>
<style scoped>
.share-shade { position: fixed; inset: 0; z-index: 1600; display: grid; place-items: center; padding: 28px; background: rgba(12,9,15,.7); backdrop-filter: blur(18px); color: #261e24; }
.share-panel { width: min(960px,100%); max-height: calc(100dvh - 56px); overflow: auto; border-radius: 24px; background: #faf7f2; padding: 28px; box-shadow: 0 24px 100px #0005; }
header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; } header small { color: #be123c; letter-spacing: 2px; font-size: 10px; } h2 { font-size: 25px; margin: 10px 0 0; }
header button { padding: 12px; border-radius: 50%; background: #eae2e5; color: #261e24; }
.share-layout { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
.share-preview { position: relative; } canvas { display: block; width: 100%; border-radius: 14px; box-shadow: 0 10px 30px #231c2014; } .share-preview > span { position: absolute; bottom: 20px; left: 20px; background: #fff; padding: 8px; border-radius: 8px; }
.share-options { display: flex; flex-direction: column; min-height: 0; }
.share-themes { display: flex; gap: 10px; } .share-themes button { padding: 10px 22px; border-radius: 99px; background: #ece6e5; color: #51404a; } .share-themes button[aria-pressed=true] { background: #281e26; color: #fff; }
.share-hint { font-size: 12px; color: #83747e; margin: 18px 0 12px; line-height: 1.6; }
.share-lines { flex: 1; height: 340px; overflow: auto; border-block: 1px solid #e5dbdf; } label { display: flex; align-items: start; gap: 12px; padding: 13px 10px; cursor: pointer; font-size: 14px; line-height: 1.6; border-radius: 8px; } label.selected { background: #f4e3e8; } input { accent-color: #be123c; margin-top: 4px; }
.share-download { padding: 15px 24px; border-radius: 12px; background: #be123c; color: white; font-weight: 700; } button:disabled { opacity: .45; cursor: default; }
@media(max-width: 700px) { .share-shade { padding: 12px; } .share-panel { padding: 20px; max-height: calc(100dvh - 24px); } .share-layout { grid-template-columns: 1fr; } .share-preview { width: min(230px,100%); margin: auto; } .share-lines { flex: initial; height: 200px; } h2 { font-size: 21px; } }
</style>
