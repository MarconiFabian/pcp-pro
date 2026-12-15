import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {pcpArchive,pcpMove,pcpKey,pcpRestore} from '../planning/model.js';
import {pcpEnsureTeam,pcpTeamWarnings,pcpLoadActivity} from '../planning/activity-model.js';
import {saveStock,stockBalance,stockEvents} from '../planning/stock-model.js';
import {createProject,createSchedule,projectScope} from '../planning/project-model.js';
import {saveLabor,laborSummary,assetActualIndex,plannedHH} from '../planning/labor-model.js';
import {recalculateProductivity} from '../planning/productivity-model.js';
import {assetDayStats,assetInput} from '../planning/asset-model.js';
import {addTeamMap,saveTeamPositions,teamMapAgenda,teamMapConflicts} from '../planning/team-map-model.js';
import {linkedScaffoldCards,timelineDayCells} from '../planning/timeline-day-model.js';
import {projectSuggestions} from '../planning/suggestions-model.js';
import {importPeople,projectPeople,saveWorkforceTeam,teamPeople,taskPeople,workforceConflicts} from '../planning/workforce-model.js';

test('nominal workforce, team leaders and frozen activity membership survive native persistence',()=>{const {api,s,data}=fixture();importPeople(s,[['Nome','Matrícula','Função'],['Pessoa A','001','Encanador'],['Pessoa B','002','Encanador']],{apply:true});const team=saveWorkforceTeam(s,{discipline:'Mecânica',number:1,memberIds:projectPeople(s).map(p=>p.id),supervisor:'Ana',foreman:'Paulo'});const form={...activityForm,teamNumber:team.number,members:teamPeople(s,team)},first=api.PCPPlanning.saveActivityForm(s,undefined,form,activityCalendar,activityPhases,usedAssets,[],resources);api.PCPPlanning.saveActivityForm(s,undefined,{...form,atividade:'Outra atividade'},activityCalendar,activityPhases,usedAssets,[],resources);const restored=api.lu(data),sheet=restored.sheets[0];assert.equal(projectPeople(sheet).length,2);assert.equal(sheet.planningTeams[0].supervisor,'Ana');assert.equal(teamPeople(sheet,sheet.planningTeams[0]).length,2);assert.equal(taskPeople(sheet.tasks.find(t=>t.id===first.id)).length,2);assert.equal(JSON.parse(sheet.tasks.find(t=>t.id===first.id).planningCrew)[0].count,2);assert.ok(workforceConflicts([sheet]).length>0);});

test('saved suggestion memory survives the native backup parser after the source activity is removed',()=>{const {api,s,data}=fixture();api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);const expected=projectSuggestions([s]);s.tasks=[];const restored=api.lu(data).sheets[0],found=projectSuggestions([restored]);assert.deepEqual(found.supervisor,expected.supervisor);assert.deepEqual(found.foreman,expected.foreman);assert.deepEqual(found.activity,expected.activity);assert.deepEqual(found.local,expected.local);assert.ok(found.supervisor.includes('Ana'));});

