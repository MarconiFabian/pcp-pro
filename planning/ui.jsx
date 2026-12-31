export {enrichWeeklyImport} from './team-balance-model.js';
export {equipmentUsage,equipmentConflicts,equipmentText} from './equipment-model.js';
export {Navigation,Overview,Finder,Reports} from './shell.jsx';
export {WorkforcePage,PeopleImport,WorkforceTeamEditor,WorkforceIcon} from './workforce.jsx';
export {WorkforceBatchEditor} from './workforce-batch.jsx';
export {TeamMapPage,TeamMapIcon} from './team-map.jsx';
import {workforceConflicts} from './workforce-model.js';
export {ProjectWorkSettings,LaborDayEditor,LaborDayLink} from './labor.jsx';
export {ProductivityEditor} from './productivity.jsx';
export {AssetDayRouter} from './asset-day.jsx';
export {StockPage,StockEditor,StockImport,StockIcon} from './stock.jsx';
export {captureDayTargets,dayTarget} from './day-target.js';
export {reportTotals,reportCurve,exportActivityFields} from './report-model.js';
import {progressMembers} from './report-model.js';
export {captureExecution} from './stock-model.js';
export {PlanningShare} from './share.jsx';
export {ProjectSelector,ProjectEditor,ProjectsPage,projectContext} from './project.jsx';
export {createProject,createSchedule,syncProjectCatalogs,copySchedulePlan,clearCopiedExecution,projectScope,archivedExecutions} from './project-model.js';
import {AssetTotals} from './asset-day.jsx';
import {assetTasks,assetDayStats} from './asset-model.js';
import {ActivityEditor,saveActivityForm} from './activity.jsx';
export {ActivityEditor,saveActivityForm};
import {journeyLabel} from './journey-model.js';import {pcpActivityAssets,pcpActivityPeriod,pcpShiftLabel,pcpActivityShift} from './activity-model.js';
import {pcpProgressStage,pcpActivityPercent} from './model.js';
import {linkedScaffoldCards,timelineDayCells} from './timeline-day-model.js';
import {PCP_PHASES,PCP_ASSETS,pcpRound,pcpExecuted,pcpRemaining,pcpToday,pcpAdd,pcpDays,pcpRange,pcpPending,pcpMove,pcpKey,pcpArchive,pcpRestore,pcpRemoveDays,pcpWarnings} from './model.js';

// The original application supplies its React runtime, store and validated commands.
const PCPReact=H;
const PCPGrid=bP;
function tint(pct){return pct>=100?5:pct>=75?4:pct>=50?3:pct>=25?2:pct>0?1:0}
function PCPProgressLegend(){return <div className="tint-key" aria-label="Cores de avanço">{['0%','1–24%','25–49%','50–74%','75–99%','100%'].map((s,i)=><span key={s} data-tint={i}>{s}</span>)}<span data-kind="prep">Preparação</span><span data-kind="fab">Fabricação</span><span data-kind="scaffold">Andaime</span></div>}
const pcpUnitOptions=['%','un','cj','pç','m','m²','m³','kg','t','h'];
function Field({label,children}){return <label className="pcp-field"><span>{label}</span>{children}</label>;}
function Button({children,onClick,...props}){return <button type="button" onClick={onClick} {...props}>{children}</button>;}
function pcpMembers(sheet,task){return task.serviceGroupId?sheet.tasks.filter(t=>t.serviceGroupId===task.serviceGroupId):[task];}
function pcpRoot(sheet,task){return task.serviceGroupId?sheet.tasks.find(t=>t.serviceGroupId===task.serviceGroupId&&(!t.servicePhase||t.servicePhase==='EXECUTION'))||task:task;}
function pcpStats(tasks){return pcpActivityPercent(progressMembers(tasks));}
const pcpAssetFmt=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
function pcpLabel(task){return task.planningDescription||PCP_PHASES[task.servicePhase]||(/andaime/i.test(task.disciplina)?task.atividade: 'Execução');}
function pcpNotice(store,sheet,tasks){const warnings=[...new Set(tasks.flatMap(t=>pcpWarnings(sheet,sheet.tasks.find(x=>x.id===t.id)||t)))];if(warnings.length)store.notify(warnings[0]);const conflicts=Uc(sheet);if(conflicts.length)store.notify(`Revisar disponibilidade: ${conflicts[0].res.name} em ${conflicts[0].iso}. Aviso sem bloqueio.`);}

import {laborSummary} from './labor-model.js';
const gridFields={location:'Local',period:'Período e jornada',team:'Equipe',assets:'Ativos',leaders:'Liderança',discipline:'Disciplina',hours:'Efetivo e HH',notes:'Observações'};
const gridDefaults={density:'standard',zoom:100,location:true,period:true,team:true,assets:true,leaders:false,discipline:false,hours:false,notes:false};
function GridHours({sheet,row}){
 const totals=laborSummary(sheet,row);
 return <div className="pcp-meta-info">{totals.people||'—'} pessoa(s) · {totals.planned??'—'} HH previstos · {totals.actual??'—'} HHT</div>;
}
const gridStorage='pcp.grid.v1';
function gridRead(key,fallback){
  try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}
}
function gridWrite(key,value,store){
  try{localStorage.setItem(key,JSON.stringify(value));}catch{store.notify('Preferência indisponível para a próxima sessão.');}
}
function shiftName(shift){return shift==='FULL'?'Jornada integral':pcpShiftLabel(shift);}
function GridAgenda({rows,day,setDay,openDay,showRow}){
  const active=rows.filter(row=>row._cells.has(day));
  return <div className="pcp-agenda">
    <div className="pcp-agenda-date">
      <Button aria-label="Dia anterior" onClick={()=>setDay(pcpAdd(day,-1))}>‹</Button>
      <input aria-label="Dia da agenda" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/>
      <Button aria-label="Próximo dia" onClick={()=>setDay(pcpAdd(day))}>›</Button>
      <Button onClick={()=>setDay(pcpToday())}>Hoje</Button>
    </div>
    {active.length===0&&<p>Sem serviços neste dia com os filtros atuais.</p>}
    {active.map(row=>{
      const cell=row._cells.get(day);
      return <article key={row._rowKey}>
        <Button className="pcp-agenda-title" onClick={()=>showRow(row.id)}>{row.serviceGroupName||row.atividade} ›</Button>
        <p>{[row.frente,row.localAtividade,row.responsavel].filter(Boolean).join(' · ')}</p>
        {[...cell.main,...cell.stages].map(({task,title,type})=>{
          const stats=assetDayStats(task,[day]);
          return <div className={'pcp-agenda-asset pcp-phase-'+(type||'EXECUTION')} key={task.id} data-tint={type?undefined:tint(stats.pct)} data-progress-stage={stats.stage}>
            <strong>{title||task.serviceName||'Execução'}</strong>
            <small>{journeyLabel(task,day)||shiftName(pcpActivityShift(task,day))}{type&&task.planningDescription?' · '+task.planningDescription:''}</small>
            <div>{pcpAssetFmt(stats.executed)} de {pcpAssetFmt(stats.planned)} {task.unit} · {pcpAssetFmt(stats.pct)}%</div>
            <progress max="100" value={stats.pct}/>
            <Button onClick={()=>openDay(task,day)}>Registrar avanço</Button>
          </div>;
        })}
        {[...cell.resources.values()].map(r=><p key={r.resId+'|'+r.label}>{r.name} · {r.byDate.get(day)} un · {r.label}</p>)}
      </article>;
    })}
  </div>;
}

