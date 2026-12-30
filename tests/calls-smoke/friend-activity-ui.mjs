import { chromium } from 'playwright-core';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const db=new PGlite(), read=p=>readFileSync(p,'utf8');
const a='aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', b='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb', c='cccccccc-cccc-4ccc-accc-cccccccccccc';
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
for(const path of ['202612290001_progress','202612290002_social','202612310001_friend_activity'])await db.exec(read('supabase/migrations/'+path+'.sql'));
await db.exec(`insert into auth.users(id,email) values ('${a}','me@example.invalid'),('${b}','friend@example.invalid'),('${c}','other@example.invalid');
insert into gq_social.profiles(id,name) values ('${a}','Myself'),('${b}','Top Friend'),('${c}','Private Friend');
insert into gq_social.rooms(id,owner) values ('11111111-1111-4111-8111-111111111111','${a}'),('22222222-2222-4222-8222-222222222222','${a}');
insert into gq_social.members values ('11111111-1111-4111-8111-111111111111','${a}',true),('11111111-1111-4111-8111-111111111111','${b}',true),('22222222-2222-4222-8222-222222222222','${a}',true),('22222222-2222-4222-8222-222222222222','${c}',true);
insert into gq_social.friend_activity(person,sharing,live,live_until) values ('${b}',true,'{"name":"Push","exercises":["Bench"]}',now()+interval '2 minutes');
insert into public.gymquest_progress(user_id,entry_key,payload) values
('${b}','log:1','{"day":"2026-12-31","workout":{"name":"Legs","moves":[{"name":"Squat"}]},"done":["0-0"]}'),
('${b}','check:2026-12-30:water','true'),('${a}','check:2026-12-30:water','true');`);
await db.query("select set_config('request.jwt.claim.sub',$1,false)",[a]);
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:820}});
 await context.route('**/rest/v1/rpc/gymquest_friend_activity',async route=>{
  const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'POST, OPTIONS'};
  if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return}
  const body=route.request().postDataJSON();
  try{const {rows}=await db.query('select public.gymquest_friend_activity($1,$2,$3::jsonb) result',[body.op,body.share??null,body.activity?JSON.stringify(body.activity):null]);
   await route.fulfill({json:rows[0].result,headers:cors});
  }catch(e){await route.fulfill({status:400,json:{message:e.message},headers:cors})}
 });
 const page=await context.newPage();
 await page.goto('http://127.0.0.1:4176/tests/calls-smoke/friend-activity.html');
 await page.getByText('110 XP',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Off',exact:true}).click();
 await page.getByText('10 XP',{exact:true}).waitFor();
 const ranked=await page.locator('.activityRank').allTextContents();
 if(!ranked[0].includes('Top Friend')||!ranked[1].includes('Myself'))throw Error('Incorrect XP ordering');
 await page.getByRole('button',{name:/Top Friend.*110 XP/}).click();
 await page.getByText('Training now: Push').waitFor();
 await page.getByText('Squat',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Leaderboard & friends'}).click();
 await page.getByRole('button',{name:/Private Friend/}).click();
 await page.getByText("This friend hasn't enabled workout activity sharing.").waitFor();
 await page.getByRole('button',{name:'Leaderboard & friends'}).click();
 await page.getByRole('button',{name:'On',exact:true}).click();
 await page.getByRole('button',{name:'Off',exact:true}).waitFor();
 if(await page.getByText('10 XP',{exact:true}).count())throw Error('Opt-out ranking not removed');
 console.log('Friend activity UI: mobile XP ordering, opt-in, live & recent profile, private profile, opt-out passed.');
}finally{await browser.close();await db.close();}
