import test from 'node:test';
import assert from 'node:assert/strict';
import {importPeople,projectPeople,saveWorkforceTeam} from '../planning/workforce-model.js';
import {generateWorkforceBatch,prepareWorkforceBatch,saveWorkforceBatch,summarizeWorkforceBatch} from '../planning/workforce-batch-model.js';

function fixture() {
  const sheet={id:'schedule-1',projectId:'project-1',name:'Principal',disciplines:['Tubulação'],tasks:[]};
  const rows=[['Matrícula','Nome','Função'],['001','Fernando','Supervisor de Operações']];
  for (let index=1;index<=3;index++) rows.push(['E'+index,'Encarregado '+index,'Encarregado de Montagem']);
  for (const [role,prefix,count] of [['Mecânico Montador','M',9],['Encanador','T',6],['Soldador TIG','S',2]]) {
    for (let index=1;index<=count;index++) rows.push([prefix+index,role+' '+index,role]);
  }
  importPeople(sheet,rows,{apply:true});
  const people=new Map(projectPeople(sheet).map(person=>[person.registration,person]));
  const config={discipline:'Tubulação',supervisorId:people.get('001').id,roles:[],method:'equal',
    rows:[1,2,3].map(number=>({id:'row-'+number,number,foremanId:people.get('E'+number).id,targets:{}}))};
  return {sheet,people,config};
}

test('balanced allocation distributes every role independently and keeps leaders out of the operational count',()=>{
  const {sheet,config}=fixture();
  const batch=prepareWorkforceBatch(sheet,[sheet],config);
  const assignment=generateWorkforceBatch(batch);
  const {teams,unassigned}=summarizeWorkforceBatch(batch,assignment);
  assert.equal(batch.supervisor.registration,'001');
  assert.deepEqual(teams.map(team=>team.members.length),[6,6,5]);
  for (const team of teams) {
    assert.equal(team.members.filter(person=>person.role==='Mecânico Montador').length,3);
    assert.equal(team.members.filter(person=>person.role==='Encanador').length,2);
  }
  assert.equal(unassigned.length,0);
  assert.equal(new Set(teams.flatMap(team=>team.members.map(person=>person.registration))).size,17);
  assert.equal(sheet.planningTeams,undefined);
});

test('only employees with the corresponding imported role can supervise or lead a batch team',()=>{
  const {sheet,people,config}=fixture();
  assert.throws(()=>prepareWorkforceBatch(sheet,[sheet],{...config,supervisorId:people.get('M1').id}),/função de supervisor/);
  assert.throws(()=>prepareWorkforceBatch(sheet,[sheet],{...config,supervisorId:people.get('E1').id}),/função de supervisor/);
  const rows=config.rows.map((row,index)=>index===0?{...row,foremanId:people.get('001').id}:row);
  assert.throws(()=>prepareWorkforceBatch(sheet,[sheet],{...config,rows}),/função de encarregado/);
  rows[0].foremanId=people.get('T1').id;
  assert.throws(()=>prepareWorkforceBatch(sheet,[sheet],{...config,rows}),/função de encarregado/);
});

test('quotas honor fixed people, distribute shortages and leave surplus visible',()=>{
  const {sheet,people,config}=fixture();
  config.method='quota';
  config.roles=['Mecânico Montador','Encanador','Soldador TIG'];
  for (const row of config.rows) row.targets={'mecanico montador':2,encanador:2,'soldador tig':1};
  config.rows[1].fixedIds=[people.get('M1').id];
  const batch=prepareWorkforceBatch(sheet,[sheet],config);
  const assignment=generateWorkforceBatch(batch);
  assert.equal(assignment[people.get('M1').id],config.rows[1].id);
  let preview=summarizeWorkforceBatch(batch,assignment);
  assert.equal(preview.unassigned.length,3);
  assert.deepEqual(preview.teams.flatMap(team=>team.vacancies),[{key:'soldador tig',count:1}]);
  assignment[people.get('M1').id]='row-3';
  preview=summarizeWorkforceBatch(batch,assignment);
  assert.equal(preview.teams[1].members.some(person=>person.registration==='M1'),false);
  assert.equal(preview.teams[2].members.some(person=>person.registration==='M1'),true);
  saveWorkforceBatch(sheet,batch,assignment);
  assert.equal(sheet.planningTeams.length,3);
  assert.equal(sheet.planningTeams[0].supervisorId,config.supervisorId);
  assert.equal(sheet.planningTeams[1].foremanId,config.rows[1].foremanId);
});

test('availability checks related schedules and prevents assigning already-booked people during the selected shift',()=>{
  const {sheet,people,config}=fixture();
  const mechanic=people.get('M1'),date='2026-12-09';
  const existing=saveWorkforceTeam(sheet,{discipline:'Tubulação',number:4,memberIds:[people.get('M2').id]});
  const other={id:'other',name:'Complementar',tasks:[{id:1,activeDays:[date],dailyPlan:{[date]:5},
    teamBookings:{[date]:{shift:'PM'}},planningPeople:JSON.stringify([mechanic])}]};
  config.date='2026-12-07';config.until='2026-12-10';config.shift='PM';
  let pool=prepareWorkforceBatch(sheet,[sheet,other],config).pool;
  assert.ok(!pool.some(person=>['M1','M2'].includes(person.registration)));
  config.shift='AM';config.includeAssigned=true;
  pool=prepareWorkforceBatch(sheet,[sheet,other],config).pool;
  assert.ok(pool.some(person=>person.registration==='M1'));
  assert.ok(pool.some(person=>person.registration==='M2'));
  config.rows[0].teamId=existing.id;
  config.includeAssigned=false;
  const batch=prepareWorkforceBatch(sheet,[sheet,other],config);
  saveWorkforceBatch(sheet,batch,generateWorkforceBatch(batch));
  assert.equal(sheet.planningTeams.find(team=>team.number===4).id,existing.id);
  assert.equal(other.tasks[0].planningPeople,JSON.stringify([mechanic]));
});
