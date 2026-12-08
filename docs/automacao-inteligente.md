# ProAR Automação Inteligente — fases 1 e 2

## Escopo atual
- Editor visual linear, seis modelos, tarefas internas e aprovações, simulação e histórico.
- Fluxos novos desativados, acesso administrativo por empresa.
- Gatilhos: manual, nova obra, nova licitação (inclusive cadastro pelo radar), novo documento e novo item de checklist.
- Condições: sempre, status, cidade, UF, risco e tipo. Comparação de texto sem distinção de caixa.
- Outbox transacional por INSERT: somente empresas com fluxos ativos naquele gatilho geram eventos. O evento captura os IDs dos fluxos ativos na criação; no processamento usa as definições atuais desses IDs, desde que ainda ativos.
- Fila persistente, deduplicação de execução por fluxo/evento, lease de cinco minutos, até cinco tentativas automáticas com atraso crescente e reprocessamento administrativo de falhas.
- Cron protegido por CRON_SECRET, configurado a cada cinco minutos (verificar suporte no plano Vercel). Processamento manual restrito à empresa da sessão.

## Homologação — obrigatória antes de produção
1. Conferir JWT_SECRET ou AUTH_SECRET e CRON_SECRET, sessões administrativas com companyId válido e ambiente isolado.
2. Aplicar db/migrations/automation-v1.sql e depois db/migrations/automation-v2.sql no banco de homologação; verificar tabelas, índices e os quatro triggers. Não usar somente db:push: ele não instala funções e triggers SQL.
3. Executar npm ci, npm run typecheck e npm run build. Conferir o preview e a execução de CI.
4. Simular condições verdadeiras e falsas; verificar simulated/ignored sem tarefa real. Executar fluxo manual ativo, concluir tarefa e verificar rejeição da segunda conclusão.
5. Testar aprovação, rejeição e permissões, incluindo segregação de IDs de outra empresa.
6. Testar os quatro INSERTs com fluxo ativo e inativo; verificar criação do evento na mesma transação, rollback sem evento e isolamento. Processar fila e conferir uma execução por fluxo/evento. Testar cron com segredo inválido e válido.
7. Simular falha transitória em homologação, verificar atraso, cinco tentativas, falha definitiva e reprocessamento manual. Testar dois workers simultâneos e recuperação após interrupção.
8. Conferir o funcionamento dos demais módulos, o plano Vercel e os índices. Caso seja necessário rollback de aplicação, remover os quatro triggers em homologação antes de remover tabelas da fila; preservar dados até decidir retenção. Não aplicar migrações em produção sem backup e aprovação.

## Limitações
- Não há envio WhatsApp/e-mail, IA, fiscal, cobranças, estoque, agenda, OS/PMOC nem ramificação múltipla. As rotas de OS e persistência comercial precisam de análise prévia de segurança e integração.
- A fila é interna, não integra as demais filas do ERP; o histórico mostra 100 registros recentes, não trilha imutável completa. Aprovação não tem papéis granulares.
- Eventos registrados pelo trigger do banco não têm actorId, apenas empresa e origem. Alterações posteriores no fluxo podem modificar uma execução ainda pendente.
- Uma falha no INSERT da outbox pode bloquear o cadastro de origem, pois a atomicidade é intencional. Validar migrações, desempenho e integridade antes de ativar.
- Não foi aplicado banco de produção nem realizada publicação.
