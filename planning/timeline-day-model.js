import {equipmentText} from './equipment-model.js';
export function linkedScaffoldCards(task, tasksById) {
  const links = task.scaffolding
    ? [{...task.scaffolding,kind:'mount'},...(task.scaffoldStages || [])]
    : task.scaffoldStages || [];
  const seen = new Set();
  return links.flatMap(link => {
    const linked = tasksById.get(link.taskId);
    if (!linked || seen.has(link.taskId) || linked.id === task.id) return [];
    seen.add(link.taskId);
    const dismantle = link.kind === 'dismantle';
    return [{
      task: linked,
      title: (dismantle ? 'Desmontagem de andaime' : 'Montagem de andaime') +
        (link.scaffoldName ? ' · ' + link.scaffoldName : ''),
      label: dismantle ? 'Desm. and.' : 'Mont. and.',
      type: dismantle ? 'DISMANTLE' : 'MOUNT'
    }];
  });
}

export function timelineDayCells(members, scaffolds, dateColumns, resourceNames, matchesAsset) {
  const cells = new Map();
  function cell(key) {
    if (!cells.has(key)) cells.set(key,{main:[],stages:[],resources:new Map()});
    return cells.get(key);
  }
  const entries = members.map(task => {
    const stage = task.servicePhase === 'PREPARATION' || task.servicePhase === 'FABRICATION';
    const title = task.servicePhase === 'PREPARATION' ? 'Preparação' : 'Fabricação';
    return stage ? {task,title,label:title==='Preparação'?'Prepar.':'Fabric.',type:task.servicePhase} : {task};
  }).concat(scaffolds);
  for (const {task,...stage} of entries) {
    const daysByColumn = new Map();
    if (stage.type || matchesAsset(task)) for (const date of task.activeDays) {
      const key = dateColumns.get(date);
      if (!key || !((task.dailyPlan[date] || 0)>.009 || Object.hasOwn(task.dailyExec,date))) continue;
      if (!daysByColumn.has(key)) daysByColumn.set(key,[]);
      daysByColumn.get(key).push(date);
    }
    for (const [key,days] of daysByColumn) {
      cell(key)[stage.type?'stages':'main'].push({task,...stage,days});
    }
    for (const [date,reservations] of Object.entries(task.dailyResources || {})) {
      const key = dateColumns.get(date);
      if (!key || !reservations.length) continue;
      const resources = cell(key).resources;
      for (const booking of reservations) {
        const {resId,shift}=booking,label=equipmentText(task,date,booking);
        const resourceKey = resId + '|' + (booking.start||task.planningJourney||task.planningJourneyByDay?label:shift);
        if (!resources.has(resourceKey)) resources.set(resourceKey,{resId,shift,label,name:resourceNames.get(resId)||'Recurso',byDate:new Map()});
        const resource = resources.get(resourceKey);
        resource.byDate.set(date,(resource.byDate.get(date)||0)+1);
      }
    }
  }
  const order = ['PREPARATION','FABRICATION','MOUNT','DISMANTLE'];
  for (const day of cells.values()) day.stages.sort((a,b)=>order.indexOf(a.type)-order.indexOf(b.type));
  return cells;
}
