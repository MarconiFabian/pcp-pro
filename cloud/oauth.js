export const GOOGLE_NOT_CONFIGURED = 'A entrada com Google ainda não está habilitada. Use e-mail e senha enquanto a configuração é concluída.';

export function googleOAuthOptions(href) {
  const url = new URL(href);
  const localhost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localhost)) {
    throw new Error('Abra o aplicativo pelo link publicado para entrar com Google.');
  }
  return {
    provider: 'google',
    options: {
      redirectTo: url.origin + url.pathname,
      scopes: 'openid email profile',
      queryParams: { prompt: 'select_account' }
    }
  };
}

export async function signInWithGoogle({ client, href, flush, getSettings }) {
  const options = googleOAuthOptions(href);
  const settings = await getSettings();
  if (settings.external?.google !== true) throw new Error(GOOGLE_NOT_CONFIGURED);
  // Persist local edits before leaving the page for the Google account chooser.
  await flush();
  const { error } = await client.auth.signInWithOAuth(options);
  if (error) throw error;
}

export function consumeOAuthCallback(href, replaceUrl) {
  const url = new URL(href), hash = new URLSearchParams(url.hash.slice(1));
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error') || hash.get('error');
  const description = url.searchParams.get('error_description') || hash.get('error_description');
  if (!code && !error) return { handled: false };
  for (const key of ['code', 'error', 'error_code', 'error_description']) url.searchParams.delete(key);
  if (hash.has('error')) url.hash = '';
  // A single-use authorization code should not remain in browser history.
  replaceUrl(url.href);
  return { handled: true, code, error, description: description?.slice(0, 500) };
}
