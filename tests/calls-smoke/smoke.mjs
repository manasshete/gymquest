import serverChromium from '@sparticuz/chromium';
import { chromium } from 'playwright-core';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const db=new PGlite(),read=p=>readFileSync(process.cwd()+'/'+p,'utf8');
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text); create schema extensions; create schema net;
create function extensions.hmac(text,text,text) returns bytea language sql as $$ select convert_to('mock-hmac','UTF8') $$;
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;`);
await db.exec(read('supabase/migrations/202612290002_social.sql'));
await db.exec(read('supabase/migrations/202612290003_push.sql').replace('create extension if not exists pg_net with schema extensions;',''));
await db.exec(read('supabase/migrations/202612300005_calls.sql'));
const a='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',r='11111111-1111-4111-8111-111111111111';
await db.exec(`insert into auth.users(id,email) values ('${a}','a@example.invalid'),('${b}','b@example.invalid');
insert into gq_social.profiles(id,name) values ('${a}','Caller'),('${b}','Friend');
insert into gq_social.rooms(id,owner) values ('${r}','${a}');
insert into gq_social.members values ('${r}','${a}',true),('${r}','${b}',true);`);
const browser=await chromium.launch({executablePath:await serverChromium.executablePath(),headless:true,args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-dev-shm-usage','--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns']});
let queue=Promise.resolve();
try {
  async function page(user) {
    const context=await browser.newContext({permissions:['camera','microphone']});
    await context.route('**/rest/v1/rpc/gymquest_*',async route=>{
      const task=queue.then(async()=>{
        const req=route.request(); const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};
        if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return;}
        const body=req.postDataJSON();
        if(!body){await route.fulfill({status:400,headers:cors,json:{message:'Missing body'}});return;}
        console.log(user.slice(0,1),req.url().split('/').pop(),body.op??'ice');
        try {
          await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
          if(req.url().endsWith('gymquest_call_ice')){
            await db.query("select public.gymquest_call_ice($1::uuid)",[body.room_id]);
            // Local loopback only: use host ICE candidates so no public STUN contact is required.
            await route.fulfill({json:[],headers:cors});return;
          }
          const {rows}=await db.query("select public.gymquest_calls($1,$2::jsonb) as call",[body.op,JSON.stringify(body.args)]);
          await route.fulfill({json:rows[0].call,headers:cors});
        }catch(e){await route.fulfill({status:400,headers:cors,json:{code:'P0001',message:e.message}});}
      });
      queue=task.catch(()=>{});await task;
    });
    await context.addInitScript(()=>{const Peer=window.RTCPeerConnection;window.RTCPeerConnection=class extends Peer{constructor(...a){super(...a);this.addEventListener('icegatheringstatechange',()=>console.log('ICE',this.iceGatheringState));this.addEventListener('icecandidate',e=>console.log('CANDIDATE',e.candidate?.type??'complete'));}}});
    const p=await context.newPage();p.on('console',m=>{if(/^(ICE|CANDIDATE)/.test(m.text()))console.log(user.slice(0,1),m.text())});p.on('pageerror',e=>console.log('PAGE ERROR',e.message));
    await p.goto('http://127.0.0.1:4174/tests/calls-smoke/index.html?user='+user);
    return p;
  }
  const p=await page(a),q=await page(b);
  for(const mode of ['Voice','Video']){
    await p.getByRole('button',{name:mode+' call'}).click();
    try{await q.getByText('Incoming '+mode.toLowerCase()+' call',{exact:true}).waitFor({timeout:35000});}catch(e){console.log('CALLER UI',await p.locator('body').innerText(),'CALLEE UI',await q.locator('body').innerText());throw e;}
    await q.getByRole('button',{name:'Accept',exact:true}).click();
    await p.getByText('Connected',{exact:true}).waitFor({timeout:35000});
    await q.getByText('Connected',{exact:true}).waitFor({timeout:35000});
    for(const page of [p,q])await page.waitForFunction(mode=>{const v=document.querySelector('.callPanel video');return v?.srcObject?.getAudioTracks().some(t=>t.readyState==='live')&&(!mode||v.srcObject?.getVideoTracks().some(t=>t.readyState==='live'))},mode==='Video');
    await p.getByRole('button',{name:'Mute',exact:true}).click();
    await p.getByRole('button',{name:'Unmute',exact:true}).waitFor();
    if(mode==='Video'){await p.getByRole('button',{name:'Camera off',exact:true}).click();await p.getByRole('button',{name:'Camera on',exact:true}).waitFor()}
    await p.getByRole('button',{name:'End',exact:true}).click();
    await q.getByText('Call ended.',{exact:true}).waitFor({timeout:15000});
    await q.getByRole('button',{name:'Dismiss',exact:true}).click();
    console.log(mode+' call connected between two real Chromium WebRTC peers, media tracks arrived, controls and remote hang-up passed (test media).');
  }
  await p.getByRole('button',{name:'Voice call'}).click();
  await q.getByText('Incoming voice call',{exact:true}).waitFor({timeout:35000});
  await q.getByRole('button',{name:'Decline',exact:true}).click();
  await p.getByText('Call declined.',{exact:true}).waitFor({timeout:15000});
  console.log('Decline passed.');
}finally{await browser.close();await db.close();}
