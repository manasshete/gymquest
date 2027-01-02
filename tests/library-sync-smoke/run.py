"""Real RoutineManager and useProgress on separate encrypted browser contexts.
The HTTP fixture mimics PostgREST upsert modes; SQL RLS/constraints are tested
independently on disposable PostgreSQL. Never set real Supabase credentials."""
import json,os
from urllib.parse import parse_qs,urlparse
from playwright.sync_api import sync_playwright, expect

base=os.getenv('GYMQUEST_TEST_URL','http://127.0.0.1:4185')
rows={}
def route_request(route):
    req=route.request
    if req.method=='OPTIONS':
        route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'})
        return
    headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}
    if req.method=='POST':
        imported='ignore-duplicates' in req.headers.get('prefer','')
        for row in req.post_data_json:
            key=row['entry_key']
            if imported and key in rows: continue
            rows[key]={**row,'created_at':'2026-12-31T00:00:00Z'}
        route.fulfill(status=201,headers=headers,body='[]')
    elif req.method=='GET':
        query=parse_qs(urlparse(req.url).query)
        cursor=query.get('entry_key',['gt.'])[0][3:]
        output=[v for k,v in sorted(rows.items()) if k>cursor][:500]
        route.fulfill(status=200,headers=headers,body=json.dumps(output))
    else:
        route.fulfill(status=400,headers=headers,body='{}')

with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE'),args=['--no-sandbox','--disable-dev-shm-usage'])
    devices=[]
    errors=[]
    for _ in range(2):
        ctx=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce')
        ctx.route('https://library-fixture.invalid/rest/v1/gymquest_progress**',route_request)
        page=ctx.new_page()
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.goto(base+'/tests/library-sync-smoke/')
        expect(page.locator('#sync-state')).to_have_text('Synced',timeout=20000)
        devices.append((ctx,page))
    ca,a=devices[0]
    cb,bpage=devices[1]
    manager=a.locator('.routineManager')
    a.get_by_role('link',name='folders').click()
    manager.get_by_role('button',name='New folder').click()
    manager.get_by_label('Folder name').fill('Synced gym')
    manager.get_by_role('button',name='Save folder').click()
    a.get_by_role('link',name='import').click()
    a.get_by_label('Import into folder').select_option(label='Synced gym')
    exported={'format':'gymquest-routine','version':1,'routine':{'name':'Cloud upper','minutes':30,'moves':[{'name':'Bench Press','sets':3,'reps':10}]}}
    manager.get_by_label('Routine text',exact=True).fill(json.dumps(exported))
    manager.get_by_role('button',name='Import routine',exact=True).last.click()
    a.get_by_role('link',name='routines').click()
    expect(manager.get_by_role('heading',name='Cloud upper',exact=True)).to_be_visible()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    bpage.get_by_role('button',name='Sync now').click()
    other=bpage.locator('.routineManager')
    expect(other.get_by_role('heading',name='Cloud upper',exact=True)).to_be_visible(timeout=15000)
    expect(other.get_by_role('option',name='Synced gym')).to_have_count(1)
    other.get_by_label('Routine folder').select_option(label='Synced gym')
    bpage.get_by_role('link',name='routines').click()
    expect(other.get_by_role('heading',name='Cloud upper',exact=True)).to_be_visible()
    a.get_by_role('link',name='exercises').click()
    picker=a.locator('.exercisePicker')
    picker.get_by_role('button',name='Create custom exercise').click()
    picker.get_by_label('Exercise name',exact=True).fill('Cloud lateral raise')
    picker.get_by_label('Primary muscle').select_option('Shoulders')
    picker.get_by_label('Custom exercise equipment').select_option('Dumbbell')
    picker.get_by_label('Instructions (optional)').fill('Control the descent.')
    picker.get_by_role('button',name='Save custom exercise').click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    a.get_by_role('link',name='routines').click()
    bpage.get_by_role('button',name='Sync now').click()
    bpage.get_by_role('link',name='exercises').click()
    other_picker=bpage.locator('.exercisePicker')
    other_picker.get_by_label('Search exercises').fill('Cloud lateral raise')
    expect(other_picker.get_by_text('Cloud lateral raise',exact=True)).to_be_visible(timeout=15000)
    other_picker.get_by_role('button',name='Details & history').click()
    expect(other_picker.get_by_text('Control the descent.',exact=True)).to_be_visible()
    bpage.get_by_role('link',name='folders').click()
    expect(other.get_by_role('button',name='New folder')).to_be_visible()
    other.get_by_label('Routine folder').select_option(label='Synced gym')
    # Offline edit on B survives reload, then syncs back to A.
    cb.unroute('https://library-fixture.invalid/rest/v1/gymquest_progress**',route_request)
    cb.route('https://library-fixture.invalid/rest/v1/gymquest_progress**',lambda r:r.abort())
    other.get_by_role('button',name='Rename folder').click()
    other.get_by_label('Folder name').fill('Offline gym')
    other.get_by_role('button',name='Save folder').click()
    expect(bpage.locator('#sync-state')).to_have_text('Waiting to sync',timeout=20000)
    bpage.reload()
    expect(other.get_by_role('option',name='Offline gym')).to_have_count(1,timeout=20000)
    cb.unroute('https://library-fixture.invalid/rest/v1/gymquest_progress**')
    cb.route('https://library-fixture.invalid/rest/v1/gymquest_progress**',route_request)
    bpage.get_by_role('button',name='Sync now').click()
    expect(bpage.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    a.get_by_role('button',name='Sync now').click()
    expect(manager.get_by_role('option',name='Offline gym')).to_have_count(1,timeout=15000)
    a.get_by_role('link',name='folders').click()
    expect(manager.get_by_role('button',name='New folder')).to_be_visible()
    manager.get_by_label('Routine folder').select_option(label='Offline gym')
    manager.get_by_role('button',name='Delete folder',exact=True).click()
    manager.get_by_role('button',name='Delete folder',exact=True).last.click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    bpage.get_by_role('button',name='Sync now').click()
    expect(other.get_by_role('option',name='Offline gym')).to_have_count(0,timeout=15000)
    bpage.get_by_role('link',name='routines').click()
    expect(other.get_by_role('heading',name='Cloud upper',exact=True)).to_be_visible()
    assert any(k.startswith('libfolder:') and v['payload'] is None for k,v in rows.items())
    assert not errors,errors
    assert other.locator('.routineTools,.moveFolder').count()==0
    print('PASS actual browser: independent encrypted device caches, private routine/folder cross-device sync, offline reload, tombstoned folder and intact routine.')
    for ctx,_ in devices: ctx.close()
    b.close()
