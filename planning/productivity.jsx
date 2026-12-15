import {recalculateProductivity,productivityForm,displayedRate,rateValue} from './productivity-model.js';
import {laborSummary,groupMembers,assetActualSummary,crewSource,plannedProductivity} from './labor-model.js';
import {CrewFields} from './labor.jsx';
import {journeyFor} from './journey-model.js';
const dateLabel=d=>d?d.split('-').reverse().join('/'):'—';
const PCPReact=H,fmt=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits: Math.abs(n) > 0 && Math.abs(n) < 0.01 ? 8 : 2});
export function ProductivityEditor({taskId,iso}){
 const {sheet,store,data}=G(),initial=sheet.tasks.find(t=>t.id===taskId),tasks=groupMembers(sheet,initial).filter(t=>!t.servicePhase||t.servicePhase==='EXECUTION'),[selected,setSelected]=PCPReact.useState(tasks.some(t=>t.id===taskId)?taskId:tasks[0]?.id||taskId),task=sheet.tasks.find(t=>t.id===selected);
 const [form,setForm]=PCPReact.useState(()=>productivityForm(sheet,task,iso));
 const [preview,setPreview]=PCPReact.useState(null),[error,setError]=PCPReact.useState('');
 const rateEnabled=['keepRate','dayRate','estimateCrew'].includes(form.mode);
 const customJourney=journeyFor(task,iso);
 function update(patch){setForm(old=>({...old,...patch}));setPreview(null);setError('');}
 const set=(key,value)=>update({[key]:value});
 function changeTask(id){
   const next=tasks.find(x=>x.id===Number(id));
   if(!next)return;
   setSelected(next.id);
   update(productivityForm(sheet,next,iso,form.rateMode));
 }
 function changeUnit(unit){
   const converted=Number(form.rate)>0?displayedRate(rateValue(form.rate,form.rateMode),unit):'';
   update({rateMode:unit,rate:converted});
 }
 function calculate(){
   try{
     const result=recalculateProductivity(structuredClone(sheet),selected,form);
     setPreview({result,revision:data.saveRevision});setError('');
   }catch(e){setError(e.message);setPreview(null);}
 }
 PCPReact.useEffect(()=>{
   const timer=setTimeout(calculate,300);
   return ()=>clearTimeout(timer);
 },[selected,form,sheet,data.saveRevision]);
 function apply(){if(!preview||preview.result.estimate)return;if(preview.revision!==store.getSnapshot().data.saveRevision){setError('A programação mudou. Gere uma nova prévia antes de aplicar.');setPreview(null);return;}let failure;const ok=store.transaction('Previsão de produtividade e prazo atualizada.',(_,s)=>{try{recalculateProductivity(s,selected,form);}catch(e){failure=e;throw e;}});if(ok)store.open(null);else setError(failure?.message||'Confira a previsão.');}
 const summary=laborSummary(sheet,task),actual=assetActualSummary(sheet,task),source=crewSource(sheet,task,iso),scheduled=plannedProductivity(sheet,task,{date:iso});
 return <Qf title={iso?'Ajuste pontual — produtividade e prazo':'Equipe, HHT, produtividade e prazo'} subtitle={initial.serviceGroupName||initial.atividade} wide onClose={()=>store.open(null)} footer={<>{error&&<span role="alert" className="resource-warning">{error}</span>}{preview&&!preview.result.estimate&&<span role="status">Término {dateLabel(preview.result.before.end)} → {dateLabel(preview.result.after.end)}</span>}<button onClick={()=>store.open(null)}>Fechar</button>{form.mode==='estimateCrew'?<button onClick={()=>set('mode','keepRate')}>Ajustar equipe e prazo</button>:<button onClick={calculate}>Calcular prévia</button>}{form.mode!=='estimateCrew'&&<button className="pcp-primary" disabled={!preview} onClick={apply}>Aplicar recálculo</button>}</>}><div className="pcp-editor"><p>HH previstos da atividade: {summary.planned===null?'Equipe não informada':fmt(summary.planned)} · HHT realizado: {summary.actual===null?'Não confirmado':fmt(summary.actual)}{summary.unconfirmed?` · ${summary.unconfirmed} dia(s) com execução sem horas confirmadas`:''}.</p>
 <p className="helper">Efetivo carregado: {source.rows.length?`${source.rows.reduce((n,r)=>n+Number(r.count),0)} pessoa(s), da fonte ${source.source}.`:`Nenhuma formação localizada nesta atividade ou na equipe vinculada. Não é necessário cadastrar novamente uma formação existente: confira o vínculo da equipe em Editar tudo.`}</p>{scheduled&&!task.planningProductivity&&<p>Índice necessário para cumprir a programação: <strong>{fmt(scheduled.rate)} {task.unit}/HH · {fmt(1/scheduled.rate)} HH/{task.unit}</strong>. Você pode usar esse valor como referência inicial.</p>}<p>{actual?`Índice realizado de ${task.serviceName||task.atividade}: ${fmt(actual.qty)} ${task.unit} / ${fmt(actual.hh)} HH = ${fmt(actual.productivity)} ${task.unit}/HH${actual.consumption!==null?" · "+fmt(actual.consumption)+" HH/"+task.unit:""}. Calculado somente nos ${actual.coveredDays} dia(s) com HH atribuídos a este serviço.`:"Índice realizado deste serviço: confirme as horas e o rateio no avanço diário."}</p>{customJourney&&<p className="helper">Horário de {customJourney.start} a {customJourney.end} · {fmt(customJourney.hours)} h produtivas. Altere a jornada no calendário de Editar tudo.</p>}
 <div className="pcp-form-grid">
 <label className="pcp-field"><span>Ativo / serviço do cálculo</span><select value={selected} onChange={e=>changeTask(e.target.value)}>{(tasks.length?tasks:[initial]).map(t=><option key={t.id} value={t.id}>{t.serviceName||t.atividade} · {t.unit}</option>)}</select></label>
 <label className="pcp-field"><span>O que recalcular?</span><select value={form.mode} onChange={e=>set('mode',e.target.value)}>{iso?<><option value="dayQuantity">Quantidade deste dia</option><option value="dayRate">Índice → produção deste dia</option></>:<><option value="keepDates">Manter datas → distribuir saldo e calcular índice necessário</option><option value="keepRate">Manter índice → calcular produção e término</option><option value="duration">Definir dias → calcular produção e índice necessário</option><option value="estimateCrew">Estimar efetivo pelo índice e prazo</option></>}</select></label>
 <label className="pcp-field"><span>{iso?'Dia do ajuste':'Início do saldo a recalcular'}</span><input type="date" disabled={!!iso} value={form.from} onInput={e=>set('from',e.target.value)}/></label>
 <label className="pcp-field"><span>{iso?'Horas por pessoa neste dia':'Jornada inteira — horas por pessoa/dia'}</span><input type="number" min="0.01" max="24" step="0.01" disabled={!!customJourney} value={customJourney?.hours??form.hours} onChange={e=>set('hours',e.target.value)}/></label>
 <label className="pcp-field"><span>Índice de referência</span><input type="number" min="0.000001" step="any" disabled={!rateEnabled} value={rateEnabled?form.rate:""} onChange={e=>set('rate',e.target.value)} placeholder={rateEnabled?'Informe o índice':'Calculado na prévia'}/></label>
 <label className="pcp-field"><span>Unidade do índice</span><select value={form.rateMode} onChange={e=>changeUnit(e.target.value)}><option value="perHH">{task.unit}/HH — maior produz mais</option><option value="hhPerUnit">HH/{task.unit} — maior consome mais horas</option></select></label>
 <label className="pcp-field"><span>Parcela dos HH da equipe para este ativo (%)</span><input type="number" min="0" max="100" step="0.01" value={form.share} onChange={e=>set('share',e.target.value)}/></label>
 <label className="pcp-field"><span>Horas usadas no índice previsto</span><select value={form.basis} onChange={e=>set('basis',e.target.value)}><option value="total">Toda a equipe</option><option value="direct">Somente produção direta</option></select></label>{['duration','estimateCrew'].includes(form.mode)&&<label className="pcp-field"><span>Dias de trabalho disponíveis</span><input type="number" min="1" step="1" value={form.days} onChange={e=>set('days',e.target.value)}/></label>}{iso&&<>
 <label className="pcp-field"><span>Quantidade prevista neste dia</span><input disabled={form.mode!=='dayQuantity'} type="number" min="0" step={task.planningAssetWhole?'1':'.01'} value={form.quantity} onChange={e=>set('quantity',e.target.value)}/></label>
 <label className="pcp-field"><span>Saldo dos próximos dias</span><select value={form.settlement} onChange={e=>set('settlement',e.target.value)}><option value="keepDates">Redistribuir mantendo as datas restantes</option><option value="keepRate">Ajustar término pelo índice previsto dos outros dias</option></select></label></>}</div><details open={!form.crew.length}><summary>Efetivo previsto {iso?'somente neste dia':'da atividade'}</summary>{JSON.parse(task.planningPeople||'[]').length?<p>{form.crew.map(r=>`${r.count} ${r.role}`).join(' · ')}<br/>Equipe nominal: ajuste os integrantes em Editar tudo antes de recalcular.</p>:<CrewFields rows={form.crew} onChange={rows=>set('crew',rows)} sheet={sheet}/>}</details>
 <p className="helper">Sem efetivo, você pode distribuir quantidade por datas ou definir duração. HHT e índice por HH não serão inventados. Em vários ativos, informe a parcela de HH de cada um, somando no máximo 100%.</p>
 <p className="helper">O realizado e as horas confirmadas não são alterados. Dias já apontados não recebem nova produção. Preparação, fabricação e outros ativos não têm suas datas movidas por este cálculo.</p>{preview?.result.estimate&&<section className="pcp-recalc-preview" role="status">
    <h3>Efetivo necessário · {preview.result.requiredPeople} {form.basis==='direct'?'em produção direta':'na equipe'}</h3>
    <p>{preview.result.availablePeople} na formação atual · {Math.max(0,preview.result.requiredPeople-preview.result.availablePeople)} a acrescentar.</p>
    <p>{fmt(preview.result.remaining)} {task.unit} · {fmt(preview.result.plannedHH)} HH necessários para o serviço · {preview.result.days} dias até {dateLabel(preview.result.after.end)}.</p>
    <p>{preview.result.warnings[0]} A estimativa não cadastra nem aloca pessoas.</p>
 </section>}
 {preview&&!preview.result.estimate&&<section className="pcp-recalc-preview"><h3>Prévia — antes → depois</h3><p>Término do serviço selecionado: {dateLabel(preview.result.before.end)} → <strong>{dateLabel(preview.result.after.end)}</strong></p><p>Efetivo: {preview.result.people||'não informado'} · HH previstos do saldo/ativo: {preview.result.plannedHH===null?'não calculados':fmt(preview.result.plannedHH)}</p>{preview.result.required!==null&&<p>Produtividade necessária: <strong>{fmt(preview.result.required)} {task.unit}/HH{preview.result.required>0?' · '+fmt(1/preview.result.required)+' HH/'+task.unit:''}</strong> · meta exigida pelas datas.</p>}<p>Produção em {dateLabel(form.from)} · {fmt(preview.result.before.plan[form.from])} → <strong>{fmt(preview.result.after.plan[form.from])} {task.unit}</strong></p>
 <details><summary>Conferir todas as datas</summary><div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Dia</th><th>Antes ({task.unit})</th><th>Depois ({task.unit})</th></tr></thead><tbody>{[...new Set([...Object.keys(preview.result.before.plan),...Object.keys(preview.result.after.plan)])].sort().map(d=><tr key={d}><td>{dateLabel(d)}</td><td>{fmt(preview.result.before.plan[d])}</td><td>{fmt(preview.result.after.plan[d])}</td></tr>)}</tbody></table></div></details>{preview.result.warnings.map(w=><p key={w} role="status">{w}</p>)}</section>}</div></Qf>;
}
