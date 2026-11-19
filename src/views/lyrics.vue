<template>
  <div class="lyrics-page listening-room" :class="{ 'vinyl-room': vinyl, 'day-room': roomTheme === 'light', 'transparent-glass': !glassOpacity }" :data-theme="roomTheme" :style="roomStyle">
    <svg v-if="vinyl" class="glass-filters" width="0" height="0" aria-hidden="true" focusable="false">
      <filter id="faze-glass-lens" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="7" result="glass-noise" />
        <feDisplacementMap in="SourceGraphic" in2="glass-noise" scale="3" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
    <div class="room-artwork-bg" aria-hidden="true">
      <div :style="{ backgroundImage: bgImageUrl ? `url(${bgImageUrl})` : '' }"></div>
    </div>
    <header class="room-header" @click.stop>
      <div class="room-header-start">
        <button class="room-exit glass-control" aria-label="收起沉浸播放页" @click="toggleLyrics"><svg-icon icon-class="arrow-down" /></button>
        <span class="room-brand">FAZE<span>.</span><small>{{ vinyl ? 'VINYL ROOM' : 'THE LISTENING ROOM' }}</small></span>
      </div>
      <div class="room-header-actions">
        <button class="glass-control layout-toggle" :aria-label="vinyl ? '切换到耳机律动' : '切换到唱片机'" @click="setPreference('listeningRoomLayout', vinyl ? 'headphones' : 'vinyl')">{{ vinyl ? '耳机律动' : '唱片机' }}</button>
        <button class="glass-control" aria-label="切换白昼和暗夜" :title="roomTheme === 'dark' ? '切换到白昼' : '切换到暗夜'" @click="setPreference('listeningRoomTheme', roomTheme === 'light' ? 'dark' : 'light')">{{ roomTheme === 'dark' ? '☼' : '☾' }}</button>
        <button class="glass-control" aria-label="播放器设置" :aria-expanded="panel === 'appearance'" @click="togglePanel('appearance')"><svg-icon icon-class="settings" /></button>
        <button class="glass-control" :aria-label="isFullscreen ? '退出全屏' : '进入全屏'" @click="fullscreen"><svg-icon :icon-class="isFullscreen ? 'fullscreen-exit' : 'fullscreen'" /></button>
      </div>
      <div v-if="panel === 'appearance'" class="room-popover glass-control" @keydown.esc.stop="panel = ''">
        <listening-room-preferences />
      </div>
    </header>
    <div ref="stage" class="room-stage">
      <div ref="coverSide" class="room-cover-side">
        <vinyl-turntable v-if="vinyl" :cover="imageUrl" :album="album.name" :playing="showLyrics && player.playing" :progress="player.progress" :duration="player.currentTrackDuration" />
        <div v-else class="room-cover" :class="{ playing: player.playing }">
          <img v-if="imageUrl" :src="imageUrl" :alt="album.name + ' 专辑封面'" />
        </div>
        <span class="room-cover-caption"><b>{{ album.name }}</b><span>{{ vinyl ? '33⅓ RPM' : 'FAZE UP' }} / {{ player.playing ? 'NOW PLAYING' : 'PAUSED' }}</span></span>
      </div>
      <div ref="visualSide" class="room-visual-side" :class="{ 'glass-control': vinyl }">
        <component :is="vinyl ? 'div' : 'HeadphoneVisualizer'" class="room-playback" v-bind="vinyl ? {} : { active: showLyrics, light: roomTheme === 'light' }">
          <div class="room-track-caption">
            <img v-if="vinyl && imageUrl" :src="imageUrl" alt="" />
            <div class="room-track-text"><strong :title="currentTrack.name">{{ currentTrack.name }}</strong><span :title="artist.name">{{ artist.name }}</span></div>
          </div>
          <div class="room-transport">
            <div class="media-controls room-controls">
              <button :aria-label="player.repeatMode === 'one' ? '单曲循环' : '切换循环'" :class="{ active: player.repeatMode !== 'off' }" @click="switchRepeatMode"><svg-icon :icon-class="player.repeatMode === 'one' ? 'repeat-1' : 'repeat'" /></button>
              <button aria-label="上一首" @click="playPrevTrack"><svg-icon icon-class="previous" /></button>
              <button id="play" :aria-label="player.playing ? '暂停' : '播放'" @click="playOrPause"><svg-icon :icon-class="player.playing ? 'pause' : 'play'" /></button>
              <button aria-label="下一首" @click="playNextTrack"><svg-icon icon-class="next" /></button>
              <button aria-label="随机播放" :class="{ active: player.shuffle }" @click="switchShuffle"><svg-icon icon-class="shuffle" /></button>
            </div>
            <div class="progress-bar room-progress">
              <span class="room-time">{{ formatTrackTime(player.progress) || '0:00' }}</span>
              <vue-slider v-model="player.progress" :min="0" :max="player.currentTrackDuration" :interval="1" :drag-on-click="true" :duration="0" :dot-size="9" :height="3" :tooltip-formatter="formatTrackTime" :lazy="true" :silent="true" aria-label="播放进度" />
              <span class="room-time">{{ formatTrackTime(player.currentTrackDuration) }}</span>
            </div>
          </div>
        </component>
        <div class="room-tools">
          <button v-if="!vinyl" :aria-pressed="showWaveform" @click="showWaveform = !showWaveform">{{ showWaveform ? '收起音频波形' : '展开音频波形' }}</button>
          <router-link :to="'/song/' + currentTrack.id" @click.native="toggleLyrics">歌曲详情 ↗</router-link>
          <router-link to="/workbench" @click.native="toggleLyrics">播放工作台 ↗</router-link>
          <button aria-label="切换静音" @click="player.mute()"><svg-icon :icon-class="player.volume === 0 ? 'volume-mute' : 'volume'" /></button>
        </div>
        <audio-waveform v-if="!vinyl && showWaveform" />
      </div>
    </div>
    <section ref="lyricSection" class="room-lyric-section" aria-label="动态歌词">
      <div class="lyric-toolbar" @click.stop>
        <span class="lyric-status" :title="lyricCaption">{{ lyricCaption }}</span>
        <a v-if="publishedLyricSource" class="published-lyric-source" :href="publishedLyricSource.url" target="_blank" rel="noopener noreferrer">{{ publishedLyricSource.label }} ↗</a>
        <button type="button" class="glass-control" aria-label="歌词选项" :aria-expanded="panel === 'lyrics'" @click="togglePanel('lyrics')">歌词 <span aria-hidden="true">⋯</span></button>
        <div v-if="panel === 'lyrics'" class="room-popover lyric-popover glass-control" @keydown.esc.stop="panel = ''">
          <label class="layer-option">显示内容
            <select :value="settings.listeningRoomLyricLayers" @change="setPreference('listeningRoomLyricLayers', $event.target.value)">
              <option value="all">原文与全部对照</option>
              <option value="translation">原文与译文</option>
              <option value="romanization">原文与罗马音</option>
              <option value="original">仅原文</option>
            </select>
          </label>
          <button v-if="!noLyric" :disabled="subtitlesBusy || !!subtitleCache" @click="generateSubtitles">{{ subtitlesBusy ? '正在逐句翻译…' : subtitleCache ? '中英译文已保存' : '生成中英译文 · AI' }}</button>
          <small v-if="!noLyric && !subtitleCache">使用当前保存的 AI 额度</small>
          <p v-if="subtitlesError" class="lyric-notice" role="alert">{{ subtitlesError }}</p>
          <div v-if="lyricsTimed && !noLyric" class="lyric-offset">
            <label for="room-lyric-offset">歌词延后 (ms)</label>
            <div class="offset-controls">
              <button type="button" aria-label="歌词提前 100 毫秒" @click="setOffset(lyricOffset - 100)">−100</button>
              <input id="room-lyric-offset" type="number" min="-30000" max="30000" step="1" :value="lyricOffset" @change="onOffsetInput" />
              <button type="button" aria-label="歌词延后 100 毫秒" @click="setOffset(lyricOffset + 100)">+100</button>
              <button type="button" @click="setOffset(0)">复位</button>
            </div>
            <small>快捷键 [ / ] 调整 100 ms，反斜杠复位</small>
          </div>
          <div class="lyric-source-actions">
            <button @click="openLyricSearch">换一版歌词</button>
            <button @click="$refs.lyricFile.click()">导入 LRC</button>
            <button :disabled="noLyric" @click="shareLyrics">分享歌词 ↗</button>
          </div>
          <p v-if="lyricImportError" class="lyric-notice" role="alert">{{ lyricImportError }}</p>
          <button v-if="lyricSource || importedLyrics[trackId]" class="restore-lyric" @click="resetLyricSource">恢复默认歌词</button>
        </div>
      </div>
      <input ref="lyricFile" type="file" accept=".lrc,text/plain" hidden @change="importLrc" />
      <div v-if="noLyric" class="room-no-lyrics" role="status">
        <span>{{ lyricStatus === 'loading' ? '正在加载歌词…' : lyricStatus === 'error' ? '歌词暂时没能加载' : instrumental ? '纯音乐，静静听。' : '当前音源暂无正文歌词' }}</span>
        <button v-if="lyricStatus === 'empty' || lyricStatus === 'error'" class="lyric-retry" @click="getLyric">重新加载歌词 ↻</button>
      </div>
      <div v-else ref="lyricsContainer" class="lyrics-container" :class="{ 'untimed-lyrics': !lyricsTimed }" tabindex="0"
        :aria-label="lyricsTimed ? '自动跟随的歌词' : '文本歌词，上下滚动查看'"
        @wheel.passive="holdLyricScroll" @touchmove.passive="holdLyricScroll" @keydown="handleLyricScroll">
        <div v-for="(line, index) in lyricToShow" :id="`line${index}`" :key="line.id" class="line" :class="{ highlight: highlightLyricIndex === index, 'near-line': Math.abs(highlightLyricIndex - index) <= 1 }"
          @click="lyricsTimed && clickLyricLine(line.time)" @dblclick="lyricsTimed && clickLyricLine(line.time, true)" @contextmenu.prevent="openLyricMenu($event, line, 0)">
          <div class="content">
            <WordLyric :text="line.content" :words="line.words" :seconds="highlightLyricIndex === index ? lyricSeconds : highlightLyricIndex > index ? Infinity : -Infinity" />
            <span v-for="layer in line.layers" :key="layer.kind" :class="['translation', layer.kind]" :lang="layer.lang"><small>{{ layer.label }}</small>{{ layer.text }}</span>
          </div>
        </div>
      </div>
      <button v-if="manualScrolling && lyricsTimed" class="resume-lyrics glass-control" @click="syncLyrics(true)">恢复跟随</button>
      <ContextMenu ref="lyricMenu"><div class="item" @click="copyLyric(false)">复制歌词</div><div class="item" @click="copyLyric(true)">复制本句和对照</div><div class="item" @click="shareLyrics">生成歌词卡片 ↗</div></ContextMenu>
    </section>
    <lyric-source-picker v-if="showLyricSearch" :track="currentTrack" @close="closeLyricSearch" @apply="selectLyricSource" />
    <LyricShare v-if="showShare" :track="currentTrack" :lines="lyricToShow" :initial-index="highlightLyricIndex" @close="showShare = false" />
  </div>
