import {build,transform} from 'esbuild';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
let runtime=await fs.readFile(path.join(root,'planning/legacy-runtime.js'),'utf8');
function replaceOnce(before,after){if(runtime.split(before).length!==2)throw Error('Planning anchor not unique: '+before.slice(0,90));runtime=runtime.replace(before,after);}
function replaceFunction(name,nextName,replacement){const start=runtime.indexOf('function '+name+'(',300000),end=runtime.indexOf('function '+nextName+'(',start);if(start<0||end<0)throw Error('Missing planning function '+name);runtime=runtime.slice(0,start)+replacement+runtime.slice(end);}
replaceFunction('LP','RP','function LP(e){return (0,K.jsx)(PCPPlanning.Timeline,e)}');
replaceFunction('gF','_F','function gF(e){return (0,K.jsx)(PCPPlanning.ActivityEditor,e)}');
// Free sequencing: links are retained for information, never used to force dates.
replaceOnce('function ul(e,t,n,r=!1){Ul(e);','function ul(e,t,n,r=!1){Ul(e);return [];');
// Keep the original body unreachable for a narrow, auditable compatibility patch.
replaceOnce('function ql(e,t,n){for','function ql(e,t,n){return;for');
replaceOnce('servicePhase:Us([`EXECUTION`,`PREPARATION`,`FABRICATION`]).optional(),','servicePhase:Us([`EXECUTION`,`PREPARATION`,`FABRICATION`]).optional(),planningDescription:Xl.optional(),planningExecutionScheduled:Ds().optional(),planningSupervisor:Xl.optional(),planningForeman:Xl.optional(),planningTeamId:Xl.optional(),planningShift:Us([`FULL`,`AM`,`PM`]).optional(),planningPreviousResponsible:Xl.optional(),planningActivityModel:Ds().optional(),planningAssets:Ns(Fs({id:Xl,name:Xl.min(1),unit:Xl.min(1),qty:Ql})).max(1000).optional(),');
replaceOnce('cu=Fs({standardPending:','cu=Fs({planningTeams:Ns(Fs({id:Xl,discipline:Xl,number:eu,name:Xl})).max(10000).optional(),planningTrash:Ns(Fs({id:Xl,deletedAt:Xl,payload:Zo().max(2e7),links:Zo().max(2e7)})).max(10000).optional(),standardPending:');
replaceOnce('servicePhase.serviceDependencies.atividade','servicePhase.planningDescription.planningExecutionScheduled.planningSupervisor.planningForeman.planningTeamId.planningShift.planningPreviousResponsible.planningActivityModel.planningAssets.serviceDependencies.atividade');
replaceOnce('[e.atividade,e.frente,e.disciplina,e.responsavel,e.localAtividade,e.localNotes]','[e.atividade,e.serviceName,e.planningDescription,e.planningSupervisor,e.planningForeman,...(e.planningAssets||[]).map(a=>a.name),e.frente,e.disciplina,e.responsavel,e.localAtividade,e.localNotes]');
replaceOnce('y=t[0]?.sub===`SEMANA`?114:66','y=t[0]?.sub===`SEMANA`?94:52');
replaceOnce('metaWidth:u=330,rowHeight:d})','metaWidth:u=330,rowHeight:d,mobileMetaWidth:PCPmobileWidth=205})');
replaceOnce('let g=f?Math.min(205,u):u','let g=f?Math.min(PCPmobileWidth,u):u');
// All existing launch points lead to the same activity form.
replaceOnce('case`services`:return(0,K.jsx)(oF,{taskId:e.taskId},e.taskId);','case`services`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
replaceOnce('case`materials`:return(0,K.jsx)(cF,{taskId:e.taskId,iso:e.iso},`${e.taskId}-${e.iso}`);','case`materials`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
replaceOnce('case`scaffolds`:return(0,K.jsx)(yF,{taskId:e.taskId},e.taskId);','case`scaffolds`:return(0,K.jsx)(gF,{taskId:e.taskId},e.taskId);');
const bundle=await build({entryPoints:[path.join(root,'planning/ui.jsx')],bundle:true,format:'iife',globalName:'PCPPlanning',tsconfigRaw:{compilerOptions:{jsx:'react',jsxFactory:'PCPReact.createElement',jsxFragmentFactory:'PCPReact.Fragment'}},jsx:'transform',jsxFactory:'PCPReact.createElement',jsxFragment:'PCPReact.Fragment',target:'es2022',write:false,minify:false});
runtime=runtime.replaceAll('Materiais programados / aplicados do dia','Ativos e aplicações do dia').replaceAll('Materiais programados / aplicados','Ativos e aplicações').replaceAll('PCP PRO 4.5','PCP PRO 4.7.3');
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
