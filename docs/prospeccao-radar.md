# Radar de prospecção — configuração e validação

A aba administrativa em Atendimento > Prospecção IA faz consultas manuais iniciadas pelo operador, sem disparo ou cadastro automático no CRM. Pesquisas podem ser salvas explicitamente na biblioteca da empresa.

## Provedores

Configurar no ambiente de preview, antes de produção:
- `PROSPECT_OVERPASS_URL`: URL HTTPS completa de um interpretador Overpass cuja política autorize uso comercial. Hoje o Private.coffee (`https://overpass.private.coffee/api/interpreter`) declara aceitar uso comercial, sem limite de taxa, pedindo identificação do aplicativo e aviso prévio acima de 10 consultas por segundo ou 10 simultâneas (termos de uso de 10/04/2026; contato support@private.coffee). Conferir a política vigente antes de configurar.
- `PROSPECT_CONTACT`: e-mail ou URL HTTPS da empresa, enviado no cabeçalho User-Agent (`ProAR-Prospect/1.1 (+contato)`) para o provedor identificar o aplicativo. Sem ele o radar não consulta nada.
- `PROSPECT_GEOCODER_URL` (opcional): endpoint compatível com Nominatim, contratado ou hospedado pela empresa. Sem ele, o município é localizado pelo próprio Overpass (limite municipal, nível administrativo 8, dentro da UF).

