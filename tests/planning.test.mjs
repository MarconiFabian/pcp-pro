import test from 'node:test';
import assert from 'node:assert/strict';
import {pcpMove,pcpKey,pcpPending,pcpArchive,pcpRestore,pcpRemoveDays,pcpRemaining,pcpDays,pcpWarnings,pcpProgressStage,pcpActivityPercent} from '../planning/model.js';
const task=(id,plan,extra={})=>({id,atividade:'Tubulação '+id,unit:'m',plannedQty:Object.values(plan).reduce((a,b)=>a+b,0),activeDays:Object.keys(plan).sort(),dailyPlan:{...plan},baselinePlan:{...plan},dailyExec:{},dailyResources:{},dailyProblems:{},reprogrammedDays:[],...extra});
const sheet=(tasks)=>({tasks,includeWeekends:false});
test('whole sequence moves preparation and fabrication to consecutive working days',()=>{
 const a=task(1,{'2026-11-12':100},{serviceGroupId:'g',servicePhase:'PREPARATION'}),b=task(2,{'2026-11-13':100},{serviceGroupId:'g',servicePhase:'FABRICATION'}),s=sheet([a,b]);
 assert.equal(pcpMove(s,new Set([pcpKey(1),pcpKey(2)]),'2026-12-04'),2);
 assert.equal(a.dailyPlan['2026-12-04'],100);assert.equal(b.dailyPlan['2026-12-07'],100);assert.deepEqual(a.baselinePlan,{'2026-11-12':100});
});
test('partially executed day preserves actual, notes, baseline and reservations',()=>{
 const a=task(1,{'2026-11-12':10,'2026-11-13':10},{dailyExec:{'2026-11-12':4},dailyExecutionNotes:{'2026-11-12':{note:'real'}},dailyResources:{'2026-11-12':[{resId:'r',shift:'FULL'}]}}),s=sheet([a]);
 pcpMove(s,new Set([pcpKey(1)]),'2026-12-02');assert.deepEqual(a.dailyExec,{'2026-11-12':4});assert.equal(a.dailyPlan['2026-11-12'],4);assert.equal(a.dailyPlan['2026-12-02'],6);assert.equal(a.dailyPlan['2026-12-03'],10);assert.ok(a.dailyResources['2026-11-12']);assert.deepEqual(a.dailyResources['2026-12-02'],a.dailyResources['2026-11-12']);assert.equal(a.dailyExecutionNotes['2026-11-12'].note,'real');assert.equal(pcpRemaining(a),16);
});
test('one day moves independently without moving any other stage or its execution',()=>{
 const a=task(1,{'2026-12-02':10,'2026-12-03':10}),b=task(2,{'2026-12-04':20}),s=sheet([a,b]);pcpMove(s,new Set([pcpKey(1,'2026-12-02')]),'2026-12-08');assert.equal(a.dailyPlan['2026-12-03'],10);assert.equal(a.dailyPlan['2026-12-08'],10);assert.deepEqual(b.dailyPlan,{'2026-12-04':20});
});
test('overdue action skips completed activities and future work',()=>{
 const a=task(1,{'2026-11-12':10},{dailyExec:{'2026-11-12':10}}),b=task(2,{'2026-11-13':5,'2026-12-09':5}),s=sheet([a,b]);pcpMove(s,new Set([pcpKey(1),pcpKey(2)]),'2026-12-02',{overdueOnly:true,today:'2026-12-02'});assert.deepEqual(a.dailyPlan,{'2026-11-12':10});assert.equal(b.dailyPlan['2026-12-09'],5);assert.equal(b.dailyPlan['2026-12-02'],5);
});
test('moving overlapping dates never loses quantities',()=>{
 const a=task(1,{'2026-12-02':5,'2026-12-03':7,'2026-12-04':9}),s=sheet([a]);pcpMove(s,new Set([pcpKey(1)]),'2026-12-03');assert.deepEqual(pcpPending(a),[{date:'2026-12-03',qty:5},{date:'2026-12-04',qty:7},{date:'2026-12-07',qty:9}]);
});
test('calendar respects excluded dates, included weekends and executed target',()=>{
 const a=task(1,{'2026-11-12':10},{dailyExec:{'2026-12-04':0},workCalendar:{excludedDays:['2026-12-07'],includedDays:['2026-12-05']}}),s=sheet([a]);pcpMove(s,new Set([pcpKey(1)]),'2026-12-04');assert.equal(a.dailyPlan['2026-12-05'],10);assert.deepEqual(pcpDays(s,'2026-12-04',3,a),['2026-12-04','2026-12-05','2026-12-08']);
});
test('delete day removes only pending allocation and leaves total and actual intact',()=>{
 const a=task(1,{'2026-11-12':10},{dailyExec:{'2026-11-12':3}}),s=sheet([a]);pcpRemoveDays(s,new Set([pcpKey(1,'2026-11-12')]));assert.equal(a.dailyPlan['2026-11-12'],3);assert.equal(a.plannedQty,10);assert.equal(a.dailyExec['2026-11-12'],3);assert.equal(pcpRemaining(a),7);
});
test('persistent trash restores activity, execution and external references',()=>{
 const a=task(1,{'2026-11-12':10},{dailyExec:{'2026-11-12':3}}),b=task(2,{'2026-11-13':10},{serviceDependencies:[{taskId:1,blocksExecution:false}]}),s=sheet([a,b]);pcpArchive(s,new Set([1]));assert.equal(s.tasks.length,1);assert.deepEqual(b.serviceDependencies,[]);const persisted=JSON.parse(JSON.stringify(s));pcpRestore(persisted,persisted.planningTrash[0].id);assert.equal(persisted.tasks.find(t=>t.id===1).dailyExec['2026-11-12'],3);assert.equal(persisted.tasks.find(t=>t.id===2).serviceDependencies[0].taskId,1);assert.equal(persisted.planningTrash.length,0);
});
test('dependency is an informational warning and never prevents free movement',()=>{
 const a=task(1,{'2026-12-04':100}),b=task(2,{'2026-12-07':10},{serviceDependencies:[{taskId:1,blocksExecution:true}]}),s=sheet([a,b]);assert.doesNotThrow(()=>pcpMove(s,new Set([pcpKey(2)]),'2026-12-02'));assert.ok(pcpWarnings(s,b)[0].includes('sem bloqueio'));
});
test('original progress color boundaries include fractional advances without premature rounding',()=>{
 for(const [percent,stage] of [[0,'zero'],[.01,'early'],[49.99,'early'],[50,'middle'],[79.99,'middle'],[80,'advanced'],[99.99,'advanced'],[100,'complete']])assert.equal(pcpProgressStage(percent),stage);
});
test('activity progress honors stage weights and ignores unscheduled stages with no execution',()=>{
 const execution=task(1,{'2026-12-02':100},{dailyExec:{'2026-12-02':49.99},serviceWeight:2}),prep=task(2,{'2026-12-02':100},{dailyExec:{'2026-12-02':100},serviceWeight:1}),unused=task(3,{'2026-12-02':100},{planningExecutionScheduled:false});
 assert.equal(pcpActivityPercent([execution]),49.99);assert.equal(pcpProgressStage(pcpActivityPercent([execution])),'early');assert.equal(pcpActivityPercent([execution,prep,unused]),66.66);
});
