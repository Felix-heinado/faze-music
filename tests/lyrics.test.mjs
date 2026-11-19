import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { parseYrc, wordProgress } from '../src/utils/yrc.js';
import { parseLyric, parseLyricResponse } from '../src/utils/lyrics.js';
import { alignedLyrics } from '../src/data/alignedLyrics.js';
import { activeLyricIndex, bestLyricVersion, prepareLyricLines } from '../src/utils/listeningLyrics.js';
const { createLrclibLookup } = createRequire(import.meta.url)('../server/lrclib.cjs');

test('YRC parses actual word timestamps, punctuation, and spaces, ignoring credit metadata', () => {
  const lines = parseYrc('{"t":0,"c":[{"tx":"作词"}]}\n[22180,4550](22180,290,0)拦(22470,320,0)路(22790,270,0)雨 \n');
  assert.equal(lines.length, 1);
  assert.equal(lines[0].start, 22.18);
  assert.equal(lines[0].text, '拦路雨 ');
  assert.equal(lines[0].words[1].duration, .32);
});
test('word progress remains bounded before, during, and after singing', () => {
  const word = { start: 12, duration: 2 };
  assert.equal(wordProgress(word, 10), 0);
  assert.equal(wordProgress(word, 13), 50);
  assert.equal(wordProgress(word, 20), 100);
  assert.equal(wordProgress({ start: 12, duration: 0 }, 11), 0);
  assert.equal(wordProgress({ start: 12, duration: 0 }, 12), 100);
});
test('LRC fallback sorts repeated timestamps and keeps translations on a shared clock', () => {
  const lines = parseLyric('[00:12.20][00:02.10]同一句\n[00:03.00]下一句');
  assert.deepEqual(lines.map(line => line.time), [2.1, 3, 12.2]);
  assert.equal(lines[0].content, lines[2].content);
});

test('NetEase YTLRC matches the word clock and ordinary translations fill missing lines', () => {
  const classic = parseLyricResponse({
    lrc: { lyric: '[00:12.500]ひとつ\n[00:16.000]ふたつ\n[00:20.000]みっつ\n[00:23.000]よっつ' },
    tlyric: { lyric: '[00:12.500]一个（旧译）\n[00:16.000]两个\n[00:20.000]作词：署名' },
  });
  const newer = parseLyricResponse({
    lrc: { lyric: '[00:12.500]ひとつ\n[00:16.000]ふたつ\n[00:20.000]みっつ' },
    yrc: { lyric: '[12000,1000](12000,1000,0)ひとつ' },
    ytlrc: { lyric: '[00:12.000]一个' },
    yromalrc: { lyric: '[12000,1000](12000,1000,0)hitotsu' },
  });
  const version = bestLyricVersion([classic, newer]);
  const lines = prepareLyricLines(version.lyric, version.wordLines, version.tlyric, version.romalyric);
  assert.deepEqual(lines.map(line => [line.time, line.translation, line.romanization]), [
    [12, '一个', 'hitotsu'], [16, '两个', ''], [20, '', ''], [23, '', ''],
  ]);
});

test('word timing stays exact when the LRC has only credits, including literal parentheses', () => {
  const parsed = parseLyricResponse({
    lrc: { lyric: '[00:00.000]作词：测试' },
    yrc: { lyric: '[2120,760](2120,400,0)word (again) (2520,360,0)now' },
  });
  assert.equal(parsed.lyric[0].content, 'word (again) now');
  assert.equal(parsed.wordLines[0].words[1].start, 2.52);
  assert.equal(parsed.timed, true);
});

test('supplemental lines survive separate endpoints and match a millisecond clock once', () => {
  const classic = parseLyricResponse({
    lrc: { lyric: '[00:01.8]流れる\n[00:02.150]流れる\n[00:10.010]遠く' },
    tlyric: { lyric: '[00:02.150]流过' },
    romalrc: { lyric: '[00:01.800]nagareru' },
  });
  const newer = parseLyricResponse({
    lrc: { lyric: '[00:01.800]流れる\n[00:02.150]流れる\n[00:10.010]遠く' },
    yrc: { lyric: '[10100,600](10100,600,0)遠く' },
  });
  const version = bestLyricVersion([classic, newer]);
  const lines = prepareLyricLines(version.lyric, version.wordLines, version.tlyric, version.romalyric);
  assert.deepEqual(lines.map(line => [line.time, line.translation, line.romanization]), [
    [1.8, '', 'nagareru'], [2.15, '流过', ''], [10.1, '', ''],
  ]);
  assert.equal(lines[0].words.length, 0);
  assert.equal(lines[2].words[0].start, 10.1);
  assert.equal(activeLyricIndex(lines, 1.79), -1);
  assert.equal(activeLyricIndex(lines, 10.09), 1);
  assert.equal(activeLyricIndex(lines, 10.1), 2);
});

test('YRC-only responses supply display lines and credit-only responses stay empty', () => {
  const parsed = parseLyricResponse({ yrc: { lyric: '[18000,2000](18000,1000,0)夜空(19000,1000,0)的星' } });
  assert.equal(parsed.lyric[0].content, '夜空的星');
  assert.equal(parsed.lyric[0].time, 18);
  assert.equal(parsed.wordLines[0].words.length, 2);
  assert.deepEqual(parseLyricResponse({ lrc: { lyric: '[00:00.00]作词 : 作者\n[00:01.00]作曲 : 作者' } }).lyric, []);
  assert.deepEqual(parseLyricResponse({ lrc: { lyric: '[00:00.00]暂无歌词' } }).lyric, []);
  assert.equal(parseLyricResponse({ lrc: { lyric: '[00:00.00]纯音乐，请欣赏' } }).instrumental, true);
});

