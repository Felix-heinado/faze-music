"""Shared/personal UI checks use fixtures exclusively; no paid model calls."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, os

site = os.environ.get('FAZE_TEST_URL', 'http://127.0.0.1:3001')
out = Path('../artifacts/faze-music/review-defaults'); out.mkdir(parents=True, exist_ok=True)
report = {'checks': [], 'errors': [], 'modelCalls': 'fixtures only'}
with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(viewport={'width':1440,'height':1000})
    page = context.new_page(); page.on('pageerror', lambda e:report['errors'].append(str(e)))
    calls=[]
    def route(request):
        r=request.request
        if r.url.endswith('/config'):
            request.fulfill(json={'shared':{'available':True,'provider':'sufe','model':'owner-fixture-model','protocol':'chat'}}); return
        data=r.post_data_json; calls.append({'url':r.url,'body':data,'auth':r.headers.get('authorization')})
        request.fulfill(json={'review':{'songId':str(data['songId']),'kind':'draft','generated':True,'provider':'sufe','model':'owner-fixture-model','basis':'歌词解读','title':'','paragraphs':['默认额度生成的测试草稿。']}})
    page.route('**/api/faze/reviews/*',route)
    def check(name,value):
        report['checks'].append({'name':name,'ok':bool(value)}); print(name,bool(value),flush=True); assert value,name
    def go(path):
        page.evaluate('(path)=>document.querySelector("#app").__vue__.$router.push(path)',path)
    try:
        page.goto(site+'/#/settings',wait_until='domcontentloaded')
        page.wait_for_function('document.querySelector(".settings-page") || [...document.querySelectorAll("button")].some(b=>b.textContent.includes("确定访问"))',timeout=45000)
        if page.get_by_role('button',name='确定访问').count():
            page.get_by_role('button',name='确定访问').click(timeout=15000)
            page.wait_for_function('document.querySelector("#app")?.__vue__?.$router',timeout=45000);go('/settings')
        page.get_by_role('region', name='AI 写评设置').wait_for()
        check('new visitors use shared defaults without entering a token',page.get_by_label('额度来源',exact=True).input_value()=='shared' and page.get_by_label('API 令牌',exact=True).count()==0)
        go('/song/1325905146');page.locator('.detail-review').wait_for()
        page.wait_for_function('document.querySelector(".detail-review").__vue__.shared.available')
        page.get_by_role('button',name='AI 起草',exact=False).click();page.locator('.review-body').wait_for()
        check('shared generation uses same-origin service without browser credential',len(calls)==1 and calls[0]['body'].get('credentialMode')=='shared' and calls[0]['auth'] is None)
        go('/settings');page.get_by_role('region', name='AI 写评设置').wait_for()
        page.get_by_label('额度来源',exact=True).select_option('personal')
        page.get_by_label('模型服务',exact=True).select_option('openai')
        page.get_by_label('API 令牌',exact=True).fill('fixture-openai-token')
        page.get_by_label('模型名称',exact=True).fill('personal-fixture-model')
        page.get_by_role('button',name='保存设置',exact=True).click()
        page.reload(wait_until='domcontentloaded');page.get_by_role('region', name='AI 写评设置').wait_for()
        check('personal choice, model and token survive reload',page.get_by_label('额度来源',exact=True).input_value()=='personal' and page.get_by_label('API 令牌',exact=True).input_value()=='fixture-openai-token' and page.get_by_label('模型名称',exact=True).input_value()=='personal-fixture-model')
        go('/song/3337781969');page.locator('.detail-review').wait_for();page.get_by_role('button',name='写评设置',exact=False).click()
        check('personal settings apply on every song',page.get_by_label('API 令牌',exact=True).input_value()=='fixture-openai-token' and page.get_by_label('模型服务',exact=True).input_value()=='openai')
        page.get_by_role('button',name='AI 起草',exact=False).click();page.locator('.review-body').wait_for()
        check('personal override sends only that visitor token',calls[-1]['auth']=='Bearer fixture-openai-token' and calls[-1]['body']['model']=='personal-fixture-model')
        go('/settings');page.get_by_role('region', name='AI 写评设置').wait_for()
        page.get_by_label('模型服务',exact=True).select_option('sufe');page.get_by_label('API 令牌',exact=True).fill('fixture-sufe-token');page.get_by_label('模型名称',exact=True).fill('sufe-model');page.get_by_role('button',name='保存设置',exact=True).click()
        page.get_by_label('模型服务',exact=True).select_option('openai')
        check('provider changes restore only their own saved token',page.get_by_label('API 令牌',exact=True).input_value()=='fixture-openai-token')
        page.get_by_role('button',name='清除令牌',exact=True).click()
        check('clear deletes only selected provider credential','openai' not in json.loads(page.evaluate('localStorage.getItem("faze.review-keys.v1")')) and json.loads(page.evaluate('localStorage.getItem("faze.review-keys.v1")'))['sufe']=='fixture-sufe-token')
        page.get_by_label('接口类型',exact=True).select_option('responses')
        page.get_by_label('模型服务',exact=True).select_option('deepseek')
        check('DeepSeek official uses only Chat Completions',page.get_by_label('接口类型',exact=True).input_value()=='chat' and page.get_by_label('接口类型',exact=True).is_disabled())
        page.get_by_label('API 令牌',exact=True).fill('fixture-deepseek-token');page.get_by_label('模型名称',exact=True).fill('deepseek-flash');page.get_by_role('button',name='保存设置',exact=True).click()
        page.reload(wait_until='domcontentloaded');page.get_by_role('region', name='AI 写评设置').wait_for()
        check('DeepSeek official token and model survive reload independently',page.get_by_label('模型服务',exact=True).input_value()=='deepseek' and page.get_by_label('API 令牌',exact=True).input_value()=='fixture-deepseek-token' and page.get_by_label('模型名称',exact=True).input_value()=='deepseek-flash' and json.loads(page.evaluate('localStorage.getItem("faze.review-keys.v1")'))['sufe']=='fixture-sufe-token')
        page.get_by_role('button',name='恢复默认额度',exact=True).click();page.reload(wait_until='domcontentloaded');page.get_by_role('region', name='AI 写评设置').wait_for()
        check('restore defaults persists for next visit',page.get_by_label('额度来源',exact=True).input_value()=='shared')
        for width,height in [(360,667),(390,844),(844,390)]:
            page.set_viewport_size({'width':width,'height':height})
            check(f'global AI settings fit {width}x{height}',page.locator('.settings-page').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1'))
        page.set_viewport_size({'width':390,'height':844});page.screenshot(path=str(out/('public-settings.png' if site.startswith('https') else 'settings.png')),full_page=True)
        fresh=browser.new_context();other=fresh.new_page();other.route('**/api/faze/reviews/*',route);other.goto(site+'/#/settings',wait_until='domcontentloaded')
        other.wait_for_function('document.querySelector(".settings-page") || [...document.querySelectorAll("button")].some(b=>b.textContent.includes("确定访问"))',timeout=45000)
        if other.get_by_role('button',name='确定访问').count():
            other.get_by_role('button',name='确定访问').click(timeout=15000);other.wait_for_function('document.querySelector("#app")?.__vue__?.$router',timeout=45000);other.evaluate('document.querySelector("#app").__vue__.$router.push("/settings")')
        other.get_by_role('region', name='AI 写评设置').wait_for()
        check('another visitor stays on shared default with no personal token',other.get_by_label('额度来源',exact=True).input_value()=='shared' and other.evaluate('localStorage.getItem("faze.review-keys.v1")') is None)
        fresh.close();check('no browser script errors',not report['errors'])
    finally:
        (out/('public-checks.json' if site.startswith('https') else 'checks.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8');browser.close()
