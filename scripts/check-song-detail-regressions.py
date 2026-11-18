from pathlib import Path
from playwright.sync_api import sync_playwright
import json
out=Path('artifacts/faze-music/song-detail');report={'checks':[],'errors':[]}
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True,args=['--autoplay-policy=no-user-gesture-required']);page=b.new_page(viewport={'width':1440,'height':900});page.on('pageerror',lambda e:report['errors'].append(str(e)))
 def check(n,v):report['checks'].append({'name':n,'ok':bool(v)});print(n,bool(v),flush=True)
 try:
  page.goto('http://localhost:3001/#/song/3337781969');page.wait_for_selector('.detail-play',timeout=45000);page.locator('.detail-play').click();page.wait_for_function('window.yesplaymusic.player.playing',timeout=45000);page.locator('.detail-actions').get_by_role('button',name='进入沉浸播放 ↗').click();page.wait_for_function('document.querySelector(".lyrics-page").__vue__.timingSource==="audio-aligned"',timeout=30000);page.wait_for_timeout(3000)
  page.evaluate('window.yesplaymusic.player.pause()');page.wait_for_timeout(350);page.evaluate('window.yesplaymusic.player.seek(63)');page.wait_for_timeout(200)
  target=page.locator('.lyrics-container .line').filter(has_text='あの日受けた衝撃全て');target.evaluate('(e)=>e.click()');page.wait_for_timeout(350)
  check('clicking supplemented lyric seeks to aligned audio time',abs(page.evaluate('window.yesplaymusic.player.seek(null,false)')-74.66)<.3)
  page.wait_for_function('document.querySelector(".headphone-visualizer")?.dataset.state==="ready"',timeout=35000)
  check('real PCM visualizer still loads in new navigation',page.locator('.headphone-visualizer').get_attribute('data-state')=='ready')
  page.get_by_role('button',name='分享歌词 ↗',exact=True).click();check('supplemented lyric available to lyric card','眠たい体起こして' in page.locator('.share-lines').inner_text());page.get_by_role('button',name='关闭歌词分享').click()
  page.evaluate('window.yesplaymusic.player.replacePlaylist([25706282],0,"local",25706282)');page.wait_for_function('window.yesplaymusic.player.currentTrackID===25706282 && window.yesplaymusic.player.playing',timeout=45000);page.wait_for_function('document.querySelector(".lyrics-page").__vue__.wordLines.length>0',timeout=30000);page.evaluate('window.yesplaymusic.player.seek(20)');page.wait_for_timeout(3000)
  check('ordinary YRC track uses official timing after switch',page.evaluate('document.querySelector(".lyrics-page").__vue__.timingSource')=='official' and page.locator('.line.highlight .timed-word').count()>0)
  page.evaluate('window.yesplaymusic.player.pause()');page.wait_for_timeout(300);page.get_by_role('button',name='收起沉浸播放页').click()
  page.evaluate('window.location.hash="/song/25706282"');page.wait_for_selector('.detail-info h1',timeout=30000);page.wait_for_function('!document.querySelector(".song-detail").__vue__.lyricLoading',timeout=30000)
  check('YRC also supplies current line in details',page.locator('.current-lyric').inner_text()!='')
  page.route('**/api/lyric',lambda r:r.fulfill(json={'code':200,'lrc':{'lyric':'第一行正文\n第二行正文'}}));page.route('**/api/lyric/new',lambda r:r.fulfill(json={'code':200,'lrc':{'lyric':'第一行正文\n第二行正文'}}));page.locator('.song-detail').evaluate('(e)=>e.__vue__.loadLyrics()');page.wait_for_timeout(450)
  check('other untimed songs retain honest text display','暂无时间轴' in page.locator('.detail-lyric').inner_text() and '第二行正文' in page.locator('.detail-text-lyrics').inner_text())
 except Exception as e:report['failure']=str(e);print(str(e),flush=True)
 finally:
  (out/'regression-checks.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');print(json.dumps(report,ensure_ascii=False));b.close()
