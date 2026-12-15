export function installEquipment(runtime){
 function cut(from,to,replacement=''){
  const start=runtime.indexOf(from),end=runtime.indexOf(to,start);
  if(start<0||end<0)throw Error('Equipment anchor '+from);
  runtime=runtime.slice(0,start)+replacement+runtime.slice(end);
 }
 cut('function Hc(e,t,n,r=`FULL`,i)','function Wc(e,t,n,r,i){let a=e.tasks','function Hc(e,t,n,r=`FULL`,i){return PCPPlanning.equipmentUsage(e,t,n,r,i,fl)}function Uc(e){return PCPPlanning.equipmentConflicts(e,fl)}');
 cut('let i=Hc(e,n,a,`FULL`,t),o=s.filter','}o[a]=s');
 cut('if(Hc(e,n,r,i).used>=o.qty)','(a.dailyResources[r]??=');
 cut('let o=r.filter(e=>e.resId===i),s=Hc(e,i,n','}return!0}function ll(');
 cut('let o=[],s=0;for(let c of i.activeDays)','function Kc(e,t,n,r,i,a){let o=e.tasks','let scheduled=0;for(const date of i.activeDays){if(Object.hasOwn(i.dailyExec,date)||(i.dailyResources[date]||[]).some(b=>b.resId===n&&b.shift===r&&!b.start))continue;Wc(e,t,n,date,r);scheduled++}return{scheduled,blocked:Uc(e).filter(v=>v.res.id===n).map(v=>v.iso).filter((v,k,arr)=>arr.indexOf(v)===k)}}');
 return runtime
 .replaceAll('resId:$l,shift:Us([`FULL`,`AM`,`PM`])','resId:$l,follow:Ds().optional(),start:Zo().regex(/^([01]\\d|2[0-3]):[0-5]\\d$/).optional(),end:Zo().regex(/^([01]\\d|2[0-3]):[0-5]\\d$/).optional(),shift:Us([`FULL`,`AM`,`PM`])')
 .replace('for(let a of i.activeDays){let s=r===`add`','for(let a of i.activeDays){if(Object.hasOwn(i.dailyExec,a))continue;let s=r===`add`')
 .replace('s.filter(t=>t.resId===e.resId&&t.shift===e.shift)','s.filter(t=>t.resId===e.resId&&t.shift===e.shift&&!t.start)')
 .replaceAll('e.resId===t.resId&&e.shift===t.shift','e.resId===t.resId&&e.shift===t.shift&&e.start===t.start&&e.end===t.end')
 .replace('Ocupação por turno · M manhã / T tarde','Pico simultâneo · M antes das 12h / T a partir das 12h')
 .replace('A capacidade é verificada separadamente em cada turno.','Horários simultâneos acima da capacidade. As reservas foram mantidas.')
 .replace('Dias livres são reservados. Conflitos ficam disponíveis para revisão.','Segue os horários da atividade. Conflitos são avisados e mantidos. Dias apontados são preservados.')
 .replace('Recursos programados nos dias disponíveis.','Reservas atualizadas.')
 .replace('s=a.users[0];return','s=null;return')
 .replace('(${Rc[e.shift]})','(${e.label})')
 .replace('children:[U(r,!0),` · `,Rc[o]]','children:[U(r,!0),` · Revisar sobreposição`]')
 .replace('capacidade ${i.qty} unidade(s)','capacidade ${i.qty} unidade(s) · ${a.hours.toLocaleString("pt-BR")} h previstas nas reservas iniciadas neste dia')
 .replace('taskId:e.taskId,iso:t}),children:[(0,K.jsxs)(`div`,{children:[(0,K.jsx)(`strong`,{children:e.atividade}', 'taskId:e.taskId,iso:e.iso}),children:[(0,K.jsxs)(`div`,{children:[(0,K.jsx)(`strong`,{children:e.atividade}')
 .replace('e.frente,` · `,Rc[e.shift]]','e.frente,` · `,U(e.iso,!0),` · `,e.label,` · `,e.hours,` h`]')
 .replace('Rc[e.shift],(0,K.jsx)(`button`,{type:`button`,"aria-label":`Remover reserva','PCPPlanning.equipmentText(i,t,e),(0,K.jsx)(`button`,{type:`button`,"aria-label":`Remover reserva')
 .replace('Rc[t.shift],` · Retirar`','PCPPlanning.equipmentText(n.tasks.find(x=>x.id===e),c,t),` · Retirar`')
 .replace(/(value:(?:o,onChange:e=>\{s\(e.target.value\),l\(null\)\}|_,onChange:e=>v\(e.target.value\)|f,onChange:e=>p\(e.target.value\)),children:Object.entries\()Rc\)/g,'$1{...Rc,FULL:"Jornada da atividade"})');
}
