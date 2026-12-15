import {reportTotals,reportCurve,progressMembers} from './report-model.js';
import {Dispatch} from './dispatch.jsx';
import {Operations} from './operations.jsx';
import {projectPeople,peopleBookings,workforceConflicts,personKey} from './workforce-model.js';
import {stockLabel,stockArea} from './stock-model.js';
import {linkedScaffoldCards} from './timeline-day-model.js';
const PCPReact=H;
const sections=[['Gestão','overview','projects'],['Planejamento','gantt','team-map','stocks'],['Recursos','workforce','resources','teams'],['Controle','dashboard','settings']];
const labels={stocks:'Quantitativos',settings:'Configurações',dashboard:'Indicadores',resources:'Equipamentos'};
const short={overview:'Início',gantt:'Agenda','team-map':'Mapa',workforce:'Equipes'};
export function Navigation({items,mobile=false}){
 const {data,store}=G();
 const [more,setMore]=H.useState(false);
 H.useEffect(()=>{
   if(mobile)return;
   const attach=()=>{
     const node=document.getElementById('pcp-cloud'),slot=document.getElementById('cloud-slot');
     if(!slot||!node)return false;
     slot.append(node);return true;
   };
   if(attach())return;
   const observer=new MutationObserver(()=>{if(attach())observer.disconnect()});
   observer.observe(document.body,{childList:true});
   return ()=>observer.disconnect();
 },[mobile]);
 function go(id){
   setMore(false);
   if(matchMedia('(max-width:767px)').matches&&data.sidebarExpanded)store.patch({sidebarExpanded:false});
   store.setView(id);
 }
 function link(id){
  const item=items.find(i=>i.id===id);
  if(!item)return null;
  const Icon=item.icon;
  return <button key={id} type="button" aria-current={data.activeView===id?'page':undefined} aria-label={item.name} title={item.name} onClick={()=>go(id)}>
    <Icon size={19} strokeWidth={1.7}/><span>{mobile&&!more?short[id]:labels[id]||item.name}</span>
  </button>;
 }
 if(mobile)return <>{(more?sections.flatMap(s=>s.slice(1)):Object.keys(short)).map(link)}
  {more&&<button onClick={()=>{setMore(false);store.open({kind:'help'})}}>Ajuda</button>}
  <button aria-expanded={more} onClick={()=>setMore(!more)}><strong>{more?'×':'•••'}</strong><span>{more?'Fechar':'Mais'}</span></button></>;
 return <>{sections.map(([title,...ids])=><PCPReact.Fragment key={title}><small className="nav-section">{title}</small>{ids.map(link)}</PCPReact.Fragment>)}
 <button className="sidebar-create" title="Nova atividade" aria-label="Nova atividade" onClick={()=>store.open({kind:'activity'})}><Sf size={20}/><span>Nova atividade</span></button></>;
}
function activityRows(sheet,reference){
 const byId=new Map(sheet.tasks.map(t=>[t.id,t]));
 const attached=new Set(sheet.tasks.flatMap(t=>linkedScaffoldCards(t,byId).map(c=>c.task.id)));
 const groups=new Map();
 for(const task of sheet.tasks){
   if(attached.has(task.id)&&!task.serviceGroupId)continue;
   const key=task.serviceGroupId?'group:'+task.serviceGroupId:'task:'+task.id;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(task);
 }
 return [...groups.values()].map(group=>{
   const root=group.find(t=>!t.servicePhase||t.servicePhase==='EXECUTION')||group[0];
   const pct=reportTotals({tasks:group}).average;
   const late=pct<100&&progressMembers(group).some(t=>Xc(t,reference).some(f=>f.id==='LATE'&&f.active));
   const state=pct>=100?'Concluída':pct>0?'Em execução':group.some(t=>t.activeDays.length)?'A iniciar':'A programar';
   return {root,group,pct,late,state,area:root.frente||'Sem frente',name:root.serviceGroupName||root.atividade};
 });
}
const fmt=n=>n.toLocaleString('pt-BR',{maximumFractionDigits:1});
const day=d=>d?.split('-').reverse().join('/');
const normalize=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function Overview(){
 const {sheet,data,store,projectSheets}=G();
 const rows=H.useMemo(()=>activityRows(sheet,data.referenceDate),[sheet,data.referenceDate]);
 const point=H.useMemo(()=>reportCurve(sheet).filter(p=>p.date<=data.referenceDate).at(-1),[sheet,data.referenceDate]);
 const areas=new Map();
 for(const row of rows){if(!areas.has(row.area))areas.set(row.area,[]);areas.get(row.area).push(row)}
 const people=projectPeople(sheet);
 const busy=new Set(peopleBookings(projectSheets).filter(b=>b.date===data.referenceDate).map(b=>personKey(b.person.registration)));
 const assigned=people.filter(p=>busy.has(personKey(p.registration))).length;
 const conflicts=workforceConflicts(projectSheets).filter(c=>c.date===data.referenceDate);
 const late=rows.filter(r=>r.late);
 const show=(filter,area)=>store.open({kind:'finder',filter,area});
 const gap=point?point.executed-point.planned:0;
 return <section className="control-home">
   <div className="home-lead">
    <div><small>AVANÇO ACUMULADO · {day(data.referenceDate)}</small>
     <svg className="home-dial" viewBox="0 0 120 120" aria-hidden="true">
      <g fill="none" transform="rotate(-90 60 60)">
       <circle cx="60" cy="60" r="55" stroke="#425f584d" strokeWidth="4" pathLength="120" strokeDasharray=".4 1.6"/>
       <circle cx="60" cy="60" r="46" stroke="#40675d1c" strokeWidth="8"/>
       <circle cx="60" cy="60" r="46" stroke="currentColor" strokeWidth="8" pathLength="100" strokeDasharray={(point?.executed||0)+' 100'}/>
       <circle cx="60" cy="60" r="37" stroke="#ae8342" strokeWidth="2" pathLength="100" strokeDasharray={(point?.planned||0)+' 100'}/>
      </g>
      <path d="M60 39 78 49.5V70.5L60 81 42 70.5V49.5Z" stroke="currentColor" strokeWidth="1.6" fill="#fff6"/>
      <circle cx="60" cy="60" r="4" fill="#b28a50"/>
     </svg>
     <button className="home-main" onClick={()=>store.setView('dashboard')}>{point?fmt(point.executed)+'%':'—'} <span>realizado ↗</span></button>
     <div className="home-track"><i style={{width:(point?.executed||0)+'%'}}/>{point&&<b style={{left:point.planned+'%'}}/>}</div>
     <span>Previsto {point?fmt(point.planned)+'%':'—'}　·　Desvio {point?(gap>0?'+':'')+fmt(gap)+' p.p.':'—'}</span>
    </div>
    <div className="home-stats">{['Atividades','Em execução','Concluída','A iniciar','A programar','Atrasadas'].map(s=>
     <button key={s} className={s==='Atrasadas'&&late.length?'needs-review':''} onClick={()=>show(s)}>
       {s==='Concluída'?'Concluídas':s}<strong>{s==='Atividades'?rows.length:s==='Atrasadas'?late.length:rows.filter(r=>r.state===s).length}</strong>
     </button>)}</div>
   </div>
   <div className="home-pair"><article><h2>Avanço por frente</h2><small>Realizado acumulado · programação ativa</small>
    {!areas.size&&<button className="home-line" onClick={()=>store.open({kind:'activity'})}>+ Nova atividade</button>}
    {[...areas].map(([name,list])=>{
      const pct=list.reduce((n,r)=>n+r.pct,0)/list.length;
      return <button key={name} className="area-bar" onClick={()=>show('Atividades',name)}><span>{name}</span><progress max="100" value={pct}/><b>{fmt(pct)}%</b></button>;
    })}
    <button className="home-link" onClick={()=>store.setView('stocks')}>Controle de quantitativos →</button>
   </article><article><h2>Efetivo do projeto</h2><small>Por matrícula · {day(data.referenceDate)}</small>
    <button className="home-line" onClick={()=>store.setView('workforce')}>Pessoas programadas <b>{assigned} de {people.length}</b></button>
    <button className="home-line" onClick={()=>show('Sem programação')}>Sem programação <b>{people.length-assigned}</b></button>
    <button className="home-line" onClick={()=>show('Conflitos')}>Conflitos de horário <b>{conflicts.length}</b></button>
    <button className="home-link" onClick={()=>store.setView('team-map')}>Mapa de equipes →</button>
   </article></div>
   <div className="home-actions"><button onClick={()=>show('Pendências')}>Ver pendências</button><button onClick={()=>show('Favoritos')}>☆ Favoritos</button><button onClick={()=>store.setView('gantt')}>Abrir programação →</button></div>
   <Operations/><LP compact/><details><summary>Recursos e cadastros</summary><RP compact/><QP compact/></details>
 </section>;
}

