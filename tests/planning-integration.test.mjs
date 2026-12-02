import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pcpArchive,pcpMove,pcpKey} from '../planning/model.js';
import {pcpEnsureTeam,pcpTeamWarnings,pcpLoadActivity} from '../planning/activity-model.js';

function runtime(){
 const code=fs.readFileSync(new URL('../planning/app.js',import.meta.url),'utf8');
 const cut=code.lastIndexOf('HF().catch(');assert.ok(cut>0);
 const sandbox={console,Intl,Date,Math,Map,Set,WeakMap,WeakSet,Promise,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,structuredClone,crypto:globalThis.crypto,setTimeout,clearTimeout,setInterval,clearInterval,navigator:{userAgent:'Planning test'},document:{createElement:()=>({relList:{supports:()=>true}})},window:{},self:{}};
 vm.createContext(sandbox);
 vm.runInContext(code.slice(0,cut)+';globalThis.api={PCPPlanning,DP,W,lu,Ul,ql,Vl,El,initial:td.getSnapshot().data};',sandbox);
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

const activityForm={atividade:'Instalar conjunto de bombeamento',frente:'Tancagem',disciplina:'Mecânica',localAtividade:'Tancagem - eixo B',supervisor:'Ana',foreman:'Paulo',teamNumber:1,start:'2026-12-02',end:'2026-12-04',shift:'AM',plannedQty:100,unit:'%',scheduleChanged:true,shiftChanged:true};
const activityCalendar={'2026-12-02':'AM','2026-12-03':'PM','2026-12-04':'FULL'};
const activityPhases={prep:{days:1,description:'Separar e conferir equipamentos'},fab:{days:1,description:'Fabricar suportes'}};
const usedAssets=[{id:'pump',name:'Bomba',unit:'un',qty:2},{id:'pipe',name:'Tubulação',unit:'m',qty:12}];
test('activity owns one preparation and fabrication regardless of asset count',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);
 assert.equal(s.tasks.length,3);assert.equal(owner.unit,'%');assert.equal(owner.plannedQty,100);assert.deepEqual(JSON.parse(JSON.stringify(owner.planningAssets)),usedAssets);
 assert.equal(owner.planningSupervisor,'Ana');assert.equal(owner.planningForeman,'Paulo');assert.equal(owner.responsavel,'Equipe 01 - Mecânica');assert.equal(owner.frente,'Tancagem');assert.equal(owner.localAtividade,'Tancagem - eixo B');
 assert.equal(s.tasks.find(t=>t.servicePhase==='PREPARATION').planningDescription,activityPhases.prep.description);
});
test('calendar shifts reserve three hours for morning/afternoon and six for full day',()=>{
 const {api,s}=fixture();api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);
 for(const [phase,date,shift,hours] of [['PREPARATION','2026-12-02','AM',3],['FABRICATION','2026-12-03','PM',3],['EXECUTION','2026-12-04','FULL',6]]){const task=s.tasks.find(t=>t.servicePhase===phase);assert.equal(task.teamBookings[date].shift,shift);assert.equal(api.El(task,date).hours,hours);}
});
test('same discipline and team number reuse a single registry entry',()=>{
 const {s}=fixture();const first=pcpEnsureTeam(s,'Mecânica',1),same=pcpEnsureTeam(s,'MECANICA',1),next=pcpEnsureTeam(s,'Mecânica',2),other=pcpEnsureTeam(s,'Elétrica',1);
 assert.equal(first.id,same.id);assert.equal(s.planningTeams.length,3);assert.equal(next.name,'Equipe 02 - Mecânica');assert.equal(other.name,'Equipe 01 - Elétrica');
});
test('leadership, assets, unique teams and shifts survive the actual backup parser',()=>{
 const {api,s,data}=fixture();const owner=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources),parsed=api.lu(data).sheets[0],saved=parsed.tasks.find(t=>t.id===owner.id);
 assert.equal(saved.planningForeman,'Paulo');assert.equal(saved.planningSupervisor,'Ana');assert.equal(parsed.planningTeams[0].name,'Equipe 01 - Mecânica');assert.equal(saved.planningAssets.length,2);assert.equal(saved.teamBookings['2026-12-04'].shift,'FULL');
});
test('editing just assets preserves all daily quantities, execution, baseline and hours',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);owner.dailyExec['2026-12-04']=40;owner.teamBookings['2026-12-04']={hours:2,shift:'AM'};
 const before=JSON.stringify(s.tasks.map(t=>[t.dailyPlan,t.dailyExec,t.baselinePlan,t.teamBookings]));
 const loaded=pcpLoadActivity(s,owner);api.PCPPlanning.saveActivityForm(s,owner.id,loaded.form,loaded.calendar,loaded.phases,[{id:'pump',name:'Bomba',unit:'un',qty:5}],[],resources);
 assert.equal(JSON.stringify(s.tasks.map(t=>[t.dailyPlan,t.dailyExec,t.baselinePlan,t.teamBookings])),before);assert.equal(owner.planningAssets[0].qty,5);
});
test('quick calendar can skip a date and assets never add their own dates or tasks',()=>{
 const {api,s}=fixture();const calendar={'2026-12-02':'AM','2026-12-04':'PM'},phases={prep:{days:0,description:''},fab:{days:0,description:''}},owner=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,calendar,phases,usedAssets,[],resources);
 assert.deepEqual([...owner.activeDays],['2026-12-02','2026-12-04']);assert.equal(s.tasks.length,1);assert.equal(owner.planningAssets.length,2);
});
test('opposite shifts allow reuse of the same team; overlapping shifts produce advisory',()=>{
 const {api,s}=fixture(),phases={prep:{days:0,description:''},fab:{days:0,description:''}},form={...activityForm,start:'2026-12-02',end:'2026-12-02'};
 const first=api.PCPPlanning.saveActivityForm(s,undefined,form,{'2026-12-02':'AM'},phases,usedAssets,[],resources),second=api.PCPPlanning.saveActivityForm(s,undefined,{...form,atividade:'Outra atividade'},{'2026-12-02':'PM'},phases,usedAssets,[],resources);
 assert.equal(pcpTeamWarnings(s,first).length,0);second.teamBookings['2026-12-02'].shift='AM';assert.ok(pcpTeamWarnings(s,first)[0].includes('sem bloqueio'));assert.equal(s.planningTeams.length,1);
});
