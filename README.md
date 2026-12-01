# PCP PRO 4.5

Aplicativo de programação de atividades e recursos, recuperado da versão 4.5 do projeto Modernizar Programa de Atividades.

## Abrir o aplicativo

https://marconifabian.github.io/pcp-pro/

## Recursos

- Programação e acompanhamento das atividades com cronograma Gantt.
- Quantidades programadas e realizadas, equipes e recursos.
- Materiais, pausas e histórico de reprogramação.
- Importação e exportação de planilhas.
- Relatórios PDF com gráficos, cartões e Gantt semanal ou quinzenal.

Para carregar a programação preparada: **Cadastros → Aplicar programação Silicato enviada → Aplicar nova programação**.

O aplicativo funciona no navegador e possui salvamento online no Supabase. Os dados de um endereço anterior continuam no navegador daquele endereço; use o backup JSON para migrar de domínio quando necessário.

## Salvamento online

1. Clique em **Nuvem · entrar**.
2. Entre com Google (quando o provedor estiver habilitado) ou crie sua conta com e-mail e senha.
3. Escolha **Enviar dados deste navegador** para salvar a programação atual na sua conta, ou **Carregar versão online** para recuperar a programação já salva.
4. Após essa escolha, as alterações são enviadas automaticamente. O botão indica quando o envio está pendente, salvo ou exige revisão.

Cada conta acessa somente seus próprios dados. Se outro dispositivo salvar uma versão mais recente, o aplicativo interrompe o envio e mantém seu trabalho local. Baixe um backup antes de carregar a versão online para conciliar as alterações.

A configuração necessária para ativar o Google está em `supabase/GOOGLE_LOGIN.md`. O aplicativo não recebe a senha da sua conta Google.

## Desenvolvimento da integração

As fontes da integração estão em `cloud/`, a estrutura do banco em `supabase/` e os testes em `tests/`.

```sh
npm ci
npm test
npm run build:cloud
```

O build recompila o cliente Supabase e verifica a ponte de inicialização com o aplicativo original. A chave incluída é publicável; as regras de acesso são aplicadas pelo banco. Veja `supabase/README.md` para a configuração de confirmação de e-mail e os limites desta versão.

## Publicação

O arquivo `index.html` contém a distribuição compilada do aplicativo, com JavaScript e estilos incorporados. GitHub Pages publica a pasta raiz da branch `main`. Esta publicação usa o pacote PCP PRO Vercel 4.5 e acrescenta a integração de salvamento online.
