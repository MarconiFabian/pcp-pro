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
import {pcpActivityAssets,pcpActivityPeriod,pcpShiftLabel,pcpActivityShift} from './activity-model.js';
import {pcpProgressStage,pcpActivityPercent} from './model.js';
import {PCP_PHASES,PCP_ASSETS,pcpRound,pcpExecuted,pcpRemaining,pcpToday,pcpAdd,pcpDays,pcpRange,pcpPending,pcpMove,pcpKey,pcpArchive,pcpRestore,pcpRemoveDays,pcpWarnings} from './model.js';

// The original application supplies its React runtime, store and validated commands.
const PCPReact=H;
const PCPGrid=bP;
const PCPProgressLegend=SP;
const pcpUnitOptions=['%','un','cj','pç','m','m²','m³','kg','t','h'];
function Field({label,children}){return <label className="pcp-field"><span>{label}</span>{children}</label>;}
function Button({children,onClick,...props}){return <button type="button" onClick={onClick} {...props}>{children}</button>;}
function pcpMembers(sheet,task){return task.serviceGroupId?sheet.tasks.filter(t=>t.serviceGroupId===task.serviceGroupId):[task];}
function pcpRoot(sheet,task){return task.serviceGroupId?sheet.tasks.find(t=>t.serviceGroupId===task.serviceGroupId&&(!t.servicePhase||t.servicePhase==='EXECUTION'))||task:task;}
function pcpStats(tasks){return pcpActivityPercent(progressMembers(tasks));}
const pcpAssetFmt=n=>Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:2});
function pcpLabel(task){return task.planningDescription||PCP_PHASES[task.servicePhase]||(/andaime/i.test(task.disciplina)?task.atividade: 'Execução');}
function pcpNotice(store,sheet,tasks){const warnings=[...new Set(tasks.flatMap(t=>pcpWarnings(sheet,sheet.tasks.find(x=>x.id===t.id)||t)))];if(warnings.length)store.notify(warnings[0]);const conflicts=Uc(sheet);if(conflicts.length)store.notify(`Revisar disponibilidade: ${conflicts[0].res.name} em ${conflicts[0].iso}. Aviso sem bloqueio.`);}

