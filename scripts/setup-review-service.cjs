const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { PROVIDERS, upstream } = require('../server/reviews.cjs');

const directory = path.resolve(__dirname, '../.secrets');
const port = Number(process.env.FAZE_SETUP_PORT || 38765);
const origin = `http://127.0.0.1:${port}`;
const session = crypto.randomBytes(32).toString('hex');
let saved = false;
const initialProvider = process.env.FAZE_SETUP_PROVIDER === 'deepseek' ? 'deepseek' : 'sufe';
const page = fs.readFileSync(path.join(__dirname, 'review-service-setup.html'), 'utf8').replace('__INITIAL_PROVIDER__', initialProvider);

async function models(provider, token) {
  if (!['sufe', 'deepseek'].includes(provider) || !Object.hasOwn(PROVIDERS, provider)) throw new Error('请选择支持的模型服务。');
  if (typeof token !== 'string' || !/^[^\s]{6,512}$/.test(token)) throw new Error('请填写有效的 API 密钥。');
  const data = await upstream(provider, token, 'models', null, AbortSignal.timeout(15000));
  return [...new Set((data.data || []).map(m => m.id).filter(id => typeof id === 'string' && id.length < 161 && !/[\r\n]/.test(id)))].sort();
}
const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY');
  if (req.headers.host !== `127.0.0.1:${port}`) { res.writeHead(403); res.end(); return; }
  if (req.method === 'GET' && req.url === '/') { res.setHeader('Set-Cookie', `setup=${session}; HttpOnly; SameSite=Strict; Path=/`); res.setHeader('Content-Type', 'text/html;charset=utf-8'); res.end(page); return; }
  if (req.method === 'GET' && req.url === '/status') { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ saved })); return; }
  res.setHeader('Content-Type', 'application/json');
  try {
    if (req.method !== 'POST' || req.headers.origin !== origin || !req.headers.cookie?.split('; ').includes(`setup=${session}`)) throw new Error('请从本机配置页面提交。');
    const chunks = []; let size = 0;
    for await (const chunk of req) { size += chunk.length; if (size > 4096) throw new Error('内容过长。'); chunks.push(chunk); }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const available = await models(input.provider, input.token);
    if (req.url === '/models') { res.end(JSON.stringify({ models: available })); return; }
    if (req.url !== '/save' || !available.includes(input.model)) throw new Error('请先读取并选择一个可用模型。');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (process.platform === 'win32') {
      const sid = execFileSync('powershell.exe', ['-NoProfile', '-Command', '[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'], { windowsHide: true, encoding: 'utf8' }).trim();
      execFileSync('icacls.exe', [directory, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`], { windowsHide: true, stdio: 'ignore' });
    }
    const target = path.join(directory, 'review-service.json');
    fs.writeFileSync(target, JSON.stringify({ provider: input.provider, model: input.model, protocol: 'chat', token: input.token }, null, 2), { mode: 0o600 });
    saved = true; res.end(JSON.stringify({ saved: true }));
  } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ message: error instanceof SyntaxError ? '提交内容格式无效。' : error.status || /^(请|内容)/.test(error.message) ? error.message : '保存失败，请检查本机文件权限。' })); }
});
server.listen(port, '127.0.0.1', () => console.log(`Faze setup: ${origin}`));
setTimeout(() => server.close(), 3600000).unref();
