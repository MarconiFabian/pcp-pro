import {pcpNextTeam, pcpNormalize, pcpTeamName, pcpTeams} from './activity-model.js';
import {roleCatalog} from './labor-model.js';
import {projectPeople} from './workforce-model.js';
import {generateWorkforceBatch, leadershipRole, prepareWorkforceBatch, saveWorkforceBatch, summarizeWorkforceBatch} from './workforce-batch-model.js';

const PCPReact = H;
const {useState} = H;
const personLabel = person => `${person.name} · ${person.registration} · ${person.role}`;
const newRow = number => ({id:crypto.randomUUID(),teamId:'',number,foremanId:'',targets:{},fixedIds:[]});

function LeaderSelect({people, kind, label, value, onChange}) {
  const preferred = people.filter(person => leadershipRole(person) === kind);
  const others = people.filter(person => leadershipRole(person) !== kind);
  const options = list => list.map(person => <option key={person.id} value={person.id}>{personLabel(person)}</option>);
  return <label className="pcp-field"><span>{label}</span><select value={value} onChange={event => onChange(event.target.value)}>
    <option value="">Selecione uma pessoa</option>
    {preferred.length > 0 && <optgroup label={kind === 'supervisor' ? 'Supervisores identificados' : 'Encarregados identificados'}>{options(preferred)}</optgroup>}
    {others.length > 0 && <optgroup label="Outras pessoas do efetivo">{options(others)}</optgroup>}
  </select></label>;
}

