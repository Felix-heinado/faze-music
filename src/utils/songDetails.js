const unique = values => [...new Set(values.filter(Boolean))];
const title = item => item?.uiElement?.mainTitle?.title || '';

/** Read only factual wiki fields; mood tags and sheet-music types are not instruments. */
export function wikiFacts(wiki = {}) {
  const facts = {};
  for (const block of wiki.data?.blocks || []) {
    if (block.code !== 'SONG_PLAY_ABOUT_SONG_BASIC') continue;
    for (const item of block.creatives || []) {
      const label = title(item);
      const values = unique([
        ...(item.uiElement?.textLinks || []).map(link => link.text),
        ...(item.resources || []).map(title),
      ]);
      if (values.length && ['曲风', '语种', 'BPM', '乐器'].includes(label)) facts[label] = values.join(' / ');
    }
  }
  return facts;
}

export function lyricCredits(raw = '') {
  const entries = [];
  for (const line of raw.split(/\r?\n/)) {
    let text = line.replace(/^(?:\[[^\]]*\])+/, '').trim();
    if (line.trim().startsWith('{')) {
      try { text = JSON.parse(line).c?.map(item => item.tx || '').join('') || ''; } catch { continue; }
    }
    const match = text.match(/^(作词|作曲|编曲|制作人|制作|吉他|木吉他|电吉他|贝斯|鼓|钢琴|键盘|弦乐|大提琴|小提琴|合成器)\s*[:：]\s*(.+)$/);
    if (match) entries.push({ role: match[1], name: match[2].trim() });
  }
  return entries;
}

export function songDetailRows(track = {}, album = {}, wiki = {}, lyric = '') {
  const facts = wikiFacts(wiki);
  const credits = lyricCredits(lyric);
  const release = track.publishTime > 0 ? track.publishTime : album.publishTime;
  const date = release > 0 ? new Date(release).toISOString().slice(0, 10) : '';
  const version = album.subType || '';
  const values = {
    曲风: facts.曲风,
    专辑: track.al?.name || album.name,
    语种: facts.语种 || album.language,
    发行: [date, version].filter(Boolean).join(' · '),
    BPM: facts.BPM,
    乐器: facts.乐器 || unique(credits.filter(c => !['作词','作曲','编曲','制作人','制作'].includes(c.role)).map(c => c.role)).join(' / '),
    制作: unique(credits.filter(c => ['作词','作曲','编曲','制作人','制作'].includes(c.role)).map(c => `${c.role} ${c.name}`)).join(' / '),
  };
  return Object.entries(values).map(([label, value]) => ({ label, value: value || '', missing: !value }));
}
