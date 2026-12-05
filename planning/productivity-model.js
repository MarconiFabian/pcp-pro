import {pcpRound,pcpExecuted,pcpDate,pcpAdd,pcpAllowed} from './model.js';
import {splitAsset} from './asset-model.js';
import {crewOf,crewHH,cleanCrew,groupMembers,dayLocked,dayHours,workHours,plannedProductivity} from './labor-model.js';
import {captureDayTargets} from './day-target.js';
export function rateValue(value,unitMode='perHH'){const n=Number(value);if(!Number.isFinite(n)||n<=0)throw Error('Informe um índice previsto maior que zero.');return unitMode==='hhPerUnit'?1/n:n;}
const futureShare=(sheet,t)=>{const tasks=groupMembers(sheet,t).filter(x=>!x.servicePhase||x.servicePhase==='EXECUTION');return t.planningLaborShare??(tasks.length===1?100:0);};
function setPlan(t,plan){t.dailyPlan=plan;t.activeDays=[...new Set([...Object.keys(plan),...Object.keys(t.dailyExec||{}),...Object.keys(t.dailyResources||{}),...Object.keys(t.dailyProblems||{})])].sort();t.planningExecutionScheduled=Object.values(plan).some(q=>q>0);}
export function recalculateProductivity(sheet,id,options){
 const t=sheet.tasks.find(x=>x.id===id);if(!t)throw Error('Atividade não encontrada.');const from=options.from;if(!pcpDate(from))throw Error('Informe o início do recálculo.');
 const before={end:t.activeDays.filter(d=>(t.dailyPlan[d]||0)>0).at(-1)||'',plan:structuredClone(t.dailyPlan)},members=groupMembers(sheet,t),crew=options.crew===undefined?crewOf(t,options.date,sheet):cleanCrew(options.crew),hours=workHours(options.hours,t.planningHours??6),share=Number(options.share??futureShare(sheet,t)),basis=options.basis==='direct'?'direct':'total';
 if(!Number.isFinite(share)||share<0||share>100)throw Error('Informe o percentual de HH da equipe destinado a este ativo (0 a 100).');
 const otherAssets = members.filter(asset => asset.id !== t.id && (!asset.servicePhase || asset.servicePhase === 'EXECUTION'));
 const pointRates = JSON.parse(t.planningRateByDay || '{}');
 const otherRates = new Map(otherAssets.map(asset => [asset, JSON.parse(asset.planningRateByDay || '{}')]));
 const effectiveShare = (asset, date) => otherRates.get(asset)[date]?.share ?? futureShare(sheet, asset);

 const scheduledRate=plannedProductivity(sheet,t)?.rate,rate=options.rate!==''&&options.rate!==undefined?rateValue(options.rate,options.rateMode):t.planningProductivity||scheduledRate;
 const held={};for(const [d,q] of Object.entries(t.dailyPlan)){if(d<from&&!Object.hasOwn(t.dailyExec||{},d))held[d]=q;else if(dayLocked(sheet,t,d))held[d]=Object.hasOwn(t.dailyExec||{},d)?t.dailyExec[d]:q;}
 for(const [d,q] of Object.entries(t.dailyExec||{}))held[d]=q;
 const left=pcpRound(Math.max(0,t.plannedQty-Object.entries(held).reduce((n,[d,q])=>n+Math.max(q,t.dailyExec?.[d]||0),0))),scale=t.planningAssetWhole?1:100;
 if(t.planningAssetWhole&&!Number.isInteger(left))throw Error('O saldo do ativo indivisível precisa ser inteiro.');
 const hhFor=d=>{const point=!!options.date&&d===options.date,otherDay=!!options.date&&!point,rows=otherDay?crewOf(t,d,sheet):crew,shift=t.teamBookings?.[d]?.shift||t.planningShift||'FULL',h=otherDay?dayHours(t,d):point?hours:hours*(shift==='FULL'?1:.5),fraction=!point&&pointRates[d]?.share!==undefined?pointRates[d].share:otherDay?futureShare(sheet,t):share,b=!point&&pointRates[d]?.basis?pointRates[d].basis:otherDay?t.planningProductivityBasis||'total':basis;return rows.length?crewHH(rows,h,b)*fraction/100:0;};
 let plan={...held},required=null,usedDays=[],warnings=[];
 const dates=(count)=>{if(!Number.isInteger(count)||count<1||count>10000)throw Error('Informe uma duração entre 1 e 10.000 dias de trabalho.');const result=[];for(let d=from,i=0;result.length<count&&i<20000;i++,d=pcpAdd(d))if(pcpAllowed(sheet,t,d)&&!dayLocked(sheet,t,d))result.push(d);if(result.length<count)throw Error('O calendário não possui dias suficientes para esta duração.');return result;};
 function spread(amount,days){if(amount>.009&&!days.length)throw Error('Não há dias livres para distribuir o saldo. Marque mais dias ou ajuste o prazo.');const weights=Object.fromEntries(days.map(d=>[d,options.date===d?'FULL':t.teamBookings?.[d]?.shift||t.planningShift||'FULL']));return splitAsset(amount,days,weights,!!t.planningAssetWhole);}
 function byRate(amount,start,exclude=new Set()){
  const runRate=options.date?t.planningProductivity||scheduledRate:rate;if(!runRate||hhFor(start)<=0)throw Error('Para calcular o prazo pelo índice, informe efetivo, horas, índice e parcela de HH do ativo. Sem equipe, use duração ou distribuição por datas.');
  const target=Math.round(amount*scale);let assigned=0,budget=0,out={},generated=0;for(let d=start,i=0;assigned<target&&i<20000;i++,d=pcpAdd(d)){if(exclude.has(d)||!pcpAllowed(sheet,t,d)||dayLocked(sheet,t,d))continue;if(generated++>=10000)break;budget+=(pointRates[d]?.rate ?? runRate)*hhFor(d)*scale;const ticks=Math.min(target-assigned,Math.max(0,Math.floor(budget+1e-7)-assigned));out[d]=ticks/scale;assigned+=ticks;}if(assigned<target)throw Error('O prazo calculado excede o calendário suportado. Confira o índice e o efetivo.');return out;
 }
 if(options.date){const date=options.date;if(!pcpDate(date)||date!==from)throw Error('Confira a data do ajuste pontual.');if(dayLocked(sheet,t,date))throw Error('Este dia já possui execução ou horas confirmadas. Preserve-o e ajuste os dias ainda não apontados.');if(options.mode!=='dayQuantity'&&(!crew.length||share<=0||crewHH(crew,hours,basis)<=0))throw Error('Informe o efetivo e o rateio de HH para calcular a quantidade pelo índice.');let quantity=options.mode==='dayQuantity'?Number(options.quantity):rate?rate*hhFor(date):NaN;if(!Number.isFinite(quantity)||quantity<0)throw Error('Informe a quantidade ou um índice com efetivo e HH para este dia.');quantity=(t.planningAssetWhole&&options.mode!=='dayQuantity'?Math.floor(quantity*scale):Math.round(quantity*scale))/scale;if(t.planningAssetWhole&&options.mode==='dayQuantity'&&!Number.isInteger(Number(options.quantity)))throw Error('Informe quantidade inteira para este ativo.');if(quantity>left+.009)throw Error('A meta deste dia supera o saldo restante da atividade.');plan[date]=quantity;if(options.mode==='dayQuantity'&&hhFor(date)>0)required=quantity/hhFor(date);const remaining=pcpRound(left-quantity);if(options.settlement==='keepRate')Object.assign(plan,byRate(remaining,pcpAdd(date)));else{const days=Object.keys(t.dailyPlan).filter(d=>d>date&&!dayLocked(sheet,t,d)).sort();Object.assign(plan,spread(remaining,days));}usedDays=Object.keys(plan).filter(d=>d>=date&&!dayLocked(sheet,t,d));
 }else if(options.mode==='keepRate'){Object.assign(plan,byRate(left,from));usedDays=Object.keys(plan).filter(d=>d>=from&&!dayLocked(sheet,t,d));}
 else {usedDays=options.mode==='duration'?dates(Number(options.days)):Object.keys(t.dailyPlan).filter(d=>d>=from&&!dayLocked(sheet,t,d)).sort();Object.assign(plan,spread(left,usedDays));const hh=usedDays.reduce((n,d)=>n+hhFor(d),0);required=hh>0?left/hh:null;}
 const affectedDates = options.date ? [options.date] : usedDays;
 for (const date of affectedDates) {
   if (!(plan[date] > 0)) continue;
   const portion = options.date ? share : pointRates[date]?.share ?? share;
   const total = otherAssets.reduce((sum, asset) =>
     sum + (asset.dailyPlan?.[date] > 0 ? effectiveShare(asset, date) : 0), portion);
   if (total > 100.009) throw Error('A soma das parcelas de HH dos ativos supera 100% da equipe em ' + date + '.');
 }
 captureDayTargets(t);
 if(!options.date){t.planningLaborShare=share;t.planningProductivityBasis=basis;if(rate)t.planningProductivity=rate;}if(required!==null){t.planningRequiredProductivity=required;warnings.push('O índice necessário é uma meta exigida pelas datas, não uma garantia de capacidade.');}
 if(options.date){for(const m of members){const overrides=JSON.parse(m.planningCrewByDay||'{}');overrides[options.date]=crew;m.planningCrewByDay=JSON.stringify(overrides);m.teamBookings||={};m.teamBookings[options.date]={shift:m.teamBookings[options.date]?.shift||m.planningShift||'FULL',hours};}const rates=JSON.parse(t.planningRateByDay||'{}');rates[options.date]={...(options.mode==='dayRate'?{rate}:{}),required,share,basis};t.planningRateByDay=JSON.stringify(rates);}
 else for(const m of members){const overrides=JSON.parse(m.planningCrewByDay||'{}');for(const d of m.activeDays)if(d<from&&!overrides[d])overrides[d]=crewOf(m,d,sheet);m.planningHours=hours;m.planningCrew=JSON.stringify(crew);for(const d of new Set([...m.activeDays,...usedDays]))if(d>=from&&!dayLocked(sheet,m,d)){delete overrides[d];const shift=m.teamBookings?.[d]?.shift||m.planningShift||'FULL';m.teamBookings||={};m.teamBookings[d]={shift,hours:pcpRound(hours*(shift==='FULL'?1:.5))};}m.planningCrewByDay=JSON.stringify(overrides);}
 if(Object.keys(t.dailyResources||{}).some(d=>!Object.hasOwn(plan,d)&&!dayLocked(sheet,t,d)))warnings.push('Há reservas de apoio fora das novas datas. Elas foram preservadas; revise os equipamentos.');
 setPlan(t,plan);const after={end:Object.keys(plan).filter(d=>plan[d]>0).sort().at(-1)||'',plan:structuredClone(plan)};return {before,after,remaining:left,required,rate:rate||null,people:crew.reduce((n,r)=>n+r.count,0),plannedHH:crew.length?pcpRound(usedDays.reduce((n,d)=>n+hhFor(d),0)):null,warnings};
}