function BatchPreview({batch, assignment, assign, roleLabels}) {
  const {teams,unassigned} = summarizeWorkforceBatch(batch,assignment);
  const [search,setSearch] = useState('');
  const needle = pcpNormalize(search);
  const matches = person => !needle || pcpNormalize(personLabel(person)).includes(needle);
  function personRow(person) {
    return <tr key={person.id}><td>{person.registration}</td><td>{person.name}</td><td>{person.role}</td>
      <td><select aria-label={`Equipe de ${person.name}, matrícula ${person.registration}`} value={assignment[person.id] || ''}
        onChange={event => assign(person.id,event.target.value)}>
        <option value="">Sem equipe</option>
        {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
      </select></td></tr>;
  }
  function memberTable(people) {
    return <div className="pcp-asset-table-wrap"><table className="pcp-asset-table">
      <thead><tr><th>Matrícula</th><th>Nome</th><th>Função</th><th>Equipe</th></tr></thead>
      <tbody>{people.filter(matches).map(personRow)}</tbody>
    </table></div>;
  }
  return <>
    <p>Supervisor: <strong>{batch.supervisor.name}</strong> · {teams.length} equipes · {batch.pool.length} pessoas elegíveis</p>
    {batch.warnings.map(warning => <p className="resource-warning" key={warning}>{warning}</p>)}
    <label className="pcp-field"><span>Buscar na prévia</span><input value={search} onChange={event => setSearch(event.target.value)}/></label>
    {teams.map((team,index) => <details className="pcp-labor-section" key={team.id} open={index === 0 || undefined}>
      <summary><strong>{team.name}</strong> · {team.members.length} integrantes{team.teamId && ' · Atualiza equipe existente'}</summary>
      <p>Encarregado: {team.foreman.name}</p>
      {team.counts.length > 0 && <p>{team.counts.map(row => `${row.count} ${row.role}`).join(' · ')}</p>}
      {team.vacancies.length > 0 && <p className="resource-warning">Vagas abertas: {team.vacancies.map(row => `${row.count} ${roleLabels.get(row.key) || row.key}`).join(' · ')}</p>}
      {team.members.length ? memberTable(team.members) : <p>Sem integrantes. Você pode atribuir pessoas da lista abaixo ou salvar a formação para completar depois.</p>}
    </details>)}
    {unassigned.length > 0 && <details className="pcp-labor-section"><summary>{unassigned.length} pessoas disponíveis sem equipe</summary>{memberTable(unassigned)}</details>}
  </>;
}

export function WorkforceBatchEditor() {
  const {sheet,store,project,projectSheets} = G();
  const [config,setConfig] = useState(() => {
    const discipline = sheet.disciplines[0];
    return {discipline,supervisorId:'',rows:[newRow(pcpNextTeam(sheet,discipline))],
      method:'equal',roles:[],includeAssigned:false,date:'',until:'',shift:'FULL'};
  });
  const [roleToAdd,setRoleToAdd] = useState('');
  const [preview,setPreview] = useState(null);
  const [assignment,setAssignment] = useState({});
  const [error,setError] = useState('');
  const people = projectPeople(sheet).sort((a,b) => a.name.localeCompare(b.name,'pt-BR'));
  const peopleById = new Map(people.map(person=>[person.id,person]));
  const fixedIds = new Set(config.rows.flatMap(row=>row.fixedIds));
  const roles = roleCatalog(sheet);
  const roleLabels = new Map(roles.map(role => [pcpNormalize(role),role]));
  const existing = pcpTeams(sheet).filter(team => pcpNormalize(team.discipline) === pcpNormalize(config.discipline));
  const set = (key,value) => setConfig(previous => ({...previous,[key]:value}));
  function editRow(id,patch) {
    setConfig(previous => ({...previous,rows:previous.rows.map(row => row.id === id ? {...row,...patch} : row)}));
  }
  function changeDiscipline(discipline) {
    setConfig(previous => ({...previous,discipline,rows:[newRow(pcpNextTeam(sheet,discipline))]}));
  }
  function addRow() {
    const number = Math.max(pcpNextTeam(sheet,config.discipline)-1,...config.rows.map(row => Number(row.number) || 0)) + 1;
    set('rows',[...config.rows,newRow(number)]);
  }
  function generate() {
    setError('');
    try {
      const batch = prepareWorkforceBatch(sheet,projectSheets,config);
      setPreview(batch);
      setAssignment(generateWorkforceBatch(batch));
    } catch (failure) {
      setError(failure.message);
    }
  }
  function save() {
    setError('');
    let failure;
    const ok = store.transaction('Formação das equipes atualizada.',(data,target)=>{
      try {
        if (target.projectId !== project.id) throw Error('O projeto ativo foi alterado. Gere as equipes novamente.');
        const batch = prepareWorkforceBatch(target,data.sheets.filter(item => item.projectId === project.id),config);
        if (JSON.stringify(batch) !== JSON.stringify(preview)) throw Error('O efetivo ou a disponibilidade mudou. Volte e gere outra prévia.');
        saveWorkforceBatch(target,batch,assignment);
      } catch (error) {
        failure=error;
        throw error;
      }
    });
    if (ok) store.open(null);
    else setError(failure?.message || 'Não foi possível salvar as equipes.');
  }

  return <Qf title="Montar equipes" subtitle={project.name} wide onClose={()=>store.open(null)} footer={<>
    <button onClick={()=>store.open(null)}>Cancelar</button>
    {preview ? <><button onClick={()=>{setPreview(null);setError('');}}>Voltar à configuração</button>
      <button className="pcp-primary" onClick={save}>Salvar equipes</button></> :
      <button className="pcp-primary" disabled={!people.length} onClick={generate}>Gerar prévia</button>}
  </>}>
    <div className="pcp-editor pcp-workforce-batch">
      {error && <p className="resource-warning" role="alert">{error}</p>}
      {preview ? <BatchPreview batch={preview} assignment={assignment} roleLabels={roleLabels}
        assign={(id,teamId)=>setAssignment(previous=>({...previous,[id]:teamId}))}/> : <>
        <div className="pcp-form-grid">
          <label className="pcp-field"><span>Disciplina</span><select value={config.discipline} onChange={event=>changeDiscipline(event.target.value)}>
            {sheet.disciplines.map(discipline=><option key={discipline}>{discipline}</option>)}
          </select></label>
          <LeaderSelect people={people} kind="supervisor" label="Supervisor" value={config.supervisorId} onChange={value=>set('supervisorId',value)}/>
        </div>
        <h3>Equipes e encarregados</h3>
        {config.rows.map((row,index)=><div key={row.id} className="pcp-labor-section">
          <div className="pcp-heading"><strong>Equipe {index+1} da montagem</strong>
            {config.rows.length>1 && <button type="button" aria-label={`Retirar equipe ${index+1} da montagem`} onClick={()=>set('rows',config.rows.filter(item=>item.id!==row.id))}>Retirar</button>}
          </div>
          <div className="pcp-form-grid">
            {existing.length > 0 && <label className="pcp-field"><span>Cadastro da equipe {index+1}</span><select value={row.teamId} onChange={event=>{
              const current = existing.find(team => team.id === event.target.value);
              editRow(row.id,{teamId:current?.id || '',foremanId:current?.foremanId || row.foremanId});
            }}>
              <option value="">Criar equipe</option>
              {existing.map(team=><option key={team.id} value={team.id}>Atualizar {team.name}</option>)}
            </select></label>}
            {!row.teamId && <label className="pcp-field"><span>Número da equipe {index+1}</span><input type="number" min="1" max="10000" step="1" value={row.number} onChange={event=>editRow(row.id,{number:event.target.value})}/></label>}
            <LeaderSelect people={people} kind="foreman" label={`Encarregado da equipe ${index+1}`} value={row.foremanId}
              onChange={value=>editRow(row.id,{foremanId:value})}/>
          </div>
          <details><summary>Integrantes fixos da equipe{row.fixedIds.length ? ' · '+row.fixedIds.length : ''}</summary>
            <label className="pcp-field"><span>Fixar integrante na equipe {index+1}</span>
              <select value="" onChange={event=>editRow(row.id,{fixedIds:[...row.fixedIds,event.target.value]})}>
                <option value="">Selecione uma pessoa</option>
                {people.filter(person=>!fixedIds.has(person.id) && !leadershipRole(person) && person.id!==config.supervisorId &&
                  !config.rows.some(item=>item.foremanId===person.id)).map(person=><option key={person.id} value={person.id}>{personLabel(person)}</option>)}
              </select>
            </label>
            {row.fixedIds.map(id=><p key={id}>{peopleById.get(id)?.name || id} <button type="button" onClick={()=>editRow(row.id,{fixedIds:row.fixedIds.filter(item=>item!==id)})}>Remover fixação</button></p>)}
          </details>
        </div>)}
        <button type="button" onClick={addRow}>+ Adicionar equipe</button>
        <h3>Distribuição por função</h3>
        <label className="pcp-field"><span>Como distribuir</span><select value={config.method} onChange={event=>set('method',event.target.value)}>
          <option value="equal">Dividir cada função por igual</option>
          <option value="quota">Definir quantidades por equipe</option>
        </select></label>
        <p className="helper">{config.method==='equal' ? 'Sem filtro, distribui todas as funções elegíveis. Adicione funções para restringir a seleção.' : 'Adicione as funções e indique quantas vagas cada equipe precisa. Use “Copiar da primeira” para repetir a quantidade em todas.'}</p>
        <div className="pcp-actions">
          <label className="pcp-field"><span>Função</span><select value={roleToAdd} onChange={event=>setRoleToAdd(event.target.value)}>
            <option value="">Selecione uma função</option>
            {roles.filter(role=>!config.roles.includes(role)).map(role=><option key={role}>{role}</option>)}
          </select></label>
          <button type="button" disabled={!roleToAdd} onClick={()=>{set('roles',[...config.roles,roleToAdd]);setRoleToAdd('');}}>Adicionar função</button>
        </div>
        {config.roles.map(role=>{
          const key=pcpNormalize(role);
          return <div key={key} className="pcp-labor-section">
            <div className="pcp-heading"><strong>{role}</strong><button type="button" aria-label={'Retirar função '+role} onClick={()=>set('roles',config.roles.filter(item=>item!==role))}>Retirar função</button></div>
            {config.method==='quota' && <div className="pcp-form-grid">
              {config.rows.map((row,index)=><label className="pcp-field" key={row.id}><span>{role} · {pcpTeamName(existing.find(team=>team.id===row.teamId)?.number || row.number || index+1,config.discipline)}</span>
                <input type="number" min="0" max="10000" step="1" value={row.targets[key] ?? ''} onChange={event=>editRow(row.id,{targets:{...row.targets,[key]:event.target.value}})}/></label>)}
              {config.rows.length>1 && <button type="button" onClick={()=>set('rows',config.rows.map(row=>({...row,targets:{...row.targets,[key]:config.rows[0].targets[key] || 0}})))}>Copiar da primeira</button>}
            </div>}
          </div>;
        })}
        <details className="pcp-labor-section"><summary>Disponibilidade e pessoas de outras equipes</summary>
          <div className="pcp-form-grid">
            <label className="pcp-field"><span>Data inicial (opcional)</span><input type="date" value={config.date} onChange={event=>{
              const date=event.target.value;setConfig(previous=>({...previous,date,until:date?previous.until:''}));
            }}/></label>
            <label className="pcp-field"><span>Data final (opcional)</span><input type="date" disabled={!config.date} min={config.date || undefined} value={config.until} onChange={event=>set('until',event.target.value)}/></label>
            <label className="pcp-field"><span>Turno</span><select value={config.shift} disabled={!config.date} onChange={event=>set('shift',event.target.value)}>
              <option value="FULL">Dia inteiro</option><option value="AM">Manhã</option><option value="PM">Tarde</option>
            </select></label>
          </div>
          <p className="helper">Com uma data, a distribuição considera as alocações já registradas na programação deste projeto.</p>
          <label><input type="checkbox" checked={config.includeAssigned} onChange={event=>set('includeAssigned',event.target.checked)}/> Incluir integrantes de outras equipes cadastradas</label>
        </details>
      </>}
    </div>
  </Qf>;
}
