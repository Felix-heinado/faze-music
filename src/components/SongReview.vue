<template>
  <div class="detail-review" :data-song-id="track.id">
    <article v-if="publicReview" class="published-review" aria-label="heinado 的乐评">
      <div class="review-heading">
        <h2>heinado 的乐评</h2>
        <small v-if="relatedReview">{{ relatedReview.scopeLabel }}</small>
      </div>
      <h3 v-if="publicReview.title">{{ publicReview.title }}</h3>
      <div class="review-body">
        <div v-for="passage in publicPassages" :key="passage.sourceIds.join('-')" class="review-passage">
          <p v-for="(paragraph, index) in passage.paragraphs" :key="index">{{ paragraph }}</p>
          <p class="review-source">{{ passage.sourceNote }}</p>
        </div>
      </div>
      <div v-if="relatedReview" class="review-edition">
        <p>{{ relatedReview.catalogNote }}</p>
        <a :href="relatedReview.recordingLink.url" target="_blank" rel="noopener noreferrer">{{ relatedReview.recordingLink.label }} ↗</a>
      </div>
      <router-link to="/notes" class="column-link">更多乐评 ↗</router-link>
    </article>

    <section class="personal-review" aria-label="我的听后记">
      <div class="review-heading"><h2>我的听后记</h2><small>{{ personalLabel }}</small></div>
      <template v-if="personalNote && !editing">
        <h3 v-if="personalNote.title">{{ personalNote.title }}</h3>
        <div class="review-body"><p v-for="(paragraph, index) in personalNote.paragraphs" :key="index">{{ paragraph }}</p></div>
        <p v-if="personalNote.generated" class="review-source">
          {{ personalNote.basis }}<template v-if="personalNote.model"> · {{ personalNote.model }}</template>
          <template v-if="personalNote.lyricSource"> · <a :href="personalNote.lyricSource.url" target="_blank" rel="noopener noreferrer">{{ personalNote.lyricSource.label }} ↗</a></template>
        </p>
      </template>

      <form v-if="editing" class="review-editor" @submit.prevent="saveEdit">
        <label>标题 <input v-model="editTitle" maxlength="100" placeholder="留空也可以" /></label>
        <label>听后记 <textarea ref="editor" v-model="editText" rows="7" maxlength="16000" required placeholder="写下你听到的、在意的…" /></label>
        <div class="review-toolbar"><button class="review-primary" type="submit">保存听后记</button><button type="button" @click="editing = false">取消编辑</button></div>
      </form>
      <div v-else class="review-toolbar">
        <button class="review-primary" :disabled="generating" @click="startEdit">{{ personalNote ? '编辑听后记' : '写听后记' }}</button>
        <button v-if="!personalNote || personalNote.generated" :disabled="generating" @click="generate">{{ personalNote?.generated ? '重新起草' : 'AI 起草' }}</button>
        <button class="settings-toggle" :aria-expanded="String(settingsOpen)" @click="settingsOpen = !settingsOpen">写评设置 {{ settingsOpen ? '−' : '+' }}</button>
        <button v-if="generating" @click="cancel">停止生成</button>
      </div>
      <div v-if="generating" class="review-status" role="status"><span class="review-pulse" aria-hidden="true" />正在起草听后记…</div>
      <p v-if="error" class="review-error" role="alert">{{ error }}</p>
      <p v-if="notice" class="review-notice" role="status">{{ notice }}</p>

      <div v-show="settingsOpen" class="review-settings">
        <label class="listening-label">这首歌的听感笔记 <span>可选 · {{ notes.length }}/1600</span><textarea v-model="notes" rows="3" maxlength="1600" :disabled="generating" placeholder="比如：前半段清音吉他贴着低声人声，第二遍副歌鼓进来，我更喜欢前面的克制。" /></label>
        <button v-if="!lyricsOpen" class="supplement-toggle" style="margin-top:18px;font-size:12px;min-height:36px" @click="lyricsOpen = true">补充这首歌的歌词 +</button>
        <label v-if="lyricsOpen" class="listening-label">这首歌的歌词 <span>可选 · {{ supplementalLyrics.length }}/4000</span><textarea v-model="supplementalLyrics" rows="5" maxlength="4000" :disabled="generating" placeholder="粘贴这首歌的歌词正文，原文或译文都可以。" /></label>
        <p class="settings-footnote">AI 可以结合你的听感起草，也可以单独解读歌词。纯音乐和缺歌词的歌曲需要补充听感或歌词。</p>
        <review-model-settings ref="modelSettings" :disabled="generating" @change="updateModel" />
      </div>

      <div class="review-bottom">
        <span>仅保存在此浏览器</span>
        <div v-if="personalNote && !editing">
          <button v-if="saved" :disabled="busy" @click="remove">移除听后记</button>
          <button @click="exportReview">导出听后记</button>
        </div>
      </div>
    </section>
  </div>
