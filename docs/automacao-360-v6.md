# Automação 360 — acompanhamento financeiro (V6)
Aplicar db/migrations/proar-automation-v6.sql depois de v4 e v5. A migração é consultiva: não altera títulos, livro razão, contas bancárias ou conciliações.
## Fontes
Financeiro: vencimento dueDate (fallback date), saldo nominal = valor menos settledValue, ambos arredondados a centavos. Classificação Pagar segue a regra payable do livro operacional; títulos cancelados ou integralmente liquidados excluídos. Somente valores numéricos e datas válidas. O painel não substitui o fechamento contábil nem a previsão bancária; títulos sem data válida ficam fora dos indicadores.
Razão financeiro e Conciliações: identifica Baixa/Estorno com conta informada, sem vínculo de conciliação já registrado. Não compara extrato bancário nem marca como conciliado.
## Gatilhos
financeiro.receber_vencimento, financeiro.pagar_vencimento, financeiro.conciliacao_pendente. Faixas de prazo do V5; chave por título/data/faixa ou ID de movimento. Ativação sem retroatividade; mudança de faixa ou vencimento pode gerar nova tarefa. Modelos desativados, tarefas internas apenas. Não incluir detalhes financeiros confidenciais em títulos de tarefas destinadas a usuários sem acesso financeiro.
## Homologação
Dados fictícios: recebimento parcial de 1000 com baixa de 300 mostrou saldo 700; conta a pagar de 500 vencida; liquidados/cancelados excluídos; somente movimento não conciliado identificado; uma tarefa criada ao passar para vencido e zero na repetição; outro tenant sem registros. Migração aplicada somente na branch de homologação. 
## Pendências
Conciliação automática requer extratos, integração bancária e revisão de correspondências; pagamentos, boletos e cobranças dependem de conectores, autorização e validação próprias. Próximas frentes: Atendimento/CRM, GED completo, contratos privados, IA assistida, BI e integrações. Antes de publicar, revalidar branch contra production e aplicar v4/v5/v6 em ordem.
