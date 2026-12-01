# Ativar Entrar com Google

O aplicativo já usa Supabase Auth com PKCE e o seletor de contas do Google. A senha Google não é recebida pelo aplicativo.

## Configuração no Google e no Supabase

1. No Google Cloud, crie ou selecione o projeto para o PCP PRO e configure a tela de consentimento OAuth com os dados do seu aplicativo. Use somente os escopos de identificação `openid`, `email` e `profile`.
2. Crie um cliente OAuth do tipo **Aplicativo da Web**. Cadastre como origem JavaScript autorizada `https://marconifabian.github.io`.
3. Cadastre exatamente este URI de redirecionamento autorizado:

   `https://jtqxlgcwhtzuvhyuuzba.supabase.co/auth/v1/callback`

4. No projeto Supabase `pcp-pro`, abra **Authentication → Sign In / Providers → Google**, habilite o provedor e cadastre o Client ID e o Client Secret. O segredo fica somente no Supabase; não o publique no GitHub nem o inclua no navegador.
5. Em **Authentication → URL Configuration**, defina como Site URL e adicione à lista de Redirect URLs:

   `https://marconifabian.github.io/pcp-pro/`

6. Quando o endereço definitivo da Vercel estiver disponível, cadastre também sua origem no Google e seu endereço completo de retorno no Supabase. Não use curingas amplos para o domínio `vercel.app`.
7. Se o cliente Google estiver em modo de testes, inclua os e-mails dos usuários de teste autorizados ou conclua a publicação da tela de consentimento para o público pretendido.

## Teste final

Abra o aplicativo, clique em **Nuvem · entrar → Entrar com Google**, escolha uma conta e autorize o acesso. Ao retornar, confira o e-mail exibido e escolha enviar a programação local ou carregar a versão online. O login não envia a programação automaticamente.

Se o provedor ainda não estiver habilitado, o botão informa essa condição e mantém a página e os dados locais. E-mail e senha continuam disponíveis.

Referência: https://supabase.com/docs/guides/auth/social-login/auth-google
