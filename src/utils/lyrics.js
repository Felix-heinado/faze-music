import { parseYrc } from './yrc.js';
import { alignedLyrics } from '../data/alignedLyrics.js';

export const isLyricCredit = text => /^(?:作词|作曲|词|曲|编曲|制作人|演唱|录音|混音|母带|出品|发行|Lyrics|Composer|Lyricist)\s*[:：]/i.test(text.trim());
const isLyricPlaceholder = text => /^(?:暂无(?:滚动)?歌词|没有歌词|无歌词|无滚动歌词|No lyrics(?: available)?)[。.!！]?$/i.test(text.trim());
const isLyricBody = text => text.trim() && !isLyricCredit(text) && !isLyricPlaceholder(text);

function readSupplementalLyric(source = '') {
  const lrc = parseLyric(source);
  if (lrc.length) return lrc.filter(line => isLyricBody(line.content));
  return parseYrc(source).filter(line => isLyricBody(line.text))
    .map(line => ({ time: line.start, content: line.text.trim() }));
}

export function lyricParser(lrc) {
  return {
    lyric: parseLyric(lrc?.lrc?.lyric || ''),
    tlyric: [
      ...readSupplementalLyric(lrc?.ytlrc?.lyric).map(line => ({ ...line, wordClock: true })),
      ...readSupplementalLyric(lrc?.tlyric?.lyric),
    ],
    romalyric: [
      ...readSupplementalLyric(lrc?.yromalrc?.lyric).map(line => ({ ...line, wordClock: true })),
      ...readSupplementalLyric(lrc?.romalrc?.lyric),
    ],
    lyricuser: lrc.lyricUser,
    transuser: lrc.transUser,
  };
}

/** Both lyric endpoints may provide LRC, YRC, or only contributor credits. */
export function parseLyricResponse(data = {}, songId = null) {
  const parsed = lyricParser(data);
  const wordLines = parseYrc(data.yrc?.lyric || '');
  let lyric = parsed.lyric.filter(line => line.content.trim() && !isLyricPlaceholder(line.content));
  if (!lyric.some(line => isLyricBody(line.content)) && wordLines.length) {
    lyric = wordLines.map(line => ({ time: line.start, rawTime: String(line.start), content: line.text }));
  }
  let timed = lyric.some(line => isLyricBody(line.content));
  let timingSource = timed ? 'official' : null;
  if (!timed) {
    // Untimed lyrics are real lyrics too; retain their text without fake timing.
    lyric = (data.lrc?.lyric || '').split(/\r?\n/).map(line => line.trim())
      .filter(line => !/^[\[{]/.test(line) && isLyricBody(line))
      .map((content, index) => ({ time: null, rawTime: `text-${index}`, content }));
    const aligned = alignedLyrics[String(songId)];
    const normalized = text => text.replace(/\s+/g, '').normalize('NFKC');
    if (aligned && lyric.length === aligned.lines.length && lyric.every((line,index) => normalized(line.content) === normalized(aligned.lines[index].text))) {
      lyric = aligned.lines.map(line => ({ time: line.start, end: line.end, rawTime: `aligned-${line.start}`, content: line.text }));
      timed = true;
      timingSource = 'audio-aligned';
    }
  }
  const instrumental = data.nolyric === true || lyric.some(line => /^纯音乐[，,]?\s*请欣赏[。.!！]?$/.test(line.content.trim()));
  return { ...parsed, lyric: instrumental ? [] : lyric, wordLines, instrumental, timed, timingSource };
}

// regexr.com/6e52n
const extractLrcRegex =
  /^(?<lyricTimestamps>(?:\[.+?\])+)(?!\[)(?<content>.+)$/gm;
const extractTimestampRegex =
  /\[(?<min>\d+):(?<sec>\d+)(?:\.|:)*(?<ms>\d+)*\]/g;

/**
 * @typedef {{time: number, rawTime: string, content: string}} ParsedLyric
 */

/**
 * Parse the lyric string.
 *
 * @param {string} lrc The `lrc` input.
 * @returns {ParsedLyric[]} The parsed lyric.
 * @example parseLyric("[00:00.00] Hello, World!\n[00:00.10] Test\n");
 */
export function parseLyric(lrc) {
  /**
   * A sorted list of parsed lyric and its timestamp.
   *
   * @type {ParsedLyric[]}
   * @see binarySearch
   */
  const parsedLyrics = [];

  /**
   * Find the appropriate index to push our parsed lyric.
   * @param {ParsedLyric} lyric
   */
  const binarySearch = lyric => {
    let time = lyric.time;

    let low = 0;
    let high = parsedLyrics.length - 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const midTime = parsedLyrics[mid].time;
      if (midTime === time) {
        return mid;
      } else if (midTime < time) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    return low;
  };

  for (const line of lrc.trim().matchAll(extractLrcRegex)) {
    const { lyricTimestamps, content } = line.groups;

    for (const timestamp of lyricTimestamps.matchAll(extractTimestampRegex)) {
      const { min, sec, ms } = timestamp.groups;
      const millis = (ms || '').padEnd(3, '0').slice(0, 3);
      const rawTime = `[${Number(min)}:${Number(sec)}.${millis}]`;
      const time = Number(min) * 60 + Number(sec) + Number(millis) / 1000;

      /** @type {ParsedLyric} */
      const parsedLyric = { rawTime, time, content: trimContent(content) };
      parsedLyrics.splice(binarySearch(parsedLyric), 0, parsedLyric);
    }
  }

  return parsedLyrics;
}

/**
 * @param {string} content
 * @returns {string}
 */
function trimContent(content) {
  let t = content.trim();
  return t.length < 1 ? content : t;
}

/**
 * @param {string} lyric
 */
export async function copyLyric(lyric) {
  const textToCopy = lyric;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch (err) {
      alert('复制失败，请手动复制！');
    }
  } else {
    const tempInput = document.createElement('textarea');
    tempInput.value = textToCopy;
    tempInput.style.position = 'absolute';
    tempInput.style.left = '-9999px';
    document.body.appendChild(tempInput);
    tempInput.select();
    try {
      document.execCommand('copy');
    } catch (err) {
      alert('复制失败，请手动复制！');
    }
    document.body.removeChild(tempInput);
  }
}
