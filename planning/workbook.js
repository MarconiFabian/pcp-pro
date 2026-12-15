import ExcelJS from 'exceljs';
const ink='FF134C43',sand='FFAC8043',pale='FFE7F1ED',white='FFFFFFFF';
const fill=argb=>({type:'pattern',pattern:'solid',fgColor:{argb}});
const date=d=>d?new Date(d+'T00:00:00Z'):null;
const fmt=d=>d.split('-').reverse().join('/');
function label(r){return r.model==='field'?'Execução em campo':'Programação gerencial'}
export async function buildExcel(r){
 const wb=new ExcelJS.Workbook();
 wb.creator=r.author||'PCP PRO';wb.calcProperties.fullCalcOnLoad=true;
 function table(name,headers,values,widths=[],landscape=true){
  const ws=wb.addWorksheet(name,{views:[{state:'frozen',xSplit:1,ySplit:4,showGridLines:false}],pageSetup:{paperSize:r.paper==='a3'?8:9,orientation:landscape?'landscape':'portrait',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:4',margins:{top:.35,bottom:.5,left:.28,right:.28,header:.15,footer:.2}}});
  ws.headerFooter.oddFooter='&LPCP PRO   ·   '+String(r.revision).replaceAll('&','&&')+'&R&P / &N';
  const titles=[label(r)+'   /   '+name,r.project+'   ·   '+r.schedule+'   |   '+fmt(r.start)+' a '+fmt(r.end),[r.team,r.revision,r.author,r.issued].filter(Boolean).join('   ·   ')];
  for(const [i,title] of titles.entries()){
   ws.mergeCells(i+1,1,i+1,headers.length);
   const cell=ws.getCell(i+1,1);cell.value=title;cell.fill=fill(i===0?ink:pale);
   cell.font={name:'Calibri',size:i?11:15,bold:i<2,color:{argb:i===0?white:ink}};
   cell.alignment={indent:1,vertical:'middle',wrapText:true};
   ws.getRow(i+1).height=i===0?31:29;
  }
  const header=ws.addRow(headers);header.height=32;
  header.eachCell((c,i)=>{ws.getColumn(i).width=widths[i-1]||18;c.fill=fill(ink);c.font={bold:true,color:{argb:white},size:10};c.alignment={vertical:'middle',horizontal:'center',wrapText:true}});
  for(const v of values){
   const row=ws.addRow(v);let lines=1;
   for(let i=1;i<=headers.length;i++){
    const c=row.getCell(i);
    c.fill=fill(row.number%2?pale:white);
    c.font={name:'Calibri',size:11,color:{argb:'FF213E36'}};
    c.alignment={vertical:'middle',wrapText:true,indent:1};
    if(c.value instanceof Date)c.numFmt='dd/mm/yyyy';
    if(typeof c.value==='number'||c.formula)c.numFmt='#,##0.00';
    if(typeof c.value==='string')lines=Math.max(lines,c.value.split('\n').reduce((n,s)=>n+Math.ceil(s.length/Math.max(4,(ws.getColumn(i).width-3)*.8)),0));
   }
   row.height=Math.min(405,Math.max(24,lines*16+7));
  }
  if(values.length)ws.autoFilter={from:{row:4,column:1},to:{row:values.length+4,column:headers.length}};
  return ws;
 }
 const rows=r.rows,s=r.summary;
 if(r.model==='management'){
  const summary=table('Resumo',['Indicador','Valor','Critério'],[
   ['Atividades',s.activities,'Agrupadas por atividade, considerando o período e os filtros'],
   ['Metas atendidas',s.complete,'Todas as metas diárias do período foram atendidas'],
   ['Com atraso',s.late,'Saldo diário anterior à referência'],
   ['Previsto (%)',s.plannedPct,'Acumulado até '+fmt(r.cutoff)],
   ['Executado (%)',s.actualPct,'Acumulado até '+fmt(r.cutoff)],
   ['Desvio (p.p.)',{formula:'B9-B8',result:s.actualPct-s.plannedPct},'Realizado menos previsto'],
   ['HH previstos',s.hh,'Grupos com efetivo informado, uma vez por dia'],
   ['HHT confirmados',s.actualHH,'Somente apontamentos confirmados'],
   ['Término estimado',date(s.finish),s.finish?'Projeção pelo ritmo diário observado':'Sem histórico suficiente ou há atividade pausada'],
   ...r.warnings.map(w=>['Atenção',null,w])
  ],[31,21,71]);
  if(r.logo)summary.addImage(wb.addImage({base64:r.logo,extension:'png'}),{tl:{col:2.78,row:0},ext:{width:68,height:36}});
  const groups=new Map();
  for(const x of rows){const key=x.taskId;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(x)}
  const days=[...new Set(rows.map(x=>x.date))];
  for(let i=0;i<days.length;i+=14){
   const slice=days.slice(i,i+14),lines=[];
   for(const items of groups.values()){
    const part=items.filter(x=>slice.includes(x.date));if(!part.length)continue;
    const x=part[0],byDate=new Map(part.map(x=>[x.date,x]));
    for(const [k,l] of [['planned','P'],['actual','R'],['pending','Saldo']]){
     const values=slice.map(d=>byDate.get(d)?.[k]??null),n=lines.length+5;
     lines.push([x.activity,x.asset,x.team,x.unit,l,...values,values.every(v=>v==null)?null:{formula:'SUM(F'+n+':'+String.fromCharCode(69+slice.length)+n+')',result:values.reduce((a,b)=>a+(b||0),0)}]);
    }
   }
   const ws=table('Cronograma '+(i/14+1),['Atividade','Ativo','Equipe','Un.','P / R',...slice.map(d=>fmt(d).slice(0,5)),'Total'],lines,[35,24,20,9,10,...slice.map(()=>11),13]);
   ws.views=[{state:'frozen',xSplit:5,ySplit:4}];
   ws.addConditionalFormatting({ref:'F5:'+String.fromCharCode(70+slice.length)+(lines.length+4),rules:[{type:'expression',formulae:['AND($E5="Saldo",F5>0)'],style:{fill:fill('FFFFE4CC')}}]});
  }
  table('Quantitativos',['Ativo','Local','Un.','Escopo','Executado','Reservado','Livre'],r.balances.map(x=>[x.name,x.area,x.unit,x.total,x.executed,x.pending,x.available]),[30,34,10]);
  table('Efetivo',['Data','Função','Pessoas','HH previstos'],r.histogram.map(x=>[date(x.date),x.role,x.count,x.hh]),[18,45,20,20]);
  table('Equipes',['Equipe','Supervisor','Encarregado','Formação'],[...new Set(rows.map(x=>JSON.stringify([x.team,x.supervisor,x.foreman,x.crew])))].map(x=>JSON.parse(x)),[25,26,26,54]);
  table('Produtividade',['Data','Serviço','Ativo','Unidade','Índice previsto','Índice realizado','HH da equipe¹','HHT confirmado¹'],rows.map(x=>[date(x.date),x.activity,x.asset,'HH/'+x.unit,x.rate,x.actualRate,x.hh,x.actualHH]),[16,32,22,12]).addRow(['¹ Uma vez por grupo e data']);
  table('Recursos',['Data','Jornada','Equipe','Local','Atividade','Reservas'],rows.filter(x=>x.resources).map(x=>[date(x.date),x.shift,x.team,x.local,x.activity,x.resources]),[15,18,20,23,31,38]);
  table('Restrições',['Data','Equipe','Atividade','Ocorrência'],rows.filter(x=>x.issue).map(x=>[date(x.date),x.team,x.activity,x.issue]),[18,24,42,50]);
  table('Curva S',['Data','Previsto acumulado (%)','Realizado acumulado (%)'],r.curve.map(x=>[date(x.date),x.planned,x.executed]),[19,36,36]);
 }else{
  const teams=[...new Set(rows.map(x=>x.team))];
  for(const [i,team] of teams.entries()){
   const part=rows.filter(x=>x.team===team);
   const ws=table('Equipe '+(i+1),['Data','Jornada','Frente e local','Atividade e etapa','Instrução','Recursos','Apontar','Observações'],part.map(x=>[date(x.date),x.shift,[x.front,x.local].join(' · '),[x.activity,x.phase,x.description].filter(Boolean).join('\n'),x.action,x.resources,null,null]),[16,16,22,32,32,18,13,19]);
   ws.getCell('A1').value='Execução em campo   /   '+team;
   for(const line of new Set(part.map(x=>[x.supervisor||'—',x.foreman||'—',x.crew||'—'].join(' · ')))){
    const footer=ws.addRow(['Supervisor · Encarregado · Formação     '+line]);ws.mergeCells(footer.number,1,footer.number,8);footer.height=34;footer.getCell(1).alignment={wrapText:true};
   }
   ws.addRow(['Visto',null,'Encarregado',null,'Supervisor']);
  }
 }
 const detail=table(r.model==='field'?'Metas diárias':'Base diária',['Data','Equipe','Supervisor','Encarregado','Frente','Local','Disciplina','Atividade','Ativo','Etapa','Jornada','Un.','Linha de base','Vigente','Executado','Saldo','Instrução','ID'],rows.map(x=>[date(x.date),x.team,x.supervisor,x.foreman,x.front,x.local,x.discipline,x.activity,x.asset,x.phase,x.shift,x.unit,x.baseline,x.planned,x.actual,x.pending,x.action,String(x.taskId)]),[15,22,22,22,18,23,19,38,25,20,18,10,15,14,15,14,40,12]);
 detail.getColumn(16).font={bold:true,color:{argb:sand}};
 if(r.changes.length)table('Revisão',['Item','Alteração'],r.changes.map((c,i)=>[i+1,c]),[14,105]);
 if(r.map){const map=table('Mapa',['Equipe','Planta'],[[r.team||'Todas',r.mapLabel]],[28,85]);map.addImage(wb.addImage({base64:r.map,extension:'png'}),'A6:B34')}
 return new Uint8Array(await wb.xlsx.writeBuffer());
}
