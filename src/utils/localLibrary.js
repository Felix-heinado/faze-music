export const LIBRARY_KEY = 'faze-library-v1';
const safeText = (value, limit = 200) => typeof value === 'string' ? value.slice(0, limit) : '';
const safeImage = value => typeof value === 'string' && /^https?:\/\//.test(value) ? value.replace(/^http:/, 'https:').slice(0, 1500) : '';
export function cleanTrack(track) {
  if (!track || !Number.isSafeInteger(Number(track.id)) || Number(track.id) <= 0 || !safeText(track.name)) return null;
  return {
    id: Number(track.id), name: safeText(track.name), dt: Math.max(0, Math.min(Number(track.dt) || 0, 86400000)),
    ar: (Array.isArray(track.ar) ? track.ar : []).slice(0, 12).map(artist => ({ id: Number(artist.id) || 0, name: safeText(artist.name) })),
    al: { id: Number(track.al?.id) || 0, name: safeText(track.al?.name), picUrl: safeImage(track.al?.picUrl) },
  };
}
export function validateLibrary(data) {
  if (!data || data.format !== 'faze-music-library' || data.version !== 1 || !Array.isArray(data.history) || !Array.isArray(data.playlists)) throw new Error('请选择 Heina Radio 导出的备份文件');
  if (data.playlists.length > 100 || data.history.length > 200 || data.playlists.some(p => !p || !Array.isArray(p.tracks) || p.tracks.length > 2000) || data.history.some(item => !item)) throw new Error('备份内容超出支持范围');
  return {
    history: data.history.map(item => { const track = cleanTrack(item.track); return track ? { track, playedAt: Math.min(Date.now(), Number(item.playedAt) || 0) } : null; }).filter(Boolean),
    playlists: data.playlists.map((item, index) => ({
      id: item.id && !['queue', 'history'].includes(item.id) && data.playlists.findIndex(p => p.id === item.id) === index ? safeText(item.id, 100) : `import-${Date.now()}-${index}`, name: safeText(item.name, 80) || '导入的歌单',
      tracks: item.tracks.map(cleanTrack).filter(Boolean),
    })),
  };
}
export function readLibrary() {
  try { return validateLibrary(JSON.parse(localStorage.getItem(LIBRARY_KEY))); } catch { return { history: [], playlists: [] }; }
}
export function writeLibrary(library) {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify({ format: 'faze-music-library', version: 1, ...library }));
  window.dispatchEvent(new Event('faze-library-change'));
}
export function recordTrack(track) {
  const clean = cleanTrack(track); if (!clean) return;
  const library = readLibrary();
  library.history = [{ track: clean, playedAt: Date.now() }, ...library.history.filter(item => item.track.id !== clean.id)].slice(0, 200);
  try { writeLibrary(library); } catch { /* Playback must not depend on local storage quota. */ }
}
export function backupLibrary(library) {
  return JSON.stringify({ format: 'faze-music-library', version: 1, exportedAt: new Date().toISOString(), history: library.history, playlists: library.playlists }, null, 2);
}
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
export function moveItem(items, from, to) {
  const next = [...items];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;
  next.splice(to, 0, next.splice(from, 1)[0]); return next;
}
