# V108 — Metas comerciais mensais por equipe

Na aba **Automação 360 → Relacionamento → Prioridades e cenário comercial**, depois de consultar as prioridades, a seção **Metas mensais por equipe** permite carregar um mês, definir metas em reais e consultar as dez revisões recentes (incluindo autor, hora e valores). A tabela preserva todas as revisões. Os IDs das linhas permanecem estáveis dentro do mês enquanto a equipe não é removida. Equipes aqui são rótulos de planejamento cadastrados pelo administrador, não vínculos de funcionários ou vendas. Não há leitura fictícia de desempenho por equipe, e a simulação comercial existente segue separada.

O módulo fica oculto por padrão. API administrativa, limitada ao tenant canônico da automação, com validação da empresa e da origem para gravações. O autor vem da sessão, a escrita é somente por anexação, e uma gravação concorrente exige consultar a versão atual. Nenhum dado de venda, financeiro ou fiscal é alterado.

## Homologação antes da ativação

1. Em banco exclusivamente de teste, aplique a migração `proar-commercial-team-goals-v108.sql` com autorização. Verifique que apenas a credencial do backend possui SELECT/INSERT, separando-a da credencial proprietária do schema, e nenhuma conta cliente possui acesso.
2. Habilite `PROAR_COMMERCIAL_TEAM_GOALS_ENABLED=true` apenas nesse ambiente. Com conta administrativa de teste vinculada à empresa canônica, lance duas metas fictícias; confira confirmação, recarga, revisão anterior e mês diferente.
3. Abra o mesmo mês em duas sessões de teste e confirme que apenas uma consegue gravar sobre a revisão inicial. Confirme também que outro tenant, um perfil não administrativo e uma origem diferente não acessam as metas.
4. Antes de liberar produção, autorize janela de migração e ativação. Se necessário, desligue a flag; preserve a tabela com o histórico. Não descarte dados de metas durante rollback.
