import {periodRange,rangesOverlap} from './journey-model.js';import {pcpNormalize, pcpTeamName, pcpTeams} from './activity-model.js';
import {pcpDate} from './model.js';
import {peopleBookings, personKey, projectPeople, saveWorkforceTeam} from './workforce-model.js';

const roleKey = person => pcpNormalize(person.role);
export function leadershipRole(person) {
  const role = roleKey(person);
  if (/\bsupervisor(?:a|es|as)?\b/.test(role)) return 'supervisor';
  if (/\bencarregad[oa]s?\b/.test(role)) return 'foreman';
  return '';
}

export function prepareWorkforceBatch(sheet, schedules, config) {
  const {discipline, supervisorId, rows, date, until, shift, method, roles, includeAssigned} = config;
  if (!sheet.disciplines.includes(discipline) || !rows.length) throw Error('Escolha a disciplina e configure as equipes.');
  if (date && (!pcpDate(date) || !['AM','PM','FULL'].includes(shift))) throw Error('Confira a data e o turno de disponibilidade.');
  if (until && (!date || !pcpDate(until) || until < date)) throw Error('Confira o fim do período de disponibilidade.');
  const roster = projectPeople(sheet);
  const people = new Map(roster.map(person => [person.id, person]));
  const supervisor = people.get(supervisorId);
  if (!supervisor || leadershipRole(supervisor) !== 'supervisor') {
    throw Error('Selecione uma pessoa com função de supervisor na planilha de efetivo.');
  }
  const existing = pcpTeams(sheet).filter(team => pcpNormalize(team.discipline) === pcpNormalize(discipline));
  const numbers = new Set(), foremen = new Set();
  const teams = rows.map(row => {
    const current = row.teamId ? existing.find(team => team.id === row.teamId) : null;
    if (row.teamId && !current) throw Error('Uma equipe selecionada deixou de existir nesta disciplina.');
    const number = current?.number ?? Number(row.number);
    if (!Number.isInteger(number) || number < 1 || number > 10000 || numbers.has(number) ||
        existing.some(team => team.number === number && team.id !== current?.id)) {
      throw Error('Use números diferentes para as equipes novas ou selecione a equipe existente.');
    }
    numbers.add(number);
    const foreman = people.get(row.foremanId);
    if (!foreman || leadershipRole(foreman) !== 'foreman') {
      throw Error('Selecione uma pessoa com função de encarregado para cada equipe.');
    }
    if (foremen.has(foreman.id)) {
      throw Error('Selecione um encarregado diferente para cada equipe.');
    }
    foremen.add(foreman.id);
    const targets = Object.fromEntries(roles.map(role => [roleKey({role}), Number(row.targets?.[roleKey({role})] || 0)]));
    if (Object.values(targets).some(count => !Number.isInteger(count) || count < 0 || count > 10000)) {
      throw Error('Informe quantidades inteiras entre 0 e 10.000 por função.');
    }
    if (method === 'quota' && !Object.values(targets).some(count => count > 0)) {
      throw Error('Informe ao menos uma vaga por equipe ou use a divisão por igual.');
    }
    return {id: row.id, teamId: current?.id, number, name: pcpTeamName(number,discipline), foreman, targets, fixedIds: row.fixedIds || []};
  });
  const targetTeams = new Set(teams.map(team => team.teamId).filter(Boolean));
  const assigned = new Set((sheet.planningTeams || []).filter(team => !targetTeams.has(team.id))
    .flatMap(team => JSON.parse(team.memberIds || '[]')));
  const bookings = date ? peopleBookings(schedules).filter(booking =>
    [booking.date,new Date((Math.floor(booking.range[0]/1440)+1)*86400000).toISOString().slice(0,10)].some(day=>day>=date&&day<=(until||date)&&rangesOverlap(booking.range,periodRange(day,shift)))
  ) : [];
  const booked = new Set(bookings.map(booking => personKey(booking.person.registration)));
  const warnings = [supervisor,...teams.map(team => team.foreman)].filter(person => booked.has(personKey(person.registration)))
    .map(person => person.name + ' já consta na programação desse turno. Revise a liderança.');
  const allowedRoles = new Set(roles.map(role => roleKey({role})));
  const usedRegistrations = new Set();
  const pool = roster.filter(person => {
    const registration = personKey(person.registration);
    if (person.id === supervisorId || foremen.has(person.id) || leadershipRole(person) ||
        (!includeAssigned && assigned.has(person.id)) || booked.has(registration) ||
        (usedRegistrations.has(registration))) return false;
    usedRegistrations.add(registration);
    return !allowedRoles.size || allowedRoles.has(roleKey(person));
  }).sort((a,b) => a.name.localeCompare(b.name,'pt-BR') || a.registration.localeCompare(b.registration,'pt-BR'));
  const eligible = new Map(pool.map(person => [person.id,person]));
  const fixed = new Set();
  for (const team of teams) {
    const counts = new Map();
    for (const id of team.fixedIds) {
      const person = eligible.get(id);
      if (!person || fixed.has(id)) throw Error('Revise os integrantes fixos. Cada pessoa precisa estar disponível nas funções selecionadas e em uma só equipe.');
      fixed.add(id);
      const role = roleKey(person);
      const count = (counts.get(role) || 0) + 1;
      if (method === 'quota' && count > (team.targets[role] || 0)) {
        throw Error(`${team.name}: ajuste as vagas de ${person.role} para incluir os integrantes fixos.`);
      }
      counts.set(role,count);
    }
  }
  return {teams, supervisor, pool, warnings, discipline, method};
}

