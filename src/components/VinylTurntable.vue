<template>
  <div class="vinyl-turntable" :class="{ spinning: playing }">
    <div class="vinyl-deck" aria-hidden="true">
      <div class="platter"></div>
      <div class="record">
        <div class="record-label">
          <img v-if="cover" :src="cover" alt="" />
          <span v-else>Heina.</span>
          <i class="record-spindle"></i>
        </div>
      </div>
      <div class="tonearm-pivot">
        <div class="tonearm" :style="{ '--arm-angle': armAngle + 'deg' }">
          <i class="tonearm-counterweight"></i>
          <i class="tonearm-shaft"></i>
          <i class="tonearm-head"></i>
        </div>
      </div>
      <span class="deck-indicator"></span>
    </div>
    <div class="record-sleeve">
      <img v-if="cover" :src="cover" :alt="album + ' 专辑封面'" />
      <span v-else>Heina.</span>
    </div>
  </div>
</template>

<script>
export default {
  props: { cover: String, album: String, playing: Boolean, progress: Number, duration: Number },
  computed: {
    armAngle() {
      if (!this.playing) return -9;
      const fraction = this.duration > 0 ? this.progress / this.duration : 0;
      return 28 + 16 * Math.max(0, Math.min(1, fraction));
    },
  },
};
</script>

<style scoped>
.vinyl-turntable { position: relative; isolation: isolate; width: 100%; aspect-ratio: 1.55; }
.vinyl-deck {
  position: absolute; inset: 0 0 0 17%; border-radius: 7%;
  background: linear-gradient(150deg, var(--deck-top), var(--deck-edge));
  border: 1px solid var(--glass-border);
  box-shadow: 0 24px 48px var(--deck-shadow), inset 0 1px 0 var(--glass-rim), inset 0 -3px 6px #0004;
}
.platter, .record { position: absolute; aspect-ratio: 1; border-radius: 50%; top: 50%; }
.platter {
  width: 76%; left: 5%; transform: translateY(-50%);
  background: repeating-conic-gradient(#a9a9ad 0deg 1.4deg,#45454a 1.4deg 3.4deg);
  border: 1px solid #89898c; box-shadow: 0 9px 19px #0009;
}
.record {
  width: 72%; left: 7%;
  background:
    repeating-radial-gradient(circle, transparent 0 2px, #fff1 2.5px, #0005 3.5px),
    conic-gradient(from 20deg, #050505 4%, var(--cover-color) 14%, #18181b 25%, #060606 49%, var(--cover-color) 62%, #161618 73%, #050505 94%);
  border: 1px solid #000;
  box-shadow: inset 0 0 12px #000d;
  display: grid; place-items: center;
  animation: platter-spin 1.8s linear infinite paused;
}
.spinning .record { animation-play-state: running; }
@keyframes platter-spin {
  from { transform: translateY(-50%) rotate(0); }
  to { transform: translateY(-50%) rotate(360deg); }
}
.record-label {
  position: relative; width: 34%; aspect-ratio: 1; border-radius: 50%; overflow: hidden;
  display: grid; place-items: center; background: var(--cover-accent); color: white; font-weight: 800;
  box-shadow: 0 0 0 2px #000b;
}
.record-label img, .record-sleeve img { width: 100%; height: 100%; display: block; object-fit: cover; }
.record-spindle {
  position: absolute; width: 8%; aspect-ratio: 1; border-radius: 50%;
  background: radial-gradient(at 35% 30%, #f2f1ed, #69696f 55%, #29292c 80%);
  box-shadow: 0 1px 2px #000;
}
.tonearm-pivot {
  position: absolute; left: 81%; top: 14%; width: 12%; aspect-ratio: 1;
  border-radius: 50%; background: radial-gradient(circle, #999ba1, #43454a 39%, #18191a 41%, #393a3f 75%);
  box-shadow: 0 4px 9px #0009, inset 0 1px 1px #fff4; z-index: 2;
}
.tonearm {
  position: absolute; top: 50%; left: 50%; width: 18%; height: 445%;
  transform-origin: 50% 0; transform: translateX(-50%) rotate(var(--arm-angle));
  transition: transform 850ms cubic-bezier(.22,1,.36,1);
}
.tonearm-shaft, .tonearm-head, .tonearm-counterweight {
  position: absolute; left: 50%; transform: translateX(-50%);
}
.tonearm-shaft {
  inset: 0 0 5%; width: 100%; border-radius: 999px; transform: none;
  background: linear-gradient(90deg,#45454a,#dedce0 45%,#86868b 74%,#373739);
  box-shadow: 3px 3px 6px #0007;
}
.tonearm-counterweight {
  width: 300%; height: 13%; top: -10%; border-radius: 30%;
  background: linear-gradient(90deg,#252529,#79797e,#252529); box-shadow: 0 2px 4px #0009;
}
.tonearm-head {
  width: 225%; height: 16%; bottom: 0; border-radius: 13%;
  background: linear-gradient(120deg,#5c5e63,#18191c 65%);
  box-shadow: 0 4px 6px #0008;
}
.tonearm-head::after {
  content: ''; position: absolute; inset: auto 12% 4% auto; width: 27%; aspect-ratio: 1;
  border-radius: 50%; background: #d0b57a;
}
.deck-indicator {
  position: absolute; right: 6%; bottom: 7%; width: 1.5%; aspect-ratio: 1;
  border-radius: 50%; background: #77767a;
}
.spinning .deck-indicator { background: #d0b57a; box-shadow: 0 0 8px #d0b57ab0; }
.record-sleeve {
  position: absolute; z-index: 3; left: 0; bottom: -1.8%; width: 47%; aspect-ratio: 1;
  display: grid; place-items: center; overflow: hidden; border-radius: 3%;
  border: 1px solid var(--glass-border); background: var(--cover-color); color: white;
  box-shadow: 0 16px 24px #0005, 2px 0 4px #0005; transform: rotate(-4deg);
}
.record-sleeve::after {
  content: ''; position: absolute; inset: 0; pointer-events: none;
  background: linear-gradient(90deg,#0003,transparent 3%,#fff3 4%,transparent 6%),
    linear-gradient(155deg,#fff2,transparent 55%);
}
@media (prefers-reduced-motion: reduce) {
  .record { animation: none; transform: translateY(-50%); }
  .tonearm { transition: none; }
}
</style>
