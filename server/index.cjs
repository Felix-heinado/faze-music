const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const express = require('express');
const fileUpload = require('express-fileupload');

process.env.ENABLE_GENERAL_UNBLOCK = 'false';
const apiRoot = path.dirname(require.resolve('@neteasecloudmusicapienhanced/api/package.json'));
const tokenPath = path.join(os.tmpdir(), 'anonymous_token');
if (!fs.existsSync(tokenPath)) fs.writeFileSync(tokenPath, '');
const api = require('@neteasecloudmusicapienhanced/api');
const app = express();
app.disable('x-powered-by');
app.use('/api/faze/reviews', express.json({ limit: '24kb' }));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));
app.use(fileUpload({ limits: { fileSize: 64 * 1024 * 1024 }, useTempFiles: true, tempFileDir: os.tmpdir(), abortOnLimit: true }));

let ready = false;
app.get('/api/health', (_req, res) => res.json({ code: 200, app: 'Faze Music', ready, apiVersion: require(path.join(apiRoot, 'package.json')).version }));
const { createLrclibLookup, registerLrclibRoute } = require('./lrclib.cjs');
const getLrclibLyrics = createLrclibLookup(api);
require('./reviews.cjs').registerReviewRoutes(app, { api, getLrclibLyrics });
require('./review-lyric-sources.cjs').registerPublishedLyricRoutes(app);
registerLrclibRoute(app, getLrclibLyrics);
app.use('/api', async (req, res) => {
  const endpoint = req.path.replace(/^\//, '').replace(/\/$/, '').replaceAll('/', '_');
  if (!/^[a-z][a-z0-9_]*$/.test(endpoint) || !fs.existsSync(path.join(apiRoot, 'module', `${endpoint}.js`)) || typeof api[endpoint] !== 'function') {
    return res.status(404).json({ code: 404, message: '接口不存在' });
  }
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).json({ code: 405, message: '不支持的请求方式' });
  res.set('Cache-Control', 'private, no-store');
  const input = { ...req.query, ...req.body, ...req.files };
  // The upstream SDK expects URL-style scalar strings (e.g. ids.split(',')).
  for (const [key, value] of Object.entries(input)) {
    if (typeof value === 'number' || typeof value === 'boolean') input[key] = String(value);
  }
  // Each browser owns its session; never install a shared server-side account.
  input.cookie = input.cookie || req.headers.cookie || '';
  input.timeout = 18000;
  input.unblock = 'false';
  delete input.proxy;
  delete input.domain;
  delete input.realIP;
  delete input.randomCNIP;
  delete input.headers;
  try {
    const result = await api[endpoint](input);
    if (Array.isArray(result.cookie) && result.cookie.length) {
      res.setHeader('Set-Cookie', result.cookie.map(cookie => cookie.replace(/;\s*Domain=[^;]+/ig, '').replace(/;\s*Path=[^;]+/ig, '') + '; Path=/; SameSite=Lax'));
    }
    const status = Number(result.status) || 200;
    res.status(status >= 100 && status < 600 ? status : 502).json(result.body);
  } catch (error) {
    // Do not log query strings, request bodies, QR keys or user cookies.
    console.error(`[API] ${endpoint}: ${error.body?.code || error.code || 'upstream error'}`);
    const status = Number(error.status);
    res.status(status >= 400 && status < 600 ? status : 502).json(error.body || { code: 502, message: '网易云服务暂时不可用，请稍后重试' });
  }
});

app.use((error, _req, res, next) => {
  if (error.type === 'entity.too.large') return res.status(413).json({ message: '请求内容过长，请缩短后重试。' });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ message: '请求格式无效。' });
  next(error);
});
const dist = path.resolve(__dirname, '../dist');
app.use(express.static(dist, { index: false }));
app.get('/{*path}', (req, res) => {
  if (path.extname(req.path)) return res.sendStatus(404);
  if (!fs.existsSync(path.join(dist, 'index.html'))) return res.status(503).send('前端尚未构建，请执行 npm run build，开发模式访问 http://localhost:5173');
  res.sendFile(path.join(dist, 'index.html'));
});
const port = Number(process.env.PORT || 3001);
app.listen(port, '0.0.0.0', () => console.log(`Faze Music: http://localhost:${port}`));

async function initialize() {
  const { generateDeviceId } = require(path.join(apiRoot, 'util'));
  global.deviceId = generateDeviceId();
  // Fetch the key before registering a visitor on a clean container.
  const key = await api.register_xeapikey({ deviceId: global.deviceId });
  fs.writeFileSync(path.join(os.tmpdir(), 'xeapi_public_key'), JSON.stringify(key.body));
  await require(path.join(apiRoot, 'generateConfig'))();
  ready = true;
  console.log('NetEase API initialized');
}
initialize().catch(error => console.error(`API initialization: ${error.code || error.message}; basic endpoints remain available`));