test('formed crew, fractional hours, role templates and confirmed HHT survive the native parser',()=>{
 const {api,s,data}=fixture(),crew=[{role:'Encanador',count:4,kind:'direct'}],ph={prep:{days:0,description:''},fab:{days:0,description:''}},f={...activityForm,assetTracking:true,hours:'7.5',crew};
 const t=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,[{id:'crew-pipe',name:'Tubulação',unit:'m',qty:120}],[],resources);
 assert.equal(t.planningHours,7.5);assert.equal(t.teamBookings['2026-12-02'].hours,3.75);assert.equal(JSON.parse(s.planningTeams[0].crew)[0].count,4);
 api.FP(s,t,'2026-12-02',20,'','','none','');saveLabor(s,t,'2026-12-02',[{role:'Encanador',count:4,hours:3.75}],{[t.id]:15});
 data.projects.find(p=>p.id===s.projectId).defaultHours=8.8;const restored=api.lu(data),saved=restored.sheets[0].tasks.find(x=>x.id===t.id);assert.equal(saved.planningHours,7.5);assert.equal(laborSummary(restored.sheets[0],saved).actual,15);assert.equal(restored.projects.find(p=>p.id===s.projectId).defaultHours,8.8);assert.equal(restored.sheets[0].planningRoles.includes('Encanador'),true);
});
test('activity may have just supervisor and foreman without a created team or invented headcount',()=>{
 const {api,s,data}=fixture(),f={...activityForm,assetTracking:true,teamNumber:'',crew:[],hours:'',projectHours:8},ph={prep:{days:0,description:''},fab:{days:0,description:''}};
 const t=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,[{id:'unformed',name:'Tubulação',unit:'m',qty:120}],[],resources);assert.equal(t.planningSupervisor,'Ana');assert.equal(t.planningForeman,'Paulo');assert.equal(s.planningTeams?.length||0,0);assert.equal(t.planningHours,8);assert.equal(laborSummary(s,t).planned,null);assert.doesNotThrow(()=>api.lu(data));
});
test('native daily hours confirmed before unifying an old task remain attached to the same activity',()=>{
 const {api,s}=fixture();const t=api.DP(s,{atividade:'Legado',frente:'HT',disciplina:'Mecânica',responsavel:'Supervisor',localAtividade:'Área A',unit:'m',plannedQty:100,start:'2026-12-02',end:'2026-12-04',selectedDays:['2026-12-02','2026-12-03','2026-12-04']});saveLabor(s,t,'2026-12-02',[{role:'Encanador',count:2,hours:6}],{});const loaded=pcpLoadActivity(s,t);loaded.form.hours=8;api.PCPPlanning.saveActivityForm(s,t.id,loaded.form,loaded.calendar,loaded.phases,loaded.assets,[],resources);assert.equal(laborSummary(s,t).actual,12);assert.equal(s.planningLabor[0].groupId,t.serviceGroupId);
});
test('recalculated per-asset rate, HH share and dates persist with the original actual and baseline',()=>{
 const {api,s,data}=fixture(),ph={prep:{days:0,description:''},fab:{days:0,description:''}},f={...activityForm,assetTracking:true,crew:[{role:'Encanador',count:4,kind:'direct'}],hours:6};
 const t=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,[{id:'rate-pipe',name:'Tubulação',unit:'m',qty:120}],[],resources),baseline=JSON.stringify(t.baselinePlan);recalculateProductivity(s,t.id,{mode:'keepRate',from:'2026-12-02',rate:1,share:100,hours:8,crew:f.crew});const saved=api.lu(data).sheets[0].tasks.find(x=>x.id===t.id);assert.equal(saved.planningProductivity,1);assert.equal(saved.planningLaborShare,100);assert.equal(saved.planningHours,8);assert.equal(JSON.stringify(saved.baselinePlan),baseline);
});

test('projects and multiple schedules persist through the native backup parser without losing old execution',()=>{
 const {api,s,data}=fixture();const originalProject=s.projectId;
 const task=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);task.dailyExec['2026-12-04']=20;
 const b=createProject(data,{name:'Nova obra independente',client:'Cliente teste',fronts:'Área B',start:'2026-12-03'});
 createSchedule(data,{projectId:b.id,name:'Montagem complementar',start:'2026-12-07'});
 const restored=api.lu(data);assert.equal(restored.projects.find(p=>p.id===b.id).client,'Cliente teste');assert.equal(restored.sheets.filter(s=>s.projectId===b.id).length,2);assert.ok(restored.sheets.filter(s=>s.projectId===b.id).every(s=>s.tasks.length===0));assert.equal(restored.sheets.find(s=>s.projectId===originalProject).tasks.find(t=>t.id===task.id).dailyExec['2026-12-04'],20);
});

