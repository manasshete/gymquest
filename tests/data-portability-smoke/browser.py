import json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

fixture = {
  'format':'gymquest-workout-history','version':1,'logs':[
    {'id':'fixture-1','day':'2026-12-31','seconds':300,'workoutNote':'=private workout note',
     'workout':{'id':'test','name':'=Risky workout','minutes':10,'moves':[{'name':'Row','sets':2,'reps':8,'tracking':'strength'}]},
     'done':['0-0'],'sets':{'0-0':{'kg':25,'reps':8,'type':'warmup','rpe':6.5}},'notes':{'0':'Keep notes'}},
    {'id':'fixture-1','day':'2026-12-31','seconds':300,
     'workout':{'id':'test','name':'Duplicate','minutes':10,'moves':[{'name':'Row','sets':2,'reps':8}]},'done':['0-0']},
  ],
}
with sync_playwright() as p:
  b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
  page=b.new_page(viewport={'width':390,'height':844},accept_downloads=True)
  errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4184').rstrip('/')+'/#profile/data')
  card=page.locator('.dataPortability')
  card.get_by_text('Import workout history',exact=True).click(timeout=20000)
  with tempfile.TemporaryDirectory() as directory:
    path=Path(directory)/'backup.json'
    path.write_text(json.dumps(fixture))
    card.get_by_label('Choose workout JSON backup').set_input_files(str(path))
    card.get_by_text('1 new · 1 duplicate',exact=True).wait_for()
    # Preview alone does not save.
    assert not page.evaluate("JSON.parse(localStorage.getItem('gymquest-v1')).logs.length")
    card.get_by_role('button',name='Import 1 new workout',exact=True).click()
    card.get_by_text('1 workout added. Existing history was preserved.').wait_for()
    card.get_by_label('Or paste backup JSON').fill(json.dumps(fixture))
    card.get_by_role('button',name='Preview import').click()
    card.get_by_text('0 new · 2 duplicates',exact=True).wait_for()
    assert card.get_by_role('button',name='Import 0 new workouts').is_disabled()
    card.get_by_role('button',name='Cancel preview').click()
    card.get_by_text('Export workout history',exact=True).click()
    card.get_by_role('button',name='Prepare JSON backup').click()
    raw=card.get_by_label('Prepared workout export').input_value()
    assert json.loads(raw)['logs']==[fixture['logs'][0]]
    with page.expect_download() as download:
      card.get_by_role('button',name='Download file').click()
    target=Path(directory)/'downloaded.json'
    download.value.save_as(str(target))
    assert json.loads(target.read_text())['logs']==[fixture['logs'][0]]
    card.get_by_role('button',name='Prepare CSV').click()
    raw_csv=card.get_by_label('Prepared workout export').input_value()
    assert '"\'=Risky workout"' in raw_csv and '"warmup","false","25","8","","","6.5"' in raw_csv
    assert '"\'=private workout note"' in raw_csv
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    if os.getenv('GYMQUEST_SCREENSHOT'):
      card.scroll_into_view_if_needed()
      page.screenshot(path=os.getenv('GYMQUEST_SCREENSHOT'))
    page.reload()
    card.get_by_text('Import workout history',exact=True).click(timeout=20000)
    card.get_by_label('Or paste backup JSON').fill(json.dumps(fixture))
    card.get_by_role('button',name='Preview import').click()
    card.get_by_text('0 new · 2 duplicates',exact=True).wait_for()
    assert not errors,errors
  print('PASS actual Profile: JSON file preview/confirmation, dedup, guest persistence after refresh, JSON download, CSV injection safety.')
  b.close()