export function Timeline({compact=false}){
  const {sheet}=G();
  return <TimelineView key={sheet.id} compact={compact}/>;
}
function TimelineView({compact}){
  const {sheet,data,store,focusDate,focusTarget,projectSheets}=G();
  const [settings,updateSettings]=PCPReact.useState(()=>({...gridDefaults,...gridRead(gridStorage,{})}));
  function configure(patch){const next={...settings,...patch};updateSettings(next);gridWrite(gridStorage,next,store);}
  const savedKey=gridStorage+'.filters.'+sheet.projectId+'.'+sheet.id;
  const [saved,setSaved]=PCPReact.useState(()=>gridRead(savedKey,[]));
  const [saveName,setSaveName]=PCPReact.useState('');
  function changeSaved(list){setSaved(list);gridWrite(savedKey,list,store);}
  const [options,setOptions]=PCPReact.useState(false);
  const [display,setDisplay]=PCPReact.useState('normal');
  const presenting=display==='presentation';
  const [detailId,showRow]=PCPReact.useState(null);
  const [agenda,setAgenda]=PCPReact.useState(()=>window.innerWidth<=767&&!compact);
  const [day,setDay]=PCPReact.useState(()=>data.filterFrom||pcpToday());
  PCPReact.useEffect(()=>{
    if(focusTarget?.sheetId===sheet.id&&focusTarget.iso)setDay(focusTarget.iso);
  },[focusDate]);
  const density=presenting?'detail':settings.density;
  const small=density==='compact',large=density==='detail';
  const agendaOn=agenda&&!presenting;
  PCPReact.useEffect(()=>{
    if(display==='normal')return;
    const previous=document.body.style.overflow;
    document.body.style.overflow='hidden';
    function leave(e){if(e.key==='Escape'&&!document.querySelector('[role="dialog"]'))setDisplay('normal');}
    document.addEventListener('keydown',leave);
    return ()=>{document.removeEventListener('keydown',leave);document.body.style.overflow=previous;};
  },[display]);
  const peopleConflicts=workforceConflicts(projectSheets);
  const [selected,setSelected]=PCPReact.useState(new Set());
  const [moveDate,setMoveDate]=PCPReact.useState(pcpToday());
  const [confirm,setConfirm]=PCPReact.useState(null);
  const [trash,setTrash]=PCPReact.useState(false);
  const [traces,setTraces]=PCPReact.useState(false);
  const [totals,setTotals]=PCPReact.useState(null),[assetFilter,setAssetFilter]=PCPReact.useState('');
  const [filters,setFilters]=PCPReact.useState(false);
  const drag=PCPReact.useRef(null),dragEnded=PCPReact.useRef(false),grid=PCPReact.useRef(null);
  PCPReact.useEffect(()=>{setSelected(new Set());setConfirm(null);},[sheet.id]);
  const filtered=nl(sheet,data);
  const visible=new Set(filtered.map(t=>t.id));
  const tasksById=new Map(sheet.tasks.map(task=>[task.id,task]));
  const linkedIds=new Set(sheet.tasks.flatMap(task=>linkedScaffoldCards(task,tasksById).map(scaffold=>scaffold.task.id)));
  const rows=[];const seen=new Set();
  for(const task of sheet.tasks){
    if(linkedIds.has(task.id)&&!task.serviceGroupId)continue;
    const key=task.serviceGroupId||String(task.id);
    if(seen.has(key))continue;
    seen.add(key);
    const members=pcpMembers(sheet,task);
    const scaffolds=[...new Map(members.flatMap(member=>linkedScaffoldCards(member,tasksById))
      .map(scaffold=>[scaffold.task.id,scaffold])).values()];
    if(!members.some(member=>visible.has(member.id))&&!scaffolds.some(scaffold=>visible.has(scaffold.task.id)))continue;
    const root=pcpRoot(sheet,task);
    rows.push({...root,_members:members,_scaffolds:scaffolds,_rowKey:key});
  }
  let dates=jc(sheet);
  if(data.filterFrom)dates=dates.filter(d=>d.iso>=data.filterFrom);
  if(data.filterTo)dates=dates.filter(d=>d.iso<=data.filterTo);
  const columns=Nc(agendaOn?dates.filter(d=>d.iso===day):dates,agendaOn?'daily':data.viewScale);
  const width=Math.round((data.viewScale==='weekly'?125:small?72:large?114:89)*settings.zoom/100);
  if(columns.length)columns[0].pcpWidth=width;
  const dateColumns=new Map(columns.flatMap(column=>column.days.map(day=>[day.iso,column.key])));
  const resourceNames=new Map(sheet.resourcePool.map(resource=>[resource.id,resource.name]));
  const matchesAsset=task=>!assetFilter||!task.planningAssetId||task.serviceName.toLocaleLowerCase('pt-BR').includes(assetFilter.toLocaleLowerCase('pt-BR'));
  for(const row of rows){
    row._cells=timelineDayCells(row._members,row._scaffolds,dateColumns,resourceNames,matchesAsset);
    const nAssets=assetTasks(row._members).filter(matchesAsset).length;
    row._height=(small?69:large?105:92)+
      [settings.location,settings.period,settings.team,settings.leaders,settings.hours,settings.discipline,settings.notes&&row.localNotes].filter(Boolean).length*(small?15:large?21:18)+
      (settings.assets&&nAssets?(small?21:Math.min(nAssets,large?4:2)*18+23):0);
    for(const cell of row._cells.values()){
      const height=cell.main.length*(small?44:large?74:57)+cell.stages.length*(small?38:45)+cell.resources.size*41+14;
      row._height=Math.max(row._height,height);
    }
  }
  const detail=rows.find(row=>row.id===detailId);
  const priorGrid=PCPReact.useRef(null);
  PCPReact.useLayoutEffect(()=>{
    const el=grid.current?.querySelector('.virtual-grid');
    if(el&&priorGrid.current&&priorGrid.current.scale===data.viewScale){
      el.scrollLeft=priorGrid.current.index*width;
      el.scrollTop=priorGrid.current.top;
    }
    return ()=>{priorGrid.current=el?{scale:data.viewScale,index:el.scrollLeft/width,top:el.scrollTop}:null;};
  },[width,density,agendaOn,display,data.viewScale]);
  function openDetailAction(kind){showRow(null);store.open({kind,taskId:detail.id});}
  function savePreset(){
    const name=saveName.trim();
    if(!name)return;
    const values=Object.fromEntries(Object.keys(Lc).map(k=>[k,data[k]??Lc[k]]));
    changeSaved([...saved.filter(s=>s.name!==name),{name,values,assetFilter}]);setSaveName('');
  }
  const liveSelected=new Set([...selected].filter(key=>sheet.tasks.some(t=>String(t.id)===key.split('|')[0])));
  const wholeIds=new Set([...liveSelected].filter(k=>k.endsWith('|*')).map(k=>Number(k.split('|')[0])));
  const dayKeys=new Set([...liveSelected].filter(k=>!k.endsWith('|*')));
  const toggle=(keys,checked)=>setSelected(old=>{const next=new Set(old);for(const key of keys){if(key.endsWith('|*'))for(const present of next)if(present.split('|')[0]===key.split('|')[0])next.delete(present);checked?next.add(key):next.delete(key);}return next;});
  const toggleDays=(task,keys,checked)=>setSelected(old=>{const next=new Set(old);if(!checked)for(const member of pcpMembers(sheet,task)){if(next.has(pcpKey(member.id))){next.delete(pcpKey(member.id));for(const date of member.activeDays)next.add(pcpKey(member.id,date));}}for(const key of keys)checked?next.add(key):next.delete(key);return next;});
  const allKeys=rows.flatMap(r=>r._members.map(t=>pcpKey(t.id)));
  function changeFilter(field,value){
    if(value&&(field==='filterFrom'||(field==='filterTo'&&day>value)))setDay(value);
    store.patch({[field]:value});
  }
  function visitDay(next){
    if((data.filterFrom&&next<data.filterFrom)||(data.filterTo&&next>data.filterTo))store.patch({filterFrom:'',filterTo:''});
    setDay(next);
  }
  function visitMonth(month){
    if(!month){store.patch({filterFrom:'',filterTo:''});return;}
    if(month<'1900-01'||month>'2100-12')return;
    const first=month+'-01';
    const last=new Date(first+'T12:00:00Z');
    last.setUTCMonth(last.getUTCMonth()+1,0);
    store.patch({filterFrom:first,filterTo:last.toISOString().slice(0,10)});
    setDay(first);
    grid.current?.querySelector('.virtual-grid')?.scrollTo({left:0});
  }
  function move(keys,target,overdueOnly=false){
    const entries=sheet.tasks.filter(t=>[...keys].some(k=>k.startsWith(t.id+'|')));
    let count=0;
    if(store.transaction(overdueOnly?'Saldos atrasados reprogramados.':'Programação movida.',(_,s)=>{count=pcpMove(s,keys,target,{overdueOnly});},'Programação livre: executado e linha de base preservados.')){
      setSelected(new Set());if(!count)store.notify('Nenhum saldo pendente elegível para mover.');else {store.focusTask(entries[0]?.id);pcpNotice(store,store.getSnapshot().data.sheets.find(s=>s.id===sheet.id),entries);}
    }
  }
  function askDelete(){if(liveSelected.size)setConfirm({kind:'delete'});}
  function applyDelete(){
    if(store.transaction('Seleção excluída. Atividades disponíveis na lixeira; Ctrl+Z desfaz.',(_,s)=>{pcpArchive(s,wholeIds);pcpRemoveDays(s,new Set([...dayKeys].filter(k=>!wholeIds.has(Number(k.split('|')[0])))));})){setConfirm(null);setSelected(new Set());}
  }
  function beginDrag(event,keys){drag.current=keys;dragEnded.current=false;event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',JSON.stringify([...keys]));}
  function endDrag(){drag.current=null;dragEnded.current=true;setTimeout(()=>{dragEnded.current=false;},100);}
  function drop(event,date){if(!drag.current)return;event.preventDefault();move(drag.current,date);drag.current=null;}
  function openDay(task,date){if(!dragEnded.current){pcpNotice(store,sheet,[task]);store.open({kind:'day',taskId:task.id,iso:date});}}
  const title=compact?'Programação & Gantt':'Programação de atividades';
  const content=<section className={'pcp-planning pcp-grid-design grid-'+display+' density-'+density} ref={grid} aria-label={title}>
    <div className="pcp-heading"><h2>{display==='normal'?title:sheet.name}</h2><div className="pcp-actions">
      {!presenting&&<>
      <Button className="grid-primary" onClick={()=>store.open({kind:'activity'})}>+ Nova atividade</Button>
      <Button onClick={()=>store.open({kind:'share'})}>Copiar para WhatsApp</Button>
      {display==='wide'&&<Button onClick={()=>store.open({kind:'reports'})}>Exportar</Button>}
      <Button onClick={()=>store.setView('team-map')}>Mapa de Equipes</Button>
      {compact&&<Button onClick={()=>store.setView('gantt')}>Expandir</Button>}
      <Button onClick={()=>setDisplay('presentation')}>Apresentação</Button>
      </>}
      <Button onClick={()=>setDisplay(display==='normal'?'wide':'normal')}>{display==='normal'?'Tela cheia':presenting?'Sair da apresentação':'Sair da tela cheia'}</Button>
    </div></div>
    {!presenting&&!!peopleConflicts.length&&<div className="pcp-person-warning" role="status">{peopleConflicts.length} aviso(s) de sobreposição de pessoas neste projeto. <button onClick={()=>store.setView('workforce')}>Conferir efetivo</button></div>}
    <div className="pcp-toolbar">
      <div className="pcp-segment">
        {!presenting&&<Button aria-pressed={agendaOn} onClick={()=>setAgenda(true)}>Agenda</Button>}
        <Button aria-pressed={!agendaOn&&data.viewScale==='daily'} onClick={()=>{setAgenda(false);store.patch({viewScale:'daily'});}}>Dia</Button>
        <Button aria-pressed={!agendaOn&&data.viewScale==='weekly'} onClick={()=>{setAgenda(false);store.patch({viewScale:'weekly'});}}>Semana</Button>
      </div>
      {!agendaOn&&<>
        <Button onClick={()=>{store.patch({filterFrom:pcpToday(),filterTo:''});setDay(pcpToday());grid.current?.querySelector('.virtual-grid')?.scrollTo({left:0});}}>Hoje</Button>
        <Button onClick={()=>{store.patch({filterFrom:'',filterTo:''});grid.current?.querySelector('.virtual-grid')?.scrollTo({left:0});}}>Todo o período</Button>
        <div className="pcp-segment"><Button aria-label="Reduzir zoom" disabled={settings.zoom<=90} onClick={()=>configure({zoom:settings.zoom-10})}>−</Button><Button aria-label="Restaurar zoom" onClick={()=>configure({zoom:100})}>{settings.zoom}%</Button><Button aria-label="Aumentar zoom" disabled={settings.zoom>=150} onClick={()=>configure({zoom:settings.zoom+10})}>+</Button></div>
      </>}
      <Button onClick={()=>{setOptions(false);setFilters(!filters);}} aria-expanded={filters}>Filtros{assetFilter||Object.keys(Lc).some(k=>data[k]!=null&&data[k]!==Lc[k])?' •':''}</Button>
      {!agendaOn&&!presenting&&<Button onClick={()=>{setFilters(false);setOptions(!options);}} aria-expanded={options}>Exibição</Button>}
      {!agendaOn&&!presenting&&<label><input type="checkbox" aria-label="Selecionar atividades visíveis" checked={!!allKeys.length&&allKeys.every(k=>liveSelected.has(k))} onChange={e=>toggle(allKeys,e.target.checked)}/> Selecionar visíveis</label>}
      <span>{agendaOn?rows.filter(r=>r._cells.has(day)).length:rows.length} atividades</span>
    </div>
    {options&&!agendaOn&&!presenting&&<div className="grid-options">
      <Field label="Densidade"><select value={density} onChange={e=>configure({density:e.target.value})}><option value="compact">Compacta</option><option value="standard">Padrão</option><option value="detail">Detalhada</option></select></Field>
      {Object.entries(gridFields).map(([key,label])=><label key={key}><input type="checkbox" checked={settings[key]} onChange={e=>configure({[key]:e.target.checked})}/>{label}</label>)}
      <label><input type="checkbox" checked={sheet.includeWeekends} onChange={e=>store.transaction('Calendário atualizado.',(_,s)=>{s.includeWeekends=e.target.checked;})}/> Fins de semana</label>
      <label><input type="checkbox" checked={traces} onChange={e=>setTraces(e.target.checked)}/> Histórico no calendário</label>
      <Button onClick={()=>configure(gridDefaults)}>Restaurar exibição</Button>
      <Button onClick={()=>setTrash(true)}>Lixeira ({sheet.planningTrash?.length||0})</Button>
    </div>}
    {!agendaOn&&<PCPProgressLegend/>}
    {filters&&<div className="pcp-filter-grid">
      <Field label="Pesquisar na grade"><input type="search" value={data.searchQuery||''} placeholder="Atividade, local ou equipe" onChange={e=>changeFilter('searchQuery',e.target.value)}/></Field>
      <Field label="Equipe"><select value={data.filterResponsible||'ALL'} onChange={e=>changeFilter('filterResponsible',e.target.value)}><option value="ALL">Todas</option>{[...new Set(sheet.tasks.map(t=>t.responsavel).filter(Boolean))].sort().map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Ativos nos cards"><input value={assetFilter} onChange={e=>setAssetFilter(e.target.value)} placeholder="Todos os ativos"/></Field>
      <Field label="Mês da programação"><input type="month" min="1900-01" max="2100-12" onChange={e=>visitMonth(e.target.value)} value={data.filterFrom?.endsWith('-01')&&data.filterFrom.slice(0,7)===data.filterTo?.slice(0,7)?data.filterFrom.slice(0,7):''}/></Field>
      <Field label="Frente"><select value={data.filterFrente||'ALL'} onChange={e=>changeFilter('filterFrente',e.target.value)}><option value="ALL">Todas</option>{sheet.locations.map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Disciplina"><select value={data.filterDisciplina||'ALL'} onChange={e=>changeFilter('filterDisciplina',e.target.value)}><option value="ALL">Todas</option>{sheet.disciplines.map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Situação"><select value={data.filterStatus||'ALL'} onChange={e=>changeFilter('filterStatus',e.target.value)}><option value="ALL">Todas</option><option value="PENDING">Pendentes</option><option value="PARTIAL">Parciais</option><option value="DONE">Concluídas</option></select></Field>
      <Field label="De"><input type="date" value={data.filterFrom||''} onInput={e=>changeFilter('filterFrom',e.target.value)}/></Field>
      <Field label="Até"><input type="date" value={data.filterTo||''} onInput={e=>changeFilter('filterTo',e.target.value)}/></Field>
      <Button onClick={()=>{store.patch({...Lc});setAssetFilter('');}}>Limpar filtros</Button>
      <div className="grid-presets">
        <input aria-label="Nome do filtro" placeholder="Nome do filtro" value={saveName} maxLength={50} onChange={e=>setSaveName(e.target.value)}/>
        <Button disabled={!saveName.trim()} onClick={savePreset}>{saved.some(s=>s.name===saveName.trim())?'Atualizar filtro':'Salvar filtro'}</Button>
        {saved.map(s=><div key={s.name} className="pcp-segment"><Button onClick={()=>{store.patch(s.values);setAssetFilter(s.assetFilter);if(s.values.filterFrom)setDay(s.values.filterFrom);}}>{s.name}</Button><Button aria-label={'Excluir filtro '+s.name} onClick={()=>changeSaved(saved.filter(entry=>entry!==s))}>×</Button></div>)}
      </div>
    </div>}
    {!presenting&&!agendaOn&&<div className={liveSelected.size?'pcp-bulk':'grid-standby'} aria-label="Ações da seleção">
      <strong>{liveSelected.size?`${liveSelected.size} seleção(ões)`:'Reprogramação por clique'}</strong>
      <Button onClick={()=>move(liveSelected.size?liveSelected:new Set(sheet.tasks.map(t=>pcpKey(t.id))),pcpToday(),true)}>{liveSelected.size?'Reprogramar selecionadas atrasadas para hoje':'Reprogramar todas as atrasadas para hoje'}</Button>
      {!!liveSelected.size&&<><Field label="Mover para"><input type="date" value={moveDate} onInput={e=>setMoveDate(e.target.value)}/></Field><Button onClick={()=>move(liveSelected,moveDate)}>Mover seleção</Button><Button onClick={askDelete}>Excluir seleção</Button><Button onClick={()=>setSelected(new Set())}>Limpar seleção</Button></>}
    </div>}
    {agendaOn?<GridAgenda rows={rows} day={day} setDay={visitDay} openDay={openDay} showRow={showRow}/>:rows.length&&columns.length?<PCPGrid key={width+'-'+density+'-'+data.viewScale} rows={rows} columns={columns} rowKey={r=>r._rowKey} compact={compact&&display==='normal'} metaWidth={small?235:large?344:284} mobileMetaWidth={180} rowHeight={122} rowSizesKey={rows.map(row=>row._rowKey+':'+row._height).join('|')} leadingLabel="ATIVIDADE / AVANÇO TOTAL" referenceDate={pcpToday()} focusToken={focusDate} focusRowKey={rows.find(r=>r._members.some(t=>t.id===focusTarget?.taskId)||r._scaffolds.some(s=>s.task.id===focusTarget?.taskId))?._rowKey}
      renderMeta={row=>{
        const keys=row._members.map(t=>pcpKey(t.id)),pct=pcpStats(row._members),late=row._members.some(t=>pcpPending(t).some(x=>x.date<pcpToday()));
        const pendingKeys=new Set(row._members.map(t=>pcpKey(t.id)));
        return <div className="pcp-meta" inert={presenting||undefined} data-tint={tint(pct)} data-progress-stage={pcpProgressStage(pct)} draggable={!presenting&&row._members.some(t=>pcpRemaining(t)>.009)} onDragStart={e=>beginDrag(e,pendingKeys)} onDragEnd={endDrag}>
          <div className="pcp-meta-title"><input type="checkbox" aria-label={`Selecionar ${row.atividade}`} checked={keys.every(k=>liveSelected.has(k))} onChange={e=>toggle(keys,e.target.checked)}/><Button title={row.atividade} onClick={()=>store.open({kind:'activity',taskId:row.id})}>{row.serviceGroupName||row.atividade}</Button><b>{pcpAssetFmt(pct)}%</b></div>
          <progress className="grid-progress" max="100" value={pct} aria-label="Avanço total"/>
          {settings.location&&<div className="pcp-meta-info" title={`${row.frente} · ${row.localAtividade}`}>{row.frente} · {row.localAtividade||'Coordenada a informar'}</div>}
          {settings.period&&<div className="pcp-card-period">{U(pcpActivityPeriod(row._members).start)} – {U(pcpActivityPeriod(row._members).end)} · {new Set(row._members.flatMap(t=>t.activeDays.map(d=>journeyLabel(t,d)||pcpActivityShift(t,d)))).size>1?'Turnos variados':journeyLabel(row._members.find(t=>t.activeDays.length)||row,(row._members.find(t=>t.activeDays.length)||row).activeDays[0])||shiftName(pcpActivityShift(row._members.find(t=>t.activeDays.length)||row,(row._members.find(t=>t.activeDays.length)||row).activeDays[0]))}</div>}
          {settings.team&&<div className="pcp-meta-info" title={`Supervisor: ${row.planningSupervisor||'—'} · Encarregado: ${row.planningForeman||'—'}`}>{row.responsavel||'Equipe a definir'}</div>}
          {settings.leaders&&<div className="pcp-meta-info">{row.planningSupervisor||'Sem supervisor'} · {row.planningForeman||'Sem encarregado'}</div>}
          {settings.discipline&&<div className="pcp-meta-info">{row.disciplina||'Disciplina a definir'}</div>}
          {settings.hours&&<GridHours sheet={sheet} row={row}/>}
          {settings.notes&&row.localNotes&&<div className="pcp-meta-info" title={row.localNotes}>{row.localNotes}</div>}
          {settings.assets&&!!assetTasks(row._members).length&&<div className="pcp-asset-totals">
            {!small&&assetTasks(row._members).filter(matchesAsset).slice(0,large?4:2).map(t=><div key={t.id} title={t.serviceName}><span>{t.serviceName}</span><b>{t.planningAssetDisplay==='percent'?pcpAssetFmt(pcpRound(pcpExecuted(t)/t.plannedQty*100))+'%':pcpAssetFmt(pcpExecuted(t))+'/'+pcpAssetFmt(t.plannedQty)+' '+t.unit}</b></div>)}
            <Button onClick={()=>setTotals(row.id)}>Ver {assetTasks(row._members).length} ativo(s)</Button>
          </div>}
          <div className="pcp-meta-bottom"><span className={late?'pcp-late':''}>{pct>=100?'Concluída':late?'Atrasada':pct>0?'Em andamento':'A iniciar'}</span>
            {!presenting&&<><Button className="grid-quick" onClick={()=>store.open({kind:'activity',taskId:row.id})}>Editar tudo</Button><Button className="grid-quick" onClick={()=>store.open({kind:'productivity',taskId:row.id})}>HH / índice</Button><Button aria-label={'Mais opções de '+row.atividade} onClick={()=>showRow(row.id)}>⋯</Button></>}
          </div>
        </div>;
      }}
      renderCell={(row,column)=>{
        const cell=row._cells.get(column.key);
        const entries=cell?[...cell.main,...cell.stages]:[];
        const day=column.days[0].iso;
        return <div className="pcp-day" inert={presenting||undefined} onDragOver={e=>{if(drag.current){e.preventDefault();e.dataTransfer.dropEffect='move';}}} onDrop={e=>drop(e,day)}>
          {(entries.length>0||cell?.resources.size>0)&&<div className="pcp-day-card" role="group"
            aria-label={`${row.serviceGroupName||row.atividade} · ${column.label}`}>
          {entries.map(({task,days,type,title,label})=>{
            const date=days[0];
            const stats=assetDayStats(task,days);
            const key=pcpKey(task.id,date),keys=days.map(d=>pcpKey(task.id,d)),planned=stats.planned,pending=pcpPending(task).filter(d=>days.includes(d.date)).reduce((sum,d)=>sum+d.qty,0);
            const dayLabel=label||(task.planningAssetId?task.serviceName:/andaime/i.test(task.disciplina)?'Andaime':'Execução');
            const percent=!type&&task.planningAssetId&&task.planningAssetDisplay==='percent';
            const quantity=pcpAssetFmt(stats.executed)+'/'+pcpAssetFmt(planned);

            const shift=pcpActivityShift(task,date);
            return <div key={key} className={`pcp-day-item pcp-phase-${type||'EXECUTION'}${type?' pcp-day-aux':''}`} data-tint={type?undefined:tint(stats.pct)} data-progress-stage={stats.stage} draggable={!presenting&&pending>.009&&data.viewScale==='daily'} onDragStart={e=>{e.stopPropagation();beginDrag(e,new Set([key]));}} onDragEnd={endDrag}>
              <input type="checkbox" aria-label={`Selecionar ${pcpLabel(task)} de ${task.serviceName||task.atividade} em ${date}`} checked={keys.every(k=>liveSelected.has(k))||liveSelected.has(pcpKey(task.id))} onChange={e=>toggleDays(task,keys,e.target.checked)}/>
              <Button aria-label={`${title||dayLabel} · ${date}`} title={`${title||pcpLabel(task)} · ${task.atividade}\n${task.frente} · ${task.localAtividade}\n${date} · ${journeyLabel(task,date)||pcpShiftLabel(shift)}: programado ${planned} ${task.unit}; executado ${stats.executed} ${task.unit}`} onClick={()=>data.viewScale==='weekly'?store.open({kind:'week',taskId:task.id,column}):openDay(task,date)}>
                <span>{dayLabel}</span>
                <b>{percent?`${pcpAssetFmt(stats.pct)}%`:quantity}{!percent&&<small>{task.unit==='%'?'%':' '+task.unit}</small>}</b>
                {!type&&!small&&<small className="pcp-day-shift">{journeyLabel(task,date)||(shift==='FULL'?'Integral':pcpShiftLabel(shift))}</small>}
                {large&&!type&&!percent&&<small>{pcpAssetFmt(stats.pct)}%</small>}
              </Button>
            </div>;
          })}
          {[...(cell?.resources.values()||[])].map(resource=>{
            const counts=[...resource.byDate];
            const count=Math.max(...counts.map(([,quantity])=>quantity));
            const shift=resource.label;
            const iso=counts.map(([date])=>date).sort()[0];
            const summary=counts.length>1?'Até '+count:count+' un';
            return <Button key={resource.resId+'|'+resource.label} className="pcp-day-resource"
              aria-label={`${resource.name} · ${summary} · ${shift}`}
              title={resource.name+' · '+shift+'\n'+counts.map(([date,qty])=>`${date}: ${qty} un`).join('\n')}
              onClick={()=>store.open({kind:'resource-day',resId:resource.resId,iso})}>
              <span>{resource.name}</span><small>{summary} · {shift}</small></Button>;
          })}
          </div>}
          {!entries.length&&!cell?.resources.size&&<Button className="pcp-empty-day" aria-label={`Programar ${row.atividade} em ${day}`} onClick={()=>store.open({kind:'schedule-day',taskId:row.id,iso:day})}>{traces&&row._members.some(t=>t.reprogrammedDays?.includes(day))?'↪':'·'}</Button>}
        </div>;
      }}/>:<p className="helper">Nenhuma atividade ou data com estes filtros. Use “Todo o período” ou crie uma atividade.</p>}
    {detail&&pc.createPortal(<Qf title={detail.serviceGroupName||detail.atividade} subtitle={[detail.frente,detail.localAtividade].filter(Boolean).join(' · ')} onClose={()=>showRow(null)}>
      <div className="grid-drawer">
        <strong>Avanço total · {pcpAssetFmt(pcpStats(detail._members))}%</strong>
        <progress value={pcpStats(detail._members)} max="100"/>
        <p>{U(pcpActivityPeriod(detail._members).start,true)} – {U(pcpActivityPeriod(detail._members).end,true)}</p>
        <p>{detail.responsavel||'Equipe a definir'}<br/>Supervisor · {detail.planningSupervisor||'A definir'}<br/>Encarregado · {detail.planningForeman||'A definir'}</p>
        {[...detail._members,...detail._scaffolds.map(s=>s.task)].map(t=><div key={t.id}><span>{t.serviceName||t.atividade} · {pcpLabel(t)}</span><b>{pcpAssetFmt(pcpExecuted(t))} / {pcpAssetFmt(t.plannedQty)} {t.unit}</b></div>)}
        <Button onClick={()=>openDetailAction('activity')}>Editar tudo</Button>
        <Button onClick={()=>{showRow(null);store.open({kind:'activity',copyFrom:detail.id});}}>Duplicar atividade</Button>
        <Button onClick={()=>openDetailAction('productivity')}>Produtividade e prazo</Button>
        <Button onClick={()=>openDetailAction('history')}>Histórico</Button>
        <Button onClick={()=>openDetailAction('pause')}>Pausa</Button>
        <Button onClick={()=>openDetailAction('photos')}>Fotos e local</Button>
        {!agendaOn&&<Button onClick={()=>{setSelected(new Set(detail._members.map(t=>pcpKey(t.id))));showRow(null);}}>Selecionar para mover ou excluir</Button>}
      </div>
    </Qf>,document.body)}
    {!agendaOn&&!presenting&&<p className="pcp-help">Arraste a atividade ou o saldo de um dia para reprogramar. Clique na quantidade para registrar o avanço.</p>}
    {totals&&<AssetTotals tasks={assetTasks(sheet.tasks.filter(t=>t.serviceGroupId===sheet.tasks.find(t=>t.id===totals)?.serviceGroupId))} onClose={()=>setTotals(null)} onEdit={()=>{setTotals(null);store.open({kind:"activity",taskId:totals});}}/>}
    {confirm&&<Qf title="Excluir seleção?" onClose={()=>setConfirm(null)} footer={<><Button onClick={()=>setConfirm(null)}>Cancelar</Button><Button className="pcp-danger" onClick={applyDelete}>Confirmar exclusão</Button></>}>
      <p>{wholeIds.size} atividade(s)/etapa(s) serão enviadas para a lixeira. Os vínculos externos serão retirados e poderão ser recuperados ao restaurar.</p><p>{dayKeys.size} dia(s) selecionado(s): somente a programação pendente será retirada. Apontamentos reais ficam preservados.</p><p>A retirada de dias deixa saldo a programar. A meta total não será reduzida.</p>
    </Qf>}
    {trash&&<Qf title="Lixeira da programação" onClose={()=>setTrash(false)} footer={<Button onClick={()=>setTrash(false)}>Fechar</Button>}>
      {sheet.planningTrash?.length?sheet.planningTrash.map(entry=><div className="pcp-trash-entry" key={entry.id}><span>{JSON.parse(entry.payload).map(t=>t.atividade).join('; ')}<small>{new Date(entry.deletedAt).toLocaleString('pt-BR')}</small></span><Button onClick={()=>store.transaction('Atividades restauradas.',(_,s)=>pcpRestore(s,entry.id))}>Restaurar</Button></div>):<p>Nenhuma atividade na lixeira.</p>}
    </Qf>}
  </section>;
  return display==='normal'?content:pc.createPortal(content,document.body);
}

function pcpSequence(sheet,row){
  let start=row.start;const result={...row};
  if(row.prepDays){const days=pcpDays(sheet,start,Number(row.prepDays));result.prepStart=days[0];start=pcpAdd(days.at(-1));}
  if(row.fabDays){const days=pcpDays(sheet,start,Number(row.fabDays));result.fabStart=days[0];start=pcpAdd(days.at(-1));}
  result.execStart=pcpDays(sheet,start,1)[0];return result;
}
function pcpSafeSequence(sheet,row){try{return pcpSequence(sheet,row);}catch{return row;}}
function pcpWritePlan(sheet,task,fields,days){
  const qty=Number(fields.plannedQty);if(!Number.isFinite(qty)||qty<=0||qty>1e9)throw Error('Informe uma quantidade maior que zero e até 1 bilhão.');
  if(qty<pcpExecuted(task)-.009)throw Error('A meta não pode ser menor que o executado.');
  if(fields.unit!==task.unit&&pcpExecuted(task)>0)throw Error('Uma unidade com execução registrada precisa manter sua medida.');
  const oldDays=task.activeDays.filter(d=>(task.dailyPlan[d]||0)>.009);
  const changed=qty!==task.plannedQty||fields.unit!==task.unit||JSON.stringify(days)!==JSON.stringify(oldDays);
  Object.assign(task,fields,{plannedQty:qty,controlMode:'MANUAL',datesPinned:true});
  if(changed){const keep=[...new Set([...days,...Object.keys(task.dailyExec||{})])].sort();Ll(sheet,task,keep,'end');}
}
export function pcpSaveActivity(sheet,id,form,rows,assets,scaffolds,resources){
  if(!form.atividade.trim())throw Error('Informe o nome da atividade.');
  if(!rows.length)throw Error('Inclua ao menos um ativo.');
  let root=sheet.tasks.find(t=>t.id===id),group=root?.serviceGroupId||crypto.randomUUID();const retained=new Set();
  for(const row of rows){
    if(!row.name.trim()||!row.unit.trim())throw Error('Informe o ativo e sua unidade.');
    let original=sheet.tasks.find(t=>t.id===row.id),previous=null;
    const sequence=pcpSequence(sheet,row);
    for(const [phase,duration,start,unit,qty,team,description,taskId] of [
      ['PREPARATION',Number(row.prepDays),row.prepStart||sequence.prepStart,row.prepUnit,Number(row.prepQty),row.prepTeam,row.prepDescription,row.prepId],
      ['FABRICATION',Number(row.fabDays),row.fabStart||sequence.fabStart,row.fabUnit,Number(row.fabQty),row.fabTeam,row.fabDescription,row.fabId],
      ['EXECUTION',Number(row.execDays),row.execStart||sequence.execStart,row.unit,Number(row.qty),row.team,'',row.id]
    ]){
      let task=sheet.tasks.find(t=>t.id===taskId);
      if(phase==='EXECUTION'&&duration===0){
        const fields={atividade:rows.length===1?form.atividade.trim():`${form.atividade.trim()} · ${row.name.trim()}`,frente:form.frente,disciplina:form.disciplina,localAtividade:row.local||form.localAtividade,responsavel:team||form.responsavel,unit,plannedQty:qty,equipes:Number(form.equipes)||1};
        if(!Number.isFinite(qty)||qty<=0)throw Error('Informe a quantidade do ativo.');
        if(!task){const date=pcpDays(sheet,start||row.start,1)[0];task=DP(sheet,{...fields,start:date,end:date,selectedDays:[date]});task.baselinePlan={};}
        if(qty<pcpExecuted(task)||task.unit!==unit&&pcpExecuted(task)>0)throw Error('Preserve a unidade e a quantidade já executadas.');
        Object.assign(task,fields,{serviceGroupId:group,serviceGroupName:form.atividade.trim(),serviceName:row.name.trim(),servicePhase:phase,serviceWeight:row.weight||1,planningExecutionScheduled:false,controlMode:'MANUAL',datesPinned:true});
        task.dailyPlan={...task.dailyExec};for(const date of Object.keys(task.dailyResources))if(!Object.hasOwn(task.dailyExec,date))delete task.dailyResources[date];for(const date of Object.keys(task.teamBookings||{}))if(!Object.hasOwn(task.dailyExec,date))delete task.teamBookings[date];
        task.activeDays=[...new Set([...Object.keys(task.dailyExec),...Object.keys(task.dailyProblems),...Object.keys(task.dailyResources)])].sort();
        task.serviceDependencies=previous?[{taskId:previous.id,blocksExecution:false}]:[];retained.add(task.id);original=task;root||=task;continue;
      }
      if(!duration){if(task&&phase!=='EXECUTION'){if(pcpExecuted(task)>0)throw Error('Uma etapa com execução não pode ser retirada aqui. Preserve seu histórico.');pcpArchive(sheet,new Set([task.id]));}continue;}
      let days=pcpDays(sheet,start,duration);
      // Saving unrelated fields must not flatten an irregular existing calendar.
      const originalDays=task?.activeDays.filter(d=>(task.dailyPlan[d]||0)>.009)||[];
      if(originalDays[0]===start&&originalDays.length===duration)days=originalDays;
      const fields={atividade:phase==='EXECUTION'?(rows.length===1?form.atividade.trim():`${form.atividade.trim()} · ${row.name.trim()}`):`${PCP_PHASES[phase]} · ${row.name.trim()}`,frente:form.frente,disciplina:form.disciplina,localAtividade:row.local||form.localAtividade,responsavel:team||form.responsavel,unit,plannedQty:qty,equipes:Number(form.equipes)||1};
      if(!task)task=DP(sheet,{...fields,start:days[0],end:days.at(-1),selectedDays:days});else pcpWritePlan(sheet,task,fields,days);
      Object.assign(task,{serviceGroupId:group,serviceGroupName:form.atividade.trim(),serviceName:row.name.trim(),servicePhase:phase,serviceWeight:row.weight||1,planningDescription:description?.trim()||'',controlMode:'MANUAL',datesPinned:true});
      if(phase==='EXECUTION')task.planningExecutionScheduled=true;
      task.serviceDependencies=previous?[{taskId:previous.id,blocksExecution:false}]:[];
      retained.add(task.id);previous=task;if(phase==='EXECUTION'){original=task;root||=task;}
    }
    // Materials already recorded are retained as secondary assets with their application history.
    if(original&&original.id===root?.id)original.materials=assets;
  }
  if(!root)throw Error('Programe ao menos um dia de execução para a atividade.');
  for(const t of sheet.tasks.filter(t=>t.serviceGroupId===group&&!retained.has(t.id))){if(pcpExecuted(t)>0)throw Error('Não retire um ativo com execução registrada.');pcpArchive(sheet,new Set([t.id]));}
  const execution=sheet.tasks.filter(t=>t.serviceGroupId===group&&t.servicePhase==='EXECUTION');
  const owner=execution.find(t=>t.id===id)||execution[0];
  for(const row of scaffolds){for(const kind of ['mount','dismantle'])if(row[kind]){row[kind].taskId=Number(row[kind].taskId)||undefined;}row.blocks=false;row.followEnd=false;}
  delete owner.scaffolding;
  owner.scaffoldStages=[];
  vF(sheet,owner,scaffolds);
  if(owner.scaffolding)owner.scaffolding.blocksExecution=false;
  for(const stage of owner.scaffoldStages||[]){stage.blocksExecution=false;stage.followEnd=false;const linked=sheet.tasks.find(t=>t.id===stage.taskId);if(linked){linked.controlMode='MANUAL';linked.datesPinned=true;}}
  if(resources.enabled){for(const t of execution){for(const date of t.activeDays){if(Object.hasOwn(t.dailyExec,date))continue;if(resources.mode==='clear'){delete t.dailyResources[date];continue;}let reservations=resources.mode==='replace'?[]:structuredClone(t.dailyResources[date]||[]);for(const request of resources.rows){if(!Number.isInteger(request.qty)||request.qty<1||request.qty>10000||!sheet.resourcePool.some(r=>r.id===request.resId))throw Error('Confira o recurso e a quantidade.');const count=reservations.filter(r=>r.resId===request.resId&&r.shift===request.shift).length;for(let i=count;i<request.qty;i++)reservations.push({resId:request.resId,shift:request.shift});}t.dailyResources[date]=reservations;}}}
  return owner;
}
