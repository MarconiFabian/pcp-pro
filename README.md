# PCP PRO 4.7

Aplicativo de programação de atividades e recursos, recuperado da versão 4.5 do projeto Modernizar Programa de Atividades.

## Abrir o aplicativo

https://marconifabian.github.io/pcp-pro/

## Recursos

- Programação e acompanhamento das atividades com cronograma Gantt.
- Quantidades programadas e realizadas, equipes e recursos.
- Ativos, preparação, fabricação, andaimes e recursos no formulário **Editar tudo**.
- Calendário compacto com seleção de atividades e dias, movimentação por arraste e ações em lote.
- Reprogramação de saldos atrasados para hoje por clique, preservando o executado.
- Sequenciamento livre, com avisos e sem bloqueio por preparação, fabricação ou andaime.
- Pausas, histórico e lixeira recuperável.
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

As fontes da programação estão em `planning/ui.jsx` e `planning/model.js`; os estilos ficam em `planning/planning.css`. O arquivo `planning/legacy-runtime.js` preserva a distribuição original e seus comandos de armazenamento, execução e exportação. O build aplica as adaptações verificadas e gera `planning/app.js`.

O formulário atual está em `planning/activity.jsx`, com as regras de calendário, equipes e ativos em `planning/activity-model.js`.

As fontes da integração estão em `cloud/`, a estrutura do banco em `supabase/` e os testes em `tests/`.

```sh
npm ci
npm run build
npm test
```

O build recompila o cliente Supabase e verifica a ponte de inicialização com o aplicativo original. A chave incluída é publicável; as regras de acesso são aplicadas pelo banco. Veja `supabase/README.md` para a configuração de confirmação de e-mail e os limites desta versão.

## Publicação

O arquivo `index.html` carrega `planning/app.js`, os estilos e a integração de nuvem com identificadores de versão para renovação do cache. GitHub Pages publica a pasta raiz da branch `main`; os arquivos gerados são versionados.

## Programação livre

- **Editar tudo** mantém o calendário rápido visível: marque dias e escolha manhã, tarde ou dia inteiro por dia. Início, fim e turno padrão ficam no cabeçalho da atividade.
- Supervisor, Equipe e Encarregado são campos separados. O cadastro de equipes tem numeração única por disciplina, como **Equipe 01 - Mecânica**; atividades reutilizam o mesmo cadastro. Sobreposição no mesmo turno gera aviso, mantendo a programação livre.
- **Frente** é a área/local da atividade (por exemplo HT ou Tancagem). **Local** é a coordenada dentro da área (por exemplo HT - 2º piso).
- Preparação e fabricação são etapas da atividade, uma vez por atividade. Ativos guardam somente identificação, unidade e quantidade, compartilhando equipe, local e período da atividade. As quantidades dos ativos não mudam automaticamente a meta nem a execução já registrada.
- Os cards exibem local, início/fim, equipe e turno; o efeito glass é mantido nos painéis, calendário, formulário e cartões.
- A cor dos cards acompanha o avanço executado: cinza em 0%, azul acima de 0% até antes de 50%, amarelo de 50% a menos de 80%, azul-esverdeado de 80% a menos de 100% e verde em 100%. O card da atividade usa o avanço ponderado das suas etapas; os cards dos dias usam o avanço da etapa correspondente. As cores mantêm transparência e efeito glass.

- Use **zero dias** para não programar preparação ou fabricação. Os dias marcados após essas etapas ficam para a execução. Se preparação e fabricação ocuparem todos os dias marcados, não haverá um dia extra de execução.
- Arraste o nome da atividade para deslocar suas etapas pendentes mantendo o espaçamento. Arraste um cartão de dia para mover somente seu saldo. No celular, selecione e use **Mover seleção**.
- **Reprogramar atrasadas para hoje** só roda ao clicar. Respeita fins de semana e exceções do calendário e preserva datas com apontamento real. Etapas concluídas não são movidas.
- Ao selecionar uma atividade, suas etapas são selecionadas. Também é possível selecionar dias individualmente.
- Excluir uma atividade envia seus dados completos para a lixeira da planilha. Retirar dias elimina somente a previsão pendente, deixando o saldo a programar. **Ctrl+Z** também desfaz a última operação nesta sessão.
- Aplicações do antigo cadastro de materiais continuam preservadas no documento e no histórico; seus itens são aproveitados na lista de ativos sem conversão em execução. Etapas e apontamentos antigos são mantidos ao editar os novos campos.
- Preparação, fabricação e andaimes não bloqueiam apontamentos e não forçam outras datas. Pausas explicitamente registradas e validações de quantidade/unidade executada continuam protegidas.
