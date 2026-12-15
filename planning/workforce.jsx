import {periodRange,rangesOverlap} from './journey-model.js';import readExcel from 'read-excel-file/browser';
import {projectPeople,importPeople,saveWorkforceTeam,teamPeople,crewFromPeople,workforceConflicts,peopleBookings,parsePeopleCSV} from './workforce-model.js';
import {leadershipRole} from './workforce-batch-model.js';
import {personKey} from './workforce-model.js';
import {pcpNextTeam} from './activity-model.js';
import {pcpToday} from './model.js';
const PCPReact=H;
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const shift={FULL:'Jornada integral',AM:'Manhã',PM:'Tarde'};
export function WorkforceIcon({size=20,...props}){return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" {...props}><circle cx="9" cy="7" r="3"/><path d="M3 21v-4a6 6 0 0 1 12 0v4M16 4a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3 5v2M6 17h6"/></svg>;}
function TeamDirectory({sheet,people,teams,bookings,day,setDay,query,matches,store}){
 const [table,setTable]=PCPReact.useState(false),[period,setPeriod]=PCPReact.useState('FULL');
 const [personId,pick]=PCPReact.useState(''),[review,setReview]=PCPReact.useState(null);
 const assigned=new Set(teams.flatMap(team=>JSON.parse(team.memberIds||'[]')));
 const booked=new Set(bookings.filter(b=>rangesOverlap(b.range,periodRange(day,period))).map(b=>personKey(b.person.registration)));
 const free=people.filter(p=>!assigned.has(p.id)&&!leadershipRole(p)&&!booked.has(personKey(p.registration))&&matches(p));
 const selected=free.find(p=>p.id===personId);
 const groups=new Map(),rows=[];
 for(const team of teams){
  const members=teamPeople(sheet,team),roles=members.length?crewFromPeople(members):JSON.parse(team.crew||'[]');
  const key=team.supervisorId?'id:'+team.supervisorId:'name:'+fold(team.supervisor);
  const row={team,members,roles,count:roles.reduce((sum,r)=>sum+Number(r.count),0)};
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
  if(!query||matches({name:[team.name,team.supervisor,team.foreman].join(' ')})||members.some(matches)||roles.some(r=>matches(r)))rows.push(row);
 }
 const edit=team=><button onClick={()=>store.open({kind:'workforce-team',teamId:team.id})}>Editar formação</button>;
 function propose(team,id){
  if(!free.some(p=>p.id===id))return;
  setReview({teamId:team.id,personId:id});
 }
 return <>
 <div className="pcp-actions" role="group" aria-label="Visualização das equipes">
  <button aria-pressed={!table} onClick={()=>setTable(false)}>Organograma</button>
  <button aria-pressed={table} onClick={()=>setTable(true)}>Tabela</button>
 </div>
 {table?<div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Equipe</th><th>Supervisor</th><th>Encarregado</th><th>Efetivo</th><th>Funções</th><th>Cadastro</th></tr></thead>
 <tbody>{rows.map(({team,roles,count})=><tr key={team.id}><th scope="row">{team.name}</th><td>{team.supervisor||'A definir'}</td><td>{team.foreman||'A definir'}</td><td>{count||'—'}</td><td>{roles.map(r=>r.count+' '+r.role).join(' · ')||'—'}</td><td>{edit(team)}</td></tr>)}</tbody></table>{!rows.length&&<p>Nenhuma equipe encontrada.</p>}</div>:
 <div className="pcp-org">
 <aside className="pcp-org-pool">
  <h3>Disponíveis · {free.length}</h3>
  <div className="pcp-org-period">
   <input aria-label="Data para conferir disponibilidade" type="date" value={day} onChange={e=>{if(e.target.value)setDay(e.target.value);}}/>
   <select aria-label="Turno para conferir disponibilidade" value={period} onChange={e=>setPeriod(e.target.value)}>{Object.entries(shift).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
  </div>
  <p>Operacionais sem equipe e sem programação no turno. Arraste ou selecione a pessoa e escolha a equipe.</p>
  {selected&&<button className="pcp-org-clear" onClick={()=>pick('')}>Limpar seleção</button>}
  <div className="pcp-org-list">{free.map(p=><button key={p.id} draggable aria-pressed={selected?.id===p.id}
   onDragStart={e=>{e.dataTransfer.setData('application/x-pcp-person',p.id);e.dataTransfer.effectAllowed='copy';}}
   onClick={()=>pick(selected?.id===p.id?'':p.id)}><strong>{p.name}</strong><small>{p.role} · {p.registration}</small></button>)}
  {!free.length&&<p>Ninguém disponível neste filtro.</p>}</div>
 </aside>
 <div className="pcp-org-tree">
 {[...groups].map(([key,group])=><section key={key} className="pcp-org-group">
  <header><small>Supervisor</small><strong>{group[0].team.supervisor||'A definir'}</strong></header>
  <div className="pcp-org-branches">{group.map(({team,roles,members,count})=>{
   const countedOnly=!members.length&&count>0;
   return <article key={team.id} className="pcp-org-team"
    onDragOver={e=>{if(!countedOnly&&e.dataTransfer.types.includes('application/x-pcp-person')){e.preventDefault();e.dataTransfer.dropEffect='copy';e.currentTarget.dataset.over='true';}}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget))delete e.currentTarget.dataset.over;}}
    onDrop={e=>{e.preventDefault();delete e.currentTarget.dataset.over;if(!countedOnly)propose(team,e.dataTransfer.getData('application/x-pcp-person'));}}>
    <h4>{team.name}</h4><p>Encarregado · {team.foreman||'A definir'}</p>
    <ul>{roles.map((r,i)=><li key={i}><b>{r.count}</b> {r.role}</li>)}</ul>
    <strong>{count||'Sem'} {count===1?'integrante':'integrantes'}</strong>
    {countedOnly&&<small>Formação por quantidade. Edite para definir integrantes nominais.</small>}
    {!!members.length&&<details><summary>Integrantes</summary>{members.map(p=><p key={p.id}>{p.name} · {p.registration}</p>)}</details>}
    <div className="pcp-actions">{selected&&!countedOnly&&<button className="pcp-primary" onClick={()=>propose(team,selected.id)}>Incluir {selected.name}</button>}{edit(team)}</div>
   </article>;
  })}</div></section>)}
 {!teams.length&&<p>Use “Formar equipe” para criar o primeiro grupo.</p>}
 </div></div>}
 {review&&pc.createPortal(<WorkforceTeamEditor teamId={review.teamId} addId={review.personId} onDismiss={()=>{setReview(null);pick('');}}/>,document.body)}
 </>;
}
export function WorkforcePage(){
 const {sheet,store,project,projectSheets}=G(),[section,setSection]=PCPReact.useState(store.findTarget?.section||'teams'),[query,setQuery]=PCPReact.useState(store.findTarget?.query||''),[day,setDay]=PCPReact.useState(pcpToday());
 PCPReact.useEffect(()=>{if(store.findTarget?.section){setSection(store.findTarget.section);setQuery(store.findTarget.query);store.findTarget=null;}});
 const people=projectPeople(sheet),teams=sheet.planningTeams||[],conflicts=workforceConflicts(projectSheets),bookings=peopleBookings(projectSheets),matches=p=>fold(`${p.name} ${p.registration} ${p.role}`).includes(fold(query));
 return <section className="pcp-workforce"><div className="pcp-heading"><div><h2>Efetivo e equipes</h2><p>{project.name} · {people.length} pessoas · {teams.length} equipes</p></div><div className="pcp-actions"><a className="pcp-template" href="./templates/efetivo-pcp-pro.xlsx?v=2" download>Baixar planilha padrão</a><button onClick={()=>store.open({kind:'people-import'})}>Importar pessoas</button><button onClick={()=>store.open({kind:'workforce-team'})}>+ Formar equipe</button><button className="pcp-primary" disabled={!people.length} onClick={()=>store.open({kind:'workforce-batch'})}>Montar equipes</button></div></div><p className="helper">Importe Matrícula, Nome e Função. Forme a equipe aqui e selecione-a em Editar tudo na programação. Responsáveis e integrantes ficam registrados naquela atividade.</p><div className="pcp-actions" role="group" aria-label="Áreas do efetivo">{[['teams','Equipes'],['people','Pessoas'],['availability','Disponibilidade'],['conflicts',`Avisos de conflito (${conflicts.length})`]].map(([id,label])=><button key={id} aria-pressed={section===id} onClick={()=>setSection(id)}>{label}</button>)}</div><label className="pcp-field"><span>{section==='teams'?'Filtrar disponíveis ou pesquisar na tabela':'Buscar pessoa, matrícula ou função'}</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Digite para filtrar"/></label>
 {section==='teams'&&<TeamDirectory {...{sheet,people,teams,bookings,day,setDay,query,matches,store}}/>}
 {(section==='people'||section==='availability')&&<>{section==='availability'&&<label className="pcp-field"><span>Data da disponibilidade</span><input type="date" value={day} onInput={e=>setDay(e.target.value)}/></label>}<div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Matrícula</th><th>Nome</th><th>Função</th>{section==='availability'&&<th>Programação no dia</th>}</tr></thead><tbody>{people.filter(matches).map(p=><tr key={p.id}><td>{p.registration}</td><td>{p.name}</td><td>{p.role}</td>{section==='availability'&&<td>{bookings.filter(b=>rangesOverlap(b.range,periodRange(day,'FULL'))&&fold(b.person.registration)===fold(p.registration)).map(b=><div key={b.key}>{b.hoursLabel||shift[b.shift]} · {b.activity} · {b.team||'Sem equipe'} · {b.schedule}<br/>Supervisor: {b.supervisor||'—'} · Encarregado: {b.foreman||'—'}</div>)}{!bookings.some(b=>rangesOverlap(b.range,periodRange(day,'FULL'))&&fold(b.person.registration)===fold(p.registration))&&'Sem alocação neste dia'}</td>}</tr>)}</tbody></table></div>{!people.length&&<p>Nenhuma pessoa importada neste projeto.</p>}</>}
 {section==='conflicts'&&<><p>São avisos para revisão. A programação permanece livre.</p>{conflicts.filter(c=>matches(c.person)).map((c,i)=><article className="pcp-labor-section" key={i}><strong>{c.person.name} · matrícula {c.person.registration} · {c.date}</strong><p>{c.first.activity} ({c.first.hoursLabel||shift[c.first.shift]}) · {c.first.schedule}<br/>{c.second.activity} ({c.second.hoursLabel||shift[c.second.shift]}) · {c.second.schedule}</p></article>)}{!conflicts.length&&<p>Nenhuma sobreposição de pessoas identificadas nas programações deste projeto.</p>}</>}
 </section>;
}
export function PeopleImport(){
 const {sheet,store}=G(),[rows,setRows]=PCPReact.useState(null),[error,setError]=PCPReact.useState(''),[busy,setBusy]=PCPReact.useState(false);let result=null,parseError='';if(rows)try{result=importPeople(sheet,rows);}catch(e){parseError=e.message;}
 async function load(file){setError('');setRows(null);if(!file)return;if(file.size>10*1024*1024){setError('Use uma planilha com até 10 MB.');return;}setBusy(true);try{setRows(/\.xlsx$/i.test(file.name)?await readExcel(file):/\.csv$/i.test(file.name)?parsePeopleCSV(await file.text()):(()=>{throw Error('Envie o modelo em .xlsx ou um arquivo .csv com os mesmos cabeçalhos.');})());}catch(e){setError(e.message||'Não foi possível ler o arquivo.');}finally{setBusy(false);}}
 function save(){let failure;const ok=store.transaction('Pessoas importadas no projeto.',(_,s)=>{try{importPeople(s,rows,{apply:true});}catch(e){failure=e;throw e;}});if(ok)store.open(null);else setError(failure?.message||'Confira os dados da planilha.');}
 return <Qf title="Importar efetivo" subtitle="Matrícula, Nome e Função" wide onClose={()=>store.open(null)} footer={<><button onClick={()=>store.open(null)}>Cancelar</button><button className="pcp-primary" disabled={busy||!!parseError||!result?.preview.length||!!result?.errors.length} onClick={save}>Confirmar importação</button></>}><div className="pcp-editor"><a href="./templates/efetivo-pcp-pro.xlsx?v=2" download>Baixar planilha padrão Excel</a><p>Preencha a aba Pessoas, mantendo os três cabeçalhos. A matrícula identifica a pessoa; mantenha os zeros à esquerda. Pessoas com a mesma matrícula são atualizadas, sem duplicar. Nomes iguais com matrículas diferentes são permitidos.</p><label className="pcp-field"><span>Planilha de pessoas (.xlsx ou .csv)</span><input type="file" accept=".xlsx,.csv" disabled={busy} onChange={e=>load(e.target.files[0])}/></label>{busy&&<p role="status">Lendo planilha…</p>}{(error||parseError)&&<p role="alert">{error||parseError}</p>}{result&&<><p>{result.preview.length} pessoas · {result.preview.filter(p=>p.status==='Novo').length} novas · {result.preview.filter(p=>p.status==='Atualizar').length} atualizações</p>{result.errors.map(e=><p role="alert" key={e}>{e}</p>)}<div className="pcp-asset-table-wrap"><table className="pcp-asset-table"><thead><tr><th>Matrícula</th><th>Nome</th><th>Função</th><th>Ação</th></tr></thead><tbody>{result.preview.map(p=><tr key={p.registration}><td>{p.registration}</td><td>{p.name}</td><td>{p.role}</td><td>{p.status}</td></tr>)}</tbody></table></div><p>Reimportar pessoas não altera os integrantes, funções ou responsáveis já registrados nas atividades.</p></>}</div></Qf>;
}
export function WorkforceTeamEditor({teamId,addId,onDismiss}){
 const {sheet,store}=G(),team=sheet.planningTeams?.find(t=>t.id===teamId),people=projectPeople(sheet),[form,setForm]=PCPReact.useState(()=>({id:teamId,discipline:team?.discipline||sheet.disciplines[0],number:team?.number||pcpNextTeam(sheet,sheet.disciplines[0]),supervisor:team?.supervisor||'',foreman:team?.foreman||'',memberIds:[...new Set([...JSON.parse(team?.memberIds||'[]'),...(addId?[addId]:[])])]})),[query,setQuery]=PCPReact.useState(''),[error,setError]=PCPReact.useState('');
 const close=onDismiss||(()=>store.open(null));
 const set=(k,v)=>setForm(o=>({...o,[k]:v})),selected=people.filter(p=>form.memberIds.includes(p.id));function save(){let failure;const ok=store.transaction('Formação da equipe atualizada.',(_,s)=>{try{saveWorkforceTeam(s,form);}catch(e){failure=e;throw e;}});if(ok)close();else setError(failure?.message||'Confira a formação.');}
 return <Qf title={team?'Editar formação da equipe':'Formar equipe'} wide onClose={()=>close()} footer={<><button onClick={()=>close()}>Cancelar</button><button disabled={!selected.length} className="pcp-primary" onClick={save}>Salvar equipe</button></>}><div className="pcp-editor">{addId&&<p role="status">Confira a inclusão de {people.find(p=>p.id===addId)?.name} e salve a equipe para confirmar.</p>}<datalist id="pcp-team-leaders">{[...new Set(people.map(p=>p.name))].map(n=><option value={n} key={n}/>)}</datalist><div className="pcp-form-grid"><label className="pcp-field"><span>Disciplina da equipe</span><select value={form.discipline} onChange={e=>setForm(o=>({...o,discipline:e.target.value,number:pcpNextTeam(sheet,e.target.value)}))}>{sheet.disciplines.map(d=><option key={d}>{d}</option>)}</select></label><label className="pcp-field"><span>Número da equipe</span><input type="number" min="1" step="1" value={form.number} onChange={e=>set('number',e.target.value)}/></label><label className="pcp-field"><span>Supervisor habitual</span><input list="pcp-team-leaders" value={form.supervisor} onChange={e=>set('supervisor',e.target.value)}/></label><label className="pcp-field"><span>Encarregado habitual</span><input list="pcp-team-leaders" value={form.foreman} onChange={e=>set('foreman',e.target.value)}/></label></div><p>{selected.length} integrantes · {crewFromPeople(selected).map(r=>`${r.count} ${r.role}`).join(' · ')}</p><p className="helper">Supervisor e encarregado não entram no efetivo apenas pelo nome: selecione-os como integrantes se suas horas também devem ser contadas. Alterações da equipe valem ao escolhê-la em novas programações; atividades já salvas conservam seus integrantes.</p><label className="pcp-field"><span>Filtrar integrantes</span><input value={query} onChange={e=>setQuery(e.target.value)}/></label><PeoplePicker people={people.filter(p=>fold(`${p.name} ${p.registration} ${p.role}`).includes(fold(query)))} selected={form.memberIds} onChange={ids=>set('memberIds',ids)}/>{!people.length&&<p>Importe a planilha de pessoas antes de formar a equipe.</p>}{error&&<p role="alert">{error}</p>}</div></Qf>;
}
export function PeoplePicker({people,selected,onChange}){return <div className="pcp-asset-table-wrap pcp-people-picker"><table className="pcp-asset-table"><thead><tr><th>Incluir</th><th>Matrícula</th><th>Nome</th><th>Função</th></tr></thead><tbody>{people.map(p=><tr key={p.id}><td><input type="checkbox" aria-label={`Incluir ${p.name}, matrícula ${p.registration}`} checked={selected.includes(p.id)} onChange={e=>onChange(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/></td><td>{p.registration}</td><td>{p.name}</td><td>{p.role}</td></tr>)}</tbody></table></div>;}
