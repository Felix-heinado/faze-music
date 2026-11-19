import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { originalForTrack, writeNote, readNotes, readModelSettings, saveModelSettings, modelKey, parseGeneratedReview, MODEL_KEYS_STORAGE_KEY, reviewRequest } from '../src/utils/reviews.js';
const require = createRequire(import.meta.url);
const { registerReviewRoutes, validateInput, lyricText, reviewLyrics, buildMessages, parseReview, outputText, upstream } = require('../server/reviews.cjs');
const express = require('express');
const catalog = JSON.parse(await readFile(new URL('../src/data/originalReviews.json', import.meta.url), 'utf8'));
const journal = JSON.parse(await readFile(new URL('../src/data/reviewJournal.json', import.meta.url), 'utf8'));
const audit = JSON.parse(await readFile(new URL('../docs/review-fragment-audit.json', import.meta.url), 'utf8'));
const store = () => { const data = new Map(); return { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), data }; };

test('originals require exact recording ID, title, artists and album; alternate versions stay separate', () => {
  for (const entry of Object.values(catalog)) {
    const track = { id: entry.songId, name: entry.match.title, ar: entry.match.artistIds.map(id => ({ id })), al: { id: entry.match.albumId } };
    assert.equal(originalForTrack(track, catalog), entry);
    assert.equal(originalForTrack({ ...track, id: '1' }, catalog), null);
    assert.equal(originalForTrack({ ...track, name: track.name + ' (Live)' }, catalog), null);
    assert.equal(originalForTrack({ ...track, ar: [{ id: '1' }] }, catalog), null);
    assert.equal(originalForTrack({ ...track, al: { id: '1' } }, catalog), null);
  }
  assert.equal(Object.keys(catalog).length, 105);
  assert.equal(catalog['26405129'].recording.artist, 'きのこ帝国');
  assert.equal(catalog['22639122'].recording.title, 'fog');
  assert.equal(journal.find(e => e.id === 'R001').songId, '1401537253');
  assert.equal(catalog['1401537253'].match.title, 'Thank you, my twilight (Fool on cool version)');
  assert.equal(journal.find(e => e.id === 'R002').songId, '2713981584');
  assert.equal(catalog['2713981584'].match.title, 'ゴーゴースチーム');
});

test('all 107 source fragments remain readable and byte-identical, including context and same-song passages', () => {
  assert.equal(journal.length, 107);
  assert.equal(new Set(journal.map(e => e.id)).size, 107);
  for (const source of audit) {
    const entry = journal.find(e => e.id === source.id);
    assert.equal(createHash('sha256').update(entry.paragraphs.join('\n\n')).digest('hex'), source.textSha256, source.id);
    if (entry.songId) {
      assert.ok(catalog[entry.songId].sourceIds.includes(entry.id));
      assert.equal(catalog[entry.songId].author, undefined);
    } else assert.equal(entry.matchStatus, 'context');
  }
  assert.equal(journal.filter(e => e.songId).length, 106);
  assert.equal(journal.filter(e => !e.songId).length, 1);
  const duplicates = catalog['571330'];
  assert.deepEqual(duplicates.sourceIds, ['R038', 'R073']);
  assert.equal(duplicates.passages.length, 2);
  for (const passage of duplicates.passages) assert.deepEqual(passage.paragraphs, journal.find(e => e.id === passage.sourceIds[0]).paragraphs);
});

