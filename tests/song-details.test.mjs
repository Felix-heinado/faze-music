import { test } from 'node:test';
import assert from 'node:assert/strict';
import { songDetailRows, lyricCredits, wikiFacts } from '../src/utils/songDetails.js';

test('wiki facts read actual BPM/language text links and do not treat mood or sheet music as recording instruments', () => {
  const wiki = { data: { blocks: [{ code: 'SONG_PLAY_ABOUT_SONG_BASIC', creatives: [
    { uiElement: { mainTitle: { title: 'BPM' }, textLinks: [{ text: '100' }] } },
    { uiElement: { mainTitle: { title: '语种' }, textLinks: [{ text: '日语' }] } },
    { uiElement: { mainTitle: { title: '曲风' } }, resources: [{ uiElement: { mainTitle: { title: '摇滚' } } }] },
    { uiElement: { mainTitle: { title: '推荐标签' } }, resources: [{ uiElement: { mainTitle: { title: '治愈' } } }] },
    { uiElement: { mainTitle: { title: '乐谱' } }, resources: [{ resourceType: 'sheet_music', uiElement: { images: [{ title: '钢琴' }] } }] },
  ] }] } };
  assert.deepEqual(wikiFacts(wiki), { BPM: '100', 语种: '日语', 曲风: '摇滚' });
  assert.equal(songDetailRows({}, {}, wiki).find(row => row.label === '乐器').missing, true);
});

test('credit metadata and song release populate detail rows without title-based guesses', () => {
  const raw = '{"c":[{"tx":"作词: "},{"tx":"白桜ユキ/桜花"}]}\n{"c":[{"tx":"作曲: "},{"tx":"白桜ユキ"}]}\n[00:04.00]吉他：演奏者\n眠たい体起こして';
  assert.equal(lyricCredits(raw).length, 3);
  const rows = songDetailRows({ al: { name: '实际专辑' }, publishTime: Date.UTC(2026,0,18) }, { subType: '录音室版' }, {}, raw);
  assert.equal(rows.find(row => row.label === '专辑').value, '实际专辑');
  assert.equal(rows.find(row => row.label === '发行').value, '2026-01-18 · 录音室版');
  assert.equal(rows.find(row => row.label === '乐器').value, '吉他');
  assert.equal(rows.find(row => row.label === 'BPM').missing, true);
  assert.ok(rows.find(row => row.label === '制作').value.includes('白桜ユキ/桜花'));
  assert.ok(rows.every(row => !/toe|75/.test(row.value)));
});
