"""Validate the new dark theme and unchanged light override using built guest screens."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width,initial,path in [(320,'light',''),(430,'dark','mobile.html')]:
   page=browser.new_page(viewport={'width':width,'height':850},color_scheme=initial,reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+path+'#profile/preferences')
   panel=page.get_by_role('region',name='Appearance and workout preferences')
   expect(panel).to_be_visible()
   expected={'light':'rgb(241, 244, 239)','dark':'rgb(16, 17, 20)'}
   assert page.locator('body').evaluate('(e)=>getComputedStyle(e).backgroundColor')==expected[initial]
   panel.get_by_role('button',name='Dark',exact=True).click()
   expect(page.locator('html')).to_have_attribute('data-theme','dark')
   assert page.locator('body').evaluate('(e)=>getComputedStyle(e).backgroundColor')==expected['dark']
   assert page.locator('.preferencesPanel').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(27, 29, 35)'
   assert page.locator('meta[name=theme-color]').evaluate_all("(els)=>els.every(e=>e.content==='#101114')")
   page.reload()
   expect(page.locator('html')).to_have_attribute('data-theme','dark')
   page.get_by_role('link',name='Home',exact=True).click()
   expect(page.locator('.focusHome')).to_be_visible()
   page.screenshot(path=f'/tmp/gq-midnight-{width}-home.png')
   page.get_by_role('link',name='Workouts',exact=True).click()
   expect(page.locator('.routineManager')).to_be_visible()
   page.screenshot(path=f'/tmp/gq-midnight-{width}-workouts.png')
   page.locator('.routineOpen').first.click()
   page.get_by_role('button',name='Begin Workout').click()
   dlg=page.get_by_role('dialog')
   expect(dlg.locator('.trackingMove')).to_have_count(1)
   assert dlg.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   dlg.get_by_role('button',name='Close').click()
   page.get_by_role('link',name='Profile',exact=True).click()
   page.get_by_role('link',name='Preferences',exact=False).click()
   panel.get_by_role('button',name='Light',exact=True).click()
   expect(page.locator('html')).to_have_attribute('data-theme','light')
   assert page.locator('body').evaluate('(e)=>getComputedStyle(e).backgroundColor')==expected['light']
   assert page.locator('.preferencesPanel').evaluate('(e)=>getComputedStyle(e).backgroundColor')=='rgb(255, 255, 255)'
   assert page.locator('meta[name=theme-color]').evaluate_all("(els)=>els.every(e=>e.content==='#f1f4ef')")
   panel.get_by_role('button',name='System',exact=True).click()
   expect(page.locator('html')).not_to_have_attribute('data-theme')
   assert page.locator('body').evaluate('(e)=>getComputedStyle(e).backgroundColor')==expected[initial]
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   assert not errors,errors
   print('PASS theme selection, persistence, original light and system mode',width,path,flush=True)
   page.close()
  browser.close()
finally:server.shutdown()