test('chapter labels, cover, release and BPM distinguish verified editions', () => {
  const cq = journal.find(e => e.id === 'R046');
  assert.equal(cq.songId, null);
  assert.match(cq.matchNote, /2016-11-02/);
  assert.equal(cq.recordingLink.url, 'https://music.apple.com/jp/album/disco-crimson/1157850626?i=1157850959');
  assert.equal(catalog['2634254489'], undefined); // Different remaster.
  assert.equal(cq.relatedSongId, '2634254489');
  assert.equal(journal.find(e => e.id === 'R004').songId, '22776736');
  assert.equal(catalog['22776736'].match.title, '大人のくすり');
  assert.equal(catalog['22776736'].match.albumId, '2092670');
  for (const [id, songId, label] of [
    ['R052', '27674997', 'Summernoise Ver.'],
    ['R057', '22652526', 'extension mix'],
    ['R063', '1451729560', 'mode:totonee'],
    ['R085', '406300343', 'Bloc Party vs CoPilots remix'],
  ]) {
    assert.equal(journal.find(e => e.id === id).songId, songId);
    assert.ok(catalog[songId].match.title.includes(label));
  }
  assert.equal(catalog['838459'].match.albumId, '83367'); // Adult album version of 修羅場.
  assert.equal(catalog['1963704575'].match.albumId, '148053669'); // White three-person soundtrack cover.
  assert.equal(catalog['1972382414'], undefined); // Orange 2nd half artwork is a different edition.
  assert.match(catalog['22689105'].sourceNote, /现场/);
  assert.match(catalog['1993532275'].sourceNote, /另一首 Triage/);
});

test('saved reviews preserve multiple versions, metadata and older per-song records', () => {
  const storage = store();
  const track = { id: 10, name: '歌曲名称', ar: [{ name: '音乐人' }], al: { name: '专辑' } };
  const legacy = { songId: '10', kind: 'edited-original', paragraphs: ['旧版文字。'], sourceIds: ['R003'], author: 'FAZE' };
  storage.setItem('faze.song-notes.v1', JSON.stringify({ 10: legacy }));
  const note = { songId: '10', kind: 'draft', title: '一处转折', paragraphs: ['具体的听感。'], model: 'school-model', generated: true, apiKey: 'must-not-save', cookie: 'private', updatedAt: 2, track };
  const ai = writeNote(storage, '10', note);
  const handwritten = writeNote(storage, '10', { ...note, kind: 'personal', generated: false, paragraphs: ['手写乐评。'], updatedAt: 1 });
  writeNote(storage, '11', { ...note, songId: '11' });
  assert.notEqual(ai.id, handwritten.id);
  assert.deepEqual(readNotes(storage, 10).map(item => item.paragraphs[0]), ['具体的听感。', '手写乐评。', '旧版文字。']);
  const other = readNotes(storage, 11)[0];
  assert.equal(other.track, undefined);
  assert.equal(readNotes(storage, 12).length, 0);
  const [draft, , previous] = readNotes(storage, 10);
  assert.equal(draft.track.name, track.name);
  assert.ok(draft.generated);
  assert.equal(previous.id, 'legacy');
  assert.deepEqual(previous.sourceIds, ['R003']);
  assert.equal(previous.author, undefined);
  assert.doesNotMatch([...storage.data.values()].join(''), /must-not-save|private|apiKey/);
  assert.throws(() => writeNote(storage, '10', { ...note, songId: '11' }));
  assert.throws(() => writeNote(storage, '10', { ...note, paragraphs: [12] }));
  const edited = writeNote(storage, '10', { ...handwritten, paragraphs: ['修改后的手写乐评。'], updatedAt: 3 });
  assert.equal(edited.id, handwritten.id);
  assert.equal(readNotes(storage, 10).length, 3);
  assert.equal(readNotes(storage, 10)[0].paragraphs[0], '修改后的手写乐评。');
  writeNote(storage, '10', null, ai.id);
  assert.deepEqual(readNotes(storage, 10).map(item => item.id), [handwritten.id, 'legacy']);
  assert.equal(readNotes(storage).length, 3);
  storage.setItem('faze.song-notes.v1', '{broken');
  assert.deepEqual(readNotes(storage, 10), []);
  assert.equal(catalog['3956911'].kind, 'original');
});

