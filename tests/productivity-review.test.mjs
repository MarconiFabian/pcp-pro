import test from 'node:test';
import assert from 'node:assert/strict';
import {productivityForm,recalculateProductivity,rateValue} from '../planning/productivity-model.js';
import {normalizeJourney} from '../planning/journey-model.js';
const days=['2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18'];
function fixture(){
  const task={id:1,serviceGroupId:'x',unit:'m',servicePhase:'EXECUTION',planningHours:6,
    planningCrew:JSON.stringify([{role:'Mecânico',kind:'direct',count:5}]),
    plannedQty:75,planningProductivity:.5,activeDays:[...days],dailyExec:{},
    dailyPlan:Object.fromEntries(days.map(d=>[d,15])),dailyResources:{},dailyProblems:{}};
  return {tasks:[task],includeWeekends:false};
}
test('changing asset in HH per unit converts its rate, with no carry-over from the previous asset',()=>{
  const sheet=fixture(),first=sheet.tasks[0],other={...structuredClone(first),id:2,unit:'un',planningProductivity:.05};
  sheet.tasks.push(other);
  assert.equal(productivityForm(sheet,first,'','hhPerUnit').rate,2);
  const next=productivityForm(sheet,other,'','hhPerUnit');
  assert.equal(next.rate,20);
  assert.equal(rateValue(next.rate,next.rateMode),.05);
});
test('default fixed-index form recalculates end and daily output when hours rise',()=>{
  const sheet=fixture(),form=productivityForm(sheet,sheet.tasks[0]);
  assert.equal(form.mode,'keepRate');
  const result=recalculateProductivity(sheet,1,{...form,hours:8});
  assert.equal(result.after.end,days[3]);
  assert.deepEqual(Object.values(result.after.plan),[20,20,20,15]);
});
test('crew estimate rounds up, honors allocated hours and leaves all tasks unchanged',()=>{
  const sheet=fixture(),original=structuredClone(sheet);
  const result=recalculateProductivity(sheet,1,{mode:'estimateCrew',from:days[0],days:4,rate:2,rateMode:'hhPerUnit',share:50});
  assert.equal(result.requiredPeople,13);
  assert.equal(result.availablePeople,5);
  assert.equal(result.plannedHH,150);
  assert.deepEqual(sheet,original);
});
test('custom shift overrides a half-day once, in the forecast and saved booking',()=>{
  const sheet=fixture(),t=sheet.tasks[0];
  t.planningJourneyByDay=JSON.stringify({[days[0]]:normalizeJourney({start:'07:00',end:'16:00',breakMinutes:60})});
  t.teamBookings={[days[0]]:{shift:'AM',hours:3}};
  const result=recalculateProductivity(sheet,1,productivityForm(sheet,t));
  assert.equal(result.after.plan[days[0]],20);
  assert.equal(t.teamBookings[days[0]].hours,8);
});
test('unchanged dates spread in proportion to selected productive hours, preserving scope and reference rate',()=>{
  const sheet=fixture(),t=sheet.tasks[0];
  t.planningJourneyByDay=JSON.stringify({[days[0]]:normalizeJourney({start:'07:00',end:'10:00'})});
  const result=recalculateProductivity(sheet,1,{...productivityForm(sheet,t),mode:'keepDates',rate:20});
  assert.equal(result.after.plan[days[0]],8.33);
  assert.equal(t.planningProductivity,.5);
  assert.equal(result.required,75/135);
});