test('shared stock links and native day execution survive the actual backup parser',()=>{
 const {api,s,data}=fixture();const stock=saveStock(s,{type:'Tubulação',fluid:'ACI',front:'HT',local:'2º Piso HT',unit:'m',qty:300,weight:1});
 const f={...activityForm,assetTracking:true,frente:'HT',localAtividade:'2º Piso HT',start:'2026-12-03',end:'2026-12-04',scheduleChanged:true},ph={prep:{days:0,description:''},fab:{days:0,description:''}},cal={'2026-12-03':'FULL','2026-12-04':'FULL'};
 const first=api.PCPPlanning.saveActivityForm(s,undefined,f,cal,ph,[{id:'stock-a',stockId:stock.id,name:'Tubulação ACI',unit:'m',qty:120}],[],resources);
 api.PCPPlanning.saveActivityForm(s,undefined,{...f,teamNumber:2},cal,ph,[{id:'stock-b',stockId:stock.id,name:'Tubulação ACI',unit:'m',qty:90}],[],resources);
 api.FP(s,first,'2026-12-03',30,'','','none','');
 const b=stockBalance(s,stock);assert.equal(b.executed,30);assert.equal(b.pending,180);assert.equal(b.available,90);
 first.planningSupervisor='Outro supervisor';const restored=api.lu(data).sheets[0];assert.equal(restored.planningStocks[0].id,stock.id);assert.equal(restored.tasks.find(t=>t.id===first.id).planningStockId,stock.id);assert.equal(stockEvents(restored,stock).find(e=>e.taskId===first.id&&e.date==='2026-12-03').people.supervisor,'Ana');
 const loaded=pcpLoadActivity(restored,restored.tasks.find(t=>t.id===first.id));assert.equal(loaded.assets[0].stockId,stock.id);assert.equal(stockBalance(restored,stock).available,90);
});

test('archiving linked work releases reservations and restore restores the same stock reference',()=>{
 const {api,s}=fixture();const stock=saveStock(s,{type:'Cabo',fluid:'Circuito A',front:'Tancagem',local:activityForm.localAtividade,unit:'m',qty:100,weight:1}),f={...activityForm,assetTracking:true},ph={prep:{days:0,description:''},fab:{days:0,description:''}};
 const t=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,[{id:'cable',stockId:stock.id,name:'Cabo',unit:'m',qty:40}],[],resources);
 assert.equal(stockBalance(s,stock).available,60);pcpArchive(s,new Set([t.id]));const trash=s.planningTrash.at(-1);assert.equal(stockBalance(s,stock).available,100);pcpRestore(s,trash.id);assert.equal(stockBalance(s,stock).available,60);
});

