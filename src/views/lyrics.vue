<template>
  <div class="lyrics-page listening-room" data-theme="dark" :style="{ '--cover-color': coverColor, '--cover-accent': coverAccent }">
    <div class="room-artwork-bg" :style="{ backgroundImage: `url(${bgImageUrl})` }" aria-hidden="true" />
    <header class="room-header">
      <button class="room-exit" aria-label="收起沉浸播放页" @click="toggleLyrics"><svg-icon icon-class="arrow-down" /></button>
      <span class="room-brand">FAZE<span>.</span> <small>THE LISTENING ROOM</small></span>
      <div class="room-header-actions"><button :disabled="!lyric.length" @click="showShare = true">分享歌词 ↗</button><button :aria-label="isFullscreen ? '退出全屏' : '进入全屏'" @click="fullscreen"><svg-icon :icon-class="isFullscreen ? 'fullscreen-exit' : 'fullscreen'" /></button></div>
    </header>
    <div ref="stage" class="room-stage">
      <div ref="coverSide" class="room-cover-side">
        <div class="room-cover" :class="{ playing: player.playing }"><img :src="imageUrl" :alt="currentTrack.name + ' 专辑封面'" /></div>
        <span class="room-cover-caption">{{ album.name }}<span>FAZE UP / {{ player.playing ? 'NOW PLAYING' : 'PAUSED' }}</span></span>
      </div>
      <div ref="visualSide" class="room-visual-side">
        <HeadphoneVisualizer :active="showLyrics">
          <div class="room-track-caption"><span :title="currentTrack.name">{{ currentTrack.name }}</span><span :title="artist.name">{{ artist.name }}</span></div>
          <div class="progress-bar room-progress">
            <vue-slider v-model="player.progress" :min="0" :max="player.currentTrackDuration" :interval="1" :drag-on-click="true" :duration="0" :dot-size="9" :height="3" :tooltip-formatter="formatTrackTime" :lazy="true" :silent="true" />
            <div class="room-time"><span>{{ formatTrackTime(player.progress) || '0:00' }}</span><span>{{ formatTrackTime(player.currentTrackDuration) }}</span></div>
          </div>
        </HeadphoneVisualizer>
        <div class="media-controls room-controls">
          <button :aria-label="player.repeatMode === 'one' ? '单曲循环' : '切换循环'" :class="{ active: player.repeatMode !== 'off' }" @click="switchRepeatMode"><svg-icon :icon-class="player.repeatMode === 'one' ? 'repeat-1' : 'repeat'" /></button>
          <button aria-label="上一首" @click="playPrevTrack"><svg-icon icon-class="previous" /></button>
          <button id="play" :aria-label="player.playing ? '暂停' : '播放'" @click="playOrPause"><svg-icon :icon-class="player.playing ? 'pause' : 'play'" /></button>
          <button aria-label="下一首" @click="playNextTrack"><svg-icon icon-class="next" /></button>
          <button aria-label="随机播放" :class="{ active: player.shuffle }" @click="switchShuffle"><svg-icon icon-class="shuffle" /></button>
        </div>
        <div class="room-tools"><button :aria-pressed="showWaveform" @click="showWaveform = !showWaveform">{{ showWaveform ? '收起音频波形' : '展开音频波形' }}</button><router-link :to="'/song/' + currentTrack.id" @click.native="toggleLyrics">歌曲详情 ↗</router-link><router-link to="/workbench" @click.native="toggleLyrics">播放工作台 ↗</router-link><button aria-label="切换静音" @click="mute"><svg-icon :icon-class="volume === 0 ? 'volume-mute' : 'volume'" /></button></div>
        <AudioWaveform v-if="showWaveform" />
      </div>
    </div>
    <section ref="lyricSection" class="room-lyric-section" aria-label="动态歌词">
      <div v-if="noLyric" class="room-no-lyrics" role="status">
        <span>{{ lyricStatus === 'loading' ? '正在加载歌词…' : lyricStatus === 'error' ? '歌词暂时没能加载' : instrumental ? '纯音乐，静静听。' : '当前音源暂无正文歌词' }}</span>
        <small v-if="lyricStatus === 'error'">网络请求失败，可以重新加载</small>
        <small v-else-if="lyricStatus === 'empty' && !instrumental">歌词接口尚未提供正文，稍后可以重试</small>
        <button v-if="lyricStatus === 'empty' || lyricStatus === 'error'" class="lyric-retry" @click="getLyric">重新加载歌词 ↻</button>
      </div>
      <template v-else>
      <small v-if="!lyricsTimed" class="untimed-label">文本歌词 · 暂无时间轴，可上下滚动</small>
      <small v-else-if="timingSource === 'audio-aligned'" class="aligned-label">音频对齐时间轴</small>
      <div ref="lyricsContainer" class="lyrics-container" :class="{ 'untimed-lyrics': !lyricsTimed }" :tabindex="lyricsTimed ? -1 : 0" :aria-label="lyricsTimed ? '自动跟随的歌词' : '文本歌词，上下滚动查看'">
        <div v-for="(line, index) in lyricToShow" :id="`line${index}`" :key="index" class="line" :class="{ highlight: highlightLyricIndex === index, 'near-line': Math.abs(highlightLyricIndex - index) <= 1 }" @click="lyricsTimed && clickLyricLine(line.time)" @dblclick="lyricsTimed && clickLyricLine(line.time, true)" @contextmenu.prevent="openLyricMenu($event, line, 0)">
          <div class="content"><WordLyric :text="line.contents[0]" :words="wordsFor(line)" :seconds="lyricSeconds" /><span v-if="line.contents[1] && settings.showLyricsTranslation" class="translation">{{ line.contents[1] }}</span></div>
        </div>
      </div>
      </template>
      <ContextMenu ref="lyricMenu"><div class="item" @click="copyLyric(false)">复制歌词</div><div class="item" @click="showShare = true">生成歌词卡片 ↗</div></ContextMenu>
    </section>
    <LyricShare v-if="showShare" :track="currentTrack" :lines="lyricToShow" :initial-index="highlightLyricIndex" @close="showShare = false" />
  </div>