export function Timeline({compact=false}){
  const {sheet,data,store,focusDate,focusTarget,projectSheets}=G();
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
  const rows=[];const seen=new Set();
  for(const task of sheet.tasks){const key=task.serviceGroupId||String(task.id);if(seen.has(key))continue;seen.add(key);const members=pcpMembers(sheet,task);if(!members.some(t=>visible.has(t.id)))continue;const root=pcpRoot(sheet,task);rows.push({...root,_members:members,_rowKey:key});}
  let dates=jc(sheet);
  if(data.filterFrom)dates=dates.filter(d=>d.iso>=data.filterFrom);
  if(data.filterTo)dates=dates.filter(d=>d.iso<=data.filterTo);
  const columns=Nc(dates,data.viewScale);
  const liveSelected=new Set([...selected].filter(key=>sheet.tasks.some(t=>String(t.id)===key.split('|')[0])));
  const wholeIds=new Set([...liveSelected].filter(k=>k.endsWith('|*')).map(k=>Number(k.split('|')[0])));
  const dayKeys=new Set([...liveSelected].filter(k=>!k.endsWith('|*')));
  const toggle=(keys,checked)=>setSelected(old=>{const next=new Set(old);for(const key of keys){if(key.endsWith('|*'))for(const present of next)if(present.split('|')[0]===key.split('|')[0])next.delete(present);checked?next.add(key):next.delete(key);}return next;});
  const toggleDays=(task,keys,checked)=>setSelected(old=>{const next=new Set(old);if(!checked)for(const member of pcpMembers(sheet,task)){if(next.has(pcpKey(member.id))){next.delete(pcpKey(member.id));for(const date of member.activeDays)next.add(pcpKey(member.id,date));}}for(const key of keys)checked?next.add(key):next.delete(key);return next;});
  const allKeys=rows.flatMap(r=>r._members.map(t=>pcpKey(t.id)));
  function changeFilter(field,value){store.patch({[field]:value});}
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
  return <section className="pcp-planning" ref={grid} aria-label={title}>
    {!!peopleConflicts.length&&<div className="pcp-person-warning" role="status">{peopleConflicts.length} aviso(s) de sobreposição de pessoas neste projeto. A programação continua livre. <button onClick={()=>store.setView('workforce')}>Conferir efetivo</button></div>}
    <div className="pcp-heading"><h2>{title}</h2><div className="pcp-actions">
      <Button onClick={()=>store.open({kind:'activity'})}>+ Nova atividade</Button>
      <Button onClick={()=>store.open({kind:'share'})}>Copiar para WhatsApp</Button>
      <Button onClick={()=>store.setView('team-map')}>Mapa de Equipes</Button>
      {compact&&<Button onClick={()=>store.setView('gantt')}>Expandir</Button>}
      <Button onClick={()=>{store.patch({...Lc,filterFrom:pcpToday(),filterTo:''});}}>Hoje</Button>
      <Button onClick={()=>{store.patch({...Lc});store.focusTask(rows[0]?.id);}}>Todo o período</Button>
      <Button onClick={()=>setFilters(!filters)} aria-expanded={filters}>Filtros</Button>
      <Button onClick={()=>setTrash(true)}>Lixeira ({sheet.planningTrash?.length||0})</Button>
    </div></div>
    <div className="pcp-toolbar">
      <label><input type="checkbox" aria-label="Selecionar atividades visíveis" checked={!!allKeys.length&&allKeys.every(k=>liveSelected.has(k))} onChange={e=>toggle(allKeys,e.target.checked)}/> Selecionar visíveis</label>
      <label><input type="checkbox" checked={sheet.includeWeekends} onChange={e=>store.transaction('Calendário atualizado.',(_,s)=>{s.includeWeekends=e.target.checked;})}/> Fins de semana</label>
      <label><input type="checkbox" checked={traces} onChange={e=>setTraces(e.target.checked)}/> Mostrar histórico no calendário</label>
      <div className="pcp-segment"><Button aria-pressed={data.viewScale==='daily'} onClick={()=>store.patch({viewScale:'daily'})}>Dia</Button><Button aria-pressed={data.viewScale==='weekly'} onClick={()=>store.patch({viewScale:'weekly'})}>Semana</Button></div>
      <span>{rows.length} atividades / {filtered.length} etapas</span><Field label="Filtrar ativos nos cards"><input value={assetFilter} onChange={e=>setAssetFilter(e.target.value)} placeholder="Todos os ativos"/></Field>
    </div>
    <PCPProgressLegend/>
    {filters&&<div className="pcp-filter-grid">
      <Field label="Frente"><select value={data.filterFrente||'ALL'} onChange={e=>changeFilter('filterFrente',e.target.value)}><option value="ALL">Todas</option>{sheet.locations.map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Disciplina"><select value={data.filterDisciplina||'ALL'} onChange={e=>changeFilter('filterDisciplina',e.target.value)}><option value="ALL">Todas</option>{sheet.disciplines.map(x=><option key={x}>{x}</option>)}</select></Field>
      <Field label="Situação"><select value={data.filterStatus||'ALL'} onChange={e=>changeFilter('filterStatus',e.target.value)}><option value="ALL">Todas</option><option value="PENDING">Pendentes</option><option value="PARTIAL">Parciais</option><option value="DONE">Concluídas</option></select></Field>
      <Field label="De"><input type="date" value={data.filterFrom||''} onInput={e=>changeFilter('filterFrom',e.target.value)}/></Field>
      <Field label="Até"><input type="date" value={data.filterTo||''} onInput={e=>changeFilter('filterTo',e.target.value)}/></Field>
      <Button onClick={()=>store.patch({...Lc})}>Limpar filtros</Button>
    </div>}
    <div className="pcp-bulk" aria-label="Ações da seleção">
      <strong>{liveSelected.size?`${liveSelected.size} seleção(ões)`:'Reprogramação por clique'}</strong>
      <Button onClick={()=>move(liveSelected.size?liveSelected:new Set(sheet.tasks.map(t=>pcpKey(t.id))),pcpToday(),true)}>{liveSelected.size?'Reprogramar selecionadas atrasadas para hoje':'Reprogramar todas as atrasadas para hoje'}</Button>
      {!!liveSelected.size&&<><Field label="Mover para"><input type="date" value={moveDate} onInput={e=>setMoveDate(e.target.value)}/></Field><Button onClick={()=>move(liveSelected,moveDate)}>Mover seleção</Button><Button onClick={askDelete}>Excluir seleção</Button><Button onClick={()=>setSelected(new Set())}>Limpar seleção</Button></>}
    </div>
    {rows.length&&columns.length?<PCPGrid rows={rows} columns={columns} rowKey={r=>r._rowKey} compact={compact} metaWidth={280} mobileMetaWidth={180} rowHeight={rows.some(r=>assetTasks(r._members).length)?158:122} leadingLabel="ATIVIDADE / LOCAL / PERÍODO / EQUIPE" referenceDate={pcpToday()} focusToken={focusDate} focusRowKey={rows.find(r=>r._members.some(t=>t.id===focusTarget?.taskId))?._rowKey}
      renderMeta={row=>{
        const keys=row._members.map(t=>pcpKey(t.id)),pct=pcpStats(row._members),late=row._members.some(t=>pcpPending(t).some(x=>x.date<pcpToday()));
        const pendingKeys=new Set(row._members.map(t=>pcpKey(t.id)));
        return <div className="pcp-meta" data-progress-stage={pcpProgressStage(pct)} draggable={row._members.some(t=>pcpRemaining(t)>.009)} onDragStart={e=>beginDrag(e,pendingKeys)} onDragEnd={endDrag}>
          <div className="pcp-meta-title"><input type="checkbox" aria-label={`Selecionar ${row.atividade}`} checked={keys.every(k=>liveSelected.has(k))} onChange={e=>toggle(keys,e.target.checked)}/><Button title={row.atividade} onClick={()=>store.open({kind:'activity',taskId:row.id})}>{row.serviceGroupName||row.atividade}</Button><b>{pct}%</b></div>
          <div className="pcp-meta-info" title={`${row.frente} · ${row.localAtividade}`}>{row.frente} · {row.localAtividade||'Coordenada a informar'}</div>
          <div className="pcp-card-period">{U(pcpActivityPeriod(row._members).start)} – {U(pcpActivityPeriod(row._members).end)} · {new Set(row._members.flatMap(t=>t.activeDays.map(d=>pcpActivityShift(t,d)))).size>1?'Turnos variados':pcpShiftLabel(pcpActivityShift(row._members.find(t=>t.activeDays.length)||row,(row._members.find(t=>t.activeDays.length)||row).activeDays[0]))}</div>
          <div className="pcp-meta-info" title={`Supervisor: ${row.planningSupervisor||'—'} · Encarregado: ${row.planningForeman||'—'}`}>{row.responsavel||'Equipe a definir'}</div>
          <div className="pcp-asset-totals">{assetTasks(row._members).filter(t=>!assetFilter||t.serviceName.toLocaleLowerCase("pt-BR").includes(assetFilter.toLocaleLowerCase("pt-BR"))).slice(0,2).map(t=><div key={t.id} title={`${t.serviceName}: executado ${pcpExecuted(t)} de ${t.plannedQty} ${t.unit}`}><span>{t.serviceName}</span><b>{t.planningAssetDisplay==="percent"?`${pcpAssetFmt(pcpRound(pcpExecuted(t)/t.plannedQty*100))}%`:`${pcpAssetFmt(pcpExecuted(t))}/${pcpAssetFmt(t.plannedQty)} ${t.unit}`}</b></div>)}{!!assetTasks(row._members).length&&<Button onClick={()=>setTotals(row.id)}>Ver {assetTasks(row._members).length} ativo(s)</Button>}</div><div className="pcp-meta-bottom"><span className={late?'pcp-late':''}>{pct>=100?'Concluída':late?'Atrasada':pct>0?'Em andamento':'A iniciar'}</span><Button onClick={()=>store.open({kind:'activity',taskId:row.id})}>Editar tudo</Button><Button onClick={()=>store.open({kind:'productivity',taskId:row.id})}>HH / índice</Button><details><summary aria-label={`Mais opções de ${row.atividade}`}>⋯</summary><div className="pcp-menu"><Button onClick={()=>store.open({kind:'history',taskId:row.id})}>Histórico</Button><Button onClick={()=>store.open({kind:'pause',taskId:row.id})}>Pausa</Button><Button onClick={()=>store.open({kind:'photos',taskId:row.id})}>Fotos e local</Button></div></details></div>
        </div>;
      }}
      renderCell={(row,column)=>{
        const entries=row._members.flatMap(task=>{
          const days=column.days.filter(d=>task.activeDays.includes(d.iso)&&((task.dailyPlan[d.iso]||0)>.009||Object.hasOwn(task.dailyExec||{},d.iso))).map(d=>d.iso);
          return data.viewScale==='weekly'?(days.length?[{task,date:days[0],days}]:[]):days.map(date=>({task,date,days:[date]}));
        });
        const day=column.days[0].iso;const visibleEntries=entries.filter(({task})=>!assetFilter||!task.planningAssetId||task.serviceName.toLocaleLowerCase('pt-BR').includes(assetFilter.toLocaleLowerCase('pt-BR')));
        return <div className="pcp-day" onDragOver={e=>{if(drag.current){e.preventDefault();e.dataTransfer.dropEffect='move';}}} onDrop={e=>drop(e,day)}>
          {entries.length?entries.filter(({task})=>!assetFilter||!task.planningAssetId||task.serviceName.toLocaleLowerCase("pt-BR").includes(assetFilter.toLocaleLowerCase("pt-BR"))).slice(0,2).map(({task,date,days})=>{
            const key=pcpKey(task.id,date),keys=days.map(d=>pcpKey(task.id,d)),hasExecution=days.some(d=>Object.hasOwn(task.dailyExec||{},d)),exec=hasExecution?pcpRound(days.reduce((sum,d)=>sum+(task.dailyExec[d]||0),0)):undefined,planned=assetDayStats(task,days).planned,pending=pcpPending(task).filter(d=>days.includes(d.date)).reduce((sum,d)=>sum+d.qty,0);
            return <div key={key} className={`pcp-day-card pcp-phase-${task.servicePhase||'EXECUTION'}`} data-progress-stage={assetDayStats(task,days).stage} draggable={pending>.009&&data.viewScale==='daily'} onDragStart={e=>{e.stopPropagation();beginDrag(e,new Set([key]));}} onDragEnd={endDrag}>
              <input type="checkbox" aria-label={`Selecionar ${pcpLabel(task)} de ${task.serviceName||task.atividade} em ${date}`} checked={keys.every(k=>liveSelected.has(k))||liveSelected.has(pcpKey(task.id))} onChange={e=>toggleDays(task,keys,e.target.checked)}/>
              <Button title={`${pcpLabel(task)} · ${task.atividade}\n${task.frente} · ${task.localAtividade}\n${date} · ${pcpShiftLabel(pcpActivityShift(task,date))}: programado ${planned} ${task.unit}; executado ${exec??0} ${task.unit}`} onClick={()=>data.viewScale==='weekly'?store.open({kind:'week',taskId:task.id,column}):openDay(task,date)}><span>{task.planningAssetId?task.serviceName:PCP_PHASES[task.servicePhase]||(/andaime/i.test(task.disciplina)?'Andaime':'Execução')}</span><b>{task.planningAssetId?(task.planningAssetDisplay==='percent'?`${pcpAssetFmt(assetDayStats(task,days).pct)}%`:`${pcpAssetFmt(exec??0)}/${pcpAssetFmt(planned)}`):(exec!==undefined?'E '+exec:planned)}<small> {task.planningAssetDisplay==='percent'&&task.planningAssetId?'':task.unit}</small></b><small className="pcp-day-shift">{pcpActivityShift(task,date)==='AM'?'Manhã':pcpActivityShift(task,date)==='PM'?'Tarde':'Integral'}</small></Button>
            </div>;
          }):<Button className="pcp-empty-day" aria-label={`Programar ${row.atividade} em ${day}`} onClick={()=>store.open({kind:'schedule-day',taskId:row.id,iso:day})}>{traces&&row._members.some(t=>t.reprogrammedDays?.includes(day))?'↪':'·'}</Button>}
        {visibleEntries.length>2&&<Button className="pcp-more-assets" onClick={()=>openDay(visibleEntries.find(e=>e.task.planningAssetId)?.task||row,day)}>+{visibleEntries.length-2} itens</Button>}</div>;
      }}/>:<p className="helper">Nenhuma atividade ou data com estes filtros. Use “Todo o período” ou crie uma atividade.</p>}
    <p className="pcp-help">Arraste a atividade para mover sua sequência pendente; arraste um dia para mover somente seu saldo. Clique no dia para apontar execução. O executado permanece na data real.</p>
    {totals&&<AssetTotals tasks={assetTasks(sheet.tasks.filter(t=>t.serviceGroupId===sheet.tasks.find(t=>t.id===totals)?.serviceGroupId))} onClose={()=>setTotals(null)} onEdit={()=>{setTotals(null);store.open({kind:"activity",taskId:totals});}}/>}
    {confirm&&<Qf title="Excluir seleção?" onClose={()=>setConfirm(null)} footer={<><Button onClick={()=>setConfirm(null)}>Cancelar</Button><Button className="pcp-danger" onClick={applyDelete}>Confirmar exclusão</Button></>}>
      <p>{wholeIds.size} atividade(s)/etapa(s) serão enviadas para a lixeira. Os vínculos externos serão retirados e poderão ser recuperados ao restaurar.</p><p>{dayKeys.size} dia(s) selecionado(s): somente a programação pendente será retirada. Apontamentos reais ficam preservados.</p><p>A retirada de dias deixa saldo a programar. A meta total não será reduzida.</p>
    </Qf>}
    {trash&&<Qf title="Lixeira da programação" onClose={()=>setTrash(false)} footer={<Button onClick={()=>setTrash(false)}>Fechar</Button>}>
      {sheet.planningTrash?.length?sheet.planningTrash.map(entry=><div className="pcp-trash-entry" key={entry.id}><span>{JSON.parse(entry.payload).map(t=>t.atividade).join('; ')}<small>{new Date(entry.deletedAt).toLocaleString('pt-BR')}</small></span><Button onClick={()=>store.transaction('Atividades restauradas.',(_,s)=>pcpRestore(s,entry.id))}>Restaurar</Button></div>):<p>Nenhuma atividade na lixeira.</p>}
    </Qf>}
  </section>;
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
