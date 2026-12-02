import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pcpArchive,pcpMove,pcpKey} from '../planning/model.js';

function runtime(){
 const code=fs.readFileSync(new URL('../planning/app.js',import.meta.url),'utf8');
 const cut=code.lastIndexOf('HF().catch(');assert.ok(cut>0);
 const sandbox={console,Intl,Date,Math,Map,Set,WeakMap,WeakSet,Promise,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,structuredClone,crypto:globalThis.crypto,setTimeout,clearTimeout,setInterval,clearInterval,navigator:{userAgent:'Planning test'},document:{createElement:()=>({relList:{supports:()=>true}})},window:{},self:{}};
 vm.createContext(sandbox);
 vm.runInContext(code.slice(0,cut)+';globalThis.api={PCPPlanning,DP,W,lu,Ul,ql,Vl,initial:td.getSnapshot().data};',sandbox);
 return sandbox.api;
}
function fixture(){const api=runtime(),data=structuredClone(api.initial),s=data.sheets[0];data.sheets=[s];s.tasks=[];return {api,data,s};}
const form={atividade:'Linha A',frente:'HT',disciplina:'Tubulação',localAtividade:'Linha A',responsavel:'Equipe A',equipes:1};
const row={name:'Tubulação',unit:'m',qty:12,start:'2026-12-02',execDays:1,prepDays:1,fabDays:1,prepUnit:'%',fabUnit:'%',prepQty:100,fabQty:100,prepDescription:'Preparar os tubos',fabDescription:'Fabricar os carretéis',weight:1};
const resources={enabled:false,mode:'add',rows:[]};
test('actual legacy adapters save preparation, fabrication and execution as distinct dated stages',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row}],[],[],resources);
 assert.equal(s.tasks.length,3);assert.equal(owner.activeDays[0],'2026-12-04');
 assert.equal(s.tasks.find(t=>t.servicePhase==='PREPARATION').activeDays[0],'2026-12-02');assert.equal(s.tasks.find(t=>t.servicePhase==='FABRICATION').activeDays[0],'2026-12-03');
 assert.doesNotThrow(()=>api.Ul(s));
});
test('new fields and persistent trash survive the actual backup parser',()=>{
 const {api,s,data}=fixture();api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row}],[],[],resources);
 pcpArchive(s,new Set([s.tasks.find(t=>t.servicePhase==='FABRICATION').id]));
 const parsed=api.lu(data),restored=parsed.sheets[0];assert.equal(restored.planningTrash.length,1);assert.equal(restored.tasks.find(t=>t.servicePhase==='PREPARATION').planningDescription,'Preparar os tubos');
});
test('editing other fields preserves an irregular partial plan, actual quantities and baseline',()=>{
 const {api,s}=fixture();let owner=api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row}],[],[],resources);
 owner.dailyExec['2026-12-04']=4;pcpMove(s,new Set([pcpKey(owner.id)]),'2026-12-08');
 const prep=s.tasks.find(t=>t.servicePhase==='PREPARATION'),fab=s.tasks.find(t=>t.servicePhase==='FABRICATION');
 const before=JSON.stringify([owner.dailyExec,owner.dailyPlan,owner.baselinePlan]);
 api.PCPPlanning.pcpSaveActivity(s,owner.id,{...form,atividade:'Linha A revisada'},[{...row,id:owner.id,prepId:prep.id,fabId:fab.id,execDays:2,execStart:'2026-12-04',prepStart:'2026-12-02',fabStart:'2026-12-03'}],[],[],resources);
 assert.equal(JSON.stringify([owner.dailyExec,owner.dailyPlan,owner.baselinePlan]),before);
});
test('legacy execution validator permits execution before unfinished preparation and scaffold',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row,execStart:'2026-12-01'}],[],[{id:'scaffold-1',name:'Andaime A',mount:{start:'2026-12-04',end:'2026-12-04',team:'Equipe Andaime'},dismantle:null,blocks:false,followEnd:false}],resources);
 assert.doesNotThrow(()=>api.ql(s,owner,'2026-12-01'));assert.equal(owner.activeDays[0],'2026-12-01');assert.equal(owner.scaffoldStages[0].blocksExecution,false);
});
test('free planning does not invoke the old automatic dependency scheduler',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row}],[],[],resources),before=structuredClone(s);
 owner.dailyPlan={'2026-12-01':12};owner.activeDays=['2026-12-01'];api.Vl(before,s);assert.equal(owner.activeDays[0],'2026-12-01');
});
test('two assets retain different quantities and units without merging their progress',()=>{
 const {api,s}=fixture();api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row},{...row,name:'Bomba',unit:'un',qty:2,prepDays:0,fabDays:0}],[],[],resources);
 const execution=s.tasks.filter(t=>t.servicePhase==='EXECUTION');assert.equal(execution.length,2);assert.deepEqual(execution.map(t=>[t.unit,t.plannedQty]),[['m',12],['un',2]]);
});
test('preparation and fabrication can be scheduled without an extra execution day',()=>{
 const {api,s,data}=fixture();const owner=api.PCPPlanning.pcpSaveActivity(s,undefined,form,[{...row,execDays:0}],[],[],resources);
 assert.equal(owner.activeDays.length,0);assert.equal(owner.planningExecutionScheduled,false);assert.deepEqual(Object.keys(owner.dailyPlan),[]);
 assert.equal(s.tasks.filter(t=>t.activeDays.length>0).length,2);assert.equal(api.lu(data).sheets[0].tasks.find(t=>t.id===owner.id).planningExecutionScheduled,false);
});
