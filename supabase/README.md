# Banco PCP PRO

Projeto: `jtqxlgcwhtzuvhyuuzba` (`pcp-pro`), região São Paulo (`sa-east-1`). O banco é dedicado a este aplicativo.

`public.pcp_workspaces` mantém o estado completo por usuário em JSONB. Preserva planilhas, atividades, recursos, materiais, fotos, apontamentos, itens a programar e histórico. As views `pcp_programacoes`, `pcp_atividades` e `pcp_recursos` permitem consultar os dados por entidade.

RLS restringe leitura e gravação ao proprietário autenticado. Não há acesso anônimo. As views usam `security_invoker`. A função `save_pcp_workspace` exige a versão esperada e rejeita sobrescritas concorrentes.

O limite de estado por conta é 25 MiB. Esta versão salva o documento inteiro; não oferece edição simultânea por campo nem compartilhamento entre contas. Em caso de conflito, o trabalho local permanece disponível para backup.

## Configuração pública

`cloud/public-config.js` contém apenas a URL do projeto e a chave publicável. Nunca inclua chaves secretas ou `service_role` no navegador.

## Cadastro por e-mail

A confirmação de e-mail do Supabase Auth permanece habilitada. Configure **Site URL** e redirecionamentos permitidos para os endereços publicados em Authentication → URL Configuration. O serviço padrão de e-mail do Supabase pode restringir destinatários; para usuários externos à organização, configure SMTP próprio. Não é necessário desabilitar a confirmação de e-mail.

## Verificações

Criação, atualização, conflitos de versão, isolamento entre usuários, bloqueio anônimo e views foram testados no banco com transação revertida. Os testes do cliente cobrem envio explícito, recuperação de fotos e histórico, falha de rede, conflito e mudanças durante um envio.

`schema.sql` documenta a migração aplicada `pcp_workspace_cloud_storage`. Não execute novamente em um banco já configurado.
