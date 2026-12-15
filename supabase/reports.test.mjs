// PostgreSQL in memory only. No connection to Supabase.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const {PGlite}=createRequire(import.meta.url)(process.argv[2] || '@electric-sql/pglite');
const db=new PGlite();
const owner='00000000-0000-0000-0000-000000000001', member='00000000-0000-0000-0000-000000000002';
const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8');
await db.exec(`
create schema auth;
create role authenticated;
create role anon;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$ select current_setting('app.actor')::uuid $$;
`);
await db.exec(schema);
await db.exec(schema.slice(schema.indexOf('-- PCP REPORTS:')));
await db.exec(`
insert into auth.users values ('${owner}'), ('${member}');
insert into public.pcp_workspaces(user_id,state)
  select id,'{"projects":[{"id":"abc"},{"id":"other"}],"sheets":[{}]}' from auth.users;
set role authenticated;
set app.actor='${owner}';
`);
const get=async q=>(await db.query('select public.'+q+' as data')).rows[0].data;
const issue=(key,project='abc',qty=12)=>get(`issue_pcp_report('${project}', repeat('${key}',64), '{"meta":{"qty":${qty}},"extra":20}')`);
const doc=await issue('a');
assert.equal(doc.revision,1);
assert.equal(doc.author,owner);
assert.deepEqual(await issue('a'),doc);
await assert.rejects(issue('a','abc',10),/diferente/);
await assert.rejects(issue('a','none'),/Salve/);
assert.equal((await issue('b')).revision,2);
assert.equal((await issue('a','other')).revision,1);
await db.exec(`set app.actor='${member}'`);
assert.deepEqual(await get("list_pcp_reports('abc')"),[]);
await db.exec(`reset role; insert into pcp_private.report_members values ('${member}','abc','${owner}'); set role authenticated`);
assert.deepEqual(await get("get_pcp_report('abc',1)"),doc);
assert.deepEqual(await issue('a'),doc);
const latest=await issue('c');
assert.equal(latest.author,member);
assert.equal(latest.revision,3);
const rows=await get("list_pcp_reports('abc',3)");
assert.deepEqual(rows.map(r=>r.revision),[2,1]);
assert.deepEqual(rows[0].payload,{meta:{qty:12}});
assert.deepEqual(await get("list_pcp_reports('other')"),[]);
await db.close();
console.log('PostgreSQL reports OK');
