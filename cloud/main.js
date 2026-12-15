import { createClient } from '@supabase/supabase-js';
import { CloudSync } from './sync.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './public-config.js';
import { signInWithGoogle, consumeOAuthCallback } from './oauth.js';

const client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { storageKey: 'pcp-pro-cloud-auth', persistSession: true, autoRefreshToken: true, flowType: 'pkce', detectSessionInUrl: false }
});
const element = (tag, text, attributes = {}) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  Object.entries(attributes).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
};
const button = (text, handler, type = 'button') => {
  const el = element('button', text, { type });
  el.addEventListener('click', handler);
  return el;
};
const root = element('section', '', { id: 'pcp-cloud', 'aria-label': 'Conta e salvamento online' });
const pill = button('Nuvem · entrar', () => { render(); dialog.showModal(); });
pill.className = 'pcp-cloud-pill';
const dialog = element('dialog', '', { 'aria-labelledby': 'pcp-cloud-title' });
const title = element('h2', 'Conta e salvamento online', { id: 'pcp-cloud-title' });
const close = button('Fechar', () => dialog.close());
close.className = 'pcp-cloud-close';
const status = element('p', 'Preparando o salvamento online…', { role: 'status', 'aria-live': 'polite' });
const content = element('div');
dialog.append(close, title, status, content);
root.append(pill, dialog);
document.body.append(root);
let bridge, sync, currentUser = null, message = '', uiBusy = false;
async function reportRpc(name,args) {
  const account=currentUser?.id;
  if(!account||!sync?.active||account!==sync.userId) throw Error('Conecte a programação à nuvem para consultar ou emitir revisões.');
  if(name==='issue_pcp_report' && (sync.busy || serializeForUnload()!==sync.lastSaved))
    throw Error('Aguarde o salvamento da programação na nuvem e tente novamente.');
  const {data,error}=await client.rpc(name,args);
  if(error||!sync.active||account!==currentUser?.id) throw Error('Não foi possível confirmar a revisão no Supabase. Confira a conexão e a configuração do banco.');
  return data;
}
globalThis.PCPReports=Object.freeze({
  account:()=>sync?.active ? currentUser?.id : null,
  issue:(id,key,payload)=>reportRpc('issue_pcp_report',{p_project_id:id,p_request_id:key,p_payload:payload}),
  list:(id,before=null)=>reportRpc('list_pcp_reports',{p_project_id:id,p_before:before}),
  get:(id,revision)=>reportRpc('get_pcp_report',{p_project_id:id,p_revision:revision})
});
const markers = {
  get(id) { try { return JSON.parse(localStorage.getItem('pcp-cloud-sync-' + id)); } catch { return null; } },
  set(id, value) { try { localStorage.setItem('pcp-cloud-sync-' + id, JSON.stringify(value)); } catch { /* Cloud save is still valid without a local reconnect marker. */ } }
};
const remote = {
  async read() {
    const { data, error } = await client.from('pcp_workspaces').select('state,version,updated_at').maybeSingle();
    if (error) throw error;
    return data;
  },
  async save(version, state) {
    const { data, error } = await client.rpc('save_pcp_workspace', { p_expected_version: version, p_state: state });
    if (error) throw error;
    if (!data?.[0]) throw new Error('O banco não confirmou o salvamento.');
    return data[0];
  }
};

function setStatus({ kind, message: text }) {
  message = text;
  status.textContent = text;
  root.dataset.status = kind;
  const labels = { saved: 'Nuvem · salvo', saving: 'Nuvem · salvando', pending: 'Nuvem · pendente', conflict: 'Nuvem · revisar', error: 'Nuvem · verificar', loading: 'Nuvem · conectando' };
  pill.textContent = labels[kind] || (currentUser ? 'Nuvem · conectar dados' : 'Nuvem · entrar');
}

async function run(action) {
  if (uiBusy) return;
  uiBusy = true;
  render();
  try { await action(); }
  catch (error) { setStatus({ kind: 'error', message: translateError(error) }); }
  finally { uiBusy = false; render(); }
}

function translateError(error) {
  const translations = {
    'Invalid login credentials': 'E-mail ou senha inválidos.',
    'Email not confirmed': 'Confirme seu e-mail antes de entrar.',
    'User already registered': 'Este e-mail já está cadastrado. Use Entrar.',
    'Email rate limit exceeded': 'Aguarde alguns minutos antes de tentar novamente.',
    'Failed to fetch': 'Sem conexão com o banco. Seus dados locais estão preservados.'
  };
  return translations[error.message] || error.message || 'Não foi possível concluir a operação.';
}

