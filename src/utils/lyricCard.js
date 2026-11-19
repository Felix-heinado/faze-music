export function wrapText(ctx, text, width) {
  const rows = []; let row = '';
  for (const character of Array.from(text)) {
    if (row && ctx.measureText(row + character).width > width) { rows.push(row); row = character; }
    else row += character;
  }
  if (row) rows.push(row);
  return rows;
}
export async function drawLyricCard(canvas, { track, lines, dark }) {
  canvas.width = 1080; canvas.height = 1440;
  const ctx = canvas.getContext('2d'), ink = dark ? '#faf7f2' : '#231c20', muted = dark ? '#b3a9b1' : '#7c6d74';
  const gradient = ctx.createLinearGradient(0, 0, 1080, 1440);
  gradient.addColorStop(0, dark ? '#342632' : '#fff9f2'); gradient.addColorStop(1, dark ? '#17161d' : '#efe3e1');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, 1440);
  ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.roundRect(78, 74, 62, 62, 17); ctx.fill();
  ctx.font = '900 43px Barlow, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('H', 94, 122);
  ctx.fillStyle = ink; ctx.font = '800 29px Barlow, sans-serif'; ctx.fillText('HEINA RADIO', 162, 115);
  ctx.fillStyle = muted; ctx.font = '18px sans-serif'; ctx.fillText('把喜欢的这一句，留给你。', 78, 195);
  let artwork = false;
  try {
    const image = new Image(); image.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = (track.al?.picUrl || '') + '?param=400y400'; setTimeout(reject, 6000); });
    ctx.save(); ctx.beginPath(); ctx.roundRect(78, 248, 212, 212, 20); ctx.clip(); ctx.drawImage(image, 78, 248, 212, 212); ctx.restore(); artwork = true;
  } catch { ctx.fillStyle = '#be123c'; ctx.beginPath(); ctx.roundRect(78, 248, 212, 212, 20); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 100px Barlow, sans-serif'; ctx.fillText('H.', 133, 390); }
  ctx.fillStyle = ink; ctx.font = '700 39px sans-serif';
  wrapText(ctx, track.name || 'Heina Radio', 610).slice(0, 2).forEach((row, i) => ctx.fillText(row, 330, 325 + i * 54));
  ctx.fillStyle = muted; ctx.font = '24px sans-serif';
  ctx.fillText((track.ar || []).map(a => a.name).join(' / ').slice(0, 30), 330, 430);
  const text = lines.slice(0, 6);
  let size = 49, rows;
  do {
    ctx.font = `700 ${size}px sans-serif`;
    rows = text.flatMap(line => wrapText(ctx, line, 924));
    if (rows.length * size * 1.6 <= 660) break;
    size -= 2;
  } while (size >= 23);
  ctx.fillStyle = ink;
  rows.slice(0, Math.floor(660 / (size * 1.6))).forEach((row, i) => ctx.fillText(row, 78, 587 + i * size * 1.6));
  ctx.fillStyle = dark ? '#67515f' : '#d3bfc8'; ctx.fillRect(78, 1285, 924, 1);
  ctx.fillStyle = muted; ctx.font = '19px sans-serif'; ctx.fillText('LYRICS TO KEEP  /  HEINA RADIO', 78, 1340);
  ctx.font = '16px sans-serif'; ctx.fillText('歌词及封面版权归原权利人所有', 78, 1380);
  return artwork;
}
