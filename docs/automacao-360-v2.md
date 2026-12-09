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

## Fase 4 — obras e transições observadas
Após v2, aplicar db/migrations/proar-automation-v3.sql. Dez gatilhos adicionais: nova obra, nova unidade, status da unidade, OS, orçamento, venda, compra, financeiro, PMOC e oportunidade importada. A leitura usa o estado empresarial e as chaves workprojects-<empresa> e workmap-<empresa>; o mapa é o atual da empresa, não todos os mapas históricos. A categoria da unidade corresponde ao campo kind. O status anterior opcional restringe a origem; condições existentes filtram o destino. Ao ativar/reativar, registrar baseline. Novos registros observados em gatilho de transição são baseline, não mudança. Revisões distintas de status permitem retorno a um estado anterior sem duplicar uma ocorrência. O cron de cinco minutos observa snapshots; não garante capturar mudanças intermediárias, exclusões ou alterações desfeitas entre ciclos. A tabela de histórico contém apenas identificadores e status. Nenhuma automação externa é executada.
Homologação: mudança INÍCIO → CONCLUÍDO criou uma tarefa; repetição zero; transição reversa filtrada; nova ocorrência criada; reativação sem retroatividade; scanner legado permaneceu idempotente. Antes de publicar, executar CI e aplicar v2 e v3 na ordem, com backup e verificação de compatibilidade.
