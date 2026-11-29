from pathlib import Path
import os
import base64
import json
import time
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
SHOTS = ROOT / 'screenshots'
SHOTS.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get('NEXA_BASE_URL', 'http://127.0.0.1:3080')
results = {'screenshots': [], 'actions': [], 'errors': []}

def capture(page, name):
    path = SHOTS / f'{name}.png'
    page.screenshot(path=str(path), full_page=False)
    results['screenshots'].append(str(path.relative_to(ROOT)))

def action(name):
    results['actions'].append(name)

def safe_click(locator, label):
    locator.click(timeout=6000)
    action(label)
    time.sleep(0.3)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-dev-shm-usage'])
    context = browser.new_context(viewport={'width': 1440, 'height': 960}, device_scale_factor=1)
    page = context.new_page()
    page_errors = []
    page.on('pageerror', lambda exc: page_errors.append(str(exc)))
    page.on('console', lambda msg: page_errors.append(f'console:{msg.text}') if msg.type == 'error' else None)
    response = page.goto(BASE, wait_until='networkidle', timeout=30000)
    assert response and response.ok, f'App did not load: {response.status if response else None}'
    page.get_by_test_id('setup-wizard').wait_for(timeout=15000)
    wizard = page.get_by_test_id('setup-wizard')
    capture(page, '01-onboarding-welcome')
    next_btn = wizard.get_by_role('button', name='Next')
    safe_click(next_btn, 'Onboarding: Next from welcome')
    capture(page, '02-onboarding-language')
    safe_click(wizard.get_by_role('button', name='العربية (RTL)'), 'Onboarding: switch language to Arabic')
    capture(page, '02b-onboarding-language-ar')
    safe_click(wizard.get_by_role('button', name='English (LTR)'), 'Onboarding: restore English')
    safe_click(next_btn, 'Onboarding: Next to AI mode')
    capture(page, '03-onboarding-ai-mode')
    safe_click(wizard.get_by_role('button', name='Online'), 'Onboarding: choose Online AI mode')
    safe_click(next_btn, 'Onboarding: Next to connection test')
    capture(page, '04-onboarding-provider')
    safe_click(wizard.get_by_role('button', name='Test connection'), 'Onboarding: test default provider without credentials')
    page.wait_for_timeout(800)
    capture(page, '04b-onboarding-provider-test-result')
    safe_click(next_btn, 'Onboarding: Next to companion selection')
    capture(page, '05-onboarding-companion')
    avatar = wizard.get_by_role('button', name='Aegis Owl')
    if avatar.count():
        safe_click(avatar, 'Onboarding: select Aegis Owl')
    safe_click(next_btn, 'Onboarding: Next to finish')
    capture(page, '06-onboarding-finish')
    safe_click(wizard.get_by_role('button', name='Finish'), 'Onboarding: Finish and enter dashboard')
    page.get_by_test_id('setup-wizard').wait_for(state='detached', timeout=8000)
    page.wait_for_timeout(1000)
    capture(page, '07-dashboard')

    nav = page.get_by_role('navigation', name='Desktop tray actions')
    nav_buttons = [b.inner_text().strip() for b in nav.get_by_role('button').all()]
    assert any('Settings' in text for text in nav_buttons), f'Settings action missing: {nav_buttons}'
    safe_click(nav.get_by_role('button', name='Settings'), 'Dashboard: open settings')
    settings = page.get_by_test_id('settings-window')
    settings.wait_for()
    capture(page, '08-settings-general')

    checkboxes = settings.locator('input[type=checkbox]')
    # Toggle common reversible settings twice to test their update paths without changing the final value.
    for idx, label in enumerate(['startup preference', 'floating companion visibility', 'notifications enabled']):
        if idx < checkboxes.count():
            box = checkboxes.nth(idx)
            before = box.is_checked()
            box.click(force=True)
            page.wait_for_timeout(150)
            box.click(force=True)
            page.wait_for_timeout(150)
            action(f'Settings General: toggle and restore {label} (initial={before})')
    general_selects = settings.locator('select')
    if general_selects.count() >= 2:
        language = general_selects.nth(0)
        original_lang = language.input_value()
        language.select_option('ar')
        page.wait_for_timeout(250)
        capture(page, '08b-settings-general-arabic')
        language.select_option(original_lang)
        general_selects.nth(1).select_option('light')
        page.wait_for_timeout(250)
        general_selects.nth(1).select_option('dark')
        action('Settings General: switch Arabic/English and dark/light themes')

    safe_click(settings.get_by_role('button', name='Appearance'), 'Settings: open Appearance tab')
    capture(page, '09-settings-appearance')
    name_input = settings.locator('input[type=text]').first
    original_name = name_input.input_value()
    name_input.fill('NEXA Test')
    page.wait_for_timeout(180)
    name_input.fill(original_name)
    owl = settings.get_by_role('button', name='Aegis Owl')
    if owl.count():
        safe_click(owl, 'Settings Appearance: select avatar')
    selects = settings.locator('select')
    mode_select = selects.first
    mode_select.select_option('3d')
    page.wait_for_timeout(200)
    mode_select.select_option('2d')
    action('Settings Appearance: change avatar mode 2D/3D and restore')
    ranges = settings.locator('input[type=range]')
    for idx in range(min(ranges.count(), 2)):
        slider = ranges.nth(idx)
        value = slider.input_value()
        slider.fill('120' if idx == 0 else '0.8')
        page.wait_for_timeout(100)
        slider.fill(value)
    action('Settings Appearance: exercise and restore character size and opacity sliders')
    reset = settings.get_by_role('button', name='Reset position')
    if reset.count():
        safe_click(reset, 'Settings Appearance: reset companion position')
    # Upload a tiny valid image through the custom avatar picker.
    tiny_png = ROOT / 'tiny-test-avatar.png'
    tiny_png.write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK9sAAAAASUVORK5CYII='))
    upload = settings.get_by_role('button', name='Upload custom')
    if upload.count():
        with page.expect_file_chooser() as chooser_info:
            upload.click()
        chooser_info.value.set_files(str(tiny_png))
        page.wait_for_timeout(800)
        action('Settings Appearance: upload local test avatar image')
    capture(page, '09b-settings-appearance-custom-avatar')

    safe_click(settings.get_by_role('button', name='AI', exact=True), 'Settings: open AI tab')
    ai_panel = settings
    capture(page, '10-settings-ai-gemini')
    ai_selects = ai_panel.locator('select')
    # AI mode is first; provider is second.
    ai_selects.nth(1).select_option('codecraft-api')
    page.wait_for_timeout(350)
    capture(page, '10b-settings-ai-codecraft')
    model_input = ai_panel.locator('input[type=text]').last
    model_input.fill('claude-opus-4.8')
    # This environment has no real API key. The control must return a clear failure rather than claim success.
    test_button = ai_panel.get_by_role('button', name='Test connection')
    safe_click(test_button, 'Settings AI: test CodeCraft connection without a key')
    page.wait_for_timeout(1000)
    capture(page, '10c-settings-ai-codecraft-test')
    assert 'CodeCraft' in ai_panel.inner_text() or 'configured' in ai_panel.inner_text().lower(), 'Expected a CodeCraft missing-key status.'
    ai_selects.nth(1).select_option('gemini-cloud')
    page.wait_for_timeout(200)
    capture(page, '10d-settings-ai-gemini-selected')

    safe_click(settings.get_by_role('button', name='Privacy'), 'Settings: open Privacy tab')
    capture(page, '11-settings-privacy')
    privacy_checks = settings.locator('input[type=checkbox]')
    for idx in range(min(privacy_checks.count(), 4)):
        box = privacy_checks.nth(idx)
        value = box.is_checked()
        box.click(force=True)
        page.wait_for_timeout(100)
        box.click(force=True)
        page.wait_for_timeout(100)
    action('Settings Privacy: toggle and restore privacy, image, diagnostics, mic and voice controls')
    safe_click(settings.get_by_role('button', name='Close'), 'Settings: close settings window')
    page.wait_for_timeout(300)

    safe_click(nav.get_by_role('button', name='Open assistant'), 'Dashboard: open chat')
    chat = page.get_by_test_id('chat-window')
    chat.wait_for()
    capture(page, '12-chat-window')
    deep = chat.get_by_role('button', name='Deep thinking')
    if deep.count():
        deep.click(); page.wait_for_timeout(120); deep.click(); action('Chat: toggle and restore deep thinking')
    voice = chat.get_by_role('button', name='Voice input')
    if voice.count() and voice.is_enabled():
        safe_click(voice, 'Chat: try voice input without microphone permission')
    message_box = chat.get_by_role('textbox')
    message_box.fill('Hello from the UI smoke test')
    send = chat.get_by_role('button', name='Send')
    safe_click(send, 'Chat: send test message (no provider key expected)')
    page.wait_for_timeout(1500)
    capture(page, '12b-chat-provider-error')
    # Exercise image attachment and its remove button using a temporary local image.
    attach = chat.get_by_role('button', name='Attach image')
    if attach.count():
        with page.expect_file_chooser() as chooser_info:
            attach.click()
        chooser_info.value.set_files(str(tiny_png))
        page.wait_for_timeout(300)
        capture(page, '12c-chat-image-attachment')
        clear_attachment = chat.get_by_role('button', name='Clear attachment')
        if clear_attachment.count():
            safe_click(clear_attachment, 'Chat: clear image attachment')
    safe_click(chat.get_by_role('button', name='Close'), 'Chat: close')
    page.wait_for_timeout(250)

    safe_click(nav.get_by_role('button', name='Check computer'), 'Dashboard: run real system health check')
    page.wait_for_timeout(1300)
    healthy_dialog = page.get_by_test_id('problem-details-window')
    if healthy_dialog.count():
        capture(page, '13-diagnostics-real-check')
        safe_click(healthy_dialog.get_by_role('button', name='Close'), 'Diagnostics: close real check details')

    scenario = nav.locator('#sim-scenario-select')
    scenario.select_option('high_ram')
    action('Dashboard: run simulated high-RAM check')
    page.wait_for_timeout(1200)
    toast = page.get_by_test_id('health-notification-toast')
    if toast.count():
        capture(page, '14-health-notification')
        view = toast.get_by_role('button', name='View details')
        if view.count():
            safe_click(view, 'Notification: view diagnostic details')
            details = page.get_by_test_id('problem-details-window')
            details.wait_for(timeout=5000)
            capture(page, '15-diagnostic-issue')
            show_repair = details.get_by_role('button', name='Show suggested repair')
            if show_repair.count():
                safe_click(show_repair, 'Diagnostics: show suggested repair panel')
                capture(page, '15b-diagnostic-repair-panel')
                cancel = details.get_by_role('button', name='Cancel repair')
                if cancel.count():
                    safe_click(cancel, 'Diagnostics: cancel proposed repair without executing it')
            safe_click(details.get_by_role('button', name='Close'), 'Diagnostics: close issue details')
        elif toast.get_by_role('button').count():
            safe_click(toast.get_by_role('button').last, 'Notification: dismiss')
    else:
        # A full-page smoke capture still records the scenario result when a notification was suppressed.
        capture(page, '14-dashboard-after-simulated-check')

    # Exercise the companion's right-click menu and reversible menu actions.
    companion = page.get_by_test_id('floating-companion-button')
    if companion.count():
        companion.click(button='right')
        menu = page.get_by_test_id('companion-context-menu')
        if menu.count():
            capture(page, '16-companion-context-menu')
            item = menu.get_by_role('menuitem', name='Settings')
            if item.count():
                safe_click(item, 'Companion menu: open settings')
                settings = page.get_by_test_id('settings-window')
                if settings.count():
                    safe_click(settings.get_by_role('button', name='Close'), 'Settings: close from companion menu')
        capture(page, '17-final-dashboard')

    results['errors'] = page_errors
    browser.close()

(ROOT / 'ui-smoke-results.json').write_text(json.dumps(results, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({'screenshots': results['screenshots'], 'action_count': len(results['actions']), 'actions': results['actions'], 'errors': results['errors']}, indent=2, ensure_ascii=False))
