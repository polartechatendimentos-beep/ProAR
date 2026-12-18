# ProAR Automação 360 — auditoria e roteiro Dynamics V81–V160

Data: 18/12/2026. **Backlog de trabalho proposto, não implementação concluída.** A lista exata anterior de 80 itens não foi recuperada integralmente; esta versão reconstrói os dez blocos conhecidos e deve ser confrontada com o backlog original antes de iniciar qualquer item. Não contratar Dynamics/TOTVS/SendPulse: são referências funcionais.

## Achados verificáveis

- Produção consultada: `6d5446d044e009a7c06adb8bf41bc44448e9ef8d`; PR #464 head `e6b79684b78538212f97d2fdae78b9948678421b`. A metadata da PR ainda registra base `acf6db84...`; comparação por refs aponta 394 commits atrás e 12 à frente, merge-base `14871ad5caa66e419b8e439be00a98002fdf43a7`. PR dirty; CI histórico 49061768058 aprovado, não representa reconciliação.
- Inventário recursivo da produção: 2050 entradas. Comparação de blobs no merge-base/produção/head: 31 arquivos limpos, 1 já idêntico (tests/order-schedule-visibility.test.mjs), 1 sobreposto (app/page.tsx). O patch histórico da PR contém 35 arquivos; a comparação por refs atuais aponta 32 mudanças (inclui teste já idêntico). Não reaplicar patch histórico inteiro.
- #455, #424, #457 também alteram app/page.tsx; preservar mudanças atuais e revisar novamente antes de qualquer merge. #495 (130 arquivos), #456, #449, #427, #446, #442, #422, #550, #589, #612, #613, #523 e #620 foram inventariadas por arquivos, não homologadas. Não presumir autoria Claude somente por título.
- 22 testes isolados dos módulos comerciais executados localmente com node 24.24.0, todos passaram. Não equivalem a typecheck, lint, build, integração, smoke ou regressão visual completos. O workflow existente Validar ProAR instala dependências, audita dependências, executa typecheck/lint/test, guard, build e smoke; aguardar nova execução para revisão atual.
- Migração `db/migrations/proar-commercial-goals.sql` apenas arquivo de proposta, não executar (nem em staging sem autorização expressa). Banco, deploy e env de produção intocados nesta etapa. Não enviar mensagens, emitir fiscal, cobrar, baixar ou alterar dados reais.

## Protocolo obrigatório de coordenação

1. Antes de cada versão, comparar produção e PRs abertas pelos caminhos e comportamento, registrar evidência em issue/PR; marcar `reutilizar`, `integrar`, `corrigir` ou `novo`. Todas as linhas abaixo são candidatas A VALIDAR; coincidência de nome não comprova entrega. Conferir também o trabalho do Claude no GitHub; alterações externas não visíveis exigem confirmação do titular.
2. Uma versão por alteração lógica, branch feat/dynamics-vNNN a partir de SHA atual; não sobrescrever PR de outro trabalho, não implementar motor, cadastros ou tabelas paralelas. Atualizar matriz por PR, SHA, proprietário, testes, resultado e pendências; registrar dependências e bloqueios.
3. Preservar componentes, CSS e identidade existentes. Revisar desktop/mobile, tela de OS e Atendimento; testar acessibilidade, isolamento multiempresa, RBAC, idempotência, recuperação offline quando aplicável. Usar dados sintéticos. Nenhuma mudança de layout global.
4. Rodar teste específico, npm run typecheck, npm run lint, npm test, npm run build e smoke. Exigir CI da revisão atual; validar integrações em ambiente isolado, sem segredos de produção. Se falhar, corrigir antes da sequência; nunca marcar entrega pelo número da versão.
5. PRs em draft; sem auto-merge, sem publicação. Gate separado de homologação com evidências, autorização de migração (backup, reversão, impacto, ensaio em banco isolado aprovado) e aprovação de produção. Após aprovação específica, reconferir SHA e risco de conflito.

## Backlog V81–V160

### Field Service

Referências a confrontar: TOTVS / #495, #457, #341; lib/field-service-*, lib/field-offline-queue.ts.

| Versão | Candidato | Critério específico |
|---|---|---|
| V81 | Agenda por competências e restrições | Reaproveitar sugestões existentes; bloquear competência ausente e conflito de horário. |
| V82 | Capacidade e duração real | Comparar histórico elegível por serviço; indicar amostra insuficiente. |
| V83 | SLA contratual | Reusar contrato e relógio de OS; testar feriados, pausa e vencimento. |
| V84 | Roteirização consultiva | Validar endereços e janelas; não reagendar automaticamente. |
| V85 | Despacho supervisionado | Testar confirmação única e concorrência de dois operadores. |
| V86 | Histórico e saúde do ativo | Usar QR/equipamento existente; impedir vínculo entre clientes. |
| V87 | Offline e baixa supervisionada | Testar fila persistente, perda de conexão e reconciliação sem perda. |
| V88 | Manutenção preditiva | Validar dados mínimos e revisão humana; não gerar diagnóstico certo sem evidência. |

