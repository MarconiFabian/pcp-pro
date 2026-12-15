import {pcpDate,pcpToday,pcpExecuted} from './model.js';
// Self-contained: also inserted before the legacy backup parser and initial store.
export function normalizeProjects(projects,sheets){
 if(projects!==undefined&&!Array.isArray(projects))throw Error('Cadastro de projetos inválido.');
 const result=[],ids=new Set();
 for(const raw of projects||[]){if(!raw||typeof raw.id!=='string'||!raw.id||raw.id.length>500||typeof raw.name!=='string'||!raw.name.trim()||raw.name.length>200||ids.has(raw.id))throw Error('Confira os identificadores e nomes dos projetos no backup.');if(raw.defaultHours!==undefined&&(!Number.isFinite(raw.defaultHours)||raw.defaultHours<=0||raw.defaultHours>24))throw Error('Confira a jornada padrão do projeto (maior que zero e até 24 h).');
  const project={id:raw.id,name:raw.name.trim(),client:typeof raw.client==='string'?raw.client.slice(0,300):'',description:typeof raw.description==='string'?raw.description.slice(0,2000):'',...(raw.defaultHours!==undefined?{defaultHours:raw.defaultHours}:{})};
  if(raw.planningJourneys!==undefined){
   const config=JSON.parse(raw.planningJourneys);
   if(!Array.isArray(config?.items)||config.items.some(j=>!j||!j.id||typeof j.label!=='string'||!j.label.trim()||
     ![j.start,j.end].every(x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x))||!(j.hours>0&&j.hours<=24))||
     (config.defaultId&&!config.items.some(j=>j.id===config.defaultId)))throw Error('Confira as jornadas cadastradas no projeto.');
   project.planningJourneys=raw.planningJourneys;
  }
  if(raw.planningMaps!==undefined) {
   if(!Array.isArray(raw.planningMaps)) throw Error('Confira as plantas do projeto no backup.');
   const mapIds=new Set();
   for(const map of raw.planningMaps) {
    if(!map || typeof map.id!=='string' || !map.id || mapIds.has(map.id) || typeof map.name!=='string' || !map.name.trim() ||
      typeof map.image!=='string' || !/^data:image\/(jpeg|png|webp);base64,/i.test(map.image) ||
      !Number.isInteger(map.width) || !Number.isInteger(map.height) || map.width<1 || map.height<1 ||
      !map.slots || typeof map.slots!=='object' || Array.isArray(map.slots)) throw Error('Confira as plantas do projeto no backup.');
    mapIds.add(map.id);
    for(const [key,positions] of Object.entries(map.slots)) {
     if(!/^\d{4}-\d{2}-\d{2}\|(FULL|AM|PM)$/.test(key) || !Array.isArray(positions)) throw Error('Confira os períodos do Mapa de Equipes no backup.');
     const teamIds=new Set();
     for(const position of positions) {
      if(!position || typeof position.teamId!=='string' || !position.teamId || teamIds.has(position.teamId) ||
        typeof position.name!=='string' || !position.name ||
        !Number.isFinite(position.x) || !Number.isFinite(position.y) || position.x<0 || position.x>1 || position.y<0 || position.y>1) {
       throw Error('Confira as posições das equipes no backup.');
      }
      teamIds.add(position.teamId);
     }
    }
   }
   project.planningMaps=raw.planningMaps;
  }
  ids.add(raw.id);
  result.push(project);
 }
 for(const sheet of sheets){if(sheet.projectId){if(!ids.has(sheet.projectId))throw Error('Uma programação referencia um projeto inexistente.');continue;}let id='project-'+sheet.id;while(ids.has(id))id+='-legacy';sheet.projectId=id;ids.add(id);result.push({id,name:sheet.name.slice(0,200),client:'',description:''});}
 return result;
}
export const sharedProjectFields=['locations','disciplines','resourcePool','planningTeams','planningPeople','planningRoles','planningSuggestions','planningStocks','serviceCatalog','materialCatalog','executionLocations','serviceCatalogRevision'];
export function projectSheets(data,id){return data.sheets.filter(s=>s.projectId===id);}
export function currentProject(data){const sheet=data.sheets.find(s=>s.id===data.activeSheetId)||data.sheets[0];return data.projects.find(p=>p.id===sheet.projectId);}
const norm=s=>String(s||'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR');
function blankSchedule({name,start,projectId,fronts,template}){
 if(!pcpDate(start))throw Error('Informe uma data inicial válida para a programação.');
 const sheet={id:crypto.randomUUID(),projectId,name:name?.trim()||'Programação principal',startDateIso:start,reprogramBaseIso:start,totalBdays:24,includeWeekends:false,resourcePool:[],disciplines:['Mecânica','Tubulação','Elétrica','Instrumentação','Qualidade','Andaime'],locations:fronts?.length?fronts:['Frente 01'],tasks:[],auditLog:[]};
 if(template)for(const key of sharedProjectFields)if(template[key]!==undefined)sheet[key]=structuredClone(template[key]);return sheet;
}
export function createProject(data,input){
 const name=input.name?.trim();if(!name||name.length>200)throw Error('Informe um nome de projeto de até 200 caracteres.');
 if(data.projects.some(p=>norm(p.name)===norm(name)))throw Error('Já existe um projeto com esse nome. Escolha outro nome.');
 const project={id:crypto.randomUUID(),name,client:input.client?.trim()||'',description:input.description?.trim()||''};
 const fronts=[...new Set((input.fronts||'').split(',').map(x=>x.trim()).filter(Boolean))];
 const sheet=blankSchedule({name:input.scheduleName,start:input.start||pcpToday(),projectId:project.id,fronts});data.projects.push(project);data.sheets.push(sheet);data.activeSheetId=sheet.id;return project;
}
export function createSchedule(data,input){
 const project=data.projects.find(p=>p.id===input.projectId);if(!project)throw Error('Selecione um projeto existente.');
 const siblings=projectSheets(data,project.id),name=input.name?.trim();if(!name||name.length>200)throw Error('Informe um nome de programação de até 200 caracteres.');
 if(siblings.some(s=>norm(s.name)===norm(name)))throw Error('Já existe uma programação com esse nome neste projeto.');
 const template=siblings.find(s=>s.id===data.activeSheetId)||siblings[0];const sheet=blankSchedule({name,start:input.start||pcpToday(),projectId:project.id,template});data.sheets.push(sheet);data.activeSheetId=sheet.id;return sheet;
}
export function switchProjectSheet(data,projectId){const target=projectSheets(data,projectId)[0];if(!target)throw Error('Este projeto não possui programação. Crie uma programação para abri-lo.');return target.id;}
export function syncProjectCatalogs(data,before){
 data.projects=normalizeProjects(data.projects,data.sheets);
 for(const project of data.projects){const siblings=projectSheets(data,project.id);if(!siblings.length)continue;
  for(const key of sharedProjectFields){const changed=siblings.filter(s=>{const old=before.sheets.find(x=>x.id===s.id);return old&&JSON.stringify(s[key])!==JSON.stringify(old[key]);});const source=changed.find(s=>s.id===data.activeSheetId)||changed[0];if(source)for(const sheet of siblings)if(sheet.id!==source.id){if(source[key]===undefined)delete sheet[key];else sheet[key]=structuredClone(source[key]);}}
  const stocks=siblings[0].planningStocks||[],allTasks=siblings.flatMap(s=>[...s.tasks,...archivedExecutions(s)]),previous=before.sheets.find(s=>s.projectId===project.id)?.planningStocks||[];
  for(const stock of stocks){const linked=allTasks.filter(t=>t.planningStockId===stock.id),executed=linked.reduce((n,t)=>n+pcpExecuted(t),0),old=previous.find(a=>a.id===stock.id);if(old&&old.qty!==stock.qty&&executed>stock.qty+.009)throw Error('O quantitativo do projeto não pode ser menor que a execução registrada nas suas programações.');if(old&&linked.length&&['type','fluid','front','local','tag','unit'].some(k=>old[k]!==stock[k]))throw Error('Preserve a identificação e a unidade de um quantitativo vinculado a outra programação.');}
  for(const old of previous)if(!stocks.some(a=>a.id===old.id)&&allTasks.some(t=>t.planningStockId===old.id))throw Error('Este quantitativo ainda está vinculado a uma programação do projeto.');
 }
}
export function projectScope(data,sheet,{includeArchived=true}={}){return {...sheet,planningTrash:[],tasks:projectSheets(data,sheet.projectId).flatMap(s=>[...s.tasks,...(includeArchived?archivedExecutions(s):[])].map(t=>({...t,id:s.id+'::'+t.id,planningOriginalId:t.id,planningSheetId:s.id,planningScheduleName:s.name})))};}

