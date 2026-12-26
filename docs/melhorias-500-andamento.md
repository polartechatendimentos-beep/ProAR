# Melhorias operacionais do ProAR

## Busca no Atendimento

| Item original | Evidência na branch | Pendência |
| --- | --- | --- |
| 21 | A fila busca conteúdo disponível nos registros carregados. | Validar cobertura de mensagens antigas omitidas na projeção da fila. |
| 22 | O cartão passa a chave da mensagem encontrada para a conversa e posiciona o histórico após o carregamento. Commit d868fdb. | Homologar seleção pelo celular e computador com conta de prévia. |
| 23 | O cartão apresenta o texto da mensagem correspondente. Commit 05721d1. | Verificar truncamento de mensagens longas. |
| 24 | O filtro compara dígitos quando a consulta tem formato telefônico. Commits 5e544e9 e 05721d1. | Homologar com telefone do cadastro de demonstração. |
| 33 e 34 | Busca local preserva texto original e marca o primeiro trecho correspondente de cada mensagem. lib/chatdesk-text-search.ts. Seis verificações do algoritmo com termos acentuados, emoji, caixa, acento decomposto, termo ausente e busca vazia. | Conferir contraste no tema claro e escuro. |
| 35 e 36 | Campo na conversa com contagem, navegação anterior/próxima e histórico completo ao redor dos resultados carregados. Commit d868fdb. | Homologar navegação com duas mensagens de mesmo texto e diferentes IDs. |

Os demais itens da lista original continuam sujeitos à conferência individual. Nenhuma validação visual autenticada está registrada neste lote.

## Casos de aceitação pendentes

- **21:** localizar conversa em página posterior da fila e mensagem antiga fora do histórico inicialmente carregado, sem expor conversas de outra empresa ou fora das permissões.
- **24:** validar consulta com e sem código 55, comparando registros nacionais e internacionais, com e sem pontuação; consulta sem DDD deve distinguir os contatos correspondentes de DDDs diferentes.
- **408:** validar se o cartão no Mobile mostra horário e duração estimada quando cadastrada. Quando não houver estimativa, não exibir uma duração inventada.
- **Ajustes anteriores:** revisar os PRs #399 (cadastros) e #387 (histórico do PDV) quanto a sobreposição antes da entrega conjunta. Veja a reconciliação dos dois PRs ao final deste documento.

## Validação transversal da Agenda

- A suíte usa a rotina real de recorrência do PMOC no teste de salvamentos simultâneos. Dois pedidos sobrepostos na mesma revisão retornam um sucesso e um conflito (409), tanto no caminho de gravação direto quanto no REST; repetir o pedido conflitante não cria a segunda OS. Cenário simulado, sem gravação em produção.

## Fila de trabalho — commit 536b678

| Item | Implementação e evidência | Pendência |
| --- | --- | --- |
| 9 | Retornos pendentes com prazo passado recebem rótulo “Retorno vencido” e filtro próprio. Tarefa concluída e prazo ainda vigente ficam fora. | Validar relógio e contraste na sessão autenticada. |
| 11 | Filtro “Sem responsável” nos atendimentos carregados e permitidos. Ignora conversas concluídas e nomes compostos apenas de espaços contam como vazios. | Conferir fila paginada e combinação com setores em contas de demonstração. |
| 221–223 (parcial) | “Problema no envio” filtra os problemas já identificados pela prioridade da conversa. O operador pode consultar o histórico antes de agir. | Ainda não equivale à validação das transições de entrega ou de reenvio idempotente. |

Verificação de lógica com dez casos sintéticos para situação geral, responsável, encerramento, vencimento e falha de envio. Revisão do fluxo de leitura: o filtro se aplica à fila devolvida pela API e compõe com setor, busca e atribuição. Sem ação de escrita ou envio no novo controle.

## Redação e troca de conversa — commit 44eac9c

| Item | Evidência | Pendência |
| --- | --- | --- |
| 82 | Busca por texto e atalho entre as respostas rápidas permitidas no setor. Acentos e caixa são ignorados. | Validar foco e layout em tela estreita. |
| 90 e 284 | Rascunhos guardados em memória por conversa e modo de escrita. O envio confirmado limpa apenas o conteúdo submetido caso ainda seja o mesmo. Mudança de empresa ou sessão reinicia os rascunhos. | Verificar alternância via fila, formulário de cadastro e retorno na prévia autenticada. Recarregar a página encerra os rascunhos locais. |
| 92 (reforço) | Campos distintos para nota interna e mensagem evitam reaproveitar texto entre os dois modos. Os comandos existentes continuam distintos e a permissão de envio foi mantida. | Homologar com acesso de leitura e gravação. |
| 239 | A barra exibe WhatsApp e o número da conversa usados no envio. | Conferir aparência e número com uma conta de demonstração. |

O teste isolado com dados sintéticos confirmou separação por conversa e modo, preservação de edição feita após o envio, limpeza seletiva e limite de 3.000 caracteres. Nenhuma mensagem foi enviada durante a verificação.

## Visitas e histórico do cliente — commit e7c2fc5

| Item | Evidência | Pendência |
| --- | --- | --- |
| 182 | A ficha mostra até três visitas futuras com horário, em ordem cronológica e sem OS encerradas ou canceladas. | Homologar a consulta antes de oferecer um novo horário. |
| 183 | O filtro de unidade procura em todas as OS retornadas pelo estado autorizado antes de limitar o resultado às cinco mais recentes. Usa o nome registrado na OS. | Conferir cadastros antigos e unidades homônimas. |
| 184 | O filtro seleciona equipamento pelo ID, com nome e série exibidos. Usa o vínculo explícito de cada OS, sem deduzir vínculo a partir de texto antigo. | Validar cadastros antigos sem ID vinculado e conferir o layout móvel. |

A rota reutiliza a leitura do estado no contexto da sessão. O cenário sintético confirmou filtros combinados, resultado antigo fora das cinco OS iniciais, exclusão de visita cancelada, separação de clientes, equipamento sem vínculo e tratamento de telefone ambíguo. Falta homologação visual autenticada. Nenhuma mensagem real foi enviada.

## Navegação na fila — commit 0f55a98

| Item | Evidência | Pendência |
| --- | --- | --- |
| 20 | A abertura da conversa guarda a rolagem da fila e do documento. O retorno à fila restaura a posição e preserva os filtros em memória. | Conferir em tela estreita, fila longa e retorno a partir da ficha. |
| 282 (parcial) | Enter no campo de busca abre o primeiro resultado filtrado. | Atalhos configuráveis ainda pendentes. |
| 288 (parcial) | Enter abre a conversa e preserva o salto para a mensagem encontrada. A ação “Buscar conversa” coloca o foco no campo após mostrar a fila. | Homologar o percurso completo por teclado em sessão de demonstração. |

A alteração opera sobre a lista já autorizada, não amplia o acesso a conversas e usa o fluxo de abertura existente. Nenhum envio foi executado.

## Filtros de mensagens — commit dcc044d

| Item | Evidência | Pendência |
| --- | --- | --- |
| 28 (parcial) | Busca dentro da conversa aceita intervalo inclusivo em horário de São Paulo, opcionalmente combinado com texto. | Ampliar à busca global e homologar o seletor em desktop e celular. |
| 30 (parcial) | Busca dentro da conversa aceita foto, áudio, vídeo ou documento e permite percorrer resultados mesmo sem termo. | Ampliar à busca global e confirmar que anexos legados têm tipo preenchido. |

Seis cenários sintéticos passaram, incluindo data UTC que corresponde à véspera em São Paulo, limites do período, data inválida e distinção por mídia. O filtro opera sobre o histórico já autorizado pela API. Nenhum envio real foi realizado.

## Busca na fila por data e anexos — commit 4dacd3b

| Item | Evidência | Pendência |
| --- | --- | --- |
| 28 e 30 | Filtros de data e tipo de anexo na fila e na conversa. Combinação por texto exige correspondência na mesma mensagem elegível, exceto quando o termo identifica o contato ou a OS. A abertura por clique ou Enter preserva o filtro e a mensagem selecionada. | Buscar em todas as páginas e mensagens mantidas no servidor. Na fila atual só se pesquisam as conversas e mensagens carregadas. Homologar em sessão autenticada. |

Sete cenários sintéticos verificaram a composição, incluindo nome, OS, telefone, termo associado a outra mídia, filtro sem texto, intervalo invertido e respeito ao setor selecionado. O filtro usa só os dados disponibilizados pela fila e não envia mensagens.

## Link interno de mensagem — item 39, commit 09cec59

O botão copia um link com o identificador da conversa e da mensagem no fragmento da URL. A página espera o histórico devolvido pela rota autenticada e posiciona a mensagem se estiver disponível. A rota existente exige empresa ativa e aplica `canReadChat` na conversa da empresa da sessão. Um teste no Node confirmou a codificação e a leitura de um identificador sintético com caracteres especiais. Falta testar cópia e abertura com contas autenticadas com e sem acesso à conversa, além de mensagens fora do histórico disponível. Nenhuma mensagem real foi enviada.

## Contexto de mensagens citadas — item 89 (parcial), commit d0afcae

O histórico mostra o texto ou o tipo de anexo de uma mensagem citada já armazenada na conversa e oferece um botão para ir até ela. A referência é resolvida somente entre mensagens de entrada e saída devolvidas pela rota autenticada, por ID local ou do provedor. Se a referência estiver fora do histórico disponível, a tela informa isso. Ainda falta permitir escolher a mensagem citada na redação e enviar a citação nativa pelo WhatsApp. O despacho existente aceita somente texto. Falta homologação autenticada com dados de demonstração. Nenhuma mensagem foi enviada durante a verificação.

## Ajuste solicitado na tela de conversa do celular

Commits `9e59f04` e `16d23ac`. A conversa reserva espaço para o histórico, agrupa busca, filtros, transferência e agendamento em Ferramentas da conversa e recolhe os atalhos de resposta. Mensagem ao cliente e Nota interna ficam lado a lado. A revisão de código confirmou as condições de permissão de escrita e bloqueio de envio, e que o aviso de bloqueio permanece visível. Falta homologar o fluxo autenticado em celular, inclusive com teclado aberto. Ajuste complementar sem nova baixa na contagem dos 500.

## Busca na fila e no histórico — itens 23, 33 e 34

Commits `85b083f` e `27eb461`. O cartão da fila mostra um trecho em torno da primeira ocorrência mesmo em mensagens extensas. O histórico destaca todas as ocorrências não sobrepostas de cada mensagem carregada. Os controles anterior/próxima continuam navegando por mensagem. A mudança opera sobre os dados já carregados pela sessão e não faz chamadas de escrita. Sete casos executados no Node verificaram repetição, termos adjacentes, acentos, marca combinante com emoji, termos ausentes ou vazios e recorte sem quebrar pares UTF-16. Pendente conferir contraste, truncamento e navegação em conversa de demonstração na prévia autenticada.

## Estados de envio e falhas no Atendimento — itens 221–223

O histórico recuperado da lista de 6 de dezembro confirma os itens 221 (distinguir fila, envio, entrega e falha), 222 (explicar falhas) e 223 (reenviar somente o que falhou). Ainda falta recuperar o texto integral dos 500 itens para reconciliar os números fora dos trechos localizados.

- **221:** A linha do histórico e a seção Recebimento e envio usam os mesmos rótulos. Mensagens observadas no WhatsApp aparecem com estado próprio. Quando o evento de saída chega antes da resposta do provedor, o registro é consolidado pelo ID confirmado e preserva a confirmação mais forte. Pendente verificar a aparência com sessão autenticada.
- **222:** A seção Recebimento e envio explica os estados conhecidos. O evento de falha do WhatsApp fornece um estado genérico neste fluxo. Falta exibir detalhes específicos quando a integração os fornecer.
- **223:** Reenvio seletivo continua pendente. A consolidação reduz duplicatas no histórico quando o provedor retorna o mesmo ID. Nenhum reenvio foi habilitado.

## Reenvio seletivo de texto — item 223 (parcial)

O operador pode reenviar uma mensagem de texto com falha indicada pelo WhatsApp. O servidor verifica a empresa e a conversa da sessão, setor, atribuição, ausência de bloqueio pelo cliente e o estado original. O registro do reenvio é reservado na revisão da conversa e o estado é verificado novamente antes do despacho. Mensagens entregues, lidas, sem confirmação ou com outro reenvio ativo ficam fora. Anexos, citações e mensagens automáticas continuam pendentes.

Doze cenários sintéticos cobriram o filtro de elegibilidade. Falta homologação na prévia autenticada com transporte simulado, incluindo duas tentativas concorrentes. O texto integral da lista original segue indisponível nos trechos recuperados do histórico.

## Responder citando uma mensagem — item 89

O atendente pode selecionar uma mensagem de texto recebida, conferir ou remover a citação no editor e enviar a resposta. O servidor resolve o ID e o texto na conversa da empresa após a verificação de leitura, setor, atribuição e bloqueio do cliente. A saída guarda a referência no histórico. Dois cenários com transporte simulado confirmaram o corpo da requisição com e sem citação. Falta homologação da prévia em sessão autenticada e confirmar o formato na instância Evolution integrada. Citação de mídia e mensagens cujo identificador não pode ser resolvido ficam pendentes. O texto completo da lista original não apareceu na nova consulta ao histórico.

## Reenvio com citação de texto — itens 89 e 223

O reenvio mantém a referência original quando a mensagem de texto citada continua disponível na mesma conversa. O servidor revalida a referência junto com a permissão e o estado de falha antes do despacho. Se a referência expirar, a operação é bloqueada. Seis verificações locais do comando real cobriram preservação do texto e da citação, repetição da operação, citação ausente, mensagem entregue e perfil sem escrita. Continuam pendentes a homologação autenticada com transporte simulado e os anexos.

## Busca paginada no histórico — itens 21, 22, 23, 24, 28 e 30

A ação Buscar também no histórico consulta até 25 conversas por página. O servidor usa a empresa da sessão e aplica o controle de leitura antes de procurar por texto, contato, telefone, OS, data e anexo. A resposta traz apenas o trecho de mensagem necessário ao resultado e o resumo da conversa. Notas e eventos internos ficam fora da busca. Os cartões reutilizam o caminho existente para abrir a mensagem encontrada. Falta homologar em prévia autenticada com perfis de setores diferentes. A lista completa ainda não consta dos trechos de histórico recuperados.

## Verificação da rota de busca — itens 21, 24, 28 e 30

A rota rejeita datas inexistentes. A interface invalida resultados de busca em memória quando a empresa ou o conjunto de permissões muda durante a atualização da fila. Oito verificações com a lógica da rota e armazenamento simulado cobriram filtro de data em São Paulo, mídia, isolamento entre empresas e setores, notas internas, sessão ausente, empresa divergente e parâmetros inválidos. Falta conferência visual autenticada com perfis de teste.

## Acesso à busca no histórico pela fila — itens 21 e 22

O botão de consulta fica ao lado da busca da fila, inclusive quando não há conversa aguardando resposta. Resultados consultados são somados aos resultados locais por telefone. A revisão mais recente prevalece. Na mesma revisão, o trecho encontrado no histórico mantém o vínculo da mensagem. Quatro verificações sintéticas cobriram página vazia, união por telefone, revisão mais recente e preservação do trecho na mesma revisão. A homologação visual em sessão de teste continua pendente.

## Fila por quem precisa responder — itens 1, 3 e 10

O filtro de situação agora oferece A equipe deve responder e Aguardando cliente. Uma nova entrada pendente prevalece sobre a etapa Aguardando cliente. A fila da equipe continua ordenada desde a primeira mensagem sem resposta. Um envio observado no WhatsApp encerra a espera, exceto quando há falha confirmada. O histórico recuperado confirmou os itens 1 a 15 e trouxe apenas parte do item 16. A lista integral segue indisponível. Falta homologação visual autenticada.

Seis verificações com dados fictícios cobriram espera inicial, separação das filas, envio observado, falha confirmada e bloqueio de contato.

## Distribuição de conversas — itens 12 e 14

- **12:** A ação Assumir próxima sem responsável atribui e abre a conversa pendente mais antiga dentre os resultados compatíveis com o setor do operador. A gravação revalida a atribuição, a mensagem recebida e a pendência na revisão atual. A ação não envia mensagem.
- **14:** A supervisão mostra conversas abertas por atendente na fila carregada, com contagem excluindo conversas concluídas. Falta homologar com contas de teste e ampliar a contagem server-side às páginas ainda não carregadas.

Sete verificações com dados fictícios cobriram atribuição, pausa do assistente, registro interno e bloqueios para conversa já atribuída, setor sem escrita, mensagem desatualizada e contato bloqueado. A lista integral e a homologação autenticada seguem pendentes.

## Fixação temporária — item 15

A ficha permite fixar uma conversa aberta com motivo e prazo, além de desafixá-la. A fila destaca a fixação ativa e ordena dentro da mesma faixa de prioridade. A expiração é avaliada pelo relógio da fila. O servidor aplica o controle de setor e atribuição na gravação. Falta homologar a interface em sessão autenticada. A lista integral continua indisponível nos trechos recuperados.

Oito verificações com dados fictícios cobriram motivo, expiração, conversa concluída, ordem na fila, atribuição, setor sem escrita, prazo inválido e remoção.

## Adiamento na fila — item 16

A ficha permite adiar uma conversa aberta até um horário futuro e devolvê-la manualmente. A conversa aparece no filtro Adiadas durante o prazo. A fila reavalia o prazo no próprio relógio e, ao expirar, volta a considerar a conversa com o tempo de espera original. Setor e responsável são verificados no servidor. Falta homologar a interface autenticada. A lista integral segue ausente dos trechos recuperados.

Oito verificações com dados fictícios cobriram exibição, retorno automático e manual, espera original, tentativa de assumir durante o adiamento, outro responsável e prazo inválido.

## Histórico e sinalização na fila — itens 18 e 19

- **18:** O histórico da conversa permite alternar entre todas as mensagens, mensagens do cliente e notas e eventos internos. A busca dentro da conversa acompanha a visualização. Abrir uma conversa pela fila retorna à visualização completa, e um link interno mantém sua mensagem visível.
- **19:** Os avisos de risco elétrico, continuidade pela equipe, pedido de retorno e espera usam ícone e texto além da cor. Falta homologar a leitura e o espaçamento na prévia autenticada.

Cinco verificações com dados fictícios cobriram as três visualizações e a abertura de links para mensagens fora do filtro ativo.

## Assunto e unidade na fila — itens 5 e 6

O cartão mostra o assunto em uma linha a partir do serviço e do sintoma registrados na triagem. A busca mantém o trecho correspondente. Se o cliente informou uma unidade em triagem, ela aparece ao lado dos dados do contato, com indicação da origem. O servidor projeta somente esses campos sobre o resumo já sujeito à permissão de leitura da conversa. O item 6 segue parcial até resolver e confirmar unidades pelo cadastro. Conversas sem dados de triagem continuam com a última mensagem. Falta homologação visual autenticada.

Sete verificações sintéticas cobriram projeção de assunto e unidade, ausência de triagem, exclusão de notas internas e dados completos de triagem, e negação de leitura fora do setor.

## Visualização pessoal da fila — item 17

Filtros combináveis por cidade, unidade e serviço informados na triagem e pelo setor da conversa. O operador pode salvar e carregar uma visualização no navegador, com chave por empresa e usuário. Ao carregar o setor gravado, a interface confere as permissões atuais. A busca opera sobre os resultados já autorizados. Pendente ampliar para dados de cadastro e homologar em sessão autenticada. A lista integral segue indisponível nos trechos recuperados.

Seis verificações sintéticas cobriram filtros combinados, busca sem acentos, divergências e conversas sem triagem. Permissões e persistência foram revisadas no código. A validação autenticada no navegador segue pendente.

## Visitas do dia na caixa de entrada — itens 7 e 8

A fila sinaliza visita futura no mesmo dia quando a mensagem recebida trata da agenda e há vínculo inequívoco por cliente e OS. Pedidos explícitos de cancelamento ou reagendamento feitos até duas horas antes ganham prioridade na fila geral, abaixo de risco elétrico. A agenda só é consultada com permissões de clientes e OS na empresa da sessão. Não altera agenda nem envia mensagem. Falta homologação autenticada e ampliar o tratamento a mensagens indiretas e visitas fora da página já carregada. A lista original integral continua pendente.

