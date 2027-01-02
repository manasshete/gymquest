"""Exercise the real guest workout flow in both web and offline-portable builds."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=str(root/'dist')))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
try:
 with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
  for width,mode,path in [(320,'dark',''),(430,'light','mobile.html')]:
   ctx=b.new_context(viewport={'width':width,'height':850},color_scheme=mode,reduced_motion='reduce')
   page=ctx.new_page()
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+path+'#workouts')
   page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True)).click()
   dlg=page.get_by_role('dialog')
   warm=dlg.get_by_role('region',name='Pre-workout warm-up')
   warm.get_by_role('button',name='Pre-workout warm-up').click()
   expect(warm.get_by_role('heading',name='Easy walk or march')).to_be_visible()
   before=page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")
   expect(warm.get_by_label('Time remaining')).to_have_text('05:00')
   warm.get_by_role('button',name='Start timer').click()
   expect(warm.get_by_label('Time remaining')).not_to_have_text('05:00',timeout=3500)
   warm.get_by_role('button',name='Pause').click()
   paused=warm.get_by_label('Time remaining').inner_text()
   page.wait_for_timeout(1100)
   expect(warm.get_by_label('Time remaining')).to_have_text(paused)
   warm.get_by_role('button',name='Reset').click()
   expect(warm.get_by_label('Time remaining')).to_have_text('05:00')
   warm.get_by_role('button',name='Next movement').click()
   expect(warm.get_by_role('heading',name='Arm openings')).to_be_visible()
   warm.get_by_role('button',name='Previous movement').click()
   expect(warm.get_by_role('heading',name='Easy walk or march')).to_be_visible()
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")==before
   assert dlg.evaluate('(e)=>e.scrollWidth<=e.clientWidth+1')
   page.screenshot(path=f'/tmp/gq-warmup-{width}.png')
   # A guide is optional and does not create or modify workout logs.
   warm.get_by_role('button',name='Pre-workout warm-up').click()
   dlg.get_by_role('button',name='Begin Workout').click()
   dlg.get_by_label('Bench Press set 1 Weight (kg)').fill('10')
   dlg.get_by_label('Bench Press set 1 Reps').fill('8')
   dlg.get_by_role('button',name='Bench Press set 1',exact=True).click()
   dlg.get_by_role('button',name='Finish Workout').click()
   dlg.get_by_role('button',name='Save Workout').click()
   cool=dlg.get_by_role('region',name='Post-workout cooldown')
   cool.get_by_role('button',name='Post-workout cooldown').click()
   expect(cool.get_by_role('heading',name='Slow walk')).to_be_visible()
   saved=page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")
   ctx.set_offline(True)
   cool.get_by_role('button',name='Next movement').click()
   expect(cool.get_by_role('heading',name='Gentle wall chest stretch · left')).to_be_visible()
   page.screenshot(path=f'/tmp/gq-cooldown-{width}.png')
   for _ in range(30):
    next_step=cool.get_by_role('button',name='Next movement')
    if next_step.count()==0:break
    next_step.click()
   cool.get_by_role('button',name='Finish guide').click()
   expect(cool.get_by_role('heading',name='Guide finished')).to_be_visible()
   assert page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")==saved
   assert saved['logs'][0]['done']==['0-0']
   assert saved['workouts']==before['workouts']
   assert not errors,errors
   print('PASS',width,mode,path,flush=True)
   ctx.close()
  b.close()
finally:
 server.shutdown()