### Customer Service

Referências a confrontar: SendPulse / #589, #550, #613, #612; central atendimento existente.

| Versão | Candidato | Critério específico |
|---|---|---|
| V89 | Fila omnichannel unificada | Conferir ordenação e separação de canais, empresas e contas. |
| V90 | Distribuição e escalonamento | Testar SLA, atribuição concorrente e permissão. |
| V91 | Histórico e correlação | Conferir anexos, mensagens recebidas e ausência de duplicidade. |
| V92 | Notificações em segundo plano | Testar WhatsApp/e-mail, mobile, preferências e revogação. |
| V93 | Base de conhecimento | Controlar revisão, autoria, pesquisa e visibilidade. |
| V94 | Respostas rápidas contextuais | Reutilizar templates; testar placeholders e confirmação. |
| V95 | Incidentes e reabertura | Preservar histórico e responsável; validar transições. |
| V96 | Qualidade e satisfação | Medir amostra e resolução sem inventar CSAT. |

### Customer Insights

Referências a confrontar: SendPulse / lib/chatdesk-campaign*, lib/chatdesk-journey*, #464.

| Versão | Candidato | Critério específico |
|---|---|---|
| V97 | Identidade única do cliente | Detectar duplicatas sem mesclar automaticamente. |
| V98 | Segmentação dinâmica | Testar filtros e audiência por empresa com prévia. |
| V99 | Jornada visual com condições | Reutilizar motor e testar ramificações. |
| V100 | Consentimentos e frequência | Bloquear destinatário sem elegibilidade; testar opt-out. |
| V101 | Reativação da carteira | Usar histórico confiável da #464 e excluir negócios abertos. |
| V102 | Recorrência e retenção | Separar vendas, OS e contratos; testar janela temporal. |
| V103 | Atribuição de campanha | Associar conversão por ID; não inferir causalidade. |
| V104 | Relatório e experimento de campanha | Comparar segmentos sem disparar nem alterar cadastros. |

### Sales avançado

Referências a confrontar: #464, #523, lib/commercial-opportunities.ts.

| Versão | Candidato | Critério específico |
|---|---|---|
| V105 | Priorização de oportunidades | Validar regras e dados faltantes da #464. |
| V106 | Follow-up de orçamento | Integrar tarefa/jornada existente; testar idempotência. |
| V107 | Conversão comprovada | Verificar vínculo orçamento-venda-OS sem dupla contagem. |
| V108 | Metas por equipe | Revisões auditáveis; migração somente autorizada. |
| V109 | Previsão de pipeline | Distinguir cenário de receita; testar taxas insuficientes. |
| V110 | Renovação contratual | Reutilizar contratos e PMOC; testar limites inclusivos. |
| V111 | Venda cruzada consultiva | Reutilizar commercial-opportunities; validar elegibilidade. |
| V112 | Previsão fiscal estatística | Validar fechamento, backtest e fonte; não confundir caixa. |

### Copilot

Referências a confrontar: #456, #446, #442; lib/automation-copilot*, lib/automation-work-insight.ts.

| Versão | Candidato | Critério específico |
|---|---|---|
| V113 | Criação assistida de fluxo | Gerar rascunho validado; nenhuma ativação automática. |
| V114 | Condições compostas por IA | Validar operadores e esquema no servidor. |
| V115 | Copiloto de atendimento | Usar catálogo/agenda reais, escalar quando inconclusivo. |
| V116 | Copiloto comercial | Somente métricas agregadas, confirmação explícita. |
| V117 | Copiloto de obras | Sugestões rastreáveis, sem alterar medições. |
| V118 | Leitura de documentos e etiquetas | Revisão humana de OCR e proteção de anexos. |
| V119 | Avaliação de respostas | Fixtures sintéticas, alucinação, recusa e isolamento. |
| V120 | Governança de IA | Testar logs sem segredos, custo, limite e desligamento. |

### Project Operations

Referências a confrontar: TOTVS / #455, #495; API work-projects e módulo Obras.

