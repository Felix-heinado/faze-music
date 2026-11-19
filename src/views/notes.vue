<template>
  <div class="notes-page">
    <header><h1>heinado 的乐评</h1><span class="notes-count">{{ entries.length }}<small>条乐评</small></span></header>
    <div class="notes-filter"><label><svg-icon icon-class="search" /><input v-model="query" type="search" aria-label="搜索乐评" placeholder="找一首歌、一位音乐人，或一句听感" /></label><span>{{ visible.length }} 条</span></div>
    <div class="notes-grid">
      <router-link v-for="entry in visible" :key="entry.id" :to="'/song/' + (entry.songId || entry.relatedSongId)" class="note-card" :aria-label="'阅读 '+entry.recording.title+' 的乐评'">
        <div class="note-cover"><img :src="entry.recording.cover+'?param=500y500'" :alt="entry.recording.album+' 封面'" loading="lazy" /><span>READ NOTES ↗</span></div>
        <div class="note-caption"><small>{{ entry.recording.artist }}</small><h2>{{ entry.recording.title }}</h2><p>{{ entry.paragraphs[0] }}</p><div><span>heinado</span><span aria-hidden="true">↗</span></div></div>
      </router-link>
    </div>
    <p v-if="!visible.length" class="notes-empty">还没找到这句听感，换个词试试。</p>
    <footer><router-link to="/workbench">回到音乐工作台 ↗</router-link></footer>
  </div>
</template>
<script>
import journal from '@/data/reviewJournal.json';

export default {
  name: 'Notes',
  data: () => ({ query: '', entries: journal }),
  computed: {
    visible() {
      const query = this.query.toLocaleLowerCase().trim();
      return this.entries.filter(entry => {
        const { title, artist, album } = entry.recording;
        return [entry.id, title, artist, album, entry.scopeLabel, ...entry.paragraphs]
          .join(' ').toLocaleLowerCase().includes(query);
      });
    },
  },
};
</script>
<style lang="scss" scoped>
.notes-page { padding:30px 0 55px;color:var(--color-text); }header { display:flex;justify-content:space-between;align-items:center;gap:30px;padding:15px 0 36px; }h1 { font-size:clamp(29px,3.5vw,46px);letter-spacing:-1.5px;line-height:1.3;margin:0; }.notes-count { font-size:56px;font-weight:650;line-height:1;display:flex;flex-direction:column;gap:12px;text-align:right;color:#a52d40; }.notes-count small { font-size:10px;letter-spacing:1px;color:var(--color-text); }
.notes-filter { display:flex;justify-content:space-between;align-items:center;border-top:1px solid #8883;border-bottom:1px solid #8883;padding:14px 0;margin-bottom:30px;gap:18px; }.notes-filter label { display:flex;align-items:center;gap:14px;flex:1;min-width:0; }.notes-filter .svg-icon { width:16px;height:16px;opacity:.45; }input { width:100%;min-width:0;font-size:13px;color:inherit;background:transparent;border:0;padding:5px 0; }input::placeholder { color:inherit;opacity:.45; }.notes-filter>span { font-size:11px;opacity:.5;white-space:nowrap; }.notes-grid { display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:35px 26px; }.note-card { display:block;min-width:0;color:inherit; }.note-cover { position:relative;overflow:hidden;aspect-ratio:1;background:#8882;border-radius:4px; }.note-cover img { display:block;width:100%;height:100%;object-fit:cover;transition:transform .4s; }.note-cover>span { position:absolute;bottom:12px;right:12px;background:#15151bd9;color:#fff;font-size:9px;letter-spacing:1px;padding:9px 12px;border-radius:20px;opacity:0;transition:opacity .2s; }.note-card:hover .note-cover img { transform:scale(1.035); }.note-card:hover .note-cover>span,.note-card:focus-visible .note-cover>span { opacity:1; }.note-caption { padding-top:18px; }.note-caption>small { font-size:11px;opacity:.6; }h2 { font-size:20px;line-height:1.35;margin:8px 0 12px;overflow-wrap:anywhere; }.note-caption>p { font-size:12px;line-height:1.9;opacity:.65;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;margin:0; }.note-caption>div { display:flex;justify-content:space-between;border-top:1px solid #8883;padding-top:13px;margin-top:17px;font-size:10px;opacity:.5; }footer { margin-top:44px;border-top:1px solid #8883;padding-top:18px;display:flex;justify-content:space-between;gap:24px;font-size:11px;line-height:1.9;opacity:.6; }footer a { white-space:nowrap;color:inherit; }.notes-empty { padding:40px 0;font-size:14px;opacity:.6; }a:focus-visible,input:focus-visible { outline:2px solid #b63549;outline-offset:5px; }
@media(max-width:1100px) { .notes-grid { grid-template-columns:repeat(3,minmax(0,1fr)); } }
@media(max-width:767px) { .notes-page { padding-top:5px; }header { gap:14px;padding-bottom:20px; }.notes-count { font-size:38px; }.notes-count small { font-size:8px; }.notes-grid { grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 16px; }h2 { font-size:17px; }.note-caption { padding-top:12px; }.note-caption>p { font-size:11px; }.note-cover>span { opacity:1;font-size:7px;padding:7px 9px;bottom:8px;right:8px; }footer { flex-direction:column;gap:10px; } }
@media(prefers-reduced-motion:reduce) { .note-cover img,.note-cover>span { transition:none; }.note-card:hover .note-cover img { transform:none; } }
</style>
