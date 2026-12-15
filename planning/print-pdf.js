import { jsPDF } from 'jspdf';

const colors={ink:'#143B37',muted:'#435E5A',green:'#167461',blue:'#2D6594',orange:'#9D5418',purple:'#684A92',paper:'#FFFFFF',line:'#D7E3E0',stripe:'#F0F6F4',amber:'#D3AB5B',red:'#A4382E'};
const shiftName=s=>({AM:'Manhã',PM:'Tarde',FULL:'Jornada integral'})[s]||s||'';
const modeLabels={pending:'Saldo a executar',plan:'Programação vigente',baseline:'Linha de base',compare:'Previsto e realizado'};
const dateText=d=>d?d.split('-').reverse().join('/'):'—';
const num=n=>n==null||n===''?'—':Number(n).toLocaleString('pt-BR',{maximumFractionDigits:n!==0&&Math.abs(n)<.01?6:2});
const pct=n=>n==null?'—':num(n)+'%';
const join=(...parts)=>parts.filter(Boolean).join(' · ');
const place=r=>r.front===r.local?r.front:join(r.front,r.local);
const text=s=>String(s??'').normalize('NFC').replace(/[\u2010-\u2015\u2212]/g,'-').replace(/\u2192/g,'até').replace(/[\t\r]+/g,' ').replace(/[^\x0a\x20-\xff]/gu,'?');
const phaseInk=p=>/andaime/i.test(p)?colors.blue:/prepara/i.test(p)?colors.purple:/fabrica/i.test(p)?colors.orange:colors.green;
function group(items,key){
  const map=new Map();
  for(const item of items){
    const k=key(item);
    if(!map.has(k))map.set(k,[]);
    map.get(k).push(item);
  }
  return map;
}
function bucket(items,keys){
  return [...group(items,item=>JSON.stringify(keys.map(k=>item[k]))).values()];
}

// The caller supplies only stored images and the team IDs/names in this export.
export async function mapPng(map,date,shift,team=''){
  if(!map||!/^data:image\/(png|jpeg|webp);base64,/i.test(map.image))return null;
  const norm=s=>String(s||'').trim().toLocaleLowerCase('pt-BR');
  const teams=new Set((Array.isArray(team)?team:[team]).map(norm));
  const positions=[];
  for(const [slot,pins] of Object.entries(map.slots||{})){
    const [d,s]=slot.split('|');
    if(d!==date||(shift&&shift!=='FULL'&&s!=='FULL'&&shift!==s))continue;
    for(const pin of pins){
      if(team&&!teams.has(norm(pin.teamId))&&!teams.has(norm(pin.name)))continue;
      positions.push({...pin,label:join(pin.name,s==='FULL'?'':shiftName(s))});
    }
  }
  if(!positions.length)return null;
  const plant=new Image();
  plant.src=map.image;
  await plant.decode();
  const canvas=document.createElement('canvas');
  const scale=Math.min(2400/plant.naturalWidth,1750/plant.naturalHeight);
  const w=Math.max(1,Math.round(plant.naturalWidth*scale)),h=Math.max(1,Math.round(plant.naturalHeight*scale));
  canvas.width=2400;canvas.height=h+80+Math.ceil(positions.length/3)*58;
  const g=canvas.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);
  g.drawImage(plant,(canvas.width-w)/2,0,w,h);
  g.textBaseline='middle';
  g.fillStyle=colors.ink;g.font='bold 34px sans-serif';
  g.fillText(join(map.name,dateText(date),shiftName(shift)),18,h+40,2350);
  const marks=[];
  for(const [i,pin] of positions.entries()){
    const x=(canvas.width-w)/2+pin.x*w,y=pin.y*h;
    let cx=Math.max(34,Math.min(2366,x)),cy=Math.max(34,Math.min(h-34,y));
    for(let offset=1;offset<400&&marks.some(m=>Math.hypot(m.x-cx,m.y-cy)<65);offset++){
      cx=Math.max(34,Math.min(2366,x+Math.cos(offset*2.4)*Math.sqrt(offset)*43));
      cy=Math.max(34,Math.min(h-34,y+Math.sin(offset*2.4)*Math.sqrt(offset)*43));
    }
    marks.push({x:cx,y:cy});
    g.strokeStyle=colors.ink;g.lineWidth=5;g.beginPath();g.moveTo(x,y);g.lineTo(cx,cy);g.stroke();
    g.fillStyle=colors.green;g.beginPath();g.arc(cx,cy,31,0,Math.PI*2);g.fill();
    g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.textAlign='center';g.font='bold 32px sans-serif';
    g.fillText(String(i+1),cx,cy,48);
    g.textAlign='left';g.fillStyle=colors.ink;g.font='32px sans-serif';
    g.fillText((i+1)+'   '+pin.label,18+800*(i%3),h+100+Math.floor(i/3)*58,765);
  }
  return canvas.toDataURL('image/png');
}

