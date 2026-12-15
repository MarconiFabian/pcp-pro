import {entriesFor,makeReport,fields,modes,fieldValue} from './dispatch-model.js';
import {sharePeriod,shareDate} from './share-model.js';
import {pcpToday,pcpAdd} from './model.js';
import {canonical,issueDate,rev,issuedFiles,registerIssue} from './report-issues.js';
const PCPReact=H;
const periods={day:'Dia',week:'Semana',next:'Próxima semana',month:'Mês',today:'A partir de hoje',free:'Personalizado'};
const titles={front:'Frente',local:'Local',discipline:'Disciplina',team:'Equipe',supervisor:'Supervisor',foreman:'Encarregado'};
const clean=s=>String(s).replace(/[^\p{L}\p{N} _.-]/gu,'_').slice(0,72).trim()||'Sem identificação';
const num=n=>n==null?'—':n.toLocaleString('pt-BR',{maximumFractionDigits:2});
const read=(key,def)=>{try{return JSON.parse(localStorage.getItem(key))||def}catch{return def}};
function logoImage(file){
 return new Promise((resolve,reject)=>{
  const image=new Image(),url=URL.createObjectURL(file);
  image.onload=()=>{URL.revokeObjectURL(url);const c=document.createElement('canvas'),scale=Math.min(1,400/image.width,180/image.height);c.width=Math.max(1,image.width*scale);c.height=Math.max(1,image.height*scale);c.getContext('2d').drawImage(image,0,0,c.width,c.height);resolve(c.toDataURL())};
  image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Imagem inválida.'))};image.src=url;
 });
}
function snapshot(rows){
 const out={};
 for(const r of rows){
  out[r.taskId+'|'+r.date]=canonical(r);
 }
 return out;
}
function revisions(report,prev){
 const current=snapshot(report.rows);
 if(prev){
  for(const r of report.rows){
   const id=r.taskId+'|'+r.date;
   if(current[id]!==prev[id])report.changes.push((id in prev?'Alterado':'Incluído')+' · '+shareDate(r.date)+' · '+r.activity+' · '+r.asset);
  }
  for(const id of Object.keys(prev))if(!(id in current))report.changes.push('Saiu da seleção · ID '+id.split('|')[0]+' · '+shareDate(id.split('|')[1]));
 }
 return current;
}
export function Dispatch({legacy}){
 const {store,data,project,sheet,projectScope,projectSheets}=G();
 const key='dispatch-v1:'+project.id+':'+sheet.id;
 const [form,update]=H.useState(()=>({model:'management',mode:'compare',period:'week',paper:'a4',group:'',stages:true,resources:true,author:'',...read(key,{}),anchor:data.referenceDate,until:pcpAdd(data.referenceDate>pcpToday()?data.referenceDate:pcpToday(),6),map:'',mapDate:data.referenceDate,shift:'FULL'}));
 const [logo,setLogo]=H.useState(()=>read('logo:'+project.id,''));
 const [busy,setBusy]=H.useState(false),[error,setError]=H.useState(''),[preview,setPreview]=H.useState(null),[selected,setSelected]=H.useState(0);
 const api=globalThis.PCPReports,account=api?.account();
 const [history,setHistory]=H.useState([]),[last,setLast]=H.useState(null);
 const [version,refresh]=H.useState(0),[receipt,setReceipt]=H.useState('');
 async function historyPage(before){
  const page=await api.list(project.id,before);
  if(account!==api.account())return;
  setHistory(old=>before?[...old,...page]:page);
  if(!before)setLast(page.length?await api.get(project.id,page[0].revision):null);
 }
 H.useEffect(()=>{
  setHistory([]);setLast(null);setReceipt('');
  if(account)historyPage().catch(e=>setError(e.message));
 },[account,project.id,version]);
 const change=patch=>{update(old=>({...old,...patch}));setPreview(null);setSelected(0);setError('')};
 H.useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview]);
 H.useEffect(()=>{setPreview(null)},[data.saveRevision]);
 const config=H.useMemo(()=>{
  try{
   const range=form.period==='next'?sharePeriod('week',pcpAdd(pcpToday(),7)):sharePeriod(form.period,form.anchor,form.until);
   const o={...form,...range,project:project.name,reference:data.referenceDate,scope:projectScope,sheets:projectSheets,logo,issued:new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})};
   const entries=entriesFor(sheet,o);
   const grouped=new Map();
   for(const e of entries){
    const label=form.group?(e[form.group]||'Sem identificação'):'Consolidado';
    if(!grouped.has(label))grouped.set(label,[]);grouped.get(label).push(e);
   }
   const files=[...grouped].map(([label,part])=>{
    const id=key+':rev:'+JSON.stringify([range.start,range.end,form.model,form.mode,form.group,label,...Object.keys(fields).map(k=>form[k]||'')]);
    const prev=last?.payload?.files?.find(x=>x.id===id);
    const report=makeReport(sheet,{...o,team:form.group?label:form.team,revision:'RASCUNHO'},part);
    revisions(report,prev?snapshot(prev.report.rows):null);
    return {report,label,id};
   });
   return {files,range};
  }catch(e){return {files:[],error:e.message}}
 },[form,sheet,project,data.referenceDate,data.saveRevision,logo,last]);
 const {files,range}=config;
 const current=files[selected]||files[0],report=current?.report;
 function select(name,label,items){
  return <label>{label}<select value={form[name]||''} onChange={e=>change({[name]:e.target.value})}>{Object.entries(items).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>;
 }
 function input(name,label,type='date'){return <label>{label}<input type={type} value={form[name]} onChange={e=>change({[name]:e.target.value})}/></label>}
 async function generate(format,previous=null){
  setBusy(true);setError('');
  try{
   const modulePath='./exports.js?dispatch';
   const {buildPdf,buildExcel,mapPng,zipSync}=await import(modulePath);
   let items=format==='preview'?[current]:files;
   const outputs={},ready=[];
   if(previous)items=issuedFiles(await api.get(project.id,previous.revision));
   for(const item of items){
    if(previous){ready.push(item);continue}
    const r={...item.report,issued:new Date().toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'})};
    if(form.map){
      const map=project.planningMaps.find(m=>m.id===form.map);
      if(form.mapDate<r.start||form.mapDate>r.end)throw Error('Selecione uma data da planta dentro do período.');
      r.map=await mapPng(map,form.mapDate,form.shift,[...new Set(r.rows.map(x=>x.team))]);
      r.mapLabel=map.name+' · '+shareDate(form.mapDate);
      if(!r.map)throw Error('Sem posição no mapa para '+item.label+'. Ajuste a data, o turno ou remova a planta.');
    }
    ready.push({...item,report:r});
   }
   items=ready;
   if(!previous&&format!=='preview'&&account){
    if(data.saveRevision!==store.getSnapshot().data.saveRevision)throw Error('Dados alterados. Atualize a prévia.');
    const issue=await registerIssue(api,project.id,ready,sheet.id);
    items=issuedFiles(issue);
    setReceipt('Revisão '+rev(issue.revision)+' · '+issueDate(issue.issued_at));
    refresh(v=>v+1);
   }
   for(const [index,item] of items.entries()){
    const r=item.report;
    const name=[String(index+1).padStart(2,'0'),clean(r.project),r.model==='field'?'Campo':'Gerencial',clean(item.label),r.start,r.end,r.revision==='RASCUNHO'?r.revision:'R'+r.revision].join('_');
    outputs[name+(format==='xlsx'?'.xlsx':'.pdf')]=await (format==='xlsx'?buildExcel:buildPdf)(r);
   }
   if(data.saveRevision!==store.getSnapshot().data.saveRevision)throw Error('Dados alterados. Atualize a prévia.');
   const [filename,bytes]=Object.entries(outputs)[0];
   const blob=new Blob([items.length>1?zipSync(outputs,{level:1}):bytes],{type:items.length>1?'application/zip':format==='xlsx'?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'application/pdf'});
   if(format==='preview'){setPreview({url:URL.createObjectURL(blob),pages:new TextDecoder('latin1').decode(bytes).match(/\/Type\s*\/Page\b/g)?.length});return}
   const first=items[0].report;
   EN(blob,items.length>1?['PCP',clean(first.project),first.start,first.revision,format].join('_')+'.zip':filename);
   try{
    const {anchor,until,map,mapDate,...prefs}=form;
    localStorage.setItem(key,JSON.stringify(prefs));localStorage.setItem('logo:'+project.id,JSON.stringify(logo));
   }catch{setError('Download iniciado. Preferências locais não salvas.')}
   setPreview(null);store.notify('Download iniciado · '+items.length+' documento(s)');
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 const close=()=>{if(!busy)store.open(null)};
 return <Qf wide title="Exportar programação" subtitle={project.name===sheet.name?project.name:project.name+' · '+sheet.name} onClose={close} footer={<div className="dispatch-actions">
  <button disabled={busy} onClick={close}>Fechar</button>
  <button disabled={busy||!report} onClick={()=>generate('preview')}>Visualizar PDF</button>
  {['xlsx','pdf'].map(f=><button className="pcp-primary" key={f} disabled={busy||!report} onClick={()=>generate(f)}>{f==='pdf'?'Baixar PDF':'Baixar Excel'}{files.length>1?' · ZIP':''}</button>)}
 </div>}>
 <div className="dispatch"><fieldset disabled={busy}>
  <div className="dispatch-actions">{[['management','Gerencial'],['field','Operacional']].map(([id,title])=><button key={id} aria-pressed={form.model===id} onClick={()=>change({model:id,mode:id==='field'?'pending':'compare',group:id==='field'?'team':''})}>{title}</button>)}</div>
  <div className="dispatch-controls">
   {select('period','Período',periods)}
   {!['today','next'].includes(form.period)&&input('anchor',form.period==='free'?'Início':'Data de referência')}
   {['today','free'].includes(form.period)&&input('until','Fim')}
   {select('mode','Quantidades',modes)}
   {select('group','Separar arquivos',{'':'Consolidado',team:'Por equipe',supervisor:'Por supervisor',foreman:'Por encarregado'})}
   {select('paper','Formato PDF',{a4:'A4',a3:'A3','16:9':'Apresentação 16:9'})}
   {input('author','Emitido por','text')}
  </div>
  <details><summary>Filtros, recursos e identidade visual</summary><div className="dispatch-controls">
   {Object.keys(fields).map(k=><PCPReact.Fragment key={k}>{select(k,titles[k],Object.fromEntries([['','Todos'],...[...new Set(sheet.tasks.map(t=>fieldValue(t,k)).filter(Boolean))].sort().map(v=>[v,v])]))}</PCPReact.Fragment>)}
   {['resources','stages'].map(k=><label key={k}><span><input type="checkbox" checked={form[k]} onChange={e=>change({[k]:e.target.checked})}/>{k==='resources'?' Recursos':' Etapas e andaimes'}</span></label>)}
   <label>Logotipo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e=>{const f=e.target.files[0];if(f)try{setLogo(await logoImage(f));setPreview(null)}catch(err){setError(err.message)}}}/></label>
   {logo&&<button onClick={()=>{setLogo('');setPreview(null)}}>Remover logotipo</button>}
   {select('map','Planta',Object.fromEntries([['','Sem mapa'],...(project.planningMaps||[]).map(m=>[m.id,m.name])]))}
   {form.map&&<>{input('mapDate','Data do mapa')}{select('shift','Turno da planta',{FULL:'Integral',AM:'Manhã',PM:'Tarde'})}</>}
  </div></details>
  {range&&<p>{shareDate(range.start)} a {shareDate(range.end)} · {files.length} documento(s) · {account?'PDF e Excel do mesmo conteúdo compartilham a revisão do projeto.':'Rascunho local. Conecte a programação à nuvem para emitir uma revisão oficial.'}</p>}
  {files.length>1&&<label>Documento em prévia<select value={selected} onChange={e=>{setSelected(Number(e.target.value));setPreview(null)}}>{files.map((f,i)=><option key={i} value={i}>{f.label}</option>)}</select></label>}
 </fieldset>
 {receipt&&<p role="status">Última emissão · {receipt}</p>}
 {account&&<details><summary>Histórico de emissões do projeto</summary>
 <button disabled={busy} onClick={()=>refresh(v=>v+1)}>Atualizar histórico</button>
 {history.map(entry=>{
  const m=entry.payload.meta;
  return <p key={entry.revision}><b>Rev. {rev(entry.revision)}</b> · {issueDate(entry.issued_at)} · {m.schedule} · {m.model==='field'?'Campo':'Gerencial'} · {shareDate(m.start)} a {shareDate(m.end)} · {m.author||'Conta'} ({entry.author.slice(0,8)}){' '}
   <button disabled={busy} onClick={()=>generate('pdf',entry)}>PDF</button>{' '}
   <button disabled={busy} onClick={()=>generate('xlsx',entry)}>Excel</button></p>;
 })}
 {history.length>0&&history.length%50===0&&<button disabled={busy} onClick={()=>historyPage(history.at(-1).revision).catch(e=>setError(e.message))}>Mais antigas</button>}
 </details>}
 {busy&&<p role="status">Preparando documento…</p>}
 {(error||config.error||!report)&&<p role="alert">{error||config.error||'Nenhum serviço no período com os filtros escolhidos.'}</p>}
 {report&&<><strong>{current.label} · Rev. {report.revision} · {report.summary.activities} atividade(s) · {report.warnings.length} aviso(s)</strong>
 {report.warnings.length+report.changes.length>0&&<details><summary>Avisos e mudanças desde a emissão anterior</summary>{[...report.warnings,...report.changes].map((m,i)=><p key={i}>{m}</p>)}</details>}
 {preview?<><a href={preview.url} target="_blank" rel="noreferrer">Abrir PDF em outra aba {preview.pages?' · '+preview.pages+' pág.':''}</a><iframe title="Prévia do PDF" src={preview.url}/></>:<div className="dispatch-table"><table><thead><tr>{['Data','Equipe','Atividade / ativo','Base','Vigente','Real','Saldo','Un.'].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{report.rows.map((r,i)=><tr key={i}><td>{shareDate(r.date)}</td><td>{r.team}</td><td>{r.activity}{r.activity!==r.asset?' · '+r.asset:''}</td><td>{num(r.baseline)}</td><td>{num(r.planned)}</td><td>{num(r.actual)}</td><td>{num(r.pending)}</td><td>{r.unit}</td></tr>)}</tbody></table></div>}</>}
 <details><summary>Modelos anteriores e WhatsApp</summary>{legacy}</details></div>
 </Qf>;
}
