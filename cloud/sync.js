// Cloud synchronization is deliberately independent from the compiled planning app.
export function serializeState(state) {
  const { savedAt, saveRevision, exportedAt, ...data } = state;
  return JSON.stringify(data);
}

export async function digestState(state) {
  const bytes = new TextEncoder().encode(serializeState(state));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('');
}

export class CloudSync {
  constructor({ bridge, remote, markers, hash = digestState, onStatus = () => {} }) {
    Object.assign(this, { bridge, remote, markers, hash, onStatus });
    this.active = false;
    this.version = 0;
    this.userId = null;
    this.epoch = 0;
    this.busy = false;
    this.suppress = false;
    this.lastSaved = null;
    this.unsubscribe = bridge.subscribe(() => this.changed());
  }

  status(kind, message) { this.onStatus({ kind, message, active: this.active, version: this.version }); }

  disconnect() {
    this.epoch++;
    clearTimeout(this.timer);
    this.active = false;
    this.userId = null;
    this.version = 0;
    this.lastSaved = null;
    this.status('local', 'Dados salvos neste navegador. Entre para usar a nuvem.');
  }

  async connect(userId) {
    this.disconnect();
    this.userId = userId;
    const epoch = this.epoch;
    this.status('loading', 'Conferindo sua programação online…');
    const local = this.bridge.getState();
    const [row, digest] = await Promise.all([this.remote.read(), this.hash(local)]);
    if (epoch !== this.epoch) return;
    this.row = row;
    this.version = row?.version || 0;
    const marker = this.markers.get(userId);
    if (marker && marker.digest === digest && row && marker.version === row.version) {
      this.active = true;
      this.lastSaved = serializeState(local);
      this.status('saved', 'Programação online conectada. Salvamento automático ativo.');
      // Edits made while the network request was in flight must still be saved.
      this.changed();
    } else {
      this.status('choice', row
        ? 'Há uma programação na sua conta. Escolha carregar a versão online ou enviar os dados deste navegador.'
        : 'Sua conta ainda não tem programação online. Envie os dados deste navegador para começar.');
    }
  }

  changed() {
    if (!this.active || this.suppress || !this.userId) return;
    if (serializeState(this.bridge.getState()) === this.lastSaved) return;
    this.status('pending', 'Alterações locais aguardando envio…');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 1800);
  }

  async remember(state, version, userId) {
    const digest = await this.hash(state);
    if (userId === this.userId) this.markers.set(userId, { digest, version });
  }

  async upload() {
    if (!this.userId || this.busy) return;
    this.active = true;
    this.lastSaved = null;
    await this.flush();
  }

  async download() {
    if (!this.userId || this.busy) return;
    const epoch = this.epoch, userId = this.userId;
    const before = serializeState(this.bridge.getState());
    this.busy = true;
    this.active = false;
    clearTimeout(this.timer);
    this.status('loading', 'Carregando a programação online…');
    try {
      const row = await this.remote.read();
      if (epoch !== this.epoch) return;
      if (!row) throw new Error('Ainda não há programação salva nesta conta.');
      if (serializeState(this.bridge.getState()) !== before) {
        throw new Error('Os dados locais mudaram durante o carregamento. Tente novamente para preservar suas alterações.');
      }
      this.suppress = true;
      const accepted = await this.bridge.replaceState(row.state);
      if (!accepted) throw new Error('O aplicativo não aceitou a programação. Os dados locais foram preservados.');
      await this.bridge.flush();
      if (epoch !== this.epoch) return;
      this.version = row.version;
      const state = this.bridge.getState();
      this.lastSaved = serializeState(state);
      await this.remember(state, row.version, userId);
      this.active = true;
      this.status('saved', 'Programação carregada. Salvamento automático ativo.');
    } catch (error) { this.status('error', error.message); }
    finally { this.suppress = false; this.busy = false; }
  }

  async flush() {
    clearTimeout(this.timer);
    if (!this.active || !this.userId || this.busy) return;
    const state = this.bridge.getState(), serialized = serializeState(state);
    if (serialized === this.lastSaved) return;
    const epoch = this.epoch, userId = this.userId;
    this.busy = true;
    this.status('saving', 'Salvando programação online…');
    try {
      const result = await this.remote.save(this.version, state);
      if (epoch !== this.epoch) return;
      this.version = result.version;
      this.lastSaved = serialized;
      await this.remember(state, result.version, userId);
      this.status('saved', 'Programação salva online.');
    } catch (error) {
      if (epoch !== this.epoch) return;
      if (error.code === '40001') {
        this.active = false;
        this.status('conflict', 'Outro dispositivo salvou uma versão mais recente. Seu trabalho continua neste navegador. Baixe um backup antes de carregar a versão online.');
      } else {
        this.status('error', 'Não foi possível salvar online. Os dados continuam neste navegador. ' + error.message);
        this.timer = setTimeout(() => this.flush(), 15000);
      }
    } finally {
      this.busy = false;
      if (epoch === this.epoch && this.active && this.lastSaved === serialized &&
          serializeState(this.bridge.getState()) !== serialized) this.changed();
    }
  }

  dispose() { this.disconnect(); this.unsubscribe(); }
}
