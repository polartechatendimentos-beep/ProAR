# ProAR Automação Inteligente — fase 1

## Escopo
- Menu Automações, editor visual linear (gatilho → condição → ação), modelos reutilizáveis.
- Definições persistidas por empresa. Fluxos novos vêm desativados.
- Gatilhos disponíveis: manual e criação de obra. Condições: sempre, status ou cidade igual ao valor configurado (comparação sem diferença de maiúsculas).
- Ações internas: tarefa ou solicitação de aprovação; aprovar transforma em tarefa; rejeitar encerra; concluir marca a tarefa como concluída.
- Simulações persistem apenas o resultado de teste, sem criar uma tarefa real.
- Evento de criação de obra deduplicado por fluxo e chave do evento. Uma falha de automação não cancela o cadastro da obra.

## Homologação (não executar diretamente em produção)
1. Conferir se JWT_SECRET ou AUTH_SECRET está configurado com valor seguro e se as sessões administrativas têm companyId válido. A API exige sessão com role admin, manager ou superadmin e usa apenas a empresa da sessão.
2. Aplicar db/migrations/automation-v1.sql no banco de homologação.
3. Executar npm ci, npm run typecheck e npm run build. Conferir o preview.
4. Criar fluxo manual desativado. Simular com condição que corresponde e outra que não corresponde; conferir status simulated/ignored e ausência de tarefa real.
5. Ativar o fluxo manual e executar; conferir tarefa, concluir e verificar que não pode concluir novamente.
6. Criar modelo de aprovação; executar, aprovar/rejeitar e conferir transições. Verificar que conta sem permissão não tem acesso.
7. Ativar gatilho de obra, cadastrar obra de teste e conferir que uma execução foi criada. Desativar e testar novamente.
8. Verificar segregação entre empresas e recusa de IDs de outra empresa. Verificar comportamento da interface sem conexão e sem sessão.
9. Verificar que os demais módulos continuam funcionando; liberar produção somente após aprovação.

## Limitações desta etapa
Não há envio de WhatsApp/email, IA, emissão fiscal, cobranças, estoque, disparos por agenda ou PMOC. A fila interna não é ainda integrada a outras filas do ERP. Não há editor de ramificações múltiplas, agendamento, retentativas automáticas ou outbox durável; a falha de disparo de uma obra é registrada no log do servidor e pode perder o evento. O histórico mostra as 100 execuções mais recentes e não guarda todas as transições como trilha imutável. As permissões são administrativas por empresa, sem papéis granulares de aprovação. Não há configuração ou migração de banco de produção nesta branch.
