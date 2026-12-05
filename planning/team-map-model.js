import {pcpDate} from './model.js';
import {pcpActivityShift, pcpNormalize} from './activity-model.js';

export const mapShifts = {FULL: 'Dia inteiro', AM: 'Manhã', PM: 'Tarde'};
export const mapSlot = (date, shift) => date + '|' + shift;
const overlaps = (first, second) => first === 'FULL' || second === 'FULL' || first === second;

export function addTeamMap(project, {name, image, width, height}) {
  name = name.trim();
  if (!name || name.length > 120) throw Error('Informe um nome para a planta de até 120 caracteres.');
  const maps = project.planningMaps || [];
  if (maps.some(map => pcpNormalize(map.name) === pcpNormalize(name))) {
    throw Error('Já existe uma planta com esse nome neste projeto.');
  }
  if (!/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(image) ||
      !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw Error('Selecione uma imagem válida para a planta.');
  }
  if (maps.reduce((size, map) => size + map.image.length, image.length) > 6_000_000) {
    throw Error('As imagens deste projeto excedem 6 MB. Use uma planta menor.');
  }
  const map = {id: crypto.randomUUID(), name, image, width, height, slots: {}};
  project.planningMaps = [...maps, map];
  return map;
}

export function saveTeamPositions(project, mapId, date, shift, positions, expected) {
  const map = project.planningMaps?.find(item => item.id === mapId);
  if (!map || !pcpDate(date) || !Object.hasOwn(mapShifts, shift)) {
    throw Error('Confira a planta, a data e o turno.');
  }
  const key = mapSlot(date, shift);
  if (expected !== undefined && JSON.stringify(map.slots[key] || []) !== expected) {
    throw Error('As posições salvas mudaram. Recarregue o mapa antes de editar novamente.');
  }
  const ids = new Set();
  for (const {teamId, name, x, y} of positions) {
    if (typeof teamId !== 'string' || !teamId || typeof name !== 'string' || !name ||
        !Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1 || ids.has(teamId)) {
      throw Error('Confira as equipes e suas posições.');
    }
    ids.add(teamId);
  }
  if (positions.length) map.slots[key] = structuredClone(positions);
  else delete map.slots[key];
}

export function teamMapConflicts(maps, mapId, date, shift, positions) {
  const ids = new Set(positions.map(position => position.teamId));
  return maps.flatMap(map => Object.entries(map.slots).flatMap(([key, other]) => {
    const [otherDate, otherShift] = key.split('|');
    if (otherDate !== date || !overlaps(shift, otherShift) || (map.id === mapId && shift === otherShift)) return [];
    return other.filter(position => ids.has(position.teamId)).flatMap(position => {
      const here = positions.find(item => item.teamId === position.teamId);
      if (map.id === mapId && Math.abs(here.x-position.x) < .002 && Math.abs(here.y-position.y) < .002) return [];
      return [{teamId: position.teamId, plant: map.name, shift: otherShift}];
    });
  }));
}

export function teamMapAgenda(sheets, team, date, shift) {
  const groups = new Map();
  for (const sheet of sheets) for (const task of sheet.tasks) {
    const sameTeam = task.planningTeamId ? task.planningTeamId === team.id :
      pcpNormalize(task.responsavel) === pcpNormalize(team.name) &&
      pcpNormalize(task.disciplina) === pcpNormalize(team.discipline);
    if (!sameTeam || !overlaps(shift, pcpActivityShift(task,date)) ||
        !(task.dailyPlan?.[date] > 0) && !Object.hasOwn(task.dailyExec || {},date)) continue;
    const key = sheet.id + '|' + (task.serviceGroupId || 'task:' + task.id);
    if (!groups.has(key)) groups.set(key, {
      name: task.serviceGroupName || task.atividade,
      place: [task.frente, task.localAtividade].filter(Boolean).join(' · '),
      supervisor: task.planningSupervisor || '', foreman: task.planningForeman || '',
      schedule: sheet.name
    });
  }
  return [...groups.values()];
}
