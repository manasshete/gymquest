"""Isolated production-host fixture; only mocked analytics transport is used."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
root = Path(__file__).resolve().parents[1] / 'dist'
host = 'https://gymquest-woad.vercel.app/'
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
    ctx = browser.new_context(viewport={'width':390,'height':850}, reduced_motion='reduce')
    requests = []
    def intercept(route):
        path = urlparse(route.request.url).path
        if path == '/_vercel/insights/script.js':
            requests.append(path)
            route.fulfill(content_type='application/javascript',body="const f=window.vaq[0][1];window.testView=f({type:'pageview',url:location.href});")
            return
        file = root / path.lstrip('/')
        if path.endswith('/'): file = file / 'index.html'
        if file.is_file(): route.fulfill(path=str(file))
        else: route.fulfill(status=404,body='not found')
    ctx.route(host+'**',intercept)
    page=ctx.new_page()
    page.goto(host+'download/?source=fixture#preview')
    page.wait_for_function("window.testView")
    assert page.evaluate('window.testView.url')==host+'download/'
    assert len(requests)==1
    page.locator('summary').filter(has_text='What about my data and privacy?').click()
    button=page.locator('#analytics-opt-out')
    expect(button).to_have_text('Anonymous analytics: on')
    button.click()
    page.wait_for_load_state()
    page.locator('summary').filter(has_text='What about my data and privacy?').click()
    expect(button).to_have_text('Anonymous analytics: off')
    assert len(requests)==1
    page.goto(host)
    assert len(requests)==1
    page.goto(host+'mobile.html')
    assert len(requests)==1
    print('PASS: canonical landing analytics, cross-route opt-out, offline mobile exclusion')
    ctx.close()
    browser.close()