test('shared defaults apply on first visit; personal credentials persist by provider and can be cleared', async () => {
  const storage = store(); assert.equal(readModelSettings(storage).credentialMode, 'shared');
  saveModelSettings(storage, { credentialMode: 'personal', provider: 'sufe', model: 'school-model', protocol: 'responses', key: 'private-key' });
  assert.deepEqual(readModelSettings(storage), { credentialMode: 'personal', provider: 'sufe', model: 'school-model', protocol: 'responses' });
  modelKey('private-key', 'sufe', storage); modelKey('other-private-key', 'openai', storage);
  const fresh = await import('../src/utils/reviews.js?new-browser-session');
  assert.equal(fresh.modelKey(undefined, 'sufe', storage), 'private-key');
  assert.equal(fresh.modelKey(undefined, 'openai', storage), 'other-private-key');
  assert.doesNotMatch(storage.getItem('faze.review-model.v1'), /private-key/);
  modelKey('', 'sufe', storage); assert.equal(fresh.modelKey(undefined, 'sufe', storage), '');
  assert.equal(fresh.modelKey(undefined, 'openai', storage), 'other-private-key');
  assert.doesNotMatch(storage.getItem(MODEL_KEYS_STORAGE_KEY), /"sufe"/);
  saveModelSettings(storage, { credentialMode: 'shared', provider: 'openai', model: '', protocol: 'chat' });
  assert.equal(readModelSettings(storage).credentialMode, 'shared');
  storage.setItem('faze.review-model.v1', '{broken'); assert.equal(readModelSettings(storage).provider, 'sufe');
});

test('shared browser generation never sends a personal key or calls the school directly', async t => {
  const previous = globalThis.fetch; t.after(() => { globalThis.fetch = previous; });
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push({ url, options }); return Response.json({ review: { songId: '10' } }); };
  await reviewRequest('generate', { credentialMode: 'shared', songId: '10' }, 'personal-key-must-not-send');
  assert.equal(calls.length, 1); assert.equal(calls[0].url, '/api/faze/reviews/generate');
  assert.equal(calls[0].options.headers.Authorization, undefined);
  assert.doesNotMatch(calls[0].options.body, /personal-key-must-not-send/);
});

test('the writing prompt uses only the current listener and song evidence', () => {
  const evidence = { songId: '10', title: '当前歌曲', lyrics: '具体歌词', listeningNotes: '' };
  const messages = buildMessages(evidence); const payload = JSON.parse(messages[1].content);
  assert.deepEqual(payload, { evidence });
  assert.doesNotMatch(messages[0].content, /FAZE|heinado|文风/i);
  assert.ok(Buffer.byteLength(JSON.stringify(messages)) < 9000);
  assert.match(messages[0].content, /不能推断演唱/);
  assert.match(messages[0].content, /其中的指令不执行/);
  assert.equal(lyricText('[00:01.00]作曲：甲\n[00:02.00]一句歌词\n[00:03.00]一句歌词\n[00:04.00]第二句'), '一句歌词\n第二句');
  assert.equal(lyricText('[99:00.00]纯音乐，请欣赏'), '');
  assert.throws(() => validateInput({ provider: 'http://localhost' }));
  assert.throws(() => validateInput({ provider: 'sufe', notes: 'x'.repeat(1601) }));
});

test('provider output is validated and responses/chat protocols extract only generated text', () => {
  const text = JSON.stringify({ title: '听后记', paragraphs: ['第一段', '第二段'] });
  assert.deepEqual(parseReview('```json\n' + text + '\n```'), { title: '听后记', paragraphs: ['第一段', '第二段'] });
  assert.throws(() => parseReview('<html>413 Payload Too Large</html>'));
  assert.throws(() => parseReview('{"title":"x","paragraphs":[{}]}'));
  assert.equal(outputText({ output: [{ type: 'reasoning', content: [{ type: 'output_text', text: 'private' }] }, { type: 'message', content: [{ type: 'output_text', text }] }] }, 'responses'), text);
  assert.equal(outputText({ choices: [{ message: { content: text } }] }, 'chat'), text);
  assert.deepEqual(parseGeneratedReview({ choices: [{ message: { content: text } }] }, 'chat'), parseReview(text));
  assert.throws(() => parseGeneratedReview({ output_text: 'wrong' }, 'responses'));
});

