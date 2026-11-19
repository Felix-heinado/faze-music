/** Parse NetEase YRC word timestamps (milliseconds), without inventing timing. */
export function parseYrc(source = '') {
  return source.split(/\r?\n/).flatMap(line => {
    const header = line.match(/^\[(\d+),(\d+)\]/);
    if (!header) return [];
    const words = [...line.slice(header[0].length).matchAll(/\((\d+),(\d+),\d+\)(.*?)(?=\(\d+,\d+,\d+\)|$)/g)]
      .map(match => ({ start: Number(match[1]) / 1000, duration: Number(match[2]) / 1000, text: match[3] }));
    if (!words.length) return [];
    return [{ start: Number(header[1]) / 1000, duration: Number(header[2]) / 1000, text: words.map(word => word.text).join(''), words }];
  }).sort((a, b) => a.start - b.start);
}

export function wordProgress(word, seconds) {
  return word.duration <= 0 ? (seconds >= word.start ? 100 : 0)
    : Math.max(0, Math.min(100, (seconds - word.start) / word.duration * 100));
}
