import {finishEstimate,entriesFor,makeReport} from './dispatch-model.js';
import {shareDate,sharePeriod} from './share-model.js';
import {pcpAdd} from './model.js';
const PCPReact=H;
const fmt=v=>v==null?'—':v.toLocaleString('pt-BR',{maximumFractionDigits:3});
export function Operations(){
 const {data,sheet,store}=G();
 const [offset,setOffset]=H.useState(0);
 const {start,end}=sharePeriod('week',pcpAdd(data.referenceDate,offset*7));
 const finish=H.useMemo(()=>finishEstimate(sheet,data.referenceDate),[sheet,data.referenceDate]);
 const report=H.useMemo(()=>{
  const o={start,end,reference:data.referenceDate,mode:'compare',stages:true};
  return makeReport(sheet,o,entriesFor(sheet,o));
 },[start,end,sheet,data.referenceDate]);
 const dates=Array.from({length:7},(_,i)=>pcpAdd(start,i));
 const roles=[...new Set(report.histogram.map(x=>x.role))];
 const n=(date,role,k='count')=>report.histogram.filter(r=>r.date===date&&(!role||role===r.role)).reduce((s,r)=>s+r[k],0);
 const max=Math.max(1,...dates.map(d=>n(d)));
 return <article className="ops"><div className="ops-head"><h2>Produção e efetivo</h2>
 <div className="dispatch-actions"><button onClick={()=>setOffset(offset-1)} aria-label="Semana anterior">‹</button><button onClick={()=>setOffset(0)}>{shareDate(start)} – {shareDate(end)}</button><button onClick={()=>setOffset(offset+1)} aria-label="Próxima semana">›</button></div></div>
 <div className="ops-stats">
 <button title="Ritmo médio nos dias programados até a referência. Considera calendário e saldo." onClick={()=>store.setView('dashboard')}>Término estimado · programação<strong>{finish.finish?shareDate(finish.finish):'Sem projeção'}</strong><small>{finish.missing?finish.missing+' serviço(s) sem ritmo ou em pausa':'Ritmo até '+shareDate(data.referenceDate)}</small></button>
 <button onClick={()=>store.open({kind:'reports'})}>HH previstos · semana<strong>{fmt(report.summary.hh)}</strong><small>Com efetivo informado</small></button>
 <button onClick={()=>store.open({kind:'reports'})}>HHT realizados · semana<strong>{fmt(report.summary.actualHH)}</strong><small>Somente horas confirmadas</small></button>
 </div>
 <details><summary>Histograma por função e índices por ativo</summary>
 {roles.length?<><p>Efetivo previsto por dia · {sheet.name}</p>
 <div className="histogram">{dates.map(d=><div key={d}><b>{n(d)}</b><i style={{height:Math.round(n(d)*80/max)}}/>{shareDate(d).slice(0,5)}</div>)}</div>
 <div className="dispatch-table"><table><thead><tr><th>Função</th>{dates.map(d=><th key={d}>{shareDate(d).slice(0,5)}</th>)}</tr></thead><tbody>{roles.map(role=><tr key={role}><td>{role}</td>{dates.map(d=><td key={d}>{n(d,role)}</td>)}</tr>)}<tr><td>HH previstos</td>{dates.map(d=><td key={d}>{fmt(n(d,null,'hh'))}</td>)}</tr></tbody></table></div>
 <p>Uma matrícula por dia. Equipes sem nomes usam as quantidades informadas. As horas refletem as reservas, inclusive em sobreposições.</p></>:<p>Sem efetivo previsto nesta semana.</p>}
 {report.warnings.filter(w=>w.includes('conflito(s)')).map(w=><p key={w}>{w}</p>)}
 <div className="dispatch-table"><table><thead><tr><th>Data</th><th>Ativo</th><th>Meta</th><th>Realizado</th><th>Unidade</th><th>Índice previsto</th><th>Índice real</th></tr></thead><tbody>{report.rows.map((r,i)=><tr key={i}><td>{shareDate(r.date)}</td><td>{r.asset}</td><td>{fmt(r.planned)}</td><td>{fmt(r.actual)}</td><td>HH/{r.unit}</td><td>{fmt(r.rate)}</td><td>{fmt(r.actualRate)}</td></tr>)}</tbody></table></div>
 <p>— indica falta de dados ou de rateio confirmado.</p></details></article>
}
