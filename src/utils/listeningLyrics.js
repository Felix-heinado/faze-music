import { isLyricCredit } from './lyrics.js';

const TOLERANCE = .32;

const normalizeLyricText = text => String(text || '').normalize('NFKC').replace(/\s+/g, '');

function alignSupplement(original, supplemental) {
  const matches = new Map();
  const used = new Set();
  const pairs = new Set();
  const candidates = [...supplemental].sort((a, b) => Number(!!b.wordClock) - Number(!!a.wordClock)).filter(candidate => {
    const time = candidate.time;
    const text = normalizeLyricText(candidate.content);
    const key = `${time}:${text}`;
    if (!Number.isFinite(time) || !text || isLyricCredit(candidate.content) || pairs.has(key)) return false;
    pairs.add(key);
    return true;
  });
  // Reserve exact matches before attempting any nearby timestamps.
  for (const tolerance of [.001, TOLERANCE]) {
    original.forEach((line, index) => {
      if (!Number.isFinite(line.time) || matches.has(index)) return;
      let best = -1, distance = tolerance + 1e-6;
      candidates.forEach((candidate, candidateIndex) => {
        if (used.has(candidateIndex) || normalizeLyricText(candidate.content) === normalizeLyricText(line.content)) return;
        const delta = candidate.wordClock
          ? Math.abs(line.time - candidate.time)
          : Math.min(Math.abs(line.sourceTime - candidate.time), Math.abs(line.time - candidate.time));
        if (delta < distance) {
          best = candidateIndex;
          distance = delta;
        }
      });
      if (best < 0) return;
      used.add(best);
      matches.set(index, candidates[best].content);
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
  const [preferred] = [...valid].reverse().sort((a, b) => rank(b) - rank(a) || b.lyric.length - a.lyric.length);
  const sources = [preferred, ...versions.filter(version => version !== preferred)];
  return {
    ...preferred,
    wordLines: [preferred, ...versions].find(version => version.wordLines.length)?.wordLines || [],
    tlyric: sources.flatMap(version => version.tlyric),
    romalyric: sources.flatMap(version => version.romalyric),
  };
}
