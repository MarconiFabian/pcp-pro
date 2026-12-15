import test from 'node:test';
import assert from 'node:assert/strict';
import {journeyFor,journeyLabel,normalizeJourney,cleanJourneys,assignJourneys,resolvedJourneys,projectJourneys} from '../planning/journey-model.js';
import {normalizeProjects} from '../planning/project-model.js';
import {workforceConflicts} from '../planning/workforce-model.js';
import {pcpTeamWarnings,pcpLoadActivity,pcpSaveActivityForm} from '../planning/activity-model.js';
import {laborSummary} from '../planning/labor-model.js';
const day='2026-12-14',next='2026-12-15';
const night=normalizeJourney({label:'Noturna',start:'19:00',end:'04:00',breakMinutes:60});
const partial=normalizeJourney({label:'Parcial',start:'04:00',end:'09:00',productive:4});
test('overnight elapsed, breaks and productive hours are distinct',()=>{
 assert.equal(night.presence,9);assert.equal(night.hours,8);assert.equal(partial.hours,4);
 assert.throws(()=>normalizeJourney({...partial,productive:6}));
 assert.throws(()=>normalizeJourney({...night,breakMinutes:540}));
 assert.throws(()=>normalizeJourney({...night,start:'24:00'}));
});
test('project defaults survive normalization and never rewrite confirmed schedules',()=>{
 const config=cleanJourneys({items:[{...night,id:'n'}],defaultId:'n'});
 const project=normalizeProjects([{name:'Demo',id:'x',planningJourneys:JSON.stringify(config)}],[{projectId:'x'}])[0];
 assert.deepEqual(projectJourneys(project),config);
 const t={planningJourney:JSON.stringify(night),activeDays:[day,next],teamBookings:{[day]:{hours:8,shift:'FULL'}}};
 assignJourneys(t,resolvedJourneys({journey:partial},{},{}),d=>d===day);
 assert.equal(journeyLabel(t,day),'19:00–04:00 (+1)');assert.equal(journeyFor(t,next).hours,4);
});
test('night overlap is advisory across dates and touching boundaries are allowed',()=>{
 const task=(id,d,j)=>({id,activeDays:[d],dailyPlan:{[d]:5},planningPeople:'[{"registration":"122"}]',planningTeamId:'A',planningJourney:JSON.stringify(j)});
 const a=task(1,day,night),b=task(2,next,partial),s={tasks:[a,b]};
 assert.equal(workforceConflicts([s]).length,0);assert.equal(pcpTeamWarnings(s,a).length,0);
 b.planningJourney=JSON.stringify(normalizeJourney({...partial,start:'03:00'}));
 assert.equal(workforceConflicts([s])[0].date,next);assert.equal(pcpTeamWarnings(s,a).length,1);
});
test('calendar distributes quantities by custom productive hours and preserves day overrides on reopen',()=>{
 const s={id:'demo',tasks:[],locations:['HT'],disciplines:['Mecânica'],resourcePool:[]};
 const form={separateStages:true,assetTracking:true,atividade:'Tubulação',frente:'HT',disciplina:'Mecânica',localAtividade:'HT 1',supervisor:'',foreman:'',crew:[{role:'Soldador',count:2}],hours:6,start:day,end:next,plannedQty:100,unit:'%',shift:'FULL',journey:night,journeys:{[next]:partial}};
 const adapters={createTask(sheet,opts){const t={...opts,id:1,activeDays:opts.selectedDays,dailyPlan:{},dailyExec:{},dailyResources:{},dailyProblems:{}};sheet.tasks.push(t);return t;},writeScaffolds(){}};
 const t=pcpSaveActivityForm(s,undefined,form,{[day]:'FULL',[next]:'FULL'},{prep:{days:0},fab:{days:0}},[{name:'Tubo',unit:'m',qty:120}],[],null,adapters);
 assert.equal(t.dailyPlan[day],80);assert.equal(t.dailyPlan[next],40);assert.equal(laborSummary(s,t).planned,24);
 assert.equal(pcpLoadActivity(s,t,{separateStages:true}).form.journeys[next].hours,4);
});
