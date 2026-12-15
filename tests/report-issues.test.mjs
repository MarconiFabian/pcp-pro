import test from 'node:test';
import assert from 'node:assert/strict';
import {registerIssue,issuedFiles,requestFor} from '../planning/report-issues.js';
const fixture=()=>[{label:'Equipe',id:'x',report:{project:'X',model:'field',rows:[{qty:8,actual:0}],changes:[],revision:'RASCUNHO',issued:'hoje',logo:'image'}}];
test('PDF, Excel and repeat downloads share the stored revision and original timestamp',async()=>{
 const db=new Map();
 const api={issue:async(project,request_id,payload)=>{
  if(!db.has(request_id))db.set(request_id,structuredClone({revision:db.size+1,issued_at:'2026-12-15T11:00:00Z',request_id,payload}));
  return db.get(request_id);
 }};
 const files=fixture(),issue=()=>registerIssue(api,'p',files,'s');
 const original=await issue();
 files[0].report.issued='amanhã';
 files[0].report.changes=['mudou a comparação'];
 assert.deepEqual(await issue(),original);
 files[0].report.rows[0].actual=3;
 assert.equal((await issue()).revision,2);
 const stored=issuedFiles(original)[0].report;
 assert.equal(stored.revision,'01');
 assert.equal(stored.rows[0].actual,0);
 assert.equal(stored.logo,'image');
 assert.match(stored.issued,/08:00/);
});
test('jsonb ordering does not matter, blank and zero do',async()=>{
 assert.equal(await requestFor({b:0,a:1}),await requestFor({a:1,b:0}));
 assert.notEqual(await requestFor({a:0}),await requestFor({a:null}));
});
test('missing server confirmation does not allocate a local revision',async()=>{
 await assert.rejects(registerIssue({issue:async()=>null},'p',fixture(),'s'),/sem confirmação/);
});