export function clearCopiedExecution(task) {
 for (const field of ['planningDayTargets', 'planningExecutionPeople', 'planningExecutionHistory', 'planningStockId']) {
  delete task[field];
 }
 if (task.planningAssets) task.planningAssets = task.planningAssets.map(({stockId, ...asset}) => asset);
 return task;
}

export function copySchedulePlan(sheet) {
 const copy = structuredClone(sheet);
 copy.auditLog = [];
 copy.planningTrash = [];
 copy.planningLabor = [];
 delete copy.planningLaborHistory;
 for (const task of copy.tasks) {
  clearCopiedExecution(task);
  task.dailyExec = {};
  task.dailyExecutionNotes = {};
  task.dailyProblems = {};
  task.photos = [];
  task.dailyResources = {};
  delete task.pause;
  task.pauseHistory = [];
  task.flagOverrides = {};
  task.reprogrammedDays = [];
  task.materials = task.materials?.map(material => ({...material, dailyApplied: {}}));
  task.baselineQty = task.plannedQty;
  task.baselinePlan = {...task.dailyPlan};
 }
 return copy;
}

export function archivedExecutions(sheet) {
 return (sheet.planningTrash || []).flatMap(entry =>
  JSON.parse(entry.payload).filter(task => pcpExecuted(task) > 0).map(task => ({
   ...task, dailyPlan: {...task.dailyExec}, planningArchived: true
  }))
 );
}
