const https = require('node:https');
const { Readable } = require('node:stream');

// Use verified IPv4 TLS for the school gateway, with a separate connection
// timeout so a slow model response can still use the overall request budget.
function modelFetch(url, options = {}) {
  if (new URL(url).hostname !== 'newapi.sufe.edu.cn') return fetch(url, options);
  return new Promise((resolve, reject) => {
    let connectionTimer;
    const request = https.request(url, {
      method: options.method || 'GET', headers: options.headers,
      signal: options.signal, family: 4,
    }, response => {
      resolve(new Response(Readable.toWeb(response), {
        status: response.statusCode, headers: response.headers,
      }));
    });
    const connected = () => clearTimeout(connectionTimer);
    request.on('error', error => { connected(); reject(error); });
    request.on('socket', socket => {
      if (socket.connecting) socket.once('secureConnect', connected);
      else connected();
    });
    connectionTimer = setTimeout(() => request.destroy(Object.assign(new Error('Model connection timed out'), { code: 'ETIMEDOUT' })), 10000);
    if (options.body) request.write(options.body);
    request.end();
  });
}
module.exports = { modelFetch };