function runtime(){
 const code=fs.readFileSync(new URL('../planning/app.js',import.meta.url),'utf8');
 const cut=code.lastIndexOf('HF().catch(');assert.ok(cut>0);
 const sandbox={console,Intl,Date,Math,Map,Set,WeakMap,WeakSet,Promise,URL,URLSearchParams,TextEncoder,TextDecoder,AbortController,structuredClone,crypto:globalThis.crypto,setTimeout,clearTimeout,setInterval,clearInterval,navigator:{userAgent:'Planning test'},document:{createElement:()=>({relList:{supports:()=>true}})},window:{},self:{}};
 vm.createContext(sandbox);
 vm.runInContext(code.slice(0,cut)+';globalThis.api={PCPPlanning,DP,W,lu,Ul,ql,Vl,El,FP,Dl,rl,il,GP,nl,Uc,initial:td.getSnapshot().data};',sandbox);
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


test('individual assets use distinct native execution records, units and quantities',()=>{
 const {api,s,data}=fixture(),f={...activityForm,assetTracking:true},ph={prep:{days:0,description:''},fab:{days:0,description:''}};
 const owner=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,usedAssets,[],resources),tasks=s.tasks.filter(t=>t.planningAssetId);
 assert.equal(tasks.length,2);assert.equal(owner.planningAssetTracking,true);assert.deepEqual(tasks.map(t=>[t.serviceName,t.unit,t.plannedQty]),[['Bomba','un',2],['Tubulação','m',12]]);
 assert.deepEqual(Object.values(tasks[0].dailyPlan),[1,0,1]);assert.deepEqual(Object.values(tasks[1].dailyPlan),[3,3,6]);
 api.FP(s,tasks[0],'2026-12-02',1,'','','none','');assert.equal(tasks[1].dailyExec['2026-12-02'],undefined);
 const restored=api.lu(data).sheets[0];assert.equal(restored.tasks[0].planningAssetId,'pump');assert.equal(restored.tasks[0].planningAssetWhole,true);assert.equal(restored.tasks[0].dailyExec['2026-12-02'],1);
 assert.equal(api.Dl(s,owner.responsavel,'2026-12-02').total,3);
 assert.throws(()=>api.FP(s,tasks[0],'2026-12-02',.5,'','','none',''),/inteira/);
});
test('individual tracking keeps preparation and fabrication once per activity',()=>{
 const {api,s}=fixture();api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true},activityCalendar,activityPhases,usedAssets,[],resources);
 assert.equal(s.tasks.filter(t=>t.planningAssetId).length,2);assert.equal(s.tasks.filter(t=>t.servicePhase==='PREPARATION').length,1);assert.equal(s.tasks.filter(t=>t.servicePhase==='FABRICATION').length,1);assert.doesNotThrow(()=>api.Ul(s));
});
test('unrelated edits in individual mode preserve quantities, executions and baseline',()=>{
 const {api,s}=fixture(),f={...activityForm,assetTracking:true},ph={prep:{days:0,description:''},fab:{days:0,description:''}};
 const owner=api.PCPPlanning.saveActivityForm(s,undefined,f,activityCalendar,ph,usedAssets,[],resources);api.FP(s,owner,'2026-12-02',1,'','','none','');const before=JSON.stringify(s.tasks.map(t=>[t.dailyPlan,t.dailyExec,t.baselinePlan]));
 const loaded=pcpLoadActivity(s,owner);api.PCPPlanning.saveActivityForm(s,owner.id,{...loaded.form,supervisor:'Maria'},loaded.calendar,loaded.phases,loaded.assets,[],resources);assert.equal(JSON.stringify(s.tasks.map(t=>[t.dailyPlan,t.dailyExec,t.baselinePlan])),before);
});
test('aggregate historical execution is never guessed between two new assets',()=>{
 const {api,s}=fixture();const owner=api.PCPPlanning.saveActivityForm(s,undefined,activityForm,activityCalendar,activityPhases,usedAssets,[],resources);owner.dailyExec['2026-12-04']=40;const loaded=pcpLoadActivity(s,owner);
 assert.throws(()=>api.PCPPlanning.saveActivityForm(s,owner.id,{...loaded.form,assetTracking:true},loaded.calendar,loaded.phases,loaded.assets,[],resources),/execução anterior/);assert.equal(owner.dailyExec['2026-12-04'],40);
});

test('removing and restoring an unexecuted asset preserves valid links and the asset is editable again',()=>{
 const {api,s}=fixture(),ph={prep:{days:0,description:''},fab:{days:0,description:''}};
 const owner=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true},activityCalendar,ph,usedAssets,[],resources),loaded=pcpLoadActivity(s,owner);
 const saved=api.PCPPlanning.saveActivityForm(s,owner.id,loaded.form,loaded.calendar,loaded.phases,[loaded.assets[1]],[],resources);assert.equal(s.tasks.filter(t=>t.planningAssetId).length,1);assert.doesNotThrow(()=>api.Ul(s));
 pcpRestore(s,s.planningTrash.at(-1).id);assert.equal(pcpLoadActivity(s,saved).assets.length,2);assert.doesNotThrow(()=>api.Ul(s));
});

test('one activity keeps the same weighted progress in the card, dashboard and curve',()=>{
 const {api,s}=fixture(),date='2026-12-02';
 const make=(asset,qty,weight,unit)=>({id:asset,name:asset,qty,weight,unit});
 const root=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true},activityCalendar,
  {prep:{days:0,description:''},fab:{days:0,description:''}},
  [make('Tubulação',120,9,'m'),make('Válvula',2,1,'un')],[],resources);
 api.FP(s,root,date,120,'','','none','');
 const report=api.rl(s);
 assert.equal(report.activities,1);
 assert.equal(report.average,90);
 assert.equal(api.il(s).at(-1).executed,90);
 assert.equal(report.units.length,2);
 const base=api.GP(s)['Base atividades'],headers=base[3],row=base[4];
 assert.equal(row[headers.indexOf('SUPERVISOR')],'Ana');
 assert.equal(row[headers.indexOf('ENCARREGADO')],'Paulo');
 assert.equal(row[headers.indexOf('ATIVIDADE / SERVIÇO')],'Tubulação');
});