export async function buildPdf(report){
  const {rows,summary:s,model,mode,project,schedule,start,end,histogram=[]}=report;
  if(!rows?.length)throw Error('Não há programação para os filtros selecionados.');
  const field=model==='field',screen=report.paper==='16:9',horizontal=!field||screen;
  const pdf=new jsPDF({orientation:horizontal?'landscape':'portrait',format:screen?[960,540]:report.paper==='a3'?'a3':'a4',unit:'pt',compress:true,putOnlyUsedFonts:true});
  const W=pdf.internal.pageSize.getWidth(),H=pdf.internal.pageSize.getHeight(),left=32,right=W-left,area=W-2*left,bottom=H-45;
  const period=start===end?dateText(start):dateText(start)+' a '+dateText(end);
  const docName=field?'Programação operacional':'Programação gerencial';
  pdf.setProperties({title:text(join(docName,project,period)),author:text(report.author||'PCP PRO')});
  let y=0,pageCount=0,section='',subtitle='';
  function font(size,bold=false){
    pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);
  }
  function draw(x,top,label,size=10,bold=false,color=colors.ink,align='left',max=0){
    font(size,bold);
    const val=text(label),measure=pdf.getTextWidth(val);
    pdf.setTextColor(color);
    pdf.text(val,x,top,{align,horizontalScale:max&&measure>max?max/measure:1});
  }
  function box(x,top,w,h,bg){
    pdf.setFillColor(bg);pdf.rect(x,top,w,h,'F');
  }
  function rule(x,top,w){box(x,top,w,.7,colors.line);}
  function page(title=section,detail=subtitle){
    if(pageCount++)pdf.addPage();
    section=title;subtitle=detail;
    box(0,0,W,5,colors.green);box(left,22,9,9,colors.amber);
    draw(left+15,30,'PCP PRO',10,true);
    let nameX=left+80;
    if(report.logo){
      const image=pdf.getImageProperties(report.logo),scale=Math.min(55/image.width,22/image.height);
      pdf.addImage(report.logo,'PNG',nameX,15,image.width*scale,image.height*scale,'logo');
      nameX+=image.width*scale+10;
    }
    draw(nameX,30,join(project,project===schedule?'':schedule),10,false,colors.muted,'left',right-nameX-160);
    draw(right,30,'REV. '+(report.revision||'01')+'   /   '+(report.issued||''),8.8,true,colors.muted,'right',153);
    draw(left,61,title,21,true,colors.ink,'left',area-195);
    draw(right,60,period,11,true,colors.green,'right',186);
    y=73;
    if(detail){
      font(10);
      for(const line of pdf.splitTextToSize(text(detail),area).slice(0,4)){
        draw(left,y+8,line,10,false,colors.muted);y+=13;
      }
      y+=6;
    }
  }
  function ensure(height){if(y+height>bottom)page();}
  function heading(label,min=45){
    ensure(26+min);draw(left,y+15,label,13,true);y+=26;
  }
  // Column widths are proportions, including in A3 and screen output.
  // Rows stay intact whenever possible. Long notes continue below the repeated header.
  function table(columns,records,opts={}){
    if(!records.length)return;
    const size=opts.size||10,step=size*1.25,total=columns.reduce((n,c)=>n+c[1],0);
    const cols=columns.map(([label,weight,align='left'])=>({label,w:area*weight/total,align}));
    function head(){
      box(left,y,area,23,colors.ink);
      let x=left;
      for(const {label,w,align} of cols){
        draw(x+(align==='right'?w-7:7),y+15,label,9,true,colors.paper,align,w-14);
        x+=w;
      }
      y+=23;
    }
    ensure(58);head();
    for(const [index,record] of records.entries()){
      const values=Array.isArray(record)?record:record.values;
      const lines=cols.map(({w},i)=>{
        font(size,i===0||record.strong);
        return pdf.splitTextToSize(text(values[i]),w-16);
      });
      let remaining=Math.max(1,...lines.map(a=>a.length));
      if(y+remaining*step+12>bottom&&y>125&&remaining*step+12<=bottom-150){page();head();}
      while(remaining){
        if(y+step+12>bottom){page();head();}
        const count=Math.min(remaining,Math.floor((bottom-y-12)/step)),height=step*count+12;
        let x=left;
        if(index%2===0)box(x,y,area,height,colors.stripe);
        if(record.accent)box(x,y,3,height,record.accent);
        for(const [i,{w,align}] of cols.entries()){
          if(record.shades?.[i])box(x+1,y+1,w-2,height-2,record.shades[i]);
          const cell=lines[i].splice(0,count);
          cell.forEach((str,n)=>draw(x+(align==='right'?w-7:7),y+size+5+n*step,str,size,i===0||record.strong,record.inks?.[i]||colors.ink,align,w-14));
          x+=w;
        }
        y+=height;rule(left,y,area);remaining-=count;
      }
    }
    y+=12;
  }

  function summary(){
    page('Visão gerencial',join('Avanço acumulado das atividades selecionadas',report.cutoff&&'até '+dateText(report.cutoff),modeLabels[mode]));
    const metrics=[['Atividades',num(s.activities)],['Metas atendidas',num(s.complete)],['Em atraso',num(s.late)],['Término previsto',dateText(s.finish)],['HH previstos',num(s.hh)],['HH realizados',num(s.actualHH)]];
    const span=(area+7)/metrics.length;
    metrics.forEach(([label,value],i)=>{
      const x=left+i*span;
      box(x,y,span-7,61,colors.stripe);
      draw(x+10,y+17,label,10,false,colors.muted);
      draw(x+10,y+43,value,18,true,i===2&&s.late?colors.red:colors.ink,'left',span-27);
    });
    y+=78;
    const delta=s.actualPct!=null&&s.plannedPct!=null?s.actualPct-s.plannedPct:null;
    draw(left,y+11,'Avanço físico',13,true);
    draw(right,y+11,'Desvio   '+(delta==null?'—':(delta>0?'+':'')+num(delta)+' p.p.'),11,true,delta<0?colors.red:colors.green,'right');
    y+=24;
    for(const [name,n,color] of [['Previsto',s.plannedPct,colors.blue],['Realizado',s.actualPct,colors.green]]){
      draw(left,y+10,name,10);box(left+75,y,area-144,11,colors.stripe);
      if(n>0)box(left+75,y,(area-144)*Math.min(100,n)/100,11,color);
      draw(right,y+10,pct(n),11,true,color,'right');y+=21;
    }
    heading('Produção no período · metas vigentes');
    table([['Ativo',34],['Unidade',10],['Programado',15,'right'],['Executado',15,'right'],['Saldo',13,'right'],['Atendimento',15,'right']],s.units.map(u=>[u.asset,u.unit,num(u.planned),num(u.actual),num(u.pending),u.planned>0&&u.actual!=null?pct(u.actual/u.planned*100):'—']));
    if(report.balances?.length){
      heading('Quantitativos atuais do projeto · todas as programações');
      table([['Ativo',24],['Área',20],['Unidade',10],['Total',12,'right'],['Executado',12,'right'],['Reservado',12,'right'],['Disponível',12,'right']],report.balances.map(b=>({values:[b.name,b.area,b.unit,num(b.total),num(b.executed),num(b.pending),num(b.available)],inks:{6:b.available<0?colors.red:colors.ink}})));
    }
    const notes=[...new Set([...report.warnings||[],...rows.filter(r=>r.issue).map(r=>join(dateText(r.date),r.activity,r.issue))])];
    if(notes.length){
      heading('Pontos de atenção');
      table([['Restrições e observações',1]],notes.map(v=>({values:[v],accent:colors.orange})));
    }
    if(report.changes?.length){
      heading('Alterações desta revisão');
      table([['Registro de mudanças',1]],report.changes.map(v=>[v]));
    }
  }
  function curve(){
    const points=(report.curve||[]).filter(p=>p.date).slice().sort((a,b)=>a.date.localeCompare(b.date));
    if(points.length<2)return;
    page('Curva S','Avanço físico acumulado por data, em percentual.');
    const x0=left+46,x1=right-17,top=y+42,base=bottom-42;
    const times=points.map(p=>Date.parse(p.date)),range=times.at(-1)-times[0]||1;
    const x=i=>x0+(x1-x0)*(times[i]-times[0])/range;
    const py=v=>base-Math.min(100,Math.max(0,v))/100*(base-top);
    for(let n=0;n<=100;n+=20){
      rule(x0,py(n),x1-x0);draw(x0-10,py(n)+3,n+'%',9,false,colors.muted,'right');
    }
    let lastX=-Infinity;
    points.forEach((p,i)=>{
      if(i===points.length-1||(x(i)-lastX>76&&x1-x(i)>76)){
        draw(x(i),base+19,dateText(p.date),9,false,colors.muted,'center');lastX=x(i);
      }
    });
    for(const [key,label,color,offset] of [['planned','Previsto',colors.blue,0],['executed','Realizado',colors.green,170]]){
      box(left+offset,y+7,15,3,color);
      draw(left+offset+21,y+12,label+'  '+pct(points.at(-1)[key]),11,true,color);
      pdf.setDrawColor(color);pdf.setLineWidth(2);
      pdf.setLineDashPattern(key==='planned'?[5,3]:[],0);
      points.forEach((p,i)=>{
        if(i&&p[key]!=null&&points[i-1][key]!=null)pdf.line(x(i-1),py(points[i-1][key]),x(i),py(p[key]));
      });
      pdf.setLineDashPattern([],0);
    }
  }
  function calendar(){
    const ordered=[...group(rows,r=>r.date)].sort(([a],[b])=>a.localeCompare(b));
    // A date, phase and asset are never merged across two activities or shifts.
    const windows=new Map();
    for(const [d,entries] of ordered){
      const week=Math.floor((Date.parse(d)-Date.parse(start))/604800000);
      if(!windows.has(week))windows.set(week,[]);
      windows.get(week).push(...entries);
    }
    for(const [week,entries] of windows){
      const days=[];
      for(let i=0;i<7;i++){
        const d=new Date(Date.parse(start)+(7*week+i)*86400000).toISOString().slice(0,10);
        if(d>end)break;
        days.push(d);
      }
      page('Cronograma de execução',join(dateText(days[0])+' a '+dateText(days.at(-1)),modeLabels[mode],mode==='compare'?'previsto / realizado':'', 'Traço indica valor não registrado.'));
      const lines=bucket(entries,['id','taskId','activity','asset','phase','team','shift','front','local','unit','discipline']);
      const names=days.map(d=>['dom','seg','ter','qua','qui','sex','sáb'][new Date(d).getUTCDay()]+' '+dateText(d).slice(0,5));
      const cols=[['Atividade e local',25],['Equipe e etapa',17],['Ativo / un.',15],...names.map(d=>[d,9,'right'])];
      table(cols,lines.map(line=>{
        const r=line[0],shades={};
        const numbers=days.map((d,i)=>{
          const day=line.filter(a=>a.date===d);
          if(!day.length)return '';
          shades[i+3]=/andaime/i.test(r.phase)?'#DEEAF7':/prepara/i.test(r.phase)?'#EDE6F6':/fabrica/i.test(r.phase)?'#FCEBD9':'#DBEFE6';
          return day.map(p=>mode==='compare'?num(p.planned)+' / '+num(p.actual):num(mode==='baseline'?p.baseline:mode==='pending'?p.pending:p.planned)).join('\n');
        });
        return {values:[join(r.activity,place(r)),join(r.team,r.phase,shiftName(r.shift)),join(r.asset,r.unit),...numbers],shades,accent:phaseInk(r.phase)};
      }),{size:9});
    }
  }
  function labor(){
    page('Efetivo e produtividade','Índices em HH por unidade. As horas da equipe aparecem uma vez por atividade e dia. Traço indica dado ausente ou já contabilizado.');
    if(histogram.length){
      heading('Histograma de efetivo');
      const dates=[...new Set(histogram.map(h=>h.date))].sort();
      for(let idx=0;idx<dates.length;idx+=7){
        const slice=dates.slice(idx,idx+7),list=histogram.filter(h=>slice.includes(h.date));
        const roleRows=bucket(list,['role']);
        const max=Math.max(1,...list.map(entry=>entry.count));
        table([['Função',32],...slice.map(d=>[dateText(d).slice(0,5),10,'right']),['HH prev.',13,'right']],roleRows.map(group=>{
          const shades={},hh=group.map(e=>e.hh);
          const counts=slice.map((d,i)=>{
            const count=group.find(e=>e.date===d)?.count;
            if(count>0)shades[i+1]=count>max*.66?'#ADDDCB':count>max*.33?'#D2EDE3':'#E3F4ED';
            return num(count);
          });
          return {values:[group[0].role,...counts,hh.every(v=>v!=null)?num(hh.reduce((a,b)=>a+b,0)):'—'],shades};
        }));
      }
    }
    heading('Índices por atividade e dia');
    table([['Data',10],['Atividade e equipe',26],['Ativo / etapa',21],['Unidade',10],['HH prev.',9,'right'],['HH real.',9,'right'],['Índ. prev.',10,'right'],['Índ. real.',10,'right']],rows.map(r=>[
      dateText(r.date),join(r.activity,r.team),join(r.asset,r.phase),r.unit,num(r.hh),num(r.actualHH),num(r.rate),num(r.actualRate)
    ]),{size:9});
  }

  function operations(){
    for(const [team,work] of group(rows,r=>r.team||'Equipe a definir')){
      const fieldTitle=team;
      const fieldDetail=join('Programação de campo',modeLabels[mode],mode==='pending'?'Preencha apenas a execução adicional.':'Confira o saldo antes de iniciar.');
      page(fieldTitle,fieldDetail);
      const shifts=bucket(work,['date','shift','supervisor','foreman','crew','front','local']);
      shifts.sort((a,b)=>a[0].date.localeCompare(b[0].date));
      for(const shift of shifts){
        const r=shift[0];
        const location=join(place(r),shiftName(r.shift));
        const leaders=join('Supervisor '+(r.supervisor||'a definir'),'Encarregado '+(r.foreman||'a definir'));
        const dayTitle=join(dateText(r.date),location);
        const forecast=shift.filter(t=>t.hh!=null);
        const hours=forecast.length?num(forecast.reduce((sum,t)=>sum+t.hh,0))+' HH previstos':'';
        const lines=[leaders,join(r.crew?'Efetivo previsto · '+r.crew:'',hours),...new Set(shift.filter(t=>t.resources).map(t=>'Recursos · '+t.resources))].filter(Boolean);
        // Repeat team, date and location when a long section continues.
        subtitle=join(fieldDetail,dayTitle,leaders);
        font(10);
        const info=lines.flatMap(line=>pdf.splitTextToSize(text(line),area-20));
        const block=67+info.length*16+shift.length*37;
        if(y+Math.min(block,bottom-125)>bottom&&y>125)page(fieldTitle,fieldDetail);
        subtitle=join(fieldDetail,dayTitle,leaders);
        box(left,y,area,27,colors.ink);
        draw(left+9,y+18,dayTitle,12,true,colors.paper,'left',area-18);y+=27;
        for(const str of info){
          ensure(20);box(left,y,area,16,colors.stripe);draw(left+9,y+11,str,10);y+=16;
        }
        y+=8;
        const isCompare=mode==='compare';
        const cols=[['Serviço e atividade',48],['Etapa',15],[isCompare?'Prev. / real.':mode==='pending'?'Saldo':mode==='baseline'?'Base':'Meta',16,'right'],...(mode!=='pending'?[['Saldo do dia',13,'right']]:[]),['Apontar',16]];
        table(cols,shift.map(a=>{
          const nominal=mode==='baseline'?a.baseline:mode==='pending'?a.pending:a.planned;
          const target=(isCompare?num(a.planned)+' / '+num(a.actual):num(nominal))+' '+a.unit;
          const instruction=mode==='pending'&&a.action?a.action:join(a.asset,a.description);
          const lines=[instruction,a.activity!==instruction?a.activity:'',mode==='pending'?a.description:'',a.issue?'Atenção · '+a.issue:''].filter(Boolean);
          return {values:[[...new Set(lines)].join('\n'),a.phase,target,...(mode!=='pending'?[num(a.pending)+' '+a.unit]:[]),'________'],accent:phaseInk(a.phase),inks:{1:phaseInk(a.phase)}};
        }),{size:10});
      }
      subtitle=fieldDetail;
      ensure(129);
      heading('Retorno da execução');
      for(const [i,label] of ['Concluído','Parcial','Não executado'].entries()){
        const x=left+i*area/3;
        pdf.setDrawColor(colors.muted);pdf.setLineWidth(.8);pdf.rect(x,y,10,10);
        draw(x+17,y+9,label,10);
      }
      y+=31;
      draw(left,y,'Ocorrências e motivos',10,false,colors.muted);
      rule(left+112,y+1,area-112);rule(left,y+19,area);
      y+=47;
      rule(left,y,area*.46);rule(right-area*.46,y,area*.46);
      draw(left,y+13,'Encarregado',9,false,colors.muted);draw(right-area*.46,y+13,'Supervisor',9,false,colors.muted);
    }
  }
  if(field)operations();
  else{summary();calendar();curve();labor();}
  if(report.map){
    page('Mapa de equipes',report.mapLabel||report.team||'');
    const {width,height}=pdf.getImageProperties(report.map);
    const scale=Math.min(area/width,(bottom-y)/height);
    pdf.addImage(report.map,'PNG',left+(area-width*scale)/2,y,width*scale,height*scale);
  }
  for(let i=1;i<=pageCount;i++){
    pdf.setPage(i);rule(left,H-35,area);
    draw(left,H-19,join(docName,report.author),9,false,colors.muted,'left',area-78);
    draw(right,H-19,i+' / '+pageCount,9,true,colors.ink,'right');
  }
  return new Uint8Array(pdf.output('arraybuffer'));
}
