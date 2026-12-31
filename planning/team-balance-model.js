import {journeyFor, normalizeJourney} from './journey-model.js';
import {cleanCrew} from './labor-model.js';

const parse = text => { try { return JSON.parse(text || '{}'); } catch { return {}; } };
const hour = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const clock = text => Number(text.slice(0,2))*60+Number(text.slice(3));
const safeDate = day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day));
const field = (task,key) => task.standardFields?.[key] || '';
const norm = value => (value||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
const teamName = task => (task.responsavel||'').trim().replace(/\s+/g,' ') || 'Equipe a definir';

function importedWindow(range) {
  if (!Array.isArray(range) || range.length!==2 || !range.every(value => typeof value==='string' && hour.test(value)) || range[1]<=range[0]) return null;
  const [start,end]=range;
  const breakMinutes=Math.max(0,Math.min(780,clock(end))-Math.max(720,clock(start)));
  try { return normalizeJourney({label:'Janela da programação',start,end,breakMinutes}); } catch { return null; }
}

export function enrichWeeklyImport(sheet, existingTeams=[]) {
  const isBalance=sheet.tasks.some(task=>field(task,23)&&field(task,25)&&field(task,28).startsWith('CWA-'));
  for (const task of sheet.tasks) {
    if (field(task,5)) task.planningSupervisor=field(task,5);
    if (field(task,33)) task.planningForeman=field(task,33);
    const linked=existingTeams.find(team=>norm(team.name)===norm(task.responsavel));
    if (linked) task.planningTeamId=linked.id;
    const roles=field(task,31).split('|').map(value=>value.trim()).filter(Boolean).map(value=>value.match(/^(\d+)\s*[×x]\s*(.+)$/u));
    if (roles.length && roles.every(Boolean)) {
      try { task.planningCrew=JSON.stringify(cleanCrew(roles.map(([,count,role])=>({role,count:Number(count),kind:'direct'})))); } catch { /* Preserve the source text for review. */ }
    }
    const index=Number(field(task,26).replace(',','.'));
    if (index>0 && Number.isFinite(index) && /^HH\//i.test(field(task,27))) {
      task.planningProductivity=1/index;
      task.planningProductivityBasis='total';
    }
    const meta=parse(field(task,32));
    const windows={};
    for (const day of task.activeDays) {
      const journey=importedWindow(meta?.[day]);
      if (!journey) continue;
      windows[day]=journey;
      (task.teamBookings||={})[day]={shift:'FULL',hours:journey.hours};
    }
    if (Object.keys(windows).length) {
      task.planningJourneyByDay=JSON.stringify(windows);
      task.planningHours=Math.max(...Object.values(windows).map(window=>window.hours));
    }
    if (field(task,23)&&field(task,25)&&field(task,28).startsWith('CWA-')) {
      const sum=Object.values(task.dailyPlan).reduce((a,b)=>a+b,0);
      const actual=Object.values(task.dailyExec||{}).reduce((a,b)=>a+b,0);
      task.plannedQty=task.baselineQty=Math.max(Number(sum.toFixed(6)),actual);
    }
  }
  if (isBalance) {
    const end=sheet.tasks.flatMap(t=>t.activeDays).sort().at(-1);
    sheet.name='Silicato — Balanceamento 500 kg — '+(end||'').split('-').reverse().join('/');
    sheet.includeWeekends=sheet.tasks.some(t=>t.activeDays.some(d=>[0,6].includes(new Date(d+'T00:00:00Z').getUTCDay())));
  }
  return isBalance;
}

export function balanceData(sheet) {
  const tasks=[];
  const seen=new Map(), days=new Set(), conflicts=new Set();
  for (const task of sheet?.tasks||[]) {
    const imported=parse(field(task,32));
    const team=teamName(task);
    const slots=[];
    for (const date of task.activeDays||[]) {
      if (!safeDate(date)) continue;
      let journey;
      try { journey=journeyFor(task,date); } catch { journey=null; }
      journey||=importedWindow(imported?.[date]);
      slots.push({date,journey});days.add(date);
      if (!journey || !hour.test(journey.start)||!hour.test(journey.end)||team==='Equipe a definir') continue;
      const start=Date.parse(date+'T00:00:00Z')/60000+clock(journey.start);
      const end=Date.parse(date+'T00:00:00Z')/60000+clock(journey.end)+(journey.night?1440:0);
      const id=task.serviceGroupId||task.id;
      const byTeam=seen.get(norm(team))||[];
      byTeam.push({start,end,date,id});
      seen.set(norm(team),byTeam);
    }
    slots.sort((a,b)=>a.date.localeCompare(b.date));
    if (!slots.length) continue;
    const hasLot=field(task,23)&&field(task,25)&&field(task,28).startsWith('CWA-');
    const crew=task.planningCrew ? parse(task.planningCrew) : [];
    tasks.push({
      id:task.id,title:task.serviceName||task.atividade, team, front:task.frente||'',place:task.localAtividade||'',
      lot:hasLot?field(task,23):'',cwa:hasLot?field(task,25):'', cwp:hasLot?field(task,24):'',
      slots,quantity:task.plannedQty,unit:task.unit, first:slots[0],last:slots.at(-1),
      rate:task.planningProductivity?1/task.planningProductivity:field(task,26),rateUnit:field(task,27)||('HH/'+task.unit),
      crew:Array.isArray(crew)&&crew.length?crew.map(r=>r.count+' × '+r.role).join(' · '):field(task,31),
      condition:task.localNotes||field(task,30), source:field(task,29),
    });
  }
  for (const group of seen.values()) {
    group.sort((a,b)=>a.start-b.start);
    for (const [i,first] of group.entries()) {
      for (let j=i+1;j<group.length&&group[j].start<first.end;j++) {
        if (first.id!==group[j].id) conflicts.add(group[j].date+'|'+first.id+'|'+group[j].id);
      }
    }
  }
  const dates=[...days].sort();
  return {tasks,dates,conflicts:conflicts.size};
}

export function chartDays(start,end,weekends=false) {
  const result=[];
  if (!safeDate(start)||!safeDate(end)||end<start) return result;
  const stop=Date.parse(end);
  for (let t=Date.parse(start);t<=stop&&result.length<370;t+=86400000) {
    const day=new Date(t);
    if (weekends||day.getUTCDay()%6!==0) result.push(day.toISOString().slice(0,10));
  }
  return result;
}

export function chartBars(tasks,days) {
  const dateIndex=new Map(days.map((day,index)=>[day,index]));
  const byTeam=new Map();
  const fraction=(hour,fallback)=>hour?Math.max(0,Math.min(1,(clock(hour)-420)/420)):fallback;
  for (const task of tasks) {
    const periods=[];
    if (task.context) {
      const start=dateIndex.get(task.first.date),end=dateIndex.get(task.last.date);
      if(start!==undefined&&end!==undefined) periods.push({start:start+fraction(task.first.journey?.start,0),end:end+fraction(task.last.journey?.end,1)});
    }
    for (const {date,journey} of task.slots||[]) {
      const i=dateIndex.get(date);
      if(i===undefined) continue;
      let start=i+fraction(journey?.start,0);
      let end=i+fraction(journey?.end,1);
      if (journey?.night || end<=start) { start=i; end=i+1; }
      const prior=periods.at(-1);
      if (prior && prior.lastIndex===i-1 && prior.end>=i-0.0001 && start===i) {
        prior.end=end;prior.lastIndex=i;
      } else periods.push({start,end,lastIndex:i});
    }
    const bars=byTeam.get(task.team)||[];
    bars.push(...periods.map((p,index)=>({...p,task,key:task.id+'|'+index})));
    if(periods.length) byTeam.set(task.team,bars);
  }
  return Array.from(byTeam,([team,bars])=>{
    const lanes=[];
    bars.sort((a,b)=>a.start-b.start||a.end-b.end);
    for(const bar of bars) {
      let lane=lanes.findIndex(end=>end<=bar.start+0.00001);
      if(lane<0) lane=lanes.length;
      lanes[lane]=bar.end;
      bar.lane=lane;
    }
    return {team,bars,lanes:lanes.length};
  }).sort((a,b)=>a.team.localeCompare(b.team,'pt-BR'));
}