test('native backup keeps the original daily target and the actual index stays precise',()=>{
 const {api,s,data}=fixture(),date='2026-12-02',crew=[{role:'Encanador',count:4,kind:'direct'}];
 const root=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true,crew},
  activityCalendar,{prep:{days:0,description:''},fab:{days:0,description:''}},
  [{id:'pipe',name:'Tubulação',qty:120,unit:'m'}],[],resources);
 const target=root.dailyPlan[date];
 api.FP(s,root,date,1,'','','none','');
 saveLabor(s,root,date,[{role:'Encanador',count:50,hours:6}],{[root.id]:300});
 recalculateProductivity(s,root.id,{mode:'keepRate',from:date,hours:8,rate:1,share:100,crew});
 const saved=api.lu(data).sheets[0],task=saved.tasks.find(t=>t.id===root.id);
 assert.equal(task.dailyPlan[date],1);
 assert.equal(assetDayStats(task,[date]).planned,target);
 assert.equal(assetInput(task,date,50,'percent'),target/2);
 assert.equal(assetActualIndex(saved,task,date).productivity,1/300);
});

test('a moved pending day carries its actual planning overrides',()=>{
 const {api,s}=fixture(),from='2026-12-02',to='2026-12-07';
 const task=api.DP(s,{...form,unit:'m',plannedQty:24,start:from,end:from,selectedDays:[from]});
 task.teamBookings={[from]:{shift:'AM',hours:3}};
 task.planningCrew=JSON.stringify([{role:'Encanador',count:4}]);
 task.planningCrewByDay=JSON.stringify({[from]:[{role:'Encanador',count:2}]});
 task.planningRateByDay=JSON.stringify({[from]:{rate:2,share:100}});
 pcpMove(s,new Set([pcpKey(task.id,from)]),to);
 assert.equal(plannedHH(task,to,'total',s),6);
 assert.equal(task.teamBookings[to].shift,'AM');
 assert.equal(JSON.parse(task.planningRateByDay)[to].rate,2);
 assert.equal(JSON.parse(task.planningCrewByDay)[from],undefined);
});

test('two overlapping assets cannot claim 160 percent of the same crew on one date',()=>{
 const {api,s}=fixture(),date='2026-12-02',crew=[{role:'Encanador',count:4,kind:'direct'}];
 const root=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true,crew},
  activityCalendar,{prep:{days:0,description:''},fab:{days:0,description:''}},
  ['a','b'].map(id=>({id,name:id,unit:'m',qty:120})),[],resources);
 const other=s.tasks.find(t=>t.id!==root.id);
 root.planningLaborShare=20;
 other.planningLaborShare=20;
 const options={mode:'dayRate',date,from:date,hours:3,rate:1,share:80,crew,settlement:'keepDates'};
 recalculateProductivity(s,root.id,options);
 const before=JSON.stringify(s);
 assert.throws(()=>recalculateProductivity(s,other.id,options),/supera 100%/);
 assert.equal(JSON.stringify(s),before);
});

test('archived quantities persist and a copied schedule does not double count actual work or reserve stock',()=>{
 const {api,s,data}=fixture(),date='2026-12-02';
 const stock=saveStock(s,{type:'Cabo',front:'Tancagem',local:activityForm.localAtividade,unit:'m',qty:100,weight:1});
 const root=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true},
  activityCalendar,{prep:{days:0,description:''},fab:{days:0,description:''}},
  [{id:'cable',stockId:stock.id,name:'Cabo',unit:'m',qty:40}],[],resources);
 api.FP(s,root,date,10,'','','none','');
 const copy=api.PCPPlanning.copySchedulePlan(s);
 copy.id='copy';
 data.sheets.push(copy);
 assert.equal(stockBalance(projectScope(data,s),stock).executed,10);
 assert.equal(stockBalance(projectScope(data,s),stock).pending,30);
 pcpArchive(s,new Set([root.id]));
 assert.equal(stockBalance(projectScope(data,s),stock).executed,10);
 assert.equal(stockBalance(projectScope(data,s),stock).available,90);
 pcpRestore(s,s.planningTrash[0].id);
 assert.equal(stockBalance(projectScope(data,s),stock).executed,10);
});

