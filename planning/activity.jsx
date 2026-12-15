import {equipmentConflicts,equipmentUsage} from './equipment-model.js';
import {ActivityJourneys} from './journey.jsx';
import {projectJourneys} from './journey-model.js';
import {teamPeople,projectPeople,crewFromPeople,workforceConflicts} from './workforce-model.js';
import {PeoplePicker} from './workforce.jsx';
import {projectSuggestions} from './suggestions-model.js';
import {assetWhole} from './asset-model.js';
import {stockBalance,stockLabel,stockStatus} from './stock-model.js';
import {PCP_ASSETS,pcpToday,pcpDate,pcpRange,pcpArchive} from './model.js';
import {pcpLoadActivity,pcpTeams,pcpNextTeam,pcpNormalize,pcpTeamName,pcpCalendarDates,pcpSaveActivityForm,pcpActivityMembers,pcpTeamWarnings} from './activity-model.js';
import {ActivityCrew} from './labor.jsx';
import {laborSummary,dayLocked} from './labor-model.js';
import {executionStages} from './activity-stage-model.js';
const PCPReact=H;
const units=['un','cj','pç','m','m²','m³','kg','t','h','%'];
function Field({label,children}){return <label className="pcp-field"><span>{label}</span>{children}</label>;}
function Button({children,...props}){return <button type="button" {...props}>{children}</button>;}
const sections=['Geral','Programação','Ativos','Equipe','Etapas','Recursos','Produtividade','Observações'];
const fmt=value=>value.toLocaleString('pt-BR',{maximumFractionDigits:2});
function useDraftSummary(sheet,id,form,hours,calendar,phases,assets,scaffolds,resources){
  const [summary,setSummary]=PCPReact.useState(null);
  PCPReact.useEffect(()=>{
    // Run the same scheduling rules as Save, on a disposable copy only.
    setSummary(null);
    const timer=setTimeout(()=>{
      try{
        const draft=structuredClone(sheet);
        const activity=saveActivityForm(draft,id,{...form,projectHours:hours},calendar,phases,assets,structuredClone(scaffolds),resources);
        const members=pcpActivityMembers(draft,activity);
        const dates=[...new Set(members.flatMap(t=>t.activeDays))].sort();
        const execution=executionStages(members);
        const labor=laborSummary(draft,activity);
        const goals=execution.map(t=>{
          const days=t.activeDays.filter(d=>t.dailyPlan[d]>0);
          const quantity=days.reduce((sum,d)=>sum+t.dailyPlan[d],0);
          return {name:t.serviceName||t.atividade,unit:t.unit,total:t.plannedQty,average:days.length?quantity/days.length:null};
        });
        const overlap=equipmentConflicts(draft).find(x=>equipmentUsage(draft,x.res.id,x.iso,x.shift).users.some(u=>members.some(m=>m.id===u.taskId)));
        const warning=[pcpTeamWarnings(draft,activity)[0],overlap&&('Frota acima da capacidade · '+overlap.res.name+' · '+overlap.iso.split('-').reverse().join('/')+'. Você pode salvar.')].filter(Boolean).join(' · ');
        setSummary({dates,goals,labor,warning});
      }catch(e){setSummary({issue:e.message});}
    },300);
    return ()=>clearTimeout(timer);
  },[sheet,id,form,hours,calendar,phases,assets,scaffolds,resources]);
  return summary;
}
function DraftStats({summary}){
  if(!summary?.dates)return <span>{summary?.issue||'Calculando previsão…'}</span>;
  const {dates,labor,goals}=summary;
  return <>
    <span>{goals.length===1?fmt(goals[0].total)+' '+goals[0].unit:goals.length+' ativos'}</span>
    <span>{dates.length} {dates.length===1?'dia':'dias'}</span>
    <span>{labor.people?labor.people+(labor.people===1?' pessoa':' pessoas'):'Sem efetivo'}</span>
    <span>{labor.planned===null?'HH a definir':fmt(labor.planned)+' HH'}</span>
    {dates.length>0&&<span>Até {dates.at(-1).split('-').reverse().join('/')}</span>}
  </>;
}
const isoMonth=date=>date.slice(0,7);
function monthDays(month){const first=new Date(month+'-01T12:00:00Z'),offset=(first.getUTCDay()+6)%7,start=new Date(first);start.setUTCDate(start.getUTCDate()-offset);return Array.from({length:42},(_,i)=>{const d=new Date(start);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);});}
export function QuickCalendar({form,calendar,locked,onChange,onPeriod}){
  const [month,setMonth]=PCPReact.useState(isoMonth(form.start||pcpToday()));
  const dates=monthDays(month),selected=Object.keys(calendar).filter(d=>calendar[d]&&d>=form.start&&d<=form.end);
  function navigate(amount){const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+amount);setMonth(date.toISOString().slice(0,7));}
  function toggle(date){if(locked.has(date))return;const next={...calendar};if(next[date])delete next[date];else next[date]=form.shift;onChange(next);if(!calendar[date])onPeriod(date<form.start?date:form.start,date>form.end?date:form.end,false);}
  function fill(weekdays){const next={...calendar};for(const date of pcpCalendarDates(form.start,form.end)){if(locked.has(date))continue;const weekend=[0,6].includes(new Date(date+'T12:00:00Z').getUTCDay());if(!weekdays||!weekend)next[date]=form.shift;else delete next[date];}onChange(next);}
  return <section className="pcp-quick-calendar" aria-label="Calendário de programação rápida">
    <div className="pcp-heading"><h3>Calendário de programação rápida</h3><span>{selected.length} dia(s) selecionado(s)</span></div>
    <p className="helper">Marque os dias e ajuste o turno de cada um. Dias com execução registrada ficam preservados.</p>
    <div className="pcp-actions"><Button onClick={()=>navigate(-1)} aria-label="Mês anterior">‹</Button><strong>{new Date(month+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><Button onClick={()=>navigate(1)} aria-label="Próximo mês">›</Button><Button onClick={()=>setMonth(isoMonth(form.start||pcpToday()))}>Ir ao início</Button><Button onClick={()=>fill(true)}>Marcar dias úteis</Button><Button onClick={()=>fill(false)}>Marcar todos do período</Button><Button onClick={()=>onChange(Object.fromEntries(Object.entries(calendar).filter(([date])=>locked.has(date))))}>Limpar previsão</Button></div>
    <div className="pcp-calendar-grid">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=><strong className="pcp-calendar-weekday" key={d}>{d}</strong>)}
      {dates.map(date=>{const custom=calendar[date]&&(Object.hasOwn(form.journeys||{},date)?form.journeys[date]:form.journey);return <div key={date} data-shift={locked.has(date)?'✓':custom?custom.start:({FULL:'Int.',AM:'Man.',PM:'Tar.'})[calendar[date]]||''} className={`pcp-calendar-date ${calendar[date]?'is-selected':''} ${date.slice(0,7)!==month?'is-outside':''} ${locked.has(date)?'is-locked':''}`}>
        <Button aria-label={`Programar dia ${date}`} aria-pressed={!!calendar[date]} disabled={locked.has(date)} onClick={()=>toggle(date)}><b>{Number(date.slice(-2))}</b>{locked.has(date)&&<small>Executado</small>}</Button>
        {custom?<small title={`${custom.start}–${custom.end}`}>{custom.start}</small>:<select aria-label={`Turno em ${date}`} disabled={!calendar[date]||locked.has(date)} value={calendar[date]||form.shift} onChange={e=>onChange({...calendar,[date]:e.target.value},false)}><option value="FULL">Integral</option><option value="AM">Manhã</option><option value="PM">Tarde</option></select>}
      </div>})}
    </div>
  </section>;
}
function loadScaffolds(sheet,root){
  if(!root)return [];
  const rows=_F(sheet,root);
  if(root.scaffolding){const task=sheet.tasks.find(t=>t.id===root.scaffolding.taskId);if(task)rows.push({id:'initial-'+root.id,name:'Andaime inicial',mount:{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel},dismantle:null,blocks:false,followEnd:false});}
  for(const stage of root.scaffoldStages||[]){if(stage.cycleId)continue;const task=sheet.tasks.find(t=>t.id===stage.taskId);if(task)rows.push({id:'existing-'+stage.id,name:stage.scaffoldName||'Andaime',mount:stage.kind==='mount'?{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel}:null,dismantle:stage.kind==='dismantle'?{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel}:null,blocks:false,followEnd:false});}
  return rows.map(row=>({...row,...Object.fromEntries(['mount','dismantle'].map(kind=>{
    const stage=row[kind];
    return [kind,stage?{...stage,together:sheet.tasks.find(task=>task.id===stage.taskId)?.planningStageTogether??true}:null];
  }))}));
}
export function saveActivityForm(sheet,id,form,calendar,phases,assets,scaffolds,resources){return pcpSaveActivityForm(sheet,id,form,calendar,phases,assets,scaffolds,resources,{createTask:DP,writeDays:Ll,writeScaffolds:vF});}
export function ActivityEditor({taskId,stockId,copyFrom,deleteRequested=false}){
  const {sheet,store,projectScope,project,projectSheets}=G(),task=sheet.tasks.find(t=>t.id===taskId),root=task?.serviceGroupId?sheet.tasks.find(t=>t.serviceGroupId===task.serviceGroupId&&(!t.servicePhase||t.servicePhase==='EXECUTION'))||task:task;
  const source=!root&&copyFrom!=null?sheet.tasks.find(t=>t.id===copyFrom):null;
  const [initial]=PCPReact.useState(()=>{
    const loaded=pcpLoadActivity(sheet,root||source,{separateStages:true});
    if(source){
      // Copy only editable planning data; keep each new asset independent of the source.
      loaded.form.atividade=('Cópia de '+loaded.form.atividade).slice(0,500);
      loaded.form.saveCrewTemplate=false;
      loaded.assets=loaded.assets.map(asset=>({...asset,id:crypto.randomUUID(),stockId:''}));
      return loaded;
    }
    if(!root){
      loaded.form.assetTracking=true;
      const config=projectJourneys(project);
      loaded.form.journey=config.items.find(item=>item.id===config.defaultId)||null;
    }
    else if(loaded.assets.length&&pcpActivityMembers(sheet,root).every(t=>!Object.values(t.dailyExec).some(q=>q>0)))loaded.form.assetTracking=true;
    const stock=(sheet.planningStocks||[]).find(a=>a.id===stockId);
    if(stock&&!root){
      loaded.form.frente=stock.front;
      loaded.form.localAtividade=stock.local;
      loaded.form.atividade=stockLabel(stock);
      loaded.assets=[{id:crypto.randomUUID(),stockId:stock.id,name:stockLabel(stock),qty:Math.max(.01,stockBalance(projectScope,stock).available),unit:stock.unit}];
    }
    return loaded;
  });
  const [form,setForm]=PCPReact.useState(initial.form),[calendar,setCalendar]=PCPReact.useState(initial.calendar),[phases,setPhases]=PCPReact.useState(initial.phases);
  const [assets,setAssets]=PCPReact.useState(initial.assets.length?initial.assets:[{id:crypto.randomUUID(),name:'',unit:'un',qty:1}]);
  const [custom,setCustom]=PCPReact.useState(new Set(initial.assets.filter(a=>!PCP_ASSETS.some(([name])=>name===a.name)).map(a=>a.id)));
  const [scaffolds,setScaffolds]=PCPReact.useState(()=>{
    const rows=loadScaffolds(sheet,root||source);
    if(source)for(const row of rows){
      row.id=crypto.randomUUID();
      for(const kind of ['mount','dismantle'])if(row[kind])delete row[kind].taskId;
    }
    return rows;
  });
  const [resources,setResources]=PCPReact.useState({enabled:false,mode:'add',rows:[]});
  const [deleting,setDeleting]=PCPReact.useState(deleteRequested),[error,setError]=PCPReact.useState('');
  const [notes,setNotes]=PCPReact.useState(root?.localNotes||'');
  const summary=useDraftSummary(sheet,root?.id,form,project.defaultHours??6,calendar,phases,assets,scaffolds,resources);
  const pane=PCPReact.useRef(null),prefix=PCPReact.useId();
  const [section,setSection]=PCPReact.useState(0);
  function navigate(index){
    const target=pane.current.children[index];
    pane.current.scrollTop+=target.getBoundingClientRect().top-pane.current.getBoundingClientRect().top;
    target.focus({preventScroll:true});
    setSection(index);
  }
  function trackSection(){
    const panel=pane.current,top=panel.getBoundingClientRect().top;
    const visible=[...panel.children].findLastIndex(el=>el.getBoundingClientRect().top<=top+15);
    setSection(panel.scrollHeight-panel.scrollTop-panel.clientHeight<2?sections.length-1:Math.max(0,visible));
  }
  const locked=new Set(executionStages(root?pcpActivityMembers(sheet,root):[]).flatMap(t=>t.activeDays.filter(d=>dayLocked(sheet,t,d))));
  const availableTeams=pcpTeams(sheet).filter(t=>pcpNormalize(t.discipline)===pcpNormalize(form.disciplina));
  const teams=!form.teamNumber?availableTeams:availableTeams.some(t=>t.number===form.teamNumber)?availableTeams:[...availableTeams,{number:form.teamNumber,name:pcpTeamName(form.teamNumber,form.disciplina),suggested:true}];
  const suggestions=projectSuggestions(projectSheets,form.frente);
  const set=(field,value)=>setForm(old=>({...old,[field]:value}));
  function changeDiscipline(value){const existing=pcpTeams(sheet).find(t=>pcpNormalize(t.discipline)===pcpNormalize(value));setForm(old=>({...old,disciplina:value,teamNumber:'',crew:[],members:[]}));}
  function period(start,end,refill=true){setForm(old=>({...old,start,end,scheduleChanged:true}));if(refill&&pcpDate(start)&&pcpDate(end)&&end>=start){let dates=[];try{dates=pcpRange(sheet,start,end);}catch{}setCalendar(old=>({...Object.fromEntries(Object.entries(old).filter(([date])=>locked.has(date))),...Object.fromEntries(dates.map(date=>[date,old[date]||form.shift]))}));}}
  function changeCalendar(next,reschedule=true){
    setCalendar(next);setForm(old=>{
      const journeys={...old.journeys};
      for(const [date,shift] of Object.entries(next))if(calendar[date]&&calendar[date]!==shift)journeys[date]=null;
      return {...old,journeys,scheduleChanged:old.scheduleChanged||reschedule,shiftChanged:true};
    });
  }
  function updateAsset(index,patch){setAssets(old=>old.map((a,i)=>i===index?{...a,...patch}:a));}
  function updatePhase(kind,patch){setPhases(old=>({...old,[kind]:{...old[kind],...patch}}));}
  function updateScaffoldStage(index,kind,patch){
    setScaffolds(old=>old.map((item,i)=>i===index?{...item,[kind]:patch?{...item[kind],...patch}:null}:item));
  }
  function save(nextKind=null){try{
    const preview=structuredClone(sheet);saveActivityForm(preview,root?.id,{...form,projectHours:project.defaultHours??6},calendar,phases,assets,structuredClone(scaffolds),resources);
    let saved;
    if(store.transaction('Atividade, calendário e ativos atualizados.',(_,s)=>{saved=saveActivityForm(s,root?.id,{...form,projectHours:project.defaultHours??6},calendar,phases,assets,structuredClone(scaffolds),resources);if(notes!==(root?.localNotes||""))saved.localNotes=notes;})){store.open(nextKind?{kind:nextKind,taskId:saved.id}:null);const nominal=workforceConflicts(projectSheets.map(s=>s.id===sheet.id?preview:s));const collision=nominal.find(c=>[c.first,c.second].some(b=>b.sheetId===sheet.id&&b.group===saved.serviceGroupId));if(collision)store.notify(`${collision.person.name}, matrícula ${collision.person.registration}, já está em outra atividade em ${collision.date}. Aviso sem bloqueio. Consulte Efetivo e equipes.`);const warning=pcpTeamWarnings(preview,preview.tasks.find(t=>t.id===saved.id)||preview.tasks.at(-1))[0];if(warning)store.notify(warning);for(const stock of (preview.planningStocks||[]).filter(a=>assets.some(x=>x.stockId===a.id))){const status=stockStatus({...preview,tasks:[...projectScope.tasks.filter(t=>t.planningSheetId!==sheet.id),...preview.tasks]},stock);if(status!=='Saldo disponível')store.notify(`${stockLabel(stock)}: ${status}.`);}}
  }catch(e){setError(e.message);}}
  function remove(){if(store.transaction('Atividade enviada para a lixeira.',(_,s)=>pcpArchive(s,new Set(pcpActivityMembers(s,s.tasks.find(t=>t.id===root.id)).map(t=>t.id)))))store.open(null);}
  if(deleting)return <Qf title="Excluir atividade e suas etapas?" onClose={()=>setDeleting(false)} footer={<><Button onClick={()=>setDeleting(false)}>Cancelar</Button><Button onClick={remove}>Enviar para lixeira</Button></>}><p>A atividade, suas etapas e apontamentos poderão ser restaurados na lixeira. Andaimes com atividade própria serão mantidos e desvinculados.</p></Qf>;
  return <Qf wide title={root?'Editar tudo':source?'Duplicar atividade':'Nova atividade'} subtitle={form.atividade||'Planeje a atividade e acompanhe a previsão ao preencher.'} onClose={()=>store.open(null)} footer={<>
    <div className="activity-summary" role="status">
      {error?<span role="alert">{error}</span>:<><div className="activity-statline"><DraftStats summary={summary}/></div>{summary?.warning&&<small>{summary.warning}</small>}</>}
    </div>
    <Button onClick={()=>store.open(null)}>Cancelar</Button>
    <Button className="pcp-primary" onClick={()=>save()}>Salvar programação</Button>
  </>}>
    <div className="pcp-editor activity-workspace" onChangeCapture={()=>setError('')}>
      {Object.entries(suggestions).map(([kind,values])=><datalist id={`pcp-suggest-${kind}`} key={kind}>{values.map(value=><option key={value} value={value}/>)}</datalist>)}
      <datalist id="pcp-front-locations">{suggestions.front.map(name=><option key={name} value={name}/>)}</datalist>
      <datalist id="pcp-units">{[...new Set([...units,...suggestions.unit])].map(unit=><option key={unit} value={unit}/>)}</datalist>
      <datalist id="pcp-stock-locations">{suggestions.local.map(local=><option key={local} value={local}/>)}</datalist>
      <nav aria-label="Seções da atividade">{sections.map((label,index)=><Button key={label} aria-controls={prefix+'-'+index} aria-current={index===section?'location':undefined} onClick={()=>navigate(index)}><span>0{index+1}</span>{label}</Button>)}</nav>
      <div className="activity-scroll" ref={pane} onScroll={trackSection}>
        <section id={prefix+'-0'} aria-label={sections[0]} tabIndex={-1}>
          <h3><span>01</span>{sections[0]}</h3>
          {source&&<p className="helper">Revise datas e equipe antes de salvar. A cópia não inclui apontamentos, reservas de recursos nem vínculos com quantitativos. Se necessário, vincule os ativos de novo.</p>}
      <div className="pcp-form-grid">
        <Field label="Nome da atividade"><input list="pcp-suggest-activity" value={form.atividade} onChange={e=>set('atividade',e.target.value)} maxLength={500}/></Field>
        <Field label="Disciplina"><select value={form.disciplina} onChange={e=>changeDiscipline(e.target.value)}>{sheet.disciplines.map(d=><option key={d}>{d}</option>)}</select></Field>
        <Field label="Supervisor"><input list="pcp-suggest-supervisor" value={form.supervisor} onChange={e=>set('supervisor',e.target.value)} placeholder="Nome do supervisor"/></Field>
        <Field label="Encarregado"><input list="pcp-suggest-foreman" value={form.foreman} onChange={e=>set('foreman',e.target.value)} placeholder="Nome do encarregado"/></Field>
        <Field label="Equipe"><select value={form.teamNumber} onChange={e=>{const value=e.target.value?Number(e.target.value):'',team=availableTeams.find(t=>t.number===value);setForm(old=>({...old,teamNumber:value,members:teamPeople(sheet,team),crew:team?.memberIds?crewFromPeople(teamPeople(sheet,team)):team?.crew?JSON.parse(team.crew):[],supervisor:team?.supervisor||old.supervisor,foreman:team?.foreman||old.foreman}));}}><option value="">Sem equipe formada</option>{teams.map(t=><option key={t.number} value={t.number}>{t.name}{t.suggested?' (nova)':''}</option>)}</select></Field>
        <div className="pcp-team-create"><Button onClick={()=>set('teamNumber',Math.max(pcpNextTeam(sheet,form.disciplina),Number(form.teamNumber)+1))}>+ Nova equipe da disciplina</Button><small>Numeração única por disciplina. Uma equipe existente é reutilizada pelo mesmo cadastro.</small></div>
        <Field label="Frente — local da atividade"><input list="pcp-front-locations" value={form.frente} onChange={e=>set('frente',e.target.value)} placeholder="HT ou Tancagem"/></Field>
        <Field label="Local — coordenada dentro da frente"><input list="pcp-stock-locations" value={form.localAtividade} onChange={e=>set('localAtividade',e.target.value)} placeholder="Ex.: HT - 2º piso"/></Field>
      </div>
      <p className="helper">Os nomes salvos neste projeto ficam disponíveis como sugestões.</p>
        </section>
        <section id={prefix+'-1'} aria-label={sections[1]} tabIndex={-1}>
          <h3><span>02</span>{sections[1]}</h3>
      <div className="pcp-form-grid">
        <Field label="Início da atividade"><input type="date" value={form.start} onInput={e=>period(e.target.value,form.end<e.target.value?e.target.value:form.end)}/></Field>
        <Field label="Fim da atividade"><input type="date" value={form.end} onInput={e=>period(form.start,e.target.value)}/></Field>
      </div>
      <ActivityJourneys {...{project,form,calendar,setCalendar,setForm,locked}}/>
      <QuickCalendar form={form} calendar={calendar} locked={locked} onChange={changeCalendar} onPeriod={period}/>
      {root?.activeDays.length>0&&<details><summary>Quantidades por dia — ajuste avançado</summary><p className="helper">O calendário rápido acima seleciona dias e turnos. Para informar quantidades diferentes em cada dia de execução, salve o formulário e abra o ajuste diário.</p><Button onClick={()=>save('calendar')}>Salvar e editar dias e quantidades</Button></details>}
        </section>
        <section id={prefix+'-2'} aria-label={sections[2]} tabIndex={-1}>
          <h3><span>03</span>{sections[2]}</h3>
      <section><label><input type="checkbox" checked={!!form.assetTracking} disabled={!!root?.planningAssetTracking} onChange={e=>set("assetTracking",e.target.checked)}/> Controlar programação e avanço por ativo</label><p className="helper">Cada ativo tem sua meta e unidade. A distribuição automática usa os dias de execução marcados no calendário e considera manhã/tarde como meio dia. Metas inteiras não geram frações. Preparação e fabricação continuam pertencendo à atividade.</p>{!form.assetTracking&&<p className="helper">Modo anterior: o avanço continua na meta única da atividade. Apontamentos antigos sem identificação de ativo não serão atribuídos automaticamente.</p>}
        {assets.map((asset,index)=><div className="pcp-asset-row" key={asset.id}>
          <Field label={`Origem do ativo ${index+1}`}><select disabled={!form.assetTracking} value={asset.stockId||''} onChange={e=>{const stock=(sheet.planningStocks||[]).find(a=>a.id===e.target.value);if(!stock){updateAsset(index,{stockId:''});return;}setCustom(old=>new Set([...old,asset.id]));updateAsset(index,{stockId:stock.id,name:stockLabel(stock),unit:stock.unit,qty:Math.max(.01,stockBalance(projectScope,stock).available),whole:assetWhole(stock.unit)});}}><option value="">Ativo livre — sem vínculo com controle de quantitativos</option>{(sheet.planningStocks||[]).filter(a=>a.id===asset.stockId||(pcpNormalize(a.front)===pcpNormalize(form.frente)&&pcpNormalize(a.local)===pcpNormalize(form.localAtividade))).map(a=><option key={a.id} value={a.id}>{stockLabel(a)} · disponível {stockBalance(projectScope,a).available} {a.unit}</option>)}</select></Field>
          {asset.stockId&&<p className="helper">Quantidade desta equipe; o saldo é compartilhado com as demais atividades. A programação e o avanço atualizam o controle de quantitativos automaticamente.</p>}
          <Field label={`Ativo ${String(index+1).padStart(2,'0')}`}><select disabled={!!asset.stockId} value={custom.has(asset.id)?'OTHER':asset.name} onChange={e=>{if(e.target.value==='OTHER'){setCustom(old=>new Set([...old,asset.id]));updateAsset(index,{name:''});}else{setCustom(old=>new Set([...old].filter(id=>id!==asset.id)));const preset=PCP_ASSETS.find(([name])=>name===e.target.value);updateAsset(index,{name:e.target.value,...(preset?{unit:preset[1]}:{})});}}}><option value="">Selecione o ativo</option>{PCP_ASSETS.map(([name])=><option key={name} value={name}>{name}</option>)}<option value="OTHER">Outro — escrever</option></select></Field>
          {custom.has(asset.id)&&<Field label={`Nome do ativo ${index+1}`}><input list="pcp-suggest-asset" disabled={!!asset.stockId} value={asset.name} onChange={e=>updateAsset(index,{name:e.target.value})} placeholder="Nome do equipamento ou componente"/></Field>}
          <Field label={`Unidade do ativo ${index+1}`}><input disabled={!!asset.stockId} list="pcp-units" value={asset.unit} onChange={e=>updateAsset(index,{unit:e.target.value})}/></Field><Field label={`Quantidade do ativo ${index+1}`}><input type="number" min="0.01" step="0.01" value={asset.qty} onChange={e=>updateAsset(index,{qty:e.target.valueAsNumber})}/></Field><Button onClick={()=>setAssets(old=>old.filter((_,i)=>i!==index))}>Retirar ativo</Button>{form.assetTracking&&<><label><input type="checkbox" checked={asset.whole??assetWhole(asset.unit)} onChange={e=>updateAsset(index,{whole:e.target.checked})}/> Indivisível</label><Field label={`Peso do ativo ${index+1}`}><input type="number" min="0.01" step="0.01" value={asset.weight??1} onChange={e=>updateAsset(index,{weight:e.target.valueAsNumber})}/></Field><Field label={`Exibição do ativo ${index+1}`}><select value={asset.display||"quantity"} onChange={e=>updateAsset(index,{display:e.target.value})}><option value="quantity">Quantidade e unidade</option><option value="percent">Porcentagem</option></select></Field></>}
        </div>)}<Button onClick={()=>setAssets(old=>[...old,{id:crypto.randomUUID(),name:'',unit:'un',qty:1}])}>+ Adicionar ativo</Button>
      </section>
      <details hidden={form.assetTracking}><summary>Meta e avanço da atividade</summary><p className="helper">A meta da atividade é independente das quantidades dos ativos. Os registros existentes mantêm sua unidade e execução.</p><div className="pcp-form-grid"><Field label="Meta da atividade"><input type="number" min="0.01" step="0.01" value={form.plannedQty} onChange={e=>set('plannedQty',e.target.valueAsNumber)}/></Field><Field label="Unidade da atividade"><input list="pcp-units" value={form.unit} onChange={e=>set('unit',e.target.value)}/></Field></div></details>
        </section>
        <section id={prefix+'-3'} aria-label={sections[3]} tabIndex={-1}>
          <h3><span>04</span>{sections[3]}</h3>
      {!!form.members?.length&&<details className="pcp-labor-section"><summary>Integrantes desta programação ({form.members.length})</summary><p>{form.members.map(p=>`${p.name} (${p.registration}) — ${p.role}`).join(' · ')}</p><p className="helper">Ajustar aqui altera somente esta programação. A formação cadastrada da equipe permanece disponível para reutilização.</p><PeoplePicker people={projectPeople(sheet)} selected={form.members.map(p=>p.id)} onChange={ids=>{const members=projectPeople(sheet).filter(p=>ids.includes(p.id));setForm(old=>({...old,members,crew:crewFromPeople(members)}));}}/></details>}
      <ActivityCrew form={form} onChange={setForm} sheet={sheet} project={project}/>
        </section>
        <section id={prefix+'-4'} aria-label={sections[4]} tabIndex={-1}>
          <h3><span>05</span>{sections[4]}</h3>
      <section className="pcp-activity-stages"><h3>Preparação e fabricação da atividade</h3>
        <p className="helper">Escolha a data de cada etapa. Se ela coincidir com a execução e “Junto com a execução” estiver desmarcado, o saldo da execução passa para o próximo dia livre. Zero dias retira a previsão da etapa.</p>
        <div className="pcp-stage-columns">{['prep','fab'].map(kind=>{
          const phase=phases[kind],name=kind==='prep'?'Preparação':'Fabricação';
          return <div className="pcp-stage-editor" key={kind}><h4>{name}</h4>
            <Field label={name+' — dias da atividade'}><input type="number" min="0" max="10000" value={phase.days} onChange={e=>updatePhase(kind,{days:Number(e.target.value),selected:[]})}/></Field>
            {phase.days>0&&<>
              <Field label={name+' — início'}><input type="date" value={phase.start||form.start} onChange={e=>updatePhase(kind,{start:e.target.value,selected:[]})}/></Field>
              <label><input type="checkbox" aria-label={name+' junto com a execução'} checked={phase.together} onChange={e=>updatePhase(kind,{together:e.target.checked})}/> Junto com a execução</label>
            </>}
            <Field label={kind==='prep'?'O que será preparado na atividade?':'O que será fabricado na atividade?'}><input value={phase.description} onChange={e=>updatePhase(kind,{description:e.target.value})} placeholder="Descrição opcional"/></Field>
          </div>;
        })}</div>
      </section>
      <details open={scaffolds.length>0}><summary>Andaimes ({scaffolds.length})</summary><p className="helper">Montagem e desmontagem têm datas e avanço próprios. Marque “Junto com a execução” para permitir que ocupem o mesmo dia.</p>
        {scaffolds.map((item,index)=><div className="pcp-asset-editor" key={item.id}><Field label={`Nome do andaime ${index+1}`}><input value={item.name} onChange={e=>setScaffolds(old=>old.map((s,i)=>i===index?{...s,name:e.target.value}:s))}/></Field>
          {['mount','dismantle'].map(kind=>{
            const name=kind==='mount'?'Montagem':'Desmontagem',stage=item[kind];
            return <div className="pcp-form-grid" key={kind}>
              <label><input type="checkbox" checked={!!stage} onChange={e=>updateScaffoldStage(index,kind,e.target.checked?{start:form.start,end:form.start,team:'Equipe de andaime',together:false}:null)}/>{name}</label>
              {stage&&<>
                <label><input type="checkbox" aria-label={`${name} ${index+1} junto com a execução`} checked={stage.together} onChange={e=>updateScaffoldStage(index,kind,{together:e.target.checked})}/> Junto com a execução</label>
                {['start','end','team'].map(field=><Field key={field} label={`${name} ${index+1} — ${field==='start'?'início':field==='end'?'fim':'equipe'}`}><input type={field==='team'?'text':'date'} value={stage[field]} onInput={e=>updateScaffoldStage(index,kind,{[field]:e.target.value})}/></Field>)}
              </>}
            </div>;
          })}<Button onClick={()=>setScaffolds(old=>old.filter((_,i)=>i!==index))}>Desvincular andaime</Button>
        </div>)}<Button onClick={()=>setScaffolds(old=>[...old,{id:crypto.randomUUID(),name:'Andaime',mount:{start:form.start,end:form.start,team:'Equipe de andaime',together:false},dismantle:null,blocks:false,followEnd:false}])}>+ Adicionar andaime</Button>
      </details>
        </section>
        <section id={prefix+'-5'} aria-label={sections[5]} tabIndex={-1}>
          <h3><span>06</span>{sections[5]}</h3>
      <div className="activity-reservations"><label><input type="checkbox" checked={resources.enabled} onChange={e=>setResources(old=>({...old,enabled:e.target.checked}))}/> Alterar reservas ao salvar</label>{resources.enabled&&<><Field label="Como aplicar recursos"><select value={resources.mode} onChange={e=>setResources(old=>({...old,mode:e.target.value}))}><option value="add">Completar reservas</option><option value="replace">Substituir reservas futuras</option><option value="clear">Retirar reservas futuras</option></select></Field>{resources.mode!=='clear'&&<>{resources.rows.map((r,index)=><div className="pcp-form-grid" key={index}><Field label={`Recurso ${index+1}`}><select value={r.resId} onChange={e=>setResources(old=>({...old,rows:old.rows.map((x,i)=>i===index?{...x,resId:e.target.value}:x)}))}>{sheet.resourcePool.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label={`Quantidade do recurso ${index+1}`}><input type="number" min="1" value={r.qty} onChange={e=>setResources(old=>({...old,rows:old.rows.map((x,i)=>i===index?{...x,qty:e.target.valueAsNumber}:x)}))}/></Field>{['start','end'].map(key=><Field key={key} label={(key==='start'?'Início':'Fim')+' da reserva '+(index+1)}><input type="time" value={r[key]||''} onChange={e=>{const value=e.target.value;setResources(old=>({...old,rows:old.rows.map((x,i)=>i===index?{...x,[key]:value}:x)}))}}/></Field>)}<Button onClick={()=>setResources(old=>({...old,rows:old.rows.filter((_,i)=>i!==index)}))}>Retirar recurso</Button></div>)}<Button disabled={!sheet.resourcePool.length} onClick={()=>setResources(old=>({...old,rows:[...old.rows,{resId:sheet.resourcePool[0].id,qty:1}]}))}>+ Adicionar recurso</Button></>}<p className="helper">Deixe os dois horários vazios para seguir a jornada de cada dia. Um fim anterior ao início indica a madrugada seguinte. Dias apontados são preservados.</p></>}</div>
        </section>
        <section id={prefix+'-6'} aria-label={sections[6]} tabIndex={-1}>
          <h3><span>07</span>{sections[6]}</h3>
          <div className="activity-statline"><DraftStats summary={summary}/></div>
          {summary?.goals?.map((goal,index)=><p key={index}><strong>{goal.name}</strong> · {fmt(goal.total)} {goal.unit} · {goal.average===null?'Sem previsão diária':fmt(goal.average)+' '+goal.unit+'/dia em média'}</p>)}
          <p className="helper">Média por dia com meta. Os HH incluem as etapas da atividade. Confira o impacto de ajustes de índice e de prazo antes de aplicá-los.</p>
          <Button onClick={()=>save('productivity')}>Salvar e abrir HH / índice</Button>
        </section>
        <section id={prefix+'-7'} aria-label={sections[7]} tabIndex={-1}>
          <h3><span>08</span>{sections[7]}</h3>
          <Field label="Observações da atividade"><textarea rows={4} value={notes} onChange={event=>setNotes(event.target.value)} placeholder="Orientações para a execução"/></Field>
      {root&&<details><summary>Histórico e outras ações</summary><div className="pcp-actions"><Button onClick={()=>store.open({kind:'history',taskId:root.id})}>Histórico</Button><Button onClick={()=>store.open({kind:'pause',taskId:root.id})}>Gerenciar pausa</Button><Button onClick={()=>store.open({kind:'photos',taskId:root.id})}>Fotos e local</Button><Button className="pcp-danger" onClick={()=>setDeleting(true)}>Excluir atividade</Button></div>{root.planningPreviousResponsible||(!root.planningTeamId&&root.responsavel)?<p className="helper">Responsável anterior preservado no histórico: {root.planningPreviousResponsible||root.responsavel}</p>:null}<p className="helper">Salve antes de abrir outra ação.</p></details>}
        </section>
      </div>
    </div>
  </Qf>;
}
