const sources = require('./review-lyric-sources.json');
function verifiedReviewLyrics(track) {
  const entry = sources[String(track?.id)];
  if (!entry || track.name !== entry.match.title || String(track.al?.id) !== entry.match.albumId) return null;
  const artistIds = (track.ar || []).map(artist => String(artist.id)).sort();
  if (artistIds.join(',') !== [...entry.match.artistIds].sort().join(',')) return null;
  return entry;
}
module.exports = { verifiedReviewLyrics };
