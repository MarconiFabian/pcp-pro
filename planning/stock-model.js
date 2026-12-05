import {archivedExecutions} from './project-model.js';
import {pcpRound,pcpExecuted,pcpDate} from './model.js';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
export const stockKey=a=>[a.type,a.fluid,a.front,a.local,a.tag,a.unit].map(norm).join('|');
export const stockLabel=a=>[a.type,a.fluid,a.tag].filter(Boolean).join(' · ');
export const stockArea=a=>[a.front,a.local].filter(Boolean).join(' · ');
export function stockTasks(sheet,id){return [...sheet.tasks,...archivedExecutions(sheet)].filter(t=>t.planningStockId===id);}
export function stockBalance(sheet,asset){
 const tasks=stockTasks(sheet,asset.id),executed=pcpRound(tasks.reduce((n,t)=>n+pcpExecuted(t),0));
 const pending=pcpRound(tasks.reduce((n,t)=>n+Object.entries(t.dailyPlan).reduce((s,[d,q])=>s+Math.max(0,q-(t.dailyExec[d]||0)),0),0));
 return {executed,pending,available:pcpRound(asset.qty-executed-pending),remaining:pcpRound(asset.qty-executed),pct:pcpRound(executed/asset.qty*100)};
}
export function stockStatus(sheet,a){const b=stockBalance(sheet,a),dates=stockTasks(sheet,a.id).flatMap(t=>Object.entries(t.dailyPlan).filter(([d,q])=>q>(t.dailyExec[d]||0)).map(([d])=>d));return b.executed>=a.qty?'Concluído':b.available<-.009?'Quantitativo excedido — revisar':a.end&&dates.some(d=>d>a.end)?'Programação além do prazo':b.available<=.009?'Totalmente programado; execução pendente':'Saldo disponível';}
export function saveStock(sheet,input){
 const a={...input,id:input.id||crypto.randomUUID(),type:input.type.trim(),fluid:(input.fluid||'').trim(),front:input.front.trim(),local:input.local.trim(),tag:(input.tag||'').trim(),unit:input.unit.trim(),qty:Number(input.qty),weight:Number(input.weight||1),start:input.start||'',end:input.end||''};
 if(!a.type||!a.front||!a.local||!a.unit||!Number.isFinite(a.qty)||a.qty<=0||a.qty>1e9||!Number.isFinite(a.weight)||a.weight<=0)throw Error('Informe tipo, frente, local, unidade, quantidade e peso válidos.');
 if((a.start&&!pcpDate(a.start))||(a.end&&!pcpDate(a.end))||(a.start&&a.end&&a.end<a.start))throw Error('Confira início e término previstos do ativo.');
 const all=sheet.planningStocks||[],old=all.find(x=>x.id===a.id),linked=stockTasks(sheet,a.id);
 if(all.some(x=>x.id!==a.id&&stockKey(x)===stockKey(a)))throw Error('Este ativo já existe neste fluido, trecho e local. Edite o cadastro existente.');
 if(old&&linked.length&&['type','fluid','front','local','tag','unit'].some(k=>norm(old[k])!==norm(a[k])))throw Error('Este ativo tem atividades vinculadas. Preserve sua identificação, local e unidade; crie outro cadastro para outro ativo.');
 if(a.qty<stockBalance(sheet,a).executed-.009)throw Error('O total não pode ser menor que o já executado.');
 const revisions=old?.revisions?JSON.parse(old.revisions):[];
 if(old&&JSON.stringify({...old,revisions:undefined})!==JSON.stringify({...a,revisions:undefined}))revisions.push({at:new Date().toISOString(),before:{qty:old.qty,start:old.start,end:old.end,weight:old.weight},after:{qty:a.qty,start:a.start,end:a.end,weight:a.weight}});
 a.revisions=JSON.stringify(revisions);sheet.planningStocks=old?all.map(x=>x.id===a.id?a:x):[...all,a];return a;
}
export function deleteStock(sheet,id){if(stockTasks(sheet,id).length)throw Error('Desvincule as atividades antes de excluir o ativo.');sheet.planningStocks=(sheet.planningStocks||[]).filter(a=>a.id!==id);}
export function validateStockLink(sheet,asset,form,task){
 if(!asset.stockId)return;
 const stock=(sheet.planningStocks||[]).find(a=>a.id===asset.stockId);
 if(!stock)throw Error('O ativo selecionado não está mais cadastrado no controle de quantitativos.');
 if(norm(stock.front)!==norm(form.frente)||norm(stock.local)!==norm(form.localAtividade))throw Error('O ativo do controle de quantitativos precisa pertencer à frente e ao local desta atividade.');
 if(norm(stock.unit)!==norm(asset.unit))throw Error('Preserve a unidade cadastrada no controle de quantitativos.');
 if(task&&pcpExecuted(task)>0&&task.planningStockId!==asset.stockId)throw Error('Um ativo com execução não pode ser transferido para outro cadastro de quantitativo.');
}
export function captureExecution(task,date,qty){
 if(!task.planningStockId||task.dailyExec?.[date]===qty)return;
 const people=JSON.parse(task.planningExecutionPeople||'{}'),history=JSON.parse(task.planningExecutionHistory||'[]');
 const record={supervisor:task.planningSupervisor||'',foreman:task.planningForeman||'',team:task.responsavel||'',at:new Date().toISOString(),qty};
 history.push({date,before:task.dailyExec?.[date]??null,after:qty,...record});people[date]=record;
 task.planningExecutionPeople=JSON.stringify(people);task.planningExecutionHistory=JSON.stringify(history);
}
export function stockEvents(sheet,asset){
 return stockTasks(sheet,asset.id).flatMap(t=>{const people=JSON.parse(t.planningExecutionPeople||'{}');return [...new Set([...Object.keys(t.dailyPlan),...Object.keys(t.dailyExec)])].sort().filter(d=>(t.dailyPlan[d]||0)>0||(t.dailyExec[d]||0)>0).map(date=>({archived:t.planningArchived,taskId:t.id,sheetId:t.planningSheetId,originalId:t.planningOriginalId??t.id,date,activity:t.serviceGroupName||t.atividade,team:t.responsavel||'Equipe a definir',supervisor:t.planningSupervisor||'Não informado',planned:t.dailyPlan[date]||0,executed:t.dailyExec[date]||0,pending:Math.max(0,(t.dailyPlan[date]||0)-(t.dailyExec[date]||0)),people:people[date]||null}));});
}
export function areaProgress(sheet,assets){const weight=assets.reduce((n,a)=>n+a.weight,0);return weight?pcpRound(assets.reduce((n,a)=>n+Math.min(100,stockBalance(sheet,a).pct)*a.weight,0)/weight):0;}