</template>
<script>
// Lyrics fetching builds on YesPlayMusic; Faze adds the listening-room layout.

import { mapState, mapMutations, mapActions } from 'vuex';
import VueSlider from 'vue-slider-component';
import ContextMenu from '@/components/ContextMenu.vue';
import { formatTrackTime } from '@/utils/common';
import { getLyric, getCloudLyric } from '@/api/track';
import { parseLyricResponse, copyLyric } from '@/utils/lyrics';
import AudioWaveform from '@/components/AudioWaveform.vue';
import HeadphoneVisualizer from '@/components/HeadphoneVisualizer.vue';
import LyricShare from '@/components/LyricShare.vue';
import WordLyric from '@/components/WordLyric.vue';
import request from '@/utils/request';
import * as Vibrant from 'node-vibrant/dist/vibrant.worker.min.js';
import Color from 'color';
import { isAccountLoggedIn } from '@/utils/auth';
import { hasListSource, getListSourcePath } from '@/utils/playList';
import locale from '@/locale';

const electron =
  process.env.IS_ELECTRON === true ? window.require('electron') : null;
const ipcRenderer = electron?.ipcRenderer || null;

export default {
  name: 'Lyrics',
  components: {
    VueSlider,
    ContextMenu,
    AudioWaveform,
    HeadphoneVisualizer,
    LyricShare,
    WordLyric,
  },
  data() {
    return {
      lyricsInterval: null,
      lyricStatus: 'loading',
      instrumental: false,
      lyricsTimed: true,
      timingSource: null,
      showShare: false,
      showWaveform: false,
      coverColor: '#241e29',
      coverAccent: '#564359',
      wordLines: [],
      lyricSeconds: 0,
      lyric: [],
      tlyric: [],
      romalyric: [],
      lyricType: 'translation', // or 'romaPronunciation'
      highlightLyricIndex: -1,
      minimize: true,
      background: '',
      date: this.formatTime(new Date()),
      isFullscreen: !!document.fullscreenElement,
      rightClickLyric: null,
    };
  },
  computed: {
    ...mapState(['player', 'settings', 'showLyrics']),
    currentTrack() {
      return this.player.currentTrack;
    },
    volume: {
      get() {
        return this.player.volume;
      },
      set(value) {
        this.player.volume = value;
      },
    },
    imageUrl() {
      return this.player.currentTrack?.al?.picUrl + '?param=1024y1024';
    },
    bgImageUrl() {
      return this.player.currentTrack?.al?.picUrl + '?param=512y512';
    },
    isShowLyricTypeSwitch() {
      return this.romalyric.length > 0 && this.tlyric.length > 0;
    },
    lyricToShow() {
      return this.lyricType === 'translation'
        ? this.lyricWithTranslation
        : this.lyricWithRomaPronunciation;
    },
    lyricWithTranslation() {
      let ret = [];
      // 空内容的去除
      const lyricFiltered = this.lyric.filter(({ content }) =>
        Boolean(content)
      );
      // content统一转换数组形式
      if (lyricFiltered.length) {
        lyricFiltered.forEach(l => {
          const { rawTime, time, content } = l;
          const lyricItem = { time, content, contents: [content] };
          const sameTimeTLyric = this.tlyric.find(
            ({ rawTime: tLyricRawTime }) => tLyricRawTime === rawTime
          );
          if (sameTimeTLyric) {
            const { content: tLyricContent } = sameTimeTLyric;
            if (content) {
              lyricItem.contents.push(tLyricContent);
            }
          }
          ret.push(lyricItem);
        });
      } else {
        ret = lyricFiltered.map(({ time, content }) => ({
          time,
          content,
          contents: [content],
        }));
      }
      return ret;
    },
    lyricWithRomaPronunciation() {
      let ret = [];
      // 空内容的去除
      const lyricFiltered = this.lyric.filter(({ content }) =>
        Boolean(content)
      );
      // content统一转换数组形式
      if (lyricFiltered.length) {
        lyricFiltered.forEach(l => {
          const { rawTime, time, content } = l;
          const lyricItem = { time, content, contents: [content] };
          const sameTimeRomaLyric = this.romalyric.find(
            ({ rawTime: tLyricRawTime }) => tLyricRawTime === rawTime
          );
          if (sameTimeRomaLyric) {
            const { content: romaLyricContent } = sameTimeRomaLyric;
            if (content) {
              lyricItem.contents.push(romaLyricContent);
            }
          }
          ret.push(lyricItem);
        });
      } else {
        ret = lyricFiltered.map(({ time, content }) => ({
          time,
          content,
          contents: [content],
        }));
      }
      return ret;
    },
    lyricFontSize() {
      return {
        fontSize: `${this.$store.state.settings.lyricFontSize || 28}px`,
      };
    },
    noLyric() {
      return this.lyric.length == 0;
    },
    artist() {
      return this.currentTrack?.ar
        ? this.currentTrack.ar[0]
        : { id: 0, name: 'unknown' };
    },
    album() {
      return this.currentTrack?.al || { id: 0, name: 'unknown' };
    },
    theme() {
      return this.settings.lyricsBackground ? 'dark' : 'auto';
    },
  },
  watch: {
    currentTrack() {
      this.showShare = false;
      this.getLyric();
      this.getCoverColor();
      if (this.showLyrics) this.$nextTick(this.animateEntrance);
    },
    showLyrics(show) {
      if (show) {
        this.$nextTick(this.animateEntrance);
        this.setLyricsInterval();
        if (this.lyricStatus === 'error') this.getLyric();
        this.$nextTick(() => this.syncLyrics(true));
        this.$store.commit('enableScrolling', false);
      } else {
        // 在 Electron 环境下，即使不显示歌词页面，也保持定时器运行以更新 Touch Bar
        if (process.env.IS_ELECTRON !== true) {
          clearInterval(this.lyricsInterval);
        }
        this.$store.commit('enableScrolling', true);
        // Fullscreen is requested on documentElement, so it makes the whole
        // window fullscreen. Since the only way to leave fullscreen from the
        // UI lives on this page, closing it would leave the window stuck in
        // fullscreen with no way out (minimize/restore stays fullscreen).
        this.exitFullscreen();
      }
    },
  },
  mounted() {
    this.lyricResizeObserver = new ResizeObserver(() => {
      if (this.showLyrics) this.syncLyrics(true);
    });
    this.lyricResizeObserver.observe(this.$refs.lyricSection);
    if (this.showLyrics) { this.setLyricsInterval(); this.$nextTick(this.animateEntrance); }
  },
  created() {
    this.getLyric();
    this.getCoverColor();
    this.initDate();
    // 在 Electron 环境下立即启动歌词定时器，以便 Touch Bar 可以显示歌词
    if (process.env.IS_ELECTRON === true) {
      this.setLyricsInterval();
    }
    this.handleFullscreenKey = e => {
      if (e.key === 'F11') {
        e.preventDefault();
        this.fullscreen();
      }
    };
    this.handleFullscreenChange = () => {
      this.isFullscreen = !!document.fullscreenElement;
    };
    document.addEventListener('keydown', this.handleFullscreenKey);
    document.addEventListener('fullscreenchange', this.handleFullscreenChange);
  },
  beforeDestroy: function () {
    this.lyricRequestGeneration++;
    this.lyricResizeObserver?.disconnect();
    document.removeEventListener('keydown', this.handleFullscreenKey);
    document.removeEventListener('fullscreenchange', this.handleFullscreenChange);
    this.entranceAnimations?.forEach(animation => animation.cancel());
    if (this.timer) {
      clearInterval(this.timer);
    }
    this.exitFullscreen();
  },
  destroyed() {
    clearInterval(this.lyricsInterval);
  },
  methods: {
    animateEntrance() {
      this.entranceAnimations?.forEach(animation => animation.cancel());
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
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
    ...mapMutations(['toggleLyrics', 'updateModal']),
    ...mapActions(['likeATrack']),
    initDate() {
      var _this = this;
      clearInterval(this.timer);
      this.timer = setInterval(function () {
        _this.date = _this.formatTime(new Date());
      }, 1000);
    },
    formatTime(value) {
      let hour = value.getHours().toString();
      let minute = value.getMinutes().toString();
      let second = value.getSeconds().toString();
      return (
        hour.padStart(2, '0') +
        ':' +
        minute.padStart(2, '0') +
        ':' +
        second.padStart(2, '0')
      );
    },
    fullscreen() {
      if (document.fullscreenElement) {
        this.exitFullscreen();
      } else {
        document.documentElement.requestFullscreen();
      }
    },
    exitFullscreen() {
      if (document.fullscreenElement) {
        document.exitFullscreen();
      }
    },
    addToPlaylist() {
      if (!isAccountLoggedIn()) {
        this.showToast(locale.t('toast.needToLogin'));
        return;
      }
      this.$store.dispatch('fetchLikedPlaylist');
      this.updateModal({
        modalName: 'addTrackToPlaylistModal',
        key: 'show',
        value: true,
      });
      this.updateModal({
        modalName: 'addTrackToPlaylistModal',
        key: 'selectedTrackID',
        value: this.currentTrack?.id,
      });
    },
    playPrevTrack() {
      this.player.playPrevTrack();
    },
    playOrPause() {
      this.player.playOrPause();
    },
    playNextTrack() {
      if (this.player.isPersonalFM) {
        this.player.playNextFMTrack();
      } else {
        this.player.playNextTrack();
      }
    },
    async getLyric() {
      if (!this.currentTrack.id) return;
      const generation = this.lyricRequestGeneration = (this.lyricRequestGeneration || 0) + 1;
      const requestedId = this.currentTrack.id;
      this.lyric = [];
      this.tlyric = [];
      this.romalyric = [];
      this.highlightLyricIndex = -1;
      this.wordLines = [];
      this.lyricStatus = 'loading';
      this.instrumental = false;
      this.lyricsTimed = true;
      this.timingSource = null;
      const current = () => generation === this.lyricRequestGeneration && requestedId === this.currentTrack.id;
      const apply = (data, prefer = false) => {
        if (!current()) return;
        const parsed = parseLyricResponse(data, requestedId);
        this.instrumental = this.instrumental || parsed.instrumental;
        if (parsed.wordLines.length) this.wordLines = parsed.wordLines;
        const priority = source => source === 'official' ? 2 : source === 'audio-aligned' ? 1 : 0;
        if (!parsed.lyric.length || (this.lyric.length && (priority(this.timingSource) > priority(parsed.timingSource) || (priority(this.timingSource) === priority(parsed.timingSource) && !prefer)))) return;
        this.lyric = parsed.lyric;
        this.lyricsTimed = parsed.timed;
        this.timingSource = parsed.timingSource;
        this.tlyric = parsed.tlyric;
        this.romalyric = parsed.romalyric;
        this.lyricType = 'translation';
        this.lyricStatus = 'ready';
        this.$nextTick(() => {
          if (this.lyricsTimed) this.syncLyrics(true);
          else this.$refs.lyricsContainer?.scrollTo({ top: 0, behavior: 'instant' });
        });
      };
      const jobs = [
        getLyric(requestedId, { refresh: true }).then(data => apply(data)),
        request({ url: '/lyric/new', params: { id: requestedId } }).then(data => apply(data, true)),
      ];
      if (this.currentTrack.pc && this.currentTrack.cd === null && this.$store.state.data.user?.userId) {
        jobs.push(getCloudLyric(requestedId, this.$store.state.data.user.userId).then(data => apply({ lrc: typeof data.lrc === 'string' ? { lyric: data.lrc } : data.lrc }, true)));
      }
      const results = await Promise.allSettled(jobs);
      if (current() && !this.lyric.length) this.lyricStatus = results.some(result => result.status === 'fulfilled') ? 'empty' : 'error';
    },
    wordsFor(line) {
      const normalize = value => value.replace(/\s+/g, '');
      const match = this.wordLines.find(item => Math.abs(item.start - line.time) < 1 && normalize(item.text) === normalize(line.contents[0]));
      return match?.words || [];
    },
    switchLyricType() {
      this.lyricType =
        this.lyricType === 'translation' ? 'romaPronunciation' : 'translation';
    },
    formatTrackTime(value) {
      return formatTrackTime(value);
    },
    clickLyricLine(value, startPlay = false) {
      // TODO: 双击选择还会选中文字，考虑搞个右键菜单复制歌词
      let jumpFlag = false;
      this.lyric.filter(function (item) {
        if (item.content == '纯音乐，请欣赏') {
          jumpFlag = true;
        }
      });
      if (window.getSelection().toString().length === 0 && !jumpFlag) {
        this.player.seek(value);
      }
      if (startPlay === true) {
        this.player.play();
      }
    },
    openLyricMenu(e, lyric, idx) {
      this.rightClickLyric = { ...lyric, idx };
      this.$refs.lyricMenu.openMenu(e);
      e.preventDefault();
    },
    copyLyric(withTranslation) {
      if (this.rightClickLyric) {
        const idx = this.rightClickLyric.idx;
        if (!withTranslation) {
          copyLyric(this.rightClickLyric.contents[idx]);
        } else {
          copyLyric(this.rightClickLyric.contents.join(' '));
        }
      }
    },
    setLyricsInterval() {
      clearInterval(this.lyricsInterval);
      this.syncLyrics(true);
      this.lyricsInterval = setInterval(() => this.syncLyrics(), 50);
    },
    syncLyrics(force = false) {
        if (!this.lyricsTimed) { this.highlightLyricIndex = -1; return; }
        const progress = this.player.seek(null, false) ?? 0;
        this.lyricSeconds = progress;
        let oldHighlightLyricIndex = this.highlightLyricIndex;
        const activeIndex = this.lyricToShow.findIndex((l, index) => {
          const nextLyric = this.lyricToShow[index + 1];
          return (
            progress >= l.time && (nextLyric ? progress < nextLyric.time : true)
          );
        });
        this.highlightLyricIndex = activeIndex < 0 && this.lyricToShow.length ? 0 : activeIndex;
        if (force || oldHighlightLyricIndex !== this.highlightLyricIndex) {
          // 只在显示歌词页面时才滚动
          if (this.showLyrics) {
            const el = this.$el.querySelector(`#line${this.highlightLyricIndex}`);
            const container = this.$refs.lyricsContainer;
            if (el && container) {
              const top = container.scrollTop + el.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 2 + el.clientHeight / 2;
              container.scrollTo({ top, behavior: force || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
            }
          }

          // 发送当前歌词到主进程（用于 Touch Bar 显示）
          if (ipcRenderer && this.highlightLyricIndex >= 0) {
            const currentLyricLine = this.lyricToShow[this.highlightLyricIndex];
            if (currentLyricLine && currentLyricLine.contents) {
              // 只发送第一行歌词（原文），避免显示过长
              const lyricText = currentLyricLine.contents[0] || '';
              ipcRenderer.send('updateLyric', { lyric: lyricText });
            }
          }
        }
    },
    moveToFMTrash() {
      this.player.moveToFMTrash();
    },
    switchRepeatMode() {
      this.player.switchRepeatMode();
    },
    switchShuffle() {
      this.player.switchShuffle();
    },
    getCoverColor() {
      const trackID = this.currentTrack.id;
      const cover = this.currentTrack.al?.picUrl + '?param=256y256';
      if (!this.currentTrack.al?.picUrl) return;
      Vibrant.from(cover, { colorCount: 1 })
        .getPalette()
        .then(palette => {
          if (this.currentTrack.id !== trackID) return;
          const originColor = Color.rgb((palette.DarkMuted || palette.Muted || palette.Vibrant)._rgb);
          const color = originColor.darken(0.1).rgb().string();
          const color2 = originColor.lighten(0.28).rotate(-30).rgb().string();
          this.coverColor = color;
          this.coverAccent = color2;
          this.background = `linear-gradient(to top left, ${color}, ${color2})`;
        }).catch(() => {});
    },
    hasList() {
      return hasListSource();
    },
    getListPath() {
      return getListSourcePath();
    },
    mute() {
      this.player.mute();
    },
  },
};
</script>

<style lang="scss" scoped>
.listening-room { position: fixed; inset: 0; z-index: 210; display: flex; flex-direction: column; overflow: hidden; padding: 0 !important; color: #fff3e9; background: linear-gradient(125deg, var(--cover-color,#2d1724), #130d15 135%); isolation: isolate; }
.room-artwork-bg { position: absolute; inset: -10%; z-index: -2; background-size: cover; background-position: center; filter: blur(100px) saturate(1.1); opacity: .14; transform: scale(1.15); }
.listening-room::after { content: ''; position: absolute; inset: 0; pointer-events: none; z-index: -1; background: radial-gradient(ellipse at 30% 25%, transparent, #0e081650); }
.room-header { display: flex; align-items: center; justify-content: space-between; padding: 24px 3vw; height: 82px; flex-shrink: 0; }
button, a { color: inherit; } button { cursor: pointer; } button:disabled { opacity: .35; cursor: default; }
.room-header button { border-radius: 30px; height: 38px; padding: 0 14px; background: #ffffff0b; display: inline-flex; align-items: center; justify-content: center; transition: background .2s; } button:hover { background: #ffffff15; }
.room-header .svg-icon { width: 16px; height: 16px; }
.room-brand { font-size: 22px; letter-spacing: -.8px; font-weight: 900; display: flex; align-items: center; gap: 4px; } .room-brand > span { color: #efb3b2; } .room-brand small { font-size: 9px; margin-left: 18px; letter-spacing: 3px; font-weight: 400; opacity: .45; }
.room-header-actions { display: flex; align-items: center; gap: 12px; font-size: 12px; }
.room-stage { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,1fr); gap: clamp(50px,8vw,160px); align-items: center; width: min(1420px,86vw); margin: auto; flex: 1; min-height: 0; }
.room-cover-side { min-width: 0; max-width: 61vh; justify-self: center; width: 100%; }
.room-cover { aspect-ratio: 1; overflow: hidden; border-radius: 9px; border: 5px solid #fff8; box-shadow: 0 24px 80px #0005,0 0 45px #ffffff06; transition: transform 1.2s ease,box-shadow 1.2s; transform: scale(.975); } .room-cover.playing { transform: scale(1); box-shadow: 0 24px 80px #0005,0 0 70px #ffffff10; } .room-cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.room-cover-caption { display: flex; justify-content: space-between; gap: 16px; margin-top: 18px; font-size: 11px; opacity: .4; } .room-cover-caption > span { letter-spacing: 1.8px; font-size: 8px; white-space: nowrap; }
.room-visual-side { width: 100%; min-width: 0; max-width: 650px; }
.room-track-caption { display: flex; justify-content: space-between; gap: 24px; align-items: baseline; margin-top: 18px; margin-bottom: 15px; font-size: 17px; } .room-track-caption > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .room-track-caption > span:last-child { opacity: .65; font-size: 14px; flex-shrink: 0; max-width: 45%; }
.room-time { display: flex; justify-content: space-between; font-size: 10px; opacity: .45; letter-spacing: 1px; margin-top: 10px; }
.room-controls { display: flex; justify-content: center; align-items: center; gap: 25px; margin-top: 0; } .room-controls button { padding: 10px; border-radius: 50%; display: grid; place-items: center; opacity: .7; } .room-controls .svg-icon { width: 18px; height: 18px; } .room-controls #play { width: 48px; height: 48px; border: 1px solid #ffffff28; opacity: 1; background: #ffffff08; } .room-controls #play .svg-icon { width: 22px; height: 22px; } .room-controls button:first-child,.room-controls button:last-child { opacity: .35; } .room-controls button.active { opacity: 1; }
.room-tools { display: flex; gap: 25px; justify-content: center; align-items: center; font-size: 10px; opacity: .45; margin-top: 15px; } .room-tools button { font-size: 10px; } .room-tools .svg-icon { width: 13px; height: 13px; }
.room-lyric-section { position: relative; width: 100%; height: 20vh; min-height: 125px; margin: 20px auto 15px; flex-shrink: 0; text-align: center; }
.lyrics-container { height: 100%; width: 100%; overflow-y: auto; scrollbar-width: none; padding: 10vh 20px; mask-image: linear-gradient(transparent, #000 24%, #000 76%, transparent); }
.lyrics-container::-webkit-scrollbar { display: none; }
.lyrics-container .line { color: #fff3e9; font-size: clamp(22px,2.5vw,38px); font-weight: 650; line-height: 1.6; padding: 9px 0; transition: opacity .55s,transform .7s cubic-bezier(.22,1,.36,1),filter .55s; opacity: .18; cursor: pointer; transform: scale(.91); filter: blur(.6px); }
.lyrics-container .line.near-line { opacity: .38; filter: blur(0); } .lyrics-container .line.highlight { opacity: 1; transform: scale(1); filter: none; transform-origin: center; }
.untimed-label { display: block; font-size: 10px; opacity: .55; letter-spacing: 1px; margin-bottom: 8px; }
.aligned-label { position:absolute;top:0;left:0;width:100%;font-size:9px;opacity:.42;letter-spacing:1px;pointer-events:none; }
.lyrics-container.untimed-lyrics { height: calc(100% - 24px); padding: 8px 20px 25px; mask-image: linear-gradient(transparent, #000 10%, #000 85%, transparent); }
.lyrics-container.untimed-lyrics .line { opacity: .9; transform: none; filter: none; cursor: text; font-size: clamp(19px,2vw,29px); font-weight: 500; padding: 4px 0; }
.translation { display: block; font-size: .5em; font-weight: 400; opacity: .5; }
.room-no-lyrics { display: grid; place-content: center; height: 100%; font-size: clamp(17px,2vw,25px); gap: 8px; } .room-no-lyrics small { font-size: 11px; opacity: .55; }
.lyric-retry { justify-self: center; padding: 5px 12px; font-size: 12px; opacity: .75; border-radius: 16px; background: #ffffff0c; }
.room-progress ::v-deep .vue-slider-rail { background: #ffffff24; } .room-progress ::v-deep .vue-slider-process { background: #fff0df; } .room-progress ::v-deep .vue-slider-dot-handle { background: #fff0df; box-shadow: none; }
@media(max-width: 767px) {
 .room-header { padding: 16px 18px; height: 68px; } .room-brand { font-size: 17px; } .room-brand small { display: none; } .room-header-actions { gap: 5px; } .room-header button { padding: 0 10px; height: 32px; font-size: 10px; }
 .room-stage { width: calc(100% - 40px); grid-template-columns: 1fr; gap: 10px; flex: initial; margin: auto; }
 .room-cover-side { max-width: min(37vw,22vh); } .room-cover { border-width: 3px; } .room-cover-caption { display: none; }
 .room-visual-side { max-width: 520px; margin: auto; } .room-track-caption { margin-top: 2px; font-size: 15px; margin-bottom: 10px; } .room-track-caption > span:last-child { font-size: 12px; }
 .room-visual-side ::v-deep .headphone-stage { height: min(23vh,190px); }
 .room-visual-side ::v-deep .pulse-line { height: 43px; margin-top: 0; }
 .room-controls { gap: 20px; } .room-controls button { padding: 6px; } .room-controls #play { width: 40px; height: 40px; } .room-tools { margin-top: 9px; }
 .room-lyric-section { height: 16vh; min-height: 100px; margin: 8px auto 16px; } .lyrics-container { padding-block: 8vh; } .lyrics-container .line { font-size: 23px; padding: 7px 0; }
 .room-visual-side ::v-deep .audio-waveform { margin-top: 5px; } .room-visual-side ::v-deep .audio-waveform canvas { height: 30px; }
}
@media(max-height: 680px) and (min-width: 768px) { .room-header { height: 60px; padding-block: 10px; } .room-cover-side { max-width: 54vh; } .room-lyric-section { height: 18vh; min-height: 80px; margin-block: 10px; } .room-visual-side ::v-deep .headphone-stage { height: 28vh; } }
@media(prefers-reduced-motion: reduce) { .room-cover,.line { transition: none !important; } }
</style>