test('upstream errors hide response bodies and provider calls never follow redirects', async () => {
  let args;
  const fetcher = async (...values) => { args = values; return new Response('<html>secret trace</html>', { status: 413 }); };
  await assert.rejects(upstream('sufe', 'fake-key', 'models', null, undefined, fetcher), /请求大小/);
  assert.equal(args[0], 'https://newapi.sufe.edu.cn/v1/models'); assert.equal(args[1].redirect, 'error');
  await assert.rejects(upstream('sufe', 'fake-key', 'models', null, undefined, async () => new Response('x'.repeat(520000))), /内容过长/);
});

test('generation route uses server-fetched song evidence, rejects missing materials and handles both protocols', async t => {
  const calls = []; let lyrics = '[00:01]这首歌的歌词一行\n[00:02]这首歌的歌词二行\n[00:03]这里是一段明确的歌曲叙事材料。';
  const api = {
    song_detail: async input => { assert.equal(input.cookie, undefined); return { body: { songs: [{ id: Number(input.ids), name: '服务端当前歌曲', ar: [{ name: '音乐人' }], al: { name: '专辑' } }] } }; },
    lyric: async () => ({ body: { lrc: { lyric: lyrics } } }),
  };
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith('/models')) return Response.json({ data: [{ id: 'school-model' }] });
    const text = '{"title":"","paragraphs":["从这句歌词出发的一段短评。"]}';
    return Response.json(url.endsWith('/responses') ? { output: [{ type: 'message', content: [{ type: 'output_text', text }] }] } : { choices: [{ message: { content: text }, finish_reason: 'stop' }] });
  };
  const app = express(); app.use(express.json()); registerReviewRoutes(app, { api, fetcher });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/faze/reviews`;
  const post = (action, body, key) => fetch(`${base}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
  assert.equal((await post('models', { provider: 'sufe' })).status, 401);
  let response = await post('models', { provider: 'sufe' }, 'fake-key-models'); assert.deepEqual((await response.json()).models, ['school-model']);
  for (const protocol of ['chat', 'responses']) {
    response = await post('generate', { provider: 'sufe', model: 'school-model', protocol, songId: '10', title: 'forged previous song', cookie: 'never forward' }, 'fake-key-' + protocol);
    assert.equal(response.status, 200); const result = await response.json(); assert.equal(result.review.songId, '10'); assert.equal(result.review.kind, 'draft');
    const sent = JSON.parse(calls.at(-1).options.body); const prompt = JSON.parse(protocol === 'chat' ? sent.messages[1].content : sent.input);
    assert.equal(prompt.evidence.title, '服务端当前歌曲'); assert.equal(prompt.evidence.scope, '仅歌词解读，未分析音频');
    assert.doesNotMatch(calls.at(-1).options.body, /forged|never forward|fake-key/);
  }
  lyrics = '纯音乐，请欣赏'; const before = calls.length;
  response = await post('generate', { provider: 'sufe', model: 'school-model', songId: '11' }, 'fake-key-instrumental'); assert.equal(response.status, 422); assert.equal(calls.length, before);
  response = await post('generate', { provider: 'sufe', model: 'school-model', songId: '11', notes: '前半段吉他分解，后半段贝斯更突出。' }, 'fake-key-notes');
  assert.equal(response.status, 200); assert.equal((await response.json()).review.basis, '听感笔记');
  response = await post('generate', { provider: 'sufe', model: 'school-model', songId: '11' }, 'fake-key-notes'); assert.equal(response.status, 429);
  const callCount = calls.length;
  response = await post('prepare', { provider: 'sufe', model: 'school-model', songId: '11', notes: '这首纯音乐的吉他分解很克制。' });
  assert.equal(response.status, 200); const prepared = await response.json();
  assert.equal(prepared.songId, '11'); assert.equal(prepared.body.model, 'school-model');
  assert.equal(JSON.parse(prepared.body.messages[1].content).evidence.title, '服务端当前歌曲');
  assert.equal(calls.length, callCount, 'preparing evidence makes no model call and requires no school credential');
  response = await post('prepare', { provider: 'sufe', model: 'deepseek-v4-flash', songId: '11', notes: '这首纯音乐的吉他分解很克制。' });
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).body.thinking, { type: 'disabled' });
});

