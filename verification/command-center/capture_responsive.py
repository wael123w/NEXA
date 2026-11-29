"""Repaint full-page screenshots; never mock readings or run system repairs."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json

ROOT = Path(__file__).resolve().parent
BASE = 'http://127.0.0.1:3081'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':800,'height':1000})
    original = page.request.get(BASE + '/api/bootstrap').json()['settings']
    try:
        page.request.patch(BASE + '/api/settings', data={'setupCompleted':True,'language':'en','theme':'light','showFloatingCharacter':False})
        page.goto(BASE, wait_until='networkidle')
        for width, height in [(800,1000),(480,900),(390,844)]:
            page.set_viewport_size({'width':width,'height':height})
            page.evaluate('scrollTo(0,0)')
            page.wait_for_timeout(400)
            assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
            for kind in ['cpu','ram','disk','network','battery']:
                page.get_by_test_id('metric-' + kind).scroll_into_view_if_needed()
                assert page.get_by_test_id('metric-value-' + kind).is_visible()
            if width == 390:
                page.get_by_test_id('metric-cpu').scroll_into_view_if_needed()
                page.screenshot(path=str(ROOT / 'screenshots/09-responsive-metrics-viewport.png'))
            page.evaluate('scrollTo(0,0)')
            full_height = page.evaluate('document.documentElement.scrollHeight')
            page.set_viewport_size({'width':width,'height':full_height})
            page.wait_for_timeout(500)
            page.screenshot(path=str(ROOT / f'screenshots/05-responsive-{width}.png'),full_page=True)
            print('PASS: all five real metric cards remain readable at', width, flush=True)
        data = json.loads((ROOT / 'ui-results.json').read_text())
        extra = 'screenshots/09-responsive-metrics-viewport.png'
        if extra not in data['screenshots']:
            data['screenshots'].append(extra)
        data['screenshot_render_note'] = 'Responsive full-page screenshots repainted with expanded height to avoid Chromium/SwiftShader off-screen backdrop-filter capture artifacts. Each metric was separately verified inside the original viewport.'
        (ROOT / 'ui-results.json').write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')
    finally:
        page.request.patch(BASE + '/api/settings',data={k:v for k,v in original.items() if k!='id'})
        browser.close()
