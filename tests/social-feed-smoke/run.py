import json,base64,time,os
from playwright.sync_api import sync_playwright
from datetime import datetime, timezone

def b64(x): return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
me='11111111-1111-4111-8111-111111111111'; buddy='22222222-2222-4222-8222-222222222222'; room='33333333-3333-4333-8333-333333333333'
token=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':me,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture'
user={'id':me,'email':'fixture@example.invalid','aud':'authenticated','role':'authenticated','created_at':'2026-12-31T00:00:00Z','app_metadata':{},'user_metadata':{}}
session={'access_token':token,'refresh_token':'fixture','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
post={'id':'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','athlete_id':buddy,'handle':'gym_buddy','posted':'2026-12-31T00:00:00Z','name':'Upper Body','sets':8,'own':False,'own_key':None,'likes':1,'liked':False,'comments':0}
comments=[]
relationship={'following':True,'follower':True}
def handle(route):
 req=route.request
 if req.method=='OPTIONS': return route.fulfill(status=204,headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'})
 name=req.url.split('/rpc/')[-1].split('?')[0]; data=req.post_data_json if req.method=='POST' else {}
 if name=='gymquest_cache_key': body=base64.b64encode(b'0'*32).decode()
 elif name=='gymquest_social':
  body={'code':'TESTCODE','rooms':[{'id':room,'title':None,'owner':me,'accepted':True,'members':[{'id':me,'name':'Me','accepted':True},{'id':buddy,'name':'Gym Buddy','accepted':True}],'session':None}]}
 elif name=='gymquest_friend_activity':body={'sharing':False,'people':[]}
 elif name=='gymquest_athletes':
  op=data['op']
  if op=='follow': relationship['following']=True
  elif op=='unfollow': relationship['following']=False
  body={'handle':'my_handle','listed':True,'athletes':[{'id':buddy,'handle':'gym_buddy','following':relationship['following']}],'feed':[]}
 elif name=='gymquest_athlete_connections':
  if data.get('op')=='remove_follower': relationship['follower']=False
  body={'people':[{'id':buddy,'handle':'gym_buddy','following':relationship['following']}] if relationship['follower' if data['direction']=='followers' else 'following'] else [],
        'following':int(relationship['following']),'followers':int(relationship['follower'])}
 elif name=='gymquest_social_feed':
  op=data['op']
  if op=='list':
   body={'posts':[post] if relationship['following'] else [],'profile':{'id':buddy,'handle':'gym_buddy','own':False,'following':relationship['following']} if data.get('profile_id') else None,'can_engage':True}
  elif op=='comments':body={'comments':comments,'can_engage':True}
  else:
   assert data['wanted_post']==post['id']
   if op=='like' and not post['liked']:post['liked']=True;post['likes']+=1
   if op=='unlike' and post['liked']:post['liked']=False;post['likes']-=1
   if op=='comment': comments.insert(0,{'id':data['wanted_comment'],'handle':'my_handle','body':data['comment_body'],'created':datetime.now(timezone.utc).isoformat(),'own':True,'can_remove':True})
   if op=='remove_comment': comments[:]=[c for c in comments if c['id']!=data['wanted_comment']]
   post['comments']=len(comments)
   body={k:post[k] for k in ('likes','liked','comments')}
 elif name=='gymquest_calls':body=None
 elif '/auth/v1/user' in req.url:body=user
 elif 'gymquest_progress' in req.url and req.method=='POST': return route.fulfill(status=201,headers={'access-control-allow-origin':'*'},body='')
 else:body=[]
 route.fulfill(status=200,headers={'access-control-allow-origin':'*','content-type':'application/json'},body=json.dumps(body))
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('GYMQUEST_CHROMIUM_PATH'),args=['--no-sandbox'])
 page=b.new_page(viewport={'width':390,'height':844})
 page.route('http://127.0.0.1:54321/**',handle)
 page.add_init_script("localStorage.setItem('sb-127-auth-token',"+json.dumps(json.dumps(session))+");")
 page.on('dialog',lambda dialog:dialog.accept())
 page.goto('http://127.0.0.1:4182/#friends')
 page.get_by_role('link',name='Activity feed',exact=True).click()
 feed=page.locator('.workoutFeed')
 feed.get_by_role('heading',name='Upper Body').wait_for(timeout=20000)
 feed.get_by_role('button',name='Like workout by gym_buddy, 1 likes').click()
 feed.get_by_role('button',name='Unlike workout by gym_buddy, 2 likes').wait_for()
 feed.get_by_role('button',name='0 comments').click()
 feed.get_by_label('Write a comment').fill('Fixture encouragement!')
 feed.get_by_role('button',name='Post comment').click()
 feed.get_by_text('Fixture encouragement!',exact=True).wait_for(timeout=10000)
 feed.get_by_role('button',name='Remove comment').click()
 feed.get_by_text('No comments yet.').wait_for()
 feed.get_by_role('button',name='Unlike workout by gym_buddy, 2 likes').click()
 feed.get_by_role('button',name='Like workout by gym_buddy, 1 likes').wait_for()
 feed.get_by_role('button',name='@gym_buddy').click()
 feed.get_by_role('button',name='Unfollow athlete').click()
 feed.get_by_text('Follow this athlete to see workouts they choose to share.').wait_for()
 feed.get_by_role('button',name='Follow athlete',exact=True).click()
 feed.get_by_role('heading',name='Upper Body').wait_for()
 page.goto('http://127.0.0.1:4182/#friends/athletes')
 panel=page.locator('.athleteConnections')
 panel.get_by_role('button',name='Followers 1').click()
 panel.get_by_role('button',name='Remove follower').click()
 panel.get_by_text('No discoverable followers yet.').wait_for()
 assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
 if os.environ.get('GYMQUEST_SOCIAL_SCREENSHOT'):
  page.screenshot(path=os.environ['GYMQUEST_SOCIAL_SCREENSHOT'],full_page=True)
 print('PASS mobile Friends feed like/unlike, comment/remove, athlete profile follow/unfollow, follower management, no horizontal overflow; mocked transport only')
 b.close()