</template>
<script>
import { mapState, mapMutations } from 'vuex';
import VueSlider from 'vue-slider-component';
import ContextMenu from '@/components/ContextMenu.vue';
import { formatTrackTime } from '@/utils/common';
import { getLyric, getCloudLyric, fetchLyricVersion, getFallbackLyrics } from '@/api/track';
import { parseLyricResponse, copyLyric, isLyricCredit } from '@/utils/lyrics';
import { activeLyricIndex, bestLyricVersion, clampLyricOffset, prepareLyricLines } from '@/utils/listeningLyrics';
import { translateLyrics } from '@/utils/reviews';
import AudioWaveform from '@/components/AudioWaveform.vue';
import HeadphoneVisualizer from '@/components/HeadphoneVisualizer.vue';
import LyricShare from '@/components/LyricShare.vue';
import WordLyric from '@/components/WordLyric.vue';
import VinylTurntable from '@/components/VinylTurntable.vue';
import ListeningRoomPreferences from '@/components/ListeningRoomPreferences.vue';
import LyricSourcePicker from '@/components/LyricSourcePicker.vue';
import request from '@/utils/request';
import * as Vibrant from 'node-vibrant/dist/vibrant.worker.min.js';
import Color from 'color';

const electron = process.env.IS_ELECTRON === true ? window.require('electron') : null;
const ipcRenderer = electron?.ipcRenderer || null;
const subtitleKey = 'faze.lyric-subtitles.v1';
const importedLyricsKey = 'faze.imported-lyrics.v1';
const colorScheme = '(prefers-color-scheme: dark)';
const readSubtitles = () => {
  try {
    const entries = JSON.parse(localStorage.getItem(subtitleKey) || '[]');
    return Array.isArray(entries) ? entries : [];
  } catch { return []; }
};
const readImports = () => {
  try {
    const value = JSON.parse(localStorage.getItem(importedLyricsKey) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
};

export default {
  name: 'Lyrics',
  components: { VueSlider, ContextMenu, AudioWaveform, HeadphoneVisualizer, LyricShare, WordLyric, VinylTurntable, ListeningRoomPreferences, LyricSourcePicker },
  data() {
    return {
      lyricStatus: 'loading', instrumental: false, lyricsTimed: true, timingSource: null,
      showShare: false, showWaveform: false, coverColor: '#333033', coverAccent: '#655b60',
      wordLines: [], lyricSeconds: 0, lyric: [], tlyric: [], romalyric: [],
      highlightLyricIndex: -1, isFullscreen: !!document.fullscreenElement, rightClickLyric: null,
      panel: '', showLyricSearch: false, lyricSourceLabel: '', publishedLyricSource: null, activeLyricSourceId: null, manualScrolling: false,
      systemDark: window.matchMedia(colorScheme).matches,
      subtitles: readSubtitles(), subtitlesBusy: false, subtitlesError: '',
      importedLyrics: readImports(), lyricImportError: '',
    };
  },
  computed: {
    ...mapState(['player', 'settings', 'showLyrics']),
    currentTrack() { return this.player.currentTrack; },
    trackId() { return this.currentTrack?.id; },
    artist() { return this.currentTrack.ar?.[0] || { name: '' }; },
    album() { return this.currentTrack.al || { name: '' }; },
    imageUrl() { return this.artworkUrl(1024); },
    bgImageUrl() { return this.artworkUrl(256); },
    vinyl() { return this.settings.listeningRoomLayout !== 'headphones'; },
    roomTheme() {
      const theme = this.settings.listeningRoomTheme;
      if (theme === 'light' || theme === 'dark') return theme;
      const global = this.settings.appearance;
      return global === 'light' || global === 'dark' ? global : this.systemDark ? 'dark' : 'light';
    },
    glassOpacity() { return Math.max(0, Math.min(100, Number(this.settings.listeningRoomGlassOpacity) || 0)); },
    roomStyle() {
      return {
        '--cover-color': this.coverColor, '--cover-accent': this.coverAccent,
        '--glass-alpha': this.glassOpacity / 100,
        '--glass-blur': Math.max(0, Math.min(36, Number(this.settings.listeningRoomGlassBlur) || 0)) + 'px',
      };
    },
    lyricOffset() { return clampLyricOffset(this.settings.listeningRoomLyricOffsets?.[this.trackId]); },
    lyricSource() { return this.settings.listeningRoomLyricSources?.[this.trackId]; },
    preparedLines() { return prepareLyricLines(this.lyric, this.wordLines, this.tlyric, this.romalyric); },
    noLyric() { return !this.preparedLines.length; },
    lyricCaption() {
      if (this.noLyric) return '';
      const parts = [this.lyricsTimed ? this.preparedLines.some(line => line.words.length) ? '逐字歌词' : '逐行歌词' : '文本歌词 · 暂无时间轴'];
      if (this.timingSource === 'audio-aligned') parts.push('音频对齐');
      if (this.lyricSourceLabel) parts.push(this.lyricSourceLabel);
      if (this.lyricOffset && this.lyricsTimed) parts.push((this.lyricOffset > 0 ? '+' : '') + this.lyricOffset + ' ms');
      return parts.join(' · ');
    },
    sourceSignature() { return JSON.stringify(this.preparedLines.map(line => line.content)); },
    subtitleCache() { return this.subtitles.find(entry => String(entry?.trackId) === String(this.trackId) && entry.source === this.sourceSignature && Array.isArray(entry.translations)); },
    lyricToShow() {
      const mode = this.settings.listeningRoomLyricLayers;
      const translations = new Map((this.subtitleCache?.translations || []).map(line => [line.id, line]));
      return this.preparedLines.map(line => {
        const layers = [];
        const ai = translations.get(line.id);
        if (this.settings.showLyricsTranslation && (mode === 'all' || mode === 'translation')) {
          if (line.translation) layers.push({ kind: 'source-translation', label: '译文', text: line.translation });
          if (ai?.zh && ai.zh !== line.content && ai.zh !== line.translation) layers.push({ kind: 'zh-translation', lang: 'zh', label: '中译 · AI', text: ai.zh });
          if (ai?.en && ai.en !== line.content && ai.en !== line.translation) layers.push({ kind: 'en-translation', lang: 'en', label: '英译 · AI', text: ai.en });
        }
        if (line.romanization && (mode === 'all' || mode === 'romanization')) {
          layers.push({ kind: 'romanization', label: '罗马音', text: line.romanization });
        }
        return { ...line, layers, contents: [line.content, ...layers.map(layer => layer.text)] };
      });
    },
  },
  watch: {
    trackId() {
      this.showShare = false;
      this.showLyricSearch = false;
      this.panel = '';
      this.getLyric();
      this.getCoverColor();
      if (this.showLyrics) this.$nextTick(this.animateEntrance);
    },
    showLyrics(show) {
      this.$store.commit('enableScrolling', !show);
      if (show) {
        this.$nextTick(this.animateEntrance);
        this.setLyricsInterval();
        if (this.lyricStatus === 'error') this.getLyric();
        this.$nextTick(() => this.syncLyrics(true));
      } else {
        this.panel = '';
        this.showLyricSearch = this.showShare = false;
        if (ipcRenderer) this.setLyricsInterval();
        else this.stopLyricsInterval();
        this.exitFullscreen();
      }
    },
    vinyl() {
      this.entranceAnimations?.forEach(animation => animation.cancel());
      this.$nextTick(() => this.syncLyrics(true));
    },
    'settings.listeningRoomLyricLayers'() { this.$nextTick(() => this.syncLyrics(true)); },
  },
  mounted() {
    this.mediaQuery = window.matchMedia(colorScheme);
    this.onColorScheme = event => { this.systemDark = event.matches; };
    this.mediaQuery.addEventListener('change', this.onColorScheme);
    this.lyricResizeObserver = new ResizeObserver(() => { if (this.showLyrics) this.syncLyrics(true); });
    this.lyricResizeObserver.observe(this.$refs.lyricSection);
    this.onOutside = event => { if (!event.target.closest('.room-header, .lyric-toolbar')) this.panel = ''; };
    this.onFullscreenChange = () => { this.isFullscreen = !!document.fullscreenElement; };
    document.addEventListener('click', this.onOutside);
    document.addEventListener('keydown', this.handleKeys);
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    if (this.showLyrics) this.$nextTick(this.animateEntrance);
    if (this.showLyrics || ipcRenderer) this.setLyricsInterval();
  },
  created() {
    this.getLyric();
    this.getCoverColor();
  },
  beforeDestroy() {
    this.lyricRequestGeneration++;
    this.subtitlesController?.abort();
    this.lyricResizeObserver?.disconnect();
    this.mediaQuery?.removeEventListener('change', this.onColorScheme);
    document.removeEventListener('click', this.onOutside);
    document.removeEventListener('keydown', this.handleKeys);
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    this.entranceAnimations?.forEach(animation => animation.cancel());
    this.stopLyricsInterval();
    this.exitFullscreen();
  },
  methods: {
    ...mapMutations(['toggleLyrics']),
    formatTrackTime,
    artworkUrl(size) {
      const url = this.album.picUrl;
      if (!url) return '';
      return url + (url.includes('?') ? '&' : '?') + 'param=' + size + 'y' + size;
    },
    setPreference(key, value) { this.$store.commit('updateSettings', { key, value }); },
    togglePanel(value) { this.panel = this.panel === value ? '' : value; },
    shareLyrics() { this.panel = ''; this.showShare = !this.noLyric; },
    openLyricSearch() { this.panel = ''; this.showLyricSearch = true; },
    closeLyricSearch() {
      this.showLyricSearch = false;
      this.$nextTick(() => this.$el.querySelector('.lyric-toolbar > button')?.focus());
    },
    handleKeys(event) {
      if (!this.showLyrics || event.defaultPrevented || this.showShare || this.showLyricSearch) return;
      if (event.key === 'Escape' && this.panel) { this.panel = ''; return; }
      if (event.key === 'F11') { event.preventDefault(); this.fullscreen(); return; }
      if (!this.lyricsTimed || this.noLyric || event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input,select,textarea,[contenteditable=true]')) return;
      const adjustment = { '[': -100, ']': 100 };
      if (event.code === 'Backslash' || Object.hasOwn(adjustment, event.key)) {
        event.preventDefault();
        this.setOffset(event.code === 'Backslash' ? 0 : this.lyricOffset + adjustment[event.key]);
      }
    },
    setTrackPreference(key, value) {
      if (!this.trackId) return;
      const preferences = { ...this.settings[key] };
      delete preferences[this.trackId];
      if (value) preferences[this.trackId] = value;
      this.setPreference(key, preferences);
    },
    saveImportedLyrics(id, lyrics) {
      const entries = Object.entries(this.importedLyrics).filter(([key]) => key !== String(id));
      if (lyrics) entries.push([String(id), lyrics]);
      const next = Object.fromEntries(entries.slice(-20));
      localStorage.setItem(importedLyricsKey, JSON.stringify(next));
      this.importedLyrics = next;
    },
    async importLrc(event) {
      const input = event.target;
      const file = input.files?.[0];
      input.value = '';
      if (!file) return;
      const id = this.trackId;
      this.lyricImportError = '';
      try {
        if (!id || file.size > 65536) throw new Error('请选择小于 64 KB 的 LRC 文件。');
        const text = await file.text();
        if (id !== this.trackId) return;
        const parsed = parseLyricResponse({ lrc: { lyric: text } }, id);
        if (text.includes('\uFFFD') || parsed.timingSource !== 'official') throw new Error('请选择带时间轴的 UTF-8 编码 LRC 文件。');
        this.saveImportedLyrics(id, text);
        this.lyricRequestGeneration++;
        this.cancelSubtitles();
        this.setTrackPreference('listeningRoomLyricSources', null);
        this.setOffset(0);
        this.applyLyricVersion({ ...parsed, timingSource: 'imported-lrc' }, '已导入 LRC');
        this.panel = '';
      } catch (error) {
        this.lyricImportError = error.name === 'QuotaExceededError' ? '浏览器存储空间不足，无法保存歌词。' : error.message;
      }
    },
    onOffsetInput({ target }) { target.value = this.setOffset(target.valueAsNumber); },
    setOffset(value) {
      const offset = clampLyricOffset(value);
      this.setTrackPreference('listeningRoomLyricOffsets', offset);
      this.syncLyrics(true);
      return offset;
    },
    fullscreen() {
      if (document.fullscreenElement) this.exitFullscreen();
      else document.documentElement.requestFullscreen?.().catch(() => {});
    },
    exitFullscreen() { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); },
    playPrevTrack() { this.player.playPrevTrack(); },
    playOrPause() { this.player.playOrPause(); },
    playNextTrack() { this.player.isPersonalFM ? this.player.playNextFMTrack() : this.player.playNextTrack(); },
    switchRepeatMode() { this.player.switchRepeatMode(); },
    switchShuffle() { this.player.switchShuffle(); },
    animateEntrance() {
      this.entranceAnimations?.forEach(animation => animation.cancel());
      if (this.vinyl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const cover = this.$refs.coverSide, visual = this.$refs.visualSide, lyrics = this.$refs.lyricSection;
      if (!cover || !visual || !lyrics) return;
      const bounds = cover.getBoundingClientRect();
      const mobile = innerWidth < 768;
      const x = mobile ? 0 : innerWidth / 2 - bounds.left - bounds.width / 2;
      const y = mobile ? 30 : (innerHeight - 80) / 2 - bounds.top - bounds.height / 2;
      const timing = { duration: mobile ? 1500 : 2800, easing: 'linear' };
      this.entranceAnimations = [
        cover.animate([
          { transform: `translate(${x}px,${y}px) scale(.92)`, opacity: 0, offset: 0 },
          { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1, offset: .36 },
          { transform: `translate(${x}px,${y}px) scale(1)`, opacity: 1, offset: .48, easing: 'cubic-bezier(.22,1,.36,1)' },
          { transform: 'translate(0,0) scale(1)', opacity: 1, offset: 1 },
        ], timing),
        visual.animate([{ opacity: 0, transform: 'translateX(25px)', offset: 0 }, { opacity: 0, transform: 'translateX(25px)', offset: .5 }, { opacity: 1, transform: 'translateX(0)', offset: 1 }], timing),
        lyrics.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: .7 }, { opacity: 1, offset: 1 }], timing),
      ];
    },
    cancelSubtitles() {
      this.subtitlesController?.abort();
      this.subtitlesController = null;
      this.subtitlesBusy = false;
      this.subtitlesError = '';
    },
    async generateSubtitles() {
      if (this.subtitlesBusy || this.noLyric || this.subtitleCache) return;
      const trackId = this.trackId, source = this.sourceSignature;
      const lines = this.preparedLines.map(line => ({ id: line.id, text: line.content }));
      const controller = this.subtitlesController = new AbortController();
      this.subtitlesBusy = true;
      this.subtitlesError = '';
      try {
        const { translations } = await translateLyrics(lines, this.activeLyricSourceId ?? trackId, controller.signal);
        if (controller.signal.aborted || trackId !== this.trackId || source !== this.sourceSignature) return;
        this.subtitles = [{ trackId, source, translations }, ...this.subtitles.filter(entry => String(entry?.trackId) !== String(trackId))].slice(0, 20);
        try { localStorage.setItem(subtitleKey, JSON.stringify(this.subtitles)); } catch { /* Still available in this session. */ }
        this.setPreference('listeningRoomLyricLayers', 'all');
        if (!this.settings.showLyricsTranslation) this.setPreference('showLyricsTranslation', true);
        this.$nextTick(() => this.syncLyrics(true));
      } catch (error) {
        if (!controller.signal.aborted) this.subtitlesError = error.message || '歌词翻译暂时不可用。';
      } finally {
        if (this.subtitlesController === controller) this.subtitlesBusy = false;
      }
    },
    async getLyric() {
      const requestedId = this.trackId;
      if (!requestedId) return;
      const generation = this.lyricRequestGeneration = (this.lyricRequestGeneration || 0) + 1;
      const current = () => generation === this.lyricRequestGeneration && requestedId === this.trackId;
      this.cancelSubtitles();
      this.lyric = this.tlyric = this.romalyric = this.wordLines = [];
      this.highlightLyricIndex = -1;
      this.manualScrolling = false;
      clearTimeout(this.lyricScrollTimer);
      this.lyricStatus = 'loading';
      this.instrumental = false;
      this.lyricsTimed = true;
      this.timingSource = null;
      this.lyricSourceLabel = '';
      this.publishedLyricSource = null;
      this.lyricImportError = '';
      const savedLrc = this.importedLyrics[requestedId];
      if (typeof savedLrc === 'string') {
        const parsed = parseLyricResponse({ lrc: { lyric: savedLrc } }, requestedId);
        if (parsed.timingSource === 'official') {
          this.applyLyricVersion({ ...parsed, timingSource: 'imported-lrc' }, '已导入 LRC');
          return;
        }
      }
      if (this.lyricSource?.id) {
        const source = this.lyricSource;
        const version = await fetchLyricVersion(source.id).catch(() => null);
        if (!current()) return;
        if (version?.lyric.length) {
          this.applyLyricVersion(version, source.label, source.id);
          return;
        }
      }
      const jobs = [getLyric(requestedId, { refresh: true }), request({ url: '/lyric/new', params: { id: requestedId } })];
      const userId = this.$store.state.data.user?.userId;
      if (this.currentTrack.pc && this.currentTrack.cd === null && userId) {
        jobs.push(getCloudLyric(requestedId, userId).then(data => ({ lrc: typeof data.lrc === 'string' ? { lyric: data.lrc } : data.lrc })));
      }
      const results = await Promise.allSettled(jobs);
      if (!current()) return;
      const versions = results.filter(result => result.status === 'fulfilled').map(result => parseLyricResponse(result.value, requestedId));
      const version = await getFallbackLyrics(requestedId, bestLyricVersion(versions));
      if (!current()) return;
      if (version?.lyric.some(line => !isLyricCredit(line.content))) {
        this.applyLyricVersion(version);
        return;
      }
      this.instrumental = !!version?.instrumental;
      this.lyricStatus = versions.length ? 'empty' : 'error';
    },
    selectLyricSource(selection) {
      this.lyricRequestGeneration++;
      this.cancelSubtitles();
      const { id, label, parsed } = selection;
      if (this.importedLyrics[this.trackId]) this.saveImportedLyrics(this.trackId, null);
      this.setTrackPreference('listeningRoomLyricSources', { id, label });
      this.setOffset(0);
      this.applyLyricVersion(parsed, label, id);
      this.closeLyricSearch();
    },
    resetLyricSource() {
      if (this.importedLyrics[this.trackId]) this.saveImportedLyrics(this.trackId, null);
      this.setTrackPreference('listeningRoomLyricSources', null);
      this.setOffset(0);
      this.getLyric();
    },
    applyLyricVersion(version, label = '', sourceId = this.trackId) {
      this.lyric = version.lyric;
      this.tlyric = version.tlyric;
      this.romalyric = version.romalyric;
      this.wordLines = version.wordLines;
      this.lyricsTimed = version.timed;
      this.timingSource = version.timingSource;
      this.instrumental = version.instrumental;
      this.lyricStatus = 'ready';
      this.lyricSourceLabel = label;
      this.publishedLyricSource = version.publishedSource || null;
      this.activeLyricSourceId = sourceId;
      this.$nextTick(() => {
        if (this.lyricsTimed) this.syncLyrics(true);
        else this.$refs.lyricsContainer?.scrollTo({ top: 0, behavior: 'instant' });
      });
    },
    clickLyricLine(time, startPlay = false) {
      if (window.getSelection()?.toString()) return;
      const position = Math.max(0, Math.min(this.player.currentTrackDuration, time + this.lyricOffset / 1000));
      this.player.seek(position);
      if (startPlay) this.player.play();
      this.syncLyrics(true);
    },
    openLyricMenu(event, line, index) {
      this.rightClickLyric = { ...line, index };
      this.$refs.lyricMenu.openMenu(event);
    },
    copyLyric(withTranslation) {
      if (!this.rightClickLyric) return;
      const { contents, index } = this.rightClickLyric;
      copyLyric(withTranslation ? contents.join('\n') : contents[index]);
    },
    handleLyricScroll(event) {
      if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key)) this.holdLyricScroll();
    },
    holdLyricScroll() {
      if (!this.lyricsTimed) return;
      this.manualScrolling = true;
      clearTimeout(this.lyricScrollTimer);
      this.lyricScrollTimer = setTimeout(() => this.syncLyrics(true), 6000);
    },
    setLyricsInterval() {
      this.stopLyricsInterval();
      this.syncLyrics(true);
      if (this.showLyrics) {
        const tick = () => { this.syncLyrics(); this.lyricsFrame = requestAnimationFrame(tick); };
        this.lyricsFrame = requestAnimationFrame(tick);
      } else if (ipcRenderer) {
        this.lyricsInterval = setInterval(() => this.syncLyrics(), 100);
      }
    },
    stopLyricsInterval() {
      cancelAnimationFrame(this.lyricsFrame);
      clearInterval(this.lyricsInterval);
      clearTimeout(this.lyricScrollTimer);
    },
    syncLyrics(force = false) {
      if (!this.lyricsTimed) { this.highlightLyricIndex = -1; return; }
      const progress = Number(this.player.seek(null, false)) || 0;
      const seconds = progress - this.lyricOffset / 1000;
      const active = activeLyricIndex(this.preparedLines, seconds);
      const changed = active !== this.highlightLyricIndex;
      this.highlightLyricIndex = active;
      if (this.preparedLines[active]?.words.length) this.lyricSeconds = seconds;
      if (force) {
        clearTimeout(this.lyricScrollTimer);
        this.manualScrolling = false;
      }
      if (!force && !changed) return;
      const container = this.$refs.lyricsContainer;
      const line = container?.querySelector(`#line${Math.max(0, active)}`);
      if (this.showLyrics && line && !this.manualScrolling) {
        const top = container.scrollTop + line.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 2 + line.clientHeight / 2;
        container.scrollTo({ top, behavior: force || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
      }
      if (ipcRenderer && changed) ipcRenderer.send('updateLyric', { lyric: this.preparedLines[active]?.content || '' });
    },
    getCoverColor() {
      const trackId = this.trackId, cover = this.bgImageUrl;
      this.coverColor = '#333033';
      this.coverAccent = '#655b60';
      if (!cover) return;
      Vibrant.from(cover, { colorCount: 1 }).getPalette().then(palette => {
        if (this.trackId !== trackId) return;
        const swatch = palette.DarkMuted || palette.Muted || palette.Vibrant;
        if (!swatch) return;
        const color = Color.rgb(swatch._rgb);
        this.coverColor = color.darken(.1).rgb().string();
        this.coverAccent = color.lighten(.28).rgb().string();
      }).catch(() => {});
    },
  },
};
</script>

