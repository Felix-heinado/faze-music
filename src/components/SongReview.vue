<template>
  <section class="detail-review" :data-song-id="track.id" aria-label="这首歌的专属评价">
    <div class="review-heading"><h2>关于这首歌<span> / LINER NOTES</span></h2><small>{{ label }}</small></div>
    <template v-if="review && !editing">
      <h3 v-if="review.title">{{ review.title }}</h3>
      <div class="review-body"><template v-if="review === original && original.passages"><div v-for="passage in original.passages" :key="passage.sourceIds.join('-')" class="review-passage"><p v-for="(paragraph,index) in passage.paragraphs" :key="index">{{ paragraph }}</p><p class="review-source">{{ passage.sourceNote }} · {{ passage.sourceIds.join(' / ') }}</p></div></template><template v-else><p v-for="(paragraph,index) in review.paragraphs" :key="index">{{ paragraph }}</p></template></div>
      <p v-if="!(review === original && original.passages)" class="review-source">{{ sourceLabel }}</p>
    </template>
    <div v-else-if="!editing" class="review-pending"><span class="review-mark" aria-hidden="true">“</span><div><p>「{{ track.name }}」的听后记，留在这里。</p><small>从一句听感开始，也可以按我的文风起草。</small></div></div>

    <form v-if="editing" class="review-editor" @submit.prevent="saveEdit">
      <label>标题 <input v-model="editTitle" maxlength="100" placeholder="留空也可以" /></label>
      <label>这首歌的听后记 <textarea ref="editor" v-model="editText" rows="7" maxlength="16000" required placeholder="写下你听到的、在意的…"></textarea></label>
      <div class="review-toolbar"><button class="review-primary" type="submit">保存听后记</button><button type="button" @click="editing = false">取消修改</button></div>
    </form>
    <div v-else class="review-toolbar">
      <button class="review-primary" :disabled="generating" @click="generate">{{ review ? '再按我的文风起草' : '按我的文风写评' }} <span aria-hidden="true">↗</span></button>
      <button :disabled="generating" @click="startEdit">{{ review ? '编辑这篇' : '自己写几句' }}</button>
      <button class="settings-toggle" :aria-expanded="String(settingsOpen)" @click="settingsOpen = !settingsOpen">写评设置 {{ settingsOpen ? '−' : '+' }}</button>
      <button v-if="generating" @click="cancel">停止生成</button>
    </div>
    <div v-if="generating" class="review-status" role="status"><span class="review-pulse"></span>正在为「{{ track.name }}」起草，通常需要十几秒…</div>
    <p v-if="error" class="review-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="review-notice" role="status">{{ notice }}</p>

    <div v-show="settingsOpen" class="review-settings">
      <div class="settings-intro"><h3>把你的写作声音，留给下一首。</h3><p>原评直接展示，不调用 AI。点击写评才使用所选服务的额度，草稿按歌曲保存在此浏览器。</p></div>
      <div class="review-settings-grid">
        <label>模型服务 <select v-model="settings.provider" :disabled="busy" @change="changeProvider"><option v-for="provider in providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option></select></label>
        <label>接口类型 <select v-model="settings.protocol" :disabled="busy"><option value="chat">Chat Completions</option><option value="responses">Responses</option></select></label>
        <label class="key-field">API 令牌 <input v-model.trim="key" type="password" autocomplete="off" spellcheck="false" :disabled="busy" placeholder="粘贴在服务中创建的令牌" @input="rememberKey" /></label>
        <label>模型名称 <input v-model.trim="settings.model" :list="'review-models-'+track.id" maxlength="160" :disabled="busy" placeholder="先读取可用模型，或填写名称" /><datalist :id="'review-models-'+track.id"><option v-for="model in models" :key="model" :value="model"></option></datalist></label>
      </div>
      <div class="review-toolbar"><button :disabled="busy || !key" @click="loadModels">{{ loadingModels ? '正在读取…' : '读取可用模型' }}</button><button :disabled="busy" @click="saveSettings">保存设置</button><button :disabled="busy || !key" @click="forgetKey">清除令牌</button><a :href="provider.keys" target="_blank" rel="noopener noreferrer">前往{{ provider.name }}创建令牌 ↗</a></div>
      <p class="settings-footnote">接口地址：{{ provider.url }} · 令牌只在本页会话内使用，刷新后需重新填写；模型名称会保留。</p>
      <p v-if="settings.provider === 'sufe'" class="settings-footnote">学校令牌由浏览器直接发往 TokenHub，不经过 Faze 云服务器。请保持能访问学校服务的网络。</p>
      <label class="listening-label">这首歌的听感笔记 <span>可选 · {{ notes.length }}/1600</span><textarea v-model="notes" rows="3" maxlength="1600" :disabled="generating" placeholder="比如：前半段清音吉他贴着低声人声，第二遍副歌鼓进来，我更喜欢前面的克制。"></textarea></label>
      <p class="settings-footnote">没有笔记时，会从当前歌词写短评；想写编曲、人声或纯音乐，补充一两句实际听感。发送内容为当前歌的资料、歌词、文风例句及笔记。</p>
    </div>

    <div class="review-bottom">
      <span v-if="review">{{ original && review === original ? '原文保留，随时细听。' : '仅保存在此浏览器 · 可以继续修改' }}</span><span v-else>每一首，都有自己的话要说。</span>
      <div><button v-if="saved && original" :disabled="busy || editing" @click="restore">恢复原评</button><button v-else-if="saved" :disabled="busy || editing" @click="remove">移除草稿</button><button v-if="review" @click="exportReview">导出这篇</button><router-link to="/notes">原评选集 ↗</router-link></div>
    </div>
    <div v-if="albumNotes.length" class="album-notes"><h3>同专辑的原评片段</h3><p>这些原评已确认专辑，具体曲目或版本仍待核对。</p><router-link v-for="note in albumNotes" :key="note.id" :to="'/notes/'+note.id">{{ note.recording.title }} · {{ note.id }} ↗</router-link></div>
  </section>
