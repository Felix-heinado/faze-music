const fs = require('node:fs');
const path = require('node:path');

// Read on demand so the local setup can be completed without restarting music.
// Only public metadata from this object may be sent to browsers.
function sharedReviewConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../.secrets/review-service.json'), 'utf8')); } catch { /* Not configured yet. */ }
  const value = {
    provider: process.env.FAZE_SHARED_REVIEW_PROVIDER || saved.provider || 'sufe',
    model: process.env.FAZE_SHARED_REVIEW_MODEL || saved.model || '',
    protocol: process.env.FAZE_SHARED_REVIEW_PROTOCOL || saved.protocol || 'chat',
    token: process.env.FAZE_SHARED_REVIEW_TOKEN || saved.token || '',
  };
  return value;
}
module.exports = { sharedReviewConfig };
