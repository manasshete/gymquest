"""Exercise the real built landing page and APK download, without user data."""
import hashlib
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
release = json.loads((root / 'android/release.json').read_text())
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root / 'dist')))
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE', '/tmp/chromium'), args=['--no-sandbox','--disable-dev-shm-usage'])
        for width, scale in [(320, 100), (390, 100), (430, 125), (768, 100), (1280, 100)]:
            page = browser.new_page(viewport={'width': width, 'height': 900}, reduced_motion='reduce')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base + 'download/')
            expect(page.get_by_role('heading', name='Make every workout count.')).to_be_visible()
            expect(page.locator('#version')).to_have_text('APK v' + release['versionName'])
            page.evaluate('(scale)=>document.documentElement.style.fontSize = scale + "%"', scale)
            for image in page.locator('main img').all():
                image.scroll_into_view_if_needed()
                expect(image).to_be_visible()
                assert image.evaluate('e => e.complete && e.naturalWidth > 0'), 'missing screen preview'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (width, scale)
            question = page.locator('summary').filter(has_text='How do I update the Android app?')
            question.click()
            expect(question.locator('..')).to_have_attribute('open', '')
            question.click()
            page.locator('h1').scroll_into_view_if_needed()
            page.evaluate('window.scrollTo(0,0)')
            page.screenshot(path=f'/tmp/gq-landing-{width}.png', full_page=True)
            if width == 390:
                with page.expect_download() as download:
                    page.get_by_role('link', name='Download for Android').click()
                file = Path(download.value.path())
                assert file.read_bytes()[:2] == b'PK'
                assert hashlib.sha256(file.read_bytes()).hexdigest() == release['sha256']
                page.get_by_role('link', name='Try in browser').click()
                expect(page.locator('.focusHome')).to_be_visible()
            assert not errors, errors
            print('PASS', width, scale, flush=True)
            page.close()
        # Motion must be scroll-triggered and run once. Default content is
        # visible without JS, and reduced-motion users receive no animation.
        for width in (390, 1280):
            page = browser.new_page(viewport={'width': width, 'height': 850}, reduced_motion='no-preference')
            page.add_init_script("window.reveals=[];window.lastFeatureReveals=0;document.addEventListener('animationstart',e=>{window.reveals.push(e.animationName);if(e.target.matches('.feature:last-child'))window.lastFeatureReveals++})")
            page.goto(base+'download/')
            expect(page.locator('.hero-copy')).to_have_class('hero-copy motion-enter')
            feature = page.locator('.feature').last
            assert 'motion-enter' not in (feature.get_attribute('class') or '')
            feature.scroll_into_view_if_needed()
            expect(feature).to_have_class('feature motion-enter')
            page.wait_for_function("window.reveals.includes('landing-rise')")
            assert feature.evaluate("e=>getComputedStyle(e).animationName") == 'landing-rise'
            page.wait_for_function("getComputedStyle(document.querySelector('.feature:last-child')).opacity === '1'")
            page.locator('.hero-copy').scroll_into_view_if_needed()
            before = page.evaluate('window.lastFeatureReveals')
            assert before == 1
            feature.scroll_into_view_if_needed()
            page.wait_for_timeout(700)
            assert page.evaluate('window.lastFeatureReveals') == before
            assert feature.evaluate("e=>e.getAnimations().every(a=>a.playState==='finished')")
            page.emulate_media(reduced_motion='reduce')
            assert feature.evaluate("e=>getComputedStyle(e).animationName") == 'none'
            page.close()
        page = browser.new_page(viewport={'width':390,'height':850}, reduced_motion='reduce')
        page.goto(base+'download/')
        assert page.locator('.motion-enter').count() == 0
        assert page.locator('.feature').last.evaluate("e=>getComputedStyle(e).opacity") == '1'
        assert page.locator('body').evaluate("e=>getComputedStyle(e).backgroundColor") == 'rgb(247, 249, 244)'
        page.close()
        no_js = browser.new_context(java_script_enabled=False, viewport={'width':390,'height':850})
        page = no_js.new_page()
        page.goto(base+'download/')
        expect(page.get_by_role('link',name='Download for Android')).to_be_visible()
        expect(page.locator('.feature').last).to_be_visible()
        expect(page.locator('.faq-list')).to_be_visible()
        no_js.close()
        print('PASS scroll reveals, light palette, reduced motion, and no-JS fallback', flush=True)
        browser.close()
finally:
    server.shutdown()