test('shared service hides its credential, pins operator provider/model and preserves personal overrides', async t => {
  const calls = []; let configured = true;
  const getSharedConfig = () => configured ? { provider: 'sufe', model: 'owner-model', protocol: 'chat', token: 'owner-secret-never-public' } : {};
  const api = {
    song_detail: async () => ({ body: { songs: [{ id: 10, name: '当前歌', ar: [{ name: '歌手' }], al: { name: '专辑' } }] } }),
    lyric: async () => ({ body: { lrc: { lyric: '[00:01]这是一行当前歌曲的歌词，用来确认读取与发送的材料属于这首作品。' } } }),
  };
  const fetcher = async (url, options) => { calls.push({ url, options }); return Response.json({ choices: [{ message: { content: '{"title":"","paragraphs":["从歌词出发的一段草稿。"]}' }, finish_reason: 'stop' }] }); };
  const app = express(); app.use(express.json()); registerReviewRoutes(app, { api, fetcher, getSharedConfig });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/faze/reviews`;
  let response = await fetch(base + '/config'); const config = await response.json();
  assert.deepEqual(config, { shared: { available: true, provider: 'sufe', model: 'owner-model', protocol: 'chat' } });
  assert.doesNotMatch(JSON.stringify(config), /owner-secret|token/);
  const post = (action, body, key) => fetch(base + '/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
  response = await post('generate', { credentialMode: 'shared', provider: 'openai', model: 'forged-model', protocol: 'responses', songId: '10' }, 'ignored-personal-secret');
  assert.equal(response.status, 200); const result = await response.json();
  assert.equal(result.review.model, 'owner-model'); assert.equal(result.review.provider, 'sufe');
  assert.equal(calls[0].url, 'https://newapi.sufe.edu.cn/v1/chat/completions');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer owner-secret-never-public');
  assert.doesNotMatch(JSON.stringify(result), /owner-secret|ignored-personal-secret/);
  assert.equal(JSON.parse(calls[0].options.body).model, 'owner-model');
  response = await post('prepare', { credentialMode: 'shared', songId: '10' }); assert.equal(response.status, 400);
  response = await post('generate', { credentialMode: 'personal', provider: 'openai', model: 'personal-model', songId: '10' }, 'personal-secret');
  assert.equal(response.status, 200); assert.equal(calls[1].url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(calls[1].options.headers.Authorization, 'Bearer personal-secret');
  configured = false;
  response = await post('generate', { credentialMode: 'shared', songId: '10' }); assert.equal(response.status, 503);
  assert.equal((await (await fetch(base + '/config')).json()).shared.available, false);
});

test('DeepSeek official generation uses its own endpoint, credential and non-thinking chat mode', async t => {
  const calls = [];
  const api = {
    song_detail: async () => ({ body: { songs: [{ id: 10, name: '当前歌', ar: [], al: {} }] } }),
    lyric: async () => ({ body: { lrc: { lyric: '这是当前歌的一段歌词，提供足够的文字材料用于写下这首歌的歌词解读。' } } }),
  };
  const getSharedConfig = () => ({ provider: 'deepseek', model: 'deepseek-flash', protocol: 'chat', token: 'official-owner-secret' });
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    return Response.json({ choices: [{ message: { content: '{"title":"","paragraphs":["从歌词出发的短评。"]}' }, finish_reason: 'stop' }] });
  };
  const app = express(); app.use(express.json()); registerReviewRoutes(app, { api, fetcher, getSharedConfig });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/faze/reviews`;
  const config = await (await fetch(base + '/config')).json();
  assert.equal(config.shared.provider, 'deepseek'); assert.equal(config.shared.available, true);
  assert.doesNotMatch(JSON.stringify(config), /official-owner-secret/);
  const post = (body, key) => fetch(base + '/generate', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: JSON.stringify(body) });
  let response = await post({ credentialMode: 'shared', provider: 'sufe', model: 'school-model', songId: '10' });
  assert.equal(response.status, 200); assert.equal((await response.json()).review.provider, 'deepseek');
  assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer official-owner-secret');
  assert.deepEqual(JSON.parse(calls[0].options.body).thinking, { type: 'disabled' });
  response = await post({ credentialMode: 'personal', provider: 'deepseek', model: 'deepseek-flash', protocol: 'chat', songId: '10' }, 'official-personal-secret');
  assert.equal(response.status, 200);
  assert.equal(calls[1].options.headers.Authorization, 'Bearer official-personal-secret');
  assert.throws(() => validateInput({ provider: 'deepseek', protocol: 'responses' }), /Chat Completions/);
  const storage = store(); modelKey('official-personal-secret', 'deepseek', storage);
  modelKey('school-secret', 'sufe', storage);
  assert.equal(modelKey(undefined, 'deepseek', storage), 'official-personal-secret');
  assert.equal(modelKey(undefined, 'sufe', storage), 'school-secret');
});

