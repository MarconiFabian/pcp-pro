import {equipmentRequest} from './equipment-model.js';
import {activityJourneyFields,assignJourneys,resolvedJourneys,periodRange,rangesOverlap,journeyFor,journeyLabel} from './journey-model.js';
import {PCP_ASSETS,pcpToday,pcpAdd,pcpDate,pcpRange,pcpExecuted,pcpRemaining,pcpRound} from './model.js';
import {assetWhole,distributeAsset,syncAssetTasks} from './asset-model.js';
import {validateStockLink} from './stock-model.js';
import {crewOf,applyFormation,workHours,dayLocked,laborRecord} from './labor-model.js';
import {rememberSuggestions} from './suggestions-model.js';
import {taskPeople,applyPeople,crewFromPeople} from './workforce-model.js';

import {captureDayTargets} from './day-target.js';
import {activityStageDates, executionCalendar, executionStageSnapshot, executionStages, moveStageBalances, resolveStageCalendar} from './activity-stage-model.js';

export const pcpNormalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
export const pcpTeamName=(number,discipline)=>`Equipe ${String(number).padStart(2,'0')} - ${discipline}`;
export const pcpTeamId=(number,discipline)=>`team-${pcpNormalize(discipline).replace(/[^a-z0-9]+/g,'-')}-${number}`;
export function pcpTeams(sheet){
  const byKey=new Map();
  for(const team of sheet.planningTeams||[]){const key=pcpNormalize(team.discipline)+':'+team.number;if(!byKey.has(key))byKey.set(key,{...team,name:pcpTeamName(team.number,team.discipline)});}
  for(const task of sheet.tasks){const match=task.responsavel?.match(/^Equipe\s+(\d+)\s*-\s*(.+)$/i);if(!match||pcpNormalize(match[2])!==pcpNormalize(task.disciplina))continue;const number=Number(match[1]),key=pcpNormalize(task.disciplina)+':'+number;if(!byKey.has(key))byKey.set(key,{id:pcpTeamId(number,task.disciplina),number,discipline:task.disciplina,name:pcpTeamName(number,task.disciplina)});}
  return [...byKey.values()].sort((a,b)=>a.number-b.number);
}
export function pcpNextTeam(sheet,discipline){return Math.max(0,...pcpTeams(sheet).filter(t=>pcpNormalize(t.discipline)===pcpNormalize(discipline)).map(t=>t.number))+1;}
export function pcpEnsureTeam(sheet,discipline,number){
  if(!discipline?.trim()||!Number.isInteger(number)||number<1||number>10000)throw Error('Selecione uma disciplina e uma equipe válidas.');
  const teams=pcpTeams(sheet),existing=teams.find(t=>pcpNormalize(t.discipline)===pcpNormalize(discipline)&&t.number===number);
  const team=existing||{id:pcpTeamId(number,discipline),discipline,number,name:pcpTeamName(number,discipline)};
  if(!existing)teams.push(team);sheet.planningTeams=teams;return team;
}
export function pcpActivityMembers(sheet,root){return root.serviceGroupId?sheet.tasks.filter(t=>t.serviceGroupId===root.serviceGroupId):[root];}
export function pcpActivityAssets(sheet,root){
  if(root?.planningAssetTracking)return pcpActivityMembers(sheet,root).filter(t=>t.planningAssetId).map(t=>({id:t.planningAssetId,stockId:t.planningStockId||'',name:t.serviceName,unit:t.unit,qty:t.plannedQty,whole:t.planningAssetWhole,weight:t.serviceWeight||1,display:t.planningAssetDisplay||'quantity'}));
  if(root?.planningAssets)return structuredClone(root.planningAssets);
  const result=[];
  for(const task of root?pcpActivityMembers(sheet,root):[]){
    const name=task.serviceName?.trim();
    if((!task.servicePhase||task.servicePhase==='EXECUTION')&&name&&name!==task.atividade&&name!==task.serviceGroupName&&!/^(montagem|execução|preparação|fabricação)\b/i.test(name))result.push({id:'legacy-'+task.id,name,unit:task.unit,qty:task.plannedQty});
    for(const item of task.materials||[])result.push({id:'application-'+item.id,name:item.name,unit:item.unit,qty:item.plannedQty});
  }
  return result;
}
export function pcpLoadActivity(sheet,root,{separateStages=false}={}){
  const members=root?pcpActivityMembers(sheet,root):[];
  const requested=separateStages?executionStageSnapshot(root,executionStages(members)).requested:null;
  const dates=requested&&Object.keys(requested).length?Object.keys(requested):[...new Set(members.flatMap(t=>t.activeDays))].sort();
  const start=dates[0]||pcpToday(),end=dates.at(-1)||start;
  const discipline=root?.disciplina||sheet.disciplines[0],teams=pcpTeams(sheet).filter(t=>pcpNormalize(t.discipline)===pcpNormalize(discipline));
  const team=teams.find(t=>t.id===root?.planningTeamId||pcpNormalize(t.name)===pcpNormalize(root?.responsavel));
  const calendar=Object.fromEntries(dates.map(date=>[date,requested?.[date]||root?.teamBookings?.[date]?.shift||members.find(t=>t.teamBookings?.[date])?.teamBookings[date].shift||root?.planningShift||'FULL']));
  if(!dates.length)calendar[start]='FULL';
  const phases={};
  for(const [kind,phase] of [['prep','PREPARATION'],['fab','FABRICATION']]){
    const task=members.find(t=>t.servicePhase===phase);phases[kind]={days:task?.planningExecutionScheduled===false?0:task?.activeDays.filter(d=>(task.dailyPlan[d]||0)>0).length||0,description:task?.planningDescription||''};
    if(separateStages){
      const selected=task?.activeDays.filter(date=>(task.dailyPlan[date]||0)>0)||[];
      Object.assign(phases[kind],{start:phases[kind].days?selected[0]:'',selected,together:task?.planningStageTogether??false});
    }
  }
  return {form:{...activityJourneyFields(root,separateStages?executionStageSnapshot(root,executionStages(members)).slots:null),separateStages,assetTracking:!!root?.planningAssetTracking,atividade:root?.serviceGroupName||root?.atividade||'',frente:root?.frente||sheet.locations[0],disciplina:discipline,localAtividade:root?.localAtividade||'',supervisor:root?.planningSupervisor||'',foreman:root?.planningForeman||'',teamNumber:team?.number||'',members:root?taskPeople(root):[],crew:root?crewOf(root,undefined,sheet):[],hours:root?.planningHours??(root?6:''),saveCrewTemplate:true,start,end,shift:root?.planningShift||'FULL',plannedQty:root?.plannedQty||100,unit:root?.unit||'%',scheduleChanged:false,shiftChanged:false},calendar,phases,assets:pcpActivityAssets(sheet,root)};
}
export function pcpCalendarDates(start,end){
  if(!pcpDate(start)||!pcpDate(end)||end<start)return [];
  const dates=[];for(let d=start;d<=end&&dates.length<10000;d=pcpAdd(d))dates.push(d);return dates;
}
export function pcpActivityPeriod(members){
  const dates=[...new Set(members.flatMap(t=>t.activeDays))].sort();return {start:dates[0]||'',end:dates.at(-1)||''};
}
export function pcpActivityShift(task,date){return task.teamBookings?.[date]?.shift||task.planningShift||'FULL';}
export const pcpShiftLabel=shift=>shift==='AM'?'Manhã':shift==='PM'?'Tarde':'Dia inteiro';

