import {TeamAgenda} from './team-agenda.jsx';
import {pcpTeams} from './activity-model.js';
import {pcpDate, pcpToday} from './model.js';
import {teamPeople} from './workforce-model.js';
import {addTeamMap, mapShifts, mapSlot, saveTeamPositions, teamMapAgenda, teamMapConflicts} from './team-map-model.js';

const {useEffect, useMemo, useRef, useState} = H;
const PCPReact = H;
const fit = {x: 0, y: 0, zoom: 1};
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function TeamMapIcon({size = 20}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
    <path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>
    <circle cx="15" cy="10" r="3" fill="var(--surface, Canvas)"/>
  </svg>;
}

async function loadPlanImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 20_000_000) {
    throw Error('Escolha uma imagem PNG, JPG ou WebP de até 20 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => {throw Error('Não foi possível abrir a imagem da planta.');});
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d', {alpha: false});
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let image = canvas.toDataURL('image/webp', .9);
    if (image.length > 1_800_000) image = canvas.toDataURL('image/webp', .75);
    if (image.length > 1_800_000) throw Error('A planta é muito detalhada para o backup. Reduza o tamanho da imagem e tente novamente.');
    return {image, width: canvas.width, height: canvas.height};
  } finally {
    bitmap.close();
  }
}

function PlantImport({projectId, onCreated, onClose}) {
  const {store} = G();
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const image = await loadPlanImage(file);
      let created;
      if (store.transaction('Planta adicionada ao Mapa de Equipes.', data => {
        const project = data.projects.find(item => item.id === projectId);
        if (!project) throw Error('Projeto não encontrado.');
        created = addTeamMap(project, {name, ...image});
      })) onCreated(created.id);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  return <Qf title="Adicionar planta" subtitle="Imagem da área de trabalho" onClose={busy ? undefined : onClose}
    footer={<><button disabled={busy} onClick={onClose}>Cancelar</button>
      <button className="pcp-primary" form="pcp-plant-import" type="submit" disabled={busy || !file || !name.trim()}>{busy ? 'Preparando imagem…' : 'Adicionar planta'}</button></>}>
    <form id="pcp-plant-import" className="pcp-editor" onSubmit={submit}>
      <label className="pcp-field"><span>Nome da planta</span><input value={name} maxLength={120} placeholder="Ex.: HT · 2º piso" onChange={event => setName(event.target.value)} required/></label>
      <label className="pcp-field"><span>Imagem da planta (PNG, JPG ou WebP)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => setFile(event.target.files[0])} required/></label>
      {error && <p role="alert">{error}</p>}
    </form>
  </Qf>;
}

