import {pcpRound,pcpToday,pcpDate,pcpAdd,pcpAllowed} from './model.js';
import {journeyFor} from './journey-model.js';
import {crewOf,crewHH,cleanCrew,groupMembers,dayLocked,dayHours,workHours,plannedProductivity} from './labor-model.js';
import {captureDayTargets} from './day-target.js';
export function rateValue(value,unitMode='perHH'){const n=Number(value);if(!Number.isFinite(n)||n<=0)throw Error('Informe um índice previsto maior que zero.');return unitMode==='hhPerUnit'?1/n:n;}
const futureShare=(sheet,t)=>{const tasks=groupMembers(sheet,t).filter(x=>!x.servicePhase||x.servicePhase==='EXECUTION');return t.planningLaborShare??(tasks.length===1?100:0);};
export function displayedRate(rate,unitMode){
  if(!Number.isFinite(rate)||rate<=0)return '';
  return unitMode==='hhPerUnit'?1/rate:rate;
}

// Build from canonical units every time the user changes assets.
export function productivityForm(sheet,task,date='',rateMode='perHH'){
  const point=date?JSON.parse(task.planningRateByDay||'{}')[date]:null;
  const basis=point?.basis??task.planningProductivityBasis??'total';
  const share=point?.share??futureShare(sheet,task);
  const rate=point?.rate||task.planningProductivity||plannedProductivity(sheet,task,{date})?.rate;
  const crew=crewOf(task,date,sheet);
  const adjustable=Object.keys(task.dailyPlan).filter(d=>!dayLocked(sheet,task,d)).sort();
  const usable=rate&&share&&crewHH(crew,1,basis)>0;
  return {
    mode:date?'dayQuantity':usable?'keepRate':'keepDates',
    from:date||adjustable[0]||pcpToday(),date,
    hours:date?(journeyFor(task,date)?.hours??dayHours(task,date)):task.planningHours??6,
    crew,rate:displayedRate(rate,rateMode),rateMode,share:share||'',basis,
    days:adjustable.length||1,quantity:date?task.dailyPlan[date]??0:'',
    settlement:'keepDates'
  };
}

