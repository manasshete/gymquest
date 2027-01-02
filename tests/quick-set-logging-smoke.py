"""Verification of the one-tap logger with prior session and repeated sets."""
import os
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
  browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width,theme,path in [(320,'dark',''),(390,'light','mobile.html'),(430,'dark','')]:
   page=browser.new_page(viewport={'width':width,'height':800},color_scheme=theme,reduced_motion='reduce',has_touch=True)
   errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+path+'#workouts')
   routine=page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True))
   expect(routine).to_be_visible()
   page.evaluate("""()=>{const data=JSON.parse(localStorage.getItem('gymquest-v1'));const workout=data.workouts.find(w=>w.name==='Upper Body');const d=new Date();d.setDate(d.getDate()-1);const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');data.logs=[{id:'fixture-previous',day,workout,seconds:1200,done:['0-0','0-1'],sets:{'0-0':{kg:40,reps:10},'0-1':{kg:45,reps:8}}}];localStorage.setItem('gymquest-v1',JSON.stringify(data));}""")
   page.reload(); routine.click(); page.get_by_role('button',name='Begin Workout').click()
   dlg=page.get_by_role('dialog')
   quick=dlg.locator('.quickLogSet')
   expect(quick).to_contain_text('Same as last workout')
   expect(quick).to_contain_text('40 kg × 10 reps')
   assert quick.bounding_box()['height']>=60
   expect(dlg.get_by_label('Bench Press set 1 Weight (kg)')).to_have_attribute('placeholder','40')
   expect(dlg.get_by_label('Bench Press set 1 Reps')).to_have_attribute('placeholder','10')
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.done")==[]
   page.screenshot(path=f'/tmp/gq-quicklog-{width}-before.png')
   quick.tap()
   expect(dlg.get_by_role('timer',name='Rest remaining')).to_be_visible()
   expect(quick).to_contain_text('Same as last set')
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.sets['0-0']")=={'kg':40,'reps':10}
   # Second accidental tap must not log the next set.
   quick.tap()
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.done")==['0-0']
   expect(dlg.get_by_label('Bench Press set 2 Weight (kg)')).to_have_attribute('placeholder','40')
   page.screenshot(path=f'/tmp/gq-quicklog-{width}-rest.png')
   # Pause/resume the application retains actual logged records and rest deadline.
   page.reload()
   if not dlg.is_visible(): page.get_by_role('button',name='Resume Upper Body',exact=True).click()
   expect(quick).to_contain_text('Same as last set')
   quick.tap()
   expect(dlg.locator('.trackingSetRow[data-complete=true]')).to_have_count(2)
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.sets['0-1']")=={'kg':40,'reps':10}
   dlg.get_by_role('button',name='Undo',exact=True).tap()
   expect(dlg.locator('.trackingSetRow[data-complete=true]')).to_have_count(1)
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.sets['0-1']??null")==None
   # Manual values must not be overwritten by repeats.
   dlg.get_by_label('Bench Press set 2 Reps').fill('9')
   expect(dlg.get_by_label('Bench Press set 2 Weight (kg)')).to_have_value('40')
   expect(quick).to_contain_text('40 kg × 9 reps')
   dlg.get_by_label('Bench Press set 2 Weight (kg)').fill('42.5')
   expect(quick).to_contain_text('42.5 kg × 9 reps')
   page.wait_for_timeout(700)
   quick.tap()
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).active.sets['0-1']")=={'kg':42.5,'reps':9}
   assert dlg.locator('.workoutSetTable').evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   assert quick.evaluate("e=>e.scrollWidth<=e.clientWidth+1")
   assert not errors,errors
   print('PASS one tap, previous workout/current set, duplicate guard, rest, recovery, undo, manual override:',width,theme,flush=True)
   page.close()
  browser.close()
finally: server.shutdown()
