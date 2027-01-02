"""Real GymQuest conversation route and composer with isolated fake accounts and RPC responses."""
import base64,json,os,time
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright,expect

def b64(value):return base64.urlsafe_b64encode(json.dumps(value).encode()).decode().rstrip('=')
me='11111111-1111-4111-8111-111111111111'
friend='22222222-2222-4222-8222-222222222222'
direct='33333333-3333-4333-8333-333333333333'
group='44444444-4444-4444-8444-444444444444'
pending='55555555-5555-4555-8555-555555555555'
token=b64({'alg':'HS256','typ':'JWT'})+'.'+b64({'sub':me,'exp':int(time.time())+3600,'role':'authenticated'})+'.fixture'
user={'id':me,'email':'fixture@example.invalid','aud':'authenticated','role':'authenticated','created_at':'2026-12-31T00:00:00Z','app_metadata':{},'user_metadata':{}}
session={'access_token':token,'refresh_token':'fixture','expires_at':int(time.time())+3600,'expires_in':3600,'token_type':'bearer','user':user}
members=[{'id':me,'name':'Fixture Athlete','accepted':True},{'id':friend,'name':'Gym Buddy','accepted':True}]
rooms=[{'id':direct,'title':None,'owner':me,'accepted':True,'members':members,'session':None},
       {'id':group,'title':'Training Crew','owner':me,'accepted':True,'members':members,'session':None},
       {'id':pending,'title':None,'owner':friend,'accepted':False,'members':[{**members[0],'accepted':False},members[1]],'session':None}]
directory={'code':'TESTCODE','rooms':rooms}
base=os.getenv('GYMQUEST_CHAT_URL','http://127.0.0.1:4182/')
now=lambda:datetime.now(timezone.utc).isoformat()

with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_EXECUTABLE','/tmp/chromium'),args=['--no-sandbox','--disable-dev-shm-usage'])
 for width,theme in [(320,'dark'),(430,'light'),(1280,'dark')]:
  messages={direct:[{'id':1,'sender':friend,'sent':now(),'body':'Fixture hello'}],group:[{'id':1,'sender':friend,'sent':now(),'body':'Fixture group hello'}]}
  reads=[];sends=[];errors=[]
  def handle(route):
   req=route.request
   cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'}
   if req.method=='OPTIONS':return route.fulfill(status=204,headers=cors)
   name=req.url.split('/rpc/')[-1].split('?')[0]
   data=req.post_data_json if req.method=='POST' else {}
   if name=='gymquest_cache_key':body=base64.b64encode(b'0'*32).decode()
   elif name=='gymquest_social':
    op=data['op'];args=data.get('args',{})
    if op=='read':
     key=args['room'];reads.append(key);assert key in messages,'unauthorized room read'
     body=messages[key]
    elif op=='send':
     key=args['room'];assert key in messages;sends.append((key,args['body']))
     messages[key].append({'id':len(messages[key])+1,'sender':me,'sent':now(),'body':args['body']})
     body=directory
    else:body=directory
   elif name=='gymquest_friend_activity':body={'sharing':False,'people':[]}
   elif name=='gymquest_calls':body=None
   elif '/auth/v1/user' in req.url:body=user
   elif 'gymquest_progress' in req.url and req.method=='POST':return route.fulfill(status=201,headers=cors,body='')
   else:body=[]
   route.fulfill(status=200,headers={**cors,'content-type':'application/json'},body=json.dumps(body))
  ctx=browser.new_context(viewport={'width':width,'height':850},color_scheme=theme,reduced_motion='reduce')
  page=ctx.new_page();page.set_default_timeout(5000)
  page.route('http://127.0.0.1:54321/**',handle)
  page.add_init_script("localStorage.setItem('sb-127-auth-token',"+json.dumps(json.dumps(session))+");")
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(base+'#friends')
  page.locator('.socialRoom').filter(has_text='Gym Buddy').click()
  conversation=page.locator('main.container .conversation')
  # The historic regression hid the *parent* container, leaving a mounted but invisible chat.
  expect(conversation).to_be_visible(timeout=4000)
  expect(conversation.get_by_text('Fixture hello',exact=True)).to_be_visible()
  expect(page.locator('#root > header')).not_to_be_visible()
  # Only the full-screen conversation is displayed; its composer must be usable.
  assert conversation.evaluate('(e)=>e.clientHeight>0 && e.getBoundingClientRect().width>0')
  conversation.get_by_label('Message',exact=True).fill('Fixture reply')
  conversation.get_by_label('Message',exact=True).press('Enter')
  expect(conversation.get_by_text('Fixture reply',exact=True)).to_be_visible()
  assert sends==[(direct,'Fixture reply')],sends
  conversation.get_by_role('button',name='Workout and chat details').click()
  expect(conversation.get_by_role('heading',name='Train together')).to_be_visible()
  conversation.get_by_role('button',name='Back to chat').click()
  expect(conversation.get_by_label('Message',exact=True)).to_be_visible()
  conversation.get_by_role('button',name='Back to Friends').click()
  expect(page.locator('#root > header')).to_be_visible()
  expect(page.locator('.socialRoom').filter(has_text='Gym Buddy')).to_be_visible()
  page.get_by_role('button',name='Groups',exact=True).click()
  page.locator('.socialRoom').filter(has_text='Training Crew').click()
  expect(conversation.get_by_text('Fixture group hello')).to_be_visible()
  page.go_back()
  expect(page.locator('#root > header')).to_be_visible()
  # Direct room URL, used by chat notifications, must also work on cold load.
  page.goto(base+'#friends/'+direct)
  expect(conversation.get_by_text('Fixture hello',exact=True)).to_be_visible()
  page.reload()
  expect(conversation.get_by_text('Fixture hello',exact=True)).to_be_visible()
  page.goto(base+'#friends/'+pending)
  expect(conversation).to_have_count(0)
  assert pending not in reads
  assert not errors,errors
  print('PASS direct chat, send, details, back, group and notification deep link',width,theme,flush=True)
  ctx.close()
 browser.close()
