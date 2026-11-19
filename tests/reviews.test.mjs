import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { originalForTrack, writeNote, readNote, readModelSettings, saveModelSettings, modelKey, parseGeneratedReview } from '../src/utils/reviews.js';
const require = createRequire(import.meta.url);
const { registerReviewRoutes, validateInput, lyricText, buildMessages, parseReview, outputText, upstream } = require('../server/reviews.cjs');
const express = require('express');
const catalog = JSON.parse(await readFile(new URL('../src/data/originalReviews.json', import.meta.url), 'utf8'));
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
  assert.equal(Object.keys(catalog).length, 55);
  assert.equal(catalog['26405129'].recording.artist, 'きのこ帝国');
  assert.equal(catalog['22639122'].recording.title, 'fog');
});

test('per-song notes survive reload, edits preserve AI provenance and originals are immutable', () => {
  const storage = store(); const note = { songId: '10', kind: 'draft', title: '一处转折', paragraphs: ['具体的听感。'], model: 'school-model', generated: true, apiKey: 'must-not-save', cookie: 'private' };
  writeNote(storage, '10', note); writeNote(storage, '11', { ...note, songId: '11', paragraphs: ['另一首歌。'] });
  assert.equal(readNote(storage, '10').paragraphs[0], '具体的听感。');
  assert.equal(readNote(storage, '11').paragraphs[0], '另一首歌。');
  assert.equal(readNote(storage, '12'), null);
  assert.ok(readNote(storage, '10').generated);
  assert.doesNotMatch([...storage.data.values()].join(''), /must-not-save|private|apiKey/);
  assert.throws(() => writeNote(storage, '10', { ...note, songId: '11' }));
  assert.throws(() => writeNote(storage, '10', { ...note, paragraphs: [12] }));
  writeNote(storage, '10', null); assert.equal(readNote(storage, '10'), null); assert.ok(readNote(storage, '11'));
  storage.setItem('faze.song-notes.v1', '{broken'); assert.equal(readNote(storage, '10'), null);
  assert.equal(catalog['3956911'].kind, 'original');
});

test('model preferences persist without credentials and keys remain memory-only', () => {
  const storage = store(); saveModelSettings(storage, { provider: 'sufe', model: 'school-model', protocol: 'responses', key: 'private-key' });
  assert.deepEqual(readModelSettings(storage), { provider: 'sufe', model: 'school-model', protocol: 'responses' });
  modelKey('private-key'); assert.equal(modelKey(), 'private-key');
  assert.equal(modelKey(undefined, 'openai'), '');
  assert.doesNotMatch([...storage.data.values()].join(''), /private-key/); modelKey(''); assert.equal(modelKey(), '');
  storage.setItem('faze.review-model.v1', '{broken'); assert.equal(readModelSettings(storage).provider, 'sufe');
});

test('bounded prompt contains distinct evidence and concise examples without claiming to hear audio', () => {
  const evidence = { songId: '10', title: '当前歌曲', lyrics: '具体歌词', listeningNotes: '' };
  const messages = buildMessages(evidence); const payload = JSON.parse(messages[1].content);
  assert.deepEqual(payload.evidence, evidence); assert.equal(payload.styleExamples.length, 3);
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
  assert.equal(response.status, 200); assert.equal((await response.json()).review.basis, '歌词与听感笔记');
  response = await post('generate', { provider: 'sufe', model: 'school-model', songId: '11' }, 'fake-key-notes'); assert.equal(response.status, 429);
  const callCount = calls.length;
  response = await post('prepare', { provider: 'sufe', model: 'school-model', songId: '11', notes: '这首纯音乐的吉他分解很克制。' });
  assert.equal(response.status, 200); const prepared = await response.json();
  assert.equal(prepared.songId, '11'); assert.equal(prepared.body.model, 'school-model');
  assert.equal(JSON.parse(prepared.body.messages[1].content).evidence.title, '服务端当前歌曲');
  assert.equal(calls.length, callCount, 'preparing evidence makes no model call and requires no school credential');
});