Servidores bloqueados no código, porque a política deles não permite este uso:
- `overpass-api.de` (instância principal, FOSSGIS): é para a comunidade OSM; uso em aplicativos comerciais vai contra a política "em quase todos os casos" (https://wiki.openstreetmap.org/wiki/Overpass_API).
- `nominatim.openstreetmap.org`: proíbe consultas sistemáticas, como baixar todos os pontos de uma área, e não deve ser embutido como busca genérica de lugares (https://operations.osmfoundation.org/policies/nominatim/).
- `overpass.kumi.systems` e servidores em `*.openstreetmap.org` e `*.openstreetmap.fr`.

Cuidados no código: uma busca por clique do operador, no máximo duas consultas simultâneas por instância do servidor, cache em memória de 6 horas para a mesma busca e para o centro do município, tempo limite por consulta e atribuição © colaboradores OpenStreetMap (ODbL) na tela e na exportação. Não colocar chaves em código ou variáveis NEXT_PUBLIC. A API falha explicitamente se os endpoints não forem configurados; não inventa resultados. Não há agendamento recorrente.

### Google Places
Não integrado. Os termos da Google Maps Platform (3.2.3(a)(iii), versão de 26/08/2026) proíbem copiar e salvar nomes e endereços de empresas, e os termos do Places permitem guardar coordenadas só por 30 dias. Isso conflita com a biblioteca, o funil, o CRM e a exportação desta tela, que guardam esses dados. O botão "Consultar mapa externo" abre a busca no Google Maps sem custo, para consulta manual.

## Teste funcional
1. Entrar como administrador em uma empresa de teste. Abrir Prospecção IA.
2. Selecionar Clínicas odontológicas, Mirassol - SP, 60 km, 100 empresas.
3. Consultar e verificar se os resultados têm fonte OSM e distância em linha reta de até 60 km. Conferir nomes, municípios ausentes e possíveis duplicidades de objetos.
4. Repetir consulta e confirmar deduplicação por objeto; testar raio de 10 km, limite de 25, cidade inválida, falha do provedor e ausência de configuração.
5. Verificar restrição a administradores e troca de empresa. Conferir layout desktop/mobile e modo escuro.
6. Confirmar que nenhum e-mail/WhatsApp foi enviado. A lista não salva é temporária; a exportação JSON mantém a atribuição.

## Limites desta etapa
Cobertura não exaustiva, geocodificação depende da fonte, dez categorias automáticas, sem enriquecimento de contatos, sem geração automática em lote, sem integração de leads ao funil CRM e sem disparos. Revisar política de dados, quotas, segurança e desempenho antes de habilitar em produção.

## Biblioteca de pesquisas
- Salvar, reabrir, atualizar e excluir até 20 pesquisas por empresa, com até 500 empresas por pesquisa e limite agregado de 3 MB.
- Reutiliza proar_state e o controle otimista por revisão; nenhuma migração nova nesta fase.
- A pontuação de prioridade é determinística: qualificação manual, distância e preenchimento do município. Não é probabilidade de conversão nem classificação por IA.
- Validar em ambiente de teste: salvar, recarregar a página, abrir a pesquisa, editar, excluir, tentar gravação concorrente em duas sessões e conferir isolamento entre empresas. Validar falhas de rede sem perder rascunho local. Não inserir informações sensíveis nos campos livres.

## Ficha comercial
- Quando informado na fonte cartográfica, o site é apresentado como dado não revisado; e-mails e telefones não são coletados automaticamente. O operador pode registrar canais institucionais, fonte e observações e revisar manualmente os dados.
- Validação sintática de URL, e-mail e telefone brasileiro; não comprova existência, entrega ou vínculo ao WhatsApp. Alterar campos de uma ficha revisada exige nova revisão.
- A opção não contatar reduz a prioridade a zero. Ao salvar, registra os identificadores comerciais disponíveis na lista persistente de bloqueios da prospecção da empresa; não equivale a bloqueio de todos os módulos.
- A ficha deve ser aplicada ao rascunho e a pesquisa salva na biblioteca. Dados revisados não autorizam marketing. A exportação continua sendo rascunho, não lista de envio. Validar edição, persistência, filtros, isolamento e fontes antes de publicar.

## Assistente SDR individual
- Abra uma oportunidade qualificada com ficha revisada e canal institucional cadastrado. Selecione e-mail ou WhatsApp, tom profissional, cordial ou direto. Gere um modelo local sem API ou solicite IA manualmente, mediante confirmação de possível custo.
- A IA reutiliza a credencial OpenAI da própria empresa. Sem credencial própria ou em caso de falha, retorna modelo local identificado; não usa chave compartilhada do ambiente. Apenas quatro campos de catálogo (segmento, serviço, canal e tom) são enviados à IA. O nome do destinatário e a assinatura são acrescentados localmente.
- A mensagem é editável, inclui instrução de recusa e pode ser aplicada à ficha. Salvar a pesquisa persiste uma abordagem individual por empresa. Alterar ficha ou desqualificar a empresa invalida o rascunho anterior. A revisão não comprova consentimento. Nenhum disparo, follow-up ou agendamento é executado.
- Validar em preview: modelo local, ausência de credencial, solicitação autorizada à IA em conta de teste, recusa, campos inválidos, mudança de canal, edição, persistência e troca de empresa. Aplicar limites de uso do provedor antes de uso operacional. A IA gera texto, não investiga o destinatário nem qualifica automaticamente.

## Revisão de campanha e bloqueios
- Na biblioteca, selecione Revisar campanha e Conferir público salvo. O servidor verifica raio, qualificação, rascunho, canal planejado, revisão de contato, duplicidade e bloqueios. Não usa alterações locais não salvas.
- A recusa registra identificadores disponíveis (objeto OSM, telefone, e-mail) na mesma persistência da empresa, inclusive após exclusão da pesquisa. Sem identificador reconhecível, a recusa permanece local. Não existe desbloqueio pela interface nesta etapa. O cadastro não cobre outros módulos de envio.
- Para WhatsApp, consulta registro de atendimento da própria empresa e exige consentimento explícito de marketing com evidência e sem recusa, reutilizando a regra de transmissões. Limite inicial de 50 telefones por conferência, em lotes de cinco; os demais ficam sem confirmação. Falha de consulta invalida a conferência. E-mail sempre permanece pendente de avaliação de base legal e bloqueios.
- A revisão é pontual e não autoriza envio. Não há aprovação final, fila de disparo, integração global de bloqueios, agendamento ou follow-up. Antes de qualquer envio futuro, revalidar consentimentos, bloqueios de todos os módulos, regras do provedor e finalidade.
- Testar pesquisas distintas com mesmo identificador, recusa e exclusão, consentimento concedido/revogado, duplicidade, falhas da base, isolamento de empresa e limite de 50.

## Funil e acompanhamento interno
- Na biblioteca de pesquisas, abra Funil comercial e carregue os dados salvos. O quadro Kanban possui oito etapas, com registro manual de movimentação, data da próxima tarefa, observações e valor estimado em centavos. Não realiza envio, visita, proposta, cobrança, baixa ou criação no CRM geral.
- Indicadores por pesquisa: abertas, ganhas, perdidas, suspensas, tarefas vencidas e de hoje (America/Sao_Paulo), valor estimado aberto. Não representam faturamento efetivo.
- Histórico limitado a 30 registros por oportunidade; alteração concorrente exige recarregar. Ao excluir a pesquisa ou remover a oportunidade, seu histórico é excluído; recusas persistentes permanecem. Limite de armazenamento agregado existente permanece aplicável.
- Empresas bloqueadas, descartadas ou fora do raio não podem avançar ou programar novas tarefas; permite registro de encerramento. A perda de qualificação suspende tarefas comerciais de etapas avançadas.
- Validar quadro, responsividade, filtros, valores, data, histórico, conflito, revisão de qualificação e isolamento entre empresas. Provedores geográficos, IA real, agenda/CRM/orçamentos integrados, consentimentos globais e automações externas permanecem pendentes.

## Visão integrada no CRM
- Administradores podem consultar oportunidades de todas as pesquisas na aba CRM, com paginação de 50 registros, filtros e indicadores. Identidades repetidas por OSM, e-mail ou telefone são sinalizadas; não ocorre fusão automática. Os totais contam registros, não empresas únicas, e valores são estimativas, não faturamento.
- Conferir conversa existente exige oportunidade qualificada, dentro do raio, sem bloqueio conhecido e telefone revisado. O servidor consulta o atendimento da mesma empresa e recusa contato com opt-out ou revogação. Operador confirma identidade antes de abrir conversa. Nenhuma mensagem, cliente ou conversa é criada; a autorização de marketing continua independente.
- Validar filtros, permissões, navegação, inexistência de atendimento, recusas e isolamento multiempresa. Conversão cadastral e criação de orçamento continuam pendentes.

## Visitas comerciais: integração com agenda
- Salve uma oportunidade qualificada com próxima tarefa de visita, data e telefone revisado. No CRM, consulte as oportunidades e abra Conferir visita. A API exige administrador, permissões de agenda e cliente, empresa correta, ausência de bloqueio conhecido e cadastro ativo e único. Recusa no atendimento impede a conferência.
- Confirme a identidade do cadastro, endereço, data, horário, duração e técnico. A consulta reutiliza prepareDeskAction e verifica conflitos na agenda existente, sem persistir a OS. Não considera automaticamente o deslocamento ou a autorização da visita.
- O botão de transferência preenche um rascunho no assistente operacional existente. O usuário precisa consultar os dados, revisar e confirmar no fluxo normal; ele revalida a agenda e grava somente após confirmação. A conferência não reserva horário nem cria vínculo automático entre OS e oportunidade. Alterações na qualificação após a transferência devem ser verificadas pelo operador. Nenhum disparo automático.
- Testar cadastro inexistente/duplicado, bloqueios, data passada, conflito de técnico, troca de empresa, rascunho e revisão final. Validar com usuário autenticado antes de publicar.

## Orçamentos de prospecção
- Salve tarefa de proposta para oportunidade qualificada, dentro do raio e com telefone revisado. No CRM, selecione Preparar orçamento. A API verifica permissões, empresa, recusas conhecidas e cadastro ativo e único; mostra orçamentos não encerrados do cliente (até dez).
- Confirme a identidade e, se houver outros orçamentos, a distinção da oportunidade. A gravação usa a revisão atual da pesquisa e do ERP, com confirmação de persistência. O identificador é determinístico por empresa, pesquisa e oportunidade, evitando repetir o mesmo rascunho. O vínculo é gravado no orçamento; não há atualização automática de etapa do funil.
- Rascunho sem itens, preço ou validade; valor estimado do funil não é valor de orçamento. Complete e revise no módulo Orçamentos. Não envia proposta, não gera OS ou cobrança e não cria cliente. Não há transação atômica entre a pesquisa e o ERP; a revisão da pesquisa é conferida imediatamente antes da gravação, e o ERP usa controle de concorrência próprio.
- Esta branch reaplica as etapas 8 e 9 sobre a produção ff2ebdb9, preservando as alterações recentes do Atendimento. Requer nova homologação integrada.
