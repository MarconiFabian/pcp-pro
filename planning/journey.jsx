import {normalizeJourney,projectJourneys} from './journey-model.js';
const PCPReact=H;
const blank=()=>({label:'Personalizada',start:'07:00',end:'16:00',breakMinutes:60,productive:''});
const quick=[
 {...blank(),label:'Integral'},
 {...blank(),label:'Matutina',end:'11:00',breakMinutes:0},
 {...blank(),label:'Vespertina',start:'12:00',breakMinutes:0},
 {...blank(),label:'Noturna',start:'19:00',end:'04:00'},
 {...blank(),label:'Extraordinária',start:'16:00',end:'18:00',breakMinutes:0}
];
const fmt=n=>Number(n).toLocaleString('pt-BR');
function ClockFields({value,onChange,allowName=false}){
 let result,error;
 try{result=normalizeJourney(value);}catch(e){error=e.message;}
 const edit=(key,val)=>onChange({...value,[key]:val});
 return <div className="pcp-journey">
  {allowName&&<label className="pcp-field">Nome da jornada<input maxLength={100} value={value.label} onChange={e=>edit('label',e.target.value)}/></label>}
  <div className="pcp-clock">
   <label className="pcp-field">Entrada<input type="time" value={value.start} onChange={e=>edit('start',e.target.value)}/></label>
   <label className="pcp-field">Saída<input type="time" value={value.end} onChange={e=>edit('end',e.target.value)}/></label>
   <label className="pcp-field">Intervalo (min)<input type="number" min={0} max={1439} step={1} value={value.breakMinutes} onChange={e=>edit('breakMinutes',e.target.value)}/></label>
   <label className="pcp-field">Horas produtivas<input type="number" min=".01" step=".01" max={24} placeholder="Automático" value={value.productive??''} onChange={e=>edit('productive',e.target.value)}/></label>
  </div>
  {error?<p role="alert">{error}</p>:<p role="status">{result.night?'Saída no dia seguinte · ':''}{fmt(result.presence)} h de presença · <b>{fmt(result.hours)} h produtivas por pessoa</b></p>}
 </div>;
}
export function ProjectJourneys({config,change}){
 const patch=(id,fields)=>change({...config,items:config.items.map(row=>row.id===id?{...row,...fields}:row)});
 return <section className="pcp-labor-section">
  <h3>Jornadas do projeto</h3>
  <label className="pcp-field">Padrão para novas atividades<select value={config.defaultId} onChange={e=>change({...config,defaultId:e.target.value})}>
   <option value="">Horas sem horário fixo</option>
   {config.items.map(item=><option key={item.id} value={item.id}>{item.label} · {item.start}–{item.end}</option>)}
  </select></label>
  {config.items.map(item=><details className="pcp-journey-row" key={item.id}>
   <summary>{item.label||'Nova jornada'} · {item.start}–{item.end}</summary>
   <ClockFields value={item} allowName onChange={fields=>patch(item.id,fields)}/>
   <button type="button" onClick={()=>change({defaultId:config.defaultId===item.id?'':config.defaultId,items:config.items.filter(i=>i!==item)})}>Remover modelo</button>
  </details>)}
  <button type="button" onClick={()=>change({...config,items:[...config.items,{...blank(),id:crypto.randomUUID(),label:'Jornada '+(config.items.length+1)}]})}>+ Adicionar jornada</button>
  <p className="helper">Abra o nome para editar horários e intervalos. As atividades salvas preservam sua jornada.</p>
 </section>;
}
export function JourneyPicker({project,value,onChange,quickShift,onShift,day=false}){
 const options=[...projectJourneys(project).items,...quick];
 const index=value?options.findIndex(item=>item.label===value.label&&item.start===value.start&&item.end===value.end&&Number(item.breakMinutes)===Number(value.breakMinutes)&&String(item.productive??'')===String(value.productive??'')):-1;
 return <section className="pcp-journey-picker">
  <label className="pcp-field">{day?'Jornada deste dia':'Jornada de execução'}
  <select value={value?(index<0?'custom':String(index)):quickShift} onChange={e=>{
   const choice=e.target.value;
   if(['FULL','AM','PM'].includes(choice))onShift(choice);
   else onChange(choice==='custom'?{...(value||blank()),label:'Personalizada'}:options[Number(choice)]);
  }}>
   <optgroup label="Sem horário fixo"><option value="FULL">Jornada integral</option><option value="AM">Manhã</option><option value="PM">Tarde</option></optgroup>
   <optgroup label="Horários do projeto e opções rápidas">{options.map((item,i)=><option value={String(i)} key={i}>{item.label} · {item.start}–{item.end}</option>)}</optgroup>
   <option value="custom">Horário personalizado</option>
  </select></label>
  {value&&<ClockFields value={value} onChange={fields=>onChange({...fields,label:'Personalizada'})}/>}
 </section>;
}
export function ActivityJourneys({project,form,calendar,setCalendar,setForm,locked}){
 const [chosen,choose]=PCPReact.useState('');
 const dates=Object.keys(calendar).filter(d=>calendar[d]&&d>=form.start&&d<=form.end&&!locked.has(d)).sort();
 const day=dates.includes(chosen)?chosen:dates[0];
 function update(value,shift='FULL',single=false){
  const keys=single?[day]:dates;
  setCalendar(old=>({...old,...Object.fromEntries(keys.map(d=>[d,shift]))}));
  setForm(old=>({...old,shiftChanged:true,...(single?{journeys:{...old.journeys,[day]:value}}:{journey:value,journeys:{},shift})}));
 }
 function reset(){
  setCalendar(old=>({...old,[day]:form.shift}));
  setForm(old=>{const journeys={...old.journeys};delete journeys[day];return {...old,journeys,shiftChanged:true};});
 }
 return <>
  <JourneyPicker project={project} value={form.journey} quickShift={form.shift} onChange={v=>update(v)} onShift={s=>update(null,s)}/>
  <p className="helper">Alterar a jornada principal substitui as exceções dos dias em aberto e distribui o saldo dos ativos pelas horas produtivas. O intervalo reduz as horas, mas reserva o período completo.</p>
  {day&&<details className="pcp-journey-row">
   <summary>Personalizar por dia · {dates.filter(d=>Object.hasOwn(form.journeys,d)).length} exceções</summary>
   <label className="pcp-field">Dia programado<select value={day} onChange={e=>choose(e.target.value)}>{dates.map(d=><option key={d} value={d}>{d.split('-').reverse().join('/')}{Object.hasOwn(form.journeys,d)?' · personalizado':''}</option>)}</select></label>
   <JourneyPicker day project={project} value={Object.hasOwn(form.journeys,day)?form.journeys[day]:form.journey} quickShift={calendar[day]} onChange={v=>update(v,'FULL',true)} onShift={s=>update(null,s,true)}/>
   {Object.hasOwn(form.journeys,day)&&<button type="button" onClick={reset}>Voltar à jornada da atividade</button>}
  </details>}
 </>;
}
