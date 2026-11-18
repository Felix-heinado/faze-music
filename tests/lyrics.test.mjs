import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseYrc, wordProgress } from '../src/utils/yrc.js';
import { parseLyric } from '../src/utils/lyrics.js';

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
