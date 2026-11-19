<template>
  <fieldset class="room-preferences">
    <legend>沉浸播放器</legend>
    <label>播放模板
      <select :value="settings.listeningRoomLayout" @change="set('listeningRoomLayout', $event.target.value)">
        <option value="vinyl">唱片机</option>
        <option value="headphones">耳机律动</option>
      </select>
    </label>
    <label>播放主题
      <select :value="settings.listeningRoomTheme" @change="set('listeningRoomTheme', $event.target.value)">
        <option value="auto">跟随软件外观</option>
        <option value="light">白昼</option>
        <option value="dark">暗夜</option>
      </select>
    </label>
    <label v-if="settings.listeningRoomLayout === 'vinyl'">玻璃不透明度 <output>{{ settings.listeningRoomGlassOpacity }}%</output>
      <input type="range" min="0" max="100" aria-label="玻璃不透明度" :value="settings.listeningRoomGlassOpacity" @input="setNumber('listeningRoomGlassOpacity', $event)" />
    </label>
    <label v-if="settings.listeningRoomLayout === 'vinyl'">玻璃模糊 <output>{{ settings.listeningRoomGlassBlur }} px</output>
      <input type="range" min="0" max="36" aria-label="玻璃模糊" :value="settings.listeningRoomGlassBlur" @input="setNumber('listeningRoomGlassBlur', $event)" />
    </label>
    <a href="https://github.com/JiAng10es/Discflow/releases/tag/v2.0.7" target="_blank" rel="noopener noreferrer">唱片机设计参考 Discflow ↗</a>
  </fieldset>
</template>

<script>
import { mapState } from 'vuex';
export default {
  computed: mapState(['settings']),
  methods: {
    set(key, value) { this.$store.commit('updateSettings', { key, value }); },
    setNumber(key, event) { this.set(key, Number(event.target.value)); },
  },
};
</script>

<style scoped>
.room-preferences { display: grid; gap: 16px; min-width: 0; margin: 0; padding: 0; border: 0; color: inherit; }
legend { font-size: 16px; font-weight: 650; margin: 0 0 17px; padding: 0; }
label { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 8px; font-size: 13px; }
select { border: 1px solid var(--glass-border, #8885); border-radius: 9px; padding: 6px 8px; background: var(--room-panel, var(--color-secondary-bg)); color: inherit; }
input { grid-column: 1 / -1; width: 100%; margin: 0; accent-color: currentColor; }
output, a { font-size: 12px; }
a { color: inherit; text-decoration: underline; text-underline-offset: 3px; justify-self: start; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
</style>
