import json, os
from playwright.sync_api import sync_playwright

events = [
  {'id':'1'*32,'kind':'comment','occurred':'2026-12-31T01:00:00Z','actor':'@training_buddy','workout':'Upper Body','mode':None,'target':None,'read':False},
  {'id':'2'*32,'kind':'workout_challenge','occurred':'2026-12-31T00:00:00Z','actor':'Gym Buddy','workout':None,'mode':'goal','target':6,'read':False},
]
events += [{'id':f'{i:032x}','kind':'follow','occurred':'2026-12-30T00:00:00Z','actor':'@athlete_'+str(i),'workout':None,'mode':None,'target':None,'read':False}
           for i in range(3,35)]
def handle(route):
  req=route.request
  headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'}
  if req.method=='OPTIONS':
    return route.fulfill(status=204,headers=headers)
  args=req.post_data_json
  if args['op']=='read':
    for event in events:
      if event['id']==args['wanted_event']: event['read']=True
  elif args['op']=='read_all':
    for event in events: event['read']=True
  data={'items':events[:args['page_size']],'unread':sum(not event['read'] for event in events),'total':len(events)}
  route.fulfill(status=200,headers=headers,body=json.dumps(data))

with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('GYMQUEST_CHROMIUM_PATH'),args=['--no-sandbox'])
  page=browser.new_page(viewport={'width':390,'height':844})
  page.route('http://127.0.0.1:54321/rest/v1/rpc/gymquest_activity_inbox',handle)
  page.goto('http://127.0.0.1:4183/tests/activity-inbox-smoke/')
  inbox=page.get_by_role('region',name='Activity inbox')
  inbox.get_by_label('34 unread').wait_for(timeout=15000)
  first=inbox.locator('.inboxEvent').first
  first.get_by_text('commented on your shared workout',exact=False).wait_for()
  first.get_by_role('button',name='Mark as read').click()
  inbox.get_by_label('33 unread').wait_for()
  first.get_by_text('Read',exact=True).wait_for()
  inbox.get_by_text('Shared goal: 6 workouts.',exact=False).wait_for()
  inbox.get_by_role('button',name='Show older activity').click()
  inbox.get_by_text('@athlete_34',exact=True).wait_for()
  inbox.get_by_role('button',name='Mark all as read').click()
  inbox.get_by_label('0 unread').wait_for()
  assert inbox.get_by_role('button',name='Mark as read').count()==0
  assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
  if os.environ.get('GYMQUEST_INBOX_SCREENSHOT'): page.screenshot(path=os.environ['GYMQUEST_INBOX_SCREENSHOT'],full_page=True)
  print('PASS activity inbox mobile rendering, unread count, mark one/all, load older, challenge context, no horizontal overflow (fixture transport)')
  browser.close()
