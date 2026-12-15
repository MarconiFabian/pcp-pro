import test from 'node:test';
import assert from 'node:assert/strict';
import {finishEstimate,histogramFor} from '../planning/dispatch-model.js';

const date='2026-12-04';
const task={id:1,serviceGroupId:'group',servicePhase:'EXECUTION',unit:'m',planningHours:6,
 planningCrew:JSON.stringify([{role:'Mecânico',kind:'direct',count:2}]),
 plannedQty:20,activeDays:[date],dailyPlan:{[date]:20},dailyExec:{[date]:10}};
const sheet={tasks:[task],includeWeekends:false};

test('finish forecast skips weekends and ignores entries after cutoff',()=>{
 const later={...task,dailyExec:{[date]:10,'2026-12-08':10}};
 assert.deepEqual(finishEstimate({...sheet,tasks:[later]},date),{finish:'2026-12-07',missing:0});
});
test('forecast stays unknown without a pace or while paused',()=>{
 for(const t of [{...task,dailyExec:{}},{...task,pause:true}])
  assert.deepEqual(finishEstimate({...sheet,tasks:[t]},date),{finish:null,missing:1});
});
test('several assets in one activity count crew and hours once per day',()=>{
 const tasks=[task,{...task,id:2,unit:'un'}];
 assert.deepEqual(histogramFor({...sheet,tasks},tasks.map(task=>({task,date}))),[{date,role:'Mecânico',count:2,hh:12}]);
});