</template>

<script>
import { songReviews } from '@/data/songReviews';
import journal from '@/data/reviewJournal.json';
import ReviewModelSettings from '@/components/ReviewModelSettings.vue';
import { originalForTrack, readNote, writeNote, readModelSettings, modelKey, reviewRequest, validNote } from '@/utils/reviews';
export default {
  name: 'SongReview',
  components: { ReviewModelSettings },
  props: { track: { type: Object, required: true } },
  data: () => ({ saved: null, unsaved: null, editing: false, editTitle: '', editText: '', error: '', notice: '', generating: false, loadingModels: false,
    settingsOpen: false, settings: { credentialMode: 'shared', provider: 'sufe', model: '', protocol: 'chat' }, key: '', shared: { available: false }, notes: '', lyricsOpen: false, supplementalLyrics: '' }),
  computed: {
    id() { return String(this.track.id); },
    original() { return originalForTrack(this.track, songReviews); },
    relatedReview() { return journal.find(entry => entry.relatedSongId === this.id); },
    publicReview() { return this.original || this.relatedReview; },
    publicPassages() { return this.publicReview.passages || [this.publicReview]; },
    personalNote() { return this.unsaved || this.saved; },
    busy() { return this.generating || this.loadingModels; },
    personalLabel() {
      if (this.personalNote?.generated) return 'AI 草稿';
      return this.personalNote?.kind === 'edited-original' ? '旧版乐评副本' : '';
    },
  },
  created() {
    this.saved = readNote(localStorage, this.id);
    this.settings = readModelSettings(localStorage); this.key = modelKey(undefined, this.settings.provider);
  },
  beforeDestroy() { this.cancel(); },
  methods: {
    updateModel({ settings, key, shared, loadingModels }) { this.settings = settings; this.key = key; this.shared = shared; this.loadingModels = loadingModels; },
    async generate() {
      if (this.busy) return;
      this.error = ''; this.notice = '';
      if (this.settings.credentialMode === 'shared' ? !this.shared.available : !this.key || !this.settings.model) { this.settingsOpen = true; this.error = this.settings.credentialMode === 'shared' ? '默认写评服务尚未配置，可以在设置中使用个人令牌。' : '先填写个人令牌并选择模型，保存后所有歌曲都会沿用。'; return; }
      try { this.$refs.modelSettings.persist(); } catch { this.settingsOpen = true; this.error = '设置暂时未能保存，本次仍会使用当前配置。'; }
      this.generating = true;
      const controller = this.requestController = new AbortController();
      try {
        const data = await reviewRequest('generate', { ...(this.settings.credentialMode === 'shared' ? { credentialMode: 'shared' } : this.settings), songId: this.id, notes: this.notes, supplementalLyrics: this.supplementalLyrics }, this.key, controller.signal);
        if (controller.signal.aborted) return;
        const note = validNote(data.review, this.id);
        if (!note) throw new Error('返回的评价与当前歌曲不匹配，请重新生成。');
        this.unsaved = note;
        try { this.saved = writeNote(localStorage, this.id, note); this.unsaved = null; this.notice = '草稿已保存，听一遍再改成你想说的话。'; }
        catch { this.error = '草稿已生成，但浏览器保存失败。请导出这篇，避免刷新后丢失。'; }
      } catch (error) { if (controller === this.requestController && !controller.signal.aborted && error.name !== 'AbortError') { this.error = error.message; if (/^LYRICS_/.test(error.code || '')) { this.settingsOpen = true; this.lyricsOpen = true; } else if (/笔记|歌词材料/.test(error.message)) this.settingsOpen = true; } }
      finally { if (controller === this.requestController) this.generating = false; }
    },
    cancel() { this.requestController?.abort(); this.generating = false; this.loadingModels = false; },
    startEdit() {
      this.editTitle = this.personalNote?.title || '';
      this.editText = this.personalNote?.paragraphs.join('\n\n') || '';
      this.editing = true;
      this.error = '';
      this.notice = '';
      this.$nextTick(() => this.$refs.editor?.focus());
    },
    saveEdit() {
      const paragraphs = this.editText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
      if (!paragraphs.length) { this.error = '先写一句听感再保存。'; return; }
      const note = {
        ...this.personalNote,
        songId: this.id,
        title: this.editTitle.trim(),
        paragraphs,
        kind: this.personalNote?.kind || 'personal',
        updatedAt: Date.now(),
      };
      try {
        this.saved = writeNote(localStorage, this.id, note);
        this.unsaved = null;
        this.editing = false;
        this.error = '';
        this.notice = '听后记已保存。';
      } catch { this.error = '保存失败，请保留当前文字或检查浏览器存储空间。'; }
    },
    remove() {
      try {
        writeNote(localStorage, this.id, null);
        this.saved = null;
        this.unsaved = null;
        this.error = '';
        this.notice = '听后记已移除。';
      } catch { this.error = '浏览器未能储存更改，请稍后再试。'; }
    },
    exportReview() {
      const payload = { version: 1, song: { id: this.id, name: this.track.name, artists: this.track.ar.map(a => a.name), album: this.track.al?.name }, review: this.personalNote };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = `Heina-听后记-${this.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  },
};
</script>

<style lang="scss" scoped>
.detail-review { max-width:1240px;margin:30px auto 0;padding:26px 0 18px;border-top:1px solid #ffffff33;color:#f7f5f0; }
.review-heading { display:flex;align-items:center;justify-content:space-between;gap:20px; }h2 { font-size:17px;font-weight:500;margin:0; }.review-heading>small { font-size:10px;color:#ddd8ce; }h3 { font-size:22px;margin:25px 0 15px; }
.review-body { max-width:100ch; }.review-body p { font-size:16px;line-height:2;white-space:pre-line;overflow-wrap:anywhere;margin:22px 0 12px; }.review-source { font-size:11px;color:#c3bdb3;line-height:1.8; }
.review-body .review-source { margin:10px 0 20px; }
.review-passage+.review-passage { border-top:1px solid #ffffff22;margin-top:25px;padding-top:4px; }
.published-review+.personal-review { border-top:1px solid #ffffff33;margin-top:36px;padding-top:26px; }
.review-edition, .column-link { font-size:12px;line-height:1.8;color:#d0c9bf; }
.column-link { display:inline-block;margin-top:4px; }
.review-edition { margin-bottom:16px; }
.review-edition a, .column-link { text-decoration:underline;text-underline-offset:3px; }
button,a { color:inherit;cursor:pointer; }button:disabled { opacity:.45;cursor:default; }button:focus-visible,a:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible { outline:2px solid #f3e2cf;outline-offset:4px; }
.review-toolbar { display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:20px; }.review-toolbar button,.review-toolbar a { font-size:12px;line-height:1.6;min-height:36px; }.review-toolbar .review-primary { border:1px solid #e9e2d3a0;border-radius:24px;padding:9px 18px;background:#f5eddd12; }.review-primary span { margin-left:10px; }.settings-toggle { margin-left:auto; }
.review-status,.review-error,.review-notice { font-size:12px;line-height:1.8;margin:16px 0; }.review-error { color:#ffd0c6; }.review-notice { color:#d9dfcc; }.review-status { display:flex;gap:10px;align-items:center; }.review-pulse { width:6px;height:6px;flex:none;border-radius:50%;background:#e8decb;animation:breathe 1.4s infinite; }
.review-settings { margin-top:22px;border:1px solid #ffffff28;border-radius:8px;padding:24px;background:#15161a65;--model-field-bg:#17191fd4;--model-error:#ffd0c6; }.settings-intro h3 { font-size:18px;margin:0 0 10px;font-weight:500; }.settings-intro p,.settings-footnote { font-size:12px;line-height:1.9;color:#c9c6bd; }.review-settings-grid { display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:22px 0 4px; }
label { display:flex;flex-direction:column;gap:10px;font-size:12px;line-height:1.6;color:#e0dcd3; }input,select,textarea { box-sizing:border-box;width:100%;min-width:0;border:1px solid #ffffff30;border-radius:5px;background:#17191fd4;color:#f7f5f0;font:inherit;line-height:1.7;padding:10px 12px; }option { background:#202126; }textarea { resize:vertical; }input::placeholder,textarea::placeholder { color:#aaa69e; }.settings-footnote { font-size:11px;overflow-wrap:anywhere; }.listening-label { margin-top:22px; }.listening-label span { font-size:10px;color:#bcb9af; }.review-editor { display:grid;gap:16px;margin-top:22px; }.review-editor textarea { font-size:15px;line-height:1.9; }.review-bottom { display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;margin-top:24px;font-size:11px;line-height:1.8;color:#bfbcb5; }.review-bottom>div { display:flex;gap:18px;flex-wrap:wrap; }.review-bottom button,.review-bottom a { font-size:11px; }
@keyframes breathe { 50% { opacity:.25; } }
@media(max-width:767px) { .review-heading { gap:12px; }.review-body p { font-size:15px; }.review-settings { padding:18px 14px; }.review-settings-grid { grid-template-columns:1fr;gap:15px; }.review-toolbar { gap:10px 17px; }.settings-toggle { margin-left:0; }.review-bottom>span { width:100%; } }
@media(prefers-reduced-motion:reduce) { .review-pulse { animation:none; } }
</style>
