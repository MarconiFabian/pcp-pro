import {captureDayTargets} from './day-target.js';

// Pure planning operations. Execution, baseline and occurrences are immutable here.
export const PCP_PHASES = { PREPARATION: 'Preparação', FABRICATION: 'Fabricação', EXECUTION: 'Execução' };
export const PCP_ASSETS = [
  ['Bomba','un'],['Motor','un'],['Tubulação','m'],['Carretel / spool','un'],
  ['Válvula','un'],['Cabo elétrico','m'],['Cabo de instrumentação','m'],
  ['Painel elétrico','un'],['Instrumento','un'],['Sensor','un'],['Transmissor','un'],
  ['Suporte','un'],['Estrutura metálica','kg'],['Eletrocalha','m'],['Eletroduto','m'],
  ['Leito de cabos','m'],['Tanque','un'],['Vaso de pressão','un'],['Trocador de calor','un'],
  ['Compressor','un'],['Ventilador','un'],['Filtro','un'],['Transportador','un'],
  ['Redutor','un'],['Acoplamento','un'],['Duto','m'],['Isolamento térmico','m²'],
  ['Revestimento','m²'],['Telha','m²'],['Plataforma','un'],['Escada','un'],['Guarda-corpo','m']
];
export const pcpRound = n => Math.round((n + Number.EPSILON) * 100) / 100;
export const pcpExecuted = task => pcpRound(Object.values(task.dailyExec || {}).reduce((a,b)=>a+b,0));
export const pcpRemaining = task => Math.max(0,pcpRound(task.plannedQty-pcpExecuted(task)));
export function pcpProgressStage(percent){return percent>=100?'complete':percent>=80?'advanced':percent>=50?'middle':percent>0?'early':'zero';}
export function pcpActivityPercent(tasks){
  const planned=tasks.filter(t=>!(t.planningExecutionScheduled===false&&!pcpExecuted(t)));
  const weight=planned.reduce((sum,t)=>sum+(t.serviceWeight||1),0);
  return weight?pcpRound(planned.reduce((sum,t)=>sum+Math.min(100,pcpExecuted(t)/t.plannedQty*100)*(t.serviceWeight||1),0)/weight):0;
}
export function pcpToday() { return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()); }
export function pcpAdd(date, amount=1) {
  const d=new Date(date+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+amount); return d.toISOString().slice(0,10);
}
export function pcpDate(date) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date||'') && !Number.isNaN(Date.parse(date+'T12:00:00Z')) && new Date(date+'T12:00:00Z').toISOString().slice(0,10)===date;
}
export function pcpAllowed(sheet,task,date) {
  const calendar=task.workCalendar;
  if(calendar?.excludedDays?.includes(date)) return false;
  return !!(calendar?.includedDays?.includes(date)||sheet.includeWeekends||![0,6].includes(new Date(date+'T12:00:00Z').getUTCDay()));
}
export function pcpNext(sheet,task,date,{avoidExecution=true}={}) {
  if(!pcpDate(date)) throw Error('Informe uma data válida.');
  for(let i=0;i<10000;i++,date=pcpAdd(date)) {
    if(pcpAllowed(sheet,task,date)&&(!avoidExecution||!Object.hasOwn(task.dailyExec||{},date))) return date;
  }
  throw Error('Não há dia disponível no calendário. Revise os dias excluídos.');
}
export function pcpDays(sheet,start,count,task={}) {
  if(!Number.isInteger(count)||count<1||count>10000) throw Error('Informe uma duração entre 1 e 10.000 dias.');
  const days=[]; let date=start;
  for(let i=0;i<count;i++){date=pcpNext(sheet,task,date,{avoidExecution:false});days.push(date);date=pcpAdd(date);}
  return days;
}
export function pcpRange(sheet,start,end,task={}) {
  if(!pcpDate(start)||!pcpDate(end)||end<start) throw Error('Confira as datas de início e término.');
  const dates=[];for(let d=start;d<=end;d=pcpAdd(d)) {if(dates.length>10000)throw Error('Período muito longo.');if(pcpAllowed(sheet,task,d))dates.push(d);}
  if(!dates.length)throw Error('O período não contém dias de trabalho.');return dates;
}
export function pcpPending(task) {
  let remaining=pcpRemaining(task);const result=[];
  for(const date of Object.keys(task.dailyPlan||{}).sort()) {
    const qty=pcpRound(Math.min(remaining,Math.max(0,(task.dailyPlan[date]||0)-(task.dailyExec?.[date]||0))));
    if(qty>.009){result.push({date,qty});remaining=pcpRound(remaining-qty);}
  }
  return result;
}
export const pcpKey=(id,date='*')=>`${id}|${date}`;
export function pcpEntries(sheet,keys) {
  return sheet.tasks.flatMap(task=>pcpPending(task).filter(({date})=>keys.has(pcpKey(task.id))||keys.has(pcpKey(task.id,date))).map(item=>({...item,task})));
}
function pcpClean(task) {
  task.activeDays=[...new Set([...Object.keys(task.dailyExec||{}),...Object.keys(task.dailyPlan||{}).filter(d=>task.dailyPlan[d]>.009),...Object.keys(task.dailyResources||{}).filter(d=>task.dailyResources[d]?.length),...Object.keys(task.dailyProblems||{}),...Object.keys(task.teamBookings||{})])].sort();
}
function pcpMergeResources(left=[],right=[]) {
  const result=structuredClone(left);
  for(const item of right) {
    const count=right.filter(x=>x.resId===item.resId&&x.shift===item.shift&&x.start===item.start&&x.end===item.end).length;
    if(result.filter(x=>x.resId===item.resId&&x.shift===item.shift&&x.start===item.start&&x.end===item.end).length<count)result.push({...item});
  }
  return result;
}
// Keeps relative working-day spacing, independently for each selected activity group.
export function pcpMove(sheet,keys,target,{overdueOnly=false,today=pcpToday()}={}) {
  if(!pcpDate(target))throw Error('Informe uma data de destino válida.');
  let entries=pcpEntries(sheet,keys).filter(x=>!overdueOnly||x.date<today);
  const groups=new Map();
  for(const entry of entries){const key=entry.task.serviceGroupId||String(entry.task.id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(entry);}
  let moved=0;
  for(const group of groups.values()) {
    const anchor=group.map(e=>e.date).sort()[0];
    const prepared=group.map(e=>{
      const calendarTask={...e.task,workCalendar:undefined};let offset=0;
      for(let d=anchor;d<e.date;d=pcpAdd(d)){if(pcpAllowed(sheet,calendarTask,d))offset++;if(offset>10000)throw Error('Deslocamento muito longo.');}
      let date=pcpNext(sheet,e.task,target);
      for(let i=0;i<offset;i++)date=pcpNext(sheet,e.task,pcpAdd(date));
      const crew = JSON.parse(e.task.planningCrewByDay || '{}')[e.date];
      const rate = JSON.parse(e.task.planningRateByDay || '{}')[e.date];
      return {...e,destination:date,crew,rate,journey:JSON.parse(e.task.planningJourneyByDay||'{}')[e.date],resources:structuredClone(e.task.dailyResources?.[e.date]||[]),booking:structuredClone(e.task.teamBookings?.[e.date])};
    });
    const overrides = new Map();
    for (const {task} of prepared) {
      if (overrides.has(task)) continue;
      captureDayTargets(task);
      overrides.set(task, {
        crew: JSON.parse(task.planningCrewByDay || '{}'),
        rate: JSON.parse(task.planningRateByDay || '{}'),journey: JSON.parse(task.planningJourneyByDay || '{}')
      });
    }
    // Remove every source before adding destinations, so overlapping moves keep their data.
    for(const e of prepared){e.task.dailyPlan[e.date]=pcpRound(e.task.dailyPlan[e.date]-e.qty);if(!Object.hasOwn(e.task.dailyExec||{},e.date)&&e.task.dailyPlan[e.date]<.01){delete e.task.dailyResources[e.date];if(e.task.teamBookings)delete e.task.teamBookings[e.date];delete overrides.get(e.task).crew[e.date];delete overrides.get(e.task).rate[e.date];delete overrides.get(e.task).journey[e.date];}}
    for(const e of prepared){const t=e.task;t.dailyPlan[e.destination]=pcpRound((t.dailyPlan[e.destination]||0)+e.qty);t.dailyResources[e.destination]=pcpMergeResources(t.dailyResources[e.destination],e.resources);if(e.booking){t.teamBookings||={};t.teamBookings[e.destination]=e.booking;}if(e.journey!==undefined)overrides.get(t).journey[e.destination]=e.journey;if(e.crew!==undefined)overrides.get(t).crew[e.destination]=e.crew;if(e.rate!==undefined)overrides.get(t).rate[e.destination]=e.rate;if(e.destination!==e.date){moved++;t.reprogrammedDays=[...new Set([...(t.reprogrammedDays||[]),e.destination])];}pcpClean(t);}
    for (const [task, {crew, rate,journey}] of overrides) {if(task.planningJourneyByDay)task.planningJourneyByDay=JSON.stringify(journey);
      if (task.planningCrewByDay || Object.keys(crew).length) task.planningCrewByDay = JSON.stringify(crew);
      if (task.planningRateByDay || Object.keys(rate).length) task.planningRateByDay = JSON.stringify(rate);
    }
  }
  return moved;
}
export function pcpRemoveDays(sheet,keys) {
  let count=0;
  for(const {task,date,qty} of pcpEntries(sheet,keys)){
    captureDayTargets(task);
    task.dailyPlan[date]=pcpRound(task.dailyPlan[date]-qty);
    if(!Object.hasOwn(task.dailyExec||{},date)){delete task.dailyResources[date];if(task.teamBookings)delete task.teamBookings[date];
      for (const field of ['planningCrewByDay', 'planningRateByDay','planningJourneyByDay']) {
        if (!task[field]) continue;
        const overrides = JSON.parse(task[field]);
        delete overrides[date];
        task[field] = JSON.stringify(overrides);
      }
    }
    pcpClean(task);count++;
  }
  return count;
}
export function pcpArchive(sheet,ids) {
  const chosen=sheet.tasks.filter(t=>ids.has(t.id));if(!chosen.length)return;
  sheet.planningTrash||=[];
  sheet.planningTrash.push({id:crypto.randomUUID(),deletedAt:new Date().toISOString(),payload:JSON.stringify(chosen),links:JSON.stringify(sheet.tasks.filter(t=>!ids.has(t.id)).map(t=>({id:t.id,scaffolding:t.scaffolding,scaffoldStages:t.scaffoldStages,serviceDependencies:t.serviceDependencies})))});
  sheet.tasks=sheet.tasks.filter(t=>!ids.has(t.id));
  for(const t of sheet.tasks){if(ids.has(t.scaffolding?.taskId))delete t.scaffolding;t.scaffoldStages=t.scaffoldStages?.filter(s=>!ids.has(s.taskId));t.serviceDependencies=t.serviceDependencies?.filter(s=>!ids.has(s.taskId));}
}
export function pcpRestore(sheet,id) {
  const entry=sheet.planningTrash?.find(t=>t.id===id);if(!entry)throw Error('Registro não encontrado.');
  const tasks=JSON.parse(entry.payload);if(tasks.some(t=>sheet.tasks.some(s=>s.id===t.id)))throw Error('Já existe uma atividade com esse identificador.');
  sheet.tasks.push(...tasks);
  for(const old of JSON.parse(entry.links||'[]')){const t=sheet.tasks.find(t=>t.id===old.id);if(!t)continue;
    // Reattach only missing links; preserve changes made after deletion.
    if(!t.scaffolding&&old.scaffolding&&tasks.some(x=>x.id===old.scaffolding.taskId))t.scaffolding=old.scaffolding;
    for(const field of ['scaffoldStages','serviceDependencies'])for(const link of old[field]||[])if(tasks.some(x=>x.id===link.taskId)&&!t[field]?.some(x=>x.taskId===link.taskId)){t[field]||=[];t[field].push(link);}
  }
  const valid=new Set(sheet.tasks.map(t=>t.id));for(const t of tasks){if(t.scaffolding&&!valid.has(t.scaffolding.taskId))delete t.scaffolding;t.scaffoldStages=t.scaffoldStages?.filter(x=>valid.has(x.taskId));t.serviceDependencies=t.serviceDependencies?.filter(x=>valid.has(x.taskId));}
  sheet.planningTrash=sheet.planningTrash.filter(t=>t.id!==id);
}
export function pcpWarnings(sheet,task) {
  const warnings=[];
  const dependencies=[...(task.serviceDependencies||[]).map(x=>x.taskId),...(task.scaffolding?[task.scaffolding.taskId]:[])];
  for(const id of dependencies){const before=sheet.tasks.find(t=>t.id===id);if(before&&before.planningStageTogether!==true&&(task.activeDays[0]<=before.activeDays.at(-1)||(pcpExecuted(task)>0&&pcpRemaining(before)>.009)))warnings.push(`${PCP_PHASES[task.servicePhase]||task.atividade}: confira a sequência com ${before.atividade}. Datas livres; aviso sem bloqueio.`);}
  for(const stage of task.scaffoldStages||[]){const linked=sheet.tasks.find(t=>t.id===stage.taskId);if(linked&&linked.planningStageTogether!==true&&stage.kind==='dismantle'&&linked.activeDays[0]<=task.activeDays.at(-1))warnings.push('Desmontagem de andaime antes do término da atividade. Aviso sem bloqueio.');}
  return warnings;
}