export function Finder({trigger=false}){
 const {store,data,modal,sheet,projectSheets}=G();
 if(trigger)return <button className="quick-find" title="Pesquisar ou acessar favoritos (/)" onClick={()=>store.open({kind:'finder'})}><Af size={16}/><span>Pesquisar</span><kbd>/</kbd></button>;
 return <SearchResults key={sheet.id} {...{store,data,modal,sheet,projectSheets}}/>;
}
function SearchResults({store,data,modal,sheet,projectSheets}){
 const [term,setTerm]=H.useState('');
 const [filter,setFilter]=H.useState(modal.filter||'Tudo');
 const field=H.useRef(null);
 H.useEffect(()=>{field.current?.focus()},[]);
 const key='pcp:favorites:'+sheet.projectId+':'+sheet.id;
 const [stars,setStars]=H.useState(()=>{try{return new Set(JSON.parse(localStorage.getItem(key)||'[]'))}catch{return new Set()}});
 function toggle(id){
   const next=new Set(stars);if(!next.delete(id))next.add(id);setStars(next);
   try{localStorage.setItem(key,JSON.stringify([...next]))}catch{store.notify('Favoritos disponíveis só nesta sessão.')}
 }
 function visit(id,target){store.open(null);store.findTarget=target;store.setView(id)}
 const list=H.useMemo(()=>{
   const result=[];
   function add(id,name,detail,run,terms=''){result.push({id,name,detail,run,text:normalize([name,detail,terms].join(' '))})}
   const people=projectPeople(sheet);
   const rows=activityRows(sheet,data.referenceDate);
   for(const r of rows){
     if(modal.area&&filter===modal.filter&&r.area!==modal.area)continue;
     if(filter==='Atrasadas'?!r.late:filter==='Pendências'?!r.late&&r.state!=='A programar'&&!r.root.pause:!['Tudo','Favoritos','Atividades',r.state].includes(filter))continue;
     const t=r.root;
     add('a'+t.id,r.name,[r.area,t.localAtividade,t.responsavel,r.late?'Atrasada':r.state,fmt(r.pct)+'%'].filter(Boolean).join(' · '),
       ()=>{store.open(null);store.patch({...Lc,activeView:'gantt'});store.focusTask(t.id)},[t.planningSupervisor,t.planningForeman,t.disciplina,...r.group.map(x=>x.serviceName)].join(' '));
   }
   if(['Tudo','Favoritos','Sem programação'].includes(filter)){
    const booked=new Set(peopleBookings(projectSheets).filter(b=>b.date===data.referenceDate).map(b=>personKey(b.person.registration)));
    for(const p of people)if(filter!=='Sem programação'||!booked.has(personKey(p.registration)))add('p'+p.id,p.name,p.role+' · '+p.registration,()=>visit('workforce',{section:'people',query:p.registration}));
   }
   if(['Tudo','Favoritos'].includes(filter)){
    for(const t of sheet.planningTeams||[])add('t'+t.id,t.name,[t.supervisor,t.foreman].filter(Boolean).join(' · '),()=>store.open({kind:'workforce-team',teamId:t.id}));
    for(const s of sheet.planningStocks||[])add('s'+s.id,stockLabel(s),stockArea(s),()=>visit('stocks',{asset:s.id}));
    for(const area of new Set(rows.map(r=>r.area)))add('f'+area,area,'Frente',()=>{store.open(null);store.patch({...Lc,activeView:'gantt',filterFrente:area==='Sem frente'?'ALL':area})});
   }
   if(['Conflitos','Pendências'].includes(filter)){
    for(const [i,c] of workforceConflicts(projectSheets).entries())if(c.date===data.referenceDate)add('!'+i,c.person.name,c.first.activity+' / '+c.second.activity,()=>visit('workforce',{section:'conflicts',query:c.person.registration}));
    if(filter==='Pendências'&&Uc(sheet).length)add('!over','Sobrecargas de recursos','Revisar reservas',()=>store.open({kind:'conflicts'}));
   }
   return result;
 },[sheet,filter,modal.area,projectSheets,data.referenceDate]);
 const hits=list.filter(row=>(filter!=='Favoritos'||stars.has(row.id))&&row.text.includes(normalize(term.trim())));
 return <Qf title={modal.area||'Pesquisa e pendências'} subtitle={sheet.name+' · '+day(data.referenceDate)} onClose={()=>store.open(null)}>
  <div className="finder"><input ref={field} id="global-search" aria-label="Busca global" placeholder="Atividade, local, ativo, equipe ou pessoa" value={term} onChange={e=>setTerm(e.target.value)}/>
  <div className="home-actions">{['Tudo','Favoritos','Pendências'].map(s=><button key={s} aria-pressed={s===filter} onClick={()=>setFilter(s)}>{s}</button>)}</div>
  <p role="status">{filter} · {hits.length} resultado(s)</p>
  {hits.map(row=><div className="find-match" key={row.id}><button onClick={row.run}>{row.name}<small>{row.detail}</small></button>{!row.id.startsWith('!')&&<button aria-label={'Favorito '+row.name} aria-pressed={stars.has(row.id)} onClick={()=>toggle(row.id)}>{stars.has(row.id)?'★':'☆'}</button>}</div>)}</div>
 </Qf>;
}
const PdfDialog=jN;
export function Reports({trigger=false}){
 const {store,sheet}=G();
 const close=()=>store.open(null);
 if(trigger)return <button className="reports-launch" title="Relatórios e exportações" onClick={()=>store.open({kind:'reports'})}><Yd size={17}/><span>Relatórios</span></button>;
 return <Dispatch key={sheet.id} legacy={<div className="reports-list">
 <button onClick={()=>JP(store.getSnapshot().data)}>Excel semanal · previsto e realizado</button>
 <button onClick={()=>kN(projectData(store.getSnapshot().data,sheet))}>Excel completo do projeto</button>
 <button onClick={()=>store.open({kind:'share'})}>Copiar para WhatsApp</button>
 <PdfDialog/>
 </div>}/>;
}
function projectData(data,sheet){return {...data,sheets:data.sheets.filter(s=>s.projectId===sheet.projectId)}}
