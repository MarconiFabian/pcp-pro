import {PCP_ASSETS,pcpToday,pcpDate,pcpRange,pcpArchive} from './model.js';
import {pcpLoadActivity,pcpTeams,pcpNextTeam,pcpNormalize,pcpTeamName,pcpCalendarDates,pcpSaveActivityForm,pcpActivityMembers,pcpTeamWarnings} from './activity-model.js';
const PCPReact=H;
const units=['un','cj','pç','m','m²','m³','kg','t','h','%'];
function Field({label,children}){return <label className="pcp-field"><span>{label}</span>{children}</label>;}
function Button({children,...props}){return <button type="button" {...props}>{children}</button>;}
const shiftName={FULL:'Dia inteiro',AM:'Manhã',PM:'Tarde'};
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
    <p className="helper">Clique nos dias para marcar ou retirar. Em cada dia marcado, escolha manhã, tarde ou dia inteiro. Dias com execução registrada ficam preservados.</p>
    <div className="pcp-actions"><Button onClick={()=>navigate(-1)} aria-label="Mês anterior">‹</Button><strong>{new Date(month+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><Button onClick={()=>navigate(1)} aria-label="Próximo mês">›</Button><Button onClick={()=>setMonth(isoMonth(form.start||pcpToday()))}>Ir ao início</Button><Button onClick={()=>fill(true)}>Marcar dias úteis</Button><Button onClick={()=>fill(false)}>Marcar todos do período</Button><Button onClick={()=>onChange(Object.fromEntries(Object.entries(calendar).filter(([date])=>locked.has(date))))}>Limpar previsão</Button></div>
    <div className="pcp-calendar-grid">{['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'].map(d=><strong className="pcp-calendar-weekday" key={d}>{d}</strong>)}
      {dates.map(date=><div key={date} className={`pcp-calendar-date ${calendar[date]?'is-selected':''} ${date.slice(0,7)!==month?'is-outside':''} ${locked.has(date)?'is-locked':''}`}>
        <Button aria-label={`Programar dia ${date}`} aria-pressed={!!calendar[date]} disabled={locked.has(date)} onClick={()=>toggle(date)}><b>{Number(date.slice(-2))}</b>{locked.has(date)&&<small>Executado</small>}</Button>
        <select aria-label={`Turno em ${date}`} disabled={!calendar[date]||locked.has(date)} value={calendar[date]||form.shift} onChange={e=>onChange({...calendar,[date]:e.target.value},false)}><option value="FULL">Inteiro</option><option value="AM">Manhã</option><option value="PM">Tarde</option></select>
      </div>)}
    </div>
  </section>;
}
function loadScaffolds(sheet,root){
  if(!root)return [];
  const rows=_F(sheet,root);
  if(root.scaffolding){const task=sheet.tasks.find(t=>t.id===root.scaffolding.taskId);if(task)rows.push({id:'initial-'+root.id,name:'Andaime inicial',mount:{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel},dismantle:null,blocks:false,followEnd:false});}
  for(const stage of root.scaffoldStages||[]){if(stage.cycleId)continue;const task=sheet.tasks.find(t=>t.id===stage.taskId);if(task)rows.push({id:'existing-'+stage.id,name:stage.scaffoldName||'Andaime',mount:stage.kind==='mount'?{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel}:null,dismantle:stage.kind==='dismantle'?{taskId:task.id,start:task.activeDays[0],end:task.activeDays.at(-1),team:task.responsavel}:null,blocks:false,followEnd:false});}
  return rows;
}
export function saveActivityForm(sheet,id,form,calendar,phases,assets,scaffolds,resources){return pcpSaveActivityForm(sheet,id,form,calendar,phases,assets,scaffolds,resources,{createTask:DP,writeDays:Ll,writeScaffolds:vF});}
export function ActivityEditor({taskId,deleteRequested=false}){
  const {sheet,store}=G(),task=sheet.tasks.find(t=>t.id===taskId),root=task?.serviceGroupId?sheet.tasks.find(t=>t.serviceGroupId===task.serviceGroupId&&(!t.servicePhase||t.servicePhase==='EXECUTION'))||task:task;
  const [initial]=PCPReact.useState(()=>pcpLoadActivity(sheet,root));
  const [form,setForm]=PCPReact.useState(initial.form),[calendar,setCalendar]=PCPReact.useState(initial.calendar),[phases,setPhases]=PCPReact.useState(initial.phases);
  const [assets,setAssets]=PCPReact.useState(initial.assets.length?initial.assets:[{id:crypto.randomUUID(),name:'',unit:'un',qty:1}]);
  const [custom,setCustom]=PCPReact.useState(new Set(initial.assets.filter(a=>!PCP_ASSETS.some(([name])=>name===a.name)).map(a=>a.id)));
  const [scaffolds,setScaffolds]=PCPReact.useState(()=>loadScaffolds(sheet,root));
  const [resources,setResources]=PCPReact.useState({enabled:false,mode:'add',rows:[]});
  const [deleting,setDeleting]=PCPReact.useState(deleteRequested),[error,setError]=PCPReact.useState('');
  const locked=new Set((root?pcpActivityMembers(sheet,root):[]).flatMap(t=>Object.keys(t.dailyExec)));
  const availableTeams=pcpTeams(sheet).filter(t=>pcpNormalize(t.discipline)===pcpNormalize(form.disciplina));
  const teams=availableTeams.some(t=>t.number===form.teamNumber)?availableTeams:[...availableTeams,{number:form.teamNumber,name:pcpTeamName(form.teamNumber,form.disciplina),suggested:true}];
  const set=(field,value)=>setForm(old=>({...old,[field]:value}));
  function changeDiscipline(value){const existing=pcpTeams(sheet).find(t=>pcpNormalize(t.discipline)===pcpNormalize(value));setForm(old=>({...old,disciplina:value,teamNumber:existing?.number||pcpNextTeam(sheet,value)}));}
  function period(start,end,refill=true){setForm(old=>({...old,start,end,scheduleChanged:true}));if(refill&&pcpDate(start)&&pcpDate(end)&&end>=start){let dates=[];try{dates=pcpRange(sheet,start,end);}catch{}setCalendar(old=>({...Object.fromEntries(Object.entries(old).filter(([date])=>locked.has(date))),...Object.fromEntries(dates.map(date=>[date,old[date]||form.shift]))}));}}
  function changeCalendar(next,reschedule=true){setCalendar(next);setForm(old=>({...old,scheduleChanged:old.scheduleChanged||reschedule,shiftChanged:true}));}
  function changeShift(shift){setForm(old=>({...old,shift,shiftChanged:true}));setCalendar(old=>Object.fromEntries(Object.entries(old).map(([date,value])=>[date,locked.has(date)?value:shift])));}
  function updateAsset(index,patch){setAssets(old=>old.map((a,i)=>i===index?{...a,...patch}:a));}
  function save(nextKind=null){try{
    const preview=structuredClone(sheet);saveActivityForm(preview,root?.id,form,calendar,phases,assets,structuredClone(scaffolds),resources);
    let saved;
    if(store.transaction('Atividade, calendário e ativos atualizados.',(_,s)=>{saved=saveActivityForm(s,root?.id,form,calendar,phases,assets,structuredClone(scaffolds),resources);})){store.open(nextKind?{kind:nextKind,taskId:saved.id}:null);const warning=pcpTeamWarnings(preview,preview.tasks.find(t=>t.id===saved.id)||preview.tasks.at(-1))[0];if(warning)store.notify(warning);}
  }catch(e){setError(e.message);}}
  function remove(){if(store.transaction('Atividade enviada para a lixeira.',(_,s)=>pcpArchive(s,new Set(pcpActivityMembers(s,s.tasks.find(t=>t.id===root.id)).map(t=>t.id)))))store.open(null);}
  if(deleting)return <Qf title="Excluir atividade e suas etapas?" onClose={()=>setDeleting(false)} footer={<><Button onClick={()=>setDeleting(false)}>Cancelar</Button><Button onClick={remove}>Enviar para lixeira</Button></>}><p>A atividade, suas etapas e apontamentos poderão ser restaurados na lixeira. Andaimes com atividade própria serão mantidos e desvinculados.</p></Qf>;
  return <Qf title={root?'Editar tudo':'Nova atividade'} subtitle="Calendário, equipe e etapas da atividade. Ativos identificam o que será utilizado." onClose={()=>store.open(null)} footer={<><Button onClick={()=>store.open(null)}>Cancelar</Button><Button className="pcp-primary" onClick={()=>save()}>Salvar programação</Button></>}>
    <div className="pcp-editor">
      <datalist id="pcp-front-locations">{[...new Set([...sheet.locations,'HT','Tancagem'])].map(name=><option key={name} value={name}/>)}</datalist>
      <datalist id="pcp-units">{units.map(unit=><option key={unit} value={unit}/>)}</datalist>
      <div className="pcp-form-grid">
        <Field label="Nome da atividade"><input value={form.atividade} onChange={e=>set('atividade',e.target.value)} maxLength={500}/></Field>
        <Field label="Disciplina"><select value={form.disciplina} onChange={e=>changeDiscipline(e.target.value)}>{sheet.disciplines.map(d=><option key={d}>{d}</option>)}</select></Field>
        <Field label="Supervisor"><input value={form.supervisor} onChange={e=>set('supervisor',e.target.value)} placeholder="Nome do supervisor"/></Field>
        <Field label="Encarregado"><input value={form.foreman} onChange={e=>set('foreman',e.target.value)} placeholder="Nome do encarregado"/></Field>
        <Field label="Equipe"><select value={form.teamNumber} onChange={e=>set('teamNumber',Number(e.target.value))}>{teams.map(t=><option key={t.number} value={t.number}>{t.name}{t.suggested?' (nova)':''}</option>)}</select></Field>
        <div className="pcp-team-create"><Button onClick={()=>set('teamNumber',Math.max(pcpNextTeam(sheet,form.disciplina),form.teamNumber+1))}>+ Nova equipe da disciplina</Button><small>Numeração única por disciplina. Uma equipe existente é reutilizada pelo mesmo cadastro.</small></div>
        <Field label="Frente — local da atividade"><input list="pcp-front-locations" value={form.frente} onChange={e=>set('frente',e.target.value)} placeholder="HT ou Tancagem"/></Field>
        <Field label="Local — coordenada dentro da frente"><input value={form.localAtividade} onChange={e=>set('localAtividade',e.target.value)} placeholder="Ex.: HT - 2º piso"/></Field>
        <Field label="Início da atividade"><input type="date" value={form.start} onInput={e=>period(e.target.value,form.end<e.target.value?e.target.value:form.end)}/></Field>
        <Field label="Fim da atividade"><input type="date" value={form.end} onInput={e=>period(form.start,e.target.value)}/></Field>
        <Field label="Turno da atividade"><select value={form.shift} onChange={e=>changeShift(e.target.value)}><option value="FULL">Dia inteiro</option><option value="AM">Manhã</option><option value="PM">Tarde</option></select></Field>
        <p className="helper">HT e Tancagem são frentes/áreas distintas. O campo Local identifica piso, eixo ou coordenada dentro da frente escolhida.</p>
      </div>
      <QuickCalendar form={form} calendar={calendar} locked={locked} onChange={changeCalendar} onPeriod={period}/>
      {root?.activeDays.length>0&&<details><summary>Quantidades por dia — ajuste avançado</summary><p className="helper">O calendário rápido acima seleciona dias e turnos. Para informar quantidades diferentes em cada dia de execução, salve o formulário e abra o ajuste diário.</p><Button onClick={()=>save('calendar')}>Salvar e editar dias e quantidades</Button></details>}
      <section className="pcp-activity-stages"><h3>Preparação e fabricação da atividade</h3><p className="helper">As etapas pertencem à atividade e usam os dias marcados no calendário. Zero dias desativa a previsão da etapa. A execução utiliza os dias restantes; as datas continuam livres para movimentação no cronograma.</p>
        <div className="pcp-stage-columns">{['prep','fab'].map(kind=><div className="pcp-stage-editor" key={kind}><h4>{kind==='prep'?'Preparação':'Fabricação'}</h4><Field label={`${kind==='prep'?'Preparação':'Fabricação'} — dias da atividade`}><input type="number" min="0" max="10000" value={phases[kind].days} onChange={e=>{setPhases(old=>({...old,[kind]:{...old[kind],days:e.target.valueAsNumber}}));set('scheduleChanged',true);}}/></Field><Field label={kind==='prep'?'O que será preparado na atividade?':'O que será fabricado na atividade?'}><input value={phases[kind].description} onChange={e=>setPhases(old=>({...old,[kind]:{...old[kind],description:e.target.value}}))} placeholder="Descrição opcional"/></Field></div>)}</div>
      </section>
      <section><h3>Ativos utilizados</h3><p className="helper">Escolha o item e informe unidade e quantidade. Todos seguem o local, a equipe e o período da atividade acima.</p>
        {assets.map((asset,index)=><div className="pcp-asset-row" key={asset.id}><Field label={`Ativo ${String(index+1).padStart(2,'0')}`}><select value={custom.has(asset.id)?'OTHER':asset.name} onChange={e=>{if(e.target.value==='OTHER'){setCustom(old=>new Set([...old,asset.id]));updateAsset(index,{name:''});}else{setCustom(old=>new Set([...old].filter(id=>id!==asset.id)));const preset=PCP_ASSETS.find(([name])=>name===e.target.value);updateAsset(index,{name:e.target.value,...(preset?{unit:preset[1]}:{})});}}}><option value="">Selecione o ativo</option>{PCP_ASSETS.map(([name])=><option key={name} value={name}>{name}</option>)}<option value="OTHER">Outro — escrever</option></select></Field>
          {custom.has(asset.id)&&<Field label={`Nome do ativo ${index+1}`}><input value={asset.name} onChange={e=>updateAsset(index,{name:e.target.value})} placeholder="Nome do equipamento ou componente"/></Field>}
          <Field label={`Unidade do ativo ${index+1}`}><input list="pcp-units" value={asset.unit} onChange={e=>updateAsset(index,{unit:e.target.value})}/></Field><Field label={`Quantidade do ativo ${index+1}`}><input type="number" min="0.01" step="0.01" value={asset.qty} onChange={e=>updateAsset(index,{qty:e.target.valueAsNumber})}/></Field><Button onClick={()=>setAssets(old=>old.filter((_,i)=>i!==index))}>Retirar ativo</Button>
        </div>)}<Button onClick={()=>setAssets(old=>[...old,{id:crypto.randomUUID(),name:'',unit:'un',qty:1}])}>+ Adicionar ativo</Button>
      </section>
      <details><summary>Meta e avanço da atividade</summary><p className="helper">A meta da atividade é independente das quantidades dos ativos. Os registros existentes mantêm sua unidade e execução.</p><div className="pcp-form-grid"><Field label="Meta da atividade"><input type="number" min="0.01" step="0.01" value={form.plannedQty} onChange={e=>set('plannedQty',e.target.valueAsNumber)}/></Field><Field label="Unidade da atividade"><input list="pcp-units" value={form.unit} onChange={e=>set('unit',e.target.value)}/></Field></div></details>
      <details open={scaffolds.length>0}><summary>Andaimes ({scaffolds.length})</summary><p className="helper">Mantêm seu calendário de montagem/desmontagem e não bloqueiam a atividade.</p>
        {scaffolds.map((item,index)=><div className="pcp-asset-editor" key={item.id}><Field label={`Nome do andaime ${index+1}`}><input value={item.name} onChange={e=>setScaffolds(old=>old.map((s,i)=>i===index?{...s,name:e.target.value}:s))}/></Field>
          {['mount','dismantle'].map(kind=><div className="pcp-form-grid" key={kind}><label><input type="checkbox" checked={!!item[kind]} onChange={e=>setScaffolds(old=>old.map((s,i)=>i===index?{...s,[kind]:e.target.checked?{start:form.start,end:form.start,team:'Equipe de andaime'}:null}:s))}/>{kind==='mount'?'Montagem':'Desmontagem'}</label>{item[kind]&&['start','end','team'].map(field=><Field key={field} label={`${kind==='mount'?'Montagem':'Desmontagem'} ${index+1} — ${field==='start'?'início':field==='end'?'fim':'equipe'}`}><input type={field==='team'?'text':'date'} value={item[kind][field]} onInput={e=>setScaffolds(old=>old.map((s,i)=>i===index?{...s,[kind]:{...s[kind],[field]:e.target.value}}:s))}/></Field>)}</div>)}<Button onClick={()=>setScaffolds(old=>old.filter((_,i)=>i!==index))}>Desvincular andaime</Button>
        </div>)}<Button onClick={()=>setScaffolds(old=>[...old,{id:crypto.randomUUID(),name:'Andaime',mount:{start:form.start,end:form.start,team:'Equipe de andaime'},dismantle:null,blocks:false,followEnd:false}])}>+ Adicionar andaime</Button>
      </details>
      <details><summary>Recursos e equipamentos de apoio</summary><label><input type="checkbox" checked={resources.enabled} onChange={e=>setResources(old=>({...old,enabled:e.target.checked}))}/> Alterar reservas ao salvar</label>{resources.enabled&&<><Field label="Como aplicar recursos"><select value={resources.mode} onChange={e=>setResources(old=>({...old,mode:e.target.value}))}><option value="add">Completar reservas</option><option value="replace">Substituir reservas futuras</option><option value="clear">Retirar reservas futuras</option></select></Field>{resources.mode!=='clear'&&<>{resources.rows.map((r,index)=><div className="pcp-form-grid" key={index}><Field label={`Recurso ${index+1}`}><select value={r.resId} onChange={e=>setResources(old=>({...old,rows:old.rows.map((x,i)=>i===index?{...x,resId:e.target.value}:x)}))}>{sheet.resourcePool.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label={`Quantidade do recurso ${index+1}`}><input type="number" min="1" value={r.qty} onChange={e=>setResources(old=>({...old,rows:old.rows.map((x,i)=>i===index?{...x,qty:e.target.valueAsNumber}:x)}))}/></Field><Button onClick={()=>setResources(old=>({...old,rows:old.rows.filter((_,i)=>i!==index)}))}>Retirar recurso</Button></div>)}<Button disabled={!sheet.resourcePool.length} onClick={()=>setResources(old=>({...old,rows:[...old.rows,{resId:sheet.resourcePool[0].id,qty:1}]}))}>+ Adicionar recurso</Button></>}<p className="helper">O turno dos recursos segue o calendário da atividade; reservas com execução registrada são preservadas.</p></>}</details>
      {root&&<details><summary>Histórico e outras ações</summary><div className="pcp-actions"><Button onClick={()=>store.open({kind:'history',taskId:root.id})}>Histórico</Button><Button onClick={()=>store.open({kind:'pause',taskId:root.id})}>Gerenciar pausa</Button><Button onClick={()=>store.open({kind:'photos',taskId:root.id})}>Fotos e local</Button><Button className="pcp-danger" onClick={()=>setDeleting(true)}>Excluir atividade</Button></div>{root.planningPreviousResponsible||(!root.planningTeamId&&root.responsavel)?<p className="helper">Responsável anterior preservado no histórico: {root.planningPreviousResponsible||root.responsavel}</p>:null}<p className="helper">Salve antes de abrir outra ação.</p></details>}
      {error&&<p role="alert" className="resource-warning">{error}</p>}
    </div>
  </Qf>;
}
