// A Hann-windowed radix-2 FFT over the actual decoded samples.
export function spectrumAt(samples, sampleRate, seconds, size = 2048, bands = 48) {
  const real = new Float64Array(size), imaginary = new Float64Array(size);
  const start = Math.floor(seconds * sampleRate);
  for (let i = 0; i < size; i++) real[i] = (samples[start + i] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [real[i], real[j]] = [real[j], real[i]];
  }
  for (let length = 2; length <= size; length <<= 1) {
    const angle = -2 * Math.PI / length;
    for (let offset = 0; offset < size; offset += length) {
      for (let i = 0; i < length / 2; i++) {
        const a = offset + i, b = a + length / 2;
        const cosine = Math.cos(angle * i), sine = Math.sin(angle * i);
        const re = real[b] * cosine - imaginary[b] * sine;
        const im = real[b] * sine + imaginary[b] * cosine;
        real[b] = real[a] - re; imaginary[b] = imaginary[a] - im;
        real[a] += re; imaginary[a] += im;
      }
    }
  }
  const minimum = 40, maximum = Math.min(10000, sampleRate / 2);
  return Array.from({ length: bands }, (_, band) => {
    const low = Math.max(1, Math.floor(minimum * (maximum / minimum) ** (band / bands) * size / sampleRate));
    const high = Math.min(size / 2, Math.max(low + 1, Math.ceil(minimum * (maximum / minimum) ** ((band + 1) / bands) * size / sampleRate)));
    let magnitude = 0;
    for (let bin = low; bin < high; bin++) magnitude = Math.max(magnitude, Math.hypot(real[bin], imaginary[bin]) / (size / 4));
    return Math.max(0, Math.min(1, (20 * Math.log10(magnitude + 1e-8) + 65) / 65));
  });
}

// Keep only broad audio contours for motion, independently of playback audio.
// Cache the low-pass signal so each animation frame only reads a short window.
const motionSignals = new WeakMap();
export function motionWaveAt(samples, sampleRate, seconds) {
  let filtered = motionSignals.get(samples);
  if (!filtered) {
    filtered = new Float32Array(samples.length);
    const alpha = 1 - Math.exp(-2 * Math.PI * 280 / sampleRate);
    let first = 0, second = 0;
    for (let i = 0; i < samples.length; i++) {
      first += alpha * (samples[i] - first);
      second += alpha * (first - second);
      filtered[i] = second;
    }
    motionSignals.set(samples, filtered);
  }
  let start = Math.max(0, Math.floor(seconds * sampleRate));
  // Align nearby rising crossings to avoid phase flicker from frame to frame.
  for (let i = start; i < Math.min(filtered.length - 1, start + sampleRate * .012); i++) {
    if (filtered[i] <= 0 && filtered[i + 1] > 0) { start = i; break; }
  }
  const span = sampleRate * .016;
  return Float32Array.from({ length: 21 }, (_, i) => Math.tanh((filtered[start + Math.floor(i / 20 * span)] || 0) * 6));
}

let cachedSource, cachedPromise;
export function analyzeAudio(source) {
  if (source === cachedSource && cachedPromise) return cachedPromise;
  cachedSource = source;
  cachedPromise = (async () => {
    const response = await fetch(source, { credentials: 'omit' });
    if (!response.ok) throw new Error('音源不可用');
    const limit = 24 * 1024 * 1024;
    if (Number(response.headers.get('content-length')) > limit) throw new Error('音频过大');
    const reader = response.body.getReader();
    const chunks = []; let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > limit) { await reader.cancel(); throw new Error('音频过大'); }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(length); let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const context = new AudioContext();
    try {
      const decoded = await context.decodeAudioData(bytes.buffer);
      const channel = decoded.getChannelData(0);
      const stride = Math.max(1, Math.ceil(decoded.sampleRate / 22050));
      const samples = Float32Array.from({ length: Math.ceil(channel.length / stride) }, (_, i) => channel[i * stride]);
      const step = Math.ceil(samples.length / 180);
      const peaks = Array.from({ length: 180 }, (_, index) => {
        let sum = 0, count = 0;
        for (let i = index * step; i < Math.min(samples.length, (index + 1) * step); i += 16) { sum += samples[i] ** 2; count++; }
        return Math.sqrt(sum / Math.max(1, count));
      });
      const max = Math.max(.001, ...peaks);
      return { samples, sampleRate: decoded.sampleRate / stride, duration: decoded.duration, peaks: peaks.map(p => p / max) };
    } finally { await context.close().catch(() => {}); }
  })();
  return cachedPromise;
}