Seis verificações com dados fictícios passaram, cobrindo o vínculo, OS divergente, telefone ambíguo, horários ambíguos, OS cancelada e horário passado.

## Unidade vinculada à OS — itens 6 e 17

A fila identifica a unidade da OS vinculada quando o telefone identifica um único cliente e a ordem pertence a ele. O filtro por unidade acompanha o valor exibido. Sem vínculo confirmado, a fila usa a unidade informada na triagem. O servidor mantém a consulta restrita à empresa da sessão e aos perfis com leitura de clientes e OS. Pendente homologação autenticada e cobertura de conversas sem vínculo explícito.

Seis verificações sintéticas cobriram vínculo válido, ausência de OS, telefone e OS ambíguos, OS de outro cliente e unidade vazia.

## Reconciliação dos 500 IDs

Em 7 de dezembro, a lista privada foi lida integralmente e passou na conferência de sequência 1–500 sem duplicatas. Este índice registra a cobertura de evidências desta branch. Implementado identifica código e verificação local com homologação autenticada pendente. Parcialmente validado indica cobertura funcional incompleta ou cenário de aceitação pendente. Pendente de auditoria indica ausência de evidência suficiente. A lista fonte permanece privada.

| Módulo | Estado | IDs | Quantidade |
| --- | --- | --- | ---: |
| Atendimento | Existente | 2, 4, 41, 295 | 4 |
| Atendimento | Implementado na branch | 5, 12, 15–16, 18–19, 37, 40, 42–43, 53, 91, 93, 96, 98, 148 | 16 |
| Atendimento | Parcialmente validado | 1, 3, 6–11, 14, 17, 20–30, 32–36, 39, 47, 54, 59, 61–68, 70, 72–78, 80–90, 92, 94–95, 97, 99, 103, 105–107, 111–112, 115–118, 121–122, 126, 127–137, 139–147, 149–154, 156–157, 159–166, 169, 171–180, 181–185, 187–189, 192, 194, 196–197, 200, 205, 207–209, 211–212, 221–225, 227–234, 238–240, 242, 244–248, 250–254, 258, 263–265, 268–275, 279–280, 282, 284, 288, 293–294, 296–297, 300 | 190 |
| Atendimento | Pendente de auditoria ou implementação | 13, 31, 38, 44–46, 48–52, 55–58, 60, 69, 71, 79, 100–102, 104, 108–110, 113–114, 119–120, 123–125, 138, 155, 158, 167–168, 170, 186, 190–191, 193, 195, 198–199, 201–204, 206, 210, 213–220, 226, 235–237, 241, 243, 249, 255–257, 259–262, 266–267, 276–278, 281, 283, 285–287, 289–292, 298–299 | 90 |
| Gestão | Parcialmente validado | 342 | 1 |
| Gestão | Pendente de auditoria ou implementação | 301–341, 343–400 | 99 |
| Mobile | Parcialmente validado | 408 | 1 |
| Mobile | Pendente de auditoria ou implementação | 401–407, 409–500 | 99 |

Para os itens existentes, o webhook reabre atendimento concluído ao receber nova mensagem (2), e o cartão exibe setor e responsável (4). As demais evidências anteriores estão nas seções por item acima.

## Prévia de orçamento na ficha do Atendimento — itens 152 e 153

A ficha mostra identificação, referência da revisão, escopo, total, condição de pagamento, valor de cada parcela, total parcelado e validade dos orçamentos disponíveis para o cliente identificado. A rota confere leitura da conversa e permissões comercial e de clientes. Orçamentos substituídos ou cancelados ficam fora. O item 153 segue pendente de armazenamento e despacho do PDF da revisão correta pelo WhatsApp. Nenhuma taxa padrão foi aplicada.

## Verificação do WhatsApp Web

As suítes inbound e perfil passaram com 20 testes no Node e sem transporte real. A mesma mensagem própria é registrada uma vez por ID do provedor, e duas empresas com telefone e ID iguais mantêm registros separados. Falta homologação autenticada na prévia.

## PRs #399 e #387

Os dois PRs alteram `app/page.tsx` e tinham divergências em relação à produção. A branch de desenvolvimento recebeu adaptações dos dois PRs, descritas abaixo.

O orçamento fictício da revisão 2 manteve as quatro instalações em três linhas, validade, R$ 2.500 à vista e 10 parcelas de R$ 277,50 com total de R$ 2.775. Nove verificações passaram, incluindo exclusão da revisão substituída, outro cliente e telefone ambíguo.

## Reconciliação do histórico de vendas #387

A branch incorporou a apresentação do histórico de vendas do PDV e preservou os estados visuais e as ações de consultar parcelas, alterar, imprimir e excluir. Indicadores do histórico acompanham os filtros. A homologação visual no celular e no desktop continua pendente.

Quatro verificações sintéticas passaram para busca, situação, total filtrado e indicadores fora da visão do PDV.

## Reconciliação da padronização de cadastros #399

A branch inclui cartões responsivos para Clientes, Produtos, Serviços, Equipamentos e Fornecedores quando o perfil já tem acesso ao módulo. Clientes ganhou busca por nome, cidade e documento, indicadores clicáveis, exportação CSV filtrada e abertura da ficha em consulta. As ações usam as permissões atuais de criação, edição e inativação. As fichas do catálogo mantêm os campos próprios de produto e serviço, incluindo o grupo de produto existente. O histórico do PDV do #387 foi preservado nesta integração.

A análise de sintaxe abrangeu os três arquivos TSX. O cenário sintético exercitou a busca com e sem acento, o documento sem máscara, o filtro de ativos sem telefone, a abertura em consulta, as ações disponíveis por perfil e o CSV filtrado sem CPF/CNPJ ou telefone. A homologação com sessão de desenvolvimento em desktop e celular, incluindo gravação e inativação em base fictícia, segue pendente. O item 342 teve sua ficha de produto conferida com dados fictícios no código de renderização. A aba Dados gerais apresentou código, grupo e unidade de medida, e a aba Estoque mostrou zero como quantidade válida. O item segue parcialmente validado até a confirmação da abertura e navegação com sessão de desenvolvimento.

A prévia do commit `6f9f178` ficou pronta e retornou HTTP 200 em `/` e `/atendimento`. A verificação de acesso às rotas da prévia foi feita sem sessão do ProAR. Nenhuma mensagem foi enviada.

## Busca no Atendimento — itens 25–27, 29, 32, 37 e 40

- **25, parcial:** pesquisa pelo número da OS vinculada. Orçamento, pedido e contrato ainda precisam de vínculo pesquisável.
- **26–27, parciais:** o histórico autorizado pesquisa endereço, bairro, unidade, ambiente, descrição do aparelho e capacidade da triagem. A fila reconhece a unidade de triagem e a unidade vinculada. Falta cruzar todos os campos com os cadastros principais e homologar a busca autenticada.
- **29, parcial:** mensagens enviadas podem ser filtradas pelo remetente registrado no ProAR, em conjunto com data e tipo de mídia. O filtro exclui notas e eventos. O recebimento externo não identifica um atendente individual.
- **32, parcial:** o recebimento e a observação de envios pelo provedor passam a guardar o nome fornecido para documentos novos. A busca usa o metadado quando disponível. Falta cobertura de anexos antigos e dos tipos de mídia sem nome informado pelo provedor.
- **37 e 40, implementados na branch:** salvar e remover buscas no navegador por empresa e usuário. A fila lista filtros ativos e permite limpá-los mantendo o termo digitado. Falta homologação autenticada da interface.

O histórico continua partindo da consulta paginada que verifica empresa, leitura da conversa e setores antes de pesquisar. O resumo de busca inclui a mensagem pública correspondente e um indicador de correspondência cadastral, sem devolver a triagem completa. A suíte `tests/chatdesk-text-search.test.mjs` cobre a pesquisa sem acento, a combinação de filtros, os nomes de arquivos nos dois sentidos com instâncias fictícias e a normalização das buscas salvas.

No commit `980f3ea`, passaram 24 testes locais das suítes de busca, inbound e perfil. Uma consulta simulada do histórico confirmou que outra empresa, outro setor e notas internas não entram nos resultados. A prévia Vercel ficou pronta, com HTTP 200 na página do Atendimento e HTTP 401 na API de busca sem sessão. A navegação autenticada segue pendente. Nenhuma mensagem real foi enviada.

## Cadastro assistido no Atendimento — itens 41–43, 47 e 53

- **41, existente:** a ação aberta na conversa pré-preenche nome e telefone; o cadastro passa pela revisão assinada e impede gravar um telefone já cadastrado. Os testes anteriores verificam revisão, gravação única e bloqueio de telefone duplicado.
- **42, 43 e 53, implementados na branch:** a verificação consulta os cadastros da empresa da sessão com permissão de visualizar e editar clientes. Prioriza o telefone normalizado, indica os motivos de cada sugestão e identifica homônimos por código, endereço, telefone e situação. É possível selecionar um cadastro ativo encontrado mesmo quando o painel de consulta inicial ainda não foi aberto.
- **47, parcial:** a consulta do CEP preenche o endereço vazio com os dados disponíveis e mantém a entrada manual. A interface pede conferência de número, complemento e referência. Ainda falta incorporar a consulta ao diálogo de triagem com perguntas condicionadas aos campos ausentes.

Os testes de desenvolvimento usam cadastros fictícios. A verificação de duplicidade consulta a base sem gravar e sem enviar mensagens. A prévia autenticada continua pendente.

No commit `008962e`, passaram 14 testes de ações do Atendimento, incluindo os cenários de duplicidade, CEP e consulta por perfil. A prévia ficou pronta com HTTP 200 na página do Atendimento e HTTP 403 na consulta de duplicidade sem sessão. A interface não foi homologada em sessão autenticada e nenhuma mensagem real foi enviada.

## Redação e agenda no Atendimento — itens 91, 93, 96, 98 e 99

- **91, implementado na branch:** o rascunho de resposta guarda a hora de início. A atualização da conversa avisa sobre outro envio registrado pela equipe desde então. Descarta notas, assistente local, tentativas sem confirmação, falhas e envios do mesmo usuário identificado.
- **93, implementado na branch:** o compositor ganhou controle para ampliar a redação mantendo o mesmo rascunho e campo de texto. Falta verificação da área de toque e do teclado no celular autenticado.
- **96, implementado na branch:** menções de que um arquivo segue com a mensagem acionam aviso no compositor de texto e indicam o fluxo de anexos no WhatsApp. Notas internas ficam fora da regra.
- **98, implementado na branch:** o atalho `/pendencia` oferece modelo editável, preserva configuração própria da empresa e pede preenchimento antes do envio do texto.
- **99, parcial:** a ficha permite inserir no rascunho a data e a hora de uma visita futura que já consta como confirmada na agenda. O histórico de OS depende da permissão de leitura. Ainda falta suportar registros com janela de início e fim e homologar a inserção autenticada. A ação apenas preenche o rascunho.

Passaram 17 testes das suítes de ações e redação com conversas e visitas fictícias. A prévia autenticada continua pendente. Nenhuma mensagem real foi enviada.

A prévia do commit `0dd21e7` ficou pronta. A página do Atendimento retornou HTTP 200 e a consulta da ficha sem sessão retornou HTTP 403. Nenhuma gravação foi executada na prévia.

## Escopo e histórico de orçamentos — itens 143, 148, 152–154 e 159

- **143, parcial:** a ficha exibe a origem do preço quando a linha já possui uma regra gravada. Falta registrar a origem em todos os fluxos de criação.
- **148, implementado na branch:** a prévia apresenta a unidade comercial e o preço unitário registrados. Campos ausentes em orçamentos antigos permanecem vazios.
- **152, parcial:** a prévia continua mostrando escopo, referência, validade e condições registradas. O teste fictício preserva quatro instalações em três linhas, R$ 2.500 à vista e 10 × R$ 277,50, totalizando R$ 2.775.
- **153, pendente:** falta selecionar e despachar o PDF vinculado à revisão pelo WhatsApp, com confirmação de transporte simulado.
- **154, parcial:** a Gestão registra a condição Substituído com o motivo e conserva a proposta no histórico. A ficha exclui a proposta substituída e a conversão em OS ou venda é interrompida. Falta validar a seleção de revisão e bloqueio no fluxo de PDF.
- **159, parcial:** a ficha relaciona OS geradas pelo identificador de origem e cliente, para perfis com leitura de OS. Vínculos de registros antigos sem identificador persistido seguem pendentes.

A revisão e o parcelamento foram conferidos com dados fictícios. Nenhuma taxa padrão foi aplicada e nenhuma mensagem real foi enviada.

No commit `b9a6e43`, passaram 16 testes das suítes de ações e prévia de orçamento. A prévia ficou pronta, respondeu HTTP 200 em Gestão e Atendimento e HTTP 403 na consulta da ficha sem sessão. A homologação autenticada do controle de substituição e da ficha segue pendente.

## PDF da revisão na ficha do Atendimento — itens 152–154

- **152, parcial:** a geração do PDF usa os mesmos dados da prévia. O cenário fictício de revisão 2 preservou quatro instalações, R$ 2.500 à vista e 10 × R$ 277,50, total de R$ 2.775. Nenhuma taxa foi inferida.
- **153, parcial:** a ficha ganhou a ação de baixar o PDF. A rota usa a sessão da empresa, exige leitura da conversa e as permissões comercial e de clientes. Confere novamente a revisão e bloqueia a geração a partir de um escopo truncado. Persistência do PDF e envio pelo WhatsApp seguem pendentes.
- **154, parcial:** propostas substituídas continuam excluídas. Se a revisão exibida mudar antes do download, a rota pede para atualizar a ficha.

Passaram 36 verificações locais das suítes de ações, orçamento, inbound e perfil, além da análise de sintaxe das mudanças. A geração do arquivo em sessão autenticada e o transporte com provedor simulado seguem pendentes. Nenhuma mensagem real foi enviada.

No commit `818fd47`, o PDF foi gerado localmente com jsPDF e conferido por extração do texto. A saída preservou a revisão 2, as três linhas do escopo e ambas as condições de pagamento. A prévia ficou pronta. Atendimento retornou HTTP 200 e a rota de download retornou HTTP 403 sem sessão.

## Envio explícito da revisão pelo WhatsApp — item 153

**Parcialmente validado.** A ficha oferece confirmação da proposta selecionada. O servidor confere empresa, conversa, setor, responsável, permissões comercial e de clientes, revisão vigente e autorização de envio. O histórico registra a proposta, a versão, o nome e o hash do arquivo, e usa o ID do pedido para evitar repetir o despacho. A aceitação pelo servidor fica distinta da entrega. O arquivo binário ainda não é armazenado para consulta futura.

O adaptador foi exercitado com provedor simulado. O PDF transmitido preservou a revisão 2, quatro instalações, R$ 2.500 à vista e 10 × R$ 277,50, total de R$ 2.775. A resposta com ID do provedor e a ausência de confirmação foram verificadas. Passaram 16 testes locais de ações e orçamentos. Ainda falta homologar o fluxo autenticado completo e a reserva concorrente na prévia. Nenhuma mensagem real foi enviada.

A prévia do commit `4e107cd` ficou pronta. Atendimento respondeu HTTP 200 e a rota da ficha e do PDF respondeu HTTP 403 sem sessão. A checagem remota foi somente de leitura.

## Arquivo da revisão reservada no Atendimento — item 153

**Parcialmente validado.** O PDF de até 512 KiB fica em um registro separado, com chave derivada da empresa, conversa e solicitação. A rota guarda os bytes antes do despacho e interrompe o envio se a gravação falhar. O histórico permite recuperar o PDF original, inclusive após alteração da proposta, com validação do hash, da sessão, das permissões comercial e de clientes e do acesso à conversa. Mensagens anteriores a esta versão podem não ter cópia arquivada.

Em armazenamento simulado, duas gravações simultâneas da mesma chave produziram uma única cópia. Foram verificados o limite de arquivo, a integridade, o isolamento por empresa e conversa e a igualdade dos bytes. O arquivo recuperado preservou a revisão 2, quatro instalações, R$ 2.500 à vista e 10 × R$ 277,50, totalizando R$ 2.775. Falta validar o fluxo autenticado completo e a concorrência entre duas solicitações de despacho. Nenhuma mensagem real foi enviada.

No commit `fc117e0`, a prévia abriu o Atendimento (HTTP 200) e bloqueou o PDF do histórico sem sessão (HTTP 403). A prévia não recebeu gravações.

## Concorrência e revisão antes do despacho — item 153

**Parcialmente validado.** A rota reconsulta a revisão após arquivar o arquivo e confirma na gravação da conversa se o atendente ainda tem autorização de despacho. O provedor só é chamado após a mensagem passar para o estado de envio. Em teste com gravação otimista simulada, dois pedidos simultâneos com a mesma chave produziram uma única chamada. Revisão alterada, recusa superveniente, falha de arquivo e perfil sem escrita impediram a chamada. Uma falha ambígua do provedor manteve a operação sem confirmação e a repetição da mesma chave não gerou novo despacho.

Passaram 24 testes de despacho, inbound e perfil. Falta homologar com sessão autenticada e armazenamento de desenvolvimento de ponta a ponta. Nenhuma mensagem real foi enviada.

A prévia de `db855fc` respondeu HTTP 200 em Atendimento e HTTP 403 na ficha sem sessão. A checagem foi somente de leitura.

## Conferência de áudio antes do envio — itens 94 e 95

- **94, parcial:** o seletor do Atendimento mostra a duração de áudios selecionados a partir dos metadados do navegador. Para gravações com metadados incompletos, usa o tempo medido durante a captura. O limite da gravação é de dois minutos.
- **95, parcial:** o atendente pode ouvir ou descartar a gravação antes de enviá-la. A prévia usa um endereço local revogado ao trocar o arquivo ou sair da conversa. A política de conteúdo permite reprodução a partir desse endereço. O botão de envio continua sujeito à leitura e à escrita na conversa, à recusa de contato e às regras da rota de mídia.

Dois testes locais passaram para formato, prioridade dos metadados, duração desconhecida e gravação sem metadados finitos. A sintaxe do componente foi conferida. Ainda falta homologar microfone, reprodução, descarte e envio com conta de demonstração e provedor simulado em desktop e celular. Nenhuma mensagem real foi enviada.

A prévia de `996dec3` respondeu HTTP 200 em Atendimento. O cabeçalho confirmou a permissão de reprodução de áudio a partir do endereço local. A leitura do cabeçalho não comprova reprodução ou captura em dispositivos reais.

## Campos de modelos e prévia da resposta — itens 83–85

- **83, parcial:** atalhos por clique ou teclado preenchem nome e OS da conversa e unidade quando a fila já retornou o vínculo com a mesma OS.
- **84, parcial:** a redação lista campos conhecidos que ainda precisam ser preenchidos. O servidor bloqueia o envio ao cliente com essas marcações, mantendo o uso de colchetes em notas internas.
- **85, parcial:** a prévia do texto usa a mesma composição de assinatura e mensagem do envio manual. A renderização visual do WhatsApp e a homologação autenticada ainda precisam ser conferidas.

Passaram 26 testes locais de modelos, despacho de orçamento, inbound e perfil. Os testes de modelos confirmaram preenchimento parcial, equivalência do texto da prévia, bloqueio de perfil sem escrita e preservação das notas internas. Nenhuma mensagem real foi enviada.

A prévia de `0053894` abriu Atendimento (HTTP 200) e a API da fila bloqueou acesso sem sessão (HTTP 401).

## Anexos recebidos e velocidade do áudio — item 240

**Parcialmente validado.** O histórico das conversas individuais abre fotos, áudio e vídeo recebidos e oferece download de PDF, para formatos compatíveis e até 4 MB. Áudios têm seleção de velocidade de 1×, 1,5× e 2×. O servidor usa a conexão WhatsApp da empresa e verifica a sessão, o acesso à conversa, a mensagem recebida e a identidade devolvida pelo provedor quando disponível. O navegador carrega o arquivo só quando solicitado. Transcrição acessível, mídias em grupos e homologação autenticada com o provedor da prévia permanecem pendentes.

