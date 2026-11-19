<template>
  <div class="notes-page">
    <header><h1>乐评</h1><span class="notes-count">{{ entries.length }}<small>条乐评</small></span></header>
    <div class="notes-tabs" role="group" aria-label="乐评分类">
      <router-link to="/notes" exact :aria-current="mine ? null : 'page'">收录乐评</router-link>
      <router-link :to="{ path: '/notes', query: { view: 'mine' } }" exact :aria-current="mine ? 'page' : null">我的乐评</router-link>
    </div>
    <div class="notes-filter">
      <label><svg-icon icon-class="search" /><input v-model="query" type="search" aria-label="搜索乐评" placeholder="搜歌名、音乐人或正文" /></label>
      <span>{{ visible.length }} 条</span>
    </div>
    <div v-if="visible.length" class="notes-grid">
      <article v-for="entry in visible" :key="entry.key" class="note-entry">
        <router-link :to="entry.to" class="note-card" :aria-label="'阅读 '+entry.recording.title+' 的乐评'">
          <div class="note-cover">
            <img v-if="entry.recording.cover" :src="entry.recording.cover" :alt="(entry.recording.album || entry.recording.title)+' 封面'" loading="lazy" />
            <svg-icon v-else icon-class="list" aria-hidden="true" />
          </div>
          <div class="note-caption">
            <small v-if="entry.recording.artist">{{ entry.recording.artist }}</small>
            <h2>{{ entry.title || entry.recording.title }}</h2>
            <small v-if="entry.title && entry.title !== entry.recording.title">{{ entry.recording.title }}</small>
            <p>{{ entry.paragraphs[0] }}</p>
          </div>
        </router-link>
        <div class="note-actions">
          <span>{{ entry.label }}</span>
          <button type="button" @click="copyReview(entry)">复制全文</button>
        </div>
      </article>
    </div>
    <div v-else class="notes-empty">
      <p v-if="mine && !entries.length">还没有保存的乐评。打开任意歌曲，写一篇或保存 AI 草稿。</p>
      <p v-else>没有找到符合条件的乐评。</p>
    </div>
    <footer>
      <small v-if="mine">保存在此浏览器</small>
      <router-link to="/workbench">回到音乐工作台 ↗</router-link>
    </footer>
  </div>
</template>
<script>
import journal from '@/data/reviewJournal.json';
import request from '@/utils/request';
import { cleanTrack } from '@/utils/localLibrary';
import { copyReview, noteType, readNotes, REVIEW_STORAGE_KEY } from '@/utils/reviews';

const bySong = Object.fromEntries(journal.map(entry => [entry.songId || entry.relatedSongId, entry.recording]));
const publicEntries = journal.map(entry => ({
  ...entry,
  key: entry.id,
  to: entry.songId || entry.relatedSongId ? '/song/' + (entry.songId || entry.relatedSongId) : '/notes/' + entry.id,
  label: entry.relatedSongId ? entry.scopeLabel : 'heinado 收录',
}));

