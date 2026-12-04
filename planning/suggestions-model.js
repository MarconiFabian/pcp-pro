const clean=s=>String(s||'').trim().replace(/\s+/g,' ');
const key=s=>clean(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR');
const unique=values=>[...new Map(values.filter(Boolean).map(v=>[key(v),clean(v)])).values()].filter(Boolean).sort((a,b)=>a.localeCompare(b,'pt-BR'));
export function rememberSuggestions(sheet,form,assets=[]){
 const rows=JSON.parse(sheet.planningSuggestions||'[]');
 for(const [kind,value,front] of [['activity',form.atividade],['supervisor',form.supervisor],['foreman',form.foreman],['front',form.frente],['local',form.localAtividade,form.frente],...assets.flatMap(a=>[['asset',a.name],['unit',a.unit]])]){
  const text=clean(value);if(!text)continue;const row={kind,value:text,...(kind==='local'?{front:clean(front)}:{})};if(!rows.some(x=>x.kind===kind&&key(x.value)===key(text)&&(kind!=='local'||key(x.front)===key(front))))rows.push(row);
 }
 sheet.planningSuggestions=JSON.stringify(rows);
}
export function projectSuggestions(sheets,front=''){
 const values={activity:[],supervisor:[],foreman:[],front:[],local:[],asset:[],unit:[]};
 for(const sheet of sheets){
  const add=(kind,value,area)=>{if(values[kind]&&(kind!=='local'||!front||key(area)===key(front)))values[kind].push(value);};
  for(const row of JSON.parse(sheet.planningSuggestions||'[]'))add(row.kind,row.value,row.front);
  for(const area of sheet.locations||[])add('front',area);
  for(const t of sheet.tasks||[]){add('activity',t.serviceGroupName||t.atividade);add('supervisor',t.planningSupervisor);add('foreman',t.planningForeman);add('front',t.frente);add('local',t.localAtividade,t.frente);if(t.planningAssetId)add('asset',t.serviceName);for(const a of t.planningAssets||[])add('asset',a.name);add('unit',t.unit);}
  for(const stock of sheet.planningStocks||[]){add('front',stock.front);add('local',stock.local,stock.front);add('unit',stock.unit);}
 }
 return Object.fromEntries(Object.entries(values).map(([k,v])=>[k,unique(v)]));
}
