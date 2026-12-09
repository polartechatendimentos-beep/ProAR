# ProAR Automação 360 — etapa avançada
Base: produção PR 448. Aplicar db/migrations/proar-automation-v2.sql somente após a migração anterior; homologar primeiro. Nenhum fluxo é ativado automaticamente. A migração altera apenas estruturas da própria automação; não dispara mensagens ou escrituração.
## Recursos
- Até 8 condições de status/categoria, combinadas por E/OU, igualdade/diferença; ausência de campo não satisfaz regra.
- Caminho principal e alternativo, até 8 etapas sequenciais por caminho, tarefas e aprovações administrativas. Rejeição encerra o processo.
- Espera antes da etapa e SLA em minutos, 0 sem SLA; atualização pelo cron existente.
- Histórico de definição e decisão em auditoria; processos usam snapshot das etapas ao iniciar.
- Gatilhos adicionais: cliente, estoque, produto, fornecedor, equipamento. Leitura do estado operacional; não são transações nem movimentações de estoque.
- Indicadores de pendências, aprovações, atrasos e etapas concluídas.
## Testes e limitações
Homologar criação sem retroatividade, caminhos E/OU, aprovação/rejeição, espera, SLA, deduplicação, legado e acesso administrativo. Responsável/setor é texto informativo, não concede permissões nem encaminha notificações. Desativar fluxo impede novos processos, mas processos já iniciados continuam. Scanner observa novos registros persistidos, não mudanças intermediárias de status. O MVP permanece restrito à PolarTech.
## Continuação do plano
Faltam eventos de transição e obras; atribuição real e escalonamento com permissões; GED e contratos; conectores, webhooks com autenticação e fila de retentativas; cobrança/conciliação e fiscal com validação explícita; integração com Atendimento/CRM existente e IA assistida; BI de rentabilidade; RPA. Inventariar os serviços atuais de cada módulo antes de adicionar duplicações. Não confundir aprovação interna com emissão fiscal, cobrança ou aprovação contábil efetiva.
