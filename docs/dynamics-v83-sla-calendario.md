# Dynamics V83 — calendário contratual e pausa autorizada
Complementa o SLA existente na PR #495 (V80), sem novo módulo, tabela ou fluxo. A mudança depende da homologação/integração desse pacote de campo. Não combina nem publica #621 ou #464.

- Apenas gestão autorizada, no formulário existente da OS, informa datas locais (horas úteis) e um intervalo de pausa já encerrado, com abertura e referência contratual. Não inferimos pausa por status, feriados por município nem autorização pelo histórico de chat.
- O servidor reaplica a regra, preserva a referência e a versão anteriores no histórico da OS e utiliza o controle de concorrência existente. Chamados antigos sem exceções continuam com a regra original. A rota autoriza a operação calculada exclusivamente para a OS selecionada, mantendo a proteção contra alterações fora do fluxo. Pausas não atrasam uma janela já vencida e só excluem horas que seriam contadas.
- Homologar em ambiente isolado: gestor/técnico, ida e volta ao formulário, feriado local, pausa cruzando o fim de semana, disputa de duas sessões, prazo vencido e registro anterior preservado. Sem migração adicional, alteração em produção ou envio ao cliente.
