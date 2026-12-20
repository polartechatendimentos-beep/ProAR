# Dynamics V145–V152 — Business Central

Base: produção `6d5446d044e009a7c06adb8bf41bc44448e9ef8d`. Esta branch não habilita integração com produto externo.

| Versão | Evidência local no ProAR | Resultado |
| --- | --- | --- |
| V145 | `lib/customer-master.ts`, `tests/merge-customers.test.mjs` | Reutilizar cadastro e comando de união já existente; não executado nesta branch. |
| V146 | `lib/permissions.ts`, `tests/audit-session-claims.test.mjs` e `tests/audit-auth-report-scope.test.mjs` | Reutilizar sessão, validação de empresa e projeção autorizada. Homologação multiempresa completa não realizada. |
| V147 | `lib/catalog-quantity-pricing.ts` e suíte de preço por quantidade | Regra de varejo/atacado existente. Histórico de alteração e cenários de conflito de regra não homologados. |
| V148 | `tests/pdv-offline.test.mjs`, `tests/pdv-cash-finance.test.mjs`, `tests/pdv-payments.test.mjs` | Reutilizar fluxo PDV e idempotência existentes; homologação caixa/estoque/financeiro ainda separada. |
| V149 | `FiscalWorkspace`, `fiscalReviewFromSavedState` e suíte de pré-validação | Implementado: conferir novamente a versão salva, vínculos e valor, ignorando uma cópia desatualizada exibida no navegador; não cria, não emite e não transmite documento. Motor de emissão/retentativa real não homologado. |
| V150 | `api/automation/ged`, `tests/bidding-document-access.test.mjs` | Reusar GED e controles existentes. Equivalência entre anexos dos módulos e GED não validada de ponta a ponta. |
| V151 | `lib/audit-utils.ts`, `lib/auth-audit.ts`, `tests/operational-audit.test.mjs` | Trilha existente; revisão transversal de dados sensíveis, retenção e módulo ainda pendente. |
| V152 | `tests/automation-executive-dashboard.test.mjs` e API de indicadores | O painel existente exige a empresa primária e não comprova cobertura equivalente para todos os tenants. |

## Homologação V149

Com dados fictícios no ambiente de homologação, abrir a lista fiscal, cancelar uma venda em outra aba e confirmar que **Conferir** orienta a atualizar em vez de mostrar uma falsa aprovação. Conferir também cliente/produto duplicado, item sem valor, OS concluída válida e nota já vinculada. Não há emissão/provedor nesta validação. Nenhuma mudança de banco, migração ou implantação.
