const CACHE_LIMIT = 256;
const normalize = text => String(text ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

function matchesRecording(candidate, track) {
  const duration = Number(candidate?.duration);
  if (!Number.isFinite(duration) || Math.abs(duration - track.dt / 1000) > 2) return false;
  if (normalize(candidate.trackName) !== normalize(track.name)) return false;
  if (normalize(candidate.albumName) !== normalize(track.al.name)) return false;
  const artists = track.ar.map(artist => normalize(artist.name)).filter(Boolean);
  const artist = normalize(candidate.artistName);
  return [artists[0], artists.join(', '), artists.join(' & '), artists.join(' / ')].includes(artist);
}

function createLrclibLookup(api, fetcher = fetch) {
  const cache = new Map();
  async function lookup(id) {
    const detail = await api.song_detail({ ids: id, timeout: 5000 });
    const track = detail.body?.songs?.find(song => String(song.id) === id);
    if (!track?.name || !track.al?.name || !track.ar?.[0]?.name || !Number.isFinite(track.dt) || track.dt <= 0) return null;
    const params = new URLSearchParams({
      track_name: track.name,
      artist_name: track.ar[0].name,
      album_name: track.al.name,
      duration: String(Math.round(track.dt / 1000)),
    });
    const response = await fetcher('https://lrclib.net/api/get?' + params, {
      headers: { 'User-Agent': 'Heina Radio (https://github.com/Felix-heinado/faze-music)' },
      signal: AbortSignal.timeout(5500),
      redirect: 'error',
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error('LRCLIB unavailable');
    const payload = await response.text();
    if (payload.length > 100000) return null;
    const candidate = JSON.parse(payload);
    if (!matchesRecording(candidate, track) || candidate.instrumental ||
        typeof candidate.syncedLyrics !== 'string' || !candidate.syncedLyrics.trim() ||
        !Number.isSafeInteger(candidate.id) || candidate.id <= 0) return null;
    return {
      lyrics: candidate.syncedLyrics,
      source: { label: 'LRCLIB', url: 'https://lrclib.net/api/get/' + candidate.id },
    };
  }
  return async id => {
    const existing = cache.get(id);
    if (existing?.expires > Date.now()) return existing.result;
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
    const entry = { expires: Date.now() + 30000, result: null };
    entry.result = lookup(id).then(result => {
      entry.expires = Date.now() + (result ? 3600000 : 600000);
      return result;
    }).catch(() => {
      entry.expires = Date.now() + 15000;
      return null;
    });
    cache.set(id, entry);
    return entry.result;
  };
}

function registerLrclibRoute(app, getLyrics) {
  app.get('/api/faze/lyrics/:id/lrclib', async (req, res) => {
    const id = req.params.id;
    if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ message: '歌曲编号无效。' });
    res.json({ lyric: await getLyrics(id) });
  });
}

module.exports = { createLrclibLookup, registerLrclibRoute };
