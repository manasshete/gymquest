import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const read = p=>readFileSync(p,'utf8');
const db = new PGlite();
try {
 await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
 await db.exec(read('supabase/migrations/202612290001_progress.sql'));
 await db.exec(read('supabase/migrations/202612290002_social.sql'));
 await db.exec(read('supabase/migrations/202612310001_friend_activity.sql'));
 await db.exec('begin;'+read('tests/friend-activity.sql')+'rollback;');
 console.log('Friend activity SQL: opt-in, XP, accepted-friend boundary, private fields, timeout, opt-out and removal passed');
} finally { await db.close(); }