Passaram 22 testes locais de mídias, inbound e perfil. Os fixtures verificaram a validação de quatro formatos, o tamanho e a recusa de tipo, direção ou identidade divergente. Nenhuma mensagem real foi enviada.

A prévia de `b6ee0f5` abriu o Atendimento (HTTP 200) e bloqueou a rota de anexos sem sessão (HTTP 403). A chamada sem sessão não consultou o provedor.

## Visualização do PDF antes do envio — item 231

**Parcialmente validado.** A ficha abre o próprio PDF da revisão selecionada, com opções para fechar, baixar ou abrir em outra aba. Usa a rota existente, que exige sessão, permissões comercial e de clientes, acesso à conversa e revisão atual. O endereço local do arquivo é revogado quando a prévia fecha ou a conversa é desmontada. A política específica da página admite a prévia local e corrige o bloqueio de microfone do item 95, preservando a autorização do navegador.

A renderização de PDF e o microfone ainda precisam ser conferidos em sessão autenticada no desktop e celular. Nenhuma mensagem real foi enviada.

Passaram 18 testes locais de orçamento, ações e duração de áudio. A prévia de `92ca8fe` abriu Atendimento, confirmou os cabeçalhos específicos da página e retornou HTTP 403 na rota do PDF sem sessão. A página inicial manteve os cabeçalhos anteriores.

## Reentrega e ordem de mensagens — itens 227 e 228

- **227, parcialmente validado:** os fixtures do webhook confirmado preservam um único registro para o mesmo ID em uma conversa, inclusive para mensagens externas do WhatsApp Web, e isolam empresas com telefone e ID iguais.
- **228, parcialmente validado:** o webhook ordena os lotes recebidos por data do provedor. Eventos atrasados entram antes dos eventos mais novos da mesma direção, preservando a sequência de turnos já registrados. Se já houver mensagem recebida mais recente, o evento atrasado não reabre atendimento, não redireciona setor e não dispara resposta nem confirmação de agenda. Pedidos de interrupção de contato continuam sendo registrados.

Passaram 20 testes com os fixtures de inbound e perfil, incluindo um evento atrasado repetido, preservação do estado concluído e ausência de novo despacho. A homologação autenticada do histórico segue pendente. Nenhuma mensagem real foi enviada.

A prévia de `b2418cf` abriu Atendimento (HTTP 200) e a API da fila bloqueou acesso sem sessão (HTTP 401). Nenhum evento foi enviado à prévia.

## Estado do WhatsApp e atividade do canal — itens 224 e 225

- **224, parcial:** a tela de configuração exibe a hora em que o ProAR registrou a atividade do webhook do WhatsApp Web. O registro usa a empresa autenticada no webhook, com atualização limitada a uma por minuto. A ausência de registro é explícita. O indicador não representa cobertura do histórico ou confirmação de entrega.
- **225, parcial:** enquanto a tela de Conexão está visível, ela verifica o canal a cada 30 segundos e avisa quando perde a conexão ou quando o estado não pode ser consultado. Alertas em outras telas e homologação com instância autenticada continuam pendentes.

Passaram 22 testes locais de canal, inbound e perfil. Os testes conferiram o vínculo por empresa, a ausência de data inválida e a distinção entre desconexão e falha de consulta. Nenhuma mensagem real foi enviada.

A prévia de `22c595f` respondeu HTTP 200 em Atendimento e HTTP 403 na consulta de conexão sem sessão. A verificação remota foi somente de leitura.

## Histórico progressivo no Atendimento — itens 229 e 230

- **229, parcial:** cada conversa abre com as últimas 50 mensagens da visualização. Um contador informa quantas anteriores estão disponíveis e o operador pode expandir por rolagem ou botão. Busca e links internos mantêm acesso aos resultados antigos. A janela limita a renderização; a API ainda entrega o histórico da conversa em uma resposta.
- **230, parcial:** a fila consulta a próxima página ao alcançar o fim da rolagem e mantém o botão como alternativa. Usa a paginação autenticada existente, com um pedido de expansão por vez.

Passaram sete testes locais de janelas, posição, busca e filtros. Falta homologação de rolagem autenticada em desktop e celular, com fila extensa. Nenhuma mensagem real foi enviada.

A prévia de `e122e5e` abriu Atendimento (HTTP 200) e a segunda página da fila bloqueou acesso sem sessão (HTTP 401).


## Seleção e envio de fotos no Atendimento

- **233, parcialmente validado** — o compositor permite selecionar até dez fotos JPG/PNG, conferir miniaturas, reordenar e retirar itens antes do envio. O lote usa a ordem exibida e para ao primeiro arquivo sem aceite.
- **234, parcialmente validado** — o arquivo atual mostra o progresso da transferência e passa a aguardar a confirmação do WhatsApp. Só o aceite confirmado retira o item da fila. A mesma solicitação conserva seu ID, e a rota distingue um aceite já registrado de um envio incerto.
- **238, parcialmente validado** — cada item mostra o tamanho. Fotos acima de 4 MB podem ser reduzidas no navegador e revisadas de novo. Para outros formatos acima do limite, a interface pede uma versão menor.

O teste com transporte, armazenamento e provedor simulados conferiu ordem, progresso, parada, retomada, permissões, repetição do ID e isolamento do envio por empresa. Passaram 22 testes de inbound, perfil da empresa e prévia de áudio. Pendem a redução e revisão visual no celular e a homologação autenticada na prévia com um provedor de teste. Nenhuma mensagem real foi enviada.
## Ajustes dos fluxos automáticos de conversa — itens 293 e 294

- **293, parcialmente validado:** o construtor de automações agora oferece uma simulação local de mensagem fictícia. Ela informa qual regra ativa teria prioridade, as palavras-chave reconhecidas, o setor de origem, o encaminhamento, a etapa, as etiquetas e o texto de resposta. A simulação não chama o WhatsApp nem grava conversa.
- **294, parcialmente validado:** respostas enviadas por uma regra passam a registrar metadados internos com o nome/ID do fluxo, termos reconhecidos, modo de correspondência, setor de entrada, destino efetivo, etapa e etiquetas. A ficha exibe esse motivo à equipe sem alterar o texto enviado ao cliente.
- Quatro modelos PolarTech (orçamento, instalação, manutenção/higienização e PMOC) podem ser adicionados em estado pausado. As setas de prioridade controlam a ordem real da primeira regra correspondente, pois o motor avalia a lista em sequência. A inclusão preserva fluxos já existentes e respeita o limite de 50.
- No ensaio isolado dos helpers reais do módulo, passaram 3 testes: modelos pausados, correspondência dos quatro exemplos e prioridade/explicação das regras. A prévia Vercel do commit abf4339 ficou pronta; `/atendimento` retornou HTTP 200 sem sessão e carregou o shell da central. A simulação autenticada, a persistência de metadados no fluxo integrado e o visual em celular seguem pendentes. Nenhuma mensagem real foi enviada.
## Webmail integrado à tela do Atendimento — solicitação complementar

O pedido de abrir a caixa sem sair da central foi acrescentado ao fluxo de navegação. O atalho **E-mail** fica na barra de áreas do Atendimento e abre o Webmail em uma janela sobre a conversa, que pode ser fechada por botão, tecla Esc ou clique fora. O layout ocupa a tela no celular e preserva a fila/conversa ao fechar. O modo de tela cheia anterior foi substituído pelo painel embutido.

A caixa continua usando a mesma sessão por empresa e usuário, com envio condicionado à permissão de escrita. O painel reaproveita o mesmo componente e as mesmas APIs; a integração não envia e-mails automaticamente. **Esta solicitação é complementar e não tem ID na lista original de 500.** A prévia Vercel do commit f6a9657 ficou pronta: `/atendimento` retornou HTTP 200 e a API de Webmail sem sessão respondeu HTTP 403. A autenticação real da caixa, a conferência visual no celular e o teste com credenciais de e-mail continuam pendentes; nenhuma mensagem foi enviada.

## Leitura de mensagens do WhatsApp — itens 30, 32, 227 e 228

O parser usado nos dois sentidos agora preserva legendas de vídeo e documento, nomes de documento, citações em mídias e texto de opções selecionadas. Lê documentos com legenda dentro de mensagens temporárias. A conversa diferencia um anexo identificado de conteúdo indisponível. As classificações dos itens seguem como parcialmente validadas. Registros antigos sem os dados originais e a reprodução de anexos em sessão autenticada seguem pendentes.

Passaram 27 testes dos fixtures de inbound, perfil, prévia e despacho de orçamento. Os fixtures confirmaram que respostas externas entram no histórico uma vez por ID do provedor e que empresas com o mesmo telefone e ID mantêm seus registros separados. O orçamento fictício preservou escopo, revisão 2, R$ 2.500 à vista e 10 × R$ 277,50, total de R$ 2.775, sem inferir taxa. Os testes não transmitiram mensagens reais.

## Retomada do assistente e histórico de automações — itens 295, 296 e 300

- **295, existente e verificado no fluxo local.** Assumir a conversa pausa o assistente. O fixture do webhook assume a conversa entre a reserva e a autorização de envio, libera novamente e repete o evento. O despacho da resposta cancelada não ocorre.
- **296, parcialmente validado.** A equipe pode liberar uma conversa pausada. A operação exige escrita no setor e o responsável atual ou a gestão quando já há atribuição. Conversas concluídas exigem reabertura. A recusa do cliente exige nova autorização antes da retomada. A liberação é registrada e vale para novas mensagens elegíveis. A interface avisa e pede confirmação antes de remover o responsável.
- **300, parcialmente validado.** A aba Assistente da conversa lista as respostas automáticas e os eventos estruturados de assumir, pausar e liberar. Mostra regra, horário e evidência de envio quando registrados. Exclui notas, mensagens comuns e eventos sem indicação de automação. Abrange os registros retidos na conversa, inclusive respostas antigas marcadas como automáticas. Eventos manuais antigos sem marcadores e ações automáticas de outros subsistemas ainda precisam de reconciliação.

## Pré-integração com a produção — 10 de dezembro de 2026

A lista privada foi conferida novamente, com 500 IDs distintos e completos. A produção no commit `f684cd1` contém os merges dos PRs #415 (`7d33947`), #416 (`d7f1700`) e #417 (`fe1f626`). Eles complementam a Central e não alteram a contagem do escopo. A branch e a produção divergiam em 68 e 39 commits, respectivamente, antes deste lote. O ensaio de merge encontrou conflitos em Atendimento, no webhook, no Webmail, na página de Gestão e em testes. A integração efetiva continua pendente. Na resolução, conferir em conjunto o visual, o painel fixo, as múltiplas contas, os modelos, os retornos pessoais e a consulta ao cadastro.

Os PRs #387 e #399 têm adaptações nos commits `227c389` e `6f9f178` da branch. O conflito em `app/page.tsx` exige reconferência dos dois fluxos após integrar a produção.

Os 32 testes direcionados cobriram a troca de responsável, a recusa, conversa concluída, perfil sem escrita, repetição de comando e estados da trilha. Também foram executados os fixtures de inbound e perfil, incluindo mensagem própria do WhatsApp Web, duplicação pelo ID e empresas isoladas. Os fixtures do orçamento preservaram a revisão, o escopo e as duas opções de pagamento solicitadas. O conjunto local passou com 890 testes. A operação em prévia autenticada continua pendente. Nenhuma mensagem real foi enviada.

A prévia do commit `7747bc5` compilou e respondeu HTTP 200 em `/atendimento`. A API retornou HTTP 401 sem sessão do ProAR. A conferência autenticada dos perfis e controles na interface ainda está pendente.

## Respostas rápidas e esclarecimento na conversa — itens 86–88 e 97

- **86, parcialmente validado.** Os atalhos `/recebido` e `/obrigado` oferecem textos curtos para uma conversa em andamento. Um modelo aplicável já cadastrado pela empresa tem preferência.
- **87, parcialmente validado.** O operador pode selecionar parte de um modelo permitido e inserir apenas o trecho na resposta em edição. Se a seleção cortar um campo reconhecido, o campo inteiro permanece para revisão. A inserção também preserva o limite do rascunho.
- **88, parcialmente validado.** O compositor oferece uma pergunta para a primeira pendência conhecida da triagem, usando apenas os dados da conversa aberta. A pergunta entra no rascunho quando o operador escolhe inseri-la.
- **97, parcialmente validado.** O atalho `/taxavisita` deixa valor e condições para conferência da tabela aplicável. O comando de envio recusa esses campos ainda em aberto. Não foi inferida tarifa e falta consulta automática à tabela e homologação autenticada.

## Reconciliação do Webmail com a produção — 10 de dezembro de 2026

A branch recebeu os componentes, estilos, rotas e testes do Webmail da produção `99054bb`, incluindo o visual, múltiplas contas, modelos, retornos pessoais e consulta restrita a clientes e suas OS. A integração usa o painel persistente e a seleção da fila por canal, com as conversas de WhatsApp, filtros e automações já desenvolvidos nesta branch. Foram mantidos os fluxos de sugestão de e-mail para revisão e a consulta administrativa às campanhas aprovadas. Esses ajustes não receberam novos IDs.

Os testes locais exercitaram duas contas simuladas, sessão antiga, seleção por conta e validade, identidade de resposta, isolamento por empresa e operador, permissões do cadastro e das OS, rejeição de origem cruzada, restrição administrativa e modelos. A suíte local passou com 908 testes, incluindo os fixtures de WhatsApp Web, perfil e a revisão fictícia do orçamento dos itens 152–153. Nenhuma mensagem real foi enviada. Restam a homologação autenticada do painel, a integração dos demais conflitos da produção, e a reverificação conjunta dos PRs #387 e #399.

A prévia de `1b8b6a1` ficou pronta. `/atendimento` retornou HTTP 200. Sem sessão, a API da fila retornou HTTP 401, e as rotas de observação do Webmail e de configuração de fluxos retornaram HTTP 403. A verificação de tipos passou. O ensaio de integração passou de 17 para 14 arquivos em conflito com a produção `99054bb`.

## Recebimento, menu e proteção contra ciclos — itens 227–228, 293–294 e 297

- **227–228, parcialmente validados.** O webhook mantém o ID do provedor, a ordenação de eventos atrasados e o tratamento de mensagens próprias do WhatsApp Web. A integração com o comportamento em produção preserva o menu opcional e registra a revogação de marketing mesmo em evento atrasado.
- **293–294, parcialmente validados.** Simulação e execução usam o mesmo reconhecimento por trecho, palavra inteira ou mensagem inteira, com termos de exclusão. A trilha registra os termos que realmente corresponderam quando a regra foi aplicada. O encaminhamento humano, a urgência e o tratamento de agenda têm prioridade. Removida a duplicação da seção do simulador.
- **297, parcialmente validado.** Uma entrada igual a uma resposta automática recente na mesma conversa fica no histórico, sem alterar etapa ou triagem, sem consultar a agenda e sem iniciar outra resposta. A proteção cobre repetições exatas após normalização, inclusive quando a confirmação do envio anterior está incerta. Ciclos com textos diferentes ou fora da janela de cinco minutos continuam pendentes.

A verificação direcionada passou com 35 testes e a suíte local com 913. Os fixtures cobriram seleção do menu, pausa humana, consentimento, cópia da resposta, reentrega, mensagens externas, isolamento de empresas e a revisão do orçamento de R$ 2.500 à vista ou 10 × R$ 277,50, sem inferir taxa. Nenhuma mensagem real foi enviada. A homologação autenticada e a integração integral com produção continuam pendentes.

A prévia de `2a7d88d` ficou pronta. O Atendimento respondeu HTTP 200. Sem sessão, a API da fila respondeu HTTP 401 e a API de observação do Webmail respondeu HTTP 403. As interações autenticadas do painel e a comparação final com os PRs #387 e #399 ainda precisam ser verificadas.

## Transferências entre setores — itens 105–106 e 115–117

- **105 e 115, parcialmente validados.** A transferência exige motivo e resumo e registra setor de origem, destino, operador e horário na conversa. O servidor exige escrita e restringe a ação ao responsável ou à gestão quando já há atribuição. O resumo fica fora da projeção da fila.
- **106, parcialmente validado.** A ficha mostra se há responsável no setor de destino. A confirmação explícita de aceite e a retenção do responsável anterior (107) seguem pendentes.
- **116, parcialmente validado.** A devolução preenche setor e resumo da última transferência. O servidor exige o identificador da transferência atual para rejeitar devoluções de telas desatualizadas.
- **117, parcialmente validado.** A gestão vê um aviso na conversa após três transferências em 24 horas. Falta aviso consolidado na fila. Registros antigos sem metadados permanecem no histórico geral.

O teste funcional conferiu transferência, devolução, permissões, campos obrigatórios, proteção contra ação desatualizada e ausência de envio ao cliente. A suíte local passou com 914 testes, incluindo os fixtures simulados de WhatsApp Web, perfil e orçamento revisado. Nenhuma mensagem real foi enviada.

A verificação de tipos passou. A prévia do commit `d2ae6e2` ficou pronta e abriu o Atendimento (HTTP 200). Sem sessão, as APIs de Atendimento e Webmail responderam HTTP 401 e HTTP 403. A homologação autenticada continua pendente. O ensaio com a produção `99054bb` ainda encontrou 15 arquivos em conflito. A reconferência conjunta dos PRs #387 e #399 segue pendente.

## Aceite e responsabilidade nas transferências — itens 106–107

A solicitação conserva setor e responsável de origem até o aceite. O destino recebe na fila uma solicitação com setores, horário e final do telefone na interface. O perfil precisa ter leitura e escrita no setor de destino para aceitar. A fila e a busca aplicam a autorização original à conversa e não expõem o histórico ou resumo antes da troca de setor. A gestão e o responsável podem cancelar a solicitação. Encerrar a conversa também a cancela.

O aceite grava o novo setor, o responsável e o evento de transferência numa única atualização da conversa. A repetição com o mesmo identificador é idempotente. Um segundo aceite ou uma solicitação desatualizada é recusada. A devolução usa a mesma etapa de aceite. Os itens 106–107 estão parcialmente validados até a homologação com perfis reais de origem e destino.

A suíte local passou com 914 testes. O cenário simulou a conservação do responsável, aceite por perfil autorizado, cancelamento, devolução, repetição, rejeição de perfil somente de leitura e exclusão de registros de outra empresa. Os fixtures de WhatsApp Web, perfil e dos itens 152–153 também passaram. Nenhuma mensagem real foi enviada.

A verificação de tipos passou. A prévia de `a80ea11` abriu o Atendimento (HTTP 200) e a API exigiu sessão (HTTP 401). Falta homologar o aceite com perfis distintos. A integração restante com a produção e a conferência conjunta dos PRs #387 e #399 continuam pendentes.

## Tarefas e respostas a notas internas — itens 111–112

- **111, parcialmente validado.** A ação na nota abre o formulário com o texto inicial e mantém o vínculo com a nota de origem. O operador revisa a descrição, define o prazo e escolhe atribuir a si ou à equipe do setor. O aceite da transferência move a tarefa de equipe pendente para a equipe de destino. A escolha de um colega nominal continua pendente.
- **112, parcialmente validado.** A resposta fica como nota interna vinculada à original, com acesso pelo histórico da conversa. A operação não troca o responsável nem envia mensagem ao cliente. Falta aviso de nova resposta à recepção fora da conversa.

O teste funcional conferiu origem da nota, prazo, atribuição e conclusão por setor, transferência da tarefa e ausência de texto interno na projeção da fila. A suíte cobre os fixtures de WhatsApp Web e do orçamento revisado. Nenhuma mensagem real foi enviada.

Passaram 915 testes locais e a verificação de tipos. A prévia de `57ef62f` abriu o Atendimento (HTTP 200). As APIs de Atendimento e Webmail exigiram sessão (HTTP 401 e 403). A homologação autenticada dos itens 111–112 e os 15 conflitos do ensaio de integração com produção continuam pendentes. A conferência conjunta dos PRs #387 e #399 permanece aberta.

## Supervisão e passagem de turno — itens 117–118

