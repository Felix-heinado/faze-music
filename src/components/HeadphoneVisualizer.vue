<template>
  <div class="headphone-visualizer" :data-state="status" :data-playing="player.playing">
    <div class="headphone-stage"><canvas ref="headphones" aria-label="随音乐律动的耳机轮廓" role="img" /></div>
    <slot />
    <canvas ref="pulse" class="pulse-line" aria-label="随音乐律动的横向声波" role="img" />
    <p v-if="status !== 'ready'" class="analysis-status">{{ status === 'loading' ? '正在读取音频律动…' : '当前音源暂不支持律动分析' }}</p>
  </div>
</template>
<script>
import { mapState } from 'vuex';
import { analyzeAudio, spectrumAt } from '@/utils/audioAnalysis';
const shapes = [
  'M 207 310 C 201 165 270 65 400 65 C 530 65 599 165 593 310',
  'M 222 293 C 222 163 286 83 400 83 C 514 83 578 163 578 293',
  'M 204 280 C 174 278 153 297 150 331 L 153 397 C 157 427 181 441 210 436 L 233 432 C 248 427 253 411 250 393 L 239 308 C 237 288 224 278 204 280 Z',
  'M 596 280 C 626 278 647 297 650 331 L 647 397 C 643 427 619 441 590 436 L 567 432 C 552 427 547 411 550 393 L 561 308 C 563 288 576 278 596 280 Z',
];
export default {
  props: { active: Boolean },
  data: () => ({ status: 'loading' }),
  computed: { ...mapState(['player']), trackId() { return this.player.currentTrackID; } },
  watch: {
    trackId() { this.load(); },
    active(value) { if (value) { this.load(); this.animate(); } else cancelAnimationFrame(this.frame); },
  },
  mounted() {
    this.outlines = shapes.map(d => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', d);
      const length = path.getTotalLength();
      return Array.from({ length: 321 }, (_, i) => {
        const t = length * i / 320, point = path.getPointAtLength(t), next = path.getPointAtLength(Math.min(length, t + 1)), prev = path.getPointAtLength(Math.max(0, t - 1));
        const angle = Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI / 2;
        return { x: point.x, y: point.y, nx: Math.cos(angle), ny: Math.sin(angle) };
      });
    });
    if (this.active) { this.load(); this.animate(); }
  },
  beforeDestroy() { this.generation++; cancelAnimationFrame(this.frame); },
  methods: {
    async load() {
      const generation = this.generation = (this.generation || 0) + 1;
      this.status = 'loading'; this.analysis = null;
      this.outlineMotion = null; this.pulseMotion = null;
      try {
        let source;
        for (let i = 0; i < 100; i++) {
          if (generation !== this.generation) return;
          source = this.player._howler?._src;
          if (source) break;
          await new Promise(resolve => setTimeout(resolve, 100));
        }
        if (!source) throw new Error('no source');
        const analysis = await analyzeAudio(source);
        if (generation !== this.generation) return;
        this.analysis = analysis; this.status = 'ready';
      } catch { if (generation === this.generation) this.status = 'unavailable'; }
    },
    context(canvas, height) {
      const width = canvas.clientWidth, ratio = Math.min(2, devicePixelRatio || 1);
      canvas.width = width * ratio; canvas.height = height * ratio;
      const ctx = canvas.getContext('2d'); ctx.scale(ratio, ratio);
      return { ctx, width };
    },
    animate(time = 0) {
      cancelAnimationFrame(this.frame);
      if (!this.active) return;
      if (time - (this.lastFrame || 0) > 33) {
        this.lastFrame = time;
        const analysis = this.analysis;
        const seconds = Number(this.player.seek(null, false)) || 0;
        const sounding = this.player.playing && analysis;
        const levels = sounding ? spectrumAt(analysis.samples, analysis.sampleRate, seconds) : Array(48).fill(0);
        this.drawHeadphones(levels);
        this.drawPulse(sounding ? analysis : null, seconds);
      }
      this.frame = requestAnimationFrame(t => this.animate(t));
    },
    drawHeadphones(levels) {
      const canvas = this.$refs.headphones; if (!canvas || !this.outlines) return;
      const height = canvas.clientHeight, { ctx, width } = this.context(canvas, height);
      const scale = Math.min(width / 800, height / 520);
      ctx.translate(width / 2, height / 2); ctx.scale(scale, scale); ctx.translate(-400, -260);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const sampleStart = this.analysis ? Math.floor((Number(this.player.seek(null, false)) || 0) * this.analysis.sampleRate) : 0;
      const sounding = this.analysis && this.player.playing;
      if (!this.outlineMotion) this.outlineMotion = this.outlines.map(points => new Float32Array(points.length));
      this.outlines.forEach((points, shape) => {
        const motion = this.outlineMotion[shape];
        points.forEach((point, i) => {
          const band = levels[Math.floor(i / points.length * levels.length)] || 0;
          const signal = sounding ? this.analysis.samples[sampleStart + i * 3] || 0 : 0;
          // Small, damped deviations keep the outline steady between beats.
          const target = Math.max(-3.5, Math.min(3.5, signal * 4 + band * 1.4));
          motion[i] = sounding ? motion[i] + (target - motion[i]) * .18 : 0;
        });
        for (let layer = 0; layer < 2; layer++) {
          ctx.beginPath();
          points.forEach((point, i) => {
            const displacement = motion[i] * (layer ? -.45 : 1);
            const x = point.x + point.nx * displacement, y = point.y + point.ny * displacement;
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.strokeStyle = layer ? 'rgba(255,238,218,.32)' : 'rgba(255,244,231,.94)';
          ctx.lineWidth = shape === 1 ? 1.3 : 2.4;
          ctx.shadowColor = 'rgba(255,213,177,.3)'; ctx.shadowBlur = 5;
          ctx.stroke();
        }
      });
    },
    drawPulse(analysis, seconds) {
      const canvas = this.$refs.pulse; if (!canvas) return;
      const { ctx, width } = this.context(canvas, 72), middle = 36;
      ctx.beginPath();
      const start = analysis ? Math.floor(seconds * analysis.sampleRate) : 0;
      if (this.pulseMotion?.length !== Math.floor(width) + 1) this.pulseMotion = new Float32Array(Math.floor(width) + 1);
      for (let x = 0; x <= width; x += 1) {
        const sample = analysis?.samples[start + Math.floor(x / Math.max(1, width) * 2048)] || 0;
        const envelope = Math.sin(Math.PI * x / Math.max(1, width)) ** .5;
        const target = Math.tanh(sample * 1.8) * 10 * envelope;
        this.pulseMotion[x] = analysis ? this.pulseMotion[x] + (target - this.pulseMotion[x]) * .25 : 0;
        const y = middle + this.pulseMotion[x];
        if (!x) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      const gradient = ctx.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, 'rgba(255,236,220,0)'); gradient.addColorStop(.2, 'rgba(255,236,220,.7)'); gradient.addColorStop(.5, '#fff2e6'); gradient.addColorStop(.8, 'rgba(255,236,220,.7)'); gradient.addColorStop(1, 'rgba(255,236,220,0)');
      ctx.strokeStyle = gradient; ctx.lineWidth = 1.4; ctx.shadowColor = '#ffe3cb'; ctx.shadowBlur = 3; ctx.stroke();
    },
  },
};
</script>
<style scoped>
.headphone-visualizer { width: 100%; }
.headphone-stage { height: clamp(200px, 36vh, 420px); display: grid; place-items: center; }
.headphone-stage canvas { width: 100%; height: 100%; }
.pulse-line { display: block; width: 100%; height: 72px; margin-top: 6px; }
.analysis-status { text-align: center; font-size: 11px; color: #fff8; height: 16px; margin: 0; }
@media(max-width: 767px) { .headphone-stage { height: 190px; } .pulse-line { height: 54px; } }
</style>
