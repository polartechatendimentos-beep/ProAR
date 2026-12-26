# Dynamics V129–V136 — reconciliação da frente financeira

Base inspecionada: produção `6d5446d044e009a7c06adb8bf41bc44448e9ef8d`. A evidência abaixo distingue revisão de código, desenvolvimento nesta branch e homologação real.

| Versão | Evidência | Estado |
|---|---|---|
| V129 | `automation-bank-ofx.ts`, `automation-bank-preview.ts`, painel `BankBatchPreview` | Reutilizar a prévia já implementada. Extrato sintético apenas; a prévia não baixa títulos. |
| V130 | Rotas existentes em `api/automation/btg-pix` e suíte `automation-btg-*.test.mjs` | Trecho existente; homologação do provedor e aprovação da ativação são etapas separadas. Nenhuma operação bancária executada. |
| V131 | `finance-overview` e `hybridBillingReadiness` | Corrigida a pré-conferência: a data contábil não substitui o vencimento cadastrado de cada título. Preservados saldo residual, régua consultiva e ausência de envio. |
| V132 | `automation-competence-result.ts`, `automation-linked-operational-result.ts` | Já há prévia gerencial separada de caixa. Fechamento e estorno ponta a ponta não homologados. |
| V133 | `automation-overhead-allocation.ts`, `automation-order-margin-scenario.ts`, `automation-portfolio-margin.ts` | Já há rateio e cenários consultivos. Não presumir conciliação integral com o razão. |
| V134 | `automation-finance-overview.ts` e painel `FinancialOverview` | Implementados cenários de fluxo por vencimento, para 7, 30, 60 e 90 dias; janela inclusiva contando a partir de hoje. |
| V135 | Perfil e permissão financeira nas rotas consultivas | Apenas proteção de acesso verificada; não equivale a aprovação financeira com duas pessoas e trilha auditável. Ainda pendente. |
| V136 | `automation-executive-dashboard.ts` e rota `executive-dashboard` | Reutilizar carteira + DRE gerencial; conciliação operacional contra demonstrativo permanece pendente. |

## Regra dos cenários V134

O nominal pressupõe todos os recebimentos e pagamentos da janela. O cenário de estresse pressupõe nenhum recebimento e o pagamento integral dos títulos da janela e do saldo de pagamentos já vencido. Em ambos, não há saldo bancário inicial, juros, previsão probabilística nem inclusão de títulos sem data válida. Recebíveis vencidos e títulos sem data permanecem exibidos separadamente. Para compatibilidade com a agenda nominal existente, a data do registro é usada somente quando o vencimento não foi cadastrado; a tela informa a quantidade de ocorrências a conferir. A pré-conferência de cobrança não usa essa aproximação.

Nenhuma nova tabela, banco de dados, migração, concessão de acesso, rotina de envio, operação bancária ou ação de produção.
