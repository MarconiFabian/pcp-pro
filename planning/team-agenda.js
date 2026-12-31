const HOUR = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function windowsFor(task) {
  try {
    const windows = JSON.parse(task.standardFields?.['32'] || '{}');
    return windows && typeof windows === 'object' ? windows : {};
  } catch {
    return {};
  }
}

export function agendaRows(sheet, date, teamFilter='') {
  const rows = [];
  const groups = new Set();
  for (const task of sheet.tasks) {
    const team = String(task.responsavel || 'Equipe a definir').trim() || 'Equipe a definir';
    if (teamFilter && team !== teamFilter) continue;
    if (!(task.activeDays || []).includes(date)) continue;
    const window = windowsFor(task)[date];
    const precise = Array.isArray(window) && window.length === 2 &&
      window.every(value => typeof value === 'string' && HOUR.test(value)) && window[0] < window[1];
    const [start,end] = precise ? window : ['', ''];
    const key = JSON.stringify([task.serviceGroupId || task.id, team, start, end]);
    if (groups.has(key)) continue;
    groups.add(key);
    rows.push({team,start,end, conflict:false,
      label:task.serviceGroupName || task.atividade,
      location:[task.frente,task.localAtividade].filter(Boolean).join(' · '),
      target:task.dailyPlan?.[date],unit:task.unit || ''
    });
  }
  rows.sort((a,b)=>a.team.localeCompare(b.team,'pt-BR') || (a.start || '99:99').localeCompare(b.start || '99:99') ||
    a.label.localeCompare(b.label,'pt-BR'));
  for(const [idx,a] of rows.entries()){
    if(!a.start) continue;
    for(let j=idx+1;j<rows.length;j++){
      const b=rows[j];
      if(a.team!==b.team || !b.start || b.start>=a.end) break;
      if(a.start<b.end && b.start<a.end) a.conflict=b.conflict=true;
    }
  }
  return rows;
}

function node(tag,value,attrs={}) {
  const element=document.createElement(tag);
  if(value!==undefined) element.textContent=value;
  for(const [key,val] of Object.entries(attrs)) element.setAttribute(key,val);
  return element;
}

export function installTeamAgenda(store) {
  if(document.querySelector('[data-pcp-team-agenda]'))return;
  const style=node('style',`
    .pcp-agenda-launch {display:block;margin:6px;padding:8px 12px;border:1px solid #507364;border-radius:8px;background:#f6fbf8;color:#214135;text-align:left}
    .pcp-team-agenda {width:min(1000px,calc(100vw - 32px));max-height:calc(100dvh - 32px);border:1px solid #9cb3a6;border-radius:14px;color:#213c32;background:#f8fbf9;padding:20px}
    .pcp-team-agenda::backdrop{background:#10261d70}
    .pcp-team-agenda header,.pcp-team-agenda .agenda-fields{display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap}
    .pcp-team-agenda label{display:grid;gap:4px;font-size:12px}
    .pcp-team-agenda select,.pcp-team-agenda input{min-height:35px;border:1px solid #b0c4b7;padding:5px 8px;background:white}
    .pcp-team-agenda table{width:100%;border-collapse:collapse;font-size:13px}
    .pcp-team-agenda caption{text-align:left;padding:12px 0}
    .pcp-team-agenda th,.pcp-team-agenda td{text-align:left;padding:8px;border-bottom:1px solid #d4e0d8}
    .pcp-team-agenda th{background:#e5f0e9}
    .pcp-team-agenda tr.agenda-conflict td{background:#fee3dd;color:#801c14}
    .pcp-team-agenda .agenda-scroll{overflow:auto}
  `);
  document.head.append(style);
  const button=node('button','Agenda por equipe',{type:'button',class:'pcp-agenda-launch','data-pcp-team-agenda':''});
  function mount() {
    const nav=document.querySelector('nav[aria-label="Navegação principal"]');
    if(nav&&!nav.contains(button))nav.append(button);
  }
  mount();
  const observer=new MutationObserver(mount);
  observer.observe(document.getElementById('root'),{childList:true,subtree:true});
  button.addEventListener('click',()=>{
    const dialog=node('dialog',undefined,{class:'pcp-team-agenda','aria-labelledby':'pcp-agenda-title'});
    const header=node('header');
    const close=node('button','Fechar',{type:'button'});
    header.append(node('h2','Agenda por equipe',{id:'pcp-agenda-title'}),close);
    close.addEventListener('click',()=>dialog.close());
    const fields=node('div',undefined,{class:'agenda-fields'});
    const date=node('input',undefined,{type:'date','aria-label':'Data da agenda'});
    const team=node('select',undefined,{'aria-label':'Equipe da agenda'});
    const dateLabel=node('label','Data');
    const teamLabel=node('label','Equipe');
    dateLabel.append(date);
    teamLabel.append(team);
    fields.append(dateLabel,teamLabel);
    const scroll=node('div',undefined,{class:'agenda-scroll'});
    const note=node('p','Os conflitos comparam janelas exatas do mesmo dia e equipe. Atividades sem horário informado ficam visíveis para conferência.');
    const locale=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:6});
    const data=store.getSnapshot().data;
    const sheet=data.sheets.find(item=>item.id===data.activeSheetId);
    if(!sheet)return;
    const activeDates=[...new Set(sheet.tasks.flatMap(task=>task.activeDays||[]))].sort();
    date.value=activeDates.includes(data.referenceDate)?data.referenceDate:activeDates[0]||data.referenceDate||'';
    team.append(node('option','Todas as equipes',{value:''}));
    const teams=[...new Set(sheet.tasks.map(task=>String(task.responsavel||'Equipe a definir').trim()||'Equipe a definir'))];
    for(const name of teams.sort((a,b)=>a.localeCompare(b,'pt-BR')))team.append(node('option',name,{value:name}));
    function render(){
      const rows=agendaRows(sheet,date.value,team.value);
      const table=node('table');
      const conflicts=rows.filter(r=>r.conflict).length;
      const missing=rows.filter(r=>!r.start).length;
      table.append(node('caption',`${rows.length} atividades · ${conflicts} em conflito · ${missing} sem horário exato`));
      const headings=node('tr');
      for(const label of ['Equipe','Horário','Atividade','Local','Meta','Situação'])headings.append(node('th',label,{scope:'col'}));
      const thead=node('thead');thead.append(headings);table.append(thead);
      const tbody=node('tbody');
      for(const r of rows){
        const tr=node('tr',undefined,r.conflict?{class:'agenda-conflict'}:{});
        for(const value of [r.team,r.start?`${r.start}–${r.end}`:'A definir',r.label,r.location,
          Number.isFinite(r.target)?`${locale.format(r.target)} ${r.unit}`:'',
          r.conflict?'Sobreposição':r.start?'Sem conflito':'Horário a conferir']){
          tr.append(node('td',value));
        }
        tbody.append(tr);
      }
      table.append(tbody);
      scroll.replaceChildren(table);
    }
    fields.addEventListener('change',render);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.append(header,fields,note,scroll);
    document.body.append(dialog);
    render();
    dialog.showModal();
  });
}
