"""Browser interaction checks. Model responses are fixtures, never billed API calls."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

site = os.environ.get('FAZE_TEST_URL', 'http://127.0.0.1:3001')
out = Path('../artifacts/faze-music/reviews-matching'); out.mkdir(parents=True, exist_ok=True)
report = {'checks': [], 'errors': [], 'model_calls': 'browser fixtures; no real model token used'}

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(viewport={'width': 1440, 'height': 1050})
    page.on('pageerror', lambda error: report['errors'].append(str(error)))
    def check(name, ok):
        report['checks'].append({'name': name, 'ok': bool(ok)})
        print(name, bool(ok), flush=True)
        assert ok, name
    def go(song):
        page.evaluate('(id)=>document.querySelector("#app").__vue__.$router.push("/song/"+id)', str(song))
        page.wait_for_function('(id)=>document.querySelector(".song-detail")?.__vue__?.track?.id===id', arg=song, timeout=45000)
        page.locator('.detail-review').wait_for()
    def ready():
        page.wait_for_function('!document.querySelector(".song-detail").__vue__.metadataLoading && !document.querySelector(".song-detail").__vue__.lyricLoading', timeout=45000)
        page.wait_for_function('document.querySelector(".detail-cover").complete && document.querySelector(".detail-cover").naturalWidth>0', timeout=35000)
    def review(script):
        return page.evaluate('document.querySelector(".detail-review").__vue__.' + script)
    mode = {'value': 'ok'}
    pending = []
    captured = []
    def model_route(route):
        request = route.request; body = request.post_data_json if request.method == 'POST' else {}
        if request.url.endswith('/config'):
            route.fulfill(json={'shared': {'available': False, 'provider': 'sufe', 'model': '', 'protocol': 'chat'}}); return
        captured.append({'url': request.url, 'body': body, 'auth': request.headers.get('authorization'), 'cookie': request.headers.get('cookie')})
        if request.url.endswith('/prepare'):
            route.continue_(); return
        if request.url.endswith('/models'):
            route.fulfill(json={'data': [{'id': 'fixture-model'}, {'id': 'fixture-alt'}]}); return
        if mode['value'] == 'error':
            route.fulfill(status=429, json={'message': '模型服务限流，请稍后再试。'}); return
        if mode['value'] == 'slow':
            pending.append(route); return
        text = json.dumps({'title': '一句歌词留下的空隙', 'paragraphs': ['从这句歌词往下看，想说的话其实停在那个没有回答的地方，留着一点没说完的意思就挺好。']}, ensure_ascii=False)
        route.fulfill(json={'choices': [{'message': {'content': text}, 'finish_reason': 'stop'}]})
    page.route('**/api/faze/reviews/*', model_route)
    page.route('https://newapi.sufe.edu.cn/v1/**', model_route)
    try:
        page.goto(site + '/#/notes', wait_until='domcontentloaded', timeout=45000)
        page.wait_for_function('document.querySelector(".notes-page") || [...document.querySelectorAll("button")].some(b=>b.textContent.includes("确定访问"))', timeout=35000)
        if page.get_by_role('button', name='确定访问').count():
            page.get_by_role('button', name='确定访问').click(timeout=15000)
            page.wait_for_function('document.querySelector("#app")?.__vue__?.$router', timeout=45000)
            page.evaluate('document.querySelector("#app").__vue__.$router.push("/notes")')
        page.locator('.notes-page').wait_for(timeout=40000)
        page.wait_for_function('[...document.querySelectorAll(".note-card img")].slice(0,4).every(i=>i.complete&&i.naturalWidth>0)', timeout=35000)
        check('original collection exposes all 107 source fragments', page.locator('.note-card').count() == 107)
        page.get_by_role('button', name='专辑与待确认曲目 · 17', exact=True).click()
        check('all 17 contextual originals stay readable without guessed song links', page.locator('.note-card').count() == 17 and page.locator('.note-card[href*="/song/"]').count() == 0)
        page.get_by_role('searchbox', name='搜索原评').fill('R052')
        page.locator('.note-card').click()
        page.locator('.original-note').wait_for()
        check('secret base keeps full original and states four-version ambiguity', '我最喜欢的一个版本' in page.locator('.original-prose').inner_text() and '四版' in page.locator('.match-note').inner_text())
        page.reload(wait_until='domcontentloaded')
        page.locator('.original-note').wait_for()
        check('context original supports reload and links only to confirmed album', page.locator('a[href="#/album/2657088"]').count() == 1 and page.locator('.original-note a[href*="/song/"]').count() == 0)
        page.get_by_role('link', name='← 原评选集', exact=True).click()
        page.locator('.notes-page').wait_for()
        page.get_by_role('button', name='歌曲原评 · 90', exact=True).click()
        check('recording filter counts fragments independently from 89 recordings', page.locator('.note-card').count() == 90 and '89' in page.locator('.notes-count').inner_text())
        page.get_by_role('button', name='全部原评 · 107', exact=True).click()
        go(571330)
        page.locator('.review-passage').first.wait_for(timeout=45000)
        check('two LET IT OUT originals remain separately attributed', page.locator('.review-passage').count() == 2 and 'R038' in page.locator('.review-passage').first.inner_text() and 'R073' in page.locator('.review-passage').last.inner_text())
        page.evaluate('document.querySelector("#app").__vue__.$router.push("/notes")')
        page.locator('.notes-page').wait_for()
        page.screenshot(path=str(out / ('public-collection.png' if site.startswith('https') else 'collection-desktop.png')))
        page.get_by_role('searchbox', name='搜索原评').fill('two moons')
        check('collection search narrows to the actual song', page.locator('.note-card').count() == 1)
        page.get_by_role('link', name='阅读 two moons 的原评').click()
        page.locator('.review-body').wait_for(timeout=45000); ready()
        original = page.locator('.review-body').inner_text()
        check('original retains exact passage and attribution', '两颗同步绕行' in original and 'R089' in page.locator('.review-source').inner_text())
        page.locator('.detail-scroll').evaluate('(e)=>e.scrollTop=e.scrollHeight')
        page.screenshot(path=str(out / ('public-original.png' if site.startswith('https') else 'original-desktop.png')))
        page.get_by_role('button', name='编辑这篇', exact=True).click()
        page.get_by_label('这首歌的听后记', exact=True).fill('我更喜欢这首留出来的空隙。')
        page.get_by_role('button', name='保存听后记', exact=True).click()
        page.reload(wait_until='domcontentloaded'); page.locator('.review-body').wait_for(timeout=45000)
        check('editing persists under current song and retains original provenance', '我更喜欢' in page.locator('.review-body').inner_text() and '原评修改稿' in page.locator('.review-heading').inner_text())
        page.get_by_role('button', name='恢复原评', exact=True).click()
        check('restore recovers complete original', page.locator('.review-body').inner_text() == original)
        go(2025068889)
        check('sped-up version does not inherit original', page.locator('.review-pending').count() == 1)
        go(1325905146)
        page.get_by_role('button', name='按我的文风写评', exact=False).click()
        check('missing model credentials open helpful settings without a request', page.locator('.review-settings').is_visible() and len(captured) == 0)
        page.get_by_label('额度来源', exact=True).select_option('personal')
        page.get_by_label('API 令牌', exact=True).fill('fixture-key-not-real')
        page.get_by_role('button', name='读取可用模型', exact=True).click()
        page.get_by_role('status').filter(has_text='已读取 2').wait_for()
        page.get_by_label('模型名称', exact=True).fill('fixture-model')
        page.get_by_label('这首歌的听感笔记', exact=False).fill('只聊歌词里那个没得到回答的问题。')
        page.get_by_role('button', name='按我的文风写评', exact=False).click()
        page.locator('.review-body').wait_for(timeout=15000)
        check('draft is marked as AI and saved for current song', 'AI 草稿' in page.locator('.review-heading').inner_text() and '歌词与听感笔记' in page.locator('.review-source').inner_text())
        evidence = json.loads(captured[-1]['body']['messages'][1]['content'])['evidence']
        check('school key goes only to school and prompt uses current server evidence', captured[-1]['cookie'] is None and evidence['songId'] == '1325905146' and captured[-1]['auth'] == 'Bearer fixture-key-not-real' and captured[-2]['auth'] is None and captured[-2]['body']['songId'] == '1325905146')
        with page.expect_download() as download:
            page.get_by_role('button', name='导出这篇', exact=True).click()
        data = json.loads(Path(download.value.path()).read_text(encoding='utf-8'))
        check('export contains note and song without key', data['song']['id'] == '1325905146' and 'fixture-key' not in json.dumps(data))
        go(3337781969)
        check('changing songs never shows previous draft', page.locator('.review-pending').count() == 1 and not review('saved'))
        go(1325905146)
        check('returning restores cached draft without model call', '从这句歌词' in page.locator('.review-body').inner_text() and len(captured) == 3)
        page.reload(wait_until='domcontentloaded'); page.locator('.review-body').wait_for(timeout=45000)
        page.get_by_role('button', name='写评设置', exact=False).click()
        check('reload preserves draft, model and saved personal token', page.get_by_label('API 令牌', exact=True).input_value() == 'fixture-key-not-real' and page.get_by_label('模型名称', exact=True).input_value() == 'fixture-model')
        check('personal token persists only in dedicated browser credential storage', page.evaluate('JSON.parse(localStorage.getItem("faze.review-keys.v1")).sufe') == 'fixture-key-not-real' and 'fixture-key' not in page.evaluate('localStorage.getItem("faze.song-notes.v1")') and 'fixture-key' not in page.evaluate('JSON.stringify({...sessionStorage})'))
        mode['value'] = 'error'
        page.get_by_role('button', name='再按我的文风起草', exact=False).click()
        page.get_by_role('alert').filter(has_text='限流').wait_for()
        check('provider failure preserves previous draft and supports retry', '从这句歌词' in page.locator('.review-body').inner_text() and not review('generating'))
        mode['value'] = 'slow'
        page.get_by_role('button', name='再按我的文风起草', exact=False).click()
        page.get_by_role('button', name='停止生成', exact=True).wait_for()
        page.get_by_role('button', name='停止生成', exact=True).click()
        check('cancel keeps previous draft intact', not review('generating') and '从这句歌词' in page.locator('.review-body').inner_text())
        for route in pending:
            try: route.abort()
            except Exception: pass
        pending.clear()
        mode['value'] = 'slow'
        page.get_by_role('button', name='再按我的文风起草', exact=False).click()
        page.get_by_role('button', name='停止生成', exact=True).wait_for()
        go(3337781969)
        for route in pending:
            try: route.abort()
            except Exception: pass
        pending.clear()
        check('switching songs during generation cancels old response', page.locator('.review-pending').count() == 1 and not review('generating'))
        go(1325905146)
        page.get_by_role('button', name='写评设置', exact=False).click()
        mode['value'] = 'ok'
        for width, height in [(390,844), (360,667), (844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            check(f'review settings fit {width}x{height}', page.locator('.detail-scroll').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'))
        page.set_viewport_size({'width':390,'height':844})
        page.locator('.review-settings').scroll_into_view_if_needed()
        page.screenshot(path=str(out / ('public-settings-mobile.png' if site.startswith('https') else 'settings-mobile.png')))
        page.get_by_role('button', name='清除令牌', exact=True).click()
        check('clear token removes persisted credential', page.get_by_label('API 令牌', exact=True).input_value() == '' and 'fixture-key' not in page.evaluate('localStorage.getItem("faze.review-keys.v1")'))
        page.get_by_role('button', name='移除草稿', exact=True).click()
        check('draft removal returns to per-song empty state', page.locator('.review-pending').count() == 1)
        page.evaluate('document.querySelector("#app").__vue__.$router.push("/notes")')
        page.locator('.notes-page').wait_for()
        check('mobile collection fits viewport', page.locator('.notes-page').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'))
        page.screenshot(path=str(out / ('public-collection-mobile.png' if site.startswith('https') else 'collection-mobile.png')))
        page.evaluate('document.querySelector("#app").__vue__.$router.push("/notes/R052")')
        page.locator('.original-note').wait_for()
        for width, height in [(360,667), (390,844), (844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            check(f'context original fits {width}x{height}', page.locator('.original-note').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'))
        page.set_viewport_size({'width':390,'height':844})
        page.screenshot(path=str(out / ('public-context-mobile.png' if site.startswith('https') else 'context-mobile.png')), full_page=True)
        page.evaluate('document.querySelector("#app").__vue__.$router.push("/song/22719348")')
        page.locator('.album-notes').wait_for(timeout=45000)
        check('unresolved song context is discoverable without becoming current-song original', page.locator('.review-pending').count() == 1 and page.locator('.album-notes a[href="#/notes/R041"]').count() == 1)
        check('no uncaught browser errors', not report['errors'])
    except Exception as error:
        report['failure'] = str(error)
        page.screenshot(path=str(out/'review-failure.png'))
        raise
    finally:
        (out/('public-browser-checks.json' if site.startswith('https') else 'browser-checks.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        browser.close()
