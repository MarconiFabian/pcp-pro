# PCP PRO 4.7.7

## Avanço por ativo

Esta versão inclui avanço por ativo, projetos, equipes, jornada, produtividade e controle nominal de efetivo.

- Em **Editar tudo**, selecione **Controlar programação e avanço por ativo**. Informe nome, unidade e quantidade total de cada ativo. A opção **Indivisível** distribui peças inteiras; metros e outras medidas divisíveis usam duas casas decimais.
- O calendário permanece na atividade. Cada ativo recebe uma distribuição própria nos dias de execução, ponderada pelo turno: manhã/tarde têm metade do peso de um dia inteiro. Preparação e fabricação continuam uma vez por atividade.
- Clique em um card diário para abrir todos os ativos daquele dia. Informe quantidade ou **% da meta do dia**; campo vazio preserva o apontamento anterior. A entrada representa o total executado naquele dia, não um acréscimo ao valor já salvo.
- O card diário mostra **executado/programado**, na unidade de cada ativo. Sua cor usa somente o percentual daquele dia. Dias sem execução continuam cinza. A exibição pode ser alterada para porcentagem por ativo.
- O card principal mostra os totais acumulados dos dois primeiros ativos e permite abrir a lista completa. O percentual geral usa os pesos dos ativos, sem somar unidades diferentes. O filtro de ativos e o botão **+ itens** mantêm o tamanho dos cards com listas maiores.
- **Distribuir saldo nos dias restantes** solicita confirmação, preserva execução e linha de base e substitui somente as previsões do período escolhido. Dias já apontados mantêm a quantidade realmente executada; o saldo é distribuído nos dias sem apontamento.
- Registros antigos com execução agregada de vários ativos permanecem no modo anterior: o aplicativo não infere a qual ativo pertence o avanço histórico. Quantidades e unidades executadas são protegidas durante a edição.
- Os novos apontamentos usam os mesmos registros de programação, histórico, backup, recursos e sincronização existentes. Não houve alteração de banco ou de autenticação.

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
## Controle de Quantitativos

O menu **Controle de Quantitativos** cadastra quantitativos por tipo, identificação/fluido, frente, local, trecho e unidade. Tipos e unidades são livres. O botão **Levantamento de tubulação** permite revisar e cadastrar os 45 quantitativos positivos da imagem enviada, sem sobrescrever cadastros existentes ou atribuir execução fictícia.

Em **Editar tudo**, selecione a origem do ativo após escolher frente e local e informe a quantidade desta equipe. O calendário e os avanços individuais existentes são reutilizados. O saldo é derivado dos apontamentos reais e das quantidades diárias ainda pendentes, sem descontar execução duas vezes. Cancelar dias libera a previsão, e atividades na lixeira não consomem saldo; restaurar recupera o vínculo. Excesso de programação e prazo são avisos, sem forçar datas.

Cards de ativos exibem executado, programado pendente e disponível com uma barra segmentada. A evolução por área admite vários locais e mantém quantidades separadas por tipo e unidade, com percentual geral calculado por pesos de esforço configuráveis. A linha do tempo permite abrir o avanço ou a edição da atividade. Os novos apontamentos preservam equipe, supervisor e encarregado; registros anteriores sem essas informações são identificados como não registrados. Revisões de quantitativo/prazo e correções de execução preservam histórico.

Os novos campos usam o documento e o backup existentes, sem migração de banco ou publicação. Os dados são preservados na programação e no backup.

## Copiar para WhatsApp

Na programação, **Copiar para WhatsApp** abre uma prévia com períodos do dia, semana completa (segunda a domingo), a partir de hoje, mês e intervalo livre. Os filtros próprios incluem supervisor, encarregado, equipe, frente e local. É possível gerar uma mensagem por equipe e escolher a mensagem para copiar. O texto destaca o saldo diário pendente, preserva ativos e unidades separados, inclui etapas, turnos, responsáveis e reservas de apoio. Realizado/concluídas, observações e avanço acumulado são opções. O botão copia o texto para a área de transferência; se o navegador negar acesso, a prévia pode ser selecionada e copiada manualmente. Não há envio ou integração com o WhatsApp.

## Projetos e programações

O seletor **Projeto** e o botão **Novo projeto** representam a obra inteira. Dentro dela, o seletor **Programação deste projeto** e **Nova programação** organizam os planejamentos. O menu **Projetos** lista as obras e suas programações. Novos projetos começam sem atividades, equipes, equipamentos ou quantitativos herdados de outra obra. As planilhas antigas são preservadas, cada uma em um projeto independente; importações antigas sem vínculo também recebem um projeto próprio, sem tentar adivinhar agrupamentos.

Programações do mesmo projeto compartilham locais, disciplinas, equipes, frota e cadastros de quantitativos. A execução e as datas pertencem a cada programação. O Controle de Quantitativos consolida as reservas e a execução de todas as programações do projeto; cada lançamento identifica sua programação e abre o apontamento original. Os cadastros de outros projetos não são alterados. O backup completo inclui todos os projetos; o backup em Cadastros contém o projeto atual. As mensagens para WhatsApp identificam o projeto e a programação ativa.

As mensagens para WhatsApp apresentam primeiro a ação e a meta diária em linguagem direta (ex.: “Montar 17 m de tubulação — AID”). A data aparece uma vez por dia, nomes iguais de projeto e programação não se repetem e local/turno/equipe vêm abaixo da instrução. Metas cadastradas em % são identificadas em pontos percentuais; escopos sem ativo identificado recebem aviso de revisão. O texto não inventa serviço, converte unidades ou arredonda as quantidades do planejamento.

## Equipe, jornada, HHT e produtividade

