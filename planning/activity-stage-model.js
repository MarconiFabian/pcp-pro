import {pcpAdd, pcpAllowed, pcpDate, pcpDays, pcpRange, pcpRemaining, pcpRound} from './model.js';
import {laborRecord} from './labor-model.js';
import {captureDayTargets} from './day-target.js';

export const executionStages = members => members.filter(task => !task.servicePhase || task.servicePhase === 'EXECUTION');

export function executionCalendar(tasks) {
  const calendar = {};
  for (const task of tasks) {
    for (const date of [...Object.keys(task.dailyPlan || {}),...Object.keys(task.dailyExec || {})]) {
      calendar[date] ??= task.teamBookings?.[date]?.shift || task.planningShift || 'FULL';
    }
  }
  return Object.fromEntries(Object.entries(calendar).sort(([left],[right]) => left.localeCompare(right)));
}

export function executionStageSnapshot(root, tasks) {
  const current = executionCalendar(tasks);
  const previous = JSON.parse(root?.planningStageCalendar || 'null');
  if (previous?.applied === JSON.stringify(current)) return previous;
  return {requested:current, slots:Object.fromEntries(Object.keys(current).map(date=>[date,date]))};
}

export function activityStageDates(sheet, stage, fallback) {
  const count = Number(stage.days);
  if (!count) return [];
  if (stage.selected?.length === count && stage.selected[0] === stage.start) return stage.selected;
  const start = stage.start || fallback;
  return pcpDays(sheet,start,count,{workCalendar:{includedDays:[start]}});
}

function scaffoldDates(sheet, stage) {
  if (!pcpDate(stage.start) || !pcpDate(stage.end) || stage.end < stage.start) {
    throw Error('Confira o início e o fim da etapa do andaime.');
  }
  return pcpRange(sheet,stage.start,stage.end,{workCalendar:{includedDays:[stage.start,stage.end]}});
}

export function resolveStageCalendar(sheet, execution, calendarTask, requested, phaseDates, phases, scaffolds, previousSlots = {}) {
  const reserved = new Set();
  for (const [kind, phase] of [['prep','PREPARATION'],['fab','FABRICATION']]) {
    if (!phases[kind].together) for (const date of phaseDates[phase]) reserved.add(date);
  }
  for (const item of scaffolds || []) {
    for (const stage of [item.mount,item.dismantle]) {
      if (stage?.together === false) for (const date of scaffoldDates(sheet,stage)) reserved.add(date);
    }
  }
  const dates = new Set(execution.flatMap(task => [
    ...Object.keys(task.dailyExec || {}),
    ...(sheet.planningLabor || []).filter(row => row.groupId === (task.serviceGroupId || 'task:'+task.id)).map(row => row.date)
  ]));
  const current = executionCalendar(execution);
  const resolved = Object.fromEntries([...dates].map(date => [date, current[date] || requested[date] || 'FULL']));
  const slots = {};
  let shifted = 0;
  const available = date => !calendarTask?.workCalendar?.excludedDays?.includes(date) &&
    (pcpAllowed(sheet,calendarTask || {},date) || Object.hasOwn(requested,date));
  function next(date) {
    for (let i=0; i<10000; i++) {
      date = pcpAdd(date);
      if (available(date)) return date;
    }
    throw Error('Não encontrei um próximo dia útil para a execução.');
  }
  for (const [source,shift] of Object.entries(requested).sort(([left],[right]) => left.localeCompare(right))) {
    if (dates.has(source)) {
      const prior = previousSlots[source] || source;
      const pending = execution.some(task => pcpRemaining(task)>.009 &&
        (task.dailyPlan?.[prior] || 0) > (task.dailyExec?.[prior] || 0) + .009 &&
        !laborRecord(sheet,task,prior));
      if (!pending || (!reserved.has(source) && prior === source)) {
        slots[source]=source;
        continue;
      }
    }
    let day = source;
    for (let i=0; i<shifted; i++) day = next(day);
    for (let i=0; reserved.has(day) || dates.has(day) || Object.hasOwn(resolved,day); i++) {
      if (i>=10000) throw Error('Não encontrei um dia livre após as etapas.');
      day = next(day);
      shifted++;
    }
    resolved[day] = shift;
    slots[source] = day;
  }
  const calendar = Object.fromEntries(Object.entries(resolved).sort(([left],[right]) => left.localeCompare(right)));
  return {calendar,slots};
}

export function moveStageBalances(sheet, task, previous, next) {
  if (pcpRemaining(task)<.01) return;
  const moves = Object.entries(next).flatMap(([request,to]) => {
    const from = previous[request];
    if (!from || from === to || !Object.hasOwn(task.dailyPlan,from) || laborRecord(sheet,task,from)) return [];
    return [{from,to,quantity:pcpRound(Math.max(0,task.dailyPlan[from]-(task.dailyExec[from] || 0)))}];
  });
  if (!moves.length) return;
  captureDayTargets(task);
  const crew = JSON.parse(task.planningCrewByDay || '{}'), rates = JSON.parse(task.planningRateByDay || '{}');
  for (const move of moves) {
    move.booking = task.teamBookings?.[move.from];
    move.crew = crew[move.from];
    move.rate = rates[move.from];
    if (Object.hasOwn(task.dailyExec,move.from)) task.dailyPlan[move.from]=task.dailyExec[move.from];
    else {
      delete task.dailyPlan[move.from];
      if (!task.dailyResources?.[move.from]?.length && task.teamBookings) delete task.teamBookings[move.from];
      delete crew[move.from];
      delete rates[move.from];
    }
  }
  for (const {to,quantity,booking,crew:dayCrew,rate} of moves) {
    task.dailyPlan[to]=pcpRound((task.dailyPlan[to] || 0)+quantity);
    if (booking) (task.teamBookings ||= {})[to]=booking;
    if (dayCrew) crew[to]=dayCrew;
    if (rate) rates[to]=rate;
  }
  if (task.planningCrewByDay) task.planningCrewByDay=JSON.stringify(crew);
  if (task.planningRateByDay) task.planningRateByDay=JSON.stringify(rates);
  task.dailyPlan=Object.fromEntries(Object.entries(task.dailyPlan).sort(([a],[b])=>a.localeCompare(b)));
  task.activeDays=[...new Set([
    ...Object.keys(task.dailyPlan), ...Object.keys(task.dailyExec), ...Object.keys(task.dailyResources || {}),
    ...Object.keys(task.dailyProblems || {}), ...Object.keys(task.teamBookings || {})
  ])].sort();
  task.reprogrammedDays=[...new Set([...(task.reprogrammedDays || []),...moves.filter(move=>move.quantity>0).map(move=>move.to)])];
}

