# Customer Insights V97–V104 — revisão da base de produção

Base comparada: 6d5446d044e009a7c06adb8bf41bc44448e9ef8d. Este lote usa o CRM e a Carteira para Retorno existentes. Nenhuma unificação, migração, envio ou ativação de campanha.

| Versão | Classificação | Evidência e próximo passo |
|---|---|---|
| V97 | Implementada neste PR, pendente de homologação | Consulta administrativa somente leitura por cadastro da empresa, documento numérico válido, e-mail e telefones normalizados em campos alternativos; coincidência de contato não comprova identidade. IDs repetidos são reportados separadamente. |
| V98 | Validação de paginação implementada; homologação pendente | A prévia existente valida empresa, telefone, ordem e continuidade entre páginas. Sem contagem parcial caso a leitura seja inconsistente ou limitada. Não é um snapshot transacional. |
| V99 | Reuso encontrado, não homologado | `chatdesk-journey-conditions.ts` e `chatdesk-journey-preview.ts` dão base para condições e simulação. Conferir o editor e ramificações de ponta a ponta. |
| V100 | Reuso encontrado, não homologado | `chatdesk-marketing-consent.ts` e `chatdesk-broadcast-draft.ts` tratam elegibilidade da prévia. Testar janela, revogação e frequência, sem envio real. |
| V101 | Parcial neste PR | Carteira existente exclui OS abertas; agora também separa orçamento ativo, considera telefones secundários e prioriza a data real de conclusão quando registrada. A data da OS concluída permanece como fallback legado. Ainda falta reconciliar contratos e histórico da #464. |
| V102 | Implementada neste lote, pendente de homologação | Relatório por fontes separadas, períodos equivalentes e ID único; contratos opcionais e sem inferir renovação. |
| V103 | Pendente | `chatdesk-crm-report.ts` associa orçamento à OS/venda, sem atribuição de campanha. Só associar campanha com identificador verificável. |
| V104 | Pendente | Relatório comparativo de segmentos, sem efeitos externos; depende de eventos de campanha verificáveis. |

Homologação com dados sintéticos: confirmar consulta na aba CRM de perfil administrativo com permissão de clientes; não exibir o contato/documento que originou coincidência; comparar com outro perfil e outra empresa; verificar na carteira que o orçamento em andamento é separado de reativação. Não é necessário disparar mensagens ou modificar cadastro para verificar.

## Lote V102: recorrência por fonte

A aba CRM compara quantos clientes, vinculados por ID único, aparecem tanto no período atual como no anterior de mesmo tamanho (30, 60 ou 90 dias, datas de Brasília). A taxa por fonte é a interseção dividida pelo número de clientes do período anterior; sem base anterior não há taxa.

- OS: exige situação concluída e data explícita de conclusão. Não substitui data de execução pela data da agenda.
- Vendas: consulta pedidos confirmados no PDV. Não mede recebimento nem tenta reclassificar vendas vindas de orçamentos com data ambígua.
- Contratos: conta clientes conforme a vigência **cadastrada** em contratos privados ativos ou encerrados. Um contrato pode cobrir os dois períodos sem renovação. Não há reconstrução de aditivos ou carteira histórica. Para empresa sem a fonte, falha de leitura ou recorte excessivo, apresenta “fonte indisponível”, não zero.

V103 continua pendente: não foi identificado identificador explícito de campanha nas conversões já existentes no CRM; não aproximar por telefone, data, nome ou conciliar com um envio presumido. V104 requer comparação por segmento com cobertura de origem verificada. Nenhum envio, gravação, alteração de migração ou leitura de dados reais foi necessário para os testes.