export default {
  name: 'Notes',
  data: () => ({ query: '', saved: [], legacyTracks: {} }),
  computed: {
    mine() { return this.$route.query.view === 'mine'; },
    entries() {
      if (!this.mine) return publicEntries;
      return this.saved.map(note => {
        const track = note.track || this.legacyTracks[note.songId];
        const recording = track ? {
          title: track.name,
          artist: track.ar.map(artist => artist.name).join(' / '),
          album: track.al.name,
          cover: track.al.picUrl,
        } : bySong[note.songId] || { title: '歌曲 ' + note.songId };
        return {
          ...note,
          recording,
          key: note.songId + ':' + note.id,
          to: { path: '/song/' + note.songId, query: { review: note.id } },
          label: noteType(note),
        };
      });
    },
    visible() {
      const query = this.query.toLocaleLowerCase().trim();
      return this.entries.filter(entry => {
        const { title, artist, album } = entry.recording;
        return [entry.key, title, artist, album, entry.title, entry.label, ...entry.paragraphs]
          .join(' ').toLocaleLowerCase().includes(query);
      });
    },
  },
  watch: {
    mine(value) {
      this.query = '';
      if (value) this.refreshNotes();
    },
  },
  mounted() {
    window.addEventListener('storage', this.refreshNotes);
    if (this.mine) this.refreshNotes();
  },
  beforeDestroy() { window.removeEventListener('storage', this.refreshNotes); },
  methods: {
    copyReview(entry) { return copyReview(this, entry); },
    refreshNotes(event) {
      if (!this.mine || (event?.key && event.key !== REVIEW_STORAGE_KEY)) return;
      this.saved = readNotes(localStorage);
      const ids = [...new Set(this.saved.filter(note => !note.track && !bySong[note.songId] && !this.legacyTracks[note.songId]).map(note => note.songId))];
      while (ids.length) {
        const chunk = ids.splice(0, 50);
        request({ url: '/song/detail', params: { ids: chunk.join(',') } }).then(({ songs }) => {
          for (const song of songs || []) {
            const track = cleanTrack(song);
            if (track) this.$set(this.legacyTracks, String(track.id), track);
          }
        }).catch(() => { /* Older notes stay readable by song number. */ });
      }
    },
  },
};
</script>
<style lang="scss" scoped>
.notes-page { padding:30px 0 55px;color:var(--color-text); }header { display:flex;justify-content:space-between;align-items:center;gap:30px;padding:15px 0 36px; }h1 { font-size:clamp(29px,3.5vw,46px);letter-spacing:-1.5px;line-height:1.3;margin:0; }.notes-count { font-size:56px;font-weight:650;line-height:1;display:flex;flex-direction:column;gap:12px;text-align:right;color:#a52d40; }.notes-count small { font-size:10px;letter-spacing:1px;color:var(--color-text); }
.notes-filter { display:flex;justify-content:space-between;align-items:center;border-top:1px solid #8883;border-bottom:1px solid #8883;padding:14px 0;margin-bottom:30px;gap:18px; }.notes-filter label { display:flex;align-items:center;gap:14px;flex:1;min-width:0; }.notes-filter .svg-icon { width:16px;height:16px;opacity:.45; }input { width:100%;min-width:0;font-size:13px;color:inherit;background:transparent;border:0;padding:5px 0; }input::placeholder { color:inherit;opacity:.45; }.notes-filter>span { font-size:11px;opacity:.5;white-space:nowrap; }.notes-grid { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:35px 26px; }.note-card { display:block;min-width:0;color:inherit; }.note-cover { position:relative;overflow:hidden;aspect-ratio:1;background:#8882;border-radius:4px; }.note-cover .svg-icon { display:block;margin:38% auto;width:24%;height:24%;opacity:.28; }.note-cover img { display:block;width:100%;height:100%;object-fit:cover;transition:transform .4s; }.note-card:hover .note-cover img { transform:scale(1.035); }.note-card:hover .note-cover>span,.note-card:focus-visible .note-caption { padding-top:18px; }.note-caption>small { font-size:11px;opacity:.6; }h2 { font-size:20px;line-height:1.35;margin:8px 0 12px;overflow-wrap:anywhere; }.note-caption>p { font-size:12px;line-height:1.9;opacity:.65;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0; }footer { margin-top:44px;border-top:1px solid #8883;padding-top:18px;display:flex;justify-content:space-between;gap:24px;font-size:11px;line-height:1.9;opacity:.6; }footer a { white-space:nowrap;color:inherit; }.notes-empty { padding:40px 0;font-size:14px;opacity:.6; }a:focus-visible,input:focus-visible { outline:2px solid #b63549;outline-offset:5px; }
@media(max-width:1100px) { .notes-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } }
@media(max-width:767px) { .notes-page { padding-top:5px; }header { gap:14px;padding-bottom:20px; }.notes-count { font-size:38px; }.notes-count small { font-size:8px; }.notes-grid { grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 16px; }h2 { font-size:17px; }.note-caption { padding-top:12px; }.note-caption>p { font-size:11px; }footer { flex-direction:column;gap:10px; } }
@media(prefers-reduced-motion:reduce) { .note-cover img,.note-card:hover .note-cover img { transform:none; } }
.notes-tabs { display:flex;gap:20px;margin-bottom:10px; }
.notes-tabs a { color:inherit;padding:8px 4px;border-bottom:2px solid transparent; }
.notes-tabs [aria-current="page"] { border-color:var(--color-primary);font-weight:650; }
.note-entry { display:flex;flex-direction:column;min-width:0; }
.note-card { flex:1; }
.note-actions { display:flex;align-items:center;justify-content:space-between;gap:10px;border-top:1px solid #8883;margin-top:14px;font-size:11px; }
.note-actions span { opacity:.7; }
.note-actions button { color:inherit;cursor:pointer;min-height:40px;white-space:nowrap; }
.notes-empty p { margin:0;line-height:1.8; }
</style>