Em **Editar tudo → Formação da equipe e jornada**, informe função, número de pessoas e classificação entre produção direta e apoio. O catálogo inicial reúne 39 funções sem repetições e aceita novas funções. A formação pode ser salva no cadastro da equipe para reutilização. Supervisor e encarregado não são contados como efetivo apenas pelo preenchimento dos nomes.

O botão **Jornada** ao lado do projeto configura horas por pessoa/dia, inicialmente 6 h. Cada atividade aceita uma jornada própria, inclusive fracionada, até 24 h; manhã e tarde usam metade da jornada inteira. A atividade conserva a jornada programada quando o padrão do projeto muda. Sem equipe formada, datas, responsáveis e quantidades continuam disponíveis, sem estimar HHT ou produtividade por HH.

No card principal, **HH / índice** permite manter as datas e calcular a produtividade necessária, manter o índice e calcular produção/término, ou definir a duração em dias de trabalho. A prévia compara quantidades antes/depois antes de aplicar. Índices podem ser informados em unidade/HH ou HH/unidade. Para vários ativos, as parcelas de HH não podem superar 100%. O ajuste do dia fica no apontamento diário em **Índice / prazo deste dia**, com redistribuição do saldo pelas datas existentes ou pelo índice dos outros dias. Ajustes pontuais não alteram a jornada e o índice gerais da atividade.

No avanço diário, expanda **Equipe e horas realmente trabalhadas** e confirme pessoas e horas reais, com jornada por função ou um valor aplicado a todas. O HHT é registrado uma única vez por atividade/dia, mesmo com vários ativos. Para índices individuais, distribua os HH entre os serviços; sem rateio, o HHT fica na atividade e nenhum índice individual é inventado. O índice acumulado usa somente quantidades e HH dos dias com rateio. Produção direta e apoio são discriminados. Correções das horas mantêm histórico.

Os recálculos preservam execução, horas confirmadas e linha de base. Datas de outros ativos, preparação e fabricação não são movidas pelo cálculo de um serviço. Reservas de apoio fora das novas datas permanecem com aviso para revisão. A mensagem para WhatsApp pode incluir a formação e os HH previstos, sem duplicar o efetivo entre ativos.

Fontes: `planning/labor-model.js`, `planning/labor.jsx`, `planning/productivity-model.js` e `planning/productivity.jsx`. Os campos utilizam o documento existente, sem alteração de estrutura do banco.

O cálculo de índice reaproveita a formação da atividade ou, em registros sem formação própria, a equipe vinculada no mesmo projeto. Formações explicitamente vazias e ajustes por dia são respeitados. A tela identifica a origem do efetivo. Sem índice previamente informado, quantidades e HH programados geram uma previsão inicial editável; esse índice calculado do planejamento não representa produtividade já realizada. Sem efetivo ou rateio suficiente, o sistema informa a ausência de dados e não estima pessoas pelo nome da atividade.

## Sugestões de nomes por projeto

Ao salvar em Nova atividade ou Editar tudo, nomes de atividade, supervisor, encarregado, frente, local, ativo livre e unidade ficam disponíveis para reutilização por sugestões enquanto se digita. Os valores já existentes nas programações também alimentam as sugestões. Locais são filtrados pela frente. Os campos continuam livres e selecionar um nome não preenche outros dados nem altera atividades anteriores. A memória acompanha o backup e as programações do mesmo projeto, inclusive após editar ou remover a atividade de origem; outros projetos mantêm suas próprias sugestões. Cancelar um formulário não cadastra os nomes digitados.

## Efetivo e equipes

O menu lateral **Efetivo e equipes** oferece o modelo Excel em `templates/efetivo-pcp-pro.xlsx`, importação com prévia e confirmação, cadastro de pessoas, formação de equipes, disponibilidade por dia e avisos de sobreposição. O modelo contém **Matrícula, Nome e Função**. Matrículas são texto para preservar zeros à esquerda; registros existentes são atualizados pela matrícula. Homônimos com matrículas diferentes são permitidos. Duplicidades na planilha e campos obrigatórios ausentes impedem uma importação parcial. Também é possível importar CSV com os mesmos cabeçalhos.

Em **Formar equipe**, escolha a disciplina, o número, os integrantes e o supervisor/encarregado habituais. Em **Editar tudo**, selecionar essa equipe carrega pessoas, funções e responsáveis. Os integrantes podem ser ajustados somente naquela atividade, e o HHT previsto é calculado pela formação nominal e pela jornada. A programação guarda cópias dos nomes, matrículas e funções; editar a equipe ou reimportar pessoas não altera o histórico das atividades já salvas. Supervisor e encarregado só contam como efetivo se também forem selecionados como integrantes.

Os avisos comparam matrícula, data e turno em todas as programações do projeto. Manhã e tarde em atividades diferentes não se sobrepõem; dia inteiro sobreposto à manhã ou tarde gera aviso. Vários ativos e etapas da mesma atividade não repetem a alocação da pessoa. O aviso aparece na programação e em **Avisos de conflito**, sem impedir o salvamento. Arrastar ou reprogramar atividades atualiza os avisos a partir das novas datas. Equipes por quantidade continuam disponíveis para atividades sem integrantes identificados.

O cadastro nominal acompanha o documento, backup e sincronização autenticada já existentes em `pcp_workspaces`; não é publicado no código do site e não exige nova tabela ou alteração de permissões no banco. Sem login, fica salvo no navegador como os demais dados. A importação é lida no navegador. O limite de arquivo é 10 MB; o limite de sincronização da conta continua sendo o existente.

Em **Efetivo e equipes → Montar equipes**, selecione a disciplina, o supervisor e um encarregado por equipe com as funções de liderança cadastradas na planilha. Divida o efetivo elegível por função ou informe as vagas de cada equipe. Revise as sugestões antes de salvar as formações.
