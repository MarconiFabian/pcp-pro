import {equipmentText,equipmentConflicts} from './equipment-model.js';
import {pcpAdd,pcpRound,pcpAllowed,pcpExecuted} from './model.js';
import {stockBalance,stockLabel,stockArea} from './stock-model.js';
import {reportCurve,progressMembers} from './report-model.js';
import {shareAction} from './share-model.js';
import {crewOf,dayHours,plannedProductivity,assetActualIndex,laborGroup,actualHH,plannedHH} from './labor-model.js';
import {journeyLabel} from './journey-model.js';
import {taskPeople,personKey,workforceConflicts} from './workforce-model.js';
import {linkedScaffoldCards} from './timeline-day-model.js';

export const fields={front:'frente',local:'localAtividade',discipline:'disciplina',team:'responsavel',supervisor:'planningSupervisor',foreman:'planningForeman'};
export const modes={pending:'Saldo a executar',compare:'Previsto × realizado',plan:'Programação vigente',baseline:'Linha de base'};
export const fieldValue=(t,k)=>t[fields[k]]||(k==='team'?'Sem equipe definida':'');
const group=(items,key)=>{
 const result=new Map();
 for(const item of items){const k=key(item);if(!result.has(k))result.set(k,[]);result.get(k).push(item)}
 return result;
};
const sum=(rows,k)=>rows.some(r=>r[k]!=null)?pcpRound(rows.reduce((n,r)=>n+(r[k]??0),0)):null;
const roleKey=(date,role)=>JSON.stringify([date,role]);
export function histogramFor(sheet,entries){
 const staff=new Map(),seen=new Set(),people=new Map();
 for(const {task:t,date} of entries){
  const key=JSON.stringify([laborGroup(t),date]);
  if(seen.has(key))continue;
  seen.add(key);
  const list=taskPeople(t),crew=crewOf(t,date,sheet),hours=dayHours(t,date);
  const byRole=group(list,p=>p.role);
  for(const {role,count} of crew){
   const k=roleKey(date,role);
   if(!staff.has(k))staff.set(k,{date,role,count:0,hh:0});
   const line=staff.get(k),named=(byRole.get(role)||[]).slice(0,count);
   line.count+=count-named.length;
   line.hh+=count*hours;
   for(const p of named){
    const id=date+'|'+personKey(p.registration);
    if(!people.has(id)){line.count++;people.set(id,k)}
   }
  }
 }
 return [...staff.values()].map(r=>({...r,hh:pcpRound(r.hh)})).sort((a,b)=>a.date.localeCompare(b.date)||a.role.localeCompare(b.role));
}
// Observed production over scheduled workdays, including missed days, up to the cutoff.
export function finishEstimate(sheet,date){
 const tasks=[...group(sheet.tasks,laborGroup).values()].flatMap(progressMembers);
 let finish=null,missing=0;
 for(const t of tasks){
  const actual=Object.entries(t.dailyExec||{}).filter(([d])=>d<=date);
  const qty=actual.reduce((a,[,v])=>a+v,0),left=pcpRound(t.plannedQty-qty);
  if(left<=0){const last=actual.filter(([,v])=>v>0).map(([d])=>d).sort().at(-1);if(last&&(!finish||last>finish))finish=last;continue}
  const days=new Set([...(t.activeDays||[]).filter(d=>d<=date),...actual.map(([d])=>d)]);
  if(!qty||!days.size||t.pause){missing++;continue}
  let n=Math.ceil(left*days.size/qty),d=date;
  for(let i=0;n>0&&i<10000;i++){d=pcpAdd(d);if(pcpAllowed(sheet,t,d))n--}
  if(n)missing++;else if(!finish||d>finish)finish=d;
 }
 return {finish:missing?null:finish,missing};
}
export function entriesFor(sheet,options){
 const {start,end,mode}=options;
 const index=new Map(sheet.tasks.map(t=>[t.id,t])),scaffold=new Map();
 for(const t of sheet.tasks)for(const s of linkedScaffoldCards(t,index))scaffold.set(s.task.id,{...s,root:t});
 const entries=[];
 for(const task of sheet.tasks){
  const linked=scaffold.get(task.id);
  const phase=linked?.title||({PREPARATION:'Preparação',FABRICATION:'Fabricação'})[task.servicePhase]||'Execução';
  if(!options.stages&&phase!=='Execução')continue;
  const attrs=Object.fromEntries(Object.keys(fields).map(k=>[k,fieldValue(task,k)]));
  if(Object.keys(fields).some(k=>options[k]&&attrs[k]!==options[k]))continue;
  if(mode==='pending'&&pcpExecuted(task)>=task.plannedQty-.009)continue;
  const days=new Set([...Object.keys(task.dailyPlan||{}),...Object.keys(task.dailyExec||{}),...Object.keys(task.baselinePlan||{}),...Object.keys(task.dailyResources||{})]);
  for(const date of days){
   if(date<start||date>end)continue;
   const planned=task.dailyPlan?.[date]??0,actual=task.dailyExec?.[date]??null,baseline=task.baselinePlan?.[date]??0;
   const pending=pcpRound(Math.max(0,planned-(actual??0)));
   const qty=mode==='baseline'?baseline:mode==='pending'?pending:planned;
   if(qty<=0&&!(mode==='compare'&&(actual!=null||baseline>0))&&!(options.resources&&task.dailyResources?.[date]?.length&&mode!=='baseline'&&planned===0&&actual==null))continue;
   entries.push({...attrs,phase,date,planned,actual,baseline,pending,qty,task,root:linked?.root||task});
  }
 }
 return entries.sort((a,b)=>a.date.localeCompare(b.date)||a.team.localeCompare(b.team)||a.task.atividade.localeCompare(b.task.atividade));
}
export function makeReport(sheet,options,entries){
 const {start,end,mode}=options;
 const warnings=new Set(),seen=new Set(),units=new Map();
 const rows=entries.map(entry=>{
  const {task:t,root,qty,...r}=entry,d=r.date;
  const isFirst=!seen.has(JSON.stringify([laborGroup(t),d]));
  seen.add(JSON.stringify([laborGroup(t),d]));
  const planned=plannedProductivity(sheet,t,{date:d}),actual=assetActualIndex(sheet,t,d);
  const shift=journeyLabel(t,d)||({FULL:'Jornada integral',AM:'Manhã',PM:'Tarde'})[t.teamBookings?.[d]?.shift||t.planningShift||'FULL'];
  const crew=crewOf(t,d,sheet).map(x=>x.count+' '+x.role).join(' · ');
  const stock=sheet.planningStocks?.find(a=>a.id===t.planningStockId);
  const activity=root.serviceGroupName||root.atividade,asset=stock?stockLabel(stock):t.serviceName||t.atividade;
  const equipment=options.resources?(t.dailyResources?.[d]||[]).map(x=>(sheet.resourcePool?.find(a=>a.id===x.resId)?.name||'Recurso')+' '+equipmentText(t,d,x)):[];
  const resources=[...group(equipment,x=>x)].map(([name,all])=>all.length+' × '+name).join(' · ');
  const problem=t.dailyProblems?.[d];
  const instruction=shareAction(sheet,{task:t,date:d,pending:qty});
  const action=qty<=0?(resources?'Disponibilizar recursos':'Sem meta vigente'):r.phase.includes('andaime')?r.phase+' · '+qty+' '+t.unit:instruction.text;
  if(!t.responsavel)warnings.add('Sem equipe · '+activity);
  if(!r.supervisor&&!r.foreman)warnings.add('Sem liderança · '+activity);
  if(instruction.warning&&r.phase==='Execução')warnings.add(activity+' · '+instruction.warning);
  const key=JSON.stringify([asset,t.unit,t.unit==='%'?t.id:'']);
  if(!units.has(key))units.set(key,{asset,unit:t.unit,planned:0,actual:null,pending:0});
  const unit=units.get(key);
  for(const k of ['planned','pending','actual'])if(r[k]!=null)unit[k]=pcpRound((unit[k]??0)+r[k]);
  return {...r,id:laborGroup(root),taskId:t.id,activity,asset,unit:t.unit,shift,crew,resources,action,qty,
   rate:planned?.rate>0?1/planned.rate:null,actualRate:actual?.consumption??null,
   hh:isFirst?plannedHH(t,d,'total',sheet):null,actualHH:isFirst?actualHH(sheet,t,d):null,
   issue:[problem?.category,problem?.note].filter(Boolean).join(' · '),description:t.planningDescription||t.localNotes||''};
 });
 const ids=new Set(entries.map(e=>e.task.id));
 const tasks=sheet.tasks.filter(t=>ids.has(t.id));
 const cutoff=options.reference<end?options.reference:end;
 const curve=reportCurve({tasks}).filter(p=>p.date<=cutoff);
 const last=curve.at(-1);
 const groups=group(entries,e=>laborGroup(e.root));
 let complete=0,late=0;
 for(const items of groups.values()){
   const part=items.filter(e=>e.planned>0);
   if(part.length&&part.every(e=>e.pending===0))complete++;
   else if(part.some(e=>e.date<options.reference&&e.pending>0))late++;
 }
 if(options.resources){
  const equipment=new Set(entries.flatMap(({task,date})=>(task.dailyResources?.[date]||[]).map(b=>b.resId)));
  for(const c of equipmentConflicts(sheet))if(c.iso>=start&&c.iso<=end&&equipment.has(c.res.id))warnings.add(c.res.name+' · '+c.iso.split('-').reverse().join('/')+' · capacidade excedida em '+c.excess+' un.');
 }
 const conflicts=workforceConflicts(options.sheets||[sheet]).filter(c=>c.date>=start&&c.date<=end&&[c.first,c.second].some(x=>x.sheetId===sheet.id&&ids.has(x.taskId)));
 if(conflicts.length)warnings.add(conflicts.length+' conflito(s) de alocação no período. Confira o efetivo.');
 const forecast=finishEstimate({...sheet,tasks},cutoff);
 const stocks=(options.scope||sheet).planningStocks||[];
 const balances=stocks.filter(s=>tasks.some(t=>t.planningStockId===s.id)).map(s=>({name:stockLabel(s),area:stockArea(s),unit:s.unit,total:s.qty,...stockBalance(options.scope||sheet,s)}));
 const summary={activities:groups.size,complete,late,plannedPct:last?.planned??0,actualPct:last?.executed??0,hh:sum(rows,'hh'),actualHH:sum(rows,'actualHH'),finish:forecast.finish,units:[...units.values()]};
 return {start,end,mode,rows,summary,curve,cutoff,balances,histogram:histogramFor(sheet,entries),changes:[],warnings:[...warnings],project:options.project,schedule:sheet.name,author:options.author,issued:options.issued,revision:options.revision,model:options.model,paper:options.paper,team:options.team||'',logo:options.logo};
}
