import {dayLocked} from './labor-model.js';
import {LaborDayFields,initialLaborDraft,commitLaborDraft} from './labor.jsx';
import {assetTasks,assetDayStats,assetInput,setAssetPlan,distributeAsset} from './asset-model.js';
import {pcpRound,pcpProgressStage,pcpExecuted,pcpDate,pcpRemaining} from './model.js';
const PCPReact=H;
const NativeDay=bF;
const fmt=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits: Math.abs(n) > 0 && Math.abs(n) < 0.01 ? 8 : 2});
export function AssetDayRouter({taskId,iso}){
  const {sheet}=G(),task=sheet.tasks.find(t=>t.id===taskId),members=task?.serviceGroupId?sheet.tasks.filter(t=>t.serviceGroupId===task.serviceGroupId):[task],assets=assetTasks(members.filter(Boolean));
  return task?.planningAssetId&&assets.length?<AssetDay taskId={taskId} iso={iso}/>:<NativeDay taskId={taskId} iso={iso}/>;
}
export function AssetTotals({tasks,onClose,onEdit}){
 return <Qf title="Avanço acumulado dos ativos" onClose={onClose} footer={<button onClick={onClose}>Fechar</button>}><div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Ativo</th><th>Executado / total</th><th>Avanço</th><th>Peso</th></tr></thead><tbody>{tasks.map(t=>{const actual=pcpExecuted(t),pct=pcpRound(actual/t.plannedQty*100);return <tr key={t.id} data-progress-stage={pcpProgressStage(pct)}><td>{t.serviceName}</td><td>{fmt(actual)} / {fmt(t.plannedQty)} {t.unit}</td><td>{fmt(pct)}%</td><td>{t.serviceWeight||1}</td></tr>;})}</tbody></table></div><button onClick={onEdit}>Editar ativos e pesos</button></Qf>;
}
function AssetDay({taskId,iso}){
 const {sheet,store}=G(),owner=sheet.tasks.find(t=>t.id===taskId),tasks=assetTasks(sheet.tasks.filter(t=>t.serviceGroupId===owner.serviceGroupId));
 const [values,setValues]=PCPReact.useState({}),[plans,setPlans]=PCPReact.useState({}),[modes,setModes]=PCPReact.useState({}),[error,setError]=PCPReact.useState(''),[redistribute,setRedistribute]=PCPReact.useState(false),[native,setNative]=PCPReact.useState(false);
 const [query,setQuery]=PCPReact.useState('');
 const [labor,setLabor]=PCPReact.useState(()=>initialLaborDraft(sheet,owner,iso));
 function run(label,fn,close=false){setError('');let failure;const ok=store.transaction(label,(_,s)=>{try{fn(s);}catch(e){failure=e;throw e;}});if(!ok)setError(failure?.message||'Não foi possível salvar. Confira os dados.');else if(close)store.open(null);return ok;}
 function save(){run('Avanço diário dos ativos atualizado.',s=>{for(const original of tasks){const task=s.tasks.find(t=>t.id===original.id),plan=plans[task.id],value=values[task.id];
   if(plan!==undefined&&plan!=='')setAssetPlan(task,iso,Number(plan));
   if(value===undefined||value==='')continue;
   if(!task.activeDays.includes(iso))throw Error(`${task.serviceName}: informe primeiro a quantidade programada neste dia.`);
   const qty=assetInput(task,iso,value,modes[task.id]||'quantity');jP(task,iso);FP(s,task,iso,qty,task.dailyProblems[iso]?.category||'',task.dailyProblems[iso]?.note||'','none',task.dailyExecutionNotes?.[iso]?.note||'');
 }commitLaborDraft(s,s.tasks.find(t=>t.id===owner.id),iso,labor);},true);}
 function distribute(){if(run('Saldo dos ativos distribuído nos dias restantes.',s=>{for(const original of tasks){const task=s.tasks.find(t=>t.id===original.id);if(pcpRemaining(task)<.01)continue;const dates=task.activeDays.filter(d=>d>=iso),calendar=Object.fromEntries(dates.map(d=>[d,task.teamBookings?.[d]?.shift||task.planningShift||'FULL']));if(!dates.some(d=>!Object.hasOwn(task.dailyExec,d)))throw Error(`${task.serviceName}: marque primeiro dias futuros sem execução no calendário da atividade.`);distributeAsset(task,task.activeDays,calendar,{from:iso});}})){setPlans({});setRedistribute(false);}}
 if(native)return <><div className="pcp-native-return"><button onClick={()=>setNative(false)}>← Voltar aos ativos deste dia</button></div><NativeDay taskId={taskId} iso={iso}/></>;
 return <Qf title={owner.serviceGroupName||owner.atividade} subtitle={`Avanço por ativo · ${iso.split('-').reverse().join('/')} · ${owner.localAtividade||owner.frente}`} wide onClose={()=>store.open(null)} footer={<><button onClick={()=>store.open(null)}>Cancelar</button><button className="pcp-primary" onClick={save}>Salvar avanços dos ativos</button></>}><div className="pcp-asset-day-editor">
 <p>Informe o executado de cada ativo neste dia. <strong>Campo vazio mantém o apontamento anterior.</strong> Percentuais digitados são relativos à quantidade programada neste dia.</p>
 {tasks.length>4&&<label className="pcp-field"><span>Buscar ativo neste dia</span><input value={query} onChange={e=>setQuery(e.target.value)}/></label>}
 <div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Ativo</th><th>Programado no dia</th><th>Já executado no dia</th><th>Novo executado</th><th>Informar em</th><th>Acumulado / meta</th></tr></thead><tbody>{tasks.filter(t=>!query||t.serviceName.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR'))).map(t=>{const stats=assetDayStats(t,[iso]);return <tr key={t.id} data-progress-stage={stats.stage}><th scope="row">{t.serviceName}</th><td><input aria-label={`Programado de ${t.serviceName}`} type="number" min="0" step={t.planningAssetWhole?'1':'.01'} disabled={dayLocked(sheet,t,iso)} value={plans[t.id]??stats.planned} onChange={e=>setPlans(v=>({...v,[t.id]:e.target.value}))}/> {t.unit}</td><td>{fmt(stats.executed)} {t.unit}<small>{fmt(stats.pct)}% do dia</small></td><td><input aria-label={`Executado de ${t.serviceName}`} type="number" min="0" step={(modes[t.id]||'quantity')==='quantity'&&t.planningAssetWhole?'1':'.01'} value={values[t.id]??''} placeholder={String(stats.executed)} onChange={e=>setValues(v=>({...v,[t.id]:e.target.value}))}/></td><td><select aria-label={`Modo de apontamento de ${t.serviceName}`} value={modes[t.id]||'quantity'} onChange={e=>{setModes(v=>({...v,[t.id]:e.target.value}));setValues(v=>({...v,[t.id]:''}));}}><option value="quantity">{t.unit}</option><option value="percent">% da meta do dia</option></select></td><td>{fmt(pcpExecuted(t))} / {fmt(t.plannedQty)} {t.unit}</td></tr>;})}</tbody></table></div>
<LaborDayFields sheet={sheet} task={owner} date={iso} draft={labor} onChange={setLabor}/>
 <div className="pcp-actions"><button onClick={()=>store.open({kind:'productivity',taskId:owner.id,iso})}>Índice / prazo deste dia</button><button onClick={()=>store.open({kind:'labor-day',taskId:owner.id,iso})}>Consultar HHT e índices realizados</button><button onClick={()=>setRedistribute(true)}>Distribuir saldo nos dias restantes</button><button onClick={()=>setNative(true)}>Recursos, horas e outras ações do dia</button><button onClick={()=>store.open({kind:'activity',taskId:owner.id})}>Editar tudo</button></div>
 {redistribute&&<div className="pcp-distribute-confirm" role="region" aria-label="Confirmar distribuição do saldo"><p>Redistribuir o saldo a partir de {iso.split('-').reverse().join('/')}? Quantidades executadas e linha de base serão preservadas. Ajustes manuais da previsão nos dias futuros serão substituídos. Salve os avanços digitados antes de usar esta ação.</p><button onClick={()=>setRedistribute(false)}>Cancelar distribuição</button><button onClick={distribute}>Confirmar distribuição do saldo</button></div>}
 {error&&<p role="alert" className="resource-warning">{error}</p>}</div></Qf>;
}