| Versão | Candidato | Critério específico |
|---|---|---|
| V121 | Estrutura cliente-obra-ambiente | Reusar cadastro e validar hierarquia. |
| V122 | Planejamento de materiais | Reconciliar #455 e evitar duplicar lista de compra. |
| V123 | Cronograma e dependências | Validar datas, ciclos e replanejamento supervisionado. |
| V124 | Capacidade de equipe por obra | Reusar agenda e competências; testar sobrecarga. |
| V125 | Apontamento e custo de execução | Reutilizar horas e evidências; testar duplicidade. |
| V126 | Medições e aceite | Preservar histórico, estado e aprovação. |
| V127 | Margem previsto x realizado | Reusar custos TOTVS; separar dados ausentes. |
| V128 | Portfólio de obras | Validar progresso ponderado e filtros de empresa. |

### Finance

Referências a confrontar: TOTVS / #466, APIs automation/finance-overview e competence-result.

| Versão | Candidato | Critério específico |
|---|---|---|
| V129 | Conciliação consultiva OFX | Validar duplicatas e divergências sem baixar automaticamente. |
| V130 | Integração PIX supervisionada | Reusar BTG/PDV; testar sandbox e assinatura de webhook. |
| V131 | Contas a receber e cobrança | Respeitar parcelas e aprovação; sem envio automático. |
| V132 | Competência e fechamento | Separar caixa, competência e fiscal; testar estorno. |
| V133 | Centro de custo e margem | Reusar alocação; validar total e arredondamento. |
| V134 | Previsão de caixa | Explicitar premissas, lacunas e cenários. |
| V135 | Aprovação financeira | Testar segregação de função e trilha de auditoria. |
| V136 | Indicadores executivos | Conferir fonte e filtros; reconciliar demonstrativo. |

### Supply Chain

Referências a confrontar: TOTVS / lib/predictive-stock*, lib/stock-analytics.ts.

| Versão | Candidato | Critério específico |
|---|---|---|
| V137 | Saldo e reserva de insumo | Testar concorrência e saldo por unidade. |
| V138 | Estoque móvel do técnico | Reusar vehicle-stock; testar transferência e devolução. |
| V139 | Conversão kg/metro | Validar unidade e precisão, rejeitar fator ausente. |
| V140 | Reposição recomendada | Validar consumo, prazo de compra e limiar. |
| V141 | Pedido de compra supervisionado | Vincular fornecedor, requisição e autorização. |
| V142 | Rastreio de lote e série | Conferir vínculo único e histórico. |
| V143 | Inventário e divergência | Testar contagem, ajustes aprovados e auditoria. |
| V144 | Custos e giro de estoque | Validar fonte e unidade, não inferir custo inexistente. |

### Business Central

Referências a confrontar: TOTVS / cadastros, PDV, fiscal e multiempresa existentes.

| Versão | Candidato | Critério específico |
|---|---|---|
| V145 | Cadastro unificado e deduplicação | Reusar IDs canônicos; testar conflitos. |
| V146 | Permissões multiempresa | Testar escopo de sessão, cabeçalho e recurso. |
| V147 | Catálogo e tabelas de preço | Reusar varejo/atacado e histórico de alteração. |
| V148 | Integração PDV-estoque-financeiro | Revisar idempotência de venda e lançamento. |
| V149 | Integração fiscal supervisionada | Validar campos, rejeição e retentativa sem emissão real. |
| V150 | Documentos e evidências | Reusar GED e controlar anexos e acesso. |
| V151 | Auditoria de operações | Testar autoria, revisão e evento sem dados sensíveis. |
| V152 | Indicadores por empresa | Reconciliar recortes e proibir vazamento entre tenants. |

### Power Automate / RPA

Referências a confrontar: TOTVS + SendPulse / #449, #427, #424, lib/automation-engine.ts.

| Versão | Candidato | Critério específico |
|---|---|---|
| V153 | Catálogo único de eventos | Inventariar eventos e impedir segundo motor. |
| V154 | Editor condicional e transições | Reusar definição; validar ciclo e condições. |
| V155 | Fila idempotente e retentativas | Testar falhas, atraso e chave de deduplicação. |
| V156 | Agendamento e calendário | Testar fuso, feriado e concorrência. |
| V157 | Conectores e webhooks | Testar autenticação, replay e payload inválido. |
| V158 | Simulador e dry-run | Demonstrar ações previstas sem efeitos externos. |
| V159 | Monitoramento e incidentes | Reutilizar health e alertas; testar recuperação. |
| V160 | Homologação e rollback | Verificar CI, regressão visual, migração aprovada e rollback. |

## Estado de homologação

Todas as 80 versões estão **a validar**; nenhuma está declarada implementada por este documento. V105–V112 dependem da revisão da #464; V81–V88 dependem da convergência com #495 e #457. Abrir entregas somente após classificação e teste específico. Não criar 80 PRs vazias.
