"""Missing-lyrics UI regression; model success is a fixture, never a paid call."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os, json

site = os.environ.get('FAZE_TEST_URL', 'http://127.0.0.1:3001')
out = Path('../artifacts/faze-music/missing-lyrics'); out.mkdir(parents=True, exist_ok=True)
report = {'checks': [], 'errors': [], 'modelCalls': 'fixture only'}
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width':1440,'height':1000})
    page.on('pageerror', lambda error: report['errors'].append(str(error)))
    calls = []
    def generation(route):
        data = route.request.post_data_json; calls.append(data)
        if not data.get('supplementalLyrics') and not data.get('notes'):
            route.fulfill(status=422,json={'message':'网易云暂未提供这首歌的歌词正文。可以补充歌词或一两句听感后写评；本次未调用 AI。','code':'LYRICS_MISSING'}); return
        route.fulfill(json={'review':{'songId':data['songId'],'kind':'draft','generated':True,'provider':'deepseek','model':'fixture-model','basis':'补充歌词解读','title':'','paragraphs':['依据补充歌词起草的测试短评。']}})
    page.route('**/api/faze/reviews/config', lambda route: route.fulfill(json={
        'shared': {'available': True, 'provider': 'deepseek', 'model': 'fixture-model', 'protocol': 'chat'},
    }))
    page.route('**/api/faze/reviews/generate',generation)
    def check(name, ok):
        report['checks'].append({'name':name,'ok':bool(ok)}); print(name, bool(ok), flush=True); assert ok,name
    def go(song):
        page.evaluate('(song)=>document.querySelector("#app").__vue__.$router.push("/song/"+song)',str(song))
        page.wait_for_function('(song)=>String(document.querySelector(".detail-review")?.__vue__.track.id)===song',arg=str(song),timeout=45000)
    try:
        page.goto(site+'/#/song/3371656926',wait_until='domcontentloaded')
        page.wait_for_function('document.querySelector(".detail-review") || [...document.querySelectorAll("button")].some(b=>b.textContent.includes("确定访问"))',timeout=45000)
        if page.get_by_role('button',name='确定访问').count():
            page.get_by_role('button',name='确定访问').click(timeout=15000)
            page.wait_for_function('document.querySelector("#app")?.__vue__?.$router',timeout=45000);go(3371656926)
        page.wait_for_function('document.querySelector(".detail-review")?.__vue__.shared.available',timeout=45000)
        page.get_by_role('button',name='AI 起草',exact=False).click()
        page.get_by_role('alert').filter(has_text='网易云暂未提供').wait_for(timeout=20000)
        check('missing-lyrics response explains the cause without claiming a model call','本次未调用 AI' in page.get_by_role('alert').inner_text())
        check('missing lyrics reveal supplemental text and listening notes together',page.get_by_label('这首歌的歌词',exact=False).is_visible() and page.get_by_label('这首歌的听感笔记',exact=False).is_visible())
        sample='テスト用の歌詞であり、この曲の本当の歌詞ではありません。\n明日の光を探して歩く。'
        page.get_by_label('这首歌的歌词',exact=False).fill(sample)
        page.get_by_role('button',name='AI 起草',exact=False).click();page.locator('.ai-preview').wait_for()
        page.get_by_role('button', name='保存到我的乐评', exact=True).click()
        check('supplemental text stays associated with the current recording',calls[-1]['songId']=='3371656926' and calls[-1]['supplementalLyrics']==sample)
        check('generated draft identifies supplemental text as its basis','补充歌词解读' in page.locator('.review-source').inner_text() and 'AI 乐评' in page.locator('.saved-review').inner_text())
        page.reload(wait_until='domcontentloaded');page.locator('.review-body').wait_for()
        check('saved draft retains supplemental attribution after reload','补充歌词解读' in page.locator('.review-source').inner_text())
        page.get_by_role('button',name='写评设置',exact=False).click();page.get_by_role('button',name='补充这首歌的歌词 +').click()
        for width,height in [(360,667),(390,844),(844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            check(f'supplemental inputs fit {width}x{height}',page.locator('.detail-scroll').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'))
        page.set_viewport_size({'width':390,'height':844});page.locator('.detail-scroll').evaluate('(e)=>e.scrollTop=e.scrollHeight')
        page.screenshot(path=str(out/('public-mobile.png' if site.startswith('https') else 'mobile.png')))
        go(1325905146)
        check('switching recordings clears supplemental text',page.locator('.detail-review').evaluate('(e)=>e.__vue__.supplementalLyrics')=='')
        check('no uncaught browser errors',not report['errors'])
    finally:
        (out/('public-checks.json' if site.startswith('https') else 'checks.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
        browser.close()
