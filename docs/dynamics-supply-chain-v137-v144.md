# Supply Chain Dynamics no ProAR (V137–V144)

Base de auditoria: produção 6d5446d. Sem migração ou mudança em produção.

| Versão | Resultado e pendências |
|---|---|
| V137 | Reaproveitar livro por localização e bloqueio de saldo no comando de transferência. Reserva no radar é global; falta provar reserva concorrente por unidade. |
| V138 | Reaproveitar transferências central/veículo e consumo por OS do livro atual. O teste de regressão comprova não retirar duas vezes do central. Não se introduz outro livro. |
| V139 | Calculadora kg↔m no Estoque, fator obrigatório e explícito do fornecedor, precisão de três casas. Não grava saldo nem converte movimentos. |
| V140 | O radar existente passou a usar prazo de compra escolhido, mínimo, reserva, consumo médio de 90 dias e compromissos no horizonte, incluindo os sem data por cautela. Não gera pedido. |
| V141 | Compras já registra recebimentos; ainda precisa ligar solicitação, fornecedor e liberação supervisionada de pedido. |
| V142 | Série de ferramentas/equipamentos existente não constitui rastreio por lote/série de insumo. Pendente no recebimento, transferência e consumo. |
| V143 | Ajuste exige justificativa e livro auditável. Ainda falta contagem independente, comparação e aprovação formal de divergência. |
| V144 | ABC usa referência de custo da saída quando gravada; demarca custo estimado e custos ausentes. Itens parados sem custo não ganham valor zero presumido. Índice de giro por saldo médio histórico permanece pendente. |

Homologar com catálogo, OS e movimentos fictícios: localizações, prazo de compra, operador sem permissão de edição e visualização em celular. Nenhuma operação real deve ser usada no ensaio.
