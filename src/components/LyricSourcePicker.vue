<template>
  <div class="picker-shade" @click.self="$emit('close')">
    <section ref="dialog" class="picker" role="dialog" aria-modal="true" aria-labelledby="lyric-picker-title" @keydown="onKeydown">
      <header><h2 id="lyric-picker-title">换一版歌词</h2><button type="button" aria-label="关闭歌词检索" @click="$emit('close')">✕</button></header>
      <form class="search-form" @submit.prevent="find">
        <input ref="query" v-model.trim="query" maxlength="150" aria-label="按歌名和歌手检索歌词" placeholder="歌名、歌手" required />
        <button :disabled="loading">检索</button>
      </form>
      <p class="picker-note">从网易云的其他版本挑选歌词。录音版本不同时，可能需要微调时间。</p>
      <p v-if="error" class="picker-error" role="alert">{{ error }}</p>
      <p v-if="loading || candidateBusy" class="picker-note" role="status">{{ loading ? '正在检索曲目…' : '正在读取这一版歌词…' }}</p>
      <div v-if="candidates.length" class="candidates">
        <button v-for="song in candidates" :key="song.id" type="button" :aria-pressed="selectedId === song.id" @click="preview(song)">
          <strong>{{ song.name }}</strong>
          <span>{{ candidateLabel(song) }}</span>
        </button>
      </div>
      <div v-if="selection" class="lyric-preview">
        <small>{{ selection.parsed.wordLines.length ? '逐字时间轴' : selection.parsed.timed ? '逐行时间轴' : '文本歌词' }}</small>
        <p v-for="(line, index) in excerpt" :key="index">{{ line.content }}</p>
        <button type="button" class="use-lyrics" @click="$emit('apply', selection)">使用这版歌词</button>
      </div>
    </section>
  </div>
</template>

<script>
import { search } from '@/api/others';
import { fetchLyricVersion } from '@/api/track';
import { isLyricCredit } from '@/utils/lyrics';
export default {
  props: { track: { type: Object, required: true } },
  data() {
    return {
      query: [this.track.name, (this.track.ar || []).map(artist => artist.name).join(' ')].filter(Boolean).join(' '),
      candidates: [], selection: null, selectedId: null, loading: false, candidateBusy: false, error: '',
    };
  },
  computed: {
    excerpt() { return this.selection.parsed.lyric.filter(line => !isLyricCredit(line.content)).slice(0, 4); },
  },
  mounted() {
    this.previousFocus = document.activeElement;
    this.$refs.query.focus();
    if (this.query) this.find();
  },
  beforeDestroy() { this.searchRun++; this.previewRun++; this.previousFocus?.focus(); },
  methods: {
    onKeydown(event) {
      if (event.key === 'Escape') this.$emit('close');
      if (event.key !== 'Tab') return;
      const controls = this.$refs.dialog.querySelectorAll('button:not(:disabled), input');
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    },
    candidateLabel(song) {
      const artists = (song.artists || song.ar || []).map(artist => artist.name).join(' / ');
      const album = (song.album || song.al)?.name;
      const seconds = Math.floor((song.duration || song.dt || 0) / 1000);
      return [artists, album, seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : ''].filter(Boolean).join(' · ');
    },
    async find() {
      if (!this.query) return;
      const run = this.searchRun = (this.searchRun || 0) + 1;
      this.previewRun = (this.previewRun || 0) + 1;
      this.loading = true;
      this.candidateBusy = false;
      this.selection = null;
      this.selectedId = null;
      this.candidates = [];
      this.error = '';
      try {
        const data = await search({ keywords: this.query, type: 1, limit: 12 });
        if (run !== this.searchRun) return;
        this.candidates = (data.result?.songs || []).filter(song => String(song.id) !== String(this.track.id));
        if (!this.candidates.length) this.error = '没找到其他版本。可以试试只输入歌名。';
      } catch {
        if (run === this.searchRun) this.error = '歌词检索失败，请重试。';
      } finally {
        if (run === this.searchRun) this.loading = false;
      }
    },
    async preview(song) {
      const run = this.previewRun = (this.previewRun || 0) + 1;
      this.selectedId = song.id;
      this.selection = null;
      this.error = '';
      this.candidateBusy = true;
      try {
        const parsed = await fetchLyricVersion(song.id);
        if (run !== this.previewRun) return;
        if (!parsed?.lyric.some(line => !isLyricCredit(line.content))) {
          this.error = '这版没有正文歌词，可以试试其他曲目。';
          return;
        }
        this.selection = { id: song.id, label: song.name + ' · ' + this.candidateLabel(song), parsed };
      } catch {
        if (run === this.previewRun) this.error = '这一版歌词加载失败，请重试。';
      } finally {
        if (run === this.previewRun) this.candidateBusy = false;
      }
    },
  },
};
</script>

<style scoped>
.picker-shade { position: absolute; z-index: 16; inset: 0; display: grid; place-items: center; padding: 16px; background: #0006; backdrop-filter: blur(8px); }
.picker { width: min(100%, 480px); max-height: 90dvh; overflow: auto; color: inherit; background: var(--room-panel); border: 1px solid var(--glass-border); box-shadow: 0 18px 70px #0005; padding: 20px; border-radius: 23px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 15px; }
h2 { font-size: 19px; margin: 0; }
button, input { color: inherit; font: inherit; border: 1px solid var(--glass-border); border-radius: 10px; }
button { padding: 8px 12px; cursor: pointer; }
button:disabled { opacity: .55; cursor: default; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.search-form { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; }
.search-form input { min-width: 0; padding: 8px 10px; background: transparent; }
.picker-note, .picker-error { font-size: 12px; line-height: 1.55; }
.picker-note { color: var(--room-muted); }
.picker-error { color: var(--room-error); }
.candidates { display: grid; gap: 5px; max-height: 26dvh; overflow: auto; padding: 2px; }
.candidates button { display: grid; text-align: left; gap: 4px; overflow-wrap: anywhere; }
.candidates button[aria-pressed=true] { border-color: var(--room-muted); background: var(--glass-hover); }
.candidates span, .lyric-preview small { color: var(--room-muted); font-size: 12px; }
.lyric-preview { border-top: 1px solid var(--glass-border); margin-top: 14px; padding-top: 10px; }
.lyric-preview p { margin: 5px 0; overflow-wrap: anywhere; }
.use-lyrics { margin-top: 8px; font-weight: 650; background: var(--glass-hover); }
</style>
