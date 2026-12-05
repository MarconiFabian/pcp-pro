export function dayTarget(task, date) {
  return JSON.parse(task.planningDayTargets || '{}')[date] ?? task.dailyPlan?.[date] ?? 0;
}

export function captureDayTargets(task, dates = Object.keys(task.dailyExec || {})) {
  const targets = JSON.parse(task.planningDayTargets || '{}');
  for (const date of dates) {
    targets[date] ??= task.dailyPlan?.[date] ?? 0;
  }
  if (Object.keys(targets).length) task.planningDayTargets = JSON.stringify(targets);
}