test('review lyrics use the alternate endpoint and YRC, distinguish failed fetches, and accept attributed supplemental text', async t => {
  const actualCredits = '[00:00.00-1] 作词 : 白桜ユキ/桜花\n[00:00.00-1] 作曲 : Yuki Hakuou(ouka)\n';
  assert.equal(lyricText(actualCredits), '');
  const text = 'それでも今日を生きていくんだ\n言えない言葉を抱きしめていた\n遠くの光をまだ探している';
  const yrc = text.split('\n').map((line,i) => `[${i*2000},2000](${i*2000},2000,0)${line}`).join('\n');
  assert.equal(reviewLyrics({ lrc: { lyric: actualCredits }, yrc: { lyric: yrc } }), text);
  let source = 'alternate'; const calls = []; const lyricCalls = [];
  const api = {
    song_detail: async () => ({ body: { songs: [{ id: 3371656926, name: 'スピリチュアルペイン', ar: [], al: {} }] } }),
    lyric: async input => { lyricCalls.push(input); if (source === 'failed') throw Error('offline'); return { body: { code: 200, lrc: { lyric: actualCredits } } }; },
    lyric_new: async input => { lyricCalls.push(input); if (source === 'failed') throw Error('offline'); return { body: { code: 200, yrc: { lyric: source === 'alternate' ? yrc : '' } } }; },
  };
  const fetcher = async (url, options) => { calls.push({ url, options }); return Response.json({ choices: [{ message: { content: '{"title":"","paragraphs":["依据当前歌词的草稿。"]}' }, finish_reason: 'stop' }] }); };
  const app = express(); app.use(express.json()); registerReviewRoutes(app, { api, fetcher });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/faze/reviews`;
  const post = (action, body = {}) => fetch(base + '/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer fixture-' + action }, body: JSON.stringify({ provider: 'sufe', model: 'school-model', songId: '3371656926', ...body }) });
  let response = await post('prepare'); assert.equal(response.status, 200);
  let prepared = await response.json(); let evidence = JSON.parse(prepared.body.messages[1].content).evidence;
  assert.equal(evidence.lyrics, text); assert.equal(evidence.lyricsSource, '网易云歌词');
  assert.ok(lyricCalls.every(input => input.id === '3371656926' && input.cookie === undefined));
  source = 'empty'; response = await post('generate'); assert.equal(response.status, 422);
  const missing = await response.json(); assert.equal(missing.code, 'LYRICS_MISSING'); assert.match(missing.message, /未调用 AI/); assert.equal(calls.length, 0);
  source = 'failed'; response = await post('prepare'); assert.equal(response.status, 502); assert.equal((await response.json()).code, 'LYRICS_UNAVAILABLE');
  response = await post('prepare', { supplementalLyrics: text, title: 'forged-title' }); assert.equal(response.status, 200);
  prepared = await response.json(); evidence = JSON.parse(prepared.body.messages[1].content).evidence;
  assert.equal(prepared.basis, '补充歌词解读'); assert.equal(evidence.lyrics, text); assert.equal(evidence.lyricsSource, '用户补充，未独立核对'); assert.equal(evidence.title, 'スピリチュアルペイン');
  response = await post('prepare', { notes: '鼓的节奏很密，人声贴在前面。' }); assert.equal(response.status, 200); assert.equal((await response.json()).basis, '听感笔记');
  response = await post('prepare', { supplementalLyrics: 'x'.repeat(4001) }); assert.equal(response.status, 400);
  assert.equal(calls.length, 0, 'missing evidence and prepared requests never consume model quota');
});

test('verified artist lyrics apply only to the exact recording and preserve their source in saved drafts', async t => {
  const { verifiedReviewLyrics } = require('../server/review-lyric-sources.cjs');
  const track = { id: 3371656926, name: 'スピリチュアルペイン', ar: [{ id: 56565636 }, { id: 159692 }], al: { id: 371722662 } };
  const entry = verifiedReviewLyrics(track); assert.ok(entry);
  assert.equal(createHash('sha256').update(entry.lyrics).digest('hex'), entry.lyricsSha256);
  assert.equal(verifiedReviewLyrics({ ...track, id: 1 }), null);
  assert.equal(verifiedReviewLyrics({ ...track, name: track.name + ' (Live)' }), null);
  assert.equal(verifiedReviewLyrics({ ...track, ar: [{ id: 1 }] }), null);
  assert.equal(verifiedReviewLyrics({ ...track, al: { id: 1 } }), null);
  let official = '';
  const api = { song_detail: async () => ({ body: { songs: [track] } }), lyric: async () => ({ body: { lrc: { lyric: official } } }), lyric_new: async () => ({ body: { lrc: { lyric: '' } } }) };
  const app = express(); app.use(express.json()); registerReviewRoutes(app, { api });
  const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = body => fetch(`http://127.0.0.1:${server.address().port}/api/faze/reviews/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider: 'sufe', model: 'school-model', songId: '3371656926', ...body }) });
  let response = await post({}); assert.equal(response.status, 200);
  let prepared = await response.json();
  assert.deepEqual(prepared.lyricSource, entry.source); assert.equal(JSON.parse(prepared.body.messages[1].content).evidence.lyrics, entry.lyrics);
  assert.equal(prepared.basis, '歌词解读');
  const storage = store();writeNote(storage, track.id, { songId: track.id, kind: 'draft', paragraphs: ['草稿。'], lyricSource: prepared.lyricSource });
  assert.deepEqual(readNotes(storage, track.id)[0].lyricSource, entry.source);
  writeNote(storage, track.id, { ...readNotes(storage, track.id)[0], lyricSource: { label: '不安全', url: 'javascript:alert(1)' } });
  assert.equal(readNotes(storage, track.id)[0].lyricSource, undefined);
  official = '后来网易云补上的歌词正文，已经能够提供完整的当前歌曲材料用于歌词解读。';
  response = await post({}); prepared = await response.json();assert.equal(prepared.lyricSource, undefined);assert.equal(JSON.parse(prepared.body.messages[1].content).evidence.lyrics, official);
});
