<template>
  <article v-if="entry" class="original-note">
    <router-link class="note-back" to="/notes">← 乐评</router-link>
    <div class="original-layout">
      <aside><img :src="entry.recording.cover+'?param=700y700'" :alt="entry.recording.album+' 封面'" /><small>HEINA RADIO / {{ entry.id }}</small><router-link v-if="entry.songId" :to="'/song/'+entry.songId">打开对应歌曲 ↗</router-link><a v-else-if="entry.recordingLink" :href="entry.recordingLink.url" target="_blank" rel="noopener noreferrer">{{ entry.recordingLink.label }} ↗</a><router-link v-if="entry.relatedSongId" :to="'/song/' + entry.relatedSongId">在 Heina Radio 播放重制版 ↗</router-link><router-link v-else-if="!entry.songId && entry.albumId" :to="'/album/'+entry.albumId">打开已确认的专辑 ↗</router-link></aside>
      <div class="original-copy"><small>{{ entry.recording.artist }}</small><h1>{{ entry.recording.title }}</h1><p class="scope-label">{{ entry.scopeLabel }}</p>
        <div class="original-prose"><p v-for="(paragraph,index) in entry.paragraphs" :key="index">{{ paragraph }}</p></div>
        <button class="copy-note" type="button" @click="copy">复制全文</button>
        <p class="source-note">{{ entry.sourceNote }}</p>
        <div class="match-note"><h2>曲目与版本</h2><p>{{ entry.matchNote }}</p><p v-if="entry.catalogNote">{{ entry.catalogNote }}</p><small>原文按截图保留；缺字未补写，评价中的背景陈述未逐项重新核实。</small></div>
      </div>
    </div>
  </article>
  <div v-else class="original-note"><h1>找不到这篇乐评</h1><router-link to="/notes">返回乐评 ↗</router-link></div>
</template>
<script>
import journal from '@/data/reviewJournal.json';
import { copyReview } from '@/utils/reviews';

export default {
  name: 'OriginalNote',
  computed: { entry() { return journal.find(entry => entry.id === this.$route.params.id); } },
  methods: { copy() { return copyReview(this, this.entry); } },
};
</script>
<style lang="scss" scoped>
.copy-note { color:inherit;cursor:pointer;min-height:38px;font-size:12px;text-decoration:underline;text-underline-offset:3px; }
.original-note { padding:28px 0 65px;color:var(--color-text); }.note-back { display:inline-block;font-size:12px;color:inherit;opacity:.65;margin-bottom:35px; }.original-layout { display:grid;grid-template-columns:minmax(220px,340px) minmax(0,1fr);gap:65px; }aside img { width:100%;aspect-ratio:1;object-fit:cover;display:block;border-radius:5px;background:#8882; }aside small { display:block;font-size:10px;letter-spacing:2px;opacity:.5;margin:20px 0; }aside a { font-size:12px;color:#a52d40;line-height:1.8; }.original-copy>small { font-size:12px;opacity:.6; }h1 { font-size:clamp(25px,3vw,40px);line-height:1.4;letter-spacing:-.7px;margin:12px 0 15px;overflow-wrap:anywhere; }.scope-label { color:#a52d40;font-size:12px;line-height:1.7; }.original-prose { margin-top:30px;max-width:72ch; }.original-prose p { font-size:16px;line-height:2.15;white-space:pre-line;overflow-wrap:anywhere; }.source-note { font-size:11px;line-height:1.8;opacity:.55;margin-top:25px; }.match-note { border-top:1px solid #8883;margin-top:30px;padding-top:20px; }h2 { font-size:13px;font-weight:500; }.match-note p { font-size:12px;line-height:1.95;opacity:.75; }.match-note small { font-size:11px;opacity:.55;line-height:1.8; }a:focus-visible { outline:2px solid #b63549;outline-offset:5px; }
@media(max-width:767px) { .original-layout { grid-template-columns:1fr;gap:30px; }aside { max-width:320px; }h1 { font-size:28px; }.original-prose p { font-size:15px; }.original-note { padding-top:10px; } }
</style>
