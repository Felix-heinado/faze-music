<template>
  <article class="song-detail" data-theme="dark" aria-label="歌曲详情" :class="{ 'without-player': !player.enabled }">
    <div class="detail-backdrop" :style="backgroundStyle" aria-hidden="true"></div>
    <div class="detail-shade" aria-hidden="true"></div>
    <div ref="scroll" class="detail-scroll">
      <header class="detail-topbar"><button aria-label="返回上一页" @click="back">← <span>返回</span></button><router-link to="/">Heina<span> / </span>SONG NOTES</router-link><button :disabled="!track" @click="openImmersive">沉浸播放 ↗</button></header>
      <div v-if="loading && !track" class="detail-state" role="status">正在打开这首歌的故事…</div>
      <div v-else-if="error" class="detail-state" role="alert"><p>{{ error }}</p><button @click="load">重新加载 ↻</button></div>
      <template v-else-if="track">
        <div class="detail-grid">
          <section class="detail-artwork" aria-label="封面与当前歌词">
            <img class="detail-cover" :src="cover" :alt="track.name + ' 原始专辑封面'" />
            <div class="detail-lyric" :class="{ 'text-lyric': !lyrics.timed }" aria-live="off">
              <small>{{ lyricLabel }}</small>
              <a v-if="lyrics.publishedSource" class="published-lyric-source" :href="lyrics.publishedSource.url" target="_blank" rel="noopener noreferrer">{{ lyrics.publishedSource.label }} ↗</a>
              <template v-if="lyrics.lyric.length">
                <template v-if="lyrics.timed">
                  <p v-if="activeLine" :key="activeLine.rawTime" class="current-lyric">{{ activeLine.content }}</p>
                  <p v-else class="current-lyric prelude">{{ isCurrent ? '前奏，静静听。' : lyrics.lyric[0].content }}</p>
                  <p v-if="translation" class="detail-translation">{{ translation }}</p>
                  <p v-if="nextLine && isCurrent" class="next-lyric">{{ nextLine.content }}</p>
                </template>
                <div v-else class="detail-text-lyrics" tabindex="0" aria-label="文本歌词，上下滚动查看"><p v-for="line in lyrics.lyric" :key="line.rawTime">{{ line.content }}</p></div>
              </template>
              <p v-else class="lyric-empty">{{ lyricError ? '歌词暂时未能加载' : lyrics.instrumental ? '纯音乐，静静听。' : lyricLoading ? '正在加载歌词…' : '暂无歌词' }}</p>
              <button v-if="lyricError" @click="loadLyrics">重试歌词 ↻</button>
            </div>
          </section>
          <section class="detail-info">
            <div class="detail-eyebrow">歌曲详情 <span>NO. {{ track.id }}</span></div>
            <h1>{{ track.name }}</h1>
            <div class="detail-artists"><template v-for="(artist,index) in track.ar"><router-link v-if="artist.id" :key="artist.id" :to="'/artist/'+artist.id">{{ artist.name }}</router-link><span v-else :key="'artist-'+index">{{ artist.name }}</span><span v-if="index < track.ar.length-1" :key="'slash-'+index" class="artist-slash"> / </span></template></div>
            <dl><div v-for="row in rows" :key="row.label" class="detail-row"><dt>{{ row.label }}</dt><dd :class="{ missing: row.missing }"><router-link v-if="row.label === '专辑' && track.al.id" :to="'/album/'+track.al.id">{{ row.value }}</router-link><template v-else>{{ row.value || '暂无资料' }}</template></dd></div></dl>
            <div class="detail-actions"><button class="detail-play" @click="play"><svg-icon :icon-class="isCurrent && player.playing ? 'pause' : 'play'" />{{ isCurrent && player.playing ? '暂停播放' : isCurrent ? '继续播放' : '播放这首歌' }}</button><button @click="openImmersive">进入沉浸播放 ↗</button><button @click="openMyReviews">我的乐评 ↓</button></div>
            <p class="detail-source">{{ metadataLoading ? '正在补充歌曲资料…' : metadataPartial ? '部分资料暂未加载，可重试补充。' : '歌曲资料来自网易云音乐；缺失信息保留为空。' }} <button v-if="metadataPartial" @click="loadMetadata">重新获取 ↻</button></p>
          </section>
        </div>
        <SongReview :key="track.id" :track="track" />
        <footer class="detail-footer"><span>HEINA RADIO</span><router-link v-if="player.currentTrackID && !isCurrent" :to="'/song/'+player.currentTrackID">查看正在播放的歌曲 ↗</router-link></footer>
      </template>
    </div>
  </article>