function TeamMapCanvas({map, positions, selected, choose, place}) {
  const [camera, setCamera] = useState(fit);
  const [point, setPoint] = useState(null);
  const viewport = useRef(null), drawing = useRef(null), gesture = useRef(null), skipClick = useRef(false);
  const [box, setBox] = useState({width: 0, height: 0});
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setBox({
      width: entry.contentRect.width, height: entry.contentRect.height
    }));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  function relative(event) {
    const rect = drawing.current.getBoundingClientRect();
    return {
      x: Math.round(clamp((event.clientX - rect.left) / rect.width, 0, 1) * 10000) / 10000,
      y: Math.round(clamp((event.clientY - rect.top) / rect.height, 0, 1) * 10000) / 10000
    };
  }
  function zoom(delta) {
    setCamera(previous => ({...previous, zoom: clamp(previous.zoom + delta, .5, 4)}));
  }
  function start(event) {
    if (event.button !== 0 || !event.isPrimary) return;
    skipClick.current = false;
    gesture.current = {pointer: event.pointerId, clientX: event.clientX, clientY: event.clientY, camera,
      team: event.target.closest('[data-team-marker]')?.dataset.teamMarker, moved: false};
  }
  function move(event) {
    const drag = gesture.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.clientX, dy = event.clientY - drag.clientY;
    if (!drag.moved && Math.hypot(dx,dy) < 5) return;
    if (!drag.moved) event.currentTarget.setPointerCapture(event.pointerId);
    drag.moved = true;
    if (drag.team) setPoint({teamId: drag.team, ...relative(event)});
    else setCamera({...drag.camera, x: drag.camera.x + dx, y: drag.camera.y + dy});
  }
  function end(event) {
    const drag = gesture.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    gesture.current = null;
    skipClick.current = drag.moved;
    if (drag.moved && drag.team && event.type !== 'pointercancel') place(drag.team, relative(event));
    setPoint(null);
  }
  const ratio = map.width / map.height;
  const width = Math.max(1, Math.min(box.width - 24, (box.height - 24) * ratio));
  return <div className="pcp-map-canvas">
    <div className="pcp-map-tools" aria-label="Controles da planta">
      <button aria-label="Reduzir zoom" onClick={() => zoom(-.25)}>−</button><output>{Math.round(camera.zoom * 100)}%</output>
      <button aria-label="Aumentar zoom" onClick={() => zoom(.25)}>+</button>
      <button onClick={() => setCamera(fit)}>Enquadrar</button>
    </div>
    <div ref={viewport} className="pcp-map-viewport" aria-label={'Planta ' + map.name} onPointerDown={start} onPointerMove={move}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onDragOver={event => event.preventDefault()} onDrop={event => {
        event.preventDefault();
        if (drawing.current.contains(event.target)) place(event.dataTransfer.getData('text/plain'), relative(event));
      }}
      onClick={event => {
        if (skipClick.current) { skipClick.current = false; return; }
        const marker = event.target.closest('[data-team-marker]');
        if (marker) choose(marker.dataset.teamMarker);
        else if (selected && drawing.current.contains(event.target)) place(selected, relative(event));
      }}>
      <div ref={drawing} className="pcp-map-drawing" style={{width, height: width / ratio,
        transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`}}>
        <img src={map.image} alt={map.name} draggable="false"/>
        {positions.map((position,index) => {
          const shown = point?.teamId === position.teamId ? point : position;
          return <button key={position.teamId} type="button" className="pcp-map-pin" data-team-marker={position.teamId}
            aria-label={position.name + ' no mapa'} aria-pressed={position.teamId === selected}
            style={{left: shown.x * 100 + '%', top: shown.y * 100 + '%'}}
            onKeyDown={event => {
              const offsets = {ArrowLeft:[-1,0], ArrowRight:[1,0], ArrowUp:[0,-1], ArrowDown:[0,1]};
              const offset = offsets[event.key];
              if (!offset) return;
              event.preventDefault();
              place(position.teamId,{x:clamp(position.x + offset[0]*.01,0,1),y:clamp(position.y + offset[1]*.01,0,1)});
            }}>{index+1}</button>;
        })}
      </div>
    </div>
  </div>;
}

export function TeamMapPage() {
  const {project, projectSheets, sheet, data, store} = G();
  const maps = project.planningMaps || [];
  const [mapId, setMapId] = useState(maps[0]?.id || '');
  const [date, setDate] = useState(data.referenceDate || pcpToday());
  const [shift, setShift] = useState('FULL');
  const [selected, setSelected] = useState('');
  const [drafts, setDrafts] = useState({});
  const [adding, setAdding] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const map = maps.find(item => item.id === mapId) || maps[0];
  const slot = mapSlot(date,shift);
  const draftKey = map ? map.id + '|' + slot : '';
  const draft = drafts[draftKey];
  const positions = draft?.positions ?? map?.slots[slot] ?? [];
  const teams = useMemo(() => {
    const unique = new Map();
    for (const sheet of projectSheets) for (const team of pcpTeams(sheet)) if (!unique.has(team.id)) {
      const crew = teamPeople(sheet,team);
      const template = team.crew ? JSON.parse(team.crew) : [];
      unique.set(team.id, {...team, people: crew.length || template.reduce((total,row) => total + row.count,0)});
    }
    return [...unique.values()];
  },[projectSheets]);
  const team = teams.find(item => item.id === selected);
  const agenda = team && pcpDate(date) ? teamMapAgenda(projectSheets,team,date,shift) : [];
  const conflicts = map && pcpDate(date) ? teamMapConflicts(maps,map.id,date,shift,positions) : [];

  useEffect(() => {
    if (!expanded) return;
    const close = event => { if (event.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown',close);
    return () => window.removeEventListener('keydown',close);
  },[expanded]);

  function updatePositions(next) {
    if (!map || !pcpDate(date)) return;
    const base = draft?.base ?? JSON.stringify(map.slots[slot] || []);
    setDrafts(previous => ({...previous,[draftKey]:{base,positions:next}}));
  }
  function place(id, location) {
    const previous = positions.find(item => item.teamId === id);
    const item = teams.find(candidate => candidate.id === id);
    if (!previous && !item) return;
    const next = {teamId:id,name:item?.name || previous.name,...location};
    updatePositions(previous ? positions.map(position => position.teamId === id ? next : position) : [...positions,next]);
    setSelected(id);
  }
  function save() {
    if (!draft || !pcpDate(date)) return;
    if (store.transaction('Posições das equipes salvas no mapa.', next => {
      const active = next.projects.find(item => item.id === project.id);
      if (!active) throw Error('Projeto não encontrado.');
      saveTeamPositions(active,map.id,date,shift,positions,draft.base);
    })) setDrafts(previous => {
      const remaining = {...previous}; delete remaining[draftKey]; return remaining;
    });
  }
  function change(setter, value) { setter(value); setSelected(''); }
  return <section className={'pcp-team-map' + (expanded ? ' pcp-team-map-expanded' : '')} aria-label="Mapa de Equipes">
    <div className="pcp-map-header">
      {maps.length > 0 && <label className="pcp-field"><span>Planta</span><select value={map.id} onChange={event => change(setMapId,event.target.value)}>
        {maps.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <label className="pcp-field"><span>Data</span><input type="date" value={date} onChange={event => change(setDate,event.target.value)}/></label>
      <label className="pcp-field"><span>Turno</span><select value={shift} onChange={event => change(setShift,event.target.value)}>
        {Object.entries(mapShifts).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <div className="pcp-actions"><button onClick={() => {setExpanded(false); setAdding(true);}}>Adicionar planta</button>
        {map && <button onClick={() => setExpanded(value => !value)}>{expanded ? 'Sair da tela inteira' : 'Tela inteira'}</button>}
        {map && <button className="pcp-primary" disabled={!draft || !pcpDate(date)} onClick={save}>Salvar mapa</button>}
      </div>
    </div>
    {sheet && <TeamAgenda key={sheet.id} sheet={sheet} referenceDate={data.referenceDate}/>}
    {draft && <p className="pcp-map-notice" role="status">Posições desta planta, data e turno por salvar.</p>}
    {!draft && Object.keys(drafts).length > 0 && <p className="pcp-map-notice" role="status">Há posições por salvar em outra planta, data ou turno.</p>}
    {conflicts.map((conflict,index) => <p className="resource-warning" key={index} role="status">
      {positions.find(item => item.teamId === conflict.teamId)?.name} também está em {conflict.plant}, {mapShifts[conflict.shift].toLowerCase()}. Você pode salvar e revisar depois.
    </p>)}
    {map ? <div className="pcp-map-layout">
      <TeamMapCanvas key={map.id} map={map} positions={positions} selected={selected} choose={setSelected} place={place}/>
      <aside className="pcp-map-teams" aria-label="Equipes do projeto">
        <h3>Equipes do projeto</h3>
        {teams.length > 0 ? <p>Arraste uma equipe ou selecione-a e toque na planta.</p> :
          <button onClick={() => store.setView('workforce')}>Formar equipe</button>}
        {teams.map(item => {
          const index = positions.findIndex(position => position.teamId === item.id);
          return <button key={item.id} type="button" className="pcp-map-team" draggable aria-pressed={selected === item.id}
            onClick={() => setSelected(item.id)} onDragStart={event => {
              event.dataTransfer.setData('text/plain',item.id); event.dataTransfer.effectAllowed='move';
            }}>
            <strong>{index >= 0 ? (index+1) + ' · ' : ''}{item.name}</strong>
            <span>{item.people ? item.people + ' pessoas · ' : ''}{index >= 0 ? 'No mapa' : 'A posicionar'}</span>
          </button>;
        })}
      </aside>
    </div> : <p className="pcp-map-notice">Adicione uma imagem da área para posicionar as equipes.</p>}
    {selected && map && <section className="pcp-map-detail" aria-label="Detalhes da equipe">
      <div><strong>{team?.name || positions.find(item => item.teamId === selected)?.name}</strong>
        {team && <p>Supervisor habitual {team.supervisor || 'a definir'} · Encarregado habitual {team.foreman || 'a definir'}</p>}
        {agenda.length ? <ul>{agenda.map((item,index) => <li key={index}>{item.name} · {item.place || item.schedule}
          {(item.supervisor || item.foreman) && <small> · {item.supervisor && 'Supervisor ' + item.supervisor}{item.supervisor && item.foreman && ' · '}{item.foreman && 'Encarregado ' + item.foreman}</small>}
        </li>)}</ul> : <p>Sem atividade na programação para este período.</p>}
      </div>
      {positions.some(item => item.teamId === selected) && <button onClick={() => {
        updatePositions(positions.filter(item => item.teamId !== selected));
        setSelected('');
      }}>Retirar do mapa</button>}
      {team && !positions.some(item => item.teamId === selected) && <button onClick={() => place(selected,{x:.5,y:.5})}>Posicionar no centro</button>}
    </section>}
    {adding && <PlantImport projectId={project.id} onClose={() => setAdding(false)} onCreated={id => {
      setAdding(false); change(setMapId,id);
    }}/>}
  </section>;
}
