import {normalizeJourney,journeyFor,periodRange,rangesOverlap} from './journey-model.js';

export function equipmentSlot(task,date,booking){
 const custom=booking.start||booking.end;
 const follow=booking.follow??(booking.shift==='FULL');
 const journey=custom?normalizeJourney(booking):follow?journeyFor(task,date):null;
 const team=task.teamBookings?.[date];
 const shift=follow?(team?.shift||task.planningShift||booking.shift):booking.shift;
 const hours=journey?.hours??(follow&&team?.hours!=null?team.hours:(task.planningHours||6)*(shift==='FULL'?1:.5));
 const label=journey?journey.start+'–'+journey.end+(journey.night?' (+1)':''):({AM:'Manhã',PM:'Tarde',FULL:'Integral'}[shift]);
 return {label,hours,range:periodRange(date,shift,journey),shift};
}
export function equipmentText(task,date,b){
 const {label,hours}=equipmentSlot(task,date,b);
 return label+' · '+hours.toLocaleString('pt-BR')+' h';
}
export function equipmentRequest(request,shift){
 const booking={resId:request.resId,shift,follow:!request.start&&!request.end};
 if(!booking.follow){
  normalizeJourney({start:request.start,end:request.end});
  Object.assign(booking,{start:request.start,end:request.end,shift:'FULL'});
 }
 return booking;
}
const adjacent=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*86400000).toISOString().slice(0,10);
function peak(users,window){
 const events=[];
 for(const {range} of users)if(rangesOverlap(range,window)){
  events.push([Math.max(range[0],window[0]),1],[Math.min(range[1],window[1]),-1]);
 }
 let count=0,max=0;
 for(const [,delta] of events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]))max=Math.max(max,count+=delta);
 return max;
}
export function equipmentUsage(sheet,id,date,shift='FULL',skip,pauseAt){
 const users=[],window=periodRange(date,shift),dates=[adjacent(date,-1),date];
 let hours=0;
 for(const task of sheet.tasks){
  if(task.id===skip)continue;
  for(const iso of dates){
   const pause=pauseAt?.(task,iso);
   const rows=task.dailyResources?.[iso]||(pause?.resourceMode==='KEEP'?pause.resources:[])||[];
   rows.forEach((booking,index)=>{
    if(booking.resId!==id)return;
    const slot=equipmentSlot(task,iso,booking);
    if(!rangesOverlap(slot.range,window))return;
    if(iso===date)hours+=slot.hours;
    users.push({...slot,iso,index,taskId:task.id,atividade:task.atividade,frente:task.frente});
   });
  }
 }
 const am=peak(users,periodRange(date,'AM')),pm=peak(users,periodRange(date,'PM'));
 return {users,am,pm,used:shift==='AM'?am:shift==='PM'?pm:Math.max(am,pm),hours:Math.round(hours*100)/100};
}
export function equipmentConflicts(sheet,pauseAt){
 const dates=new Set();
 for(const task of sheet.tasks){
  if(task.pause)dates.add(task.pause.start);
  for(const [date,rows] of Object.entries(task.dailyResources||{})){
   dates.add(date);
   if(rows.some(b=>equipmentSlot(task,date,b).range[1]>periodRange(date,'FULL')[1]))dates.add(adjacent(date,1));
  }
 }
 const conflicts=[];
 for(const res of sheet.resourcePool||[])for(const iso of [...dates].sort()){
  const {am,pm}=equipmentUsage(sheet,res.id,iso,'FULL',undefined,pauseAt);
  for(const [shift,used] of [['AM',am],['PM',pm]])if(used>res.qty)conflicts.push({res,iso,shift,used,excess:used-res.qty});
 }
 return conflicts;
}
