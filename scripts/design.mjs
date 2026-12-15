export function installDesign(runtime) {
  function segment(start,end,content) {
    const a=runtime.indexOf(start), b=runtime.indexOf(end,a+start.length);
    if(a<0||b<0||a!==runtime.lastIndexOf(start)) throw Error('Trecho de interface ausente: '+start);
    runtime=runtime.slice(0,a)+content+runtime.slice(b);
  }
  segment('LF.map(t=>(0,K.jsxs)(`button`,{type:`button`,"aria-label":t.name', ']}),(0,K.jsxs)(`div`,{className:`sidebar-bottom`',
    '(0,K.jsx)(PCPPlanning.Navigation,{items:LF})');
  segment('LF.map(t=>(0,K.jsxs)(`button`,{type:`button`,"aria-current":e.activeView', ']})]}),(0,K.jsx)(IF,{}', '(0,K.jsx)(PCPPlanning.Navigation,{items:LF,mobile:true})');
  segment('e.activeView===`overview`&&(0,K.jsxs)(`div`,{className:`overview-layout`','e.activeView===`gantt`&&',
    'e.activeView===`overview`&&(0,K.jsx)(PCPPlanning.Overview,{},t.id),');
  segment('(0,K.jsx)(jN,{compact:!0}),(0,K.jsxs)(`div`,{className:`global-search`', '(0,K.jsxs)(Kf,{label:`Central de sobrecarga`',
    '(0,K.jsx)(PCPPlanning.Finder,{trigger:true}),(0,K.jsx)(PCPPlanning.Reports,{trigger:true}),');
  segment('(0,K.jsx)(`button`,{type:`button`,className:`avatar`,"aria-label":`Ajuda do planejamento`',']})]}),(0,K.jsxs)(`aside`',
    '(0,K.jsx)(`div`,{id:`cloud-slot`})');
  return runtime.replace('document.getElementById(`global-search`)?.focus()', 'n.open({kind:`finder`})')
    .replace('case`review`:return(0,K.jsx)(nF,{});','case`reports`:return(0,K.jsx)(PCPPlanning.Reports,{});case`finder`:return(0,K.jsx)(PCPPlanning.Finder,{},e.filter);case`review`:return(0,K.jsx)(nF,{});');
}