- **117, parcialmente validado.** A supervisão tem uma lista na fila de conversas abertas com pelo menos três transferências registradas nas últimas 24 horas. O aviso considera as conversas carregadas e abre a conversa escolhida. A projeção compartilhada guarda somente horários de transferência e exclui os motivos e resumos da trilha.
- **118, parcialmente validado.** O responsável ou a gestão pode registrar pendências, compromisso e prazo em conversa aberta. O registro fica interno e mantém o responsável atual. O próximo turno pode abrir a conversa pela lista na fila e consultar os últimos registros na aba Tarefa. A lista reflete as conversas carregadas. A homologação em sessão autenticada e a passagem consolidada por turno seguem pendentes.

Passaram 916 testes locais, incluindo permissões, prazo, repetição do comando, ausência de texto interno na fila e limite temporal de transferências. Os fixtures de WhatsApp Web, perfil, prévia e despacho do orçamento revisado também passaram. Nenhuma mensagem real foi enviada.

A verificação de tipos passou e a prévia de `dced8b6` abriu o Atendimento (HTTP 200). Sem sessão, a API da fila respondeu HTTP 401. A integração com a produção `99054bb` ainda apresenta 15 conflitos no ensaio. Os arquivos do Webmail anteriormente reconciliados permanecem equivalentes aos da produção. Falta reverificar os PRs #387 e #399 após integrar `app/page.tsx`.

## Próximos passos, propostas e indicadores do funil — itens 121–122, 126, 136–137 e 140

- **121–122, parcialmente validados.** O cartão mostra validade da proposta ou data da visita vinculada, quando registradas nas fontes operacionais. Demandas qualificadas exibem primeira oportunidade na conversa ou pedido adicional identificado após oportunidade anterior. Faltam prazo editável por oportunidade e distinção de cliente antigo sem oportunidade registrada.
- **126, parcialmente validado.** Proposta enviada ou aprovada sem vendedor cadastrado recebe alerta no cartão.
- **136–137, parcialmente validados.** O funil soma valores registrados por vendedor e etapa e lista propostas enviadas com vencimento de hoje até domingo, no calendário de Brasília. Os indicadores usam os registros visíveis após filtros e paginação.
- **140, parcialmente validado.** O quadro compara oportunidades e conversões em OS por serviço. Considera somente OS vinculadas à oportunidade. Falta visão consolidada além da página.

Passaram 918 testes locais. O cenário do CRM conferiu datas inválidas, vencimento no domingo e na segunda, responsável comercial distinto do atendente, pedidos adicionais, totais e vínculos. O conjunto inclui fixtures de autorização do CRM, WhatsApp Web e orçamento revisado. Nenhuma mensagem real foi enviada.

A verificação de tipos passou. A prévia de `d046cd9` abriu o Atendimento (HTTP 200). As APIs de CRM e Webmail retornaram HTTP 403 sem sessão. A visualização autenticada do funil continua pendente. O ensaio com a produção `99054bb` encontrou 17 arquivos em conflito, incluindo os novos conflitos no módulo CRM e em seu teste relacionados às alterações de produção. Os PRs #387 e #399 ainda precisam de reconferência conjunta após a integração.

## Funil reconciliado e conversão por origem — itens 127–129 e 139–140

- **127–128, parcialmente validados.** O estágio deriva da situação registrada no orçamento e da OS vinculada. O cartão explica a situação que determinou o estágio. Falta uma trilha de eventos datada para cada mudança automática.
- **129, parcialmente validado.** O indicador de retorno em atraso respeita a pausa da conversa até o prazo registrado e a solicitação de interrupção. A pausa é registrada pela equipe e não exige inferir intenção de texto.
- **139–140, parcialmente validados.** O relatório consolidado da produção foi integrado à branch com acesso administrativo. A conversão por origem usa o canal salvo na criação do orçamento CRM, com grupo explícito para registros antigos sem origem gravada. OS e venda com vínculos válidos contam uma vez por orçamento. A conversão por serviço segue disponível na página e no relatório consolidado.

Passaram 923 testes locais, incluindo autorização do relatório, origem congelada por orçamento, pausa, recusa, vínculos duplicados ou ambíguos, e os fixtures de WhatsApp Web, perfil e orçamento revisado. Nenhuma mensagem real foi enviada. A tela consolidada ainda precisa de homologação autenticada.

A prévia de `5ee8c52` abriu o Atendimento (HTTP 200). O relatório e o Webmail retornaram HTTP 403 sem sessão. O ensaio de merge com `99054bb` aponta 21 arquivos em conflito, pois o Git também sinaliza arquivos do CRM já combinados manualmente e modificados nesta branch. A integração completa, a homologação autenticada e a reconferência dos PRs #387 e #399 seguem pendentes.

## Registro de recusa e recuperação comercial — itens 132–134

- **132–133, parcialmente validados.** O funil registra a recusa de proposta em negociação com motivo de perda, comentário opcional do cliente, operador e horário. A ação usa a permissão de edição comercial e o acesso de escrita à conversa. O comentário é obrigatório ao selecionar Outro.
- **134, parcialmente validado.** O operador pode recuperar a proposta recusada mais recente em um novo rascunho vinculado à proposta anterior. O original é preservado e a repetição retorna o mesmo rascunho. Conversas com interrupção solicitada ou propostas convertidas não podem ser recuperadas. A equipe revisa escopo e valores no novo rascunho.

Passaram 924 testes locais, incluindo recusa, proteção contra duplicidade, confirmação da gravação pelo fluxo operacional e preservação da proposta anterior. Os fixtures de inbound, perfil e orçamento revisado passaram. Nenhuma mensagem real foi enviada. A homologação autenticada segue pendente.

A verificação de tipos passou. A prévia de `5c2ebaf` abriu o Atendimento (HTTP 200) e a API CRM exigiu autenticação (HTTP 403). O exercício autenticado de recusa e recuperação e a reconciliação final com produção seguem pendentes.


## Vincular resposta à proposta — itens 130 e 131

O funil confere a citação pelo ID da mensagem no provedor e pela versão do PDF da proposta vinculada ao cliente. Ao encontrar uma resposta para a versão vigente, mostra a indicação no cartão e retira o alerta de atraso. Na execução agendada, o sistema relê o ERP e a conversa antes de concluir a tarefa automática correspondente. A resposta mantém o estágio de negociação. A conclusão não altera tarefas manuais nem dispara mensagens.

O teste em `tests/chatdesk-crm.test.mjs` cobre resposta vinculada, mensagem avulsa, citação de outro assunto, versão anterior, envio com falha, vínculo a outra proposta, isolamento por empresa e repetição da execução. A verificação local também incluiu os fixtures de inbound e perfil e os testes de orçamento. A fonte privada foi conferida integralmente, com os 500 IDs em sequência e sem duplicatas.

Os itens 130 e 131 estão parcialmente validados. Falta homologar a conclusão pelo agendador em desenvolvimento com conta de teste e classificar manualmente uma resposta sem citação. A integração com a produção `99054bb` ainda apresenta 21 conflitos no ensaio. As verificações conjuntas dos PRs #387 e #399 continuam pendentes.

A prévia de `0a158157` ficou pronta. `/atendimento` respondeu HTTP 200. Sem sessão, a API de CRM respondeu HTTP 403, e o agendador sem autorização respondeu HTTP 401. Passaram 925 testes locais e a verificação de tipos. Nenhuma mensagem real foi enviada.

### Classificação manual dos itens 130 e 131

No cartão de uma proposta em negociação, “Classificar resposta” permite selecionar uma mensagem recebida recente e registrar “Sobre esta proposta” ou “Outro assunto”. O CRM valida a mensagem na conversa, a versão da proposta, o vínculo com o cliente e as permissões de edição comercial e da conversa. A gravação guarda o autor, a data e o vínculo com a mensagem. O agendador usa a classificação “Sobre esta proposta” para encerrar o lembrete automático ao processar a fila. “Outro assunto” mantém um lembrete pendente. Se a classificação for corrigida após a conclusão automática, o alerta volta a refletir o histórico atual, mas a tarefa concluída não é reaberta automaticamente.

A suíte local validou o fluxo de gravação e recarregamento, a negativa de acesso sem permissão comercial ou com outro responsável, revisão comercial desatualizada, isolamento por empresa, correção da classificação, repetição e encerramento da tarefa automática com dados fictícios. O teste da execução agendada com sessão e base de desenvolvimento continua pendente. Os itens permanecem parcialmente validados.

A prévia de `2c3b353` ficou pronta. O Atendimento respondeu HTTP 200, o CRM sem sessão respondeu HTTP 403 e o agendador sem autorização respondeu HTTP 401. Passaram 926 testes locais e a verificação de tipos. Nenhuma mensagem real foi enviada. O novo ensaio de integração com `99054bb` apontou 20 arquivos em conflito. O teste de CRM deixou de apresentar conflito textual no ensaio.


## Tipo de oportunidade e dados do atendimento no orçamento — itens 135 e 141

- **135.** A confirmação do rascunho aceita uma classificação explícita de venda avulsa ou contrato recorrente. O cartão preserva a classificação e o filtro permite separar as oportunidades na página atual. Registros antigos continuam sem classificação. O rascunho recuperado herda o tipo da oportunidade anterior. A classificação não cria contrato nem renova contrato.
- **141.** O rascunho conserva um resumo interno de local, ambiente, endereço, bairro, cidade, aparelho e capacidade quando esses dados podem ser extraídos da conversa a partir do pedido selecionado. O atendente vê o resumo antes de confirmar. Mudanças no resumo exigem nova conferência. O editor da Gestão exibe os dados registrados. O rascunho permanece sem itens e sem preço até revisão comercial. O resumo não integra o PDF enviado ao cliente.

O fixture verifica isolamento entre pedidos na mesma conversa, divergência entre o resumo apresentado e o reprocessado, perfil sem edição, confirmação da gravação, repetição da ação, tipo explícito, ausência de preço e capacidade digitada como 12000 BTUs. A lista privada foi lida integralmente e os 500 IDs foram conferidos sem lacunas. Os itens ficam parcialmente validados até a conferência da interface com sessão em desenvolvimento. A classificação de oportunidades legadas continua pendente.

A prévia de `73d747d` abriu o Atendimento e a entrada de Orçamentos (HTTP 200). O CRM sem sessão respondeu HTTP 403. Passaram 927 testes locais e a verificação de tipos, incluindo os fixtures de inbound, perfil, mensagens externas com deduplicação por provedor e isolamento por empresa, além do orçamento fictício de R$ 2.500 à vista ou 10 × R$ 277,50. Nenhuma mensagem real foi enviada. O ensaio contra `99054bb` ainda apresenta 20 arquivos em conflito. O histórico de vendas e a padronização de cadastros têm as adaptações `227c389` e `6f9f178`, e a conferência conjunta após integrar a produção continua pendente.

## Reconciliação da branch com a produção

Os 20 conflitos com a produção `99054bb` foram resolvidos na branch de desenvolvimento. A integração conserva a fila unificada, as contas e os fluxos do Webmail dos PRs #415 a #417, além da classificação de respostas, das tarefas internas e do rascunho comercial. O simulador de automações mostra os termos encontrados pela regra e mantém a biblioteca e os controles da produção.

O histórico de vendas do PR #387 mantém a tela e os estilos do PDV. A carteira de clientes reúne os filtros e a paginação da produção com os cartões móveis e a ficha da padronização do PR #399. A conferência visual autenticada desses fluxos continua pendente. A suíte local inclui WhatsApp Web, inbound, perfis, Webmail e orçamento revisado. O merge não muda o estado dos itens da lista e nenhuma mensagem real foi enviada.

Passaram 1.007 testes, a verificação de tipos e a compilação local. A primeira prévia do merge falhou por um fechamento duplicado no CSS do Webmail. A correção `4b65866` gerou uma prévia pronta no Vercel. Atendimento, Clientes e Vendas retornaram HTTP 200. Sem sessão, as APIs de CRM e Webmail retornaram HTTP 403. O ensaio de merge após a correção retornou sem conflitos contra `99054bb`. A prévia ainda precisa de homologação autenticada com dados fictícios.

## Rascunho comercial estruturado no Atendimento — itens 145–147

- **145, parcialmente validado.** A consulta comercial pode agrupar linhas por unidade, sala ou equipamento. Cada grupo exibe subtotal próprio e mantém a identificação da origem do preço, a unidade comercial e a quantidade real.
- **146, parcialmente validado.** Um serviço pode ser duplicado para outro aparelho. A nova linha conserva item, preço e regra de preço, recebe agrupamento de equipamento e permite ajustar a quantidade sem sobrescrever a linha original.
- **147, parcialmente validado.** Cada linha pode ser classificada como mão de obra, material ou deslocamento. A prévia combina as três categorias no mesmo rascunho, preserva subtotais por grupo e total geral.

O rascunho é local à tela e não cria orçamento, reserva estoque ou horário, nem envia mensagem. Produtos não podem usar a ação de duplicação destinada a serviços. Quantidades acima de três casas decimais ou fora do intervalo permitido são rejeitadas. Preço ausente permanece como “a confirmar”, sem inferência automática.

Os testes de unidade cobrem agrupamento, duplicação, ajuste de quantidade, combinação das três categorias, unidade comercial, preço pendente e entradas inválidas. A homologação autenticada da interface no desktop e no celular e a persistência desse rascunho em um orçamento formal continuam pendentes, portanto os três itens não foram classificados como concluídos.

Passaram 1.011 testes e a compilação de produção. A suíte incluiu os fixtures de perfil, inbound, mensagens enviadas fora do ProAR, deduplicação pelo ID do provedor, isolamento entre empresas e orçamento revisado de R$ 2.500 à vista ou 10 × R$ 277,50. Nenhuma mensagem real foi enviada.

A prévia de `c71ba63` ficou pronta no Vercel. O Atendimento respondeu HTTP 200. Sem sessão, a consulta comercial e o Webmail responderam HTTP 403. A interface estruturada ainda precisa de conferência autenticada com dados fictícios antes de qualquer promoção.

## Tabela contratual por unidade no Atendimento

- **142, parcialmente validado.** Em Ações no sistema, a cotação consulta unidades vinculadas pelo ID do cliente da conversa e certames vigentes da unidade selecionada. Um único contrato é selecionado automaticamente. Se houver vários, o operador escolhe. As linhas usam unidade comercial e preço registrados no certame. A rota exige leitura da conversa e permissões de clientes, comercial e licitações na empresa da sessão.
- **144, parcialmente validado.** A busca sinaliza resultados do catálogo que estão fora da tabela e bloqueia sua inclusão na cotação contratual. Preço ou unidade cadastral inválidos também bloqueiam inclusão. A consulta de tabela padrão continua disponível como opção separada.

Os testes com dados fictícios cobrem unidades distintas, associação a outro cliente, telefone ambíguo, vigência no calendário de Brasília, suspensão, preço contratado, registro inválido e item fora da tabela. Falta conferir a interface autenticada com dados de desenvolvimento e integrar a composição ao orçamento formal.

No commit `e484725`, 1.013 testes passaram e o build verificou os tipos. A prévia do Vercel ficou pronta. O Atendimento respondeu HTTP 200 e a consulta de unidades sem sessão retornou HTTP 403. A verificação usou dados fictícios e não enviou mensagens.

## Descontos na revisão do orçamento

- **149, parcialmente validado.** O editor da Gestão já registra descontos por item e no total em campos separados da quantidade. A ficha do Atendimento e o PDF da revisão agora exibem os descontos registrados, preservando quantidades, preços originais e totais gravados. Mudanças de desconto invalidam a revisão anterior no fluxo de envio. Falta homologar a edição e a consulta com sessão de teste.

O fixture exibiu quatro instalações em três linhas, preservou a Revisão 2 e manteve R$ 2.500 à vista e 10 × R$ 277,50. O teste confirmou o desconto no PDF gerado localmente e a atualização da assinatura da revisão. Os testes de envio usam transporte simulado.

## Escopo principal e serviços opcionais

- **151, parcialmente validado.** A edição do orçamento permite marcar serviços como opcionais. A ficha do Atendimento e o PDF separam esses serviços do escopo principal e do total. A gravação confere o total no servidor quando existem itens opcionais. Pedidos e ordens de serviço gerados pelos fluxos comerciais incluem apenas o escopo principal.
- O item 150 tem acompanhamento próprio na seção de alternativas abaixo.

Passaram 1.016 testes. O cenário de conversão validou a exclusão do opcional da OS e a rejeição de um total que o inclua. A Revisão 2 fictícia preservou R$ 2.500 à vista e 10 × R$ 277,50, com o opcional em seção separada no PDF. Segue pendente a homologação autenticada.

## Alternativas de orçamento

- **150, parcialmente validado.** A lista de orçamentos permite derivar uma proposta com ID e escopo próprios a partir de uma proposta salva. A alternativa inicia com uma cópia editável dos itens e passa por nova conferência de valores e condições. O servidor valida o cliente e o vínculo; a ficha do Atendimento e o PDF identificam a proposta de origem.

O fixture cobre preservação do escopo original e rejeição de vínculo com outro cliente ou proposta ausente. Falta homologar o fluxo autenticado na prévia.

## Comparar propostas no Atendimento

- **160, parcialmente validado.** A ficha permite escolher uma proposta anterior do mesmo cadastro e comparar com a proposta em foco. Mostra diferenças de escopo, referência, validade, descontos, total e pagamento. O histórico usa as mesmas permissões de consulta da ficha. Uma proposta substituída pode ser comparada sem reentrar na lista de envio ou download.

O fixture cobre proposta substituída, isolamento por cliente e preservação das dez parcelas de R$ 277,50 na Revisão 2. Falta homologação em sessão de teste.

## Empenho ou autorização junto ao aceite

- **157, parcialmente validado.** O aceite do orçamento oferece um campo opcional para o número de empenho ou autorização. O servidor exige edição comercial e valida o vínculo com a transição para aprovado. O número fica disponível na Gestão e na ficha comercial autorizada do Atendimento. O teste cobre gravação, permissão, tamanho, tentativa fora do aceite e tentativa de sobrescrever o registro aprovado. Falta homologação autenticada na prévia.

## Evidência de aceite no Atendimento

- **156, parcialmente validado.** A classificação do CRM permite confirmar aceite explícito a partir de uma mensagem recebida após o envio do PDF da revisão vigente. O servidor verifica versão, cliente, conversa, validade, alçada e permissão comercial, e registra o aceite junto à aprovação. O teste cobre confirmação, repetição, ausência de envio comprovado, citação de outra mensagem e contato com interrupção solicitada. Falta homologação autenticada.

## Consulta de horários dentro da conversa

- **161–162, parcialmente validados.** O painel OS e agenda consulta uma faixa no dia escolhido para um técnico ativo e usa a duração prevista para sugerir inícios em intervalos de 15 minutos. A consulta respeita a empresa da sessão e as permissões da agenda e da conversa. O teste cobre conflitos do técnico e do cliente, horários passados, duração, dados incompletos e ausência de gravação. Falta teste autenticado na prévia. Deslocamento, especialidades e recursos compartilhados ficam nos itens seguintes.

- **164, parcialmente validado.** A consulta de agenda do Atendimento filtra técnicos pelas competências confirmadas no cadastro. O servidor confere novamente a competência ao consultar horários. O fixture cobre técnicos inativos, homônimos, cadastros sem competência e tipos inválidos. VRF está disponível no cadastro de competências e no filtro. Falta homologação autenticada.

- **163, parcialmente validado.** O atendente pode informar o endereço da nova visita e uma estimativa de deslocamento. A consulta reserva essa margem antes e depois de visitas do técnico em endereços diferentes ou desconhecidos e mantém os conflitos do cliente sem margem adicional. O teste sintético cobre endereços iguais e diferentes, horários limítrofes e estimativas inválidas. Falta homologar a interface. A margem é informada pela equipe, sem cálculo automático de rota.

- **165, parcialmente validado.** A consulta de horários no Atendimento aceita um segundo técnico. O servidor cruza conflitos dos dois profissionais e do cliente, além da margem de deslocamento quando informada. O filtro de especialidade é conferido para ambos. O teste cobre disponibilidade simultânea e rejeição de equipe inválida. A consulta é indicativa. Falta homologação autenticada e gravação de uma equipe pela ação de agendamento do Atendimento.

