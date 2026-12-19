# V106 — Retorno interno de orçamento sem duplicidade

Reaproveita `/api/cron/crm-followups`, a tarefa de retorno do Atendimento e o salvamento otimista de conversas. Não habilita régua externa, não cria outro cron e não envia mensagem.

- Uma tarefa é elegível apenas para orçamento vigente e liberado, em negociação por pelo menos 48 horas sem nova entrada registrada, com cliente e origem CRM identificados. Proposta aceita, vencida, convertida ou seguida de resposta não gera nova tarefa. Não presume que a proposta foi efetivamente entregue.
- Durante cada tentativa concorrente, a conversa atual é reavaliada antes do compare-and-set. A base comercial é relida antes da escrita. Um recibo interno por orçamento impede recriação mesmo se a tarefa for concluída/substituída e o evento antigo não estiver mais no histórico. Eventos legados ainda presentes são reconhecidos; não é possível inferir recibo anterior que já saiu do histórico.
- Não sobrescreve retorno manual salvo e não corta histórico para caber. Quando o limite é atingido, não cria novas tarefas; equipes devem usar o fluxo existente de revisão/arquivamento.
- A resposta tardia após criação não implica conclusão automática da tarefa já aberta. O operador confere o histórico antes de entrar em contato. A comparação com registros reais fica para homologação; não houve gravação nem disparo em produção.

Roteiro: testar duas execuções simultâneas, nova mensagem durante a corrida, perda da resposta da gravação e conclusão de tarefa antes do próximo cron. Fixtures sintéticas no teste `chatdesk-quote-followup`.