function weightedPlan(amount,days,hoursFor,whole){
  const scale=whole?1:100,total=Math.round(amount*scale);
  const weights=days.map(hoursFor),sum=weights.reduce((n,h)=>n+h,0);
  if(!sum&&amount>0)throw Error('Informe horas produtivas no período escolhido.');
  const shares=weights.map(h=>sum?h/sum*total:0),ticks=shares.map(Math.floor);
  const remaining=total-ticks.reduce((n,x)=>n+x,0);
  const order=shares.map((v,i)=>({i,fraction:v-ticks[i]})).sort((a,b)=>b.fraction-a.fraction||a.i-b.i);
  for(let i=0;i<remaining;i++)ticks[order[i].i]++;
  return Object.fromEntries(days.map((date,i)=>[date,ticks[i]/scale]));
}
function setPlan(t,plan){t.dailyPlan=plan;t.activeDays=[...new Set([...Object.keys(plan),...Object.keys(t.dailyExec||{}),...Object.keys(t.dailyResources||{}),...Object.keys(t.dailyProblems||{})])].sort();t.planningExecutionScheduled=Object.values(plan).some(q=>q>0);}
export function recalculateProductivity(sheet,id,options){
 const t=sheet.tasks.find(x=>x.id===id);if(!t)throw Error('Atividade não encontrada.');const from=options.from;if(!pcpDate(from))throw Error('Informe o início do recálculo.');
 const before={end:t.activeDays.filter(d=>(t.dailyPlan[d]||0)>0).at(-1)||'',plan:structuredClone(t.dailyPlan)},members=groupMembers(sheet,t),crew=options.crew===undefined?crewOf(t,options.date,sheet):cleanCrew(options.crew),hours=workHours(options.hours,t.planningHours??6),share=Number(options.share??futureShare(sheet,t)),basis=options.basis==='direct'?'direct':'total';
 if(!Number.isFinite(share)||share<0||share>100)throw Error('Informe o percentual de HH da equipe destinado a este ativo (0 a 100).');
 const otherAssets = members.filter(asset => asset.id !== t.id && (!asset.servicePhase || asset.servicePhase === 'EXECUTION'));
 const pointRates = JSON.parse(t.planningRateByDay || '{}');
 const otherRates = new Map(otherAssets.map(asset => [asset, JSON.parse(asset.planningRateByDay || '{}')]));
 const effectiveShare = (asset, date) => otherRates.get(asset)[date]?.share ?? futureShare(sheet, asset);

 const scheduledRate=plannedProductivity(sheet,t)?.rate;
 const usesRate=['keepRate','dayRate','estimateCrew'].includes(options.mode);
 const rate=usesRate&&options.rate!==undefined?rateValue(options.rate,options.rateMode):t.planningProductivity||scheduledRate;
 const held={};for(const [d,q] of Object.entries(t.dailyPlan)){if(d<from&&!Object.hasOwn(t.dailyExec||{},d))held[d]=q;else if(dayLocked(sheet,t,d))held[d]=Object.hasOwn(t.dailyExec||{},d)?t.dailyExec[d]:q;}
 for(const [d,q] of Object.entries(t.dailyExec||{}))held[d]=q;
 const left=pcpRound(Math.max(0,t.plannedQty-Object.entries(held).reduce((n,[d,q])=>n+Math.max(q,t.dailyExec?.[d]||0),0))),scale=t.planningAssetWhole?1:100;
 if(t.planningAssetWhole&&!Number.isInteger(left))throw Error('O saldo do ativo indivisível precisa ser inteiro.');
 const shiftFor=(task,d)=>task.teamBookings?.[d]?.shift||task.planningShift||'FULL';
 function hoursFor(d,task=t){
   const custom=journeyFor(task,d);
   if(custom)return custom.hours;
   if(options.date)return d===options.date?hours:dayHours(task,d);
   return pcpRound(hours*(shiftFor(task,d)==='FULL'?1:.5));
 }
 const allocation=d=>options.date===d?share:pointRates[d]?.share??(options.date?futureShare(sheet,t):share);
 const hhFor=d=>{
   const otherDay=options.date&&d!==options.date;
   const rows=otherDay?crewOf(t,d,sheet):crew;
   const classification=otherDay?(pointRates[d]?.basis??t.planningProductivityBasis??'total'):basis;
   return rows.length?crewHH(rows,hoursFor(d),classification)*allocation(d)/100:0;
 };
 let plan={...held},required=null,usedDays=[],warnings=[];
 const dates=(count)=>{if(!Number.isInteger(count)||count<1||count>10000)throw Error('Informe uma duração entre 1 e 10.000 dias de trabalho.');const result=[];for(let d=from,i=0;result.length<count&&i<20000;i++,d=pcpAdd(d))if(pcpAllowed(sheet,t,d)&&!dayLocked(sheet,t,d))result.push(d);if(result.length<count)throw Error('O calendário não possui dias suficientes para esta duração.');return result;};
 function spread(amount,days){if(amount>.009&&!days.length)throw Error('Não há dias livres para distribuir o saldo. Marque mais dias ou ajuste o prazo.');return weightedPlan(amount,days,d=>hoursFor(d),!!t.planningAssetWhole);}
 if(options.mode==='estimateCrew'){
   if(!rate||share<=0)throw Error('Informe um índice e uma parcela de HH maior que zero para estimar o efetivo.');
   const schedule=dates(Number(options.days));
   const productiveHours=schedule.reduce((sum,d)=>sum+hoursFor(d),0);
   if(!productiveHours)throw Error('Confira as horas produtivas da jornada.');
   const personCapacity=productiveHours*share/100*rate;
   const requiredPeople=Math.ceil(left/personCapacity-1e-10)||0;
   const availablePeople=crew.filter(r=>basis==='total'||r.kind!=='support').reduce((sum,r)=>sum+r.count,0);
   return {
     estimate:true,requiredPeople,availablePeople,remaining:left,rate,
     before,after:{end:schedule.at(-1)},plannedHH:pcpRound(left/rate),
     productiveHours,days:schedule.length,
     warnings:['Estimativa com índice e parcela constantes. Confira a formação antes de alterar a programação.']
   };
 }
 function byRate(amount,start,exclude=new Set()){
  if(amount<=0)return {};
  const runRate=options.date?t.planningProductivity||scheduledRate:rate;if(!runRate||(!options.date&&(!crew.length||!share||!crewHH(crew,1,basis))))throw Error('Para calcular o prazo pelo índice, informe efetivo, horas, índice e parcela de HH do ativo. Sem equipe, use duração ou distribuição por datas.');
  const target=Math.round(amount*scale);let assigned=0,budget=0,out={},generated=0;for(let d=start,i=0;assigned<target&&i<20000;i++,d=pcpAdd(d)){if(exclude.has(d)||!pcpAllowed(sheet,t,d)||dayLocked(sheet,t,d))continue;if(generated++>=10000)break;budget+=(pointRates[d]?.rate ?? runRate)*hhFor(d)*scale;const ticks=Math.min(target-assigned,Math.max(0,Math.floor(budget+1e-7)-assigned));out[d]=ticks/scale;assigned+=ticks;}if(assigned<target)throw Error('O prazo calculado excede o calendário suportado. Confira o índice e o efetivo.');return out;
 }
 if(options.date){const date=options.date;if(!pcpDate(date)||date!==from)throw Error('Confira a data do ajuste pontual.');if(dayLocked(sheet,t,date))throw Error('Este dia já possui execução ou horas confirmadas. Preserve-o e ajuste os dias ainda não apontados.');if(options.mode!=='dayQuantity'&&(!crew.length||share<=0||crewHH(crew,hours,basis)<=0))throw Error('Informe o efetivo e o rateio de HH para calcular a quantidade pelo índice.');let quantity=options.mode==='dayQuantity'?Number(options.quantity):rate?rate*hhFor(date):NaN;if(!Number.isFinite(quantity)||quantity<0)throw Error('Informe a quantidade ou um índice com efetivo e HH para este dia.');quantity=(t.planningAssetWhole&&options.mode!=='dayQuantity'?Math.floor(quantity*scale):Math.round(quantity*scale))/scale;if(t.planningAssetWhole&&options.mode==='dayQuantity'&&!Number.isInteger(Number(options.quantity)))throw Error('Informe quantidade inteira para este ativo.');if(options.mode==='dayRate')quantity=Math.min(quantity,left);if(quantity>left+.009)throw Error('A meta deste dia supera o saldo restante da atividade.');plan[date]=quantity;if(options.mode==='dayQuantity'&&hhFor(date)>0)required=quantity/hhFor(date);const remaining=pcpRound(left-quantity);if(options.settlement==='keepRate')Object.assign(plan,byRate(remaining,pcpAdd(date)));else{const days=Object.keys(t.dailyPlan).filter(d=>d>date&&!dayLocked(sheet,t,d)).sort();Object.assign(plan,spread(remaining,days));}usedDays=Object.keys(plan).filter(d=>d>=date&&!dayLocked(sheet,t,d));
 }else if(options.mode==='keepRate'){Object.assign(plan,byRate(left,from));usedDays=Object.keys(plan).filter(d=>d>=from&&!dayLocked(sheet,t,d));}
 else {usedDays=options.mode==='duration'?dates(Number(options.days)):Object.keys(t.dailyPlan).filter(d=>d>=from&&!dayLocked(sheet,t,d)).sort();Object.assign(plan,spread(left,usedDays));const hh=usedDays.reduce((n,d)=>n+hhFor(d),0);required=hh>0?left/hh:null;}
 if(usedDays.some(d=>journeyFor(t,d)))warnings.push('A jornada personalizada prevalece nas datas configuradas. Para alterar os horários, use o calendário da atividade.');
 const affectedDates = usedDays;
 for (const date of affectedDates) {
   if (!(plan[date] > 0)) continue;
   const portion = allocation(date);
   const total = otherAssets.reduce((sum, asset) =>
     sum + (asset.dailyPlan?.[date] > 0 ? effectiveShare(asset, date) : 0), portion);
   if (total > 100.009) throw Error('A soma das parcelas de HH dos ativos supera 100% da equipe em ' + date + '.');
 }
 captureDayTargets(t);
 if(!options.date){t.planningLaborShare=share;t.planningProductivityBasis=basis;if(usesRate&&rate)t.planningProductivity=rate;}if(!options.date&&required===null)delete t.planningRequiredProductivity;if(required!==null){if(!options.date)t.planningRequiredProductivity=required;warnings.push('O índice necessário é uma meta exigida pelas datas, não uma garantia de capacidade.');}
 if(options.date){for(const m of members){const overrides=JSON.parse(m.planningCrewByDay||'{}');overrides[options.date]=crew;m.planningCrewByDay=JSON.stringify(overrides);m.teamBookings||={};m.teamBookings[options.date]={shift:shiftFor(m,options.date),hours:hoursFor(options.date,m)};}const rates=JSON.parse(t.planningRateByDay||'{}');rates[options.date]={...(options.mode==='dayRate'?{rate}:{}),required,share,basis};t.planningRateByDay=JSON.stringify(rates);}
 else for(const m of members){const overrides=JSON.parse(m.planningCrewByDay||'{}');for(const d of m.activeDays)if((d<from||dayLocked(sheet,m,d))&&!overrides[d])overrides[d]=crewOf(m,d,sheet);m.planningHours=hours;m.planningCrew=JSON.stringify(crew);for(const d of new Set([...m.activeDays,...usedDays]))if(d>=from&&!dayLocked(sheet,m,d)){delete overrides[d];const shift=m.teamBookings?.[d]?.shift||m.planningShift||'FULL';m.teamBookings||={};m.teamBookings[d]={shift,hours:hoursFor(d,m)};}m.planningCrewByDay=JSON.stringify(overrides);}
 if(Object.keys(t.dailyResources||{}).some(d=>!Object.hasOwn(plan,d)&&!dayLocked(sheet,t,d)))warnings.push('Há reservas de apoio fora das novas datas. Elas foram preservadas; revise os equipamentos.');
 setPlan(t,plan);const after={end:Object.keys(plan).filter(d=>plan[d]>0).sort().at(-1)||'',plan:structuredClone(plan)};return {before,after,remaining:left,required,rate:rate||null,people:crew.reduce((n,r)=>n+r.count,0),plannedHH:crew.length&&share>0?pcpRound(usedDays.reduce((n,d)=>n+hhFor(d),0)):null,warnings};
}
