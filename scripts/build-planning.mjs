import {build,transform} from 'esbuild';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {normalizeProjects} from '../planning/project-model.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let runtime=await fs.readFile(path.join(root,'planning/legacy-runtime.js'),'utf8');
function replaceOnce(before,after){if(runtime.split(before).length!==2)throw Error('Planning anchor not unique: '+before.slice(0,90));runtime=runtime.replace(before,after);}
function replaceFunction(name,nextName,replacement){const start=runtime.indexOf('function '+name+'(',300000),end=runtime.indexOf('function '+nextName+'(',start);if(start<0||end<0)throw Error('Missing planning function '+name);runtime=runtime.slice(0,start)+replacement+runtime.slice(end);}
replaceOnce('function lu(e){',normalizeProjects.toString().replace('function normalizeProjects','function PCPnormalizeProjects')+';function lu(e){');
replaceOnce('return{schemaVersion:14,sheets:n,activeSheetId:', 'return{schemaVersion:14,sheets:n,projects:PCPnormalizeProjects(t.projects,n),activeSheetId:');
replaceOnce('auditLog:Ns(su).default([]),id:$l,name:', 'auditLog:Ns(su).default([]),projectId:Xl.optional(),id:$l,name:');
replaceOnce('function G(){let e=(0,H.useSyncExternalStore)(td.subscribe,td.getSnapshot);return{...e,sheet:e.data.sheets.find(t=>t.id===e.data.activeSheetId)||e.data.sheets[0],store:td}}','function G(scoped=false){let e=(0,H.useSyncExternalStore)(td.subscribe,td.getSnapshot);return PCPPlanning.projectContext(e,td,scoped)}');
replaceOnce('t(i,i.sheets.find(e=>e.id===i.activeSheetId)||i.sheets[0]);let a=', 't(i,i.sheets.find(e=>e.id===i.activeSheetId)||i.sheets[0]);PCPPlanning.syncProjectCatalogs(i,r);let a=');
replaceOnce('function QP({compact:e=!1}){let{data:t,sheet:n,store:r}=G()', 'function QP({compact:e=!1}){let{data:t,sheet:n,store:r}=G(true)');
replaceOnce('case`new-sheet`:return(0,K.jsx)($P,{});','case`new-sheet`:return(0,K.jsx)(PCPPlanning.ProjectEditor,{schedule:true});case`new-project`:return(0,K.jsx)(PCPPlanning.ProjectEditor,{});');
replaceOnce('(0,K.jsxs)(`label`,{className:`sheet-selector`,children:[(0,K.jsx)(tf,{size:15}),(0,K.jsx)(`select`,{"aria-label":`Planilha ativa`,value:e.activeSheetId,onChange:e=>n.switchSheet(e.target.value),children:e.sheets.map(e=>(0,K.jsx)(`option`,{value:e.id,children:e.name},e.id))}),(0,K.jsx)(zd,{size:13})]})','(0,K.jsx)(PCPPlanning.ProjectSelector,{})');
replaceOnce('e.sheets=e.sheets.filter(e=>e.id!==t.id),e.sheets.length||e.sheets.push({...t,id:TP(`sheet`),name:`Nova programação`,tasks:[]}),e.activeSheetId=e.sheets[0].id','e.sheets=e.sheets.filter(e=>e.id!==t.id),e.sheets.some(s=>s.projectId===t.projectId)||e.sheets.push({...t,id:TP(`sheet`),name:`Nova programação`,tasks:[],auditLog:[],planningTrash:[]}),e.activeSheetId=e.sheets.find(s=>s.projectId===t.projectId).id');
replaceFunction('LP','RP','function LP(e){return (0,K.jsx)(PCPPlanning.Timeline,e)}');
replaceFunction('gF','_F','function gF(e){return (0,K.jsx)(PCPPlanning.ActivityEditor,e)}');
replaceOnce('case`day`:return(0,K.jsx)(bF,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso}`);','case`day`:return(0,K.jsx)(PCPPlanning.AssetDayRouter,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso}`);');
replaceOnce('i=bc(r.reduce((e,t)=>e+El(t,n).hours,0)),a=bc(r.filter', 'PCPgrouped=r.filter((t,i,a)=>!t.planningAssetId||a.findIndex(x=>x.planningAssetId&&x.serviceGroupId===t.serviceGroupId&&El(x,n).shift===El(t,n).shift)===i),i=bc(PCPgrouped.reduce((e,t)=>e+El(t,n).hours,0)),a=bc(PCPgrouped.filter');
replaceOnce('o=bc(r.filter(e=>El(e,n).shift===`PM`)', 'o=bc(PCPgrouped.filter(e=>El(e,n).shift===`PM`)');
replaceOnce('function FP(e,t,n,r,i,a,o,s){if(r=pu', 'function FP(e,t,n,r,i,a,o,s){if(t.planningAssetWhole&&!Number.isInteger(r))throw Error(`Informe uma quantidade inteira para este ativo.`);if(r=pu');
// Free sequencing: links are retained for information, never used to force dates.
replaceOnce('function ul(e,t,n,r=!1){Ul(e);','function ul(e,t,n,r=!1){Ul(e);return [];');
// Keep the original body unreachable for a narrow, auditable compatibility patch.
replaceOnce('function ql(e,t,n){for','function ql(e,t,n){return;for');
replaceOnce('servicePhase:Us([`EXECUTION`,`PREPARATION`,`FABRICATION`]).optional(),','servicePhase:Us([`EXECUTION`,`PREPARATION`,`FABRICATION`]).optional(),planningAssetId:Xl.optional(),planningAssetTracking:Ds().optional(),planningAssetWhole:Ds().optional(),planningAssetDisplay:Us([`quantity`,`percent`]).optional(),planningPreviousPlan:Zo().max(2e7).optional(),planningDescription:Xl.optional(),planningExecutionScheduled:Ds().optional(),planningSupervisor:Xl.optional(),planningForeman:Xl.optional(),planningTeamId:Xl.optional(),planningShift:Us([`FULL`,`AM`,`PM`]).optional(),planningPreviousResponsible:Xl.optional(),planningActivityModel:Ds().optional(),planningAssets:Ns(Fs({id:Xl,name:Xl.min(1),unit:Xl.min(1),qty:Ql,whole:Ds().optional(),weight:Ql.optional(),display:Us([`quantity`,`percent`]).optional()})).max(1000).optional(),');
replaceOnce('cu=Fs({standardPending:','cu=Fs({planningTeams:Ns(Fs({id:Xl,discipline:Xl,number:eu,name:Xl})).max(10000).optional(),planningTrash:Ns(Fs({id:Xl,deletedAt:Xl,payload:Zo().max(2e7),links:Zo().max(2e7)})).max(10000).optional(),standardPending:');
replaceOnce('servicePhase.serviceDependencies.atividade','servicePhase.planningAssetId.planningAssetTracking.planningAssetWhole.planningAssetDisplay.planningPreviousPlan.planningDescription.planningExecutionScheduled.planningSupervisor.planningForeman.planningTeamId.planningShift.planningPreviousResponsible.planningActivityModel.planningAssets.serviceDependencies.atividade');
replaceOnce('[e.atividade,e.frente,e.disciplina,e.responsavel,e.localAtividade,e.localNotes]','[e.atividade,e.serviceName,e.planningDescription,e.planningSupervisor,e.planningForeman,...(e.planningAssets||[]).map(a=>a.name),e.frente,e.disciplina,e.responsavel,e.localAtividade,e.localNotes]');
replaceOnce('y=t[0]?.sub===`SEMANA`?114:66','y=t[0]?.sub===`SEMANA`?94:52');
replaceOnce('metaWidth:u=330,rowHeight:d})','metaWidth:u=330,rowHeight:d,mobileMetaWidth:PCPmobileWidth=205})');
replaceOnce('let g=f?Math.min(205,u):u','let g=f?Math.min(PCPmobileWidth,u):u');
// All existing launch points lead to the same activity form.
replaceOnce('case`services`:return(0,K.jsx)(oF,{taskId:e.taskId},e.taskId);','case`services`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
replaceOnce('case`materials`:return(0,K.jsx)(cF,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso}`);','case`materials`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
replaceOnce('case`scaffolds`:return(0,K.jsx)(yF,{taskId:e.taskId},e.taskId);','case`scaffolds`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
replaceOnce('taskId:e.taskId,deleteRequested:e.deleteRequested','taskId:e.taskId,stockId:e.stockId,deleteRequested:e.deleteRequested');
replaceOnce('case`calendar`:return', 'case`stock-import`:return(0,K.jsx)(PCPPlanning.StockImport,{});case`stock`:return(0,K.jsx)(PCPPlanning.StockEditor,{assetId:e.assetId},e.assetId||`new-stock`);case`calendar`:return');
// Shared installation scope; references reuse the existing per-asset planning and execution.
replaceOnce('LF=[{id:`overview`','LF=[{id:`stocks`,name:`Controle de Quantitativos`,icon:e=>(0,K.jsx)(PCPPlanning.StockIcon,e)},{id:`overview`');
replaceOnce('RF={teams:', 'RF={stocks:{title:`Controle de Quantitativos`,subtitle:`Quantitativos, evolução por área e programação compartilhada entre equipes.`},teams:');
replaceOnce('e.activeView===`resources`&&(0,K.jsx)(RP,{})','e.activeView===`stocks`&&(0,K.jsx)(PCPPlanning.StockPage,{},t.id),e.activeView===`resources`&&(0,K.jsx)(RP,{})');
replaceOnce('activeView:[`overview`,`gantt`,`resources`,`dashboard`,`settings`,`teams`]','activeView:[`stocks`,`overview`,`gantt`,`resources`,`dashboard`,`settings`,`teams`]');
replaceOnce('t.dailyExec[n]=r,i||a.trim()?', 'PCPPlanning.captureExecution(t,n,r),t.dailyExec[n]=r,i||a.trim()?');
replaceOnce('function IP(e,t){delete e.dailyExec[t]', 'function IP(e,t){PCPPlanning.captureExecution(e,t,0);delete e.dailyExec[t]');
replaceOnce('cu=Fs({planningTeams:', 'cu=Fs({planningStocks:Ns(Fs({id:Xl,type:Xl,fluid:Xl,front:Xl,local:Xl,tag:Xl,unit:Xl,qty:Ql,weight:Ql,start:Xl,end:Xl,revisions:Zo().max(2e7)})).max(10000).optional(),planningTeams:');
replaceOnce('planningAssetId:Xl.optional(),', 'planningAssetId:Xl.optional(),planningStockId:Xl.optional(),planningExecutionPeople:Zo().max(2e7).optional(),planningExecutionHistory:Zo().max(2e7).optional(),');
replaceOnce('id:Xl,name:Xl.min(1),unit:Xl.min(1),qty:Ql,whole:', 'id:Xl,stockId:Xl.optional(),name:Xl.min(1),unit:Xl.min(1),qty:Ql,whole:');
replaceOnce('servicePhase.planningAssetId.', 'servicePhase.planningStockId.planningExecutionPeople.planningExecutionHistory.planningAssetId.');
replaceOnce('LF=[{id:`stocks`','LF=[{id:`projects`,name:`Projetos`,icon:tf},{id:`stocks`');
replaceOnce('RF={stocks:', 'RF={projects:{title:`Meus projetos`,subtitle:`Cada obra com seus locais, atividades, quantitativos e programações.`},stocks:');
replaceOnce('activeView:[`stocks`,`overview`','activeView:[`projects`,`stocks`,`overview`');
replaceOnce('e.activeView===`stocks`&&(0,K.jsx)', 'e.activeView===`projects`&&(0,K.jsx)(PCPPlanning.ProjectsPage,{}),e.activeView===`stocks`&&(0,K.jsx)');
// Workforce and daily productivity retain native quantities and independent actual records.
replaceOnce('case`calendar`:return','case`work-settings`:return(0,K.jsx)(PCPPlanning.ProjectWorkSettings,{projectId:e.projectId},e.projectId);case`labor-day`:return(0,K.jsx)(PCPPlanning.LaborDayEditor,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso}`);case`productivity`:return(0,K.jsx)(PCPPlanning.ProductivityEditor,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso||`all`}`);case`calendar`:return');
replaceOnce('planningAssetId:Xl.optional(),','planningAssetId:Xl.optional(),planningHours:Cs().finite().min(.01).max(24).optional(),planningCrew:Zo().max(2e7).optional(),planningCrewByDay:Zo().max(2e7).optional(),planningProductivity:Cs().finite().positive().optional(),planningRequiredProductivity:Cs().finite().min(0).optional(),planningLaborShare:Cs().finite().min(0).max(100).optional(),planningProductivityBasis:Xl.optional(),planningRateByDay:Zo().max(2e7).optional(),');
replaceOnce('planningTeams:Ns(Fs({id:Xl,discipline:Xl,number:eu,name:Xl}))','planningTeams:Ns(Fs({id:Xl,discipline:Xl,number:eu,name:Xl,crew:Zo().max(2e7).optional()}))');
replaceOnce('cu=Fs({planningStocks:', 'cu=Fs({planningSuggestions:Zo().max(2e7).optional(),planningRoles:Ns(Xl).optional(),planningLabor:Ns(Fs({id:Xl,groupId:Xl,date:Zl,crew:Zo().max(2e7),allocations:Zo().max(2e7),at:Xl,supervisor:Xl,foreman:Xl,team:Xl})).optional(),planningLaborHistory:Zo().max(2e7).optional(),planningStocks:');
replaceOnce('servicePhase.planningStockId.', 'servicePhase.planningHours.planningCrew.planningCrewByDay.planningProductivity.planningRequiredProductivity.planningLaborShare.planningProductivityBasis.planningRateByDay.planningStockId.');
replaceOnce('function El(e,t){return e.teamBookings?.[t]||fl(e,t)?.booking||{hours:6,shift:`FULL`}}','function El(e,t){return e.teamBookings?.[t]||fl(e,t)?.booking||{hours:(e.planningHours||6)*(e.planningShift&&e.planningShift!==`FULL`?.5:1),shift:e.planningShift||`FULL`}}');
replaceOnce('function Dl(e,t,n){let r=', 'function Dl(e,t,n){if(!String(t||``).trim())return{total:0,am:0,pm:0,free:0,conflict:false,tasks:[]};let r=');
replaceOnce('free:Math.max(0,bc(6-i)),conflict:i>6.009||a>3.009||o>3.009','free:Math.max(0,bc((r.length?Math.max(...r.map(t=>t.planningHours||6)):6)-i)),conflict:i>(r.length?Math.max(...r.map(t=>t.planningHours||6)):6)+.009||a>(r.length?Math.max(...r.map(t=>t.planningHours||6)):6)/2+.009||o>(r.length?Math.max(...r.map(t=>t.planningHours||6)):6)/2+.009');
const laborDayStart=runtime.indexOf('(0,K.jsxs)(`section`,{className:`form-section`,children:[(0,K.jsx)(`h3`,{children:`Equipe: horas e turno`})',runtime.indexOf('function bF(',300000)),laborDayEnd=runtime.indexOf(',(0,K.jsxs)(`div`,{className:`day-summary`',laborDayStart);
if(laborDayStart<0||laborDayEnd<0)throw Error('Missing native labor section');
runtime=runtime.slice(0,laborDayStart)+'(0,K.jsx)(PCPPlanning.LaborDayLink,{taskId:e,iso:t})'+runtime.slice(laborDayEnd);
replaceOnce('LF=[{id:`projects`','LF=[{id:`workforce`,name:`Efetivo e equipes`,icon:e=>(0,K.jsx)(PCPPlanning.WorkforceIcon,e)},{id:`projects`');
replaceOnce('RF={projects:', 'RF={workforce:{title:`Efetivo e equipes`,subtitle:`Pessoas, formação de equipes e disponibilidade na programação.`},projects:');
replaceOnce('activeView:[`projects`,`stocks`','activeView:[`workforce`,`projects`,`stocks`');
replaceOnce('e.activeView===`projects`&&(0,K.jsx)', 'e.activeView===`workforce`&&(0,K.jsx)(PCPPlanning.WorkforcePage,{},t.projectId),e.activeView===`projects`&&(0,K.jsx)');
replaceOnce('case`calendar`:return', 'case`people-import`:return(0,K.jsx)(PCPPlanning.PeopleImport,{});case`workforce-team`:return(0,K.jsx)(PCPPlanning.WorkforceTeamEditor,{teamId:e.teamId},e.teamId||`new-team`);case`calendar`:return');
replaceOnce('planningHours:Cs().finite()', 'planningPeople:Zo().max(2e7).optional(),planningHours:Cs().finite()');
replaceOnce('planningSuggestions:Zo().max(2e7).optional(),', 'planningPeople:Zo().max(2e7).optional(),planningSuggestions:Zo().max(2e7).optional(),');
replaceOnce('name:Xl,crew:Zo().max(2e7).optional()}))', 'name:Xl,crew:Zo().max(2e7).optional(),memberIds:Zo().max(2e7).optional(),supervisor:Xl.optional(),foreman:Xl.optional()}))');
replaceOnce('servicePhase.planningHours.', 'servicePhase.planningPeople.planningHours.');
const bundle=await build({entryPoints:[path.join(root,'planning/ui.jsx')],bundle:true,format:'iife',globalName:'PCPPlanning',tsconfigRaw:{compilerOptions:{jsx:'react',jsxFactory:'PCPReact.createElement',jsxFragmentFactory:'PCPReact.Fragment'}},jsx:'transform',jsxFactory:'PCPReact.createElement',jsxFragment:'PCPReact.Fragment',target:'es2022',write:false,minify:false});
replaceOnce('case`calendar`:return','case`share`:return(0,K.jsx)(PCPPlanning.PlanningShare,{});case`calendar`:return');
runtime=runtime.replaceAll('Cadastros & planilhas','Cadastros do projeto').replaceAll('Planilhas de programação','Programações do projeto').replaceAll('Duplicar planilha atual','Duplicar programação atual').replaceAll('Nova planilha','Nova programação').replaceAll('Materiais programados / aplicados do dia','Ativos e aplicações do dia').replaceAll('Materiais programados / aplicados','Ativos e aplicações').replaceAll('PCP PRO 4.5','PCP PRO 4.7.5');
const entry='HF().catch(e=>';
replaceOnce(entry,bundle.outputFiles[0].text+'\n'+entry);
// Resource overbooking is informational in free planning, too; basic validation stays in place.
const conflictStart=runtime.indexOf('function Vl(e,t){'),conflictEnd=runtime.indexOf('function Hl(',conflictStart);
if(conflictStart<0||conflictEnd<0)throw Error('Missing validation boundary');
runtime=runtime.slice(0,conflictStart)+'function Vl(e,t){Ul(t);return [...Ol(t),...Uc(t).map(r=>`Revisar recurso ${r.res.name} em ${r.iso}: conflito de reserva. Data mantida.`)]}'+runtime.slice(conflictEnd);
await fs.writeFile(path.join(root,'planning/app.js'),(await transform(runtime,{minify:true,target:'es2022',charset:'utf8',legalComments:'eof'})).code);
let html=await fs.readFile(path.join(root,'index.html'),'utf8');
const moduleStart=html.indexOf('<script type="module">');
if(moduleStart>=0){const end=html.indexOf('</script>',moduleStart);html=html.slice(0,moduleStart)+html.slice(end+9);}
html=html.replace(/<script type="module" src="\.\/planning\/app\.js\?v=[a-f0-9]+"><\/script>/g,'').replace(/<link rel="stylesheet" href="\.\/planning\/planning\.css\?v=[a-f0-9]+">/g,'');
const hash=async file=>createHash('sha256').update(await fs.readFile(path.join(root,file))).digest('hex').slice(0,12);
const pos=html.lastIndexOf('</head>');
html=html.slice(0,pos)+`<script type="module" src="./planning/app.js?v=${await hash('planning/app.js')}"></script><link rel="stylesheet" href="./planning/planning.css?v=${await hash('planning/planning.css')}">`+html.slice(pos);
html=html.replace(/[ \t]+(?=\r?\n)/g,'');
await fs.writeFile(path.join(root,'index.html'),html);
console.log('Free planning, unified activity editor and compact timeline built.');
