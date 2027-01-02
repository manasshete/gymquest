from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=browser.new_page(viewport={'width':390,'height':844})
  errors=[]
  page.on('pageerror',lambda err:errors.append(str(err)))
  page.on('dialog',lambda d: d.accept())
  page.goto(os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4183').rstrip('/')+'/#workouts')
  page.locator('.routineOpen').filter(has=page.get_by_role('heading',name='Upper Body',exact=True)).click(timeout=15000)
  page.get_by_role('button',name='Begin Workout').click()
  page.get_by_role('button',name='Show all exercises').click()
  page.get_by_text('Workout options',exact=True).click()
  move=page.locator('.trackingMove').first
  assert move.get_by_text('Bench Press',exact=True).count()==1
  page.get_by_label('Workout note (optional)').fill('Training test')
  page.get_by_label('Default rest between sets').select_option('45')
  move.get_by_text('Exercise options').click()
  move.get_by_role('button',name='Superset with next').click()
  move.get_by_text('Superset with Lat Pulldown').wait_for()
  row=move.locator('.trackingSetRow').first
  row.get_by_label('Bench Press set 1 Weight (kg)').fill('25')
  row.get_by_label('Bench Press set 1 Reps').fill('8')
  row.get_by_text('Working · Set details').click()
  row.get_by_label('Set type').select_option('warmup')
  row.get_by_label('RPE (1–10)').fill('6.5')
  row.get_by_role('button',name='Bench Press set 1',exact=True).click()
  assert page.get_by_role('timer',name='Rest remaining').count()==0
  page.get_by_text('Superset: next, Lat Pulldown before resting.').wait_for()
  second=page.locator('.trackingMove').nth(1)
  second.locator('.trackingSetRow').first.get_by_label('Lat Pulldown set 1 Weight (kg)').fill('35')
  second.locator('.trackingSetRow').first.get_by_label('Lat Pulldown set 1 Reps').fill('10')
  second.locator('.trackingSetRow').first.get_by_role('button',name='Lat Pulldown set 1',exact=True).click()
  page.get_by_role('timer',name='Rest remaining').wait_for()
  page.locator('.trackingMove').first.get_by_role('button',name='Move Bench Press down').click()
  assert page.locator('.trackingMove').first.get_by_text('Lat Pulldown',exact=True).count()==1
  remapped_bench=page.locator('.trackingMove').nth(1)
  assert remapped_bench.locator('.trackingSetRow').first.get_by_label('Bench Press set 1 Weight (kg)').input_value()=='25'
  assert remapped_bench.locator('.trackingSetRow').first.get_by_role('button',name='Bench Press set 1',exact=True).get_attribute('aria-pressed')=='true'
  third=page.locator('.trackingMove').nth(2)
  third.get_by_text('Exercise options').click()
  third.get_by_label('Measurement').select_option('distance')
  third.locator('.trackingSetRow').first.get_by_label('Shoulder Press set 1 Distance (km)').fill('0.3')
  third.locator('.trackingSetRow').first.get_by_label('Shoulder Press set 1 Actual seconds').fill('50')
  third.locator('.trackingSetRow').first.get_by_text('Working · Set details').click()
  third.locator('.trackingSetRow').first.get_by_label('Set type').select_option('drop')
  third.locator('.trackingSetRow').first.get_by_role('button',name='Shoulder Press set 1',exact=True).click()
  # verify reload recovers the active workout and advanced fields.
  page.wait_for_timeout(500)
  page.reload()
  page.get_by_role('button',name='Resume Upper Body').click(timeout=15000)
  page.get_by_role('button',name='Show all exercises').click()
  page.get_by_text('Workout options',exact=True).click()
  assert page.get_by_label('Default rest between sets').input_value()=='45'
  assert page.get_by_label('Workout note (optional)').input_value()=='Training test'
  assert page.locator('.trackingMove').nth(1).locator('.trackingSetRow').first.get_by_label('Bench Press set 1 Weight (kg)').input_value()=='25'
  assert page.locator('.trackingMove').nth(2).locator('.trackingSetRow').first.get_by_label('Shoulder Press set 1 Distance (km)').input_value()=='0.3'
  page.get_by_role('button',name='Finish Workout').click()
  page.get_by_role('button',name='Save Workout').click()
  page.get_by_text('Workout note: Training test').wait_for()
  assert page.get_by_text('Set 1 · Warm-up · 25 kg · 8 reps · RPE 6.5',exact=True).count()==1
  assert page.get_by_text('Set 1 · Drop · 50 sec · 0.3 km',exact=True).count()==1
  assert page.locator('dialog').evaluate('(e) => e.scrollWidth <= e.clientWidth')
  snapshot=page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1'))")
  assert snapshot['logs'][0]['sets']['1-0']['type']=='warmup'
  assert snapshot['logs'][0]['sets']['2-0']['distanceKm']==0.3
  assert snapshot['workouts'][next(i for i,w in enumerate(snapshot['workouts']) if w['name']=='Upper Body')]['moves'][0]['name']=='Bench Press'
  assert not errors, errors
  screenshot=os.getenv('GYMQUEST_SCREENSHOT')
  if screenshot: page.screenshot(path=screenshot,full_page=False)
  print('PASS mobile UI: superset/rest, reorder and set remap, type/RPE, distance/duration, active reload recovery, save and summary/history data.')
  browser.close()
