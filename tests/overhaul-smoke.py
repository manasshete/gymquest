"""Browser end-to-end test against a local production build with no account.
Use CHROMIUM_EXECUTABLE=/path/to/chromium python tests/overhaul-smoke.py.
All workouts are isolated local guest test fixtures, never account data.
"""
import os, tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
try:
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=browser.new_page(viewport={'width':390,'height':844},color_scheme='dark',reduced_motion='reduce')
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base)
  page.get_by_role("link",name="Set up your training").click()
  wizard=page.get_by_role('region',name='Set up your training')
  wizard.get_by_label('Goal').select_option('Get stronger')
  wizard.get_by_role('button',name='Continue').click()
  wizard.get_by_label('Days per week').select_option('3')
  wizard.get_by_label('Weight units').select_option('lb')
  wizard.get_by_role('button',name='Preview plan').click()
  wizard.get_by_role('heading',name='Your plan is ready').wait_for()
  wizard.get_by_role('button',name='Save routines only').click()
  expect(wizard).to_have_count(0)
  page.get_by_role('link',name='Profile',exact=True).click()
  page.get_by_role('link',name='Preferences',exact=False).click()
  prefs=page.get_by_role('region',name='Appearance and workout preferences')
  expect(prefs.get_by_role('button',name='Pounds (lb)')).to_have_attribute('aria-pressed','true')
  prefs.get_by_role('button',name='Light',exact=True).click()
  prefs.get_by_label('Default rest timer').select_option('30')
  page.reload()
  expect(page.locator('html')).to_have_attribute('data-theme','light')
  page.get_by_role('link',name='Workouts',exact=True).click()
  page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True)).click()
  page.get_by_role('button',name='Begin Workout',exact=True).click()
  row=page.locator('.trackingSetRow').first
  row.get_by_label('Bench Press set 1 Weight (lb)').fill('100')
  row.get_by_label('Bench Press set 1 Reps').fill('8')
  row.get_by_role('button',name='Bench Press set 1',exact=True).click()
  expect(page.get_by_role('timer',name='Rest remaining')).to_be_visible()
  page.get_by_role('button',name='Finish Workout',exact=True).click()
  page.get_by_role('button',name='Save Workout',exact=True).click()
  dialog=page.locator('dialog[open]')
  expect(dialog.get_by_text('Set 1 · 100 lb · 8 reps',exact=True)).to_be_visible()
  expect(dialog.get_by_role('region',name='Workout achievements')).to_be_visible()
  dialog.get_by_role('button',name='Add workout note').click()
  dialog.get_by_label('Workout note',exact=True).fill('Integrated browser test')
  dialog.get_by_role('button',name='Save note').click()
  expect(dialog.get_by_text('Integrated browser test',exact=False)).to_be_visible()
  dialog.get_by_role('button',name='Save as new routine').click()
  expect(dialog.get_by_role('button',name='Routine saved')).to_be_disabled()
  dialog.get_by_role('button',name='Done',exact=True).click()
  page.get_by_role('link',name='Profile',exact=True).click()
  page.get_by_role('link',name='Preferences',exact=False).click()
  prefs.get_by_role('button',name='Kilograms (kg)').click()
  page.get_by_role('link',name='Progress',exact=True).click()
  page.get_by_role('link',name='Personal records',exact=True).click()
  page.get_by_role('heading',name='Personal records').last.wait_for()
  page.get_by_role('link',name='Profile',exact=True).click()
  page.get_by_role('link',name='Workout history',exact=True).last.click()
  page.get_by_role('button',name='Upper Body',exact=False).click()
  expect(page.locator('dialog[open]').get_by_text('Set 1 · 45.36 kg · 8 reps',exact=True)).to_be_visible()
  assert not errors,errors
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
  output=Path(os.getenv('GYMQUEST_OVERHAUL_SCREENSHOT',tempfile.mktemp(suffix='.png')))
  page.screenshot(path=str(output));print('PASS onboarding, units, rest, logged PR, editable summary, saved routine, unit round-trip, no overflow or JS errors; screenshot:',output)
  browser.close()
finally:
 server.shutdown()
