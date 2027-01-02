"""Real FitnessGoals and useProgress on separate encrypted browser contexts.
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
        ctx.route('https://fitness-fixture.invalid/rest/v1/gymquest_progress**',route_request)
        page=ctx.new_page()
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.goto(base+'/tests/fitness-sync-smoke/')
        expect(page.locator('#sync-state')).to_have_text('Synced',timeout=20000)
        devices.append((ctx,page))
    ca,a=devices[0]
    cb,bpage=devices[1]

    a.get_by_role('button',name='Set up fitness profile').click()
    a.get_by_label('Age (years)').fill('25')
    a.get_by_label('Height (cm)').fill('175')
    a.get_by_label('Current weight (kg)').fill('70')
    a.get_by_label('Sex for energy estimate').select_option('Male equation')
    a.get_by_label('Daily activity').select_option('Moderately active')
    a.get_by_label('Show estimated calorie targets (optional)').check()
    a.get_by_role('button',name='Save fitness profile').click()
    a.get_by_role('link',name='Diary fixture').click()
    a.get_by_label('Food or meal name').fill('First meal')
    a.get_by_label('Calories (kcal)').fill('400')
    a.get_by_role('button',name='Add food entry').click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    bpage.get_by_role('button',name='Sync now').click()
    expect(bpage.get_by_text('22.9',exact=True)).to_be_visible(timeout=15000)
    bpage.get_by_role('link',name='Diary fixture').click()
    expect(bpage.get_by_text('First meal',exact=True)).to_be_visible(timeout=15000)
    cb.unroute('https://fitness-fixture.invalid/rest/v1/gymquest_progress**',route_request)
    cb.route('https://fitness-fixture.invalid/rest/v1/gymquest_progress**',lambda r:r.abort())
    bpage.get_by_label('Food or meal name').fill('Offline meal')
    bpage.get_by_label('Calories (kcal)').fill('200')
    bpage.get_by_role('button',name='Add food entry').click()
    expect(bpage.locator('#sync-state')).to_have_text('Waiting to sync',timeout=20000)
    bpage.reload()
    expect(bpage.get_by_text('Offline meal',exact=True)).to_be_visible(timeout=20000)
    # An independent online addition and offline entry must merge.
    a.get_by_label('Food or meal name').fill('Online meal')
    a.get_by_label('Calories (kcal)').fill('300')
    a.get_by_role('button',name='Add food entry').click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    cb.unroute('https://fitness-fixture.invalid/rest/v1/gymquest_progress**')
    cb.route('https://fitness-fixture.invalid/rest/v1/gymquest_progress**',route_request)
    bpage.get_by_role('button',name='Sync now').click()
    expect(bpage.get_by_text('Online meal',exact=True)).to_be_visible(timeout=20000)
    expect(bpage.get_by_text('Offline meal',exact=True)).to_be_visible()
    expect(bpage.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    a.get_by_role('button',name='Sync now').click()
    expect(a.get_by_text('Offline meal',exact=True)).to_be_visible(timeout=20000)
    a.get_by_role('button',name='Remove First meal').click()
    a.get_by_role('button',name='Confirm remove').click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    bpage.get_by_role('button',name='Sync now').click()
    expect(bpage.get_by_text('First meal',exact=True)).to_have_count(0,timeout=20000)
    assert len([v for v in rows.values() if v['entry_key'].startswith('food:') and v['payload'] is None])==1
    a.get_by_role('link',name='Profile fixture').click()
    a.get_by_role('button',name='Clear fitness profile').click()
    a.get_by_role('button',name='Remove profile',exact=True).click()
    expect(a.locator('#sync-state')).to_have_text('Synced',timeout=20000)
    bpage.get_by_role('button',name='Sync now').click()
    bpage.get_by_role('link',name='Profile fixture').click()
    expect(bpage.get_by_role('button',name='Set up fitness profile')).to_be_visible(timeout=20000)
    bpage.get_by_role('link',name='Diary fixture').click()
    expect(bpage.get_by_text('Offline meal',exact=True)).to_be_visible()
    assert rows['fitness:profile']['payload'] is None
    assert not errors,errors
    print('PASS two account-cache browsers: profile and food sync, offline reload, independent merge, deletion tombstones and profile removal without diary loss')
    b.close()
