import {equipmentText} from './equipment-model.js';
import {journeyLabel} from './journey-model.js';import {crewOf,dayHours,plannedHH,actualHH} from './labor-model.js';
import {pcpDate,pcpAdd,pcpToday,pcpRound,pcpExecuted} from './model.js';
const fmt=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
const clean=s=>String(s||'').replace(/[\r\n\t]+/g,' ').trim();
const normalized=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
function phaseOf(t){if(t.servicePhase)return t.servicePhase;const name=normalized(t.serviceGroupName||t.atividade);return /^preparacao\b/.test(name)?'PREPARATION':/^fabricacao\b/.test(name)?'FABRICATION':'EXECUTION';}
export function shareAction(sheet,entry){
 const t=entry.task,phase=phaseOf(t),stock=(sheet.planningStocks||[]).find(a=>a.id===t.planningStockId),unit=clean(t.unit),source=clean(stock?.type||t.serviceName||''),name=source||clean(t.serviceGroupName||t.atividade);
 const known=[[/\btubulacao\b|\btubos?\b/,'tubulação','tubulações','Montar'],[/\bvalvulas?\b/,'válvula','válvulas','Instalar'],[/\bcabos?\b/,'cabo','cabos','Instalar'],[/\bbombas?\b/,'bomba','bombas','Instalar'],[/\bsuportes?\b/,'suporte','suportes','Montar']].find(([pattern])=>pattern.test(normalized(name)));
 const percent=unit==='%',identified=!!stock||!!known||!!source&&!/^(execucao|montagem|atividade|servico)(\s*\/\s*(execucao|montagem))?$/.test(normalized(source));
 const warning=percent?'Meta em percentual: a quantidade física não está cadastrada.':!identified?'Identifique o serviço/ativo no cadastro antes de orientar a equipe.':'';
 if(percent)return {text:`Avançar ${fmt(entry.pending)} pontos percentuais ${phase==='PREPARATION'?'na preparação':phase==='FABRICATION'?'na fabricação':'na atividade'}.`,warning};
 let descriptor=stock?clean(stock.type):source;
 if(!descriptor&&known)descriptor=known[1];
 if(descriptor)descriptor=descriptor.charAt(0).toLocaleLowerCase('pt-BR')+descriptor.slice(1);
 if(stock){const details=[stock.fluid,stock.tag].filter(Boolean).map(clean);if(details.length)descriptor+=' — '+details.join(' · ');}
 else if(known&&source){const match=source.match(/^(tubulação|tubulacao|tubos?|válvulas?|valvulas?|cabos?|bombas?|suportes?)\s*(?:[·—-]\s*)?(.*)$/i);if(match&&match[2])descriptor=known[1]+' — '+match[2];}
 const verb=phase==='PREPARATION'?'Preparar':phase==='FABRICATION'?'Fabricar':known?.[3]||'Executar';
 const whole=['un','unid','unidade','unidades','pç','pc'].includes(normalized(unit));
 const simplePiece=whole&&known&&normalized(descriptor)===normalized(known[1]);
 return {text:identified?`${verb} ${fmt(entry.pending)} ${simplePiece?(entry.pending===1?known[1]:known[2]):unit+' de '+descriptor}.`:`Executar ${fmt(entry.pending)} ${unit} — serviço não identificado no cadastro.`,warning};
}
export const shareDate=d=>d.split('-').reverse().join('/');
export function sharePeriod(mode,anchor=pcpToday(),until=anchor){
 if(!pcpDate(anchor))throw Error('Selecione uma data válida.');
 const d=new Date(anchor+'T12:00:00Z');let start=anchor,end=anchor;
 if(mode==='week'){start=pcpAdd(anchor,-((d.getUTCDay()+6)%7));end=pcpAdd(start,6);}
 else if(mode==='month'){start=anchor.slice(0,7)+'-01';d.setUTCMonth(d.getUTCMonth()+1,0);end=d.toISOString().slice(0,10);}
 else if(mode==='today'){start=pcpToday();end=until;}
 else if(mode==='free'){end=until;}
 else if(mode!=='day')throw Error('Selecione um período de programação.');
 if(!pcpDate(end)||end<start)throw Error('A data final precisa ser igual ou posterior à inicial.');
 return {start,end};
}
export function shareEntries(sheet,options){
 const {start,end,supervisor='',foreman='',team='',front='',local='',includeActual=false}=options;
 if(!pcpDate(start)||!pcpDate(end)||end<start)throw Error('Confira o período da programação.');
 return sheet.tasks.flatMap(task=>{
  if(supervisor&&task.planningSupervisor!==supervisor||foreman&&task.planningForeman!==foreman||team&&(task.responsavel||'Sem equipe definida')!==team||front&&task.frente!==front||local&&task.localAtividade!==local)return [];
  if(!includeActual&&pcpExecuted(task)>=task.plannedQty-.009)return [];
  return [...new Set([...Object.keys(task.dailyPlan||{}),...(includeActual?Object.keys(task.dailyExec||{}):[])])].filter(date=>date>=start&&date<=end).sort().flatMap(date=>{
   const planned=task.dailyPlan?.[date]||0,executed=task.dailyExec?.[date]||0,pending=pcpRound(Math.max(0,planned-executed));
   return pending>.009||includeActual&&executed>.009?[{task,date,planned,executed,pending,shift:task.teamBookings?.[date]?.shift||task.planningShift||'FULL'}]:[];
  });
 }).sort((a,b)=>a.date.localeCompare(b.date)||(a.task.responsavel||'').localeCompare(b.task.responsavel||'')||String(a.task.id).localeCompare(String(b.task.id)));
}
export function shareMessages(sheet,options,now=new Date()){
 const entries=shareEntries(sheet,options),teams=options.separateTeams?[...new Set(entries.map(e=>e.task.responsavel||'Sem equipe definida'))]:[''];
 return teams.map(team=>{
  const selected=team?entries.filter(e=>(e.task.responsavel||'Sem equipe definida')===team):entries;
  if(!selected.length)return null;
  const title={day:'DO DIA',week:'SEMANAL COMPLETA',today:'A PARTIR DE HOJE',month:'MENSAL',free:'POR PERÍODO'}[options.mode]||'POR PERÍODO';
  const lines=[`*PCP PRO — PROGRAMAÇÃO ${title}*`,`Projeto: ${clean(sheet.projectName||sheet.name)}`];
  if(sheet.projectName&&normalized(sheet.projectName)!==normalized(sheet.name))lines.push(`Programação: ${clean(sheet.name)}`);
  lines.push(options.start===options.end?`Data: ${shareDate(options.start)}`:`Período: ${shareDate(options.start)} a ${shareDate(options.end)}`);
  for(const [label,value] of [['Supervisor',options.supervisor],['Encarregado',options.foreman],['Equipe',team||options.team],['Área',options.front],['Local',options.local]])if(value)lines.push(`${label}: ${clean(value)}`);
  lines.push('Metas abaixo: o que ainda falta executar em cada dia.');
  const warnings=new Set();
  const groups=new Map();
  for(const e of selected){const t=e.task,key=JSON.stringify([e.date,e.shift,t.serviceGroupId||t.id,phaseOf(t),t.frente,t.localAtividade,t.responsavel,t.planningSupervisor,t.planningForeman]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(e);}
  let shownDate='',number=0;
  for(const group of groups.values()){
   const {task:t,date,shift}=group[0],weekday=new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'}),phase=phaseOf(t);
   if(shownDate!==date){lines.push('',`*${weekday.toLocaleUpperCase('pt-BR')} · ${shareDate(date)}*`);shownDate=date;number=0;}
   lines.push('',`*ATIVIDADE ${++number} — ${phase==='PREPARATION'?'PREPARAÇÃO':phase==='FABRICATION'?'FABRICAÇÃO':'EXECUÇÃO'}*`);
   for(const e of group){const a=e.task,action=shareAction(sheet,e);if(action.warning)warnings.add(`${clean(t.serviceGroupName||t.atividade)}: ${action.warning}`);lines.push(e.pending>0?`• *${action.text}*`:'• *Meta deste dia concluída.*');if(action.warning)lines.push(`  Atenção: ${action.warning}`);if(options.includeActual)lines.push(`  Previsto: ${fmt(e.planned)} ${clean(a.unit)} · realizado ${fmt(e.executed)} ${clean(a.unit)}`);if(options.includeProgress)lines.push(`  Avanço acumulado: ${fmt(pcpRound(pcpExecuted(a)/a.plannedQty*100))}%`);}
   if(t.planningDescription)lines.push(`O que ${phase==='PREPARATION'?'preparar':phase==='FABRICATION'?'fabricar':'executar'}: ${clean(t.planningDescription)}`);
   lines.push(`Local: ${clean(t.frente)} · ${clean(t.localAtividade)||'Local a informar'}`,`Turno: ${journeyLabel(t,date)||{FULL:'Dia inteiro',AM:'Manhã',PM:'Tarde'}[shift]||shift}`,`Equipe: ${clean(t.responsavel)||'A definir'}`);
   if(options.includeCrew!==false){const crew=crewOf(t,date,sheet);if(crew.length){lines.push('Formação: '+crew.map(r=>`${r.count} ${clean(r.role)}`).join('; '));lines.push(`Jornada prevista: ${fmt(dayHours(t,date))} h/pessoa · ${fmt(plannedHH(t,date,'total',sheet))} HH da equipe.`);}const hh=actualHH(sheet,t,date);if(options.includeActual&&hh!==null)lines.push(`HHT confirmado: ${fmt(hh)} HH neste dia.`);}
   const roles=[t.planningSupervisor?`Supervisor: ${clean(t.planningSupervisor)}`:'',t.planningForeman?`Encarregado: ${clean(t.planningForeman)}`:''].filter(Boolean);if(roles.length)lines.push(roles.join(' · '));else lines.push('Responsáveis: supervisor e encarregado a definir.');
   lines.push(`Atividade: ${clean(t.serviceGroupName||t.atividade)}`);
   if(options.includeNotes!==false){const notes=[...new Set(group.flatMap(e=>[e.task.localNotes,e.task.dailyProblems?.[date]?.note]).filter(Boolean).map(clean))];if(notes.length)lines.push(`Observações: ${notes.join(' · ')}`);}
   const resources=new Map();for(const e of group)for(const r of e.task.dailyResources?.[date]||[]){const name=sheet.resourcePool?.find(x=>x.id===r.resId)?.name;if(!name)continue;const key=JSON.stringify([name,r.start||journeyLabel(e.task,date)?equipmentText(e.task,date,r):r.follow?e.shift:r.shift||shift]);resources.set(key,(resources.get(key)||0)+1);}
   if(resources.size)lines.push('Apoio reservado: '+[...resources].map(([key,count])=>{const [name,s]=JSON.parse(key);return `${clean(name)} × ${count} (${{FULL:'dia inteiro',AM:'manhã',PM:'tarde'}[s]||s})`;}).join('; '));
  }
  lines.push('',`_Gerado em ${new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'}).format(now)} · horário de Brasília._`);
  return {team:team||'Todas as equipes',text:lines.join('\n'),count:selected.length,warnings:[...warnings]};
 }).filter(Boolean);
}
