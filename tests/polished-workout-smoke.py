"""Exercise the compact workout logger and charts in browser/portable guest builds."""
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
  for width,theme,path in [(320,'dark',''),(430,'light','mobile.html'),(1280,'dark','')]:
   page=browser.new_page(viewport={'width':width,'height':850},color_scheme=theme,reduced_motion='reduce')
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.add_init_script("window.fixtureHaptics=[];Object.defineProperty(navigator,'vibrate',{configurable:true,value:ms=>{window.fixtureHaptics.push(ms);return true}})")
   page.goto(base+path+'#workouts')
   routine=page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True))
   expect(routine).to_be_visible()
   page.evaluate("""()=>{const data=JSON.parse(localStorage.getItem('gymquest-v1'));const workout=data.workouts.find(w=>w.name==='Upper Body');const d=new Date();d.setDate(d.getDate()-1);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');data.logs=[{id:'fixture-previous',day,workout,seconds:1200,done:['0-0','1-0'],sets:{'0-0':{kg:20,reps:8},'1-0':{kg:25,reps:10}}}];localStorage.setItem('gymquest-v1',JSON.stringify(data));}""")
   page.reload();routine.click();page.get_by_role('button',name='Begin Workout').click()
   dlg=page.get_by_role('dialog')
   table=dlg.locator('.workoutSetTable')
   expect(table.locator('.setTableHeader')).to_be_visible()
   expect(table.locator('.previousCell').first).to_contain_text('20 × 8')
   row=table.locator('.trackingSetRow').first
   row.get_by_label('Bench Press set 1 Weight (kg)').fill('25')
   row.get_by_label('Bench Press set 1 Reps').fill('8')
   row.get_by_role('button',name='Bench Press set 1',exact=True).click()
   expect(row).to_have_attribute('data-complete','true')
   expect(dlg.get_by_role('timer',name='Rest remaining')).to_be_visible()
   assert page.evaluate('window.fixtureHaptics')==[14]
   assert table.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   # Sticky dock remains inside the scrolling dialog, even while viewing a set.
   row.scroll_into_view_if_needed()
   assert dlg.locator('.workoutDock').evaluate("""e=>{const r=e.getBoundingClientRect(),d=e.closest('dialog').getBoundingClientRect();return r.bottom<=d.bottom+2 && r.top>=d.top-2}"""),'dock outside modal'
   page.screenshot(path=f'/tmp/gq-polished-{width}-workout.png')
   dlg.get_by_label('Add 15 seconds to rest').click()
   dlg.get_by_role('button',name='Skip',exact=True).click()
   expect(dlg.get_by_role('timer',name='Rest remaining')).to_have_count(0)
   dlg.get_by_role('button',name='Next exercise',exact=True).click()
   expect(dlg.get_by_label('Lat Pulldown set 1 Weight (kg)')).to_be_visible()
   dlg.get_by_role('button',name='Previous exercise').click()
   expect(row.get_by_label('Bench Press set 1 Weight (kg)')).to_have_value('25')
   # Set details still expose unfinished set removal without deleting logged sets.
   second=table.locator('.trackingSetRow').nth(1)
   second.get_by_text('Working · Set details').click()
   second.get_by_role('button',name='Remove Bench Press set 2',exact=True).click()
   expect(table.locator('.trackingSetRow')).to_have_count(2)
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.done")==['0-0']
   dlg.get_by_role('button',name='Finish Workout',exact=True).click()
   dlg.get_by_role('button',name='Save Workout').click()
   expect(dlg.get_by_role('region',name='Workout achievements')).to_be_visible()
   page.screenshot(path=f'/tmp/gq-polished-{width}-record.png')
   dlg.get_by_role('button',name='Done',exact=True).click()
   page.get_by_role('link',name='Progress',exact=True).click()
   page.get_by_role('link',name='Training activity',exact=False).first.click()
   chart=page.get_by_role('figure',name='Training activity chart')
   expect(chart).to_be_visible()
   chart.get_by_role('button',name='Previous data point').click()
   expect(chart.locator('.analyticsBar[aria-pressed=true]')).to_have_count(1)
   chart.locator('.analyticsBar').last.click()
   expect(chart.locator('.analyticsBar').last).to_have_attribute('aria-pressed','true')
   page.screenshot(path=f'/tmp/gq-polished-{width}-activity.png')
   page.get_by_role('link',name='Progress',exact=True).first.click()
   page.get_by_role('link',name='Strength progression',exact=True).click()
   expect(page.locator('.lineChart .chartLine')).to_be_visible()
   expect(page.locator('.lineChart .chartDot')).to_have_count(2)
   page.screenshot(path=f'/tmp/gq-polished-{width}-strength.png')
   page.get_by_role('link',name='Progress',exact=True).first.click()
   page.get_by_role('link',name='Muscle distribution',exact=True).click()
   heat=page.locator('.muscleHeatmap')
   expect(heat).to_be_visible()
   heat.get_by_role('button',name='Chest',exact=False).click()
   expect(heat.locator('.heatSelection')).to_contain_text('Chest')
   heat.get_by_role('button',name='Lats',exact=False).click()
   expect(heat.locator('.heatSelection')).to_contain_text('Lats')
   expect(heat.locator('[data-muscle="Lats"][data-selected="true"]')).to_have_count(1)
   page.screenshot(path=f'/tmp/gq-polished-{width}-heatmap.png')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
   page.get_by_role('link',name='Profile',exact=True).click()
   page.get_by_role('link',name='Preferences',exact=False).click()
   page.get_by_label('Set completion haptics').uncheck()
   page.reload()
   expect(page.get_by_label('Set completion haptics')).not_to_be_checked()
   assert not errors,errors
   print('PASS compact logger, sticky controls, previous values, set removal, haptic opt-out, actual records, charts and heatmap',width,theme,flush=True)
   page.close()
  browser.close()
finally:server.shutdown()
