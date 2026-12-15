const round=n=>Math.round(n*100)/100;
function minutes(text){
 if(typeof text!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(text))throw Error('Informe os horários de início e fim da jornada.');
 return Number(text.slice(0,2))*60+Number(text.slice(3));
}
export function normalizeJourney(input){
 const {start,end}=input,from=minutes(start),to=minutes(end),night=to<from;
 const duration=to-from+(night?1440:0),breakMinutes=Number(input.breakMinutes??0);
 if(!duration||!Number.isInteger(breakMinutes)||breakMinutes<0||breakMinutes>=duration)throw Error('A jornada deve durar mais que o intervalo e ter início e fim diferentes.');
 const net=round((duration-breakMinutes)/60);
 const hours=input.productive==null||input.productive===''?net:round(Number(input.productive));
 if(!Number.isFinite(hours)||hours<=0||hours>net)throw Error('Horas produtivas devem ser positivas e caber na jornada após os intervalos.');
 return {label:String(input.label||'Personalizada').trim(),start,end,breakMinutes,productive:input.productive??'',hours,presence:round(duration/60),night};
}
export function journeyFor(task,date){
 if(!task)return null;
 const byDay=task.planningJourneyByDay?JSON.parse(task.planningJourneyByDay):{};
 if(date&&Object.hasOwn(byDay,date))return byDay[date];
 return task.planningJourney?JSON.parse(task.planningJourney):null;
}
export function journeyLabel(task,date){
 const value=journeyFor(task,date);
 return value?value.start+'–'+value.end+(value.night?' (+1)':''):'';
}
export function periodRange(date,shift,journey){
 const midnight=Date.parse(date+'T00:00:00Z')/60000;
 return journey?[midnight+minutes(journey.start),midnight+minutes(journey.end)+(journey.night?1440:0)]:
 [midnight+(shift==='PM'?720:0),midnight+(shift==='AM'?720:1440)];
}
export function rangesOverlap(a,b){return a[0]<b[1]&&b[0]<a[1];}
export function projectJourneys(project){
 return project?.planningJourneys?JSON.parse(project.planningJourneys):{items:[],defaultId:''};
}
export function cleanJourneys(config){
 const names=new Set();
 const items=config.items.map(item=>{
  const name=item.label.trim().toLocaleLowerCase('pt-BR');
  if(!name||names.has(name))throw Error('Informe nomes diferentes para as jornadas do projeto.');
  names.add(name);
  return {...normalizeJourney(item),id:item.id};
 });
 return {items,defaultId:config.defaultId||''};
}
export function resolvedJourneys(form,slots,calendar){
 const standard=form.journey?normalizeJourney(form.journey):null;
 const byDay={};
 for(const [date,value] of Object.entries(form.journeys||{})){
  if(calendar[date])byDay[slots[date]||date]=value?normalizeJourney(value):null;
 }
 return {standard,byDay};
}
export function assignJourneys(task,settings,locked){
 const {standard,byDay}=settings,overrides={...byDay};
 for(const date of task.activeDays){
  if(locked(date)){
   overrides[date]=journeyFor(task,date);
   continue;
  }
  const value=Object.hasOwn(byDay,date)?byDay[date]:standard;
  if(value)(task.teamBookings||={})[date]={shift:'FULL',hours:value.hours};
 }
 if(standard)task.planningJourney=JSON.stringify(standard);
 else delete task.planningJourney;
 if(Object.keys(overrides).length)task.planningJourneyByDay=JSON.stringify(overrides);
 else delete task.planningJourneyByDay;
}
export function activityJourneyFields(root,slots){
 const journey=journeyFor(root),stored=JSON.parse(root?.planningJourneyByDay||'{}');
 const dates=new Map(Object.entries(slots||{}).map(([requested,effective])=>[effective,requested]));
 const journeys=Object.fromEntries(Object.entries(stored).map(([date,value])=>[dates.get(date)||date,value]));
 return {journey,journeys};
}
