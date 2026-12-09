# ProAR Automação 360: pacote integrado para homologação

Relaciona-se à issue #426 e reaproveita o editor do #425, as rotinas propostas no #424 e os fluxos de e-mail já publicados no #423. O caminho é **Atendimento → Automações → Rotinas internas e monitoramento**. O ERP, a lista de contatos, o CRM, as contas de e-mail e o motor de mensagens permanecem os mesmos.

## O que muda

- Editor do WhatsApp: modelos pausados, ordenação, filtros, simulador e palavras de exclusão.
- E-mail: conserva fluxos revisáveis e quatro tons de azul por caixa. Não ativa coleta ou envio contínuo.
- Rotinas internas: gatilhos manuais, nova obra, licitação em acompanhamento, documento recebido, exigência do edital, orçamento aprovado, OS criada/agendada/concluída, venda confirmada, compra recebida e novo PMOC. Condições em modo todas/qualquer, simulação, tarefas internas, aprovação/rejeição e histórico com autor. Uma aprovação interna não substitui a aprovação fiscal, de compra ou de licitação.
- O registro é isolado pelo tenant autenticado. Usa a base existente e escrita condicionada à revisão; não aplica a migração de outra branch. Só registra eventos após a gravação de origem e não varre o histórico. O processamento ocorre por cron configurado a cada 15 minutos ou manualmente. Eventos já na fila permanecem para nova tentativa quando a escrita falha. A execução usa a versão vigente dos fluxos originalmente habilitados para o evento; pausar impede processamento. A retenção é limitada e não é um arquivo de auditoria definitivo.
- A captura em segundo plano preserva o salvamento da operação principal; se a captura não chegar à fila, registra incidente para revisão, sem garantia de entrega transacional. Não utilizar essa fase como único controle de operação crítica. O painel mostra pendências reais, não simula indicadores operacionais.

## Aceite para homologação

1. Usar empresas e dados fictícios. Confirmar que as regras antigas do WhatsApp e os fluxos de e-mail continuam funcionais e que nenhuma execução de teste envia mensagem.
2. Como administração, criar um modelo pausado, testar as condições, habilitar na empresa de teste, criar um evento e checar fila, tarefa/aprovação, autor, filtros e replay.
3. Confirmar as transições em cada rota de origem, negar acesso sem sessão e com tenant divergente, reprocessar evento e simular conflito na persistência.
4. Testar isolamento e concorrência com o armazenamento de homologação do ProAR. Checar o cron sem segredo e depois com a configuração de homologação.
5. Não ativar fluxos ou disparos em produção só porque o código compilou. O pacote não habilita campanhas, envio desassistido por e-mail, baixa financeira, estoque, emissão de nota, transmissão de proposta, aprovação contratual nem reserva de agenda. Essas ações, o editor de ramificações livres e a integração ampliada com o copiloto continuam como próximas etapas.

## Reversão

Pausar fluxos ou desabilitar o cron deixa os registros armazenados. Remover o agendamento/rotas reverte o processamento sem apagar dados. Não alterar as configurações de WhatsApp ou e-mail na reversão.
