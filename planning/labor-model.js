import {pcpRound,pcpDate,pcpExecuted} from './model.js';
export const DEFAULT_ROLES=['Técnico de Materiais','Almoxarife','Auxiliar de Almoxarife','Assistente Administrativo','Supervisor de Operações','Servente','Analista de Produção','Técnico de Segurança do Trabalho','Pintor Alpinista','Encarregado Alpinista','Alpinista Montador','Artífice','Encarregado Civil','Auxiliar Geral','Coordenador Técnico de Operações','Assistente de QSSMA','Encarregado de Andaime','Montador de Andaime','Encarregado de Elétrica','Montador Especializado','Eletricista','Eletricista Especializado','Encarregado Instrumentação','Especialista de Operações','Analista Administrativo','Motorista Operador Munck','Mecânico Montador','Analista de Logística','Encarregado de Pintura','Pintor de Pistola','Pintor Jatista','Planejador','Mecânico Ajustador','Encarregado de Montagem','Encanador','Encarregado de Mecânica','Caldeireiro','Encarregado','Soldador TIG'];
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
const alias=new Map([['analista producao','Analista de Produção'],['coordenador tec. de operacoes','Coordenador Técnico de Operações'],['tecnico seguranca trabalho','Técnico de Segurança do Trabalho']]);
export function roleName(name){const value=alias.get(normalize(name))||String(name||'').trim().replace(/\s+/g,' ');return DEFAULT_ROLES.find(r=>normalize(r)===normalize(value))||value;}
export function roleCatalog(sheet){return [...new Map([...DEFAULT_ROLES,...(sheet.planningRoles||[])].map(name=>{const r=roleName(name);return [normalize(r),r];})).values()].sort((a,b)=>a.localeCompare(b,'pt-BR'));}
export function workHours(value,fallback=6,{zero=false}={}){const n=value===''||value===undefined||value===null?Number(fallback):Number(value);if(!Number.isFinite(n)||n<(zero?0:.01)||n>24)throw Error(`Informe horas ${zero?'entre 0 e 24':'maiores que zero e até 24'} por pessoa/dia.`);return pcpRound(n);}
export function cleanCrew(rows,{actual=false}={}){
 const map=new Map();for(const row of rows||[]){const role=roleName(row.role),count=Number(row.count),kind=row.kind==='support'?'support':'direct';if(count===0)continue;if(!role||role.length>200||!Number.isInteger(count)||count<1||count>10000)throw Error('Informe função e quantidade inteira de pessoas válidas.');const key=normalize(role),old=map.get(key);if(old&&old.kind!==kind)throw Error(`${role}: use uma única classificação para esta função.`);const hours=actual?workHours(row.hours,6,{zero:true}):undefined;if(old){if(actual)old.hours=(old.hours*old.count+hours*count)/(old.count+count);old.count+=count;if(old.count>10000)throw Error('Confira a quantidade de pessoas por função.');}else map.set(key,{role,count,kind,...(actual?{hours}:{})});}return [...map.values()];
}
export const laborGroup=t=>t.serviceGroupId||'task:'+t.id;
export const groupMembers=(sheet,t)=>sheet.tasks.filter(x=>laborGroup(x)===laborGroup(t));
export function crewSource(sheet,t,date){
 const own=JSON.parse(t.planningCrewByDay||'{}');if(date&&Object.hasOwn(own,date))return {rows:own[date],source:'dia'};
 if(t.planningCrew!==undefined)return {rows:JSON.parse(t.planningCrew),source:'atividade'};
 const siblings=t.serviceGroupId?groupMembers(sheet||{tasks:[]},t).filter(x=>x.id!==t.id):[];
 const dated=date&&siblings.find(x=>Object.hasOwn(JSON.parse(x.planningCrewByDay||'{}'),date));if(dated)return {rows:JSON.parse(dated.planningCrewByDay)[date],source:'dia da atividade'};
 const sibling=siblings.find(x=>x.planningCrew!==undefined);if(sibling)return {rows:JSON.parse(sibling.planningCrew),source:'atividade'};
 const teams=sheet?.planningTeams||[],team=t.planningTeamId?teams.find(x=>x.id===t.planningTeamId):teams.find(x=>normalize(x.discipline)===normalize(t.disciplina)&&normalize(x.name||`Equipe ${String(x.number).padStart(2,'0')} - ${x.discipline}`)===normalize(t.responsavel));
 return team?.crew?{rows:JSON.parse(team.crew),source:'cadastro da equipe'}:{rows:[],source:'não localizada'};
}
export function crewOf(t,date,sheet){return crewSource(sheet,t,date).rows;}
import {journeyFor} from './journey-model.js';
export function dayHours(t,date){return journeyFor(t,date)?.hours??t.teamBookings?.[date]?.hours??workHours(t.planningHours,6)*(['AM','PM'].includes(t.teamBookings?.[date]?.shift||t.planningShift)? .5:1);}
export function crewHH(rows,hours=6,basis='total'){return pcpRound(rows.filter(r=>basis!=='direct'||r.kind!=='support').reduce((n,r)=>n+r.count*(r.hours??hours),0));}
export function plannedHH(t,date,basis='total',sheet){const rows=crewOf(t,date,sheet);return rows.length?crewHH(rows,dayHours(t,date),basis):null;}
export function plannedProductivity(sheet,t,{date,basis,share}={}){
 const services=groupMembers(sheet,t).filter(x=>!x.servicePhase||x.servicePhase==='EXECUTION');
 const defaultShare=t.planningLaborShare??(services.length===1?100:0);
 const overrides=JSON.parse(t.planningRateByDay||'{}');
 const dates=(date?[date]:Object.keys(t.dailyPlan||{})).filter(d=>t.dailyPlan[d]>0);if(!dates.length)return null;
 let qty=0,hh=0;for(const d of dates){const day=overrides[d];
 const fraction=share??day?.share??defaultShare;
 const h=plannedHH(t,d,basis??day?.basis??t.planningProductivityBasis??'total',sheet);
 if(h===null||h<=0||!(fraction>0&&fraction<=100))return null;
 qty+=t.dailyPlan[d];hh+=h*fraction/100;}return hh>0?{qty:pcpRound(qty),hh:pcpRound(hh),rate:qty/hh}:null;
}
export function laborRecord(sheet,t,date){return (sheet.planningLabor||[]).find(r=>r.groupId===laborGroup(t)&&r.date===date);}
export function dayLocked(sheet,t,date){return Object.hasOwn(t.dailyExec||{},date)||!!laborRecord(sheet,t,date);}
export function saveLabor(sheet,t,date,rows,allocations={}){
 if(!pcpDate(date))throw Error('Informe uma data válida.');const crew=cleanCrew(rows,{actual:true});if(!crew.length)throw Error('Informe o efetivo para confirmar as horas trabalhadas.');const hh=crewHH(crew),members=groupMembers(sheet,t),valid=new Set(members.map(x=>String(x.id))),clean={};let sum=0;
 for(const [id,value] of Object.entries(allocations)){if(value===''||value===null||value===undefined)continue;const n=Number(value);if(!valid.has(id)||!Number.isFinite(n)||n<0)throw Error('Confira o rateio de HH entre os ativos.');clean[id]=pcpRound(n);sum+=n;}if(sum>hh+.009)throw Error('O rateio por ativo não pode superar o HHT da equipe.');
 const old=laborRecord(sheet,t,date),record={id:old?.id||crypto.randomUUID(),groupId:laborGroup(t),date,crew:JSON.stringify(crew),allocations:JSON.stringify(clean),at:new Date().toISOString(),supervisor:t.planningSupervisor||'',foreman:t.planningForeman||'',team:t.responsavel||''};
 sheet.planningLabor||=[];sheet.planningLabor=old?sheet.planningLabor.map(r=>r.id===old.id?record:r):[...sheet.planningLabor,record];sheet.planningLaborHistory=JSON.stringify([...JSON.parse(sheet.planningLaborHistory||'[]'),{before:old||null,after:record}]);return record;
}
export function actualHH(sheet,t,date,basis='total'){const record=laborRecord(sheet,t,date);if(!record)return null;return crewHH(JSON.parse(record.crew),6,basis);}
export function assetActualIndex(sheet,t,date){const record=laborRecord(sheet,t,date);if(!record)return null;const allocations=JSON.parse(record.allocations),hh=allocations[String(t.id)];if(!hh)return null;const qty=t.dailyExec?.[date]||0;return {hh,qty,productivity:qty/hh,consumption:qty>0?hh/qty:null};}
export function assetActualSummary(sheet,t){let hh=0,qty=0,coveredDays=0;for(const date of new Set((sheet.planningLabor||[]).filter(r=>r.groupId===laborGroup(t)).map(r=>r.date))){const index=assetActualIndex(sheet,t,date);if(index){hh+=index.hh;qty+=index.qty;coveredDays++;}}return hh>0?{hh:pcpRound(hh),qty:pcpRound(qty),coveredDays,productivity:qty/hh,consumption:qty>0?hh/qty:null}:null;}
export function laborSummary(sheet,t){const members=groupMembers(sheet,t),dates=[...new Set(members.flatMap(x=>x.activeDays||[]))],records=(sheet.planningLabor||[]).filter(r=>r.groupId===laborGroup(t));const actual=pcpRound(records.reduce((n,r)=>n+crewHH(JSON.parse(r.crew)),0));return {people:crewOf(t,undefined,sheet).reduce((n,r)=>n+r.count,0),planned:dates.some(d=>crewOf(t,d,sheet).length)?pcpRound(dates.reduce((n,d)=>n+(plannedHH(t,d,'total',sheet)||0),0)):null,actual:records.length?actual:null,unconfirmed:dates.filter(d=>members.some(x=>Object.hasOwn(x.dailyExec||{},d))&&!records.some(r=>r.date===d)).length};}
export function applyFormation(sheet,root,form,calendar,{newlyCreated=false}={}){
 const members=groupMembers(sheet,root),rows=form.crew===undefined?crewOf(root,undefined,sheet):cleanCrew(form.crew),hours=workHours(form.hours,form.projectHours??root.planningHours??6),hoursChanged=hours!==(root.planningHours??6);
 const team=sheet.planningTeams?.find(t=>t.id===root.planningTeamId);if(team&&!team.memberIds&&form.saveCrewTemplate!==false&&rows.length)team.crew=JSON.stringify(rows);
 sheet.planningRoles=roleCatalog({...sheet,planningRoles:[...(sheet.planningRoles||[]),...rows.map(r=>r.role)]});
 for(const t of members){t.planningCrew=JSON.stringify(rows);t.planningHours=hours;for(const date of t.activeDays){if(dayLocked(sheet,t,date))continue;if(newlyCreated||hoursChanged||form.scheduleChanged||form.shiftChanged||!t.teamBookings?.[date]){const shift=calendar[date]||t.teamBookings?.[date]?.shift||t.planningShift||'FULL';t.teamBookings||={};t.teamBookings[date]={shift,hours:pcpRound(hours*(shift==='FULL'?1:.5))};}}}
}
