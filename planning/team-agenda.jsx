import {agendaDates, agendaTeams, teamAgendaRows} from './team-agenda.js';

const PCPReact = H;
const {useState} = H;
const quantity = new Intl.NumberFormat('pt-BR', {maximumFractionDigits: 6});

export function TeamAgenda({sheet, referenceDate}) {
  const tasks = sheet.tasks;
  const dates = agendaDates(tasks);
  const teams = agendaTeams(tasks);
  const fallback = dates.includes(referenceDate) ? referenceDate : dates[0] || referenceDate || '';
  const [selectedDate, setSelectedDate] = useState('');
  const [team, setTeam] = useState('');
  const date = selectedDate || fallback;
  const rows = teamAgendaRows(tasks, date, team);
  const conflicts = rows.filter(row => row.conflict).length;
  const unknown = rows.filter(row => !row.start).length;

  return <details className="pcp-map-agenda">
    <summary>Agenda por equipe</summary>
    <div className="pcp-map-header">
      <label className="pcp-field"><span>Data da agenda</span>
        <input type="date" value={date} onChange={event => setSelectedDate(event.target.value)}/>
      </label>
      <label className="pcp-field"><span>Equipe</span>
        <select value={team} onChange={event => setTeam(event.target.value)}>
          <option value="">Todas as equipes</option>
          {teams.map(name => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
    </div>
    <p role="status">{rows.length} atividades · {conflicts} com sobreposição · {unknown} sem horário exato</p>
    {rows.length ? <div style={{overflowX: 'auto'}}>
      <table aria-label="Atividades por equipe e horário" style={{width: '100%', textAlign: 'left'}}>
        <thead><tr>{['Equipe','Horário','Atividade','Local','Meta','Situação'].map(label =>
          <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.key} className={row.conflict ? 'resource-warning' : undefined}>
          <td>{row.team}</td>
          <td>{row.start ? row.start + '–' + row.end : 'A conferir'}</td>
          <td>{row.activity}</td>
          <td>{row.location}</td>
          <td>{Number.isFinite(row.target) ? quantity.format(row.target) + ' ' + row.unit : ''}</td>
          <td>{row.conflict ? 'Sobreposição' : !row.start ? 'Horário a conferir' :
            row.team === 'Equipe a definir' ? 'Equipe a conferir' : 'Sem conflito identificado'}</td>
        </tr>)}</tbody>
      </table>
    </div> : <p>Sem atividades para o filtro selecionado.</p>}
  </details>;
}
