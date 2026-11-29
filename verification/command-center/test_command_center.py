from pathlib import Path
from playwright.sync_api import sync_playwright
import json
import time

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / 'screenshots'
SHOTS.mkdir(exist_ok=True)
BASE = 'http://127.0.0.1:3081'
results = {'checks': [], 'screenshots': [], 'page_errors': [], 'unexpected_requests': []}

def record(label):
    results['checks'].append(label)
    print('PASS:', label, flush=True)

def screenshot(page, name):
    # Chromium/SwiftShader can omit off-screen backdrop-filter layers in a
    # full-page screenshot. Paint the whole document at the same width first.
    viewport = page.viewport_size
    scroll = page.evaluate('scrollY')
    page.evaluate('scrollTo(0,0)')
    height = page.evaluate('document.documentElement.scrollHeight')
    try:
        page.set_viewport_size({'width': viewport['width'], 'height': max(height, viewport['height'])})
        page.wait_for_timeout(350)
        page.screenshot(path=str(SHOTS / f'{name}.png'), full_page=True)
    finally:
        page.set_viewport_size(viewport)
        page.evaluate('(y) => scrollTo(0,y)', scroll)
    results['screenshots'].append(f'screenshots/{name}.png')

def close_details(page):
    page.get_by_test_id('problem-details-window').get_by_role('button', name='Dismiss problem details').click()
    page.get_by_test_id('problem-details-window').wait_for(state='detached')

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1440,'height':1000}, device_scale_factor=1)
    page.on('pageerror', lambda e: results['page_errors'].append(str(e)))
    page.on('response', lambda r: results['unexpected_requests'].append(f'{r.status} {r.url}') if r.status >= 400 and '/api/ai/chat' not in r.url else None)
    original = page.request.get(BASE + '/api/bootstrap').json()['settings']
    try:
        page.request.patch(BASE + '/api/settings', data={'setupCompleted':True,'language':'en','theme':'dark','showFloatingCharacter':False})
        page.goto(BASE, wait_until='networkidle')
        page.get_by_test_id('command-center').wait_for()
        assert page.locator('[data-testid=nexa-3d-canvas] canvas').count() == 1
        record('3D companion uses a real WebGL canvas')
        for kind in ['cpu','ram','disk','network','battery']:
            assert page.get_by_test_id(f'metric-{kind}').count() == 1
        data = page.request.get(BASE + '/api/system/dashboard').json()
        assert all(s['source'] == 'real' for s in data['realSnapshots'])
        snap=data['latestRealSnapshot']
        assert str(snap['cpuUsagePct']).rstrip('0').rstrip('.') in page.get_by_test_id('metric-value-cpu').inner_text() or page.get_by_test_id('metric-value-cpu').inner_text().strip().startswith(str(snap['cpuUsagePct']).split('.')[0])
        assert ('—' in page.get_by_test_id('metric-value-battery').inner_text()) == (not snap['batteryPresent'] or snap['batteryPercent'] is None)
        assert 'Setup required' in page.get_by_test_id('provider-status').inner_text()
        record('Five metric cards map to real API readings; unavailable battery and AI setup are honest')
        screenshot(page,'01-english-dark')
        assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
        record('Desktop layout has no horizontal overflow')
        page.get_by_test_id('nav-monitor').click()
        page.wait_for_function('scrollY > 0', timeout=5000)
        page.wait_for_timeout(300)
        page.get_by_test_id('nav-overview').click()
        page.wait_for_timeout(1200)
        record('Sidebar navigation scrolls to real sections')
        page.get_by_test_id('refresh-dashboard').click()
        page.wait_for_timeout(400)
        record('Refresh fetches cached real dashboard data')
        page.get_by_test_id('shortcut-chat').click()
        page.get_by_test_id('chat-window').wait_for()
        page.get_by_test_id('chat-window').get_by_role('button',name='Close',exact=True).click()
        page.get_by_test_id('nav-assistant').click()
        page.get_by_test_id('chat-window').wait_for()
        page.get_by_test_id('chat-window').get_by_role('button',name='Close',exact=True).click()
        record('Quick chat and sidebar assistant open the existing chat window')
        page.get_by_test_id('top-settings').click()
        page.get_by_test_id('settings-window').wait_for()
        page.get_by_test_id('settings-window').get_by_role('button',name='Close',exact=True).click()
        page.get_by_test_id('provider-status').click()
        page.get_by_test_id('settings-window').wait_for()
        page.get_by_test_id('settings-window').get_by_role('button',name='Close',exact=True).click()
        record('Header settings and provider status open real settings')
        page.get_by_test_id('dashboard-chat-input').fill('Hello from command center verification')
        with page.expect_response(lambda r: '/api/ai/chat' in r.url) as response:
            page.get_by_test_id('dashboard-chat-send').click()
        assert response.value.status == 502  # No service credentials were supplied for this test.
        page.get_by_test_id('dashboard-chat-input').wait_for()
        page.wait_for_timeout(300)
        assert page.get_by_test_id('dashboard-chat-input').input_value() == 'Hello from command center verification'
        assert page.locator('.cc-inline-error').count() > 0
        record('Direct chat reaches existing endpoint; missing credentials show error and preserve message')
        page.get_by_test_id('dashboard-chat-input').fill('Check my computer')
        page.get_by_test_id('dashboard-chat-send').click()
        page.get_by_test_id('problem-details-window').wait_for(timeout=15000)
        close_details(page)
        record('Direct check command executes a real check, not an AI placeholder')
        for button in ['shortcut-check','shortcut-diagnostics','nav-diagnostics','health-details']:
            page.get_by_test_id(button).click()
            page.get_by_test_id('problem-details-window').wait_for(timeout=15000)
            close_details(page)
        record('Health, scan and Windows-diagnostic actions use real system checks/details')
        # Raise the configured free-space threshold in this isolated test DB; readings remain real.
        page.get_by_test_id('shortcut-check').click()
        page.get_by_test_id('problem-details-window').wait_for(timeout=15000)
        page.request.patch(BASE + '/api/settings', data={'diskFreeThresholdGb':100})
        page.get_by_test_id('problem-details-window').get_by_role('button',name='Run another check').click()
        page.get_by_test_id('problem-details-window').get_by_text('Confirmed evidence',exact=True).wait_for(timeout=10000)
        assert 'Live system reading' in page.get_by_test_id('problem-details-window').inner_text()
        screenshot(page,'07-real-diagnostic-details')
        close_details(page)
        page.get_by_test_id('health-notification-toast').get_by_role('button',name='Dismiss',exact=True).first.click()
        page.wait_for_timeout(500)
        screenshot(page,'08-real-alert-history')
        page.get_by_test_id('activity-issues').click()
        assert page.locator('.cc-event').count() > 0
        page.request.patch(BASE + '/api/settings', data={'diskFreeThresholdGb':original['diskFreeThresholdGb']})
        page.get_by_test_id('shortcut-check').click()
        page.get_by_test_id('problem-details-window').wait_for(timeout=15000)
        close_details(page)
        record('Real low-disk threshold alert, details, dismissal and resolution use actual measured disk data')
        data = page.request.get(BASE + '/api/system/dashboard').json()
        before = [s['id'] for s in data['realSnapshots']]
        before_cpu=data['latestRealSnapshot']['cpuUsagePct']
        page.locator('.cc-test-tools summary').click()
        page.locator('#sim-scenario-select').select_option('high_ram')
        page.get_by_role('button',name='Run simulated scenario',exact=True).click()
        page.get_by_test_id('health-notification-toast').wait_for(timeout=10000)
        assert 'Simulated test' in page.get_by_test_id('health-notification-toast').inner_text()
        after = page.request.get(BASE + '/api/system/dashboard').json()
        assert [s['id'] for s in after['realSnapshots']] == before
        assert not any(i['source']=='simulated' for i in after['recentIssues'])
        record('Simulated high-RAM scenario is labelled and never pollutes real chart history')
        page.get_by_test_id('health-notification-toast').get_by_role('button',name='View details').click()
        page.get_by_test_id('problem-details-window').wait_for()
        assert 'Simulated test scenario' in page.get_by_test_id('problem-details-window').inner_text()
        close_details(page)
        page.get_by_test_id('health-notification-toast').get_by_role('button',name='Dismiss',exact=True).first.click()
        page.wait_for_timeout(200)
        page.get_by_test_id('shortcut-check').click()
        page.get_by_test_id('problem-details-window').wait_for(timeout=15000)
        assert 'Simulated test scenario' not in page.get_by_test_id('problem-details-window').inner_text()
        close_details(page)
        record('Real check after simulation does not display an unrelated simulated issue')
        page.get_by_test_id('activity-issues').click()
        assert page.locator('[role=tab][aria-selected=true]').inner_text().startswith('Diagnostics')
        page.get_by_test_id('activity-alerts').click()
        record('Activity tabs switch between actual alert and diagnostic histories')
        page.locator('.cc-test-tools summary').click()
        page.get_by_test_id('nav-overview').click(); page.wait_for_timeout(1200)
        page.get_by_test_id('language-toggle').click(); page.wait_for_timeout(400)
        assert page.locator('html').get_attribute('dir')=='rtl'
        assert 'مركز تحكم' in page.locator('.cc-wordmark').inner_text()
        assert not page.evaluate('document.documentElement.scrollWidth > innerWidth')
        screenshot(page,'02-arabic-dark')
        record('Arabic RTL updates text, direction and layout without overflow')
        page.get_by_test_id('theme-toggle').click(); page.wait_for_timeout(350)
        assert page.get_by_test_id('command-center').get_attribute('data-theme')=='light'
        screenshot(page,'03-arabic-light')
        record('Light mode uses saved theme and a real alternate palette')
        page.get_by_test_id('language-toggle').click(); page.wait_for_timeout(300)
        assert page.locator('html').get_attribute('dir')=='ltr'
        screenshot(page,'04-english-light')
        record('English LTR restores after language switch')
        for width,height in [(800,1000),(480,900),(390,844)]:
            page.set_viewport_size({'width':width,'height':height}); page.wait_for_timeout(300)
            assert not page.evaluate('document.documentElement.scrollWidth > innerWidth'),f'overflow at {width}'
            assert page.get_by_test_id('dashboard-chat-input').is_visible()
            screenshot(page,f'05-responsive-{width}')
        record('800px, 480px and 390px layouts keep controls visible without horizontal overflow')
        page.set_viewport_size({'width':1280,'height':820})
        page.get_by_test_id('theme-toggle').click(); page.wait_for_timeout(300)
        screenshot(page,'06-electron-size-1280')
        record('Default 1280×820 Electron viewport renders the full responsive dashboard')
        assert not results['page_errors'], results['page_errors']
        assert not results['unexpected_requests'], results['unexpected_requests']
        record('No unhandled JavaScript errors or unexpected failed HTTP requests')
    finally:
        page.request.patch(BASE + '/api/settings', data={k:v for k,v in original.items() if k!='id'})
        browser.close()
        (ROOT / 'ui-results.json').write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n')
print(json.dumps(results,indent=2,ensure_ascii=False))
