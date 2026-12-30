import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const db = new PGlite();
const read = p => readFileSync(new URL('../../'+p,import.meta.url),'utf8');
try {
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth;
create table auth.users(id uuid primary key,email text);
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create schema vault; create table vault.decrypted_secrets(name text,decrypted_secret text); create schema extensions; create schema net;
create function extensions.hmac(text,text,text) returns bytea language sql as $$ select convert_to('mock-hmac','UTF8') $$;
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;`);
  for (const name of ['202612290002_social.sql','202612290003_push.sql','202612300005_calls.sql','202612310002_call_ring.sql']) await db.exec(read('supabase/migrations/'+name).replace('create extension if not exists pg_net with schema extensions;',''));
  await db.exec(read('tests/calls.sql'));
  await db.exec(read('tests/call-ring.sql'));
  console.log('Existing call security and new call-ring/cancellation tests passed.');
} finally {await db.close()}
