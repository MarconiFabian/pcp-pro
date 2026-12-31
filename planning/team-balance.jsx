import {balanceData, chartBars, chartDays} from './team-balance-model.js';

const PCPReact=H;
const palette=['#245182','#744b87','#376e85','#a35425','#3c5b75','#5b4674','#8a503a'];
const dateLabel=date=>date?date.slice(5).split('-').reverse().join('/'):'';
const qty=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6});
const names=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
const match=(value,query)=>[value.title,value.place,value.cwa,value.cwp,value.lot].some(x=>x.toLocaleLowerCase('pt-BR').includes(query));
function windowLabel(slot,which){
  const hour=slot?.journey?.[which];
  return slot?dateLabel(slot.date)+(hour?' às '+hour:''):'—';
}

function priorServiceWindows(all,visible){
  const firstLot=new Map();
  for(const task of visible){
    if(!firstLot.has(task.team)||task.first.date<firstLot.get(task.team)) firstLot.set(task.team,task.first.date);
  }
  const grouped=new Map();
  for(const task of all){
    if(!firstLot.has(task.team)||task.cwa||task.last.date>firstLot.get(task.team)) continue;
    const context=/monovia|talha/i.test(task.title)?'monovias':'origem';
    const id='context|'+task.team+'|'+context;
    const prior=grouped.get(id);
    const first=prior&&prior.first.date<task.first.date?prior.first:task.first;
    const last=prior&&prior.last.date>task.last.date?prior.last:task.last;
    grouped.set(id,{id,team:task.team,context,first,last,title:context==='monovias'?'Monovias HT':'Serviço anterior'});
  }
  return [...grouped.values()];
}

export function TeamBalance({sheet}) {
  const {useState,useMemo}=PCPReact;
  const model=useMemo(()=>balanceData(sheet),[sheet]);
  const cwAs=names(model.tasks.map(t=>t.cwa));
  const [cwa,setCwa]=useState(cwAs.length===1?cwAs[0]:'');
  const [front,setFront]=useState('');
  const [team,setTeam]=useState('');
  const [search,setSearch]=useState('');
  const [selected,select]=useState(null);
  const base=model.tasks.filter(t=>(!cwa||t.cwa===cwa)&&(!front||t.front===front)&&(!team||t.team===team));
  const visible=base.filter(t=>match(t,search.trim().toLocaleLowerCase('pt-BR')));
  const background=cwa&&!search.trim()?priorServiceWindows(model.tasks,visible):[];
  const chart=[...visible,...background];
  const dates=chart.flatMap(t=>[t.first.date,t.last.date]).sort();
  const weekend=chart.some(t=>(t.slots||[]).some(s=>[0,6].includes(new Date(s.date+'T00:00:00Z').getUTCDay())));
  const days=chartDays(dates[0],dates.at(-1),weekend);
  const groups=chartBars(chart,days);
  const active=visible.find(t=>t.id===selected);
  const last=visible.reduce((winner,t)=>!winner||(t.last.date+' '+(t.last.journey?.end||''))>(winner.last.date+' '+(winner.last.journey?.end||''))?t:winner,null);
  const units=names(visible.map(t=>t.unit));
  const quantity=units.length===1?visible.reduce((sum,t)=>sum+(t.quantity||0),0):null;
  const weeks=days.map((d,i)=>({d,i})).filter(({d,i})=>i===0||new Date(d+'T00:00:00Z').getUTCDay()===1);
  return <section className="pcp-balance" aria-label="Balanceamento de equipes">
    <div className="pcp-balance-title"><div><h2>Balanceamento de equipes</h2><p>{sheet.name}</p></div><strong>{last?'Término · '+windowLabel(last.last,'end'):'Sem alocação no filtro'}</strong></div>
    <div className="pcp-balance-filters">
      <label>CWA<select value={cwa} onChange={e=>setCwa(e.target.value)}><option value="">Todos os CWAs</option>{cwAs.map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Frente<select value={front} onChange={e=>setFront(e.target.value)}><option value="">Todas as frentes</option>{names(model.tasks.map(t=>t.front)).map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Equipe<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Todas as equipes</option>{names(model.tasks.map(t=>t.team)).map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Atividade ou local<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="TAG, lote ou descrição"/></label>
    </div>
    <div className="pcp-balance-stats"><span>{groups.length} equipes · {visible.length} atividades {quantity!==null?'· '+qty.format(quantity)+' '+units[0]:''}</span><span>{model.conflicts?model.conflicts+' sobreposições na programação':'0 sobreposições nos horários informados'}</span></div>
    {groups.length>0&&<div className="pcp-balance-scroll" tabIndex={0} aria-label="Gráfico por equipe">
      <div className="pcp-balance-grid" style={{minWidth:190+days.length*24}}>
        <div className="pcp-balance-axis"><div>Equipe</div><div className="pcp-balance-weeks">{weeks.map(({d,i})=><span key={d} style={{left:i/days.length*100+'%'}}>{dateLabel(d)}</span>)}</div></div>
        {groups.map(({team,bars,lanes},i)=><div className="pcp-balance-row" key={team}>
          <div className="pcp-balance-name">{team}</div>
          <div className="pcp-balance-lane" style={{minHeight:12+lanes*30}}>
            {weeks.map(({d,i})=><i key={d} style={{left:i/days.length*100+'%'}}/>)}
            {bars.map(bar=><button type="button" className={'pcp-balance-bar'+(bar.task.context?' pcp-balance-context':'')} key={bar.key}
              style={{top:6+30*bar.lane,left:bar.start/days.length*100+'%',width:(bar.end-bar.start)/days.length*100+'%',background:bar.task.context==='monovias'?'#d6e0e9':bar.task.context?'#f4e6d4':palette[i%palette.length]}}
              aria-label={bar.task.title+' · '+team} title={bar.task.title} onClick={()=>!bar.task.context&&select(bar.task.id)} aria-disabled={!!bar.task.context}>
              {bar.task.context?bar.task.title:bar.task.lot||bar.task.title}
            </button>)}
          </div>
        </div>)}
      </div>
    </div>}
    {active&&<article className="pcp-balance-detail" aria-live="polite">
      <h3>{active.title}</h3>
      <dl><div><dt>Equipe</dt><dd>{active.team}</dd></div><div><dt>Área e local</dt><dd>{[active.front,active.place].filter(Boolean).join(' · ')||'—'}</dd></div>
      <div><dt>Início e término previstos</dt><dd>{windowLabel(active.first,'start')} a {windowLabel(active.last,'end')}</dd></div>
      <div><dt>Quantidade e índice</dt><dd>{qty.format(active.quantity||0)} {active.unit}{active.rate?' · '+qty.format(Number(String(active.rate).replace(',','.')))+' '+active.rateUnit:''}</dd></div>
      <div><dt>Formação</dt><dd>{active.crew||'A definir'}</dd></div>
      {active.cwa&&<div><dt>CWA e CWP</dt><dd>{[active.cwa,active.cwp].filter(Boolean).join(' · ')}</dd></div>}</dl>
      {active.condition&&<p>{active.condition}</p>}
      <details><summary>Agenda diária e fonte</summary>{active.source&&<p>{active.source}</p>}<ul>{active.slots.map(s=><li key={s.date}>{windowLabel(s,'start')}{s.journey?'–'+s.journey.end:' · horário a definir'}</li>)}</ul></details>
    </article>}
    <p className="pcp-balance-caption">Cinza indica monovias e bege indica serviços anteriores. Selecione um lote para ver horários, formação e índice. A conferência de sobreposição usa os horários disponíveis na programação ativa.</p>
  </section>;
}
