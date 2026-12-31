import test from 'node:test';
import assert from 'node:assert/strict';
import {agendaDates, agendaTeams, teamAgendaRows} from '../planning/team-agenda.js';

const date = '2027-01-04';
const following = '2027-01-05';
const activity = (id, team, slot, day = date) => ({
  id, responsavel: team, atividade: 'Atividade ' + id,
  activeDays: [day], dailyPlan: {[day]: .5}, unit: 'un',
  standardFields: {'32': JSON.stringify({[day]: slot})}
});

test('only real overlap of the same team on the selected day is flagged', () => {
  const tasks = [
    activity(1, 'A', ['07:00','10:00']), activity(2, 'A', ['10:00','13:00']),
    activity(3, 'B', ['07:00','10:00']), activity(4, 'A', ['07:00','10:00'], following)
  ];
  assert.equal(teamAgendaRows(tasks, date).filter(row => row.conflict).length, 0);
  tasks.push(activity(5, 'A', ['08:00','09:00']));
  assert.deepEqual(teamAgendaRows(tasks, date, 'A').map(row => row.conflict), [true,true,false]);
  assert.deepEqual(agendaTeams(tasks), ['A','B']);
  assert.deepEqual(agendaDates(tasks), [date,following]);
});
test('missing and invalid time fields stay distinct from checked intervals', () => {
  const invalid = activity(2, 'A', ['12:00','08:00']);
  const missing = activity(3, 'A', null);
  assert(teamAgendaRows([invalid,missing],date).every(row => !row.start && !row.conflict));
});
test('asset rows in the same service group do not create a conflict with themselves', () => {
  const base = activity(1,'A',['07:00','10:00']);
  const tasks = [{...base,serviceGroupId:'group'}, {...base,id:2,serviceGroupId:'group'}];
  assert.equal(teamAgendaRows(tasks,date).length,1);
  assert.equal(teamAgendaRows(tasks,date)[0].conflict,false);
});
