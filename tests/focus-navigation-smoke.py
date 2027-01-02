"""Real browser checks of focused destinations and workout state; isolated guest fixtures."""
import os,json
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
  for width,theme,path in [(320,'dark',''),(430,'light','mobile.html'),(1280,'dark','')]:
   page=browser.new_page(viewport={'width':width,'height':850},color_scheme=theme,reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+path)
   def link(name):return page.get_by_role('link',name=name,exact=True)
   def button(name):return page.get_by_role('button',name=name,exact=True)
   def heading(name):return page.get_by_role('heading',name=name,exact=True)
   def state():return page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")
   def capture(label):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,theme,label)
    page.screenshot(path=f'/tmp/gq-focus-{width}-{label}.png')
   expect(page.locator('.focusHome .hero')).to_be_visible()
   assert page.locator('.schedule,.habits,.analyticsScreen').count()==0
   capture('home')
   link('Schedule').click();expect(heading('Weekly Schedule')).to_be_visible()
   page.go_back();expect(page.locator('.focusHome .hero')).to_be_visible()
   page.get_by_role('link',name='Daily habits',exact=False).click();expect(heading('Daily Habits')).to_be_visible()
   page.go_back()
   link('Workouts').click()
   expect(heading('My routines')).to_be_visible(); assert page.locator('.exercisePicker,.routineBox,.explore').count()==0
   capture('workouts')
   snapshot=state()
   page.locator('.routineOpen').filter(has=heading('Upper Body')).click()
   button('Begin Workout').click()
   dlg=page.get_by_role('dialog')
   expect(dlg.locator('.trackingMove')).to_have_count(1)
   dlg.get_by_label('Bench Press set 1 Weight (kg)').fill('25')
   dlg.get_by_label('Bench Press set 1 Reps').fill('8')
   dlg.get_by_role('button',name='Bench Press set 1',exact=True).click()
   expect(dlg.get_by_role('timer',name='Rest remaining')).to_be_visible()
   dlg.get_by_label('Jump to exercise').select_option('1')
   expect(dlg.locator('.trackingMove')).to_have_count(1)
   dlg.get_by_label('Lat Pulldown set 1 Weight (kg)').fill('30')
   dlg.get_by_label('Jump to exercise').select_option('0')
   expect(dlg.get_by_label('Bench Press set 1 Weight (kg)')).to_have_value('25')
   expect(dlg.get_by_role('button',name='Bench Press set 1',exact=True)).to_have_attribute('aria-pressed','true')
   dlg.get_by_role('button',name='Show all exercises').click()
   assert dlg.locator('.trackingMove').count()>1
   expect(dlg.get_by_label('Lat Pulldown set 1 Weight (kg)')).to_have_value('30')
   dlg.get_by_role('button',name='Focus view').click()
   capture('active')
   assert dlg.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   button('Finish Workout').click();button('Save Workout').click()
   expect(dlg.get_by_role('region',name='Post-workout cooldown')).to_be_visible()
   button('Done').click()
   assert state()['logs'][0]['done']==['0-0']
   assert state()['logs'][0]['sets']['0-0']['kg']==25
   assert state()['workouts']==snapshot['workouts']
   # Tool destinations preserve capabilities without crowding the routine page.
   page.get_by_role('link',name='Workout tools',exact=False).click()
   button('Choose workout split').click();expect(dlg.get_by_label('Workout split')).to_be_visible();button('Close').click()
   link('Routine folders').click();button('New folder').click();page.get_by_label('Folder name').fill('Fixture folder');button('Save folder').click()
   page.go_back();link('Import routine').click();page.get_by_label('Import into folder').select_option(label='Fixture folder')
   raw={'format':'gymquest-routine','version':1,'routine':{'name':'Fixture routine','minutes':10,'moves':[{'name':'Bench Press','sets':2,'reps':8}]}}
   page.get_by_label('Routine text').fill(json.dumps(raw));button('Import routine').click()
   expect(dlg.get_by_role('heading',name='Fixture routine')).to_be_visible();button('Close').click()
   link('Workouts').click();page.get_by_label('Routine folder').select_option(label='Fixture folder');expect(heading('Fixture routine')).to_be_visible()
   page.get_by_role('link',name='Workout tools',exact=False).click();link('Browse exercises').click()
   page.get_by_label('Search exercises').fill('Bench Press');expect(page.get_by_text('Bench Press',exact=True).first).to_be_visible()
   link('Workouts').click();page.get_by_role('link',name='Calisthenics',exact=False).click();expect(heading('Calisthenics')).to_be_visible()
   link('Progress').click();expect(heading('Last 30 days')).to_be_visible(); assert page.locator('.analyticsCalendar,.bodyMeasurements').count()==0
   capture('progress')
   for title,route in [('Training activity','activity'),('Workout calendar','calendar'),('Strength progression','strength'),('Personal records','records'),('Muscle distribution','muscles'),('Body measurements','measurements'),('Achievements','achievements'),('Training insights','insights')]:
    page.get_by_role('link',name=title,exact=False).first.click()
    expect(page.locator('h1').first).to_be_visible();assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(title,width)
    assert page.url.endswith('#progress/'+route)
    link('Progress').first.click()
   page.get_by_role('link',name='Fitness goals & nutrition',exact=False).click();expect(button('Set up fitness profile')).to_be_visible()
   link('Food diary').click();expect(heading('Food diary')).to_be_visible()
   link('Profile').click();assert page.locator('.preferencesPanel').count()==0;capture('profile')
   page.get_by_role('link',name='Preferences',exact=False).click();expect(page.get_by_role('region',name='Appearance and workout preferences')).to_be_visible()
   page.get_by_role('button',name='Pounds (lb)').click()
   link('Profile').first.click();link('Import and export workouts').click();assert page.url.endswith('#profile/data')
   assert not errors,errors
   print('PASS focus navigation',width,theme,flush=True)
   page.close()
  browser.close()
finally:server.shutdown()
