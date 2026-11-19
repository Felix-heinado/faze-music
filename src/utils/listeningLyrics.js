import { isLyricCredit } from './lyrics.js';

const TOLERANCE = .32;

const normalizeLyricText = text => String(text || '').normalize('NFKC').replace(/\s+/g, '');

function alignSupplement(original, supplemental) {
  const matches = new Map();
  const used = new Set();
  // Reserve exact matches before attempting any nearby timestamps.
  for (const tolerance of [.001, TOLERANCE]) {
    original.forEach((line, index) => {
      if (!Number.isFinite(line.time) || matches.has(index)) return;
      let best = -1, distance = tolerance + 1e-6;
      supplemental.forEach((candidate, candidateIndex) => {
        if (used.has(candidateIndex) || !Number.isFinite(candidate.time) || !candidate.content.trim()) return;
        const delta = Math.min(Math.abs(line.sourceTime - candidate.time), Math.abs(line.time - candidate.time));
        if (delta < distance) {
          best = candidateIndex;
          distance = delta;
        }
      });
      if (best < 0) return;
      used.add(best);
      matches.set(index, supplemental[best].content);
    });
  }
  return matches;
}

export function prepareLyricLines(original, wordLines, translations, romanizations) {
  const wordsByText = new Map();
  for (const line of wordLines) {
    const key = normalizeLyricText(line.text);
    const matches = wordsByText.get(key) || [];
    matches.push(line);
    wordsByText.set(key, matches);
  }
  const display = original.filter(line => line.content.trim() && !isLyricCredit(line.content)).map(line => {
    const candidates = wordsByText.get(normalizeLyricText(line.content)) || [];
    let timing;
    for (const candidate of candidates) {
      const delta = Math.abs(candidate.start - line.time);
      if (Number.isFinite(line.time) && delta <= 1 && (!timing || delta < Math.abs(timing.start - line.time))) timing = candidate;
    }
    return { ...line, time: timing?.start ?? line.time, sourceTime: line.time, words: timing?.words || [] };
  }).sort((a, b) => a.time - b.time);
  // Secondary layers may have the original LRC clock or the more precise word clock.
  const translated = alignSupplement(display, translations);
  const romanized = alignSupplement(display, romanizations);
  return display.map((line, index) => ({
    ...line,
    id: String(index),
    translation: translated.get(index) || '',
    romanization: romanized.get(index) || '',
  }));
}

export function activeLyricIndex(lines, seconds) {
  let low = 0, high = lines.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (lines[middle].time <= seconds) low = middle + 1;
    else high = middle;
  }
  return low - 1;
}

export function clampLyricOffset(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(30000, Math.max(-30000, Math.round(value)));
}

export function bestLyricVersion(versions) {
  const rank = version => version.timingSource === 'official' ? 2 : version.timingSource === 'audio-aligned' ? 1 : 0;
  const valid = versions.filter(version => version.lyric.length);
  if (!valid.length) return versions.find(version => version.instrumental) || versions[0];
  const [preferred, ...other] = [...valid].reverse().sort((a, b) => rank(b) - rank(a) || b.lyric.length - a.lyric.length);
  return {
    ...preferred,
    wordLines: [preferred, ...versions].find(version => version.wordLines.length)?.wordLines || [],
    tlyric: [preferred, ...other, ...versions].find(version => version.tlyric.length)?.tlyric || [],
    romalyric: [preferred, ...other, ...versions].find(version => version.romalyric.length)?.romalyric || [],
  };
}