</template>
<script>
import { mapState } from 'vuex';
import request from '@/utils/request';
import { parseLyricResponse } from '@/utils/lyrics';
import { getFallbackLyrics } from '@/api/track';
import { bestLyricVersion, prepareLyricLines } from '@/utils/listeningLyrics';
import { songDetailRows } from '@/utils/songDetails';
import SongReview from '@/components/SongReview.vue';
const emptyLyrics = () => ({ lyric: [], tlyric: [], timed: false, instrumental: false });
export default {
  name: 'SongDetail',
  components: { SongReview },
  data: () => ({ track: null, album: {}, wiki: {}, rawLyric: '', lyrics: emptyLyrics(), loading: true, error: '', lyricLoading: false, lyricError: false, metadataLoading: false, metadataPartial: false, seconds: 0 }),
  computed: {
    ...mapState(['player']),
    songId() { return String(this.$route.params.id); },
    isCurrent() { return String(this.player.currentTrackID) === this.songId; },
    cover() { return this.track?.al?.picUrl ? this.track.al.picUrl.replace(/^http:/, 'https:') + '?param=1000y1000' : ''; },
    backgroundStyle() { return this.cover ? { backgroundImage: `url("${this.cover}")` } : {}; },
    rows() { return songDetailRows(this.track, this.album, this.wiki, this.rawLyric); },
    preparedLines() { return prepareLyricLines(this.lyrics.lyric, this.lyrics.wordLines || [], this.lyrics.tlyric, []); },
    activeIndex() { if (!this.isCurrent || !this.lyrics.timed) return -1; return this.preparedLines.findIndex((line,index,all) => this.seconds >= line.time && (!all[index+1] || this.seconds < all[index+1].time)); },
    activeLine() { return this.preparedLines[this.activeIndex]; },
    nextLine() { return this.preparedLines[this.activeIndex+1]; },
    translation() { return this.$store.state.settings.showLyricsTranslation ? this.activeLine?.translation : ''; },
    lyricLabel() { return !this.lyrics.lyric.length ? 'LYRICS' : !this.lyrics.timed ? '文本歌词 · 暂无时间轴' : !this.isCurrent ? '播放后歌词随进度显示' : this.lyrics.timingSource === 'audio-aligned' ? '此刻歌词 · 音频对齐' : '此刻歌词'; },
  },
  watch: { songId() { this.$refs.scroll.scrollTop = 0; this.load(); } },
  mounted() { this.load(); this.clock = setInterval(() => { this.seconds = this.isCurrent ? this.player.seek(null, false) || 0 : 0; }, 80); },
  beforeDestroy() { this.generation++; this.metadataGeneration++; this.lyricGeneration++; clearInterval(this.clock); },
  methods: {
    back() { if (window.history.length > 1) this.$router.back(); else this.$router.push('/'); },
    async load() {
      const generation = this.generation = (this.generation || 0) + 1;
      this.metadataGeneration = (this.metadataGeneration || 0) + 1;
      this.lyricGeneration = (this.lyricGeneration || 0) + 1;
      const id = this.songId;
      this.track = null; this.album = {}; this.wiki = {}; this.rawLyric = ''; this.lyrics = emptyLyrics(); this.error = ''; this.loading = true; this.metadataPartial = false;
      if (!/^\d+$/.test(id)) { this.error = '没有找到这首歌'; this.loading = false; return; }
      try {
        const result = await request({ url: '/song/detail', params: { ids: id } });
        if (generation !== this.generation) return;
        if (!result.songs?.length) throw new Error('missing');
        this.track = result.songs[0]; this.loadMetadata(); this.loadLyrics();
      } catch { if (generation === this.generation) this.error = '歌曲详情暂时无法读取，请稍后重试。'; }
      finally { if (generation === this.generation) this.loading = false; }
    },
    async loadMetadata() {
      if (!this.track) return;
      const id = this.songId, albumId = this.track.al?.id;
      const generation = this.metadataGeneration = (this.metadataGeneration || 0) + 1;
      this.metadataLoading = true;
      const results = await Promise.allSettled([request({ url: '/song/wiki/summary', params: { id } }), albumId ? request({ url: '/album', params: { id: albumId } }) : Promise.resolve({ album: {} })]);
      if (id !== this.songId || generation !== this.metadataGeneration) return;
      if (results[0].status === 'fulfilled') this.wiki = results[0].value;
      if (results[1].status === 'fulfilled') this.album = results[1].value.album || {};
      this.metadataPartial = results.some(result => result.status === 'rejected'); this.metadataLoading = false;
    },
    async loadLyrics() {
      const id = this.songId, generation = this.lyricGeneration = (this.lyricGeneration || 0) + 1;
      this.lyricLoading = true; this.lyricError = false;
      const results = await Promise.allSettled(['/lyric', '/lyric/new'].map(url => request({ url, params: { id } })));
      if (id !== this.songId || generation !== this.lyricGeneration) return;
      const successful = results.filter(result => result.status === 'fulfilled').map(result => result.value);
      const original = bestLyricVersion(successful.map(data => parseLyricResponse(data, id)));
      const lyrics = await getFallbackLyrics(id, original);
      if (id !== this.songId || generation !== this.lyricGeneration) return;
      this.lyrics = lyrics || original || emptyLyrics();
      this.rawLyric = successful.map(data => data.lrc?.lyric || '').join('\n');
      this.lyricError = !lyrics && !successful.length; this.lyricLoading = false;
    },
    play() { if (this.isCurrent) this.player.playOrPause(); else this.player.replacePlaylist([Number(this.songId)], 0, 'song', Number(this.songId)); },
    openMyReviews() {
      const section = this.$refs.scroll.querySelector('#my-reviews');
      section?.scrollIntoView({ block: 'start' });
      section?.focus({ preventScroll: true });
    },
    openImmersive() { if (!this.isCurrent) this.play(); this.$store.commit('toggleLyrics'); },
  },
};
</script>
<style lang="scss" scoped>
.published-lyric-source { margin-inline-start: 12px; font-size: 11px; text-decoration: underline; text-underline-offset: 3px; }
.song-detail { position:fixed;inset:0 0 64px;z-index:110;background:#252627;color:#f7f5f0;isolation:isolate; }.song-detail.without-player { bottom:0; }
.detail-backdrop,.detail-shade { position:absolute;inset:0;z-index:-1;pointer-events:none; }.detail-backdrop { background-size:cover;background-position:center 42%;opacity:.43;filter:saturate(.65); }.detail-shade { background:linear-gradient(115deg,#1b1c20b0,#26272b91 60%,#1b1c20c2),linear-gradient(0deg,#191a1fea,transparent 65%); }
.detail-scroll { height:100%;overflow:auto;overscroll-behavior:contain;padding:0 max(6vw,24px) 26px;scrollbar-width:thin;scrollbar-color:#ffffff35 transparent; } button,a { color:inherit; } button { cursor:pointer; } button:disabled { opacity:.35;cursor:default; } button:focus-visible,a:focus-visible,.detail-text-lyrics:focus-visible { outline:2px solid #f3e2cf;outline-offset:6px; }
.detail-topbar { display:flex;align-items:center;justify-content:space-between;height:80px;border-bottom:1px solid #ffffff1c;margin-bottom:38px;font-size:12px; }.detail-topbar>a { font-size:11px;font-weight:650;letter-spacing:3px; }.detail-topbar>a span { opacity:.35;margin:0 12px; }.detail-topbar button { padding:12px 0;font-size:12px; }.detail-topbar button span { margin-left:9px;opacity:.65; }
.detail-grid { display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:clamp(36px,7vw,120px);max-width:1100px;margin:auto; }.detail-cover { width:100%;aspect-ratio:1;object-fit:cover;display:block;border-radius:3px;box-shadow:0 14px 45px #0003; }.detail-artwork { min-width:0; }.detail-lyric { text-align:center;padding:24px 8px 8px;min-height:134px; }.detail-lyric>small { font-size:9px;letter-spacing:2px;color:#ffffff73; }.current-lyric { font-size:clamp(18px,1.9vw,27px);font-weight:650;line-height:1.6;margin:12px 0 3px;text-wrap:pretty;animation:lyric-in .35s ease; }.detail-translation { font-size:14px;line-height:1.6;opacity:.74; }.next-lyric { font-size:13px;line-height:1.6;opacity:.38;margin:7px 0; }.lyric-empty,.prelude { opacity:.6; }.detail-text-lyrics { margin-top:12px;max-height:145px;overflow:auto;mask-image:linear-gradient(#000 80%,transparent);scrollbar-width:thin; }.detail-text-lyrics p { font-size:17px;line-height:1.8;margin:2px 0; }.detail-lyric>button { margin-top:12px;font-size:12px;text-decoration:underline; }
.detail-info { padding-top:3px; }.detail-eyebrow { font-size:12px;letter-spacing:2px;opacity:.7;display:flex;gap:20px;align-items:center; }.detail-eyebrow span { margin-left:auto;font-size:9px;letter-spacing:1px;opacity:.55; } h1 { font-size:clamp(30px,3vw,48px);font-weight:650;letter-spacing:-1px;line-height:1.25;margin:24px 0 12px;overflow-wrap:anywhere; }.detail-artists { font-size:15px;color:#ffffffa8;line-height:1.7; }.artist-slash { opacity:.45; }.detail-info dl { margin:28px 0 24px; }.detail-row { display:grid;grid-template-columns:50px minmax(0,1fr);gap:20px;align-items:baseline;padding:13px 0;border-bottom:1px solid #ffffff12;font-size:15px;line-height:1.6; }.detail-row dt { color:#ffffff8c;font-size:13px; }.detail-row dd { margin:0;overflow-wrap:anywhere; }.detail-row dd.missing { font-size:12px;opacity:.35; }.detail-actions { display:flex;flex-wrap:wrap;align-items:center;gap:22px; }.detail-actions button { font-size:12px; }.detail-play { display:flex;align-items:center;gap:10px;background:#f2eee6;color:#252527;padding:13px 21px;border-radius:30px;font-weight:650; }.detail-play .svg-icon { width:12px;height:12px; }.detail-source { font-size:10px;line-height:1.8;margin-top:16px;opacity:.45; }.detail-source button { text-decoration:underline;font-size:10px; }
.detail-review { max-width:1240px;margin:30px auto 0;padding:26px 0 18px;border-top:1px solid #ffffff33; }.review-heading { display:flex;align-items:center;justify-content:space-between;gap:20px; }.review-heading h2 { font-size:17px;font-weight:500;margin:0; }.review-heading h2 span { font-size:9px;letter-spacing:2px;margin-left:10px;opacity:.35; }.review-heading>small { font-size:10px;opacity:.45; }.detail-review h3 { font-size:22px;margin:25px 0 15px; }.detail-review>p { font-size:16px;line-height:1.95;max-width:100ch; }.review-pending { display:flex;align-items:center;gap:22px;padding:20px 0 8px; }.review-mark { font:70px Georgia,serif;color:#ffffff33;height:55px; }.review-pending p { font-size:16px;line-height:1.7;margin:0 0 7px; }.review-pending small { font-size:11px;opacity:.4; }.detail-footer { max-width:1240px;margin:20px auto 0;display:flex;justify-content:space-between;gap:20px;border-top:1px solid #ffffff13;padding-top:18px;font-size:9px;letter-spacing:1px;color:#ffffff4d; }.detail-state { display:grid;place-content:center;min-height:60vh;text-align:center;gap:20px; }.detail-state button { text-decoration:underline;font-size:14px; }
@keyframes lyric-in { from { opacity:.35;transform:translateY(5px); } to { opacity:1;transform:translateY(0); } }
@media(min-width:1500px) { .detail-grid { grid-template-columns:460px minmax(0,1fr); } }
@media(max-width:767px) { .song-detail { bottom:76px; }.detail-scroll { padding:0 22px 25px; }.detail-topbar { height:64px;margin-bottom:24px;font-size:11px; }.detail-topbar>a { font-size:9px;letter-spacing:1.5px; }.detail-topbar>a span { margin:0 4px; }.detail-topbar button { font-size:10px; }.detail-grid { grid-template-columns:1fr;gap:24px; }.detail-artwork { max-width:440px;width:100%;margin:auto; }.detail-cover { max-width:360px;margin:auto; }.detail-lyric { padding-top:20px;min-height:110px; }.current-lyric { font-size:21px; }.detail-info h1 { margin-top:16px;font-size:32px; }.detail-row { font-size:14px;padding:11px 0; }.detail-info dl { margin-top:22px; }.detail-review { margin-top:26px; }.review-heading h2 span { display:none; }.review-pending p { font-size:14px; }.review-pending small { font-size:10px; }.detail-footer { font-size:8px;line-height:1.7; }.detail-eyebrow span { font-size:8px; } }
@media(prefers-reduced-motion:reduce) { .current-lyric { animation:none; } }
</style>