<style lang="scss" scoped>
.listening-room {
  --room-ink: #f3f2f1;
  --room-muted: #b3b0af;
  --room-panel: #242426;
  --room-error: #ffb4ba;
  --glass-rgb: 59 59 63;
  --glass-border: #ffffff27;
  --glass-rim: #ffffff26;
  --glass-hover: #ffffff14;
  --deck-top: #323234;
  --deck-edge: #171719;
  --deck-shadow: #0009;
  --word-ink: var(--room-ink);
  --word-idle: color-mix(in srgb, var(--room-ink) 45%, transparent);
  position: fixed;
  inset: 0;
  z-index: 210;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0 !important;
  color: var(--room-ink);
  background: #151517;
  color-scheme: dark;
}
.listening-room.day-room {
  --room-ink: #171719;
  --room-muted: #585559;
  --room-panel: #f8f7f6;
  --room-error: #a52839;
  --glass-rgb: 255 255 255;
  --glass-border: #22222721;
  --glass-rim: #ffffffe8;
  --glass-hover: #1717190d;
  --deck-top: #f8f7f5;
  --deck-edge: #c4c3c2;
  --deck-shadow: #2a252536;
  background: #f1efed;
  color-scheme: light;
}
.listening-room:not(.vinyl-room):not(.day-room) {
  background: linear-gradient(125deg, var(--cover-color), #130d15 135%);
}
.room-artwork-bg { position: absolute; inset: 0; z-index: -2; overflow: clip; pointer-events: none; }
.room-artwork-bg > div {
  position: absolute; inset: -12%;
  background-position: center; background-size: cover; filter: blur(92px) saturate(.85);
  opacity: .18; transform: scale(1.13); pointer-events: none;
}
.vinyl-room .room-artwork-bg > div { opacity: .13; }
.day-room .room-artwork-bg > div { opacity: .14; }
.listening-room::after {
  content: ''; position: absolute; inset: 0; pointer-events: none; z-index: -1;
  background: radial-gradient(ellipse at 17% 32%, color-mix(in srgb, var(--cover-accent) 17%, transparent), transparent 75%);
}
.day-room::after { background: radial-gradient(ellipse at 16% 35%, color-mix(in srgb, var(--cover-accent) 9%, transparent), transparent 72%); }

button, a, input, select { color: inherit; font: inherit; }
button { cursor: pointer; }
button:disabled { opacity: .45; cursor: default; }
button:not(:disabled):hover, .room-tools a:hover { background-color: var(--glass-hover); }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, .lyrics-container:focus-visible {
  outline: 2px solid currentColor; outline-offset: 3px;
}
.glass-control {
  background-color: rgb(var(--glass-rgb) / var(--glass-alpha));
  background-image: linear-gradient(145deg, var(--glass-rim), transparent 36%);
  border: 1px solid var(--glass-border);
  box-shadow: inset 0 1px 0 var(--glass-rim), 0 5px 16px #0001;
  backdrop-filter: blur(var(--glass-blur)) saturate(150%);
}
.transparent-glass .glass-control { background-image: none; }
.glass-filters { position: absolute; pointer-events: none; }
@supports (backdrop-filter: url(#faze-glass-lens)) {
  .vinyl-room:not(.transparent-glass) .room-visual-side.glass-control,
  .vinyl-room:not(.transparent-glass) .room-header button.glass-control {
    backdrop-filter: blur(var(--glass-blur)) saturate(150%) url(#faze-glass-lens);
  }
}
.room-header {
  position: relative; z-index: 5; display: flex; align-items: center; justify-content: space-between;
  padding: 12px clamp(16px, 3vw, 46px); height: 72px; flex-shrink: 0;
}
.room-header-start, .room-header-actions { display: flex; align-items: center; gap: 9px; }
.room-header-start { gap: 14px; }
.room-brand { font-size: 22px; letter-spacing: -.9px; font-weight: 900; display: flex; align-items: baseline; white-space: nowrap; }
.room-brand small { font-size: 9px; margin-left: 13px; letter-spacing: 2.2px; font-weight: 550; color: var(--room-muted); }
.room-header button, .lyric-toolbar > button, .resume-lyrics {
  border-radius: 99px; min-width: 40px; height: 40px; padding: 0 11px;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  transition: background-color .18s, transform .18s; white-space: nowrap; font-size: 12px;
}
.room-header button:active, .lyric-toolbar > button:active { transform: scale(.95); }
.room-header .svg-icon { width: 16px; height: 16px; }
.room-header [aria-label="切换白昼和暗夜"] { font-size: 21px; line-height: 1; }
.room-popover {
  position: absolute; right: clamp(16px, 3vw, 46px); top: calc(100% - 7px); z-index: 6;
  display: grid; gap: 10px; padding: 16px; border-radius: 19px; width: min(300px, calc(100vw - 32px));
  background-color: var(--room-panel); box-shadow: 0 14px 50px #0004;
  font-size: 13px; text-align: left; max-height: min(410px, calc(100dvh - 86px)); overflow: auto;
}
.room-popover button, .room-popover input, .room-popover select {
  border: 1px solid var(--glass-border); border-radius: 9px; background: var(--room-panel);
  padding: 7px 9px; min-width: 0; height: auto; font-size: 12px;
}
.room-popover small { font-size: 11px; line-height: 1.5; color: var(--room-muted); }
.room-popover .lyric-notice { margin: 0; color: var(--room-error); font-size: 12px; line-height: 1.5; }
.room-stage {
  display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr);
  gap: clamp(40px, 8vw, 150px); align-items: center;
  width: min(1380px, 86vw); margin: auto; flex: 1; min-height: 0;
}
.room-cover-side { min-width: 0; max-width: 52vh; justify-self: center; width: 100%; }
.room-cover {
  aspect-ratio: 1; overflow: hidden; border-radius: 12px; border: 1px solid var(--glass-rim);
  background: var(--room-panel); box-shadow: 0 24px 65px #0005; transition: transform 1s; transform: scale(.975);
}
.room-cover.playing { transform: scale(1); }
.room-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.room-cover-caption {
  display: flex; justify-content: space-between; gap: 12px; color: var(--room-muted);
  margin-top: 19px; font-size: 11px; align-items: baseline;
}
.room-cover-caption b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 550; }
.room-cover-caption > span { letter-spacing: 1.5px; font-size: 9px; white-space: nowrap; }
.room-visual-side { width: 100%; min-width: 0; max-width: 650px; }
.room-track-caption { display: flex; align-items: center; gap: 11px; min-width: 0; margin: 12px 0; }
.room-track-caption > img { width: 43px; height: 43px; object-fit: cover; border-radius: 8px; }
.room-track-text { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; min-width: 0; flex: 1; }
.room-track-text strong, .room-track-text span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.room-track-text strong { font-size: 17px; }
.room-track-text span { max-width: 48%; font-size: 13px; color: var(--room-muted); }
.room-progress { display: grid; grid-template-columns: minmax(29px,auto) minmax(0,1fr) minmax(29px,auto); align-items: center; gap: 9px; }
.room-time { font-size: 10px; color: var(--room-muted); font-variant-numeric: tabular-nums; }
.room-time:last-child { text-align: right; }
.room-progress ::v-deep .vue-slider-rail { background: color-mix(in srgb, var(--room-ink) 27%, transparent); }
.room-progress ::v-deep .vue-slider-process, .room-progress ::v-deep .vue-slider-dot-handle { background: var(--room-ink); box-shadow: none; }
.room-controls { display: flex; justify-content: center; align-items: center; gap: 20px; margin: 0 0 7px; }
.room-controls button { display: grid; place-items: center; padding: 8px; min-width: 32px; min-height: 32px; border-radius: 50%; }
.room-controls .svg-icon { width: 16px; height: 16px; }
.room-controls #play { width: 42px; height: 42px; background: var(--room-ink); color: var(--room-panel); }
.room-controls #play .svg-icon { width: 18px; height: 18px; }
.room-controls button:first-child, .room-controls button:last-child { opacity: .52; }
.room-controls button.active { opacity: 1; }
.room-tools { display: flex; justify-content: center; align-items: center; gap: 7px; color: var(--room-muted); font-size: 11px; margin-top: 5px; }
.room-tools button, .room-tools a { white-space: nowrap; border-radius: 99px; padding: 6px; }
.room-tools .svg-icon { width: 16px; height: 16px; }
.room-lyric-section {
  position: relative; container-type: size; display: flex; flex-direction: column;
  width: 100%; height: 23vh; min-height: 125px; margin: 10px auto 15px; flex-shrink: 0; text-align: center;
}
.lyric-toolbar { position: relative; z-index: 4; display: flex; justify-content: space-between; align-items: center; gap: 7px; padding-inline: 3vw; }
.lyric-toolbar > button { height: 32px; }
.lyric-status { color: var(--room-muted); text-align: left; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.published-lyric-source { margin-inline-start: auto; font-size: 11px; white-space: nowrap; text-decoration: underline; text-underline-offset: 3px; }
.lyric-popover { right: 3vw; top: auto; bottom: calc(100% + 7px); }
.layer-option { display: grid; align-items: center; grid-template-columns: 1fr auto; gap: 6px; }
.lyric-offset { display: grid; gap: 7px; border-block: 1px solid var(--glass-border); padding: 11px 0; }
.offset-controls, .lyric-source-actions { display: flex; gap: 5px; }
.offset-controls input { width: 74px; }
.lyric-source-actions button { flex: 1; }
.lyrics-container {
  height: 100%; min-height: 0; width: 100%; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none;
  padding: 36cqh 16px; mask-image: linear-gradient(transparent, #000 16%, #000 82%, transparent);
}
.lyrics-container::-webkit-scrollbar { display: none; }
.lyrics-container .line {
  font-size: var(--line-font-size, clamp(24px, 2.7vw, 40px)); font-weight: 650; line-height: 1.4;
  text-wrap: pretty; overflow-wrap: anywhere; padding: 10px 0; opacity: .28;
  cursor: pointer; transition: opacity .38s, transform .58s cubic-bezier(.22,1,.36,1), filter .38s;
  filter: blur(.8px); transform: scale(.97);
}
.lyrics-container .line.near-line { opacity: .48; filter: none; }
.lyrics-container .line.highlight, .lyrics-container .line:hover { opacity: 1; transform: none; filter: none; }
.lyrics-container.untimed-lyrics { padding: 10px 16px 20px; mask-image: linear-gradient(#000 84%, transparent); }
.lyrics-container.untimed-lyrics .line { opacity: 1; transform: none; filter: none; cursor: text; font-weight: 550; }
.translation { display: block; font-size: .52em; font-weight: 450; line-height: 1.45; margin-top: 4px; color: var(--room-muted); }
.translation small { font-size: .72em; font-weight: 650; margin-inline-end: .55em; white-space: nowrap; }
.romanization { font-style: italic; }
.room-no-lyrics { display: grid; flex: 1; place-content: center; gap: 8px; font-size: clamp(15px, 1.6vw, 22px); line-height: 1.5; }
.lyric-retry { justify-self: center; padding: 5px 12px; border-radius: 16px; border: 1px solid var(--glass-border); font-size: 12px; }
.resume-lyrics { position: absolute; z-index: 3; right: 8px; bottom: 9px; height: 31px; background-color: var(--room-panel); }

.vinyl-room {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  grid-template-rows: 72px minmax(0, 1fr) auto;
  column-gap: clamp(28px, 5vw, 86px);
  padding-inline: clamp(24px, 6vw, 104px) !important;
}
.vinyl-room .room-stage { display: contents; }
.vinyl-room .room-header { grid-row: 1; grid-column: 1 / -1; padding-inline: 0; }
.vinyl-room .room-header .room-popover { right: 0; }
.vinyl-room .room-cover-side { grid-row: 2; grid-column: 1; width: min(100%, 66vh); max-width: 600px; align-self: center; }
.vinyl-room .room-cover-caption { padding-left: 4px; }
.vinyl-room .room-lyric-section { grid-row: 2; grid-column: 2; align-self: stretch; margin: 4px 0; height: auto; min-height: 0; text-align: left; }
.vinyl-room .lyric-toolbar { padding: 0 2px; }
.vinyl-room .lyric-popover { top: calc(100% + 6px); bottom: auto; right: 0; }
.vinyl-room .lyrics-container { padding: 41cqh 5px 41cqh 2px; flex: 1; }
.vinyl-room .lyrics-container.untimed-lyrics { padding-block: 10px 20px; }
.vinyl-room .lyrics-container .line { transform-origin: left; padding-block: clamp(10px, 2.1vh, 26px); }
.vinyl-room .room-visual-side {
  grid-row: 3; grid-column: 1 / -1; justify-self: center; margin-block: 9px max(15px, env(safe-area-inset-bottom));
  width: min(830px, 100%); max-width: none; padding: 7px 15px 7px 12px; border-radius: 42px;
  display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 14px;
}
.vinyl-room .room-playback { display: grid; grid-template-columns: minmax(0, 1fr) minmax(180px, 245px); gap: 12px; align-items: center; }
.vinyl-room .room-track-caption { margin: 0; }
.vinyl-room .room-track-text { display: grid; gap: 4px; }
.vinyl-room .room-track-text strong { font-size: 13px; }
.vinyl-room .room-track-text span { max-width: none; font-size: 11px; }
.vinyl-room .room-controls { gap: 10px; margin: 0 0 2px; }
.vinyl-room .room-controls #play { width: 36px; height: 36px; }
.vinyl-room .room-tools { margin-top: 0; }
@media (max-width: 767px) {
  .room-header { height: 58px; padding: 8px 14px; }
  .room-header-start { gap: 6px; }
  .room-header-actions { gap: 5px; }
  .room-header button { min-width: 34px; height: 34px; padding: 0 8px; }
  .room-brand { font-size: 18px; }
  .room-brand small { display: none; }
  .room-stage { width: calc(100% - 36px); grid-template-columns: 1fr; gap: 8px; flex: initial; }
  .room-cover-side { max-width: min(39vw, 22dvh); }
  .room-cover-caption { display: none; }
  .room-visual-side { max-width: 520px; margin: auto; }
  .room-visual-side ::v-deep .headphone-stage { height: min(21dvh, 180px); }
  .room-visual-side ::v-deep .pulse-line { height: 37px; margin-top: 0; }
  .room-visual-side ::v-deep .audio-waveform { margin-top: 4px; }
  .room-visual-side ::v-deep .audio-waveform canvas { height: 30px; }
  .room-lyric-section { height: 21dvh; margin-block: 5px 12px; }
  .lyrics-container .line { font-size: 23px; padding: 7px 0; }
  .vinyl-room { grid-template-columns: minmax(0,1fr); grid-template-rows: 58px auto minmax(0,1fr) auto; gap: 0; padding-inline: 13px !important; }
  .vinyl-room .room-header { grid-column: 1; }
  .vinyl-room .room-cover-side { grid-column: 1; width: min(83%, 33dvh, 330px); margin: 6px auto 10px; }
  .vinyl-room .room-lyric-section { grid-row: 3; grid-column: 1; text-align: center; margin: 0; }
  .vinyl-room .lyrics-container .line { transform-origin: center; }
  .vinyl-room .lyric-toolbar { padding-inline: 10px 2px; }
  .vinyl-room .room-visual-side { grid-row: 4; grid-column: 1; gap: 2px; padding: 6px 10px; border-radius: 23px; margin-block: 7px max(9px, env(safe-area-inset-bottom)); }
  .vinyl-room .room-playback { grid-template-columns: minmax(0, 1fr) minmax(145px, 1.25fr); gap: 8px; }
  .vinyl-room .room-track-caption { gap: 6px; }
  .vinyl-room .room-track-caption > img { width: 30px; height: 30px; }
  .vinyl-room .room-controls { gap: 1px; }
  .vinyl-room .room-controls button { min-width: 25px; min-height: 32px; padding: 4px; }
  .vinyl-room .room-controls .svg-icon { width: 13px; height: 13px; }
  .vinyl-room .room-tools { grid-column: 1 / -1; justify-content: flex-end; }
  .vinyl-room .room-visual-side { grid-template-columns: minmax(0,1fr); }
  .vinyl-room .room-controls #play { width: 30px; height: 30px; }
  .room-popover { max-height: min(360px, 38vh); }
  .room-header .room-popover { max-height: min(430px, calc(100dvh - 70px)); }
}
@media (max-height: 660px) and (min-width: 768px) {
  .room-header { height: 58px; }
  .vinyl-room { grid-template-rows: 58px minmax(0,1fr) auto; }
  .room-visual-side ::v-deep .headphone-stage { height: 24vh; }
}
@media (prefers-reduced-motion: reduce) {
  .room-cover, .lyrics-container .line, .room-header button { transition: none; }
}
</style>
