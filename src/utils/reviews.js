import { cleanTrack } from './localLibrary.js';

export const REVIEW_STORAGE_KEY = 'faze.song-notes.v1';
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const normalize = value => String(value || '').normalize('NFKC').toLocaleLowerCase().trim();

export function originalForTrack(track, catalog) {
  const entry = catalog[String(track?.id)];
  if (!entry || !entry.match || normalize(track.name) !== normalize(entry.match.title)) return null;
  const artists = (track.ar || []).map(a => String(a.id)).sort();
  if (artists.join(',') !== [...entry.match.artistIds].sort().join(',') || String(track.al?.id) !== entry.match.albumId) return null;
  return entry;
}

export function validNote(note, id) {
  if (!/^\d{1,12}$/.test(String(id)) || !note || String(note.songId) !== String(id) || !['draft', 'personal', 'edited-original'].includes(note.kind)) return null;
  if (!Array.isArray(note.paragraphs) || !note.paragraphs.length || note.paragraphs.length > 16 || note.paragraphs.some(p => typeof p !== 'string' || !p.trim() || p.length > 8000)) return null;
  const track = note.track && String(note.track.id) === String(id)
    ? cleanTrack({ ...note.track, ar: Array.isArray(note.track.ar) ? note.track.ar.filter(Boolean) : [] })
    : null;
  return { songId: String(id), ...(typeof note.id === 'string' && /^[\w-]{1,64}$/.test(note.id) ? { id: note.id } : {}), ...(track ? { track } : {}),
    title: clean(note.title, 100), paragraphs: note.paragraphs.map(p => p.trim()), kind: note.kind,
    generated: note.generated === true || note.kind === 'draft', provider: clean(note.provider, 40), model: clean(note.model, 160),
    basis: clean(note.basis, 60), ...(/^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(note.lyricSource?.url || '') ? { lyricSource: { label: clean(note.lyricSource.label, 60), url: note.lyricSource.url } } : {}), updatedAt: Number(note.updatedAt) || 0, sourceIds: Array.isArray(note.sourceIds) ? note.sourceIds.filter(s => /^R\d{3}$/.test(s)).slice(0, 8) : [] };
}