export function pcpTeamWarnings(sheet,root){
  if(!root.planningTeamId)return [];
  const ours=pcpActivityMembers(sheet,root),dates=new Set(ours.flatMap(t=>t.activeDays)),warnings=[];
  const ranges=new Map();
  for(const other of sheet.tasks){
    if(ours.some(t=>t.id===other.id)||other.planningTeamId!==root.planningTeamId)continue;
    for(const d of other.activeDays){
      const shift=pcpActivityShift(other,d),range=periodRange(d,shift,journeyFor(other,d));
      for(const day of new Set([Math.floor(range[0]/1440),Math.floor((range[1]-1)/1440)])){
        if(!ranges.has(day))ranges.set(day,[]);
        ranges.get(day).push({range,label:journeyLabel(other,d)||pcpShiftLabel(shift).toLowerCase()});
      }
    }
  }
  for(const date of dates)for(const own of ours.filter(t=>t.activeDays.includes(date))){
    const range=periodRange(date,pcpActivityShift(own,date),journeyFor(own,date));
    const conflict=[...(ranges.get(Math.floor(range[0]/1440))||[]),...(ranges.get(Math.floor((range[1]-1)/1440))||[])].find(r=>rangesOverlap(r.range,range));
    if(conflict){warnings.push(root.responsavel+': outra atividade em '+date+', '+conflict.label+'. Revise a equipe; aviso sem bloqueio.');break;}
  }
  return [...new Set(warnings)];
}