export function generateWorkforceBatch(batch) {
  const teamSizes = batch.teams.map(team => team.fixedIds.length);
  const counts = batch.teams.map(() => new Map());
  const assignment = {};
  const people = new Map(batch.pool.map(person => [person.id,person]));
  for (const [index,team] of batch.teams.entries()) for (const id of team.fixedIds) {
    assignment[id] = team.id;
    const role = roleKey(people.get(id));
    counts[index].set(role, (counts[index].get(role) || 0) + 1);
  }
  for (const person of batch.pool) {
    if (Object.hasOwn(assignment,person.id)) continue;
    const role = roleKey(person);
    let best = -1;
    for (const [index, team] of batch.teams.entries()) {
      const count = counts[index].get(role) || 0;
      if (batch.method === 'quota' && count >= (team.targets[role] || 0)) continue;
      if (best < 0 || count < (counts[best].get(role) || 0) ||
          (count === (counts[best].get(role) || 0) && teamSizes[index] < teamSizes[best])) best = index;
    }
    if (best < 0) continue;
    assignment[person.id] = batch.teams[best].id;
    counts[best].set(role, (counts[best].get(role) || 0) + 1);
    teamSizes[best]++;
  }
  return assignment;
}

export function summarizeWorkforceBatch(batch, assignment) {
  const teams = batch.teams.map(team => ({...team, members: []}));
  const byId = new Map(teams.map(team => [team.id, team]));
  const unassigned = [];
  for (const person of batch.pool) {
    const team = byId.get(assignment[person.id]);
    if (team) team.members.push(person);
    else unassigned.push(person);
  }
  for (const team of teams) {
    const counts = new Map();
    for (const person of team.members) {
      const key = roleKey(person);
      const count = counts.get(key) || {role:person.role, count:0};
      counts.set(key, {...count,count:count.count+1});
    }
    team.counts = [...counts.values()];
    team.vacancies = batch.method === 'quota'
      ? Object.entries(team.targets).map(([key,count]) => ({key,count:Math.max(0,count-(counts.get(key)?.count || 0))})).filter(row => row.count)
      : [];
  }
  return {teams, unassigned};
}

export function saveWorkforceBatch(sheet, batch, assignment) {
  const staged = {...sheet};
  for (const team of summarizeWorkforceBatch(batch,assignment).teams) {
    saveWorkforceTeam(staged,{
      id: team.teamId, discipline: batch.discipline, number: team.number,
      supervisor: batch.supervisor.name, supervisorId: batch.supervisor.id,
      foreman: team.foreman.name, foremanId: team.foreman.id,
      memberIds: team.members.map(person => person.id)
    },{allowEmpty:true});
  }
  sheet.planningTeams = staged.planningTeams;
}
