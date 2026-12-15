import {periodRange,rangesOverlap,journeyFor,journeyLabel} from './journey-model.js';
import {cleanCrew,roleName} from './labor-model.js';
export const personKey=value=>String(value??'').trim().toLocaleUpperCase('pt-BR');
const text=v=>String(v??'').trim().replace(/\s+/g,' ');
export const projectPeople=sheet=>JSON.parse(sheet.planningPeople||'[]');
export const taskPeople=t=>JSON.parse(t.planningPeople||'[]');
export function crewFromPeople(people){return cleanCrew(people.map(p=>({role:p.role,count:1,kind:p.kind||'direct'})));}
export function importPeople(sheet,rows,{apply=false}={}){
 const header=rows[0]?.map(v=>text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase());
 const keys=['nome','matricula','funcao'],columns=keys.map(k=>header?.indexOf(k));if(columns.some(i=>i===undefined||i<0))throw Error('Use as colunas Matrícula, Nome e Função na primeira linha.');
 if(keys.some(k=>header.filter(v=>v===k).length!==1))throw Error('Há cabeçalhos repetidos na planilha.');
 const existing=projectPeople(sheet),seen=new Set(),errors=[],preview=[];
 rows.slice(1).forEach((row,i)=>{if(!row.some(v=>text(v)))return;const [name,registration,rawRole]=columns.map(c=>text(row[c])),role=roleName(rawRole),key=personKey(registration);if(!name||!registration||!role){errors.push(`Linha ${i+2}: preencha nome, matrícula e função.`);return;}if(name.length>300||registration.length>100||role.length>200){errors.push(`Linha ${i+2}: nome, matrícula ou função muito longos.`);return;}if(seen.has(key)){errors.push(`Linha ${i+2}: matrícula ${registration} repetida na planilha.`);return;}seen.add(key);const old=existing.find(p=>personKey(p.registration)===key);preview.push({id:old?.id||crypto.randomUUID(),name,registration,role,kind:old?.kind||'direct',status:!old?'Novo':old.name!==name||old.role!==role?'Atualizar':'Sem alteração'});});
 if(!preview.length&&!errors.length)errors.push('A planilha não contém pessoas preenchidas.');
 if(apply){if(errors.length)throw Error(errors[0]);const next=new Map(existing.map(p=>[personKey(p.registration),p]));for(const {status,...person} of preview)next.set(personKey(person.registration),person);sheet.planningPeople=JSON.stringify([...next.values()]);
 if (sheet.planningTeams) {
   const peopleById = new Map([...next.values()].map(person => [person.id, person]));
   sheet.planningTeams = sheet.planningTeams.map(team => {
     if (!team.memberIds) return team;
     const people = JSON.parse(team.memberIds).map(id => peopleById.get(id)).filter(Boolean);
     return {...team, crew: JSON.stringify(crewFromPeople(people)),
       ...(peopleById.has(team.supervisorId) ? {supervisor: peopleById.get(team.supervisorId).name} : {}),
       ...(peopleById.has(team.foremanId) ? {foreman: peopleById.get(team.foremanId).name} : {})};
   });
 }
 sheet.planningRoles=[...new Set([...(sheet.planningRoles||[]),...preview.map(p=>p.role)])];}
 return {preview,errors};
}
export function teamPeople(sheet,team){const ids=JSON.parse(team?.memberIds||'[]'),people=projectPeople(sheet);return ids.map(id=>people.find(p=>p.id===id)).filter(Boolean);}
export function saveWorkforceTeam(sheet,form,{allowEmpty=false}={}){
 const discipline=text(form.discipline),number=Number(form.number);if(!discipline||!Number.isInteger(number)||number<1||number>10000)throw Error('Informe disciplina e número da equipe válidos.');
 const teams=sheet.planningTeams||[],old=teams.find(t=>t.id===form.id);if(teams.some(t=>t.id!==old?.id&&t.discipline.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()===discipline.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()&&t.number===number))throw Error('Esta equipe já existe na disciplina. Use outro número ou edite o cadastro existente.');
 const ids=[...new Set(form.memberIds||[])],people=projectPeople(sheet),selected=ids.map(id=>people.find(p=>p.id===id));if((!allowEmpty&&!ids.length)||selected.some(p=>!p))throw Error('Selecione ao menos uma pessoa cadastrada para formar a equipe.');
 const supervisor=text(form.supervisor),foreman=text(form.foreman);
 const team={...old,id:old?.id||form.id||crypto.randomUUID(),number,discipline,name:`Equipe ${String(number).padStart(2,'0')} - ${discipline}`,supervisor,foreman,memberIds:JSON.stringify(ids),crew:JSON.stringify(crewFromPeople(selected))};
 team.supervisorId=form.supervisorId||(old?.supervisor===supervisor?old.supervisorId:undefined);
 team.foremanId=form.foremanId||(old?.foreman===foreman?old.foremanId:undefined);
 sheet.planningTeams=old?teams.map(t=>t.id===old.id?team:t):[...teams,team];return team;
}
export function applyPeople(sheet,root,form){
 if(form.members===undefined)return;const people=form.members.map(p=>({...p})),ids=new Set();for(const p of people){if(!p.id||!p.registration||!p.name||!p.role||ids.has(personKey(p.registration)))throw Error('Confira os integrantes e matrículas da atividade.');ids.add(personKey(p.registration));}
 for(const task of sheet.tasks.filter(t=>root.serviceGroupId?t.serviceGroupId===root.serviceGroupId:t.id===root.id))task.planningPeople=JSON.stringify(people);
}
export function peopleBookings(sheets){
 const bookings=new Map();for(const sheet of sheets)for(const t of sheet.tasks||[])for(const date of t.activeDays||[]){if(!(t.dailyPlan?.[date]>0)&&!Object.hasOwn(t.dailyExec||{},date))continue;const group=t.serviceGroupId||'task:'+t.id,shift=t.teamBookings?.[date]?.shift||t.planningShift||'FULL';for(const person of taskPeople(t)){const key=sheet.id+'|'+group+'|'+date+'|'+personKey(person.registration),old=bookings.get(key);if(old){if(old.shift!==shift){old.shift='FULL';old.range=periodRange(date,'FULL');old.hoursLabel='';}continue;}bookings.set(key,{key,person,date,shift,range:periodRange(date,shift,journeyFor(t,date)),hoursLabel:journeyLabel(t,date),sheetId:sheet.id,schedule:sheet.name,group,activity:t.serviceGroupName||t.atividade,taskId:t.id,team:t.responsavel,supervisor:t.planningSupervisor,foreman:t.planningForeman});}}
 return [...bookings.values()];
}
export function workforceConflicts(sheets){
 const buckets=new Map(),result=[];
 for(const booking of peopleBookings(sheets)){
  const seen=new Set();
  for(const day of new Set([Math.floor(booking.range[0]/1440),Math.floor((booking.range[1]-1)/1440)])){
   const key=day+'|'+personKey(booking.person.registration),list=buckets.get(key)||[];
   for(const other of list)if(!seen.has(other)&&rangesOverlap(other.range,booking.range)){
    seen.add(other);
    result.push({person:booking.person,date:new Date(day*86400000).toISOString().slice(0,10),first:other,second:booking});
   }
   list.push(booking);buckets.set(key,list);
  }
 }
 return result;
}
export function parsePeopleCSV(input){
 const source=String(input).replace(/^\uFEFF/,''),first=source.split(/\r?\n/,1)[0],separator=first.includes(';')?';':',',rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<source.length;i++){const ch=source[i];if(ch==='"'){if(quoted&&source[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(ch===separator&&!quoted){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&source[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=ch;}if(quoted)throw Error('Confira as aspas no arquivo CSV.');if(cell||row.length){row.push(cell);rows.push(row);}return rows;
}