// Assets describe what is installed; the activity owns its calendar, crew and stages.
// Adapters are the original application's storage-compatible planning commands.
export function pcpSaveActivityForm(sheet,id,form,calendar,phases,assets,scaffolds,resources,adapters){
  if(form.members?.length)form={...form,crew:crewFromPeople(form.members)};
  const {createTask,writeDays,writeScaffolds}=adapters;
  if(!form.atividade.trim())throw Error('Informe o nome da atividade.');
  if(!form.frente.trim())throw Error('Informe a frente/local da atividade.');
  const front = sheet.locations.find(name => pcpNormalize(name) === pcpNormalize(form.frente)) || form.frente.trim();
  if (!sheet.locations.includes(front)) sheet.locations.push(front);
  form = {...form, frente: front};
  if(!pcpDate(form.start)||!pcpDate(form.end)||form.end<form.start)throw Error('Confira início e fim da atividade.');
  const days=Object.keys(calendar).filter(d=>calendar[d]&&d>=form.start&&d<=form.end).sort();
  if(!days.length)throw Error('Marque ao menos um dia no calendário rápido.');
  if(days.some(d=>!['FULL','AM','PM'].includes(calendar[d])))throw Error('Escolha manhã, tarde ou dia inteiro.');
  const team=form.teamNumber!==''&&form.teamNumber!==undefined?pcpEnsureTeam(sheet,form.disciplina,Number(form.teamNumber)):null;
  const cleanAssets=assets.filter(a=>a.name?.trim()).map(a=>{if(!a.unit?.trim()||!Number.isFinite(Number(a.qty))||Number(a.qty)<=0||Number(a.qty)>1e9)throw Error('Informe unidade e quantidade válidas para cada ativo.');validateStockLink(sheet,a,form,sheet.tasks.find(t=>t.planningAssetId===a.id));return{id:a.id||crypto.randomUUID(),...(a.stockId?{stockId:a.stockId}:{}),name:a.name.trim(),unit:a.unit.trim(),qty:Number(a.qty),...(form.assetTracking?{whole:a.whole,weight:a.weight??1,display:a.display||'quantity'}:{})};});
  if(!Number.isFinite(Number(form.plannedQty))||Number(form.plannedQty)<=0)throw Error('Confira a meta da atividade.');
  let root=sheet.tasks.find(t=>t.id===id),members=root?pcpActivityMembers(sheet,root):[],group=root?.serviceGroupId||crypto.randomUUID();
  const newlyCreated=!root,scheduleChanged=newlyCreated||form.scheduleChanged,activityHours=workHours(form.hours,form.projectHours??root?.planningHours??6);
  const frozenLabor=members.flatMap(t=>(sheet.planningLabor||[]).filter(r=>r.groupId===(t.serviceGroupId||'task:'+t.id)).map(r=>({id:t.id,date:r.date,plan:t.dailyPlan[r.date],booking:structuredClone(t.teamBookings?.[r.date])})));
  const separateStages=!!form.separateStages;
  if(!separateStages&&frozenLabor.some(r=>r.plan!==undefined&&!days.includes(r.date)))throw Error('Preserve os dias com horas confirmadas. Recalcule somente os dias pendentes em HH / índice.');
  if(root&&!root.serviceGroupId){for(const record of sheet.planningLabor||[])if(record.groupId==='task:'+root.id)record.groupId=group;root.serviceGroupId=group;}
  const prep=Number(phases.prep.days),fab=Number(phases.fab.days);
  if(!Number.isInteger(prep)||!Number.isInteger(fab)||prep<0||fab<0)throw Error('Informe dias inteiros para preparação e fabricação.');
  if(!separateStages&&scheduleChanged&&prep+fab>days.length)throw Error(`O período tem ${days.length} dia(s) marcado(s), mas preparação e fabricação usam ${prep+fab}. Marque mais dias ou ajuste as durações.`);
  const phaseDates={PREPARATION:days.slice(0,prep),FABRICATION:days.slice(prep,prep+fab),EXECUTION:days.slice(prep+fab)};
  const requested=Object.fromEntries(days.map(date=>[date,calendar[date]]));
  let executionChanged=scheduleChanged,stageSlots={},movedExisting=false;
  if(separateStages){
    phaseDates.PREPARATION=activityStageDates(sheet,phases.prep,days[0]);
    phaseDates.FABRICATION=activityStageDates(sheet,phases.fab,days[0]);
    const oldExecution=executionStages(members);
    const {slots:previousSlots}=executionStageSnapshot(root,oldExecution);
    const {calendar:resolved,slots}=resolveStageCalendar(sheet,oldExecution,root,requested,phaseDates,phases,scaffolds,previousSlots);
    stageSlots=slots;
    phaseDates.EXECUTION=Object.keys(resolved);
    executionChanged ||= JSON.stringify(resolved)!==JSON.stringify(executionCalendar(oldExecution));
    calendar={...calendar,...resolved};
    if(executionChanged&&!scheduleChanged&&!form.shiftChanged&&previousSlots){
      for(const task of oldExecution)moveStageBalances(sheet,task,previousSlots,slots);
      movedExisting=true;
    }
  }
  const settings=resolvedJourneys(form,stageSlots,requested);
  const weights=settings.standard||Object.keys(settings.byDay).length?Object.fromEntries(phaseDates.EXECUTION.map(d=>{
    const shift=calendar[d]||form.shift,journey=Object.hasOwn(settings.byDay,d)?settings.byDay[d]:settings.standard;
    return [d,journey?.hours??(activityHours*(shift==='FULL'?1:.5))];
  })):calendar;
  const core={frente:form.frente,disciplina:form.disciplina,localAtividade:form.localAtividade,responsavel:team?.name||(!root?.planningTeamId?root?.responsavel||'':''),equipes:1};
  function metadata(task){
    if(task.responsavel&&task.responsavel!==core.responsavel&&!task.planningPreviousResponsible)task.planningPreviousResponsible=task.responsavel;
    Object.assign(task,core,{serviceGroupId:group,serviceGroupName:form.atividade.trim(),planningSupervisor:form.supervisor.trim(),planningForeman:form.foreman.trim(),planningTeamId:team?.id||'',planningShift:form.shift,controlMode:'MANUAL',datesPinned:true});
    task.serviceDependencies=(task.serviceDependencies||[]).map(link=>({...link,blocksExecution:false}));
    if(task.scaffolding)task.scaffolding.blocksExecution=false;
    for(const stage of task.scaffoldStages||[]){stage.blocksExecution=false;stage.followEnd=false;}
  }
  function applyPlan(task,selected,qty=task.plannedQty,unit=task.unit){
    if(qty<pcpExecuted(task)-.009)throw Error('A meta da atividade não pode ser menor que o executado.');
    if(unit!==task.unit&&pcpExecuted(task)>0)throw Error('Preserve a unidade dos apontamentos já executados.');
    captureDayTargets(task);
    task.plannedQty=qty;task.unit=unit;
    if(separateStages){
      const confirmed=task.activeDays.filter(date=>laborRecord(sheet,task,date));
      distributeAsset(task,selected,task.servicePhase==='EXECUTION'?weights:calendar,{confirmed,whole:assetWhole(task.unit)&&Number.isInteger(pcpRemaining(task))});
      task.planningExecutionScheduled=!!selected.length;
      return;
    }
    if(selected.length){const keep=[...new Set([...selected,...Object.keys(task.dailyExec)])].sort();writeDays(sheet,task,keep,'end');}
    else {task.dailyPlan={...task.dailyExec};for(const d of Object.keys(task.dailyResources))if(!Object.hasOwn(task.dailyExec,d))delete task.dailyResources[d];for(const d of Object.keys(task.teamBookings||{}))if(!Object.hasOwn(task.dailyExec,d))delete task.teamBookings[d];task.activeDays=[...new Set([...Object.keys(task.dailyExec),...Object.keys(task.dailyProblems),...Object.keys(task.dailyResources)])].sort();}
    task.planningExecutionScheduled=!!selected.length;
  }
  if(!root){root=createTask(sheet,{...core,atividade:form.atividade.trim(),unit:form.unit,plannedQty:Number(form.plannedQty),start:days[0],end:days.at(-1),selectedDays:days});root.servicePhase='EXECUTION';root.serviceGroupId=group;members=[root];}
  if(root.planningAssetTracking&&!form.assetTracking)throw Error('Esta atividade usa avanço por ativo. Preserve essa opção para manter os apontamentos individuais.');
  const execution=form.assetTracking?syncAssetTasks(sheet,root,cleanAssets,phaseDates.EXECUTION,weights,createTask,{changed:(executionChanged&&!movedExisting)||form.shiftChanged,preserveHours:separateStages}):executionStages(members);
  if(form.assetTracking&&!execution.some(t=>t.id===root.id))root=execution[0];
  if(!execution.length)execution.push(root);
  for(const task of execution){metadata(task);if(task.id===root.id)task.atividade=form.atividade.trim();task.servicePhase='EXECUTION';
    const qty=task.id===root.id?Number(form.plannedQty):task.plannedQty,unit=task.id===root.id?form.unit:task.unit;
    if(!form.assetTracking&&((executionChanged&&!movedExisting)||(form.shiftChanged&&separateStages)||qty!==task.plannedQty||unit!==task.unit))applyPlan(task,executionChanged?phaseDates.EXECUTION:task.activeDays.filter(d=>(task.dailyPlan[d]||0)>0),qty,unit);
  }
  for(const [kind,phase] of [['prep','PREPARATION'],['fab','FABRICATION']]){
    let tasks=members.filter(t=>t.servicePhase===phase);
    if(!tasks.length&&phaseDates[phase].length){const selected=phaseDates[phase];tasks=[createTask(sheet,{...core,atividade:`${kind==='prep'?'Preparação':'Fabricação'} · ${form.atividade.trim()}`,unit:'%',plannedQty:100,start:selected[0],end:selected.at(-1),selectedDays:selected})];}
    for(const task of tasks){
      metadata(task);task.servicePhase=phase;task.planningDescription=phases[kind].description.trim();
      if(separateStages)task.planningStageTogether=!!phases[kind].together;
      const planned=task.activeDays.filter(date=>(task.dailyPlan[date]||0)>0);
      if(separateStages?JSON.stringify(planned)!==JSON.stringify(phaseDates[phase]):scheduleChanged)applyPlan(task,phaseDates[phase]);
    }
  }
  root.planningAssets=cleanAssets;root.planningActivityModel=true;if(form.assetTracking)root.planningAssetTracking=true;
  // Do not overwrite historical scaffold quantities or their actual bookings.
  if(scaffolds){
    delete root.scaffolding;root.scaffoldStages=[];for(const item of scaffolds){item.blocks=false;item.followEnd=false;}
    writeScaffolds(sheet,root,scaffolds);
    if(separateStages)for(const link of root.scaffoldStages){
      const input=scaffolds.find(item=>item.id===link.cycleId)?.[link.kind];
      const task=sheet.tasks.find(item=>item.id===link.taskId);
      if(input&&task)task.planningStageTogether=input.together!==false;
    }
  }
  const current=pcpActivityMembers(sheet,root);
  const prepTask=current.find(t=>t.servicePhase==='PREPARATION'),fabTask=current.find(t=>t.servicePhase==='FABRICATION');
  for(const task of current){const previous=task.servicePhase==='FABRICATION'?prepTask:task.servicePhase==='EXECUTION'?(fabTask||prepTask):null;
    const external=(task.serviceDependencies||[]).filter(link=>!current.some(t=>t.id===link.taskId));
    task.serviceDependencies=previous&&previous.id!==task.id?[...external,{taskId:previous.id,blocksExecution:false}]:external;
  }
  for(const task of current){metadata(task);task.teamBookings||={};
    for(const date of task.activeDays){if(dayLocked(sheet,task,date))continue;if((executionChanged&&!movedExisting)||form.shiftChanged||!task.teamBookings[date])task.teamBookings[date]={hours:activityHours*((calendar[date]||form.shift)==='FULL'?1:.5),shift:calendar[date]||form.shift};}
  }
  if(resources?.enabled)for(const task of form.assetTracking?[root]:execution)for(const date of task.activeDays){if(Object.hasOwn(task.dailyExec,date))continue;if(resources.mode==='clear'){delete task.dailyResources[date];continue;}const reservations=resources.mode==='replace'?[]:structuredClone(task.dailyResources[date]||[]);
    for(const request of resources.rows){if(!sheet.resourcePool.some(r=>r.id===request.resId)||!Number.isInteger(request.qty)||request.qty<1)throw Error('Confira o recurso e a quantidade.');const booking=equipmentRequest(request,calendar[date]||form.shift),count=reservations.filter(r=>r.resId===request.resId&&r.shift===booking.shift&&r.start===booking.start&&r.end===booking.end).length;for(let i=count;i<request.qty;i++)reservations.push({...booking});}task.dailyResources[date]=reservations;
  }
  for(const r of frozenLabor){const t=sheet.tasks.find(t=>t.id===r.id);if(t&&r.plan!==undefined&&t.dailyPlan[r.date]!==r.plan)throw Error('Este ajuste redistribui um dia com horas confirmadas. Use HH / índice para recalcular o saldo sem alterar o apontado.');}
  applyFormation(sheet,root,form,calendar,{newlyCreated});
  for(const task of current)if(settings.standard||Object.keys(settings.byDay).length||task.planningJourney||task.planningJourneyByDay){
    assignJourneys(task,settings,date=>dayLocked(sheet,task,date));
  }
  if(separateStages)root.planningStageCalendar=JSON.stringify({requested,slots:stageSlots,applied:JSON.stringify(executionCalendar(execution))});
  applyPeople(sheet,root,form);
  rememberSuggestions(sheet,form,assets);
  return root;
}