function backup() {
  const state = bridge.getState();
  const a = element('a', '', { download: 'PCP_PRO_Backup_antes_da_nuvem.json' });
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function render() {
  content.replaceChildren();
  status.textContent = message;
  if (!bridge) { content.append(element('p', 'Aguarde a programação terminar de carregar.')); return; }
  if (!currentUser) {
    content.append(element('p', 'Entre na mesma conta em outro computador ou celular para acessar sua programação online.'));
    const google = button('Entrar com Google', () => run(async () => {
      setStatus({ kind: 'loading', message: 'Preparando a entrada com Google…' });
      await signInWithGoogle({
        client,
        href: window.location.href,
        flush: () => bridge.flush(),
        getSettings: async () => {
          const response = await fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_PUBLISHABLE_KEY } });
          if (!response.ok) throw new Error('Não foi possível conferir o acesso com Google. Tente novamente.');
          return response.json();
        }
      });
    }));
    google.className = 'pcp-cloud-google';
    content.append(google, element('p', 'Escolha sua conta Google já conectada ao celular ou navegador.'));
    const divider = element('p', 'ou entre com e-mail');
    divider.className = 'pcp-cloud-divider';
    content.append(divider);
    const form = element('form');
    const emailLabel = element('label', 'E-mail');
    const email = element('input', '', { type: 'email', name: 'email', autocomplete: 'username', required: '', placeholder: 'seu@email.com' });
    emailLabel.append(email);
    const passwordLabel = element('label', 'Senha');
    const password = element('input', '', { type: 'password', name: 'password', autocomplete: 'current-password', minlength: '8', required: '' });
    passwordLabel.append(password);
    const login = button('Entrar', () => {}, 'submit');
    const signup = button('Criar conta', () => {
      if (!form.reportValidity()) return;
      const credentials = { email: email.value.trim(), password: password.value };
      run(async () => {
        const { data, error } = await client.auth.signUp(credentials);
        if (error) throw error;
        if (data.session) await connect(data.user);
        else setStatus({ kind: 'choice', message: 'Conta criada. Confirme o e-mail recebido e volte ao aplicativo para entrar.' });
      });
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const credentials = { email: email.value.trim(), password: password.value };
      run(async () => {
        const { data, error } = await client.auth.signInWithPassword(credentials);
        if (error) throw error;
        await connect(data.user);
      });
    });
    form.append(emailLabel, passwordLabel, login, signup);
    content.append(form, element('p', 'Seu cadastro e seus dados ficam separados dos demais usuários.'));
  } else {
    content.append(element('p', 'Conta: ' + currentUser.email));
    const state = bridge.getState();
    const sheets = state.sheets || [];
    const tasks = sheets.reduce((n, sheet) => n + (sheet.tasks?.length || 0), 0);
    content.append(element('p', `Neste navegador: ${sheets.length} programação(ões), ${tasks} atividades.`));
    const save = button('Enviar dados deste navegador', () => {
      if (sync.version > 0) {
        const confirm = element('div');
        confirm.append(element('p', 'Esta ação substituirá a versão da sua conta pelos dados deste navegador, se nenhuma alteração mais recente tiver sido salva.'));
        confirm.append(button('Confirmar envio para minha conta', () => run(() => sync.upload())), button('Cancelar', render));
        content.replaceChildren(confirm);
      } else run(() => sync.upload());
    });
    const load = button('Carregar versão online', () => {
      const confirm = element('div');
      confirm.append(element('p', 'A versão online será carregada neste navegador. A programação local atual ficará na recuperação de dados. Você também pode baixar um backup antes.'));
      confirm.append(button('Baixar backup local', backup), button('Confirmar carregamento', () => run(() => sync.download())), button('Cancelar', render));
      content.replaceChildren(confirm);
    });
    const refresh = button('Conferir conexão', () => run(() => sync.connect(currentUser.id)));
    const logout = button('Sair da conta', () => run(async () => {
      sync.disconnect();
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw error;
      currentUser = null;
      setStatus({ kind: 'local', message: 'Você saiu da conta. Os dados deste navegador foram mantidos.' });
    }));
    content.append(save, load, button('Baixar backup local', backup), refresh, logout,
      element('p', 'Após enviar ou carregar, as alterações são salvas automaticamente enquanto a conta estiver conectada. Em caso de conflito, o envio é interrompido para preservar seu trabalho.'));
  }
  if (uiBusy) content.querySelectorAll('button,input').forEach(el => { el.disabled = true; });
}

async function connect(user) {
  if (!user || !sync) return;
  currentUser = user;
  await sync.connect(user.id);
}

async function initialize() {
  bridge = globalThis.__PCP_CLOUD_BRIDGE__;
  if (!bridge) return;
  sync = new CloudSync({ bridge, remote, markers, onStatus: setStatus });
  const callback = consumeOAuthCallback(window.location.href, href => history.replaceState(history.state, '', href));
  let callbackError = null;
  if (callback.error) {
    callbackError = callback.error === 'access_denied'
      ? 'A entrada com Google foi cancelada. Seus dados locais foram mantidos.'
      : 'Não foi possível entrar com Google. ' + (callback.description || 'Tente novamente.');
  } else if (callback.code) {
    const { error } = await client.auth.exchangeCodeForSession(callback.code);
    if (error) callbackError = 'Não foi possível concluir a entrada. Abra novamente Entrar com Google neste navegador.';
  }
  const { data, error } = await client.auth.getSession();
  if (error) setStatus({ kind: 'error', message: translateError(error) });
  else if (data.session?.user) {
    try { await connect(data.session.user); }
    catch (error) { setStatus({ kind: 'error', message: translateError(error) }); }
  } else setStatus({ kind: 'local', message: 'Dados salvos neste navegador. Entre para usar a nuvem.' });
  if (callbackError) setStatus({ kind: 'error', message: callbackError });
  client.auth.onAuthStateChange((event) => {
    // Avoid calling Supabase inside this callback: it runs under the Auth lock.
    if (event === 'SIGNED_OUT') { currentUser = null; sync.disconnect(); render(); }
  });
  window.addEventListener('online', () => sync.flush());
  window.addEventListener('beforeunload', event => {
    if (sync.active && sync.lastSaved !== null && serializeForUnload() !== sync.lastSaved) {
      event.preventDefault(); event.returnValue = '';
    }
  });
  render();
  if (callback.handled) dialog.showModal();
}
function serializeForUnload() {
  const { savedAt, saveRevision, exportedAt, ...data } = bridge.getState();
  return JSON.stringify(data);
}
if (globalThis.__PCP_CLOUD_BRIDGE__) initialize();
else window.addEventListener('pcp:ready', initialize, { once: true });
