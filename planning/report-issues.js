export const issueDate=iso=>new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'});
export const rev=n=>String(n).padStart(2,'0');
// JSONB can reorder object keys. Preserve array order (the printed row order).
export const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
 ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function requestFor(payload){
 const bytes=new TextEncoder().encode(canonical(payload));
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}
export function issuePayload(items,sheetId){
 const {project,schedule,start,end,author,model,mode,logo}=items[0].report;
 const meta={project,schedule,start,end,author,model,mode,sheetId,count:items.length};
 const files=items.map(({label,id,report})=>{
  const {issued,revision,changes,logo,...content}=report;
  return {label,id,report:content};
 });
 return {meta,files,logo};
}
export function issuedFiles(issue){
 const {payload,issued_at,revision}=issue;
 return payload.files.map(({label,id,report},i)=>({label,id,report:{...report,logo:payload.logo,
  changes:payload.changes?.[i]||[],issued:issueDate(issued_at),revision:rev(revision)}}));
}
export async function registerIssue(api,project,items,sheetId){
 const payload=issuePayload(items,sheetId);
 const key=await requestFor(payload);
 const issue=await api.issue(project,key,{...payload,changes:items.map(x=>x.report.changes)});
 if(!issue?.revision||issue.request_id!==key||!issue.payload?.files)throw Error('Emissão sem confirmação do banco. Tente novamente.');
 return issue;
}