test('untimed Japanese lyric body is retained without inventing timestamps', () => {
  const raw = '作词 : 白桜ユキ/桜花\n作曲 : 白桜ユキ\n眠たい体起こして\n光差し込む窓開けて\n';
  const parsed = parseLyricResponse({ lrc: { lyric: raw } });
  assert.equal(parsed.timed, false);
  assert.deepEqual(parsed.lyric.map(line => line.content), ['眠たい体起こして', '光差し込む窓開けて']);
  assert.ok(parsed.lyric.every(line => line.time === null));
  const newer = parseLyricResponse({ lrc: { lyric: '{"c":[{"tx":"作词: 作者"}]}\n眠たい体起こして' } });
  assert.equal(newer.lyric[0].content, '眠たい体起こして');
  assert.equal(parseLyricResponse({ lrc: { lyric: '[00:01.00]带时间轴歌词' } }).timed, true);
});

test('verified local timeline only applies to the exact song and complete matching text', () => {
  const entry = alignedLyrics['3337781969'];
  const raw = entry.lines.map(line => line.text).join('\n');
  const parsed = parseLyricResponse({ lrc: { lyric: raw } }, 3337781969);
  assert.equal(parsed.timed, true);
  assert.equal(parsed.timingSource, 'audio-aligned');
  assert.equal(parsed.lyric.length, 64);
  assert.ok(parsed.lyric.every((line,i,all) => Number.isFinite(line.time) && line.end > line.time && (!i || line.time > all[i-1].time)));
  assert.equal(parseLyricResponse({ lrc: { lyric: raw } }, 1).timed, false);
  assert.equal(parseLyricResponse({ lrc: { lyric: raw.replace('眠たい','違う') } }, 3337781969).timed, false);
  assert.equal(parseLyricResponse({ lrc: { lyric: '[00:01.00]正式歌词' } }, 3337781969).timingSource, 'official');
  assert.equal(parseLyricResponse({ lrc: { lyric: '{"c":[{"tx":"作词: 作者"}]}' } }, 3337781969).lyric.length, 0);
  const at = seconds => parsed.lyric.find((line,i,all) => line.time <= seconds && (!all[i+1] || all[i+1].time > seconds));
  assert.equal(at(32).content, '今日も僕は君と並んで');
  assert.equal(at(63).content, 'あの日の情景が浮かぶんだ');
  assert.equal(at(145).content, '限りなく近づいて行くんだ');
});

test('published Spiritual Pain lyrics follow the exact recording across both instrumental breaks', () => {
  const id = '3371656926';
  const sources = JSON.parse(readFileSync(new URL('../server/review-lyric-sources.json', import.meta.url), 'utf8'));
  const data = { lrc: { lyric: sources[id].lyrics } };
  const aligned = parseLyricResponse(data, id);
  const lines = prepareLyricLines(aligned.lyric, aligned.wordLines, aligned.tlyric, aligned.romalyric);
  assert.equal(aligned.timingSource, 'audio-aligned');
  assert.equal(lines.length, 39);
  assert.ok(lines.every((line, index) => line.time < line.end && line.end <= alignedLyrics[id].duration &&
    (!index || line.time >= lines[index - 1].end)));
  assert.equal(activeLyricIndex(lines, .5), -1);
  assert.equal(activeLyricIndex(lines, 24), 4);
  assert.equal(activeLyricIndex(lines, 33.2), 5);
  assert.equal(activeLyricIndex(lines, 105), 21);
  assert.equal(activeLyricIndex(lines, 112.5), 22);
  assert.equal(activeLyricIndex(lines, 174), 38);
  assert.equal(parseLyricResponse(data, '3337781969').timed, false);
});

test('LRCLIB fallback requires matching recording metadata and a synced lyric', async () => {
  const track = { id: 42, name: 'Song', al: { name: 'Album' }, ar: [{ name: 'Artist' }], dt: 194200 };
  const candidate = {
    id: 102, trackName: 'Song', albumName: 'Album', artistName: 'Artist', duration: 194, syncedLyrics: '[00:09.55] First line',
  };
  const api = { song_detail: async () => ({ body: { songs: [track] } }) };
  const create = (response) => createLrclibLookup(api, async url => {
    const request = new URL(url);
    assert.equal(request.origin, 'https://lrclib.net');
    assert.equal(request.searchParams.get('duration'), '194');
    assert.equal(request.searchParams.get('album_name'), 'Album');
    return Response.json(response);
  });
  assert.deepEqual(await create(candidate)('42'), {
    lyrics: candidate.syncedLyrics, source: { label: 'LRCLIB', url: 'https://lrclib.net/api/get/102' },
  });
  assert.equal(await create({ ...candidate, trackName: 'Song (Live)' })('42'), null);
  assert.equal(await create({ ...candidate, albumName: 'Other Album' })('42'), null);
  assert.equal(await create({ ...candidate, artistName: 'Other Artist' })('42'), null);
  assert.equal(await create({ ...candidate, duration: 199 })('42'), null);
  assert.equal(await create({ ...candidate, syncedLyrics: '', plainLyrics: 'First line' })('42'), null);
});