</template>

<script>
import { songReviews } from '@/data/songReviews';
import journal from '@/data/reviewJournal.json';
import { originalForTrack, readNote, writeNote, reviewProviders, readModelSettings, saveModelSettings, modelKey, reviewRequest, validNote } from '@/utils/reviews';
export default {
  name: 'SongReview',
  props: { track: { type: Object, required: true } },
  data: () => ({ saved: null, unsaved: null, editing: false, editTitle: '', editText: '', error: '', notice: '', generating: false, loadingModels: false,
    settingsOpen: false, settings: { provider: 'sufe', model: '', protocol: 'chat' }, key: '', models: [], notes: '', providers: reviewProviders }),
  computed: {
    id() { return String(this.track.id); },
    original() { return originalForTrack(this.track, songReviews); },
    albumNotes() { return journal.filter(e => !e.songId && e.albumId && e.albumId === String(this.track.al?.id)); },
    review() { return this.unsaved || this.saved || this.original; },
    busy() { return this.generating || this.loadingModels; },
    provider() { return this.providers.find(p => p.id === this.settings.provider) || this.providers[0]; },
    label() { return !this.review ? 'FAZE / 待写入' : this.review.kind === 'original' ? 'FAZE / 本人原评' : this.review.generated ? 'FAZE / AI 草稿' : this.review.kind === 'edited-original' ? 'FAZE / 原评修改稿' : 'FAZE / 我的听后记'; },
    sourceLabel() { return this.review?.kind === 'original' ? `${this.review.sourceNote} · ${this.review.sourceIds.join('、')}` : this.review?.generated ? `按本人文风起草 · ${this.review.basis || '听感笔记'} · ${this.review.model || ''}` : '我的记录 · 可继续修改'; },
  },
  created() {
    this.saved = readNote(localStorage, this.id);
    this.settings = readModelSettings(localStorage); this.key = modelKey(undefined, this.settings.provider);
  },
  beforeDestroy() { this.cancel(); },
  methods: {
    rememberKey() { modelKey(this.key, this.settings.provider); },
    changeProvider() { this.models = []; this.settings.model = ''; this.key = modelKey(undefined, this.settings.provider); },
    forgetKey() { this.key = ''; modelKey('', this.settings.provider); this.notice = '令牌已清除。'; },
    saveSettings() { try { saveModelSettings(localStorage, this.settings); this.notice = '模型设置已保存，令牌仅在会话内使用。'; this.error = ''; } catch { this.error = '浏览器未允许保存设置，本次仍可以使用。'; } },
    async loadModels() {
      this.error = ''; this.notice = ''; this.loadingModels = true;
      const controller = this.requestController = new AbortController();
      try {
        const data = await reviewRequest('models', { provider: this.settings.provider }, this.key, controller.signal);
        if (controller.signal.aborted) return;
        this.models = data.models || [];
        this.notice = this.models.length ? `已读取 ${this.models.length} 个可用模型，请在模型名称中选择。` : '服务未返回模型列表，可以手动填写模型名称。';
      } catch (error) { if (controller === this.requestController && !controller.signal.aborted && error.name !== 'AbortError') this.error = error.message; }
      finally { if (controller === this.requestController) this.loadingModels = false; }
    },
    async generate() {
      if (this.busy) return;
      this.error = ''; this.notice = '';
      if (!this.key || !this.settings.model) { this.settingsOpen = true; this.error = '先填写学校或其他服务的令牌，并选择模型，就可以按你的文风写评。'; return; }
      this.rememberKey();
      try { saveModelSettings(localStorage, this.settings); } catch { /* Generation can run when storage is unavailable. */ }
      this.generating = true;
      const controller = this.requestController = new AbortController();
      try {
        const data = await reviewRequest('generate', { ...this.settings, songId: this.id, notes: this.notes }, this.key, controller.signal);
        if (controller.signal.aborted) return;
        const note = validNote(data.review, this.id);
        if (!note) throw new Error('返回的评价与当前歌曲不匹配，请重新生成。');
        this.unsaved = note;
        try { this.saved = writeNote(localStorage, this.id, note); this.unsaved = null; this.notice = '草稿已保存，听一遍再改成你想说的话。'; }
        catch { this.error = '草稿已生成，但浏览器保存失败。请导出这篇，避免刷新后丢失。'; }
      } catch (error) { if (controller === this.requestController && !controller.signal.aborted && error.name !== 'AbortError') { this.error = error.message; if (/笔记|歌词材料/.test(error.message)) this.settingsOpen = true; } }
      finally { if (controller === this.requestController) this.generating = false; }
    },
    cancel() { this.requestController?.abort(); this.generating = false; this.loadingModels = false; },
    startEdit() { this.editTitle = this.review?.title || ''; this.editText = this.review?.paragraphs.join('\n\n') || ''; this.editing = true; this.error = ''; this.notice = ''; this.$nextTick(() => this.$refs.editor?.focus()); },
    saveEdit() {
      const paragraphs = this.editText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      if (!paragraphs.length) { this.error = '先写一句听感再保存。'; return; }
      const note = { ...this.review, songId: this.id, title: this.editTitle.trim(), paragraphs, kind: this.review?.generated ? 'draft' : this.original ? 'edited-original' : 'personal', updatedAt: Date.now() };
      try { this.saved = writeNote(localStorage, this.id, note); this.unsaved = null; this.editing = false; this.error = ''; this.notice = '听后记已保存。'; }
      catch { this.error = '保存失败，请保留当前文字或检查浏览器存储空间。'; }
    },
    restore() { try { writeNote(localStorage, this.id, null); this.saved = null; this.unsaved = null; this.error = ''; this.notice = '已恢复本人原评。'; } catch { this.error = '浏览器未能保存，请稍后再试。'; } },
    remove() { this.restore(); if (!this.saved) this.notice = '本地草稿已移除，可以重新写。'; },
    exportReview() {
      const payload = { version: 1, song: { id: this.id, name: this.track.name, artists: this.track.ar.map(a => a.name), album: this.track.al?.name }, review: this.review };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = `Faze-听后记-${this.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  },
};
</script>

<style lang="scss" scoped>
.detail-review { max-width:1240px;margin:30px auto 0;padding:26px 0 18px;border-top:1px solid #ffffff33;color:#f7f5f0; }
.review-heading { display:flex;align-items:center;justify-content:space-between;gap:20px; }h2 { font-size:17px;font-weight:500;margin:0; }h2 span { font-size:9px;letter-spacing:2px;margin-left:10px;opacity:.4; }.review-heading>small { font-size:10px;color:#ddd8ce; }h3 { font-size:22px;margin:25px 0 15px; }
.review-body { max-width:100ch; }.review-body p { font-size:16px;line-height:2;white-space:pre-line;overflow-wrap:anywhere;margin:22px 0 12px; }.review-source { font-size:11px;color:#c3bdb3;line-height:1.8; }
.review-body .review-source { font-size:11px;line-height:1.8;margin:10px 0 20px; }.review-passage+.review-passage { border-top:1px solid #ffffff22;margin-top:25px;padding-top:4px; }.album-notes { border-top:1px solid #ffffff25;padding-top:8px;margin-top:25px; }.album-notes h3 { font-size:15px; }.album-notes p,.album-notes a { font-size:12px;line-height:1.8;color:#d0c9bf; }.album-notes a { display:block;margin:10px 0; }
.review-pending { display:flex;align-items:center;gap:22px;padding:20px 0 8px; }.review-mark { font:70px Georgia,serif;color:#ffffff33;height:55px; }.review-pending p { font-size:16px;line-height:1.7;margin:0 0 7px; }.review-pending small { font-size:12px;color:#bfbcb5; }
button,a { color:inherit;cursor:pointer; }button:disabled { opacity:.45;cursor:default; }button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible { outline:2px solid #f3e2cf;outline-offset:4px; }
.review-toolbar { display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:20px; }.review-toolbar button,.review-toolbar a { font-size:12px;line-height:1.6;min-height:36px; }.review-toolbar .review-primary { border:1px solid #e9e2d3a0;border-radius:24px;padding:9px 18px;background:#f5eddd12; }.review-primary span { margin-left:10px; }.settings-toggle { margin-left:auto; }
.review-status,.review-error,.review-notice { font-size:12px;line-height:1.8;margin:16px 0; }.review-error { color:#ffd0c6; }.review-notice { color:#d9dfcc; }.review-status { display:flex;gap:10px;align-items:center; }.review-pulse { width:6px;height:6px;flex:none;border-radius:50%;background:#e8decb;animation:breathe 1.4s infinite; }
.review-settings { margin-top:22px;border:1px solid #ffffff28;border-radius:8px;padding:24px;background:#15161a65; }.settings-intro h3 { font-size:18px;margin:0 0 10px;font-weight:500; }.settings-intro p,.settings-footnote { font-size:12px;line-height:1.9;color:#c9c6bd; }.review-settings-grid { display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:22px 0 4px; }
label { display:flex;flex-direction:column;gap:10px;font-size:12px;line-height:1.6;color:#e0dcd3; }input,select,textarea { box-sizing:border-box;width:100%;min-width:0;border:1px solid #ffffff30;border-radius:5px;background:#17191fd4;color:#f7f5f0;font:inherit;line-height:1.7;padding:10px 12px; }option { background:#202126; }textarea { resize:vertical; }input::placeholder,textarea::placeholder { color:#aaa69e; }.settings-footnote { font-size:11px;overflow-wrap:anywhere; }.listening-label { margin-top:22px; }.listening-label span { font-size:10px;color:#bcb9af; }.review-editor { display:grid;gap:16px;margin-top:22px; }.review-editor textarea { font-size:15px;line-height:1.9; }.review-bottom { display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:24px;font-size:11px;line-height:1.8;color:#bfbcb5; }.review-bottom>div { display:flex;gap:18px;flex-wrap:wrap; }.review-bottom button,.review-bottom a { font-size:11px; }
@keyframes breathe { 50% { opacity:.25; } }
@media(max-width:767px) { .review-heading h2 span { display:none; }.review-heading { gap:12px; }.review-pending p { font-size:14px; }.review-body p { font-size:15px; }.review-settings { padding:18px 14px; }.review-settings-grid { grid-template-columns:1fr;gap:15px; }.review-toolbar { gap:10px 17px; }.settings-toggle { margin-left:0; }.review-bottom>span { width:100%; } }
@media(prefers-reduced-motion:reduce) { .review-pulse { animation:none; } }
</style>
