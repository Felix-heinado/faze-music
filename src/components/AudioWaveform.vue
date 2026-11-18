<template>
  <div class="audio-waveform" :data-state="state">
    <div class="waveform-label"><span>{{ status }}</span><span v-if="duration">{{ Math.floor(duration / 60) }}:{{ String(Math.floor(duration % 60)).padStart(2, '0') }}</span></div>
    <canvas ref="canvas" role="slider" tabindex="0" aria-label="歌曲波形，点击定位，左右键调整五秒"
      :aria-valuemin="0" :aria-valuemax="Math.floor(duration)" :aria-valuenow="Math.floor(progress)"
      @pointerdown="seek" @keydown.left.prevent="nudge(-5)" @keydown.right.prevent="nudge(5)" />
  </div>
</template>
<script>
import { mapState } from 'vuex';
// Decode actual PCM audio; never animate a fabricated waveform.
export default {
  data: () => ({ peaks: [], state: 'idle', duration: 0, progress: 0 }),
  computed: {
    ...mapState(['player']),
    trackId() { return this.player.currentTrackID; },
    status() { return { idle: '音频波形', loading: '正在分析音频波形…', ready: '音频波形 · 点击定位', unavailable: '当前音源暂不支持波形分析' }[this.state]; },
  },
  watch: { trackId() { this.load(); } },
  mounted() {
    this.resizeObserver = new ResizeObserver(() => this.draw());
    this.resizeObserver.observe(this.$refs.canvas);
    this.timer = setInterval(() => { this.progress = Number(this.player.seek(null, false)) || 0; this.draw(); }, 120);
    this.load();
  },
  beforeDestroy() { clearInterval(this.timer); this.resizeObserver.disconnect(); this.abort?.abort(); if (this.context?.state !== 'closed') this.context?.close(); },
  methods: {
    async load() {
      this.abort?.abort();
      this.abort = new AbortController();
      const controller = this.abort;
      const track = this.trackId;
      this.peaks = []; this.duration = this.player.currentTrackDuration; this.state = 'loading'; this.draw();
      let context;
      try {
        // The player resolves its source asynchronously after track metadata.
        let source;
        for (let attempt = 0; attempt < 80; attempt++) {
          if (controller.signal.aborted) return;
          source = this.player._howler?._src;
          if (source && this.player.currentTrackID === track) break;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!source || !/^(https:|blob:)/.test(source)) throw new Error('no audio source');
        const response = await fetch(source, { signal: controller.signal, credentials: 'omit' });
        if (!response.ok) throw new Error('audio unavailable');
        if (Number(response.headers.get('content-length')) > 24 * 1024 * 1024) throw new Error('audio too large');
        const buffer = await response.arrayBuffer();
        if (buffer.byteLength > 24 * 1024 * 1024) throw new Error('audio too large');
        context = new AudioContext(); this.context = context;
        const decoded = await context.decodeAudioData(buffer);
        if (controller.signal.aborted || this.trackId !== track) return;
        const samples = decoded.getChannelData(0);
        const count = 180, step = Math.ceil(samples.length / count);
        this.peaks = Array.from({ length: count }, (_, index) => {
          let sum = 0, n = 0;
          for (let i = index * step; i < Math.min(samples.length, (index + 1) * step); i += 32) { sum += samples[i] * samples[i]; n++; }
          return Math.sqrt(sum / Math.max(1, n));
        });
        const max = Math.max(.001, ...this.peaks);
        this.peaks = this.peaks.map(value => value / max);
        this.duration = decoded.duration; this.state = 'ready'; this.draw();
      } catch (error) { if (!controller.signal.aborted) this.state = 'unavailable'; }
      finally { if (context && context.state !== 'closed') await context.close().catch(() => {}); }
    },
    draw() {
      const canvas = this.$refs.canvas;
      if (!canvas) return;
      const width = canvas.clientWidth, height = 52, ratio = devicePixelRatio || 1;
      canvas.width = width * ratio; canvas.height = height * ratio;
      const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
      if (!this.peaks.length) { ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(0, height / 2, width, 1); return; }
      const step = width / this.peaks.length;
      this.peaks.forEach((peak, i) => {
        const bar = Math.max(2, peak * 46);
        ctx.fillStyle = i / this.peaks.length <= this.progress / this.duration ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.28)';
        ctx.fillRect(i * step, (height - bar) / 2, Math.max(1, step - 1), bar);
      });
    },
    seek(event) {
      if (!this.duration) return;
      const bounds = this.$refs.canvas.getBoundingClientRect();
      this.player.seek(Math.max(0, Math.min(this.duration, (event.clientX - bounds.left) / bounds.width * this.duration)));
    },
    nudge(delta) { this.player.seek(Math.max(0, Math.min(this.duration, (Number(this.player.seek()) || 0) + delta))); },
  },
};
</script>
<style scoped>
.audio-waveform { margin-top: 18px; width: 100%; color: rgba(255,255,255,.65); }
.waveform-label { display: flex; justify-content: space-between; font-size: 11px; letter-spacing: .5px; }
canvas { display: block; height: 52px; width: 100%; cursor: pointer; }
</style>
