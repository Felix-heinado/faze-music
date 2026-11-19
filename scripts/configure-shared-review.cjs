// Push only shared model settings into the existing function's environment.
// Credential values never appear in shell arguments, console output or Git.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const privateDirectory = path.join(root, '.secrets');
const settings = JSON.parse(fs.readFileSync(path.join(privateDirectory, 'review-service.json'), 'utf8'));
if (!/^[^\s]{6,512}$/.test(settings.token || '') || typeof settings.model !== 'string' || !settings.model.trim() || settings.model.length > 160 || /[\r\n]/.test(settings.model) || settings.provider !== 'sufe' || !['chat', 'responses'].includes(settings.protocol)) throw new Error('Complete local shared review setup first.');
const config = JSON.parse(fs.readFileSync(path.join(root, 'cloudbaserc.json'), 'utf8'));
const target = config.functions.find(f => f.name === 'faze-music-web');
const executable = path.join(process.env.APPDATA ? path.join(process.env.APPDATA, 'npm/node_modules') : '/usr/local/lib/node_modules', '@cloudbase/cli/dist/standalone/cli.js');
if (!fs.existsSync(executable)) throw new Error('Install the CloudBase CLI before configuring the shared service.');
function cli(args) {
  const result = spawnSync(process.execPath, [executable, '--cwd', root, '--yes', ...args], { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 120000 });
  if (result.status !== 0) throw new Error('Cloud configuration failed. No credential values were printed.');
  return result.stdout;
}
// Preserve unrelated cloud environment values when the CLI replaces the map.
const detailOutput = cli(['fn', 'detail', target.name, '--json']);
let remote;
try { remote = JSON.parse(detailOutput.slice(detailOutput.indexOf('{'))).data; } catch { throw new Error('Unable to read current cloud configuration.'); }
if (!remote || remote.FunctionName !== target.name) throw new Error('Cloud function configuration did not match the requested function.');
const existing = Object.fromEntries((remote.Environment?.Variables || []).map(item => [item.Key, item.Value]));
target.envVariables = { ...existing, ...target.envVariables, FAZE_SHARED_REVIEW_PROVIDER: settings.provider, FAZE_SHARED_REVIEW_MODEL: settings.model, FAZE_SHARED_REVIEW_PROTOCOL: settings.protocol, FAZE_SHARED_REVIEW_TOKEN: settings.token };
const configPath = path.join(privateDirectory, 'cloudbase-review-config.json');
try {
  fs.writeFileSync(configPath, JSON.stringify(config), { mode: 0o600 });
  cli(['--config-file', configPath, 'config', 'update', 'fn', target.name]);
  console.log('Shared service configuration saved in cloud function environment.');
} finally { fs.rmSync(configPath, { force: true }); }
