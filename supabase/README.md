# Banco PCP PRO

## Revisões dos relatórios

Na instalação nova, execute `schema.sql` inteiro. Em um banco com o PCP PRO já instalado, execute apenas a seção iniciada em `-- PCP REPORTS:` até o fim. Mantenha o esquema `pcp_private` fora dos esquemas expostos na API. Salve o projeto na nuvem antes de emitir a primeira revisão.

Cada projeto salvo tem sua própria sequência por conta proprietária. A emissão é serializada no banco por projeto. A mesma chave e conteúdo recuperam a emissão original, inclusive autor, data e comparação. O histórico consulta 50 revisões por vez. Cada documento tem limite de 25 MiB em JSON. A exclusão da conta proprietária apaga os relatórios do seu espaço.

### Compartilhamento entre contas

Dispositivos da mesma conta já usam a sequência comum. Para contas distintas, o administrador pode vincular os participantes autorizados no editor SQL. Confira os UUIDs no cadastro de usuários, confirme a autorização do proprietário e confira o identificador interno do projeto em ambos os espaços. O vínculo compartilha o histórico completo e a emissão de relatórios desse projeto, inclusive anexos. A programação de cada conta permanece independente. Projetos apenas com o mesmo nome continuam separados.

Substitua os três valores do exemplo antes de executá-lo. Ambas as contas precisam de um espaço salvo. Escolha um único proprietário para o grupo e ligue cada participante diretamente a ele, de preferência antes da primeira emissão. As revisões pessoais anteriores do participante ficam separadas e voltam a aparecer ao remover o vínculo.

```sql
insert into pcp_private.report_members (owner_id, member_id, project_id)
values ('UUID_DO_PROPRIETARIO', 'UUID_DO_PARTICIPANTE', 'ID_INTERNO_DO_PROJETO');
```

Para revogar esse compartilhamento, execute separadamente o comando abaixo com os mesmos identificadores.

```sql
delete from pcp_private.report_members
where owner_id = 'UUID_DO_PROPRIETARIO' and member_id = 'UUID_DO_PARTICIPANTE'
  and project_id = 'ID_INTERNO_DO_PROJETO';
```

O teste `node supabase/reports.test.mjs` usa PostgreSQL em memória com `@electric-sql/pglite@0.3.14`. Aceita como argumento opcional o caminho absoluto da pasta do pacote instalado em um diretório temporário.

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
