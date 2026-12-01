import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CloudSync, serializeState } from '../cloud/sync.js';

function fixture() {
  let state = { schemaVersion: 14, sheets: [{ id: 's', tasks: [{ id: 1, dailyExec: {} }] }] };
  let remoteState = null;
  const marks = new Map(), statuses = [], listeners = new Set(), calls = [];
  const bridge = {
    getState: () => structuredClone(state),
    subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    replaceState: async value => { state = structuredClone(value); listeners.forEach(fn => fn()); return true; },
    flush: async () => {}
  };
  const remote = {
    read: async () => structuredClone(remoteState),
    save: async (version, value) => {
      calls.push({ version, value: structuredClone(value) });
      if (version !== (remoteState?.version || 0)) throw Object.assign(new Error('Conflict'), { code: '40001' });
      remoteState = { version: version + 1, state: structuredClone(value) };
      return { version: version + 1 };
    }
  };
  const sync = new CloudSync({ bridge, remote, markers: { get: id => marks.get(id), set: (id, value) => marks.set(id, value) }, hash: async state => serializeState(state), onStatus: s => statuses.push(s) });
  return { sync, bridge, remote, marks, statuses, calls,
    setRemote: value => { remoteState = value; },
    getRemote: () => remoteState,
    edit: () => { state.sheets[0].tasks[0].dailyExec['2026-12-02'] = 3; listeners.forEach(fn => fn()); }
  };
}

test('a new login never uploads local data without the user choosing it', async () => {
  const f = fixture(); await f.sync.connect('a');
  assert.equal(f.calls.length, 0); assert.equal(f.sync.active, false);
  await f.sync.upload();
  assert.equal(f.getRemote().version, 1); assert.equal(f.sync.active, true);
  f.edit(); await f.sync.flush();
  assert.equal(f.getRemote().version, 2);
  assert.equal(f.getRemote().state.sheets[0].tasks[0].dailyExec['2026-12-02'], 3);
  f.sync.dispose();
});

test('stale versions stop autosave and preserve the unsaved local work', async () => {
  const f = fixture(); await f.sync.connect('a'); await f.sync.upload();
  f.setRemote({ version: 2, state: { sheets: [{ id: 'remote', tasks: [] }] } });
  f.edit(); await f.sync.flush();
  assert.equal(f.sync.active, false); assert.equal(f.statuses.at(-1).kind, 'conflict');
  assert.equal(f.bridge.getState().sheets[0].tasks[0].dailyExec['2026-12-02'], 3);
  assert.equal(f.getRemote().state.sheets[0].id, 'remote');
  f.sync.dispose();
});

test('the selected cloud document can be restored, including photos and history', async () => {
  const f = fixture();
  const cloud = { sheets: [{ id: 'cloud', tasks: [{ id: 't', photos: [{ data: 'photo-data' }], materials: [{ name: 'Tubo' }] }], auditLog: [{ reason: 'campo' }] }] };
  f.setRemote({ version: 7, state: cloud });
  await f.sync.connect('a'); assert.equal(f.bridge.getState().sheets[0].id, 's');
  await f.sync.download();
  assert.deepEqual(f.bridge.getState(), cloud); assert.equal(f.sync.version, 7);
  assert.equal(f.calls.length, 0); assert.equal(f.sync.active, true);
  f.sync.dispose();
});

test('network failures do not mark local edits as saved and can be retried', async () => {
  const f = fixture(); await f.sync.connect('a');
  const originalSave = f.remote.save;
  f.remote.save = async () => { throw new Error('Offline'); };
  await f.sync.upload();
  assert.equal(f.getRemote(), null); assert.equal(f.sync.lastSaved, null);
  assert.equal(f.statuses.at(-1).kind, 'error');
  f.remote.save = originalSave; await f.sync.flush();
  assert.equal(f.getRemote().version, 1); f.sync.dispose();
});

test('edits made during an in-flight save are sent in the following save', async () => {
  const f = fixture(); await f.sync.connect('a');
  const originalSave = f.remote.save;
  let release; f.remote.save = async (...args) => { await new Promise(r => { release = r; }); return originalSave(...args); };
  const first = f.sync.upload();
  f.edit(); release(); await first;
  f.remote.save = originalSave;
  await f.sync.flush();
  assert.equal(f.getRemote().version, 2);
  assert.equal(f.getRemote().state.sheets[0].tasks[0].dailyExec['2026-12-02'], 3);
  f.sync.dispose();
});

test('reconnect resumes only the exact local document last saved to this user', async () => {
  const f = fixture(); await f.sync.connect('a'); await f.sync.upload();
  await f.sync.connect('a'); assert.equal(f.sync.active, true);
  f.sync.disconnect(); f.edit();
  await f.sync.connect('a'); assert.equal(f.sync.active, false);
  await f.sync.connect('b'); assert.equal(f.sync.active, false);
  f.sync.dispose();
});

test('a disconnect during an in-flight save cannot activate or update another account', async () => {
  const f = fixture(); await f.sync.connect('a');
  let release;
  f.remote.save = async () => { await new Promise(r => { release = r; }); return { version: 8 }; };
  const pending = f.sync.upload(); f.sync.disconnect(); release(); await pending;
  assert.equal(f.sync.userId, null); assert.equal(f.sync.active, false); assert.equal(f.marks.has('a'), false);
  f.sync.dispose();
});
