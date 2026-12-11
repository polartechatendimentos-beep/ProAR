# Automação 360 — vencimentos documentais e contratuais

## Integração
Aplicar db/migrations/proar-automation-v5.sql após v4. A função de leitura consolida prazos válidos das fontes existentes: Certames (endDate), Documentação / Habilitação (expiresAt), documentos de funcionários (expiresAt) e documentos privados de licitação recebidos (validUntil). Não copia arquivos nem cria contratos. Registros cancelados, encerrados, suspensos (contratos), rejeitados (documentos) e sem datas válidas são excluídos conforme a fonte. A central administrativa mostra até 500 itens ordenados por vencimento. Sem assinatura automática, OCR adicional, envio de arquivos, renovação ou aprovação documental automática.

## Gatilhos
documento.vencimento e contrato.vencimento. Faixas mutuamente exclusivas: Em dia (>30 dias), Até 30 dias (8 a 30), Até 7 dias (1 a 7), Vence hoje (0), Vencido (<0). Data local São Paulo. Chave de evento por tipo, identificador, vencimento e faixa: novas faixas e alteração da data podem gerar novas tarefas; não há duplicidade na mesma faixa. Ativar fluxo registra baseline e não cria tarefas retroativas na faixa atual. A gestão pode consultar vencimentos existentes no painel, mesmo que nenhum fluxo esteja ativo.

## Testes
Migração aplicada em banco isolado. Dados fictícios demonstraram prazo regular, documento vencido, documento a vencer, exclusão de data inválida e contrato cancelado, nova tarefa ao entrar na faixa, ausência de duplicidade e isolamento por empresa. A consulta sobre a cópia da PolarTech não retornou prazos válidos; não foram inventados vencimentos.

## Próximas etapas
Complementar GED com versionamento e trilha de revisões de documentos não cobertos; gestão de contratos privados, anexos vinculados e aditivos; notificações internas e integração financeira sem emissão/cobrança automática. Permanece piloto administrativo da PolarTech. Homologar CI, aplicar migrações v4 e v5, testar login e fluxo real antes de liberar.
