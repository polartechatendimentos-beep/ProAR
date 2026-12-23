# Customer Insights V97–V104 — revisão da base de produção

Base comparada: 6d5446d044e009a7c06adb8bf41bc44448e9ef8d. Este lote usa o CRM e a Carteira para Retorno existentes. Nenhuma unificação, migração, envio ou ativação de campanha.

| Versão | Classificação | Evidência e próximo passo |
|---|---|---|
| V97 | Implementada neste PR, pendente de homologação | Consulta administrativa somente leitura por cadastro da empresa, documento numérico válido, e-mail e telefones normalizados em campos alternativos; coincidência de contato não comprova identidade. IDs repetidos são reportados separadamente. |
| V98 | Reuso encontrado, não homologado | `chatdesk-campaign-audience.ts` filtra por empresa e faz prévia. Conferir filtros, paginação e suíte com empresas distintas. |
| V99 | Reuso encontrado, não homologado | `chatdesk-journey-conditions.ts` e `chatdesk-journey-preview.ts` dão base para condições e simulação. Conferir o editor e ramificações de ponta a ponta. |
| V100 | Reuso encontrado, não homologado | `chatdesk-marketing-consent.ts` e `chatdesk-broadcast-draft.ts` tratam elegibilidade da prévia. Testar janela, revogação e frequência, sem envio real. |
| V101 | Parcial neste PR | Carteira existente exclui OS abertas; agora também separa orçamento ativo, considera telefones secundários e prioriza a data real de conclusão quando registrada. A data da OS concluída permanece como fallback legado. Ainda falta reconciliar contratos e histórico da #464. |
| V102 | Pendente | Não usar a carteira de OS como medição de retenção por vendas e contratos. Conciliar cada fonte e janela. |
| V103 | Pendente | `chatdesk-crm-report.ts` associa orçamento à OS/venda, sem atribuição de campanha. Só associar campanha com identificador verificável. |
| V104 | Pendente | Relatório comparativo de segmentos, sem efeitos externos; depende de eventos de campanha verificáveis. |

Homologação com dados sintéticos: confirmar consulta na aba CRM de perfil administrativo com permissão de clientes; não exibir o contato/documento que originou coincidência; comparar com outro perfil e outra empresa; verificar na carteira que o orçamento em andamento é separado de reativação. Não é necessário disparar mensagens ou modificar cadastro para verificar.
