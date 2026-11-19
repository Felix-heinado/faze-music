const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const directory = path.resolve(__dirname, '../.secrets');
const port = Number(process.env.FAZE_SETUP_PORT || 38765);
const origin = `http://127.0.0.1:${port}`;
const session = crypto.randomBytes(32).toString('hex');
let saved = false;
const page = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Faze 默认写评设置</title><style>body{margin:0;background:#f8f7f5;color:#252328;font:15px/1.8 system-ui,sans-serif}main{max-width:580px;margin:8vh auto;padding:30px}small{color:#a52d40;letter-spacing:2px}h1{font-size:30px;line-height:1.4}p{color:#777;font-size:13px}label{display:block;margin-top:24px;font-size:13px}input,select,button{box-sizing:border-box;width:100%;font:inherit;padding:12px 15px;border:1px solid #ddd;border-radius:8px;background:white;color:inherit}button{margin-top:20px;cursor:pointer;background:#a52d40;color:white;border:0}button:disabled{opacity:.5;cursor:wait}input:focus,select:focus,button:focus-visible{outline:2px solid #a52d40;outline-offset:3px}#result{white-space:pre-line;color:#a52d40}a{color:#a52d40}</style><main><small>FAZE / AI SETTINGS</small><h1>给每位听众，<br>一份默认写评额度。</h1><p>填写你的上财 TokenHub 令牌，读取可用模型后选一个作为默认。访问音乐软件的人会共用这份额度，也能在设置里换成自己的。</p><p>此页仅在你的电脑开放。共享令牌保存在服务端，不会显示给其他访问者。</p><form id="setup"><label for="token">学校 API 令牌</label><input id="token" type="password" maxlength="512" autocomplete="off" required placeholder="粘贴 TokenHub 中创建的令牌"><button id="read" type="button">读取可用模型</button><label for="model">默认模型</label><select id="model" required><option value="">先读取模型</option></select><button id="save" disabled>保存默认额度</button></form><p id="result" role="status"></p><p><a href="https://newapi.sufe.edu.cn/keys" target="_blank" rel="noreferrer">打开学校 TokenHub 创建令牌 ↗</a></p></main><script>const token=document.querySelector('#token'),model=document.querySelector('#model'),result=document.querySelector('#result'),read=document.querySelector('#read'),save=document.querySelector('#save');async function request(route,body){const response=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Error(data.message);return data}read.onclick=async()=>{read.disabled=true;result.textContent='正在读取学校模型…';try{const data=await request('/models',{token:token.value.trim()});model.replaceChildren(...data.models.map(value=>{const option=document.createElement('option');option.value=value;option.textContent=value;return option}));save.disabled=!data.models.length;result.textContent='已读取 '+data.models.length+' 个模型，选择后保存。'}catch(error){result.textContent=error.message}finally{read.disabled=false}};token.oninput=()=>{save.disabled=true};document.querySelector('#setup').onsubmit=async event=>{event.preventDefault();save.disabled=true;result.textContent='正在保存…';try{await request('/save',{token:token.value.trim(),model:model.value});token.value='';result.textContent='已保存。现在可以回到 Codex，我会继续完成默认额度部署。'}catch(error){result.textContent=error.message;save.disabled=false}};</script></html>`;

async function models(token) {
  if (typeof token !== 'string' || !/^[^\s]{6,512}$/.test(token)) throw new Error('请填写有效的学校 API 令牌。');
  let response;
  try { response = await fetch('https://newapi.sufe.edu.cn/v1/models', { headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
  catch { throw new Error('暂时无法连接学校，请检查网络后重试。'); }
  if (!response.ok) { await response.body?.cancel(); throw new Error(response.status === 401 ? '令牌无效或过期，请重新创建。' : response.status === 403 ? '令牌没有读取模型权限，请检查分组。' : '学校服务暂时未能读取模型，请稍后重试。'); }
  const data = await response.json();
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
    const available = await models(input.token);
    if (req.url === '/models') { res.end(JSON.stringify({ models: available })); return; }
    if (req.url !== '/save' || !available.includes(input.model)) throw new Error('请先读取并选择一个可用模型。');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (process.platform === 'win32') {
      const sid = execFileSync('powershell.exe', ['-NoProfile', '-Command', '[System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value'], { windowsHide: true, encoding: 'utf8' }).trim();
      execFileSync('icacls.exe', [directory, '/inheritance:r', '/grant:r', `*${sid}:(OI)(CI)F`], { windowsHide: true, stdio: 'ignore' });
    }
    const target = path.join(directory, 'review-service.json');
    fs.writeFileSync(target, JSON.stringify({ provider: 'sufe', model: input.model, protocol: 'chat', token: input.token }, null, 2), { mode: 0o600 });
    saved = true; res.end(JSON.stringify({ saved: true }));
  } catch (error) { res.statusCode = 400; res.end(JSON.stringify({ message: error instanceof SyntaxError ? '提交内容格式无效。' : /^(请|内容|暂时|令牌|学校)/.test(error.message) ? error.message : '保存失败，请检查本机文件权限。' })); }
});
server.listen(port, '127.0.0.1', () => console.log(`Faze setup: ${origin}`));
setTimeout(() => server.close(), 3600000).unref();