function readNoteIndex(storage) {
  try {
    const value = JSON.parse(storage.getItem(REVIEW_STORAGE_KEY) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function notesForSong(index, songId) {
  const bucket = index[songId];
  if (!bucket) return [];
  const notes = Array.isArray(bucket) ? bucket : [{ ...bucket, id: 'legacy' }];
  return notes.map(note => validNote(note, songId)).filter(note => note?.id);
}

export function readNotes(storage, songId) {
  const index = readNoteIndex(storage);
  const ids = songId === undefined ? Object.keys(index) : [String(songId)];
  return ids.flatMap(id => notesForSong(index, id)).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function writeNote(storage, songId, note, noteId = note?.id) {
  const index = readNoteIndex(storage);
  const notes = notesForSong(index, songId);
  const id = noteId || globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const value = note ? validNote({ ...note, id }, songId) : null;
  if ((note && !value?.id) || (!note && !noteId)) throw new Error('乐评内容无效，请检查后再保存。');
  const next = notes.filter(item => item.id !== id);
  if (value) next.push(value);
  if (next.length) index[songId] = next;
  else delete index[songId];
  storage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(index));
  return value;
}

export function noteType(note) {
  if (note.generated) return 'AI 乐评';
  return note.kind === 'edited-original' ? '旧版乐评副本' : '手写乐评';
}

export async function copyReview(vm, review, passages = [review]) {
  const text = [
    review.title,
    ...passages.flatMap(passage => [...passage.paragraphs, passage.sourceNote]),
  ].filter(Boolean).join('\n\n');
  try {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
    } catch {
      await vm.$copyText(text);
    }
    vm.$store.dispatch('showToast', '已复制乐评');
  } catch {
    vm.$store.dispatch('showToast', '复制失败，可以手动选中正文复制。');
  }
}

// Personal keys persist only in this browser, separately for each provider.
// Shared operator credentials are never returned by the server.
export const MODEL_KEYS_STORAGE_KEY = 'faze.review-keys.v1';
const keysInMemory = new Map();
export function modelKey(value, provider = 'sufe', storage = globalThis.localStorage) {
  if (!reviewProviders.some(p => p.id === provider)) throw new Error('模型服务无效。');
  let saved = {};
  try { saved = JSON.parse(storage?.getItem(MODEL_KEYS_STORAGE_KEY) || '{}'); } catch { /* Recover malformed storage. */ }
  if (!saved || Array.isArray(saved) || typeof saved !== 'object') saved = {};
  const token = value === undefined ? storage ? clean(saved[provider], 512) : keysInMemory.get(provider) || '' : clean(String(value), 512);
  keysInMemory.set(provider, token);
  if (value !== undefined && storage) {
    const allowed = Object.fromEntries(reviewProviders.filter(p => clean(saved[p.id], 512)).map(p => [p.id, clean(saved[p.id], 512)]));
    if (token) allowed[provider] = token; else delete allowed[provider];
    storage.setItem(MODEL_KEYS_STORAGE_KEY, JSON.stringify(allowed));
  }
  return token;
}
export const reviewProviders = Object.freeze([
  { id: 'sufe', name: '上财 TokenHub', url: 'https://newapi.sufe.edu.cn/v1', keys: 'https://newapi.sufe.edu.cn/keys' },
  { id: 'deepseek', name: 'DeepSeek 官方', url: 'https://api.deepseek.com', keys: 'https://platform.deepseek.com/api_keys' },
  { id: 'openai', name: 'OpenAI', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
  { id: 'nebula', name: 'API Nebula', url: 'https://apinebula.ai/v1', keys: 'https://apinebula.ai' },
]);

export function readModelSettings(storage) {
  try {
    const saved = JSON.parse(storage.getItem('faze.review-model.v1') || '{}');
    return { credentialMode: saved.credentialMode === 'personal' ? 'personal' : 'shared', provider: reviewProviders.some(p => p.id === saved.provider) ? saved.provider : 'sufe', model: clean(saved.model, 160), protocol: saved.protocol === 'responses' ? 'responses' : 'chat' };
  } catch { return { credentialMode: 'shared', provider: 'sufe', model: '', protocol: 'chat' }; }
}
export function saveModelSettings(storage, settings) {
  storage.setItem('faze.review-model.v1', JSON.stringify({ credentialMode: settings.credentialMode || 'shared', provider: settings.provider, model: settings.model, protocol: settings.protocol }));
}
export async function fetchReviewConfig(signal) {
  const response = await fetch('/api/faze/reviews/config', { credentials: 'omit', cache: 'no-store', signal });
  if (!response.ok) throw new Error('默认写评设置暂时无法读取，请稍后重试。');
  const data = await response.json();
  return { available: data.shared?.available === true, provider: reviewProviders.some(p => p.id === data.shared?.provider) ? data.shared.provider : 'sufe', model: clean(data.shared?.model, 160), protocol: data.shared?.protocol === 'responses' ? 'responses' : 'chat' };
}

export function parseGeneratedReview(data, protocol) {
  if (data.incomplete_details || data.choices?.[0]?.finish_reason === 'length') throw new Error('模型输出未完成，请重试或换用适合短文的模型。');
  const text = protocol === 'responses' ? data.output_text || (data.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('') : data.choices?.[0]?.message?.content;
  let review;
  try { if (typeof text !== 'string' || text.length > 14000) throw new Error(); review = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')); } catch { throw new Error('模型返回格式不完整，请重试或更换模型。'); }
  if (!review || typeof review.title !== 'string' || review.title.length > 100 || !Array.isArray(review.paragraphs) || !review.paragraphs.length || review.paragraphs.length > 4 || review.paragraphs.some(p => typeof p !== 'string' || !p.trim() || p.length > 1800)) throw new Error('模型返回的评价格式无效，请重试。');
  return { title: review.title.trim(), paragraphs: review.paragraphs.map(p => p.trim()) };
}

async function schoolRequest(endpoint, body, key, signal) {
  let response;
  try {
    response = await fetch(`https://newapi.sufe.edu.cn/v1/${endpoint}`, { method: body ? 'POST' : 'GET', credentials: 'omit', redirect: 'error', signal,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch (error) { if (error.name === 'AbortError') throw error; throw new Error('暂时无法连接学校接口，请检查校园网络或 VPN 后重试。'); }
  if (!response.ok) {
    await response.body?.cancel();
    const errors = { 401: '学校令牌无效或已过期，请到 TokenHub 重新创建。', 402: '学校额度不足，请检查账户额度。', 403: '令牌没有该模型的权限，请检查分组或模型限制。', 404: '该模型或接口不可用，可以在写评设置中切换接口类型。', 413: '学校接口拒绝了请求大小，请缩短笔记后重试。', 429: '学校接口限流或额度不足，请稍后重试。' };
    throw new Error(errors[response.status] || '学校模型服务未完成请求，请检查模型名称、接口类型或稍后重试。');
  }
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 512000) { await reader.cancel(); throw new Error('模型返回内容过长，请换用适合短文的模型。'); } chunks.push(value); }
  const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error('学校接口返回了无法识别的内容，请检查接口类型。'); }
}

export async function reviewRequest(action, payload, key, signal) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) controller.abort(); else signal?.addEventListener('abort', cancel, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; controller.abort(); }, 55000);
  try {
    const school = payload.credentialMode !== 'shared' && payload.provider === 'sufe';
    if (school && action === 'models') {
      const data = await schoolRequest('models', null, key, controller.signal);
      return { models: [...new Set((Array.isArray(data.data) ? data.data : []).map(m => m.id).filter(id => typeof id === 'string' && id.length <= 160))].sort() };
    }
    const response = await fetch(`/api/faze/reviews/${school ? 'prepare' : action}`, { method: 'POST', credentials: 'omit', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(!school && payload.credentialMode !== 'shared' ? { Authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify(payload) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.message || '写评服务暂时不可用，请稍后重试。'), { code: data.code });
    if (school) {
      if (String(data.songId) !== String(payload.songId) || data.body?.model !== payload.model) throw new Error('生成材料与当前歌曲或模型不匹配，请重试。');
      const result = await schoolRequest(payload.protocol === 'responses' ? 'responses' : 'chat/completions', data.body, key, controller.signal);
      return { review: { ...parseGeneratedReview(result, payload.protocol), songId: String(payload.songId), kind: 'draft', generated: true, provider: 'sufe', model: payload.model, basis: data.basis, ...(data.lyricSource ? { lyricSource: data.lyricSource } : {}), updatedAt: Date.now(), sourceIds: [] } };
    }
    return data;
  } catch (error) {
    if (timedOut) throw new Error('模型响应超时，已有评价仍保留，可以稍后重试。');
    throw error;
  } finally { clearTimeout(timeout); signal?.removeEventListener('abort', cancel); }
}