test('a shared crane warns across schedules in the same project',()=>{
 const {api,s,data}=fixture(),date='2026-12-02';
 s.resourcePool=[{id:'crane',name:'Guindaste',qty:1}];
 const task=api.DP(s,{...form,unit:'m',plannedQty:24,start:date,end:date,selectedDays:[date]});
 task.dailyResources[date]=[{resId:'crane',shift:'FULL'}];
 const other=structuredClone(s);
 other.id='other';
 data.sheets.push(other);
 assert.equal(api.Uc(s).length,0);
 assert.equal(api.Uc(projectScope(data,s,{includeArchived:false})).length,2);
 other.tasks[0].dailyResources[date][0].shift='PM';
 task.dailyResources[date][0].shift='AM';
 assert.equal(api.Uc(projectScope(data,s,{includeArchived:false})).length,0);
});

test('an existing front is reused on save and legacy spelling matches the native filter',()=>{
 const {api,s,data}=fixture();
 if (!s.locations.includes('HT')) s.locations.push('HT');
 const task=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,frente:'  ht  '},
  activityCalendar,{prep:{days:0,description:''},fab:{days:0,description:''}},[],[],resources);
 assert.equal(task.frente,'HT');
 task.frente=' ht ';
 const found=api.nl(s,{...data,searchQuery:'',filterFrente:'HT',filterDisciplina:'ALL',filterResponsible:'ALL',
  filterStatus:'ALL',filterFrom:'',filterTo:'',filterAlert:'ALL'});
 assert.equal(found.length,1);
});

test('team maps survive native backup with project, date and shift isolation',()=>{
 const {api,s,data}=fixture(),date='2026-12-02';
 const project=data.projects.find(item=>item.id===s.projectId);
 const image={image:'data:image/png;base64,YQ==',width:1,height:1};
 const ht=addTeamMap(project,{...image,name:'HT · 2º piso'});
 const tank=addTeamMap(project,{...image,name:'Tancagem'});
 const team={teamId:'team-1',name:'Equipe 01 - Mecânica',x:.25,y:.5};
 saveTeamPositions(project,ht.id,date,'AM',[team],'[]');
 const noon=teamMapConflicts(project.planningMaps,tank.id,date,'PM',[team]);
 assert.deepEqual(noon,[]);
 const full=teamMapConflicts(project.planningMaps,tank.id,date,'FULL',[team]);
 assert.deepEqual(full,[{teamId:team.teamId,plant:ht.name,shift:'AM'}]);
 assert.deepEqual(teamMapConflicts(project.planningMaps,tank.id,'2026-12-03','FULL',[team]),[]);
 assert.throws(()=>saveTeamPositions(project,ht.id,date,'AM',[],'[]'),/posições salvas mudaram/);
 saveTeamPositions(project,tank.id,date,'FULL',[team]);
 const other=createProject(data,{name:'Projeto isolado',start:date});
 const restored=api.lu(data);
 assert.equal(restored.projects.find(item=>item.id===other.id).planningMaps,undefined);
 assert.equal(JSON.stringify(restored.projects.find(item=>item.id===project.id).planningMaps),JSON.stringify(project.planningMaps));
});

