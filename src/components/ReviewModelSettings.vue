<template>
  <section class="review-model-settings" aria-label="AI 写评设置">
    <div class="settings-intro"><h3>AI 写评设置</h3><p>默认使用 Faze 提供的写评额度，所有歌曲通用。也可以换成自己的服务，保存后下次继续使用。</p></div>
    <label>额度来源 <select v-model="settings.credentialMode" aria-label="额度来源" :disabled="busy" @change="changed"><option value="shared">使用 Faze 默认额度</option><option value="personal">使用我的令牌</option></select></label>
    <div v-if="settings.credentialMode === 'shared'" class="shared-summary"><p v-if="shared.available">当前默认：{{ sharedProvider }} · {{ shared.model }}</p><p v-else>{{ configError || '默认写评服务尚未配置，配置完成后即可直接使用。' }}</p><small>点击写评才使用额度；已有原评直接展示。</small></div>
    <template v-else>
      <div class="review-settings-grid">
        <label>模型服务 <select v-model="settings.provider" aria-label="模型服务" :disabled="busy" @change="changeProvider"><option v-for="provider in providers" :key="provider.id" :value="provider.id">{{ provider.name }}</option></select></label>
        <label>接口类型 <select v-model="settings.protocol" aria-label="接口类型" :disabled="busy || settings.provider === 'deepseek'" @change="changed"><option value="chat">Chat Completions</option><option value="responses">Responses</option></select></label>
        <label>API 令牌 <input v-model.trim="key" type="password" autocomplete="off" spellcheck="false" maxlength="512" :disabled="busy" placeholder="填写一次，保存后持续使用" @input="changed" /></label>
        <label>模型名称 <input v-model.trim="settings.model" :list="'review-models-'+_uid" maxlength="160" :disabled="busy" placeholder="读取可用模型，或填写名称" @input="changed" /><datalist :id="'review-models-'+_uid"><option v-for="model in models" :key="model" :value="model"></option></datalist></label>
      </div>
      <div class="model-actions"><button :disabled="busy || !key" @click="loadModels">{{ loadingModels ? '正在读取…' : '读取可用模型' }}</button><button :disabled="busy || !key" @click="forgetKey">清除令牌</button><a :href="provider.keys" target="_blank" rel="noopener noreferrer">前往{{ provider.name }}创建令牌 ↗</a></div>
      <p class="settings-footnote">接口地址：{{ provider.url }} · 个人令牌保存在当前浏览器，刷新或重开仍会保留，可以随时清除。</p>
      <p v-if="settings.provider === 'sufe'" class="settings-footnote">个人学校令牌由浏览器直接发往 TokenHub；请保持能访问学校服务的网络。</p>
    </template>
    <div class="model-actions"><button class="save-model" :disabled="busy" @click="save">保存设置</button><button v-if="settings.credentialMode === 'personal'" :disabled="busy" @click="useDefault">恢复默认额度</button></div>
    <p v-if="notice" class="model-notice" role="status">{{ notice }}</p><p v-if="error" class="model-error" role="alert">{{ error }}</p>
  </section>
</template>
<script>
import { reviewProviders, readModelSettings, saveModelSettings, modelKey, fetchReviewConfig, reviewRequest } from '@/utils/reviews';
export default {
  name: 'ReviewModelSettings', props: { disabled: Boolean },
  data() { const settings = readModelSettings(localStorage); return { settings, key: modelKey(undefined, settings.provider), providers: reviewProviders, shared: { available: false, provider: 'sufe', model: '' }, models: [], loadingModels: false, configError: '', notice: '', error: '' }; },
  computed: { provider() { return this.providers.find(p => p.id === this.settings.provider); }, sharedProvider() { return this.providers.find(p => p.id === this.shared.provider)?.name || '上财 TokenHub'; }, busy() { return this.disabled || this.loadingModels; } },
  created() { this.changed(); this.configController = new AbortController(); fetchReviewConfig(this.configController.signal).then(shared => { this.shared = shared; this.changed(); }).catch(error => { if (error.name !== 'AbortError') this.configError = error.message; }); },
  beforeDestroy() { this.configController?.abort(); this.modelsController?.abort(); },
  methods: {
    changed() { this.$emit('change', { settings: { ...this.settings }, key: this.key, shared: { ...this.shared }, loadingModels: this.loadingModels }); },
    changeProvider() { this.models = []; this.settings.model = ''; if (this.settings.provider === 'deepseek') this.settings.protocol = 'chat'; this.key = modelKey(undefined, this.settings.provider); this.changed(); },
    save() { try { this.persist(); this.notice = this.settings.credentialMode === 'shared' ? '已使用默认额度，所有歌曲通用。' : '个人令牌与模型已保存，所有歌曲通用。'; this.error = ''; } catch { this.error = '浏览器未能保存设置，请检查存储权限。'; } },
    persist() { if (this.settings.credentialMode === 'personal') modelKey(this.key, this.settings.provider); saveModelSettings(localStorage, this.settings); this.changed(); },
    forgetKey() { try { modelKey('', this.settings.provider); this.key = ''; this.changed(); this.notice = '当前服务的个人令牌已清除。'; this.error = ''; } catch { this.error = '清除失败，请检查浏览器存储权限后重试。'; } },
    useDefault() { this.settings.credentialMode = 'shared'; this.save(); },
    async loadModels() { this.error = ''; this.notice = ''; this.loadingModels = true; this.changed(); const controller = this.modelsController = new AbortController(); try { const data = await reviewRequest('models', this.settings, this.key, controller.signal); this.models = data.models || []; if (!this.settings.model && this.models.length) this.settings.model = this.models[0]; this.changed(); this.notice = this.models.length ? `已读取 ${this.models.length} 个可用模型，可在模型名称中选择。` : '未返回模型列表，可以手动填写。'; } catch (error) { if (error.name !== 'AbortError') this.error = error.message; } finally { this.loadingModels = false; this.changed(); } },
  },
};
</script>
<style lang="scss" scoped>
.review-model-settings { color:inherit; }h3 { font-size:18px;font-weight:500;margin:0 0 10px; }.settings-intro p,.shared-summary p { font-size:12px;line-height:1.9;opacity:.75; }.review-settings-grid { display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:20px 0; }label { display:flex;flex-direction:column;gap:9px;font-size:12px;line-height:1.7; }input,select { box-sizing:border-box;width:100%;min-width:0;border:1px solid #8885;border-radius:5px;background:var(--model-field-bg,var(--color-secondary-bg));color:inherit;font:inherit;line-height:1.7;padding:10px 12px; }option { color:var(--color-text);background:var(--color-body-bg); }.model-actions { display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-top:15px; }.model-actions button,.model-actions a { cursor:pointer;color:inherit;font-size:12px;line-height:1.7;min-height:36px; }.model-actions .save-model { border:1px solid #8887;border-radius:20px;padding:7px 18px; }.shared-summary { padding:5px 0 12px; }.shared-summary small,.settings-footnote { font-size:11px;line-height:1.9;opacity:.65;overflow-wrap:anywhere; }.model-notice,.model-error { font-size:12px;line-height:1.8;margin-top:15px; }.model-error { color:var(--model-error,#b33045); }button:disabled { cursor:default;opacity:.45; }button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible { outline:2px solid var(--color-primary);outline-offset:4px; }@media(max-width:767px) { .review-settings-grid { grid-template-columns:1fr;gap:15px; } }
</style>
