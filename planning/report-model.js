import {pcpExecuted, pcpRound, pcpActivityPercent} from './model.js';
import {crewOf} from './labor-model.js';

export function progressMembers(tasks) {
  const assets = tasks.filter(task => task.planningAssetId);
  return assets.length ? assets : tasks;
}

function activityGroups(tasks) {
  const groups = new Map();
  for (const task of tasks) {
    const id = task.serviceGroupId ? 'group:' + task.serviceGroupId : 'task:' + task.id;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(task);
  }
  return [...groups.values()].map(progressMembers);
}

export function reportTotals({tasks}) {
  const groups = activityGroups(tasks);
  const progress = groups.map(group => pcpActivityPercent(group));
  const units = new Map();
  for (const task of groups.flat()) {
    const total = units.get(task.unit) || {unit: task.unit, planned: 0, executed: 0};
    total.planned += task.plannedQty;
    total.executed += pcpExecuted(task);
    units.set(task.unit, total);
  }
  return {
    activities: groups.length,
    completed: progress.filter(percent => percent >= 100).length,
    average: groups.length ? pcpRound(progress.reduce((sum, percent) => sum + percent, 0) / groups.length) : 0,
    units: [...units.values()].map(total => ({
      ...total, planned: pcpRound(total.planned), executed: pcpRound(total.executed)
    }))
  };
}

export function reportCurve({tasks}) {
  const groups = activityGroups(tasks);
  const progress = groups.map(group => group.map(task => ({
    task, planned: 0, executed: 0, weight: task.serviceWeight || 1
  })));
  const dates = [...new Set(groups.flat().flatMap(task => [
    ...Object.keys(task.baselinePlan || {}), ...Object.keys(task.dailyExec || {})
  ]))].sort();
  return dates.map(date => {
    let planned = 0;
    let executed = 0;
    for (const group of progress) {
      let plannedWeight = 0, actualWeight = 0, groupPlan = 0, groupActual = 0;
      for (const row of group) {
        const {task, weight} = row;
        row.planned += task.baselinePlan?.[date] || 0;
        row.executed += task.dailyExec?.[date] || 0;
        if (task.baselineQty > 0) {
          plannedWeight += weight;
          groupPlan += Math.min(1, row.planned / task.baselineQty) * weight;
        }
        if (task.plannedQty > 0 && (task.planningExecutionScheduled !== false || row.executed > 0)) {
          actualWeight += weight;
          groupActual += Math.min(1, pcpRound(row.executed) / task.plannedQty) * weight;
        }
      }
      planned += plannedWeight ? pcpRound(groupPlan / plannedWeight * 100) : 0;
      executed += actualWeight ? pcpRound(groupActual / actualWeight * 100) : 0;
    }
    return {date, planned: pcpRound(planned / groups.length), executed: pcpRound(executed / groups.length)};
  });
}

export function exportActivityFields(sheet, task) {
  const crew = crewOf(task, undefined, sheet);
  const legacy = task.standardFields || {};
  const current = task.planningCrew !== undefined || task.planningActivityModel;
  const rate = task.planningProductivity;
  return {
    supervisor: task.planningSupervisor ?? legacy[5] ?? '',
    foreman: task.planningForeman ?? legacy[6] ?? '',
    count: crew.length || current ? crew.reduce((sum, row) => sum + row.count, 0) || '' : legacy[8] || '',
    hours: task.planningHours ?? '',
    rate: rate > 0 ? 1 / rate : current ? '' : legacy[26] || '',
    crew: crew.length || current ? crew.map(row => row.count + ' ' + row.role).join(' · ') : legacy[31] || ''
  };
}
