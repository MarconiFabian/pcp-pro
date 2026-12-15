import {pcpRound,pcpExecuted,pcpDate,pcpToday,pcpProgressStage,pcpArchive} from './model.js';
import {captureDayTargets, dayTarget} from './day-target.js';
import {laborRecord} from './labor-model.js';
export const assetWhole=unit=>['un','unid','unidade','unidades','pç','pc','peça','peças','cj','conjunto','junta','juntas'].includes(String(unit).trim().toLocaleLowerCase('pt-BR'));
export const assetTasks=members=>members.filter(t=>t.planningAssetId);
export function assetDayStats(task,dates){
  const planned=pcpRound(dates.reduce((s,d)=>s+dayTarget(task,d),0)),executed=pcpRound(dates.reduce((s,d)=>s+(task.dailyExec[d]||0),0));
  const pct=planned>0?pcpRound(executed/planned*100):executed>0?100:0;
  return {planned,executed,pct,stage:pcpProgressStage(pct)};
}
// Largest remainder allocation uses integer ticks; no fractional pieces or missing cents.
export function splitAsset(qty,days,calendar,whole=false){
  if(!days.length)return {};
  const scale=whole?1:100,ticks=Math.round(qty*scale),weights=days.map(d=>typeof calendar[d]==='number'?calendar[d]:calendar[d]==='AM'||calendar[d]==='PM'?1:2),total=weights.reduce((s,n)=>s+n,0),raw=weights.map(w=>ticks*w/total),parts=raw.map(Math.floor);
  let rest=ticks-parts.reduce((s,n)=>s+n,0);const order=raw.map((n,i)=>({i,remainder:n-parts[i]})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
  for(let i=0;i<rest;i++)parts[order[i].i]++;
  return Object.fromEntries(days.map((d,i)=>[d,parts[i]/scale]));
}
export function distributeAsset(task,dates,calendar,{from='',confirmed=[],whole=!!task.planningAssetWhole}={}){
  captureDayTargets(task);
  const locked=Object.fromEntries(Object.keys(task.dailyExec).map(d=>[d,task.dailyExec[d]]));
  for(const date of confirmed) if(Object.hasOwn(task.dailyPlan,date)) locked[date]=task.dailyPlan[date];
  const eligible=dates.filter(d=>(!from||d>=from)&&!Object.hasOwn(locked,d));
  const held=from?Object.fromEntries(Object.entries(task.dailyPlan).filter(([d])=>d<from&&!Object.hasOwn(locked,d))):{};
  const allocated=Object.entries(locked).reduce((s,[d,q])=>s+Math.max(q,task.dailyExec[d]||0),0)+Object.values(held).reduce((s,q)=>s+q,0),remaining=Math.max(0,pcpRound(task.plannedQty-allocated));
  if(whole&&!Number.isInteger(remaining))throw Error('O saldo de um ativo indivisível precisa ser inteiro.');
  task.dailyPlan={...locked,...held,...splitAsset(remaining,eligible,calendar,whole)};
  task.activeDays=[...new Set([...Object.keys(task.dailyPlan),...Object.keys(task.dailyExec),...Object.keys(task.dailyResources||{}),...Object.keys(task.dailyProblems||{})])].sort();
  task.planningExecutionScheduled=eligible.length>0||Object.keys(locked).length>0;
}
export function syncAssetTasks(sheet,root,assets,dates,calendar,createTask,{changed=false,preserveHours=false}={}){
  const existing=sheet.tasks.filter(t=>t.serviceGroupId===root.serviceGroupId&&(!t.servicePhase||t.servicePhase==='EXECUTION'));
  if(!assets.length)throw Error('Inclua ao menos um ativo para controlar seu avanço.');
  if(!root.planningAssetTracking&&existing.some(t=>pcpExecuted(t)>0)&&!(assets.length===1&&existing.length===1&&existing[0].unit===assets[0].unit&&existing[0].plannedQty===assets[0].qty))throw Error('Esta atividade tem execução anterior sem identificação por ativo. Preserve esse apontamento no modo anterior; a conversão não pode adivinhar a qual ativo ele pertence.');
  const retained=new Set(),result=[];
  for(const [index,a] of assets.entries()){
    const whole=a.whole??assetWhole(a.unit),weight=a.weight??1;
    if(whole&&!Number.isInteger(a.qty))throw Error(`${a.name}: a quantidade deve ser inteira. Desmarque “Indivisível” se essa unidade aceitar frações.`);
    if(!Number.isFinite(weight)||weight<=0)throw Error('Informe um peso maior que zero para cada ativo.');
    let task=existing.find(t=>t.planningAssetId===a.id)||(!root.planningAssetTracking&&index===0?root:null);
    if(!task&&index===0&&!existing.some(t=>t.id===root.id&&assets.some(a=>a.id===t.planningAssetId))&&!pcpExecuted(root))task=root;
    const fresh=!task;
    if(!task){const date=dates[0]||root.activeDays[0]||pcpToday();task=createTask(sheet,{atividade:root.atividade,frente:root.frente,disciplina:root.disciplina,localAtividade:root.localAtividade,responsavel:root.responsavel,unit:a.unit,plannedQty:a.qty,start:date,end:date,selectedDays:[date]});}
    if(a.qty<pcpExecuted(task)-.009||task.unit!==a.unit&&pcpExecuted(task)>0)throw Error(`${a.name}: preserve a unidade e a quantidade já executadas.`);
    if(pcpExecuted(task)>0&&(task.planningStockId||'')!==(a.stockId||''))throw Error('Preserve o vínculo do pulmão de um ativo com execução. Cadastre um novo ativo para outra origem.');
    if(whole&&Object.values(task.dailyExec).some(q=>!Number.isInteger(q)))throw Error(`${a.name}: há apontamentos fracionários. Confira a opção Indivisível.`);
    const convert=!task.planningAssetId,redistribute=fresh||convert||changed||task.plannedQty!==a.qty||task.unit!==a.unit||task.planningAssetWhole!==whole;
    if(convert&&!fresh)task.planningPreviousPlan=JSON.stringify({unit:task.unit,plannedQty:task.plannedQty,dailyPlan:task.dailyPlan,baselinePlan:task.baselinePlan});
    Object.assign(task,{serviceGroupId:root.serviceGroupId,servicePhase:'EXECUTION',serviceName:a.name,planningAssetId:a.id,planningAssetWhole:whole,planningAssetDisplay:a.display||'quantity',serviceWeight:weight,unit:a.unit,plannedQty:a.qty});
    task.planningStockId=a.stockId||'';
    if(redistribute)distributeAsset(task,dates,calendar,{confirmed:preserveHours?task.activeDays.filter(date=>laborRecord(sheet,task,date)):[]});
    if(fresh||convert)task.initialDailyCap=Math.max(.01,...Object.values(task.dailyPlan));
    if(fresh||convert)task.baselinePlan={...task.dailyPlan};
    task.baselineQty=task.baselineQty&& !convert?task.baselineQty:a.qty;
    retained.add(task.id);result.push(task);
  }
  for(const t of existing)if(!retained.has(t.id)){
    if(pcpExecuted(t)>0)throw Error('Não retire um ativo com execução. Preserve-o no cadastro para manter seu histórico.');
    if(t.id===root.id&&result.length){const next=result[0];next.dailyResources=structuredClone(t.dailyResources);next.photos=structuredClone(t.photos||[]);next.scaffoldStages=structuredClone(t.scaffoldStages||[]);if(t.scaffolding)next.scaffolding=structuredClone(t.scaffolding);}
    pcpArchive(sheet,new Set([t.id]));
  }
  root.planningAssetTracking=true;
  return result;
}
export function setAssetPlan(task,date,value){
  if(!pcpDate(date)||!Number.isFinite(value)||value<0||task.planningAssetWhole&&!Number.isInteger(value))throw Error('Confira a data e a quantidade programada do ativo.');
  if(value<(task.dailyExec[date]||0))throw Error('A programação do dia não pode ficar abaixo do executado registrado.');
  const total=Object.entries(task.dailyPlan).filter(([d])=>d!==date).reduce((s,[,q])=>s+q,0)+value;
  if(total>task.plannedQty+.009)throw Error(`${task.serviceName}: a soma dos dias supera a meta. Reduza outro dia ou distribua o saldo.`);
  task.dailyPlan[date]=pcpRound(value);task.activeDays=[...new Set([...task.activeDays,date])].sort();
}
export function assetInput(task,date,value,mode){
  const qty=mode==='percent'?pcpRound(Number(value)/100*dayTarget(task,date)):Number(value);
  if(!Number.isFinite(qty)||qty<0||task.planningAssetWhole&&!Number.isInteger(qty))throw Error(`${task.serviceName}: informe uma quantidade ${task.planningAssetWhole?'inteira e ':''}válida.`);
  return qty;
}
