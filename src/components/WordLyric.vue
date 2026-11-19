<template>
  <span class="word-lyric" :class="{ 'is-timed': words.length }" @click.right="$emit('click', $event)">
    <template v-if="words.length">
      <span v-for="(word, index) in words" :key="index" class="timed-word" :style="{ '--word-progress': progress(word) + '%' }">{{ word.text }}</span>
    </template>
    <template v-else>{{ text }}</template>
  </span>
</template>
<script>
import { wordProgress } from '@/utils/yrc';
export default {
  props: { text: { type: String, default: '' }, words: { type: Array, default: () => [] }, seconds: { type: Number, default: 0 } },
  methods: { progress(word) { return wordProgress(word, this.seconds); } },
};
</script>
<style scoped>
.word-lyric { white-space: pre-wrap; }
.word-lyric .timed-word {
  opacity: 1 !important;
  display: inline !important;
  color: transparent;
  background-image: linear-gradient(to right, var(--word-ink, #fff) 0%, var(--word-ink, #fff) var(--word-progress), var(--word-idle, #ffffff61) var(--word-progress), var(--word-idle, #ffffff61) 100%);
  -webkit-background-clip: text;
  background-clip: text;
}
@media (forced-colors: active) {
  .word-lyric .timed-word { color: CanvasText; background-image: none; }
}
</style>