test('map agenda shows a multi-asset activity once and respects shifts and named leaders',()=>{
 const {api,s}=fixture(),date='2026-12-02';
 const owner=api.PCPPlanning.saveActivityForm(s,undefined,{...activityForm,assetTracking:true},activityCalendar,
  {prep:{days:0,description:''},fab:{days:0,description:''}},
  [{id:'pipe',name:'Tubulação',unit:'m',qty:120},{id:'valve',name:'Válvula',unit:'un',qty:12}],[],resources);
 const team=s.planningTeams.find(item=>item.id===owner.planningTeamId);
 assert.equal(teamMapAgenda([s],team,date,'PM').length,0);
 const agenda=teamMapAgenda([s],team,date,'AM');
 assert.equal(agenda.length,1);
 assert.equal(agenda[0].supervisor,'Ana');
 assert.equal(agenda[0].foreman,'Paulo');
 assert.equal(agenda[0].name,activityForm.atividade);
});

test('same-day preparation, scaffold and equipment create independent compact cards below execution',()=>{
 const {api,s,data}=fixture(),date='2026-12-04';
 const settings={...activityForm,assetTracking:true,separateStages:true,start:date,end:date};
 const phases={prep:{days:1,start:date,together:true,description:'Preparar tubos'},fab:{days:0,description:''}};
 const scaffolds=[{id:'a',name:'Andaime A',mount:{start:date,end:date,team:'Equipe de andaime',together:true},
   dismantle:{start:date,end:date,team:'Equipe de andaime',together:true}}];
 s.resourcePool=[{id:'munck',name:'Munck',qty:2}];
 const root=api.PCPPlanning.saveActivityForm(s,undefined,settings,{[date]:'AM'},phases,
   [{id:'pipe',name:'Tubulação',qty:20,unit:'m'}],scaffolds,{enabled:true,mode:'add',rows:[{resId:'munck',qty:2}]});
 const reopened=api.lu(data).sheets[0],owner=reopened.tasks.find(t=>t.id===root.id),members=reopened.tasks.filter(t=>t.serviceGroupId===owner.serviceGroupId);
 const linked=linkedScaffoldCards(owner,new Map(reopened.tasks.map(task=>[task.id,task])));
 const cell=timelineDayCells(members,linked,new Map([[date,date]]),new Map([['munck','Munck']]),()=>true).get(date);
 assert.equal(cell.main.length,1);
 assert.equal(cell.main[0].task.unit,'m');
 assert.equal(cell.main[0].task.dailyPlan[date],20);
 assert.deepEqual(cell.stages.map(stage=>stage.type),['PREPARATION','MOUNT','DISMANTLE']);
 assert.ok(cell.stages.every(stage=>stage.task.unit==='%'&&stage.task.planningStageTogether===true));
 assert.equal(cell.resources.get('munck|AM').byDate.get(date),2);
 assert.equal(pcpLoadActivity(reopened,owner,{separateStages:true}).phases.prep.together,true);
});

test('unchecked stages reserve their dates, move pending execution over a weekend and do not keep pushing on save',()=>{
 const {api,s,data}=fixture(),friday='2026-12-04',monday='2026-12-07',tuesday='2026-12-08',wednesday='2026-12-09';
 const settings={...activityForm,assetTracking:true,separateStages:true,start:friday,end:monday};
 const original={[friday]:'AM',[monday]:'FULL'};
 const phases={prep:{days:1,start:friday,together:true,description:'Preparar tubos'},fab:{days:0,description:''}};
 const scaffolds=[{id:'a',name:'Andaime A',mount:{start:friday,end:friday,team:'Equipe de andaime',together:false},
   dismantle:{start:tuesday,end:tuesday,team:'Equipe de andaime',together:false}}];
 const assets=[{id:'pipe',name:'Tubulação',qty:30,unit:'m',display:'percent'}];
 const root=api.PCPPlanning.saveActivityForm(s,undefined,settings,original,phases,assets,scaffolds,resources);
 assert.deepEqual(Object.keys(root.dailyPlan),[monday,wednesday]);
 assert.equal(root.dailyPlan[monday],10);
 assert.equal(root.teamBookings[monday].shift,'AM');
 assert.equal(root.dailyPlan[wednesday],20);
 assert.equal(root.unit,'m');
 assert.equal(root.planningAssetDisplay,'percent');
 const backup=api.lu(data).sheets[0],owner=backup.tasks.find(t=>t.id===root.id);
 const loaded=pcpLoadActivity(backup,owner,{separateStages:true});
 assert.deepEqual(loaded.calendar,original);
 const links=Object.fromEntries(owner.scaffoldStages.map(link=>[link.kind,link.taskId]));
 for(const kind of ['mount','dismantle'])scaffolds[0][kind].taskId=links[kind];
 api.PCPPlanning.saveActivityForm(backup,owner.id,loaded.form,loaded.calendar,loaded.phases,loaded.assets,scaffolds,resources);
 assert.deepEqual(Object.keys(owner.dailyPlan),[monday,wednesday]);
 assert.equal(backup.tasks.length,4);
 scaffolds[0].mount.together=true;
 api.PCPPlanning.saveActivityForm(backup,owner.id,loaded.form,loaded.calendar,loaded.phases,loaded.assets,scaffolds,resources);
 assert.deepEqual(Object.keys(owner.dailyPlan),[friday,monday]);
});

