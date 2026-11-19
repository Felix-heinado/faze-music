// Shared validation for server and browser model calls. Timing stays with the original lyrics.
export const LYRIC_BATCH_LINES = 72;
export const LYRIC_BATCH_CHARS = 3500;

export function parseLyricTranslations(rows, requested) {
  if (!Array.isArray(rows) || rows.length !== requested.length) throw new Error('译文缺少歌词行，请重试。');
  const allowed = new Set(requested.map(line => line.id));
  const translated = new Map();
  for (const row of rows) {
    if (!allowed.has(row?.id) || translated.has(row.id)) throw new Error('译文与原歌词行不对应，请重试。');
    if ([row.zh, row.en].some(text => typeof text !== 'string' || !text.trim() || text.length > 850 || /[\r\n]/.test(text))) {
      throw new Error('模型返回的歌词译文无效，请重试。');
    }
    translated.set(row.id, { id: row.id, zh: row.zh.trim(), en: row.en.trim() });
  }
  return requested.map(line => translated.get(line.id));
}

export function readLyricTranslationOutput(text, requested) {
  if (typeof text !== 'string' || text.length > 100000) throw new Error('模型没有返回译文，请重试。');
  let output;
  try {
    output = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''));
  } catch {
    throw new Error('模型返回的歌词译文不完整，请重试。');
  }
  return parseLyricTranslations(output?.translations, requested);
}
