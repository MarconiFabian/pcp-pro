import test from 'node:test';
import assert from 'node:assert/strict';
import {equipmentRequest,equipmentSlot,equipmentConflicts,equipmentUsage} from '../planning/equipment-model.js';
import {normalizeJourney} from '../planning/journey-model.js';
const date='2026-12-14',next='2026-12-15';
const booking={resId:'jlg',shift:'FULL'};
function task(id,start,end,iso=date){
 return {id,planningJourney:JSON.stringify(normalizeJourney({start,end})),dailyResources:{[iso]:[booking]}};
}
function sheet(...tasks){return {tasks,resourcePool:[{id:'jlg',qty:1}]}}
test('Reservations in one period can follow each other, only simultaneous usage exceeds supply',()=>{
 const s=sheet(task(1,'06:00','09:00'),task(2,'09:00','11:00'));
 assert.deepEqual(equipmentConflicts(s),[]);
 assert.equal(equipmentUsage(s,'jlg',date).hours,5);
 s.tasks.push(task(3,'08:30','09:30'));
 assert.equal(equipmentConflicts(s)[0].used,2);
 assert.equal(s.tasks.length,3);
});
test('Overnight equipment conflict belongs to the following morning',()=>{
 const s=sheet(task(1,'19:00','04:00'),task(2,'03:00','07:00',next));
 assert.deepEqual(equipmentConflicts(s).map(x=>[x.iso,x.shift]),[[next,'AM']]);
 assert.equal(equipmentUsage(s,'jlg',next).hours,4);
});
test('Equipment follows daily exceptions unless its own hours are set',()=>{
 const t=task(1,'06:00','13:00');
 t.planningJourneyByDay=JSON.stringify({[date]:normalizeJourney({start:'13:00',end:'19:00',breakMinutes:60})});
 assert.equal(equipmentSlot(t,date,booking).hours,5);
 assert.equal(equipmentSlot(t,date,equipmentRequest({resId:'jlg',start:'11:30',end:'13:00'},'FULL')).hours,1.5);
 assert.throws(()=>equipmentRequest({start:'09:30'},'AM'));
});
