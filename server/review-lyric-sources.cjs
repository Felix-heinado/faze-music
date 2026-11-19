const sources = require('./review-lyric-sources.json');
function publishedLyric(id) {
  const key = String(id);
  if (!Object.hasOwn(sources, key)) return null;
  const { lyrics, source } = sources[key];
  return { lyrics, source };
}

function registerPublishedLyricRoutes(app) {
  app.get('/api/faze/lyrics/:id', (req, res) => {
    const id = req.params.id;
    if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ message: '歌曲编号无效。' });
    res.json({ lyric: publishedLyric(id) });
  });
}

function verifiedReviewLyrics(track) {
  const entry = sources[String(track?.id)];
  if (!entry || track.name !== entry.match.title || String(track.al?.id) !== entry.match.albumId) return null;
  const artistIds = (track.ar || []).map(artist => String(artist.id)).sort();
  if (artistIds.join(',') !== [...entry.match.artistIds].sort().join(',')) return null;
  return entry;
}
module.exports = { publishedLyric, registerPublishedLyricRoutes, verifiedReviewLyrics };
