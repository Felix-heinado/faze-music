import test from 'node:test';
import assert from 'node:assert/strict';
import { spectrumAt } from '../src/utils/audioAnalysis.js';
import { validateLibrary, cleanTrack, moveItem, backupLibrary } from '../src/utils/localLibrary.js';

test('actual FFT distinguishes silence and a 440 Hz audio signal', () => {
  const rate = 22050, samples = Float32Array.from({ length: rate }, (_, i) => .7 * Math.sin(2 * Math.PI * 440 * i / rate));
  const silent = spectrumAt(new Float32Array(rate), rate, 0);
  assert.ok(silent.every(value => value === 0));
  const levels = spectrumAt(samples, rate, .1);
  const peak = levels.indexOf(Math.max(...levels));
  const frequency = 40 * (10000 / 40) ** ((peak + .5) / 48);
  assert.ok(frequency > 350 && frequency < 550, `peak ${frequency} Hz`);
});
test('backup only restores validated music metadata and rejects unrelated input', () => {
  const track = { id: 1325905146, name: '胡广生', dt: 215000, cookie: 'secret', url: 'https://private.example/audio', ar: [{ id: 1, name: '任素汐' }], al: { name: '专辑', picUrl: 'javascript:alert(1)' } };
  const library = validateLibrary({ format: 'faze-music-library', version: 1, history: [{ track, playedAt: 10 }], playlists: [{ id: 'a', name: '歌单', tracks: [track, { id: -1 }] }], token: 'secret' });
  assert.equal(library.playlists[0].tracks.length, 1);
  assert.equal(library.history[0].track.al.picUrl, '');
  assert.ok(!backupLibrary(library).includes('secret'));
  assert.ok(!backupLibrary(library).includes('private.example'));
  assert.throws(() => validateLibrary({ history: [], playlists: [] }));
  assert.equal(cleanTrack({ id: 0, name: 'invalid' }), null);
});
test('reordering keeps every queue entry and safely handles edges', () => {
  const original = [1, 2, 2, 4];
  assert.deepEqual(moveItem(original, 3, 1), [1, 4, 2, 2]);
  assert.deepEqual(original, [1, 2, 2, 4]);
  assert.deepEqual(moveItem(original, -1, 0), original);
});