- **169, parcialmente validado.** Em OS e agenda, o atendente pode selecionar duas janelas sem sobreposição da consulta e inseri-las com a data no rascunho editável. A oferta depende de permissão de escrita, contato elegível e consulta sem visitas incompletas. Falta homologação autenticada do compositor em desktop e celular.

## Visitas na ficha do cliente — 171, 179 e 180

- **171, parcialmente validado.** Ao mudar data ou hora pela Central, a mesma OS guarda o horário anterior e a ficha mostra os dois. Teste de reagendamento verifica a identidade da OS, a revisão e a preservação do horário anterior. Registros antigos sem esse histórico continuam mostrando o horário disponível.
- **179, parcialmente validado.** A ficha identifica a confirmação pelo WhatsApp do cliente vinculado à OS e exibe o horário de Brasília quando há ID da resposta e data válida. A identidade individual de quem usou um telefone compartilhado segue sem comprovação.
- **180, parcialmente validado.** A ficha destaca visitas do dia seguinte com confirmação pendente. O teste cobre virada do ano no horário de Brasília, visita confirmada e pedido de reagendamento. A visualização abrange as próximas três visitas do cliente. Pendentes a visão consolidada e a homologação autenticada.

### Coordenação com os demais chats em 11/12/2026

| Origem e escopo independente | Evidência e próxima verificação |
| --- | --- |
| TOTVS, Dynamics 365 e SendPulse/SendPlus no ProAR | Acompanhamento comum na issue #426. Os PRs #452 (distribuição e SLA) e #463 (monitoramento) constam como mesclados. Os PRs #449 (condições, obras e status) e #456 (Copilot) constam abertos. Conferir migração em banco de desenvolvimento e interação dos fluxos antes de integrar. Pix BTG tem homologação bancária própria. |
| Layout no ProAR | O histórico pede revisão de 27 pontos. Conferir telas e permissões em desktop e celular antes de atribuir conclusão a cada ponto. |
| Agenda/Neon | A referência do chat inclui a visão semanal para TV. Conferir projeto e branch do piloto antes de validar persistência e sincronização. A consulta pela conversa é tratada nos IDs do Atendimento. |
| Consumer/Colibri no ProFood | Escopo do Salgado D’Maria inclui pedidos, cozinha e iFood. A entrega pertence ao projeto ProFood. Ainda falta confirmar aqui o repositório e a branch do projeto e validar persistência do pedido até a cozinha. |

O desenvolvimento deste pacote ocorre em `polartechatendimentos-beep/ProAR`, branch `dev/500-melhorias-proar-20261206`. As referências externas acima não alteram a contagem dos IDs.

### Item 165 — agendamento com dois profissionais

Em Ações no sistema, o operador pode criar uma única OS com dois técnicos. A consulta, a revisão e a gravação conferem sobreposição dos dois profissionais, inclusive quando um deles atua como auxiliar em outra OS. A revisão apresenta seus nomes. O reagendamento preserva os auxiliares e os indicadores da agenda consideram os IDs de toda a equipe. Testes fictícios cobrem criação, alteração de horário, profissional repetido, conflito e horários contíguos. Continua parcialmente validado até homologação autenticada do fluxo com dois profissionais na prévia.

### Item 172 — motivo do reagendamento para a equipe

A Central pede o motivo e o apresenta na revisão. Ao gravar, a OS registra o horário anterior, o novo, a duração, a equipe e o motivo em seu histórico interno. O evento tem ID próprio da operação e fica fora do histórico público. Chamadas anteriores que não informam motivo continuam aceitas. O teste com dados fictícios cobre a preservação do histórico anterior, a revisão e a repetição da gravação. Parcialmente validado. Faltam aviso ativo dirigido aos técnicos e homologação autenticada.

- **176, parcialmente validado.** Na ficha da conversa, a próxima visita permite preparar uma mensagem editável para confirmar endereço, pessoa que receberá a equipe e instruções de entrada. Usa o endereço da OS quando informado, respeita o acesso de escrita e a recusa de contato. A confirmação pelo cliente e o registro estruturado da resposta continuam pendentes.

### Itens 177 e 178 — comunicação de deslocamento e atraso

A ficha da conversa mostra as visitas do dia cujo status registra técnico a caminho ou cujo horário passou e a equipe precisa verificar. O aviso de deslocamento depende do status registrado na OS. Para preparar o aviso de atraso, o atendente informa uma previsão de chegada. Ambos usam o compositor editável e a permissão existente, sem disparo ao abrir a ficha. Teste fictício cobre data em Brasília, unidade, outro cliente e OS iniciada ou cancelada. Parcialmente validados. Falta homologar edição e revisão dos rascunhos com operador autenticado.

### Itens 174 e 175 — visitas por endereço e pendências de material

- **174, parcialmente validado.** A ficha agrupa as visitas futuras do cliente com endereço e unidade coincidentes. Mostra as OS, datas e serviços para decisão do atendente. Faltam a reprogramação conjunta e a homologação autenticada.
- **175, parcialmente validado.** A ficha reúne as OS que a operação marcou como aguardando peça ou material. Os filtros de unidade e equipamento e a permissão de leitura de OS também se aplicam à lista. A checagem de recebimento no estoque e o bloqueio por peça específica seguem pendentes.
- Teste com dados fictícios verifica complemento do endereço, unidade, cliente, visita encerrada, data anterior e telefone ambíguo.

### Item 173 — espera pelo primeiro agendamento

A ficha lista OS abertas sem data nem hora, respeitando cliente, unidade, equipamento e leitura de OS. Em Ações no sistema, a equipe pode programar a primeira visita na própria OS, com revisão, permissões de agenda e verificação de conflitos. Teste fictício valida saída da espera, preservação do ID, repetição sem duplicação e zero disparos. Parcialmente validado. A fila exibe a prioridade da OS e ordena urgente, alta, normal e baixa. O teste também cobre registros antigos sem prioridade, apresentados como normais. As solicitações sem OS e a homologação autenticada ainda estão pendentes.

No item 173, o botão da própria OS em espera abre o formulário com a OS, a duração e os técnicos disponíveis para o perfil. A revisão de primeira visita verifica novamente a situação da OS e rejeita uma nova programação se outro atendente já a retirou da espera. O teste de rota usa somente dados fictícios e cobre repetição da confirmação e tentativa com nova revisão. A navegação com sessão de operador na prévia continua pendente.

**173 — entrada de pedido sem OS prévia.** Em Ações no sistema, após consultar o cliente, a equipe pode revisar o serviço, endereço e prioridade e abrir uma OS sem marcar horário nem atribuir técnico. A ficha passa a exibir essa OS na fila. Pedidos equivalentes do mesmo cliente, serviço e endereço em espera são rejeitados. A simulação percorreu revisão, gravação, repetição, primeira visita na mesma OS e recusa por perfil sem permissão, com zero envios. Continua parcialmente validado até homologação com sessão de operador e persistência em desenvolvimento.

**Coordenação fora da contagem (11/12).** A atualização da issue #426 aponta a consolidação #459 no commit 09c0c011, reunindo Field Service #457 e Copilot/Obras #456 sobre a base que inclui #452. A frente registra homologação autenticada e IA pendentes. Conferir a consolidação antes de integrar PRs sobrepostos. No chat Consumer/Colibri houve novo pedido de ajuste visual do ProFood. A consulta por ProFood na conta do repositório do ProAR não retornou projeto com esse nome. Falta identificar o repositório e a branch da frente para comparar a tela com a referência.

**227–228 e 240 — histórico de grupos, validação parcial.** A consulta administrativa usa a instância da empresa e aceita apenas os registros do grupo solicitado. Reutiliza a leitura de conteúdo das conversas individuais para apresentar legenda, nome de documento e tipo de anexo. Repetições do mesmo ID aparecem uma vez. O teste de grupo inclui documento enviado pela equipe, áudio recebido, outra conversa, segundos e milissegundos e conteúdo de visualização única. Nenhuma mensagem é enviada. Ainda faltam reprodução/download de mídia em grupos e homologação com conta de teste autenticada na prévia.

**Coordenação externa.** O chat Consumer/Colibri ampliou a referência do ProFood para Saipos e CRM de restaurantes. O chat de sequência TOTVS foi identificado no histórico de 11/12. Os pedidos permanecem nas respectivas frentes, com a reconciliação da issue #426 antes de portar funcionalidades sobrepostas.

**240 — abertura de anexos no grupo (parcialmente validado).** A tela administrativa permite solicitar foto, áudio, vídeo ou PDF de uma mensagem do grupo. A rota consulta a mensagem pela conexão da empresa, confirma grupo, ID, direção e tipo e só então solicita os bytes. A prévia reutiliza os controles de reprodução e download e o limite de 4 MB das conversas individuais. Os testes com dados fictícios cobrem mídia da equipe, divergência de grupo ou direção e mensagem de visualização única. Falta homologar a reprodução com uma sessão administrativa e uma instância de WhatsApp de desenvolvimento.

**Frentes externas.** O histórico de Correção de falhas ProAR registrou o filtro de licitações até 200 km de Mirassol e a ausência do edital de Monte Aprazível. Conferir a correção da frente antes de integrar mudanças do radar. Consumer/Colibri acrescentou CPLUG e Cardápio Web às referências. As duas frentes seguem fora da contagem do pacote.

**227–228 e 240 — anexos enviados em conversas individuais.** A Central oferece a abertura da mídia observada no WhatsApp Web e da mídia enviada pelo ProAR com ID confirmado pelo provedor. O servidor exige acesso à conversa, resolve a direção e o ID a partir do histórico da empresa e verifica a resposta do provedor. Notas, eventos e envios sem ID de provedor ficam fora da consulta. Teste fictício cobre envio observado, diferença entre ID local e remoto, mídia recebida e outra instância. Validação parcial até homologar com operador e conexão de desenvolvimento.

**Frente externa de prospecção.** O chat Automação de atendimento pediu uma aba de prospecção por segmento e raio, com e-mail e WhatsApp. Antes de portar código, identificar a branch dessa frente e conferir sobreposição com segmentação e consentimento do SendPulse. Sem novo ID na contagem das 500.

**231 e 240 — PDF local em conversa individual.** A seleção de mídia permite conferir o arquivo PDF em outra aba antes da ação explícita de envio. O servidor verifica o cabeçalho PDF e o limite de tamanho e usa o transporte de documentos. O teste da rota com provedor simulado cobre rejeição de conteúdo incompatível, nome e bytes transferidos, registro do ID e repetição sem nova transmissão. O envio de orçamento versionado mantém seu fluxo específico. Homologação visual autenticada e confirmação no provedor de desenvolvimento pendentes.

**231 e 240 — confirmação da versão do anexo (parcialmente validado).** A rota compara o conteúdo e o tipo MIME antes de confirmar uma repetição. O teste de envio simulado cobre dois PDFs de mesmo nome com bytes diferentes, repetição idêntica, revisão com nova solicitação e registro antigo sem assinatura do conteúdo. A nova revisão chega ao transporte somente quando tem solicitação própria. Pendente conferir o fluxo em prévia autenticada com operador e provedor de desenvolvimento.

**240 — conferência de vídeo antes do envio (parcialmente validado).** A conversa individual oferece reprodução local do MP4 com controles, duração quando disponível, descarte e aviso de incompatibilidade do navegador. O teste da rota verifica tipo, nome e bytes do vídeo entregue ao provedor simulado, registro no histórico e repetição sem nova transmissão. A reprodução no navegador local ficou bloqueada pela ausência do executável Chromium. Falta conferir o player em sessão autenticada no celular.

