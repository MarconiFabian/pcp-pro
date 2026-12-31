const HOUR = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const byName = (a, b) => a.localeCompare(b, 'pt-BR');

function teamName(task) {
  return String(task.responsavel || '').trim().replace(/\s+/g, ' ') || 'Equipe a definir';
}

function exactWindow(task, date) {
  try {
    const metadata = JSON.parse(task.standardFields?.['32'] || '{}');
    const range = metadata?.[date];
    if (Array.isArray(range) && range.length === 2 && range.every(value =>
      typeof value === 'string' && HOUR.test(value)) && range[0] < range[1]) return range;
  } catch {
    // Older and manually entered activities may not carry an exact window.
  }
  return ['', ''];
}

export function agendaDates(tasks) {
  return [...new Set(tasks.flatMap(task => task.activeDays || []))].sort();
}

export function agendaTeams(tasks) {
  return [...new Set(tasks.map(teamName))].sort(byName);
}

export function teamAgendaRows(tasks, date, teamFilter = '') {
  const rows = [];
  const groups = new Set();
  for (const task of tasks) {
    const team = teamName(task);
    if ((teamFilter && team !== teamFilter) || !(task.activeDays || []).includes(date)) continue;
    const [start, end] = exactWindow(task, date);
    const id = String(task.serviceGroupId || task.id);
    const teamKey = team.toLocaleLowerCase('pt-BR');
    const key = JSON.stringify([id, teamKey, start, end]);
    const row = {
      key, team, teamKey, start, end, conflict: false,
      activity: task.serviceGroupName || task.atividade,
      target: task.dailyPlan?.[date],
      unit: task.unit || '',
      location: [task.frente, task.localAtividade].filter(Boolean).join(' · ')
    };
    if (groups.has(key)) continue;
    groups.add(key);
    rows.push(row);
  }
  rows.sort((a, b) => byName(a.teamKey, b.teamKey) ||
    (a.start || '99:99').localeCompare(b.start || '99:99') || byName(a.activity, b.activity));
  for (const [i, first] of rows.entries()) {
    if (!first.start || first.team === 'Equipe a definir') continue;
    for (let j = i + 1; j < rows.length; j++) {
      const next = rows[j];
      if (next.teamKey !== first.teamKey || !next.start || next.start >= first.end) break;
      if (first.start < next.end) first.conflict = next.conflict = true;
    }
  }
  return rows;
}
