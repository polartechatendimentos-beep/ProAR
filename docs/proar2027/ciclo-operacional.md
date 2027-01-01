# Ciclo operacional PolarTech / ProAR — 01/01/2027

Escopo do gestor: lead → orçamento → OS → reserva/baixa → cobrança → comissão → pesquisa → reativação. Este roteiro distingue os recursos encontrados no código, as correções desta revisão e o trabalho ainda necessário. Nenhuma ativação ou mudança de produção é feita por este documento.

| Módulo | Base encontrada | Regra/validação a fechar |
| --- | --- | --- |
| Cadastro, perfis, histórico | clientes, catálogo, `state-access`, `permissions`, auditoria operacional e controle de revisão do estado | Manter ID único, empresa e permissões; preservar registros legados e verificar identidade antes de vincular. |
| Agenda e OS | `order-schedule-validation`, `agenda-batch`, agenda, app técnico, evidências | Guardar conflito e duração no servidor; neste pacote validar expediente cadastrado, ausências e técnico indisponível. Quando não há expediente, não oferecer automaticamente; formulário manual sinaliza conferência. Não inferir horários ou dias de trabalho. |
| Comercial | `chatdesk-crm`, CRM por número, revisão de propostas, `chatdesk-follow-up-plan` | Aprovação válida/versão correta gera OS aberta, não horário; rever lembrete de 2 dias sem resposta, consentimento e janela do canal, pedido de interrupção, deduplicação e aprovação de ativação. O motor existente deve ser reutilizado, sem criar segundo disparador. |
| Financeiro | `operational-ledger` cria conta a receber por OS concluída sem duplicar; DRE e baixas formalizadas | Cobrança interna deve distinguir valor confirmado de catálogo a conferir; não emitir cobrança externa com valor não confirmado. Neste pacote ampliar previsão visual 30/60/90 dias com agrupamento semanal; conferir valores diários. |
| Precificação | `budget-pricing`, `protected-margin`, `budget-approval-risk` | Verificar regras por custo/serviço, deslocamento, mão de obra, imposto e margem mínima na gravação; exigir decisão por alçada, bloquear preço não confirmado em mensagens. |
| Estoque e compras | `operational-ledger`, compra/recebimento, `predictive-stock`, `purchase-demand-readiness`, estoque localizado de obra | Projetar reserva por OS e depósito/veículo com saldo físico comprovado. Não baixar na reserva nem duplicar movimentos; contabilizar consumo efetivo na conclusão, estornar com trilha quando aplicável. |
| Contratos | `automation-recurring-billing-preview`, contratos, PMOC repetitivo, ledgers | Definir vigência/reajuste e regra por período; geração única idempotente de OS/cobrança, sem agendar fora do expediente ou emitir fiscal/cobrança indevida. |
| Equipe | `work-routes`, ponto, produtividade e `commissions` | Separar previsão de produção e comissão elegível por quitação integral vinculada. Neste pacote verificar título, baixas, razão, estorno e data do pagamento; não pagar, lançar ou emitir comissão. |
| Marketing | origem do CRM, consentimento, histórico e jornadas | Preservar origem na venda/OS, revisar custo por canal com dados reais, CAC/retorno com métricas explícitas. Pesquisa pós-serviço e reativação só com regras de consentimento, envio e deduplicação. |

Ordem incremental: (1) núcleo e agenda; (2) comercial e lead/OS; (3) cobrança/precificação; (4) reserva e baixa localizada; (5) recorrência; (6) comissão e produtividade; (7) marketing e motor único. Em cada pacote: testes de domínio e interface com dados simulados, homologação e autorização antes de publicação. O roteiro visual anterior (menu ERP, topo, descrição OS, semana de 7 dias e polimentos) permanece pendente como pacote separado.

### Reserva localizada em OS (pacote seguinte)

- Situação programada/atendimento: reivindicação por OS, produto e local; usa ficha técnica congelada, deduz consumo já lançado quando a OS é reaberta. Não grava nova movimentação, nem infere quantidade em serviço sem composição.
- Local da retirada conforme o livro existente: veículo vinculado à OS ou estoque central padrão; sem evidência localizada, nova reserva não pode ser confirmada. Depósitos adicionais e materiais fornecidos pelo cliente dependem de composições/vínculos explícitos.
- A transação autorizada recusa nova falta ou agravamento de falta em reservas ativas; cancelamento libera a reserva e conclusão contabiliza consumo pela trilha existente. Faltas históricas são exibidas, sem bloquear alterações não relacionadas ou reposição corretiva.
- Consulta de estoque mostra saldo registrado, reserva e disponibilidade por localização e detalhamento OS, separando falta de evidência. Sem lançamento real nos testes.

### Proteção da margem comercial (orçamentos)

A alçada de desconto existente continua válida. A margem percentual cadastrada no markup passa a ser limite de aprovação gerencial; desconto com margem configurada mas composição incompleta exige conferência e aprovação, sem supor custo ausente. Custos, taxas, encargos e margem são reavaliados na conversão e no link público, com aprovação ligada à versão de condições e evidência de custo. Somente perfil com privilégio de aprovação pode configurar ou reduzir margem positiva. Registros de aprovação anteriores permanecem na trilha; um novo custo invalida a autorização antiga para nova conversão. O PDV avulso, política de aprovação por venda e valores de catálogo comercial ainda precisam de pacote separado; nada foi publicado ou enviado.

### Proteção da margem comercial (PDV avulso)

- Antes de confirmar venda nova ou rascunho sincronizado, revalidar preço, descontos, custo e política de margem sobre as linhas da venda. Para preço ajustado, considerar referência de catálogo validada pelo servidor. Quando a margem estiver abaixo do mínimo/equilíbrio ou política configurada não puder ser comprovada com desconto, bloquear o operador e solicitar autorização explícita em sessão do gestor com motivo.
- Autorizações são registradas pelo servidor (identidade autenticada, data, motivo, evidência de condições); campos enviados pelo navegador não servem como prova. Reabertura de rascunho não guarda autorização nem confirma recebimento; se houver edição comercial posterior, reavaliar e preservar autorizações anteriores. Nenhuma mudança automática nos preços.
- A interface exibe aviso no carrinho sem perder os itens; testes usam somente fixtures. Aprovação assíncrona remota por outro funcionário permanece pendente.

### Fechamento técnico e financeiro (auditoria do gestor de 01/01)

- Na conclusão da OS mobile, o técnico pode registrar valor acordado e forma prevista de pagamento ou encaminhar para conferência. Se houver valor diferente já registrado, exige revisão. Somente gestor enxerga valor registrado por OS na projeção; técnico não recebe razão, custos, valores de terceiros ou dados fiscais. Rascunho permanece local e criptografado.
- OS concluída sem valor confirmado não cria conta a receber de zero nem precifica por catálogo. Valor explícito cria uma única conta em aberto e preparação fiscal interna (não emite NFS-e, não confirma Pix/cartão e não envia link). OS de contrato/empenho ou sem cobrança não gera lançamento direto. Títulos legados e recebimentos existentes permanecem intocados; conferência exibe pendência e exige confirmação.
- Próximos passos do novo roteiro: ação supervisionada para revisar pendências históricas, painel gestor usando títulos/razão e competência real (não data agendada), correções de layout e carregamento, origem marketing, recorrência. Nunca marcar retroativamente OS como concluída ou liquidar títulos sem dados confirmados.