**Reconciliação com produção em 12/12.** A integração de 87b5dc5 (PR #478) sobre 14356ee traz 12 commits de produção. No conflito de app/page.tsx, a resolução mantém a guarda de orçamento substituído e as permissões de criar/excluir cadastros da branch e incorpora a restrição do piloto Pix BTG por empresa e papel de produção. Preserva a adaptação dos PRs #387 e #399. Os componentes de Webmail dos PRs #415–417 não tiveram conflito. Passaram 1.081 testes, incluindo Webmail, orçamento revisado e mensagens externas simuladas. Permanece pendente homologar com sessão e dados de desenvolvimento o conjunto integrado. Conferir novamente a ponta de produção antes da entrega.

**Coordenação das frentes externas.** A produção incorporada contém radar regional e Monte Aprazível (#473–478), correção da agenda rápida (#472), financeiro, RPA e Pix de teste (#467), verificação Meta e prioridades (#470), comunicação assistida, PMOC e pós-venda (#465, #468, #469). Usar esses commits como base ao conferir requisitos sobrepostos de TOTVS, SendPulse, Dynamics, Agenda e Layout. A integração não altera a contagem dos 500 nem o andamento próprio do ProFood.

**152–153 — orçamento revisado e confirmação de envio (validação parcial).** A reserva de envio verifica a identidade da proposta e da revisão ao receber a mesma chave. Um recibo de falha recebido durante o despacho prevalece sobre o aceite inicial, inclusive em nova consulta pela mesma chave. Antes de transmitir, a rota reconfere o cliente, nome no PDF e revisão. Onze testes locais de prévia e despacho passaram com dados fictícios, incluindo R$ 2.500 à vista ou 10 × R$ 277,50 (total de R$ 2.775), comparação do escopo, acesso de leitura, concorrência e falha antecipada sem segundo envio. A suíte completa passou em 1.083 testes. Pendente homologação do fluxo com operador na prévia e transporte de desenvolvimento.

**227–228 — mensagens de dispositivos vinculados e conversas de grupo.** O processamento de entrada, saída e recibos reconhece o telefone de uma conversa direta com sufixo de dispositivo. Quando o identificador principal é de grupo ou transmissão, um telefone alternativo não redireciona o evento para a ficha individual. Telefones conflitantes são descartados. Os testes usam duas instâncias fictícias, mensagens de ambas as direções, recibos e grupo. Suíte com 1.084 testes aprovados, incluindo repetição por ID e isolamento por empresa. Validação parcial até observar o histórico na Central autenticada com uma instância de desenvolvimento.

**30, 32 e 240 — identificação e busca de anexos sem legenda (parcialmente validado).** A fila, a conversa e as citações mostram o tipo de anexo disponível e o nome de documento quando informado. A busca considera esse texto e mantém as legendas originais. Com dados fictícios, o teste de chatdesk-text-search confere PDF, áudio, busca sem acento e conteúdo desconhecido. A alteração é de apresentação e consulta, sem gravação no histórico ou envio pelo WhatsApp. Falta conferir os três pontos da interface com uma conversa fictícia autenticada.

**30, 32 e 240 — consulta ao histórico de grupos (parcialmente validado).** Na consulta administrativa da empresa, é possível buscar participante, legenda e nome de arquivo e combinar a busca com foto, áudio, vídeo ou documento nas até 50 mensagens carregadas. A troca de grupo cancela a leitura anterior. Um ensaio do componente com grupos fictícios A e B entregou a resposta A após B e confirmou a permanência de B. O teste em chatdesk-text-search cobre busca sem acento e filtros combinados. A suíte passou em 1.086 testes. Falta homologar em sessão administrativa na prévia com conexão de desenvolvimento.

**229 e 240 — histórico anterior dos grupos (validação parcial).** O administrador pode carregar a página anterior do grupo pela conexão da empresa. O histórico acumulado mantém a ordem cronológica, elimina IDs repetidos entre páginas e conserva os filtros. Erro ao buscar uma página adicional preserva o conteúdo já carregado e permite repetir a consulta. O teste em chatdesk-text-search cobre sobreposição, repetição da página e página vazia. A suíte completa passou em 1.087 testes. Falta homologar a navegação com um grupo de desenvolvimento com mais de 50 mensagens.

**229 e 240 — recuperação da consulta de grupos (parcialmente validado).** Uma falha transitória ao atualizar o mesmo grupo conserva as mensagens e o acesso à próxima página. Trocar de grupo limpa o histórico anterior. Uma resposta de acesso recusado ou conexão indisponível remove os dados apresentados. O ensaio do componente simulou atualização com HTTP 502 seguida de 403. O teste chatdesk-group-route exercitou a rota GET com dois administradores de empresas fictícias, o mesmo grupo e ID, duas páginas, um registro de outro grupo, perfil sem administração e página inválida. A suíte passou em 1.088 testes. Pendente a sessão administrativa na prévia com WhatsApp de desenvolvimento.

**227–228 e 240 — abertura de anexos de dispositivo vinculado (validação parcial).** A leitura individual de mídia usa a mesma identificação de telefone do recebimento. O teste chatdesk-received-media confere um PDF fictício em ambas as direções com sufixo de dispositivo e identificador alternativo, e recusa telefone conflitante, outro ID, direção divergente e grupo apresentado como conversa direta. Abertura na prévia autenticada com provedor de desenvolvimento continua pendente.

**Integração com produção 5ce8f10.** Na Central, a resolução preserva os convites de transferência e inclui Prospecção IA. Na Gestão, o catálogo de produtos e serviços conserva os filtros de acesso, as permissões de cadastro e a proteção de revisão substituída. A suíte integrada passou em 1.148 testes. Prospecção, consentimento para campanhas, gestão financeira V31–V50 e alertas de licitação vieram de produção e não aumentam o total do pacote.

**240 — download de documentos da conversa e do grupo (validação parcial).** A Central conserva o nome do documento ao baixar, inclusive com acentos. Usa a extensão do formato conferido e um nome genérico quando falta o nome original. O teste chatdesk-attachment-route executou a rota GET com duas empresas fictícias, o mesmo ID e arquivos distintos, e conferiu os nomes e os bytes em conversas individuais e de grupo. Perfil sem acesso à conversa e perfil sem administração de grupo foram recusados antes da leitura da mídia. A suíte passou em 1.150 testes e a checagem de tipos passou. Pendente baixar no navegador com sessão de desenvolvimento. A ponta de produção consultada foi 7fcd416; reconferir antes da entrega conjunta.

**24 — busca por telefone na fila e no histórico pesquisável (parcialmente validado).** O filtro compartilhado reconhece telefone nacional brasileiro com DDD e prefixos +55 e 0055. Para a busca pelo número local completo, o cartão mostra o telefone encontrado para distinguir contatos de DDDs diferentes. O teste chatdesk-text-search compara dois DDDs com o mesmo número local, cadastro nacional, número internacional português e pontuação. A suíte integrada passou em 1.151 testes e a verificação de tipos passou. Falta conferir seleção do cartão em sessão de desenvolvimento.

**Coordenação externa em 12/12, conforme os chats de origem.** TOTVS informou publicação de 3e0c526 e mantém operações bancárias reais desativadas. Prospecção IA relatou Kanban, tarefas e histórico no PR #493; conferir homologação nesse PR antes de reaproveitar. Dynamics comercial apontou dependência de migração; conferir a situação na frente própria antes de integrar. ProFood informou entrega V16 de delivery com validação autenticada, GPS e pagamentos pendentes; o projeto continua separado. Nenhuma dessas entregas altera a numeração dos 500.

**21–23 — localizar mensagem antiga no histórico da fila (parcialmente validados).** A busca percorre até quatro páginas de 25 conversas em cada consulta e para na primeira página com resultados visíveis. Enter consulta o histórico quando a fila está sem resultados; o canal exclusivo de e-mail omite esse controle de WhatsApp. O teste chatdesk-history-search usa 107 conversas fictícias, encontra a mensagem anterior ao resumo, exclui nota interna, outro setor e outra empresa, e retoma do registro 100 até uma correspondência no último lote. Suíte completa com 1.152 testes aprovados e tipos verificados. Falta validar a seleção e o destaque da mensagem em sessão autenticada na prévia.

**23, 33–34 — destaque na fila e em documentos (parcialmente validados).** O cartão da fila destaca todas as ocorrências visíveis no trecho encontrado. A conversa usa o mesmo destaque para o conteúdo e para cada ocorrência no nome de arquivo. O teste chatdesk-highlight renderiza o componente React com nome de PDF fictício, ocorrência repetida, emoji, acentos decompostos e caracteres especiais. A suíte passou em 1.153 testes e a checagem de tipos passou. Falta a conferência visual autenticada em celular e computador.

**Frentes externas identificadas em 12/12.** O chat de CRM omnichannel pede revitalização restrita ao Atendimento. O chat de correções registrou perda aparente de contas do Webmail após configuração repetida. Antes da entrega conjunta, conferir os commits dessas frentes e a persistência com conta fictícia ao recarregar e trocar de usuário. O relato não confirma a causa nem constitui item entregue do pacote.

**37 e 40 — acesso às buscas salvas e filtros da fila.** A Central reúne setor, situação, visualização, filtros de mensagens e buscas salvas em Opções da fila. Os filtros ativos e a ação de limpar continuam visíveis. No canal de e-mail ficam disponíveis as buscas salvas. A supervisão do WhatsApp inicia recolhida e mantém o contador no título para administradores. O ensaio de renderização verificou três combinações de canal e perfil com dados fictícios. A suíte passou em 1.153 testes e a verificação de tipos passou. A interação completa em celular e desktop segue pendente; o executável local do Chromium estava indisponível. Alteração alinhada com os chats de Layout e SendPlus para reduzir campos aparentes, sem acrescentar IDs ao pacote.

**40 — filtros visíveis e contagem por canal (validação parcial do fluxo omnichannel).** Os contadores de Todos, WhatsApp e E-mail usam a mesma busca dos resultados. O indicador de Todos respeita filtros exclusivos de WhatsApp. A fila de e-mail apresenta busca por remetente, assunto ou conta e permite limpar o termo preservando os filtros do WhatsApp. O teste chatdesk-inbox compara quantidade e linhas nos três canais, com e sem filtro exclusivo, usando duas mensagens fictícias. A suíte passou em 1.154 testes e a checagem de tipos passou. Pendente interação com usuário autenticado na prévia. A configuração e a persistência de contas do Webmail são verificações separadas.

**Webmail — persistência das contas (frente externa, sem novo ID).** Reaproveitados os seis arquivos da correção da branch fix/webmail-contas-persistentes-20261212 até fb5aeb02. Na Central, o contador de contas aguarda a primeira consulta confirmada e a ação de abrir o e-mail funciona mesmo quando a quantidade é desconhecida. A suíte passou em 1.156 testes e a checagem de tipos passou. Com dados fictícios, o teste do cofre verificou migração, nova sessão, falha temporária de armazenamento, tentativa concorrente e isolamento por operador e empresa. Pendente validar o fluxo autenticado em prévia com conta de teste. A incorporação nesta branch não confirma publicação da correção externa.

**23, 33–34 e 40 — busca de e-mail na fila da Central (validação parcial).** A fila destaca o termo no remetente, assunto e conta usando a mesma comparação por acentos da conversa. O teste de inbox confirma que uma frase dividida entre remetente e assunto não produz um resultado sem trecho correspondente. Pendente conferir o destaque com sessão autenticada nos dois temas.

**WhatsApp Web e itens 152–153.** O teste de inbound executa a rota com duas empresas fictícias, mesmo telefone e mesmo ID do provedor, duas notificações por empresa. Cada histórico conserva apenas sua própria saída, com autor WhatsApp Web. A rota rejeitou a instância divergente. Os cinco arquivos de teste de inbox, busca, perfil, inbound e orçamento somaram 42 testes aprovados. O orçamento preservou escopo, revisão e opções de R$ 2.500 à vista ou dez parcelas de R$ 277,50, total de R$ 2.775. A simulação não usou contas de clientes. Pendente homologação autenticada da interface.

**Coordenação externa.** O chat de consultoria da OS solicitou seleção de produtos sob demanda e check-in/check-out no início da tela do técnico. A frente TOTVS pediu análise de referências de mobilidade e gestão de ativos. Conferir implementações e branches nas respectivas frentes antes de reutilizar. Esses pedidos não alteram a contagem do pacote.

**233 — revisão do lote de fotos (parcialmente validado).** É possível acrescentar fotos em várias seleções, ampliar cada imagem antes do envio ou substituir explicitamente o lote. A inclusão conserva a ordem revisada e as chaves das fotos já selecionadas. Arquivo incompatível ou seleção acima de dez fotos preserva o lote anterior. O teste chatdesk-append-photos cobre esses casos com arquivos fictícios. Em 13/12, 43 testes direcionados passaram, incluindo histórico com e sem legenda, inbound, perfil, saída observada do WhatsApp Web e orçamento revisado. Pendente interação em sessão autenticada com o seletor de arquivos no celular. Fluxo disponível ao operador com escrita e conversa habilitada para envio.

**233–234 — retomada do envio de anexos em lote (validação parcial).** O compositor mantém a lista nominal dos arquivos aceitos enquanto a seleção estiver aberta. Se o transporte lançar uma exceção, identifica o arquivo sem confirmação e preserva os pendentes na ordem revisada. O teste com três fotos interrompe o segundo envio e retoma com a mesma chave, sem reenviar a primeira. Passaram 44 testes direcionados de mídia, inbox, busca, inbound, perfil e orçamento. Pendente conferir a interação autenticada em celular. Aceite pelo provedor não comprova entrega ao destinatário.

**Frentes externas em 13/12.** TOTVS: o CI 49063020222 terminou com sucesso na revisão 17bfe5ea da branch feat/automation-dre-templates-v51. A frente ainda relata conflito na OS e pendências de migração e sincronização offline. Conferir a revisão final depois da resolução. CRM: o PR #525 está aberto na branch feat/crm-release-calendario-preferencias. A frente de análise das falhas pede diagnóstico e correção das anotações desse PR. A frente Automação de Ordem de Serviço solicitou 100 melhorias próprias; confirmar sua lista e branch antes de integrar sobreposições com o Mobile. Produção consultada em 1adbdef2; reconciliação final segue pendente.

**233 e 238 — seleção de anexos antes da substituição do lote.** A Central identifica o arquivo vazio, incompatível ou grande demais e conserva a seleção anterior. Fotos JPG e PNG acima do limite podem entrar para redução local antes do envio. O ensaio cobre os oito tipos aceitos, PDF de exatamente 4.000.000 bytes e de um byte acima, foto grande e tentativa de acrescentar foto vazia. Passaram 45 testes direcionados (seleção, envio simulado, WhatsApp Web, perfil, inbound, busca e orçamento). Pendente verificar os seletores nativos no celular autenticado.

**Reconferência de origem em 13/12.** Os merges #415 (7d339479), #416 (d7f1700c) e #417 (fe1f626e) são ancestrais da revisão de desenvolvimento a5389e93. Isso comprova o histórico Git; a homologação dos fluxos permanece necessária. #387 e #399 continuam abertos nas revisões a0c8e623 e 720c8af2. Confrontar as adaptações registradas do PDV e de cadastros com essas revisões na entrega conjunta.

**238 — revisão da redução de fotos.** O operador pode comparar os tamanhos e restaurar a foto original na mesma posição do lote antes de enviar. A cópia reduzida recebe outra chave de envio. Restaurar a original recupera seu arquivo e chave; o limite continua aplicado ao arquivo escolhido. Em 13/12 passaram 46 testes direcionados. Com decodificação e canvas simulados, uma foto fictícia de 3.200 × 2.400 foi dimensionada para 1.600 × 1.200 e a referência original permaneceu disponível. Pendente testar redução nativa e restauração no celular com sessão de prévia.

**66 e 72 — frequência do defeito e código de erro na ficha (parcialmente validados).** A triagem reconhece relatos explícitos de defeito contínuo ou intermitente e conserva a grafia dos códigos alfanuméricos reconhecidos. O teste usa e04-A, corrige para E-07 e verifica que um número de orçamento, uma negativa e uma referência à manutenção contínua não substituem a frequência ou o código informado. A ficha exibe ambos os dados junto ao relato para conferência pelo atendente. Passaram 47 testes direcionados. Falta homologar a conversa autenticada e ampliar a cobertura para outros formatos de código.

**65 — funcionamento informado na triagem (parcialmente validado).** A ficha identifica o relato explícito de aparelho que não liga ou que liga sem refrigerar. Uma correção posterior atualiza a classificação; uma queixa isolada de falta de refrigeração não estabelece se o equipamento liga. O teste cobre a atualização, pergunta e menção a telefone. Passaram 48 testes direcionados, incluindo inbound, perfil e orçamento revisado. Falta homologar a ficha em sessão autenticada e verificar conversas sobre vários aparelhos.

**64 — quantidade de aparelhos na solicitação (parcialmente validado).** A ficha da triagem apresenta a quantidade explícita informada pelo cliente e aceita correção posterior. O teste `tests/chatdesk-intake-fault.test.mjs` cobre quantidade por extenso, BTUs, parcelas, grupos com quantidades distintas, negação e correção. Os 49 testes direcionados passaram com dados simulados. Pendente conferir a ficha em conversa autenticada na prévia.

**68 e 73 — início do sintoma e relato de vazamento (parcialmente validados).** O campo de início já existia. A triagem agora preserva o início informado quando o cliente menciona a espera por um orçamento e aceita correção explícita do início do defeito. A ficha distingue a água relatada da suspeita de vazamento de fluido. A ocorrência de fluido não confirma diagnóstico. O teste em `tests/chatdesk-intake-fault.test.mjs` cobre datas, negativa e atualização. Passaram 61 testes locais de Atendimento e WhatsApp com dados fictícios, incluindo a mesma saída externa repetida por empresa. Pendentes conferência autenticada da ficha e homologação de relatos ambíguos com um atendente.

**Recebimento do WhatsApp Web — perda em lotes grandes.** Na análise do relato da frente Automação de atendimento, foi identificada uma condição reproduzível: o processamento descartava os registros após o 50º elemento do evento, inclusive recibos. O ajuste percorre o lote recebido dentro do limite de tamanho do webhook, mantendo verificações de empresa, direção e identidade. O teste de regressão utiliza 64 registros fictícios, verifica as mensagens 62 e 63 e o último recibo. O cenário de saída externa repetida por empresa segue coberto. A causa do incidente específico no celular e a notificação em segundo plano continuam pendentes de correlação com evento e horário do provedor. Sem alteração da contagem dos 500.

**70 — etiqueta inacessível (parcialmente validado).** O cliente pode responder “Etiqueta inacessível” à solicitação de foto. A ficha registra o impedimento, preserva o sintoma e o fluxo encaminha para atendimento humano. Passaram 63 testes locais. O teste simulado confirma encaminhamento e ausência de modelo presumido. Pendente verificar a ficha em sessão autenticada.

**Reconciliação em 13/12.** Os commits de merge de #415, #416 e #417 são ancestrais tanto de `production` em `2b4b615` como da branch do pacote em `a4b8055`. Pendente conferir comportamento atual dos recursos da Central após alterações posteriores. #387 e #399 têm destino `production` e não registram merge no GitHub. A equivalência funcional de eventuais implementações paralelas continua em aberto.

**75, 76 e 78 — acesso à unidade e foto do ambiente (parcialmente validados).** As respostas rápidas padrão incluem perguntas sobre autorização, horário e foto geral com o equipamento fechado. A ficha reconhece declarações explícitas sobre autorização, dispensa e horários de acesso. O teste de UBS fictícia preserva o horário informado após uma sugestão de agendamento e aceita a dispensa posterior da autorização. Pendentes o teste autenticado de ponta a ponta, a conferência em empresas com respostas personalizadas e o recebimento da foto na prévia.

**75–76 — correção do local de visita (17/12).** O horário informado sobre a UBS deixa de substituir o nome da unidade. Ao trocar um local previamente identificado, a ficha descarta autorização e horário do local anterior. O teste em `tests/chatdesk-intake-fault.test.mjs` acompanha a correção de UBS Central para UBS Norte. A validação autenticada continua pendente.

**Coordenação de 17/12, fora dos 500.** O PR #546 da gravação de notificações foi integrado em 13/12. O relato posterior de falha ao salvar exige teste autenticado de inscrição e persistência no celular. TOTVS #495 (branch `feat/automation-dre-templates-v51`) e Dynamics #464 (`feat/dynamics-commercial-insights`) seguem abertos no ProAR, assim como #399 e #387. Conferir CI e homologação nas branches de origem antes de reaproveitar. Para SendPulse/SendPlus, a issue #426 concentra as sobreposições. Layout aguarda conferência visual da lista de conversas. Agenda/Neon depende da identificação do piloto. No ProFood, o histórico relata cardápio V15 e validações pendentes de pagamento, checkout e acesso autenticado. O histórico consultado não identificou a branch autorizada do ProFood.

**74 e 77 — retorno de serviço e prioridade técnica.** A ficha conserva a descrição explícita de um retorno de serviço e aceita retratação. A classificação de urgência existente passou a reconhecer também “fumegando” e “odor de queimado”. Testes com conversas fictícias verificam a ficha e o encaminhamento para a equipe. Os itens seguem parcialmente validados até conferir o fluxo em sessão autenticada. O teste pendente dos itens 75–76, com troca da UBS Central para UBS Norte, passou em 17/12.

**Reconciliação funcional dos PRs #387 e #399 em 17/12.** Na base `79cb0c6`, o histórico abre pelo PDV com filtros, ações e totais da seleção. A contagem antiga também aceitava palavras como “reprovado” e “pronto para faturar”. O ajuste usa o estado concluído e combina termos de busca com acentos, mantendo a seleção por situação. O teste `tests/pdv-sale-history.test.mjs` usa vendas fictícias e comprova resultados e contagem. Para #399, a branch importa o CSS de cadastro, abre a ficha em leitura e condiciona a gravação a `canEditData`. A produção `8b7d5d3` difere nesses componentes. Ainda faltam comparação visual em duas larguras e sessão autenticada com e sem edição antes da integração. Nenhum novo ID foi atribuído aos PRs.

**81 — Respostas rápidas por serviço (17/12).** A configuração da empresa permite classificar modelos por serviço. O compositor agrupa os modelos do setor permitido, inclusive no seletor de trechos, e a busca aceita o nome do serviço. Modelos anteriores aparecem em Geral. O teste `tests/chatdesk-quick-reply-service.test.mjs` cobre compatibilidade, agrupamento e validação do campo. Pendente abrir a configuração com administrador fictício, salvar e inserir no rascunho com atendente da mesma empresa na prévia.

**61–63 — Triagem guiada no compositor (17/12).** O item 61 oferece cinco serviços na conversa selecionada. O item 62 usa um roteiro próprio por serviço e insere a próxima pergunta no rascunho. O item 63 mostra os valores registrados na ficha da conversa e pula perguntas já respondidas. A escolha é local à conversa aberta. O botão respeita escrita, ocupação e recusa do contato. Testes fictícios em `tests/chatdesk-guided-intake.test.mjs` cobrem os cinco roteiros, valores negativos, ficha completa e troca de ficha. Falta validar a interação autenticada em desktop e celular, inclusive com perfil de leitura. Os três itens permanecem parcialmente validados.

**67 e 80 — Atendimento, 17/12.** Para dois ou mais aparelhos, o roteiro permite perguntar pelo ambiente de cada um. Na aba Nota interna, o atendente pode inserir os dados registrados e as pendências da triagem, editar o texto e salvar pelo comando de nota existente. O teste `tests/chatdesk-intake-handoff.test.mjs` verifica a quantidade, a preservação do código de erro, a negativa para perfil de leitura e a gravação interna com autoria. Pendentes a interação autenticada e a inspeção em celular. A pergunta do item 67 não cadastra automaticamente a relação equipamento/ambiente.

**Coordenação externa em 17/12, fora da contagem.** GitHub de ProAR registra #611 (OS da conversa) e #617 (variáveis de respostas rápidas) incorporados em production. #612 (etiquetas e atalhos) e #614 (WhatsApp LID) estavam abertos contra production. Antes da entrega, comparar os componentes e a deduplicação com essas revisões e repetir os fluxos com fixtures. Esses PRs não atribuem novos IDs ao pacote.

**242 e 252–254 · Registro de reclamação, 18/12.** A Nota interna permite separar o defeito anterior do sintoma atual (242), classificar o ocorrido entre quatro categorias (252), conferir o resumo para a supervisão (253) e registrar a solução oferecida com resposta pendente, aceita ou recusada (254). O registro persiste com autor e data no histórico da empresa. O POST usa a empresa da sessão e passa pela permissão de escrita no setor. O comando de reclamação não aciona o envio ao provedor. Testes em `tests/chatdesk-complaint.test.mjs` cobrem conteúdo da nota, repetição do pedido, leitura sem escrita, categorias e aceite condicionado à solução. Falta validar o formulário com usuários autenticados em computador e celular e consultar a nota após reabrir a conversa.

**244–246 · Acompanhamento do retorno, 18/12.** No registro interno de reclamação a equipe informa de quem ou do que depende o retorno (244), preserva o protocolo alfanumérico do fabricante (245) e informa uma data de atualização mesmo antes de oferecer solução (246). A nota mostra o dia no formato brasileiro, sem conversão de fuso. O teste `tests/chatdesk-complaint.test.mjs` passa pelo comando de gravação para as três dependências, inclusive com protocolo iniciado por zero, e verifica datas impossíveis e dados inválidos. Pendentes gravação e reabertura na prévia autenticada em desktop e celular. Lembrete de vencimento (247) continua pendente.

**247 · Lembrete interno de atualização.** A fila exibe o compromisso aberto mais próximo desde a véspera (calendário de São Paulo), no dia e após o vencimento. Cada nota pode ser baixada separadamente com autoria e controle de escrita. O teste em `tests/chatdesk-complaint.test.mjs` verifica virada do dia, dois compromissos simultâneos, permissão e repetição da baixa. Falta conferir a fila autenticada, a baixa e a reabertura em desktop e celular. O lembrete é visual na fila de Atendimento.

**250, 251 e 258 · Encerramento de reclamação, 18/12.** A equipe pode registrar o custo opcional de retrabalho em centavos (250) e a causa apurada após a conclusão técnica (251). Uma nota vinculada à ocorrência guarda esses dados, autor, data e minutos transcorridos desde a abertura (258). O servidor exige escrita no setor e impede dois encerramentos da mesma ocorrência. Um custo ausente permanece desconhecido. O teste `tests/chatdesk-complaint.test.mjs` cobre 195 minutos entre abertura e resolução, custo, ausência de custo, valores inválidos, permissão e repetição. Pendente validar o fluxo autenticado em duas larguras e reabrir a conversa para conferir a nota. O compromisso de atualização ao cliente continua com baixa própria.

**248 · Aviso de peça recebida, 18/12.** Em reclamações dependentes de peça, a equipe registra a chegada na nota de origem. A fila dos setores autorizados exibe aviso até a ciência da equipe, com autoria e vínculo à ocorrência. O teste `tests/chatdesk-complaint.test.mjs` verifica dois avisos simultâneos, baixa independente, repetição do pedido, perfil sem escrita, ausência de vínculo e notas exclusivamente internas. Pendente a conferência autenticada entre dois operadores e em celular. O aviso é interno à fila do Atendimento.

**264, 268 e 279 · Supervisão da fila, 18/12.** Na área administrativa Qualidade do atendimento, o indicador 264 usa as conversas atualmente sem resposta, seleciona os 10% com maior espera (arredondamento para cima) e mostra tempos individuais e média em minutos. O 268 conta cada conversa com transferência registrada uma vez. Nos dois indicadores, o 279 permite abrir as conversas que compõem o número. A base é a fila autorizada já carregada. O teste `tests/chatdesk-supervision.test.mjs` cobre fila vazia, exclusões, arredondamento e transferências repetidas. Pendentes a conferência autenticada, a ampliação do detalhamento aos demais indicadores e a apuração de esperas históricas concluídas. O levantamento de PRs identificou #618 (carteira de prospecção) e #619 (mapas de prospecção), fora da contagem; conferir integração com a frente SendPulse antes da entrega.

**269 · Retornos prometidos.** A supervisão mostra as baixas de reclamações até a data prometida, após o prazo e em aberto por conversa autorizada. A projeção da fila leva somente as contagens. O teste de reclamações exercita a baixa pela equipe, repetição do evento e virada do dia em São Paulo. Parcialmente validado. A baixa interna comprova o registro pela equipe; o vínculo com o envio ao cliente, os demais tipos de promessa e a conferência autenticada em prévia ficam pendentes.

**280 · Fechamento do dia (18/12).** A supervisão reúne por conversa autorizada os retornos de reclamação, tarefas com prazo até hoje em São Paulo, peças recebidas sem ciência e respostas aguardando atribuição. Permite abrir cada conversa para decidir. O teste em `tests/chatdesk-supervision.test.mjs` verifica múltiplos motivos, tarefas concluídas, fila vazia e o limite do dia. Parcialmente validado. A conferência visual com supervisor autenticado e fila paginada permanece pendente.

**275 · Amostra diária para revisão de qualidade, 18/12.** O supervisor pode abrir até cinco conversas da fila autorizada com uma resposta humana após a última entrada. O sorteio determinístico usa empresa, telefone e data de São Paulo. Teste de regressão cobre limite, reordenação e entradas sem resposta válida. Parcialmente validado. Pendente homologação com sessão de supervisor e paginação completa.

**Coordenação externa · Dynamics, 18/12.** O chat Dynamics solicitou auditoria de V81 a V160, reconciliação do PR #464 e homologação antes de produção, com autorização separada para migrações. PR aberto em ProAR, origem `feat/dynamics-commercial-insights` em `e6b7968`, com alterações em CRM, metas, renovação contratual, formulário de OS e migração de metas comerciais. Conferir o formulário com TOTVS e Claude e as regras de CRM com SendPulse. Validar migração em ambiente autorizado antes de incluir qualquer dependência. #387 e #399 permanecem abertos nas revisões já auditadas; permanecem as pendências visuais de 17/12. Sem alteração na contagem do pacote por esses PRs.

**263 e 265 · Espera entre mensagens e picos semanais.** A supervisão calcula a média ponderada das sequências respondidas, a partir da primeira entrada ainda sem resposta humana. Mensagens consecutivas mantêm o início da espera. Os picos por dia usam o histórico disponível em São Paulo e mostram empates. O resumo da fila projeta contadores por conversa, sem texto adicional. Teste com projeção real cobre evento fora de ordem, resposta automática, falha de envio, sequência aberta, meia-noite e empate. Parcialmente validado. Pendentes homologação com supervisor e medição de desempenho com filas grandes.

**279, 263 e 265 · Conferência de origem dos indicadores.** O supervisor pode selecionar a espera média ou cada faixa de pico, inclusive horários empatados, ver a contribuição individual e abrir a conversa. O detalhamento usa a mesma fila e projeção do indicador e mostra mais 20 resultados por acionamento. Regressão com duas faixas empatadas verifica a composição e exclui resumos antigos sem contagem. Em medição local da função de apuração com 500 conversas e 100.000 mensagens simuladas, 50.000 sequências foram contabilizadas em 122 ms. A medição exclui banco, rede e renderização. Pendentes homologação autenticada, paginação da fila no servidor e demais indicadores do 279. Classificação mantida.

**270 · Assuntos com maior taxa de reabertura.** O comando de mudança de etapa e a retomada pelo atendente registram a transição efetiva. A supervisão usa o serviço do encerramento como assunto, ordena por proporção, informa numerador e denominador e abre as conversas da fila autorizada. Registros antigos sem transição estruturada ficam fora da taxa. Teste com encerramento repetido, troca de serviço e retomada por atribuição. Parcialmente validado. Pendentes verificação de reaberturas por integrações e conferência autenticada.

**272 e 273 · Resultados comerciais.** O funil e a validação do comando de perda usam a mesma lista, que inclui preço, prazo e falta de retorno. O relatório consolidado administrativo agrega motivos registrados nas propostas recusadas/rejeitadas, excluindo conversões, vínculos ambíguos e propostas já reabertas. Motivo ausente tem categoria própria. O 273 reaproveita o relatório existente por origem gravada no orçamento. Testes em `tests/chatdesk-crm-report.test.mjs` verificam motivos, origem desconhecida, vínculos e contagem única de OS e venda. Ambos parcialmente validados. Pendentes operação autenticada do funil e conferência visual com administrador na prévia.

**274 · Versões enviadas após o primeiro envio.** O funil conta orçamentos da seleção com mais de uma versão de documento aceita pelo provedor e permite abrir cada orçamento. Reenvios da mesma versão, falhas e rascunhos ficam fora da contagem. A evidência comprova mudança de versão enviada. O motivo da alteração e as correções ainda sem reenvio seguem pendentes, assim como a conferência autenticada. Teste de integração com orçamento CRM fictício e duas empresas em `tests/chatdesk-crm-sent-versions.test.mjs`. Parcialmente validado.

**271 · Intervalo entre aceite e visita.** A conversão de um orçamento com aceite vinculado à versão copia o instante da mensagem de aceite para a OS. Após a marcação de data e hora, o funil mostra os dias corridos até a visita pela data local de São Paulo. O indicador exige vínculo único com OS do cliente e ignora cancelamentos. Teste cobre fuso, datas invertidas, falta de evidência, horário inválido e ambiguidade. Parcialmente validado. Pendente homologação autenticada da conversão seguida de agendamento e apuração do instante em que a reserva foi feita. OS antigas sem evidência ficam fora do cálculo.

**271 · Sequência de aceite, conversão e agendamento.** O teste de aceite manual passou pela gravação operacional da aprovação, da OS inicialmente sem horário e da visita com dados fictícios. Para aceite às 12h de São Paulo, a visita às 11h59 do mesmo dia ficava indevidamente em zero dias. O cálculo agora exclui essa visita, registra zero para 12h e um dia para as 8h do dia seguinte. Passaram 110 testes locais, incluindo a rota de CRM com verificação de permissões, inbound do WhatsApp Web, perfil e orçamento revisado. Continua parcialmente validado até homologação autenticada na prévia.

**Coordenação em 18/12 · fontes: chats de desenvolvimento e PRs do ProAR.** Dynamics V83–V84 está no #624; a V86 do #626 foi encerrada sem merge e segue no #627 sobre a branch do #624. A V87 do #628 depende do #627. Conferir a cadeia antes de reutilizar QR, agendamento e baixa offline em TOTVS #495. V85 #625 e o comercial #464 ainda estão abertos. O Layout #620 (fonte Inter) também segue aberto. #387 e #399 seguem abertos contra production; validar equivalência nos fluxos de PDV e cadastro. #415–417 constam integrados em production. A conferência final deve considerar o estado de production na data da entrega. Nenhum desses PRs acrescenta IDs por si só.

**24 · Busca por telefone gravado com prefixo internacional 00.** A fila reconhece o mesmo contato pesquisado com + ou 00 e, para o Brasil, com DDD. O teste em `tests/chatdesk-text-search.test.mjs` compara dois DDDs com o mesmo número local e um telefone português. A busca local retorna os dois contatos brasileiros e a busca com DDD seleciona apenas o correspondente. Pendência: homologação autenticada na fila de desenvolvimento. Estado parcialmente validado.

**23, 33–34 · Trechos de anexos na fila.** Ao filtrar por data ou mídia sem digitar termo, o cartão conserva a legenda. Se a consulta corresponde à legenda e ao nome do arquivo, o cartão apresenta os dois trechos para destaque. A busca exclusiva por nome continua mostrando o arquivo. Teste em `tests/chatdesk-text-search.test.mjs` com PDF fictício, busca sem acento e documento sem legenda. Parcialmente validado; falta conferência visual autenticada no celular e computador.

**21–23 · Mesma seleção de mensagens na fila carregada e no histórico.** Os dois caminhos usam a mesma função para selecionar entrada ou saída por texto, nome de anexo e filtros. Nota interna e evento deixam de concorrer com a mensagem mais recente também na fila local. O teste de paginação cobre setor, empresa e retomada após 100 registros; o novo teste cobre PDF, legenda, nota, evento e filtro por mídia. Parcialmente validado até conferência autenticada da navegação ao resultado.

**22, 35–36 · Navegação em históricos longos.** O histórico conserva a janela das últimas 50 mensagens para resultados recentes e abre o trecho anterior necessário quando o operador seleciona uma ocorrência antiga. O teste com 200 mensagens de texto idêntico verifica o alvo por direção e ID, o contexto anterior, a navegação entre ocorrências e a ausência do alvo. Parcialmente validado; resta testar rolagem e expansão manual com operador autenticado.

**152–153 · Integridade das parcelas da proposta.** Uma parcela inválida podia desaparecer da prévia e reduzir o total do PDF. A seleção de propostas para emissão agora exige uma lista de parcelas integralmente válida. O teste simula a sétima parcela inválida, a restauração de 10 × R$ 277,50 e a alteração isolada para R$ 278,50. O total parcelado desta última revisão passa para R$ 2.776,00, mantendo escopo e R$ 2.500,00 à vista. Estado parcialmente validado até homologação com operador na prévia.

**152–153 · Escopo extenso da revisão.** A prévia agora conserva linhas além da 50ª; mudar a última linha também altera a versão. O teste gera um PDF de 65 serviços e verifica a descrição final e o total parcelado de R$ 2.775,00. Escopo registrado em formato inválido ou com descrição ausente impede gerar o documento. Parcialmente validado até homologação autenticada da emissão.

**152–153 · Diagnóstico de escopo na ficha.** A ficha identifica a primeira linha sem descrição, orienta a correção na Gestão e desabilita também o download direto, além da visualização e do envio. As rotas de emissão e despacho devolvem o diagnóstico após as verificações de acesso. Teste fictício cobre a segunda linha inválida e a reabilitação do orçamento corrigido. Parcialmente validado até operação autenticada na prévia.

**152–153 · Consulta repetida do envio.** A mesma chave conserva o resultado de falha ao arquivar, bloqueio por mudança de contexto ou envio sem confirmação. O operador recebe a orientação correspondente; o despacho não repete a transmissão. Testes com arquivo e provedor simulados cobrem interrupção, revisão alterada e retorno incerto. Registros antigos marcados como bloqueados continuam indicando bloqueio. Parcialmente validado até homologação autenticada.

**152–153 · Confirmação do documento e recibos posteriores.** Após o aceite com ID do provedor, uma conclusão atrasada sem confirmação, um bloqueio ou um retorno com outro ID não apagam o vínculo do envio. O teste simulado confirma a leitura posterior pelo ID original, uma única mensagem no histórico e uma única chamada ao transporte. Parcialmente validado até homologação autenticada.

**152–153 · Unidade e regra comercial da revisão.** A projeção do orçamento conserva a unidade acima de 24 caracteres e a regra comercial acima de 150. O teste altera apenas o fim da regra e verifica a mudança de versão, preservando R$ 2.500 à vista e 10 × R$ 277,50. Foram executados 34 testes locais de orçamento, inbound e perfil com dados simulados. Estado parcialmente validado. Pendente conferir a revisão na ficha com operador autenticado na prévia.

**21, 23, 33, 34 e 37 · Busca de frases na fila (20/12).** A busca em mensagens carregadas reconhece espaços repetidos, não separáveis e quebras de linha, preserva o original no trecho destacado e evita salvar duas vezes consultas equivalentes. Teste fictício cobre duas ocorrências depois de um emoji. Passaram 46 testes locais de busca, orçamento, inbound e perfil. Estado parcialmente validado. Conferir com operador a busca na fila e no histórico paginado antes do aceite.

**Dependências externas (consulta aos chats, 20/12).** Dynamics relatou V88 pendente de homologação móvel e V89 de fila unificada como próxima etapa. Conferir o reaproveitamento da fila com SendPlus antes de integrar. SendPlus relata respostas rápidas publicadas e notificação no aparelho ainda sem confirmação. TOTVS depende da validação offline e da gravação do checklist no #495. Layout depende de conferência autenticada e Agenda/Neon da identificação do piloto. ProFood relatou delivery V16; validar checkout autenticado, GPS e pagamentos no projeto de origem após identificar a branch. Estes relatos complementam os PRs e branches registrados acima, sem atribuição de novos IDs.

**21–23, 33 · Busca no histórico paginado, 20/12.** O carregamento ignora payload nulo e telefone com tipo inválido. Fixture com 107 registros, dois setores, duas empresas e nota interna verifica que a consulta encontra apenas a conversa permitida, inclusive frase quebrada na quinta página após retomar a busca. As cinco suítes locais de histórico, busca, orçamento, inbound e perfil passaram. Parcialmente validado. A prévia do commit 68ab235f consta READY, mas a rota /atendimento respondeu HTTP 402 DEPLOYMENT_DISABLED às 01h36 de Brasília. Revalidar o acesso HTTP e o fluxo autenticado na revisão atual quando a prévia estiver disponível.

**227–228 · Histórico misto do WhatsApp Web.** O webhook insere entradas e saídas observadas na ordem dos horários do provedor também quando o evento anterior chega por último. O teste simula uma resposta externa, a chegada repetida da pergunta anterior e uma saída ainda mais antiga. Confere os três IDs em ordem e zero disparos. A suíte também verifica o isolamento entre empresas e respostas automáticas locais. Passaram 48 testes em cinco suítes. Parcialmente validado. Em 20/12, a rota /atendimento do alias da branch retornou HTTP 402 DEPLOYMENT_DISABLED. Falta a conferência autenticada do histórico.

**227–228 · Reentrega após resposta externa.** O teste do webhook reproduziu a mudança indevida de Concluído para Novo contato quando uma pergunta antiga chegou após uma saída observada do WhatsApp Web. A classificação de atraso agora considera essa saída pelo horário do provedor. No piloto simulado, duas entregas da pergunta mantêm a conversa concluída, o setor Técnico, uma cópia da pergunta e zero disparos. Passaram 48 testes locais. Parcialmente validado; a prévia do Atendimento retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12. Pendente a conferência autenticada.

**227–228 · Resposta externa entre reserva e transmissão.** Antes da correção, a simulação de uma resposta humana pelo WhatsApp Web durante a reserva produziu um disparo automático adicional. O webhook reconfere o histórico ao reservar e imediatamente antes de autorizar o transporte. No mesmo teste, a saída externa posterior à pergunta agora bloqueia a resposta reservada por mudança de contexto. Passaram 55 testes locais em seis suítes com dados fictícios. Parcialmente validado. Em 20/12 a prévia ainda retornou HTTP 402 DEPLOYMENT_DISABLED; falta a conferência autenticada.

**185 · Histórico da intervenção.** A ficha apresenta descrição e quantidade dos produtos registrados nas OS concluídas da seleção. A rota aplica os acessos à conversa e à OS e a projeção exclui serviços e custos. Teste fictício com duas unidades, dois clientes e OS aberta. Passaram 56 testes locais. Parcialmente validado: distinguir troca efetivamente confirmada de produto registrado exige evidência específica da execução. Falta validar a ficha com operador na prévia.

**181 · Última intervenção concluída.** A ficha localiza a OS concluída mais recente de todo o histórico permitido do cliente, respeitando a unidade e o equipamento selecionados. Considera o checkout e, em registros antigos sem checkout válido, a data da visita. A ficha identifica OS, serviço, unidade, data da visita e técnico quando disponíveis. Teste simulado com seis OS abertas mais recentes, dois equipamentos e seleção sem acesso a OS. Passaram 57 testes locais. Parcialmente validado. Prévia do Atendimento retornou HTTP 402 em 20/12; falta a conferência autenticada ao abrir e trocar a conversa.

**197 · Técnicos com histórico no equipamento.** A ficha agrupa participações nas OS concluídas do equipamento selecionado e mostra número de visitas e última OS por técnico. Respeita o filtro de unidade e o conjunto de OS permitido pela rota. O teste fictício cobre equipe com ID repetido, técnico principal, outra unidade, equipamento, cliente, OS aberta e histórico vazio. Código bd0a8e1 e 098b556, teste 9a28b2c. Passaram 58 testes locais em seis arquivos, sem envio real. Parcialmente validado. Para homologar, reativar a prévia (HTTP 402 DEPLOYMENT_DISABLED em 20/12), abrir a ficha com os perfis autorizados e alternar unidade e equipamento.

**196 · Preferência de horário.** A ficha usa a preferência da conversa atual. A triagem preserva restrições compostas e aceita horário explícito. O teste reproduz preferência pela manhã, indisponibilidade à tarde com alternativa à noite, horário às 14h e relato de barulho pela manhã. Código 8e81d9f, teste 1c60dbe.

**200 · Unidade consultada.** Ao selecionar uma unidade diferente daquela informada na conversa, a ficha mostra os dois nomes. O filtro geral e variações de espaços e maiúsculas não disparam o aviso. A comparação é textual. Homologar também nomes alternativos usados pelos operadores.

**205 · Transferência.** O operador pode preparar um resumo editável com serviço, relato, última mensagem recebida, última resposta com entrega confirmada e pendências registradas. A preparação local exige campo vazio e respeita o bloqueio do formulário. O envio da transferência continua dependendo da escolha do setor, motivo e confirmação. Teste fictício com 40 mensagens anteriores, uma resposta falha e uma nota interna. Código 7abada4, 77529b9 e 49cc320, testes 5f92840 e 1c60dbe.

Os três itens estão parcialmente validados. Passaram 74 testes locais em nove arquivos, com dados simulados. A prévia respondeu HTTP 402 DEPLOYMENT_DISABLED em 20/12. Falta abrir a ficha e confirmar a transferência entre dois operadores em desenvolvimento.

**207 · Pedidos para mais de um aparelho.** A triagem reconhece referências explícitas a equipamentos em ambientes distintos, sinaliza a revisão no resumo e sugere confirmar o serviço para cada aparelho. Não atribui uma quantidade por inferência. O teste percorre a mensagem recebida, a pergunta de conferência e o resumo, incluindo alternativa interrogativa, repetição do mesmo ambiente e correção para um aparelho. Código 94c3feb e 04a3fd3, teste 6670965. Passaram 75 testes locais com dados fictícios. Parcialmente validado. Falta homologar o fluxo com operador na prévia e avaliar descrições sem ambiente explícito. Prévia retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12.

**208 e 209 · Perguntas do roteiro de triagem.** O roteiro de defeito aproveita o funcionamento ou vazamento já relatado e sugere o próximo campo ausente. O painel compara o rascunho com as perguntas do roteiro selecionado cujos campos já têm resposta. O aviso identifica o campo repetido e permite ao atendente revisar. Código daf770d, a6af85e e efad518. O teste e012b56 verifica dados já presentes, conversa vazia, acentos e a pergunta seguinte. Passaram 76 testes locais com dados fictícios. Parcialmente validado. A detecção cobre perguntas padronizadas e não identifica paráfrases livres. Falta homologar com operador na prévia, que retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12.

**211 e 212 · Resposta revisável à reclamação aberta.** O atendente pode consultar as versões curta e detalhada na nota de reclamação e inserir a escolhida no rascunho. As quatro categorias encaminham a conferência para OS, programação de visita, financeiro ou histórico de comunicação. A inserção usa o controle de escrita, opt-out e limite existente do compositor. Nenhuma nota interna é copiada. Código 89e392d e b7b5da0, teste 81a729a. Passaram 85 testes locais com dados simulados. A cobertura do item 211 se restringe a reclamações. O item 213 continua pendente, pois o roteiro solicita avaliação e não processa diagnósticos confirmados. Os itens 211 e 212 seguem parcialmente validados até a conferência com operador. A prévia retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12.

**194 · Documentos de saída por conversa.** A aba Histórico lista tentativas no histórico carregado, com nome, data e evidência individual de aceitação, entrega, leitura ou falha. Duas tentativas do mesmo arquivo permanecem distintas. A consulta reaproveita a conversa acessível ao operador e não aciona o transporte. Código 562d9fd e 6c02718, teste ef80324. Passaram 89 testes locais com dados simulados. Parcialmente validado. Falta conferir a troca de conversa com perfis de operador na prévia (HTTP 402 DEPLOYMENT_DISABLED em 20/12) e a cobertura dos documentos anteriores à janela carregada.

**194 · Versões e chegada fora de ordem.** A lista de documentos da conversa ordena as tentativas pelo horário e identifica a versão do orçamento pelo identificador de conteúdo gravado na saída. Registros antigos sem versão continuam consultáveis. Implementação 36e6eba e f8239b4, regressão 4ceb61f. Passaram 51 testes locais em seis arquivos, incluindo recebimento simulado, perfil, orçamentos e histórico de vendas. Permanece parcialmente validado; prévia HTTP 402 DEPLOYMENT_DISABLED em 20/12.

**Integração #652 em 20/12.** O PR de production para a branch do pacote segue aberto sem merge automático. Os merges #415 (7d33947), #416 (d7f1700) e #417 (fe1f626) constam na ancestralidade de ambas as branches. #387 e #399 continuam abertos e seus commits de ponta não são ancestrais de nenhuma das duas. O CSS do histórico do PDV da branch contém todas as linhas não vazias do CSS na ponta de #387; os testes de busca e situação passaram. Em #399 há diferenças concretas nos seletores de overflow do painel e de busca na barra móvel. Conferir menu, busca e rolagem especialmente a 360 px na versão integrada. A comparação de fontes não comprova equivalência visual. Nenhuma dessas verificações acrescenta item à numeração.

**194 e 232 · Histórico documental.** O operador vê o formato indicado pela extensão do nome ou PDF para orçamento gerado pelo sistema. Arquivos sem evidência de formato ficam identificados como tal. Uma falha de arquivamento e um bloqueio por mudança de contexto anterior à transmissão recebem estados distintos. Implementação 62d7faf e f6e6d7d, teste 3bf574c. Passaram 50 testes locais em cinco arquivos com dados fictícios. O item 232 segue parcialmente validado: falta identificar OS e unidade a partir de vínculos autorizados. A prévia ainda retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12.

### 20/12/2026 — Atendimento 54, confirmação da unidade

A ficha de um único cliente com duas ou mais unidades no histórico de OS oferece uma pergunta genérica para o rascunho quando ainda falta identificar a unidade. A ação depende do callback de composição e do filtro carregado. Commits a2363278 (contexto), 332ccd8a (ficha) e 4f01c1af (regressão).

51 testes locais aprovados nas suítes de evidência de mensagens, prévia e envio de orçamento, perfil e inbound. O cenário novo cobre unidade única, outra unidade do mesmo cliente, OS de outro cadastro, telefone ausente ou ambíguo e histórico vazio. Nenhuma mensagem real enviada. Item 54 parcialmente validado. Falta percorrer o fluxo com perfis distintos na prévia. A rota /atendimento da prévia respondeu HTTP 402 DEPLOYMENT_DISABLED em 20/12. Entrega conjunta pendente.

### 20/12/2026 — Atendimento 103, encaminhamento financeiro

O webhook já encaminhava termos como boleto e PIX conforme o perfil da empresa. A triagem passou a reconhecer também recibos, faturas, duplicatas, reembolsos e estornos. No teste do webhook com armazenamento simulado, uma nova conversa pedindo segunda via de recibo entrou no Financeiro, sem disparo. Os testes mantiveram a segunda via de contrato no PMOC e a urgência técnica com prioridade sobre o estorno.

52 testes locais passaram nas suítes de inbound, perfil, evidência de mensagens, prévia de orçamento e envio simulado. Classificação parcial para o item 103. Falta verificar a fila na interface com os perfis autorizados. A prévia de Atendimento retornou HTTP 402 DEPLOYMENT_DISABLED em 20/12.

### 20/12/2026 — Atendimento 184 e 187

184: selecionar um aparelho pelo seletor, inclusive pelo número de série, passa a mostrar o cadastro correspondente mesmo além dos cinco primeiros. 187: a ficha exibe os ambientes observados em OS concluídas do equipamento, com unidade, data e OS de origem. Exclui ordens com vários aparelhos e agrupa registros consecutivos do mesmo ambiente. Esse histórico evidencia os locais das visitas. A data efetiva de uma mudança de ambiente fora da visita continua pendente.

53 testes locais aprovados nas cinco suítes de orçamento, envio simulado, evidência, inbound e perfil. A regressão verifica seleção do sétimo aparelho, troca de sala, visitas consecutivas, OS compartilhada e cadastro indisponível. Os itens seguem parcialmente validados. A prévia de Atendimento retornou HTTP 402 DEPLOYMENT_DISABLED. Faltam o fluxo visual e a verificação com usuários de permissões diferentes.

### 20/12/2026 — Atendimento 59, endereço de execução na confirmação

Na Central, a ficha identifica o endereço cadastral e cada OS exibe seu local de execução. A preparação da confirmação exige endereço na própria OS. O teste simulado verifica rejeição de OS sem local e uso exclusivo do endereço da unidade ao confirmar, preservando a sede no cadastro. 54 testes locais aprovados nas suítes de orçamento, despacho simulado, evidência de mensagens, inbound e perfil. Nenhum envio real. Item parcialmente validado: falta verificar o endereço específico de cobrança no fluxo financeiro e homologar com perfis distintos na prévia. A rota de Atendimento respondeu HTTP 402 DEPLOYMENT_DISABLED.

### 20/12/2026 — Atendimento 166, veículo compartilhado na reprogramação

Na Central, ao reprogramar uma OS que já tem veículo, o comando confere sobreposição com outras OS abertas do mesmo veículo, inclusive para clientes e técnicos diferentes. A regressão cobre interseção parcial, horários contíguos, veículo diferente, OS cancelada e preservação da programação original na rejeição. O campo vehicleId já integra o controle operacional da frota.

55 testes locais aprovados nas suítes de prévia e envio simulado de orçamento, inbound, perfil e evidência de mensagens. Parcialmente validado. Faltam cobrir ferramentas compartilhadas, a atribuição inicial do recurso, concorrência na persistência e validação visual por perfil. A prévia /atendimento retornou HTTP 402 DEPLOYMENT_DISABLED.

### 20/12/2026 — Atendimento 7, 8 e 99, referência da visita no WhatsApp

A fila agora extrai o identificador antes da normalização que removia seus hífens. Uma referência explícita válida prevalece sobre a OS vinculada ao chat. Duas referências distintas ou uma referência sem visita correspondente deixam a fila sem indicação de horário. CONFIRMAR e REAGENDAR aceitam o prefixo opcional # sem incorporá-lo ao ID. O rascunho de visita confirmada fica indisponível após um pedido de reagendamento mesmo quando a OS ainda conserva o status anterior.

56 testes locais aprovados nas cinco suítes de orçamento, evidência, inbound e perfil, com dois horários fictícios no mesmo dia e nenhum contato real. Itens permanecem parcialmente validados. Falta percorrer o fluxo autenticado e verificar a persistência da resposta na base de desenvolvimento. A prévia retornou HTTP 402 DEPLOYMENT_DISABLED.

Na consulta ao GitHub os PRs #387 e #399 seguem abertos e sem merge. Os PRs #415, #416 e #417 têm merge registrado em 08/12. O PR #652 permanece aberto e o GitHub informa mergeable=false. Reconciliar conteúdo e fluxos na branch antes da entrega conjunta.

### 20/12/2026 — Atendimento 179 e 99, reagendamento após confirmação

Ao receber REAGENDAR para uma OS anteriormente confirmada, o processamento recupera o status de agendamento anterior registrado na linha do tempo. Para cadastros antigos sem essa entrada usa a revisão do agendamento para distinguir Agendada de Reagendada. Data e hora não são alteradas pelo pedido. A nova entrada de histórico registra a transição e o canal.

57 testes locais aprovados nas cinco suítes de entrada, perfil, evidência de mensagens e orçamento. A nova simulação executa recordAppointmentReply com armazenamento REST em memória, verifica o escopo de permissão para editar OS e percorre confirmação, pedido posterior, repetição e resposta atrasada. Somente duas gravações. Itens ainda parcialmente validados. Faltam persistência real em desenvolvimento e conferência autenticada da agenda. Prévia /atendimento retornou HTTP 402 DEPLOYMENT_DISABLED.

### 20/12/2026 — Atendimento 180, conferência da véspera na ficha

A lista das três próximas visitas podia ocultar todas as pendências de amanhã. A ficha agora também lista por horário as visitas de amanhã que aguardam confirmação ou para as quais o cliente pediu remarcação, respeitando cliente, filtros da ficha e OS disponíveis para leitura. Visitas confirmadas, canceladas ou já iniciadas ficam fora dessa lista.

58 testes locais aprovados nas cinco suítes de orçamento, evidência de mensagens, inbound e perfil. A regressão usa sete visitas fictícias, verifica a distinção entre falta de resposta e pedido de alteração, e repete a consulta com filtro de outra unidade. Item parcialmente validado. Falta homologação visual por perfil. A prévia de Atendimento retornou HTTP 402 DEPLOYMENT_DISABLED. Nenhuma mensagem enviada a clientes.

### 21/12/2026 — Atendimento 171 e 172, histórico das remarcações na ficha

A seção Ordens de serviço da ficha apresenta as programações registradas pela Central, da mais recente para a mais antiga, com horários e motivo quando informado. Reutiliza os eventos existentes da própria OS. Outras notas internas não são incluídas nessa lista. A regressão executa duas remarcações sucessivas na mesma OS fictícia e confere a sequência 08h → 10h → 11h, os motivos, a exclusão de uma nota alheia e o resultado sem OS disponível.

59 testes locais aprovados nas cinco suítes de orçamento, evidência de mensagens, inbound e perfil. Os itens permanecem parcialmente validados. Falta conferir a visualização em sessão autenticada e o acesso da equipe de campo ao motivo. A prévia de Atendimento respondeu HTTP 402 DEPLOYMENT_DISABLED. Nenhum contato real ou publicação em produção.

### 21/12/2026 — Atendimento 165, troca de técnico responsável

A remarcação distingue técnicos homônimos pelo ID e preserva o segundo técnico da OS. A regressão com equipe fictícia verifica a troca no mesmo horário, o bloqueio quando o segundo técnico já tem compromisso e o tratamento de OS antiga identificada somente por nome. A OS de origem permanece íntegra na preparação da mudança.

60 testes locais aprovados. Item parcialmente validado. Falta verificar a troca com usuário autorizado, a persistência e a exibição da equipe na prévia de desenvolvimento. A rota /atendimento retornou HTTP 402 DEPLOYMENT_DISABLED. Nenhuma mensagem enviada a clientes.

### 21/12/2026 — Atendimento 150, 152 e 160, comparação de alternativas

A ficha sugere como original o orçamento vinculado à alternativa quando disponível no histórico do cliente. O atendente pode trocar ou limpar a seleção. A comparação e a prévia agora apresentam parcelas iguais de forma compacta, mantendo as parcelas diferentes na ordem gravada. O total parcelado resulta da soma em centavos.

Executadas 59 verificações locais nas suítes de orçamento, evidência, inbound, perfil e Evolution multiempresa. Três verificações adicionais da função de apresentação cobriram 10 × R$ 277,50 (R$ 2.775,00), valores desiguais e ausência de parcelas. O cenário fictício preserva a opção de R$ 2.500 à vista. Itens parcialmente validados. Pendentes teste visual autenticado da seleção e persistência na prévia. Nenhum envio a clientes.

### 21/12/2026 — Atendimento 150 e 160, comparação com original antiga

O histórico da ficha recupera as propostas originais vinculadas às cinco alternativas ativas exibidas, inclusive quando a original é anterior às vinte propostas recentes. Mantém os filtros por cliente e de validade dos dados. Propostas substituídas permanecem disponíveis somente para comparação. A regressão usa 24 propostas intermediárias e troca o vínculo para uma proposta de outro cliente para conferir o isolamento.

61 testes locais aprovados nas suítes de orçamento, despacho, evidência, inbound e perfil. A simulação confirmou uma única saída externa por empresa mesmo ao repetir o ID do provedor e o telefone. Cenário revisado de R$ 2.500 à vista ou 10 × R$ 277,50 preservado. Itens 150, 152, 153 e 160 parcialmente validados. Faltam sessão autenticada na prévia e persistência na base de desenvolvimento. Nenhuma mensagem real enviada.

Em 21/12, o GitHub retornou #387, #399 e #652 abertos com mergeable=false e confirmou merge de #415–#417 em 08/12. A reconciliação funcional com produção segue pendente.

### 21/12/2026 — Reconciliação externa dos PRs #387 e #399

No fluxo PDV → Histórico de vendas, o componente recebia a ação de edição mesmo quando o perfil tinha somente leitura ou o dispositivo estava offline. Agora o botão e o duplo clique só permitem abrir o editor quando o perfil pode editar, há conexão e não há gravação ou sincronização em andamento. O manipulador mantém a conferência no instante da ação. Conferidas 16 combinações da condição de edição e executados 63 testes locais de histórico, orçamento, despacho, inbound, perfil e evidência. Falta testar o componente renderizado com perfis reais de desenvolvimento em celular e desktop.

Para #399, a inspeção em app/page.tsx confirmou o botão de abertura da ficha, a exportação da lista filtrada de clientes condicionada à edição e a lista móvel compartilhada dos cadastros. Ainda falta percorrer cada cadastro e comparar a exportação e os controles de permissão em sessão autenticada. Nenhum dos dois PRs foi integrado por esta alteração e nenhum item numerado ganhou status de concluído.

### 21/12/2026 — Atendimento 181–184, atribuição do histórico da ficha

A consulta da última intervenção, próximas visitas e filtros de unidade e equipamento usa o ID explícito do cliente. Para OS antigas vinculadas só pelo nome, a checagem de ambiguidade passa a considerar variações de acento, caixa e espaços. Ao filtrar por aparelho, um cadastro identificado como pertencente a outro cliente não retorna visitas. Continua disponível a busca pelo ID gravado na OS antiga quando o cadastro do equipamento está ausente.

62 testes locais aprovados em cinco suítes. A regressão usa dois clientes homônimos, uma OS sem ID de cliente, dois equipamentos e um vínculo inconsistente. Itens parcialmente validados. A prévia mais recente listada da branch (68ab235) respondeu HTTP 402 DEPLOYMENT_DISABLED em /atendimento. Pendentes homologação visual por perfil e persistência em desenvolvimento. Nenhuma mensagem real enviada.

### 21/12/2026 — Atendimento 99, 180 e 182, visita já encerrada

Quando a OS ainda consta como agendada mas já possui checkout, a Central agora impede nova solicitação de confirmação e remarcação. A visita sai das próximas visitas, do aviso da fila e das pendências da véspera. O histórico da OS é preservado. Teste fictício cobre os dois comandos e a consulta antes e depois de retirar o checkout da amostra.

63 testes locais aprovados nas suítes de orçamento, despacho, inbound, perfil e evidência. Itens parcialmente validados. A prévia consultada em /atendimento retornou HTTP 402. Faltam conferência em sessão autenticada e persistência em desenvolvimento. Nenhum contato real.

### 21/12/2026 — Atendimento 165, inversão dos responsáveis da mesma equipe

O comando Reagendar permite selecionar o segundo técnico da OS como responsável e mantém o responsável anterior como segundo integrante quando identificado pelo cadastro. A disponibilidade é conferida para a equipe resultante. O teste usa o comando normal, verifica nomes e IDs e simula um conflito do antigo responsável no novo horário, preservando a OS original.

64 testes locais aprovados nas suítes de orçamento, despacho, inbound, perfil e evidência. Item parcialmente validado. A prévia /atendimento respondeu HTTP 402. Falta conferir a alteração com perfil autorizado e a equipe após reabrir a OS em desenvolvimento. Nenhum contato real.

### 21/12/2026 — Atendimento 7 e 8, aviso de mudança da visita

A fila reconhece “remarcar” e “remarque” e considera a negação imediatamente anterior ao termo. Assim, “não quero cancelar a visita” mantém o aviso normal, enquanto “não quero cancelar, mas preciso reagendar” sinaliza o pedido de mudança. A classificação orienta o atendente e não altera o agendamento. Permanecem as verificações de telefone, OS, data e horário.

65 testes locais aprovados nas cinco suítes de orçamento, despacho, inbound, perfil e evidência. A regressão cobre sete mensagens fictícias, incluindo uma sem referência a visita. Itens parcialmente validados. A prévia /atendimento retornou HTTP 402. Falta conferir o indicador na fila com perfil autorizado em desenvolvimento. Nenhum contato real.

### 21/12/2026 — Atendimento 189 e 192, sintomas recorrentes e preventiva por unidade

A ficha identifica relatos iguais de defeito em duas ou mais OS distintas do aparelho selecionado, preservando o texto e os números das OS. Exclui relatos de OS com vários aparelhos para evitar atribuição ambígua. A próxima preventiva usa a data cadastrada no equipamento, considera hoje e datas futuras e respeita cliente, unidade e aparelho. O filtro inclui unidades com equipamentos mesmo sem OS.

Lista original conferida, 500 IDs únicos. 66 testes locais aprovados nas suítes de orçamento, despacho, inbound, perfil e evidência. A regressão cobre vínculos antigos e atuais de aparelho, unidades diferentes e cadastro de outro cliente. A prévia anteriormente desativada voltou a responder HTTP 200 em /atendimento, mas não homologou esta alteração. Pendentes sessão autenticada com perfis distintos e conferência visual. Itens parcialmente validados.

## Atendimento · 25/12/2026

**188 — parcialmente validado.** A ficha do aparelho selecionado apresenta os endereços distintos registrados em OS individuais concluídas, com OS e data. Considera o vínculo singular legado e a lista de equipamentos. O cenário fictício excluiu outro cliente, outro aparelho, OS compartilhada e OS aberta, e consolidou variações de grafia do mesmo endereço. A observação de locais distintos não confirma substituição. Pendências: registrar ou recuperar evidência explícita de troca e homologar a ficha na prévia autenticada por perfil.

Regressão local: 67 testes aprovados nas suítes chatdesk-budget-dispatch, budget-preview, company-profile, inbound-replies e message-evidence, sem envio real. A homologação integrada dos canais e a entrega conjunta permanecem pendentes.

**Frente externa ProFood.** O histórico de Integração ProFood cita o pacote v0.23 e solicita pedidos pela Smart PagSeguro. O histórico de recuperação aponta para polartechatendimentos-beep/ProFood. Próxima ação: confirmar a branch dessa frente e comparar o pacote com o repositório antes de testar o pedido em homologação. Fora da contagem dos 500.

### 25/12/2026 — Fila após resposta externa e reconciliação dos PRs

A prioridade da fila considera a resposta humana observada pelo WhatsApp Web no histórico e no resumo da conversa. A regressão cobre mensagem externa posterior à entrada, falha de entrega e nova entrada que reabre a espera. 160 testes locais aprovados nas 21 suítes disponíveis, incluindo inbound, perfil, orçamento revisado (152–153), PDV e isolamento de empresas. Sem envio real. Pendentes sessão autenticada na prévia e webhook com persistência no ambiente de desenvolvimento. Contagem mantida.

Os commits de merge de #415, #416 e #417 são ancestrais da branch (GitHub compare). Os PRs #387 e #399 continuam abertos contra production e seus heads divergem da branch do pacote. Há sobreposição concreta: CSS de pdv-history na branch, import do registry-layout.css no layout e estilos de registry-card. Próxima ação: conferir os controles e a navegação em app/page.tsx e CustomerProfileWorkspace.tsx com perfis de teste, sem reaplicar os patches inteiros. A ancestralidade por si só não homologa o Webmail. Repetir comparação com production antes da entrega.

Dynamics: PR #464 aberto contra production na branch feat/dynamics-commercial-insights. O head diverge da branch do pacote. Conferir prioridades e acompanhamento de orçamentos com os itens comerciais antes de incorporar mudanças. Migrações e publicação seguem a homologação da frente.

### 25/12/2026 — Diagnóstico de reentrega no WhatsApp Web

A rota de eventos informa quantas saídas externas foram observadas (outgoing) e quantas efetivamente entraram no histórico (outgoingInserted), inclusive nos lotes mistos. A regressão existente de inbound exercita a rota com duas empresas fictícias, telefone e ID do provedor iguais. A primeira entrega registrou uma inclusão em cada empresa, a segunda registrou zero e a instância divergente recebeu 403. Cada histórico conservou o texto da própria empresa. O teste usa armazenamento em memória e nenhum provedor real.

160 testes locais aprovados, incluindo os fixtures de perfil e os cenários 152–153 de orçamento revisado. Falta homologar persistência e visualização por perfil em sessão autenticada de desenvolvimento. Nenhum ID promovido na matriz.