test('unchecked preparation moves the remaining quantity after an actual without changing its unit or committed goal',()=>{
 const {api,s}=fixture(),friday='2026-12-04',monday='2026-12-07';
 const settings={...activityForm,assetTracking:true,separateStages:true,start:friday,end:friday};
 const zero={prep:{days:0,description:''},fab:{days:0,description:''}},calendar={[friday]:'AM'};
 const root=api.PCPPlanning.saveActivityForm(s,undefined,settings,calendar,zero,
   [{id:'pipe',name:'Tubulação',qty:20,unit:'m'}],[],resources);
 api.FP(s,root,friday,5,'','','none','');
 const loaded=pcpLoadActivity(s,root,{separateStages:true});
 loaded.phases.prep={days:1,start:friday,together:false,description:'Preparar saldo'};
 api.PCPPlanning.saveActivityForm(s,root.id,loaded.form,loaded.calendar,loaded.phases,loaded.assets,[],resources);
 assert.equal(root.dailyExec[friday],5);
 assert.equal(assetDayStats(root,[friday]).planned,20);
 assert.equal(root.dailyPlan[monday],15);
 assert.equal(root.teamBookings[monday].shift,'AM');
 assert.equal(root.unit,'m');
 const secondEdit=pcpLoadActivity(s,root,{separateStages:true});
 api.PCPPlanning.saveActivityForm(s,root.id,secondEdit.form,secondEdit.calendar,secondEdit.phases,secondEdit.assets,[],resources);
 assert.equal(root.dailyPlan[monday],15);
 assert.equal(root.dailyExec[friday],5);
});

test('rescheduling through an unchecked stage preserves manual daily quantities, punctual hours and resource dates',()=>{
 const {api,s}=fixture(),first='2026-12-07',second='2026-12-08',third='2026-12-09';
 const form={...activityForm,assetTracking:true,separateStages:true,start:first,end:second};
 const zero={prep:{days:0,description:''},fab:{days:0,description:''}};
 s.resourcePool=[{id:'munck',name:'Munck',qty:1}];
 const root=api.PCPPlanning.saveActivityForm(s,undefined,form,{[first]:'FULL',[second]:'FULL'},zero,
   [{id:'pipe',name:'Tubulação',qty:20,unit:'m'}],[],resources);
 root.dailyPlan={[first]:7,[second]:13};
 root.teamBookings[first]={hours:4,shift:'FULL'};
 root.dailyResources[first]=[{resId:'munck',shift:'AM'}];
 const loaded=pcpLoadActivity(s,root,{separateStages:true});
 loaded.phases.prep={days:1,start:first,together:false,description:'Preparar'};
 api.PCPPlanning.saveActivityForm(s,root.id,loaded.form,loaded.calendar,loaded.phases,loaded.assets,[],resources);
 assert.deepEqual({...root.dailyPlan},{[second]:7,[third]:13});
 assert.equal(root.teamBookings[second].hours,4);
 assert.equal(root.dailyResources[first][0].resId,'munck');
 assert.equal(root.dailyResources[second],undefined);
});
