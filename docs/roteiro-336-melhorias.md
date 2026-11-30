# ProAR: evolução funcional em 336 itens

Este roteiro corresponde à planilha entregue à PolarTech em 30/11/2026. É uma fila de homologação, não uma relação de funcionalidades ausentes nem uma autorização de publicação. Confirme o que já existe antes de criar outra implementação. Marque cada item como `a validar`, `já atende`, `em homologação` ou `publicado` somente com evidência correspondente.

**Ordem recomendada:** Nova OS e agenda → continuidade offline e WhatsApp → caixa e financeiro → fiscal → contratos/PMOC e licitações → demais módulos. Prioridades P0 (risco de perda, duplicidade, interrupção ou exposição), P1 (ganho direto na rotina) e P2 (evolução).

## Controle de entregas

| Itens | Evidência |
| --- | --- |
| 081–083 | Prévia da Nova OS (#340). Validação em navegador de teste: rascunho, recuperação, perda de resposta e reenvio sem duplicar. |
| 065 e 084 | Onda 1: conflito no formulário, sugestão sujeita à confirmação do banco e próximo passo no cartão. |
| 066 | Controle existente: bloqueio definitivo no servidor com revisão de base. Manter o teste de concorrência na homologação. |
| 098 | Onda 1: rascunho, fila, revisão e confirmação estão diferenciados na operação de OS desktop/mobile. Outros módulos ainda precisam de conferência. |
| 049 | Ondas 1 e 3 (parcial): fila de conversas carregadas sem resposta e evidências de entrada registrada, processamento, envio e entrega. Falhas anteriores ao registro da entrada, ligação causal de resposta e cobertura de conversas não carregadas continuam pendentes. |
| 161–164 | Onda 2: registra parcelas por meio e troco somente em dinheiro; no PDV web, mantém o rascunho até receber o pedido correto do banco. Não confirma depósito, autorização da maquininha ou nota. Conciliação com provedor e recuperação pelo atalho mobile de OS ainda são etapas separadas. |
| 165 | Ondas 2 e 3: alteração de preço por perfil no carrinho com motivo interno auditável, preservando catálogo e reenvio. Não aparece no comprovante. |
| 129 | Onda 3: lista de visitas previstas de PMOC, distinguindo atraso, remarcação e evidência insuficiente. Associação explícita à OS do mesmo local; reserva não comprova execução. |
| 171 e 187 | Onda 3: miniatura compartilhada entre cadastro e PDV; foto própria tem precedência. Ilustração local representa só a categoria, sem prometer marca ou modelo. |
| 225 | Prévia fiscal independente (#342): conferência por campo e correção do contrato de envio do código nacional da NFS-e. Testes com dados fictícios não equivalem à homologação de SEFIN. |

| 273 | Em homologação: página e trecho do edital separados da evidência por item; conferência na revisão do documento, com pendências explícitas e revalidação no servidor antes de enviar ou aprovar. |
| 275 | Em homologação: compara um atestado ou soma até seis execuções por exigência quando a cláusula de autorização é registrada. Cada fonte exige documento aprovado, revisão atual, trecho, obra e unidade; não conta duplicatas e não presume equivalência de split com VRF/VRV. O resultado não é habilitação oficial. |

## Catálogo

### Painel e pendências

- **001 · P0 · médio** — Centralizar exceções do dia com dono e prazo. Verificação: Abertura mostra OS sem técnico, atrasos, aprovações paradas e falhas de envio; cada alerta abre o registro.
- **002 · P1 · pequeno** — Mostrar a próxima ação no painel por perfil. Verificação: Técnico vê a próxima visita, loja vê pedidos a retirar e gestor vê pendências operacionais.
- **003 · P1 · pequeno** — Adicionar cartões que abrem listas já filtradas. Verificação: Tocar em "OS atrasadas" abre exatamente os registros que compõem o total.
- **004 · P1 · pequeno** — Salvar visões favoritas por função. Verificação: Operação guarda "Hoje sem técnico" sem mudar os filtros da equipe.
- **005 · P1 · médio** — Gerar fila de revisão de indicadores suspeitos. Verificação: Valores zerados por falha de origem aparecem como indisponíveis, com caminho de correção.
- **006 · P1 · médio** — Medir tempo de bloqueio das OS. Verificação: Separar tempo em execução do tempo esperando material, cliente ou aprovação.
- **007 · P1 · médio** — Comparar carga planejada e realizada por equipe. Verificação: Exibir horas previstas e apontadas na mesma semana, excluindo cancelamentos.
- **008 · P1 · pequeno** — Mostrar contratos que exigem ação nesta semana. Verificação: Exibir renovação, entrega ou medição próxima, com responsável.
- **009 · P1 · médio** — Acompanhar cobertura de atendimentos prioritários. Verificação: Verificar se chamados urgentes têm responsável e horário ou seguem sem alocação.
- **010 · P2 · médio** — Criar mapa de concentração de chamados. Verificação: Agregar por bairro e tipo de serviço, sem mostrar endereço individual no panorama.
- **011 · P2 · médio** — Medir recorrência por tipo de serviço. Verificação: Destacar categorias com retorno em 30 dias e preservar o vínculo com a OS original.
- **012 · P2 · médio** — Comparar metas por dias úteis já transcorridos. Verificação: Diferenciar atraso real de sazonalidade e feriados.
- **013 · P2 · pequeno** — Fixar o contexto ao trocar de módulo. Verificação: Seleção de empresa e período continuam visíveis ao voltar ao painel.
- **014 · P2 · médio** — Resumir a passagem de turno. Verificação: Listar o que mudou, o que está parado e quem assume cada pendência.
- **015 · P2 · médio** — Separar alertas críticos dos informativos. Verificação: Repetições iguais se agrupam; alertas encerrados deixam de aparecer no topo.
- **016 · P2 · pequeno** — Incluir aviso de atualização e origem dos números. Verificação: Cada indicador mostra quando foi atualizado e qual módulo o alimenta.

### Navegação e acessibilidade

- **017 · P0 · pequeno** — Trocar texto branco corrido por contraste adequado. Verificação: Reservar branco para fundos escuros e testar nome, status, erro e campo desabilitado nos dois temas.
- **018 · P1 · pequeno** — Padronizar os nomes das ações principais. Verificação: Usar o mesmo rótulo para criar, confirmar, editar e cancelar nas telas equivalentes.
- **019 · P1 · médio** — Reaproveitar filtros e seleção ao voltar à lista. Verificação: Abrir uma OS e voltar mantém cliente, período, paginação e posição de rolagem.
- **020 · P1 · pequeno** — Deixar a ação principal ao alcance do polegar. Verificação: No celular, botão fixo não cobre campos, mensagens de erro nem teclado.
- **021 · P1 · médio** — Padronizar estados vazio, carregando e sem autorização. Verificação: Uma busca sem resultado não parece falha de banco ou ausência de acesso.
- **022 · P1 · pequeno** — Exibir status com texto além da cor. Verificação: A etiqueta "Aguardando peça" continua compreensível em escala de cinza.
- **023 · P1 · médio** — Rever teclado e foco nos formulários. Verificação: Tab segue a ordem de leitura; ao fechar um modal, foco volta à ação de origem.
- **024 · P1 · pequeno** — Mostrar filtro ativo em etiqueta removível. Verificação: A equipe limpa apenas o filtro desejado e enxerga "Limpar todos".
- **025 · P1 · médio** — Guardar preferências de densidade por dispositivo. Verificação: Tela do técnico fica compacta no celular sem mudar o layout do caixa.
- **026 · P1 · pequeno** — Usar rótulos persistentes e ajudas breves. Verificação: CPF, série, local e valor mantêm rótulos legíveis mesmo quando preenchidos.
- **027 · P2 · médio** — Criar atalhos configuráveis para tarefas frequentes. Verificação: Abrir busca, agenda ou Nova OS sem conflitar com atalhos do navegador.
- **028 · P2 · médio** — Permitir colunas favoritas sem esconder alertas. Verificação: Financeiro e operações definem suas colunas; estados críticos permanecem visíveis.
- **029 · P2 · pequeno** — Adicionar navegação hierárquica em cadastros profundos. Verificação: Cliente → unidade → setor → sala sem obrigar o usuário a voltar ao início.
- **030 · P2 · médio** — Melhorar leitura sob sol e ampliação de fonte. Verificação: Tocar, ler e salvar em 200% de zoom sem rolagem horizontal no fluxo básico.
- **031 · P2 · pequeno** — Reduzir cabeçalhos repetidos em telas pequenas. Verificação: Preservar uma identificação da tela e mais espaço para dados e ações.
- **032 · P2 · médio** — Preferir explicação ao código técnico de erro. Verificação: Mensagem orienta o passo seguinte e deixa o código copiável em detalhes.

### Clientes e unidades

- **033 · P0 · médio** — Impedir duplicidade por cadastro normalizado. Verificação: Distinguir matriz e filial; CPF/CNPJ e telefone semelhantes aparecem na revisão, sem fusão automática.
- **034 · P1 · médio** — Unificar pesquisa por nome, rua, telefone, unidade e sala. Verificação: Buscar "UBS Centro" encontra tanto a organização como a unidade certa.
- **035 · P1 · médio** — Organizar contato por finalidade. Verificação: Separar quem agenda, quem recebe faturamento e quem autoriza entrada no local.
- **036 · P1 · médio** — Sugerir preenchimento de endereço pelo CEP. Verificação: Permitir corrigir rua e número sem substituir manualmente dados já confirmados.
- **037 · P1 · médio** — Registrar instruções de acesso por local. Verificação: Portaria, estacionamento e janela de entrada aparecem no atendimento vinculado.
- **038 · P1 · pequeno** — Mostrar data de confirmação cadastral. Verificação: Identificar telefone ou endereço antigo antes de usar em comunicação.
- **039 · P1 · médio** — Tratar cliente inativo sem apagar histórico. Verificação: Cadastro não aparece em seletor operacional, mas pode ser encontrado na consulta histórica.
- **040 · P1 · médio** — Agregar histórico de cada unidade. Verificação: Listar instalações, visitas e retornos da unidade sem misturar outros endereços.
- **041 · P1 · médio** — Destacar vínculo duplicado em um mesmo endereço. Verificação: Avisar quando duas salas ou filiais usam endereço igual e evitar trocar o local da visita.
- **042 · P2 · médio** — Consolidar duplicatas com prévia e reversão assistida. Verificação: Revisar OS, equipamentos, contatos e saldos que serão movidos antes de confirmar.
- **043 · P2 · médio** — Importar cadastros com conferência por coluna. Verificação: Exibir válidos, duplicados e erros; nenhuma linha inválida entra silenciosamente.
- **044 · P2 · médio** — Versionar endereços de clientes. Verificação: Uma mudança não altera endereços impressos em OS e propostas concluídas.
- **045 · P2 · pequeno** — Marcar unidade prioritária no cliente. Verificação: Chamado urgente pode sugerir locais críticos, sem mudar sua prioridade por si só.
- **046 · P2 · médio** — Cadastrar relação contratante, unidade atendida e pagador. Verificação: Escola atendida, prefeitura contratante e secretaria pagadora coexistem corretamente.
- **047 · P2 · médio** — Definir visibilidade por filial para contatos locais. Verificação: Uma equipe autorizada vê somente as unidades e dados necessários.
- **048 · P2 · pequeno** — Registrar preferência de canal e horário do cliente. Verificação: Atendimento consulta a última preferência antes de entrar em contato.

### Atendimento e WhatsApp

- **049 · P0 · grande** — Detectar mensagens novas sem resposta. Verificação: Alertar após limite configurado e mostrar se falhou a entrada, o processamento ou o envio.
- **050 · P0 · grande** — Deduplicar eventos de mensagens recebidas. Verificação: Se o mesmo evento chegar duas vezes, registrar uma interação e não duplicar a resposta.
- **051 · P0 · médio** — Separar "enviado" de "entregue" e "falhou". Verificação: Confirmação do provedor muda o selo; fila não aparece como entrega ao cliente.
- **052 · P1 · médio** — Distribuir conversas por fila e responsável. Verificação: Triagem de orçamento, suporte, garantia e cobrança com troca de dono auditada.
- **053 · P1 · médio** — Vincular a ficha do cliente à conversa. Verificação: Identificar candidata pelo telefone e confirmar unidade antes de usar dados operacionais.
- **054 · P1 · grande** — Preservar a pergunta pendente e os fatos confirmados. Verificação: Mensagens como "Centro", "escola" e uma foto complementam o mesmo caso sem repetir perguntas.
- **055 · P1 · médio** — Interromper a IA quando a equipe assumir. Verificação: Mensagens humanas e automáticas não saem em paralelo na mesma conversa.
- **056 · P1 · médio** — Enviar transferência com resumo de contexto. Verificação: Equipe recebe sintoma, local, equipamento, histórico, urgência e pendências.
- **057 · P1 · médio** — Buscar por trecho com filtros de período. Verificação: Encontrar "LG Dual Inverter" e abrir a mensagem no ponto original.
- **058 · P1 · médio** — Registrar consentimento e bloqueio de contatos. Verificação: Opt-out interrompe lembretes futuros, sem apagar a conversa.
- **059 · P1 · médio** — Mostrar próximo passo e idade da pendência. Verificação: A fila distingue "aguardando cliente" de "aguardando equipe".
- **060 · P1 · grande** — Ler áudio e foto com indicação de incerteza. Verificação: Reter o original e pedir confirmação para modelo, endereço ou número ambíguo.
- **061 · P2 · médio** — Manter respostas aprovadas e versionadas. Verificação: Atalhos de gotejamento ou instalação seguem a orientação revisada pela empresa.
- **062 · P2 · médio** — Transformar conversa em pré-OS com revisão. Verificação: Dados aproveitados são apresentados antes de reservar técnico ou horário.
- **063 · P2 · médio** — Limitar acompanhamento à regra de cada fila. Verificação: Enviar somente lembretes permitidos e parar se responder ou pedir para não receber.
- **064 · P2 · médio** — Amostrar respostas para revisão de qualidade. Verificação: Supervisor vê perguntas repetidas, informações inventadas e encaminhamentos incorretos.

### Agenda e logística

- **065 · P0 · médio** — Mostrar conflito antes de confirmar. Verificação: Identificar a visita sobreposta e sugerir horários alternativos da agenda disponível.
- **066 · P0 · médio** — Revalidar o horário no servidor ao gravar. Verificação: Duas telas tentando reservar o mesmo técnico recebem uma confirmação e um conflito.
- **067 · P1 · médio** — Calcular intervalo de deslocamento por região. Verificação: Sugerir folga entre cidades ou locais distantes sem alterar reservas sozinho.
- **068 · P1 · médio** — Incluir bloqueios de almoço, folga e treinamento. Verificação: O horário bloqueado não integra a lista de vagas sugeridas.
- **069 · P1 · pequeno** — Padronizar visões Dia, Semana, Mês e Técnico. Verificação: Trocar a visão mantém período, equipe e filtros aplicáveis.
- **070 · P1 · médio** — Separar sugerido, reservado e confirmado pelo cliente. Verificação: A agenda não apresenta um contato pendente como confirmação de comparecimento.
- **071 · P1 · médio** — Remarcar com histórico de motivo e impacto. Verificação: Preservar data anterior, autor, motivo e confirmação de aviso.
- **072 · P1 · médio** — Exibir capacidade por tipo de equipe e serviço. Verificação: Técnicos habilitados e equipamentos de apoio condicionam vagas sugeridas.
- **073 · P1 · médio** — Planejar retornos sem duplicar a visita. Verificação: Vincular ida de retorno à OS original e distinguir os horários.
- **074 · P1 · médio** — Importar indisponibilidade de calendário autorizado. Verificação: Sincronizar somente bloqueios necessários, sem expor título privado de eventos.
- **075 · P2 · médio** — Montar viagens por proximidade. Verificação: Sugerir sequência entre unidades e preservar a prioridade das urgências.
- **076 · P2 · médio** — Exibir previsão de atraso baseada no andamento. Verificação: Mostrar estimativa interna; nenhuma mensagem é enviada sem regra aprovada.
- **077 · P2 · médio** — Permitir janela de atendimento, não só hora fixa. Verificação: Exibir "entre 13h e 15h" sem confundir hora exata e faixa.
- **078 · P2 · pequeno** — Filtrar compromissos por cidade, contrato e serviço. Verificação: Ajustar escala e localização sem buscar manualmente unidade a unidade.
- **079 · P2 · médio** — Criar série de visitas com exceção pontual. Verificação: Mover uma data de PMOC sem alterar as demais.
- **080 · P2 · médio** — Exibir fila de encaixes aguardando data. Verificação: Ordenar por restrições, urgência e tempo de espera, com decisão do gestor.

### Ordens de serviço

- **081 · P0 · médio** — Retomar formulário incompleto no aparelho. Verificação: Voltar após fechar a tela sem criar OS nem reservar horário; em prévia para homologação.
- **082 · P0 · médio** — Aplicar proteção contra reenvio da mesma criação. Verificação: Após perda de confirmação, o reenvio reconhece a ordem original; em prévia para homologação.
- **083 · P0 · pequeno** — Focar e explicar campo obrigatório. Verificação: Ir direto ao campo faltante a partir de qualquer aba; em prévia para homologação.
- **084 · P1 · pequeno** — Exibir cliente, status e próxima pendência no cartão. Verificação: Nome tem destaque; mostrar uma pendência concreta, ex.: falta assinatura.
- **085 · P1 · médio** — Separar concluir, faturar e receber. Verificação: Encerrar visita não transforma cobrança pendente em faturada ou recebida.
- **086 · P1 · médio** — Tornar etapas da OS condicionais ao serviço. Verificação: Higienização, instalação e corretiva pedem apenas evidências pertinentes.
- **087 · P1 · médio** — Vincular ordem complementar por motivo. Verificação: Distinguir garantia, peça pendente, retorno e novo serviço.
- **088 · P1 · médio** — Manter itens de produto e serviço na mesma OS. Verificação: Consumo de material preserva unidade e liga estoque; serviço mantém mão de obra.
- **089 · P1 · médio** — Registrar motivos de pausa e cancelamento. Verificação: Diferenciar espera de peça, impossibilidade de acesso e desistência.
- **090 · P1 · médio** — Controlar aceite de serviço adicional em campo. Verificação: Registrar quem autorizou e o valor antes de executar o adicional.
- **091 · P1 · médio** — Separar observação interna do texto ao cliente. Verificação: Relatórios externos omitem anotações internas por padrão.
- **092 · P1 · médio** — Conferir antes de fechar. Verificação: Exibir fotos obrigatórias, checklist, assinatura e itens pendentes em uma lista.
- **093 · P2 · médio** — Comparar OS prevista com OS executada. Verificação: Evidenciar mudança de equipamento, materiais e duração antes da revisão.
- **094 · P2 · médio** — Permitir marcar local sem equipamento cadastrado. Verificação: Salvar a visita e abrir pendência de etiqueta quando não há identificação.
- **095 · P2 · pequeno** — Padronizar imprimir, compartilhar e baixar OS. Verificação: A mesma ordem gera canhoto curto para campo e relatório completo de escritório.
- **096 · P2 · médio** — Corrigir cadastro ou vínculo com trilha. Verificação: Ajustar cliente, unidade ou sala preservando dado anterior e autor da mudança.

### Mobile e offline

- **097 · P0 · grande** — Preparar o aparelho para atendimento sem rede. Verificação: Confirmar cache após login com uma tela indicando última atualização e o que está disponível.
- **098 · P0 · grande** — Separar rascunho, fila, erro e sincronizado. Verificação: Ações que aguardam envio descrevem o que falta e não simulam confirmação.
- **099 · P0 · grande** — Reprocessar fila sem replicar efeitos. Verificação: Perda de resposta não duplica OS, movimento de estoque ou recebimento.
- **100 · P0 · grande** — Conciliar conflitos sem sobrescrever silenciosamente. Verificação: Quando dois aparelhos editam a mesma OS, apresentar diferenças e exigir revisão.
- **101 · P0 · médio** — Bloquear falsa confirmação de pagamento offline. Verificação: Pix, cartão ou fiscal externo só aparecem como confirmados após retorno verificável.
- **102 · P1 · médio** — Abastecer a lista do técnico com as visitas do dia. Verificação: Dados essenciais, instrução de acesso e equipamentos são consultáveis offline após preparação.
- **103 · P1 · médio** — Guardar fotos pendentes por OS. Verificação: Comprimir, associar etapa e reenviar só arquivos faltantes; estimar espaço usado.
- **104 · P1 · médio** — Permitir assinatura local com indicador pendente. Verificação: Captura não vira assinatura recebida no servidor até sincronização confirmada.
- **105 · P1 · médio** — Recuperar envio interrompido após reiniciar. Verificação: A fila persiste e reapresenta falhas recuperáveis depois de fechar o navegador.
- **106 · P1 · médio** — Mostrar vínculo da fila ao usuário e empresa. Verificação: Outro login do aparelho não enxerga a fila alheia pela interface.
- **107 · P1 · médio** — Definir armazenamento e expiração para aparelhos compartilhados. Verificação: Alertar sobre itens não sincronizados antes de remover dados autorizados.
- **108 · P1 · médio** — Criar diagnóstico de contingência compreensível. Verificação: Distinguir falta de internet, sessão vencida e sistema indisponível.
- **109 · P1 · médio** — Definir nível offline por ação. Verificação: Mostrar se a ação pode consultar localmente, entrar na fila ou precisa ficar online.
- **110 · P2 · médio** — Reduzir consumo de dados em 4G. Verificação: Enviar miniaturas antes dos originais quando a visualização integral não for necessária.
- **111 · P2 · médio** — Exibir progresso por lote durante sincronização. Verificação: Usuário identifica quantidade enviada, pendente e erro com opção de tentar de novo.
- **112 · P2 · médio** — Validar impressão alternativa em campo. Verificação: Separar modelos e impressoras homologados; oferecer PDF ou impressão pelo celular se necessário.

### Equipamentos e histórico técnico

- **113 · P0 · médio** — Recusar equipamento vinculado a outro cliente. Verificação: Validar unidade, setor e sala também no servidor ao salvar a OS.
- **114 · P1 · médio** — Identificar ativo por etiqueta QR sem expor dados. Verificação: QR abre prontuário somente ao perfil autorizado ou uma página pública sem dados privados.
- **115 · P1 · médio** — Registrar marca, modelo, capacidade e tensão separados. Verificação: Busca filtra características sem inferir de descrição livre.
- **116 · P1 · médio** — Guardar foto da etiqueta com conferência. Verificação: Leitura sugerida exige confirmação; marcação "etiqueta ausente" encaminha pendência.
- **117 · P1 · médio** — Manter histórico técnico por ativo. Verificação: Consultar troca de peças, fluido, garantia e medições no passado.
- **118 · P1 · médio** — Controlar substituição e retirada do aparelho. Verificação: Guardar datas, local de origem e motivo sem fundir histórico de ativos diferentes.
- **119 · P1 · médio** — Definir pontos de medição por tipo de unidade. Verificação: Formulário adapta campos a split, cassete, piso-teto ou VRF.
- **120 · P1 · médio** — Associar documentos e manuais ao modelo correto. Verificação: Técnico acessa manual vinculado sem usar documento de equipamento parecido.
- **121 · P1 · médio** — Registrar séries repetidas com revisão. Verificação: Bloquear repetição indevida, mas permitir comparar etiquetas incompletas sem fusão.
- **122 · P1 · médio** — Acompanhar garantia por fabricante e serviço. Verificação: Calcular a partir de data e condição registradas, sem inferir validade.
- **123 · P2 · médio** — Listar passivos por equipamento. Verificação: Exibir reparos pendentes, chamados recorrentes e necessidade de substituição.
- **124 · P2 · médio** — Documentar circuitos e zonas VRF. Verificação: Relacionar condensadora, evaporadoras e áreas sem duplicar cada circuito.
- **125 · P2 · médio** — Comparar medições com o histórico do mesmo ativo. Verificação: Mostrar variação e valores fora da faixa definida; não sugerir diagnóstico conclusivo.
- **126 · P2 · médio** — Importar patrimônio de unidades públicas. Verificação: Prévia indica itens que já existem por TAG, série e unidade.
- **127 · P2 · pequeno** — Disponibilizar etiqueta térmica com tamanho parametrizado. Verificação: Conferir legibilidade impressa e leitura após instalação.
- **128 · P2 · médio** — Revisar ativos sem vínculo ou sem verificação recente. Verificação: Lista acionável para correção cadastral em ronda ou visita.

### PMOC e contratos

- **129 · P0 · médio** — Alertar visitas previstas e não executadas. Verificação: Separar remarcada, em dia, vencida e sem histórico confirmável.
- **130 · P1 · médio** — Montar calendário por equipamento e contrato. Verificação: Cobertura por unidade, ambiente e periodicidade sem copiar manualmente.
- **131 · P1 · médio** — Registrar revisão do plano com vigência. Verificação: Preservar versão executada no relatório histórico.
- **132 · P1 · médio** — Gerar evidências de cumprimento por ambiente. Verificação: Relatório agrega checklist, fotos, assinatura e visita validada.
- **133 · P1 · médio** — Separar manutenção preventiva contratual de corretivas extras. Verificação: A gestão distingue cobertura, autorização adicional e medição.
- **134 · P1 · médio** — Gestão de vigência, aditivos e escopo. Verificação: Registrar tetos, prazos, quantidades, reajustes aprovados e seus documentos.
- **135 · P1 · médio** — Acompanhar medições e aceite por competência. Verificação: Identificar o que foi executado, aceito, glosado ou pendente.
- **136 · P1 · médio** — Relacionar responsável técnico, certificado e contrato. Verificação: Gestor recebe aviso de documento vencido ou vínculo ausente.
- **137 · P1 · médio** — Distinguir indisponibilidade de equipamento na visita. Verificação: Registrar sala fechada, unidade desativada ou ativo retirado sem simular execução.
- **138 · P1 · médio** — Acompanhar reposição de visitas compensatórias. Verificação: Criação da reposição não apaga nem recalendariza indevidamente a obrigação original.
- **139 · P2 · médio** — Mapear ambientes críticos de contratos públicos. Verificação: Exibir triagem, pediatria e emergência com protocolos cadastrados.
- **140 · P2 · médio** — Consolidar histórico por prédio para o fiscal de contrato. Verificação: Limitar a dados autorizados e mostrar evidências entregues.
- **141 · P2 · médio** — Comparar carteira contratada e capacidade técnica. Verificação: Estimar demanda prevista por mês e equipe antes de assumir novos compromissos.
- **142 · P2 · médio** — Controlar peças inclusas e limites de franquia. Verificação: Mostrar consumo contratual por item sem duplicar estoque ou cobrança.
- **143 · P2 · médio** — Exportar cronograma anual com alterações rastreáveis. Verificação: O documento informa versão e períodos já aceitos.
- **144 · P2 · médio** — Permitir anexar laudo complementar à competência. Verificação: Relatório reúne a visita inicial e qualquer verificação posterior, com datas distintas.

### Orçamentos e comercial

- **145 · P0 · médio** — Versionar valores e escopo de proposta. Verificação: Proposta já enviada não muda sem revisão numerada.
- **146 · P0 · médio** — Mostrar itens, materiais e frete sem confundir o total. Verificação: Soma e arredondamento ficam auditáveis antes de compartilhar.
- **147 · P1 · médio** — Gerar orçamento com serviços e produtos mistos. Verificação: Equipamentos, instalação e material convivem com unidades e regras próprias.
- **148 · P1 · médio** — Converter proposta aprovada sem duplicar pedido ou OS. Verificação: Preservar condições e vínculo; repetir a conversão reencontra os registros criados.
- **149 · P1 · médio** — Mostrar margem estimada por item e proposta. Verificação: Custos autorizados não aparecem no PDF do cliente.
- **150 · P1 · médio** — Aprovar desconto fora da faixa por perfil. Verificação: Salvamento não contorna limite do vendedor e registra razão da exceção.
- **151 · P1 · médio** — Distinguir serviços incluídos de opcionais. Verificação: O cliente aceita opções separadamente, sem alterar automaticamente o pacote.
- **152 · P1 · médio** — Comparar alternativas por especificação. Verificação: Equivalência exige modelo/capacidade compatíveis; propostas mostram diferenças.
- **153 · P1 · médio** — Registrar justificativa de perda de proposta. Verificação: Classificar preço, prazo, concorrente, indisponibilidade ou sem retorno.
- **154 · P1 · médio** — Distinguir aceite comercial de agenda confirmada. Verificação: Cliente consegue aprovar o valor; horário é reservado só após consulta.
- **155 · P1 · médio** — Preservar o modelo A4 institucional aprovado. Verificação: Revisar apenas campos variáveis e impedir corte de descrição maior em paginação.
- **156 · P2 · médio** — Copiar proposta anterior com revisão de validade. Verificação: Estoque, custos e preços antigos entram como propostos, não confirmados.
- **157 · P2 · médio** — Planejar material e equipe a partir do escopo. Verificação: Gera estimativa operacional revisável, sem movimentar estoque no orçamento.
- **158 · P2 · pequeno** — Mostrar lista de propostas vencendo para follow-up. Verificação: Filtrar por vendedor e motivo sem disparar mensagens sem regra.
- **159 · P2 · médio** — Adicionar campo de anexos de visita e croqui. Verificação: Controlar versão e decidir se o arquivo vai junto para o cliente.
- **160 · P2 · médio** — Registrar origem da oportunidade com atribuição manual. Verificação: Distinguir WhatsApp, indicação, manutenção recorrente e licitação.

### PDV, vendas e caixa

- **161 · P0 · médio** — Aceitar pagamentos mistos com conciliação por parcela. Verificação: Pix e cartão na mesma venda mantêm valores separados e somam o total a receber.
- **162 · P0 · médio** — Distinguir registro offline de recebimento autorizado. Verificação: A venda pode ficar em fila; comprovante local não declara Pix ou cartão pago.
- **163 · P0 · médio** — Reabrir venda após interrupção sem lançar duas vezes. Verificação: Reconciliar pelo identificador da tentativa e mostrar a venda existente se confirmada.
- **164 · P1 · pequeno** — Mostrar total e troco juntos no visor do cliente. Verificação: Troco considera a parcela em dinheiro; dados internos não aparecem.
- **165 · P1 · médio** — Editar preço no PDV com duplo clique ou toque alternativo. Verificação: Regra por perfil, motivo de exceção e trilha; catálogo original permanece intacto.
- **166 · P1 · médio** — Lançar diferença autorizada como desconto. Verificação: Peça inteira continua com quantidade 1; desconto e margem ficam explícitos.
- **167 · P1 · médio** — Recuperar pedido a partir de orçamento aprovado. Verificação: Conferir itens e vencimento sem repetir a digitação.
- **168 · P1 · médio** — Imprimir comprovante e separar vias. Verificação: Permitir selecionar via do cliente, canhoto e segunda via identificada.
- **169 · P1 · médio** — Padronizar abertura, sangria, suprimento e fechamento. Verificação: Separar operador, turno e motivo de divergência entre esperado e contado.
- **170 · P1 · médio** — Confirmar troca ou devolução parcial. Verificação: Reverter apenas itens devolvidos e vincular ao pagamento e estoque originais.
- **171 · P1 · pequeno** — Mostrar miniatura e descrição curta no catálogo do caixa. Verificação: Foto cadastrada tem precedência; ilustração não substitui especificação.
- **172 · P1 · médio** — Avisar parcelamento e arredondamento antes de fechar. Verificação: A soma das parcelas bate com o total; a diferença fica visível.
- **173 · P2 · médio** — Associar atendente e técnico à venda. Verificação: Atribuir participação sem expor regras internas no recibo.
- **174 · P2 · médio** — Agrupar itens por retirada ou entrega. Verificação: Identificar pendências de entrega sem perder o estado de pagamento.
- **175 · P2 · médio** — Pesquisar etiquetas por código de barras e SKU. Verificação: Leitura inválida não adiciona outro produto parecido.
- **176 · P2 · médio** — Comparar venda, comprovante e fechamento. Verificação: Sinalizar totais ou meios divergentes para ajuste autorizado.

### Estoque, catálogo e almoxarifado

- **177 · P0 · médio** — Dar baixa na unidade correta. Verificação: Converter kg e metro por bitola usando fator cadastrado e registrar ambas as medidas.
- **178 · P0 · médio** — Controlar os efeitos de correções e cancelamentos. Verificação: Ajuste usa movimento de reversão, sem apagar rastreabilidade.
- **179 · P1 · médio** — Separar disponível, reservado e em trânsito. Verificação: OS usa reserva sem baixar saldo físico antes do consumo.
- **180 · P1 · médio** — Controlar estoque por veículo e almoxarifado. Verificação: Transferência em duas etapas diferencia saída e recebimento.
- **181 · P1 · médio** — Gerar sugestão de compra por mínimo e consumo. Verificação: Excluir inativos e considerar pedidos em aberto.
- **182 · P1 · médio** — Registrar lote e número de série quando aplicável. Verificação: Facilitar devolução e garantia do item realmente utilizado.
- **183 · P1 · médio** — Montar kits de instalação com composição revisável. Verificação: Reservar componentes e preservar bitolas e quantidades.
- **184 · P1 · médio** — Criar contagem cíclica com divergências. Verificação: Operador registra contado; supervisor vê diferenças e aprova.
- **185 · P1 · médio** — Sinalizar venda de produto incompatível com serviço. Verificação: Avisar divergência de capacidade, medida ou aplicação a partir de atributos cadastrados.
- **186 · P1 · médio** — Apontar perda, sobra ou devolução da obra. Verificação: Atualizar saldo por origem, medida e motivo autorizado.
- **187 · P1 · pequeno** — Padronizar imagem no cadastro central de produtos e serviços. Verificação: Mesma imagem é usada em PDV e seletores, com alternativa quando faltar.
- **188 · P2 · médio** — Separar catálogo de venda e material de consumo. Verificação: Um insumo pode ser usado em OS sem aparecer na vitrine de vendas.
- **189 · P2 · médio** — Acompanhar custo e margem por giro de estoque. Verificação: Distinguir custo cadastrado, custo de entrada e estimativa.
- **190 · P2 · médio** — Controlar validade de químicos e insumos sensíveis. Verificação: Avisar lote perto do vencimento, sem mover saldo automaticamente.
- **191 · P2 · médio** — Importar itens com prévia de correspondência. Verificação: Diferenciar inclusão e atualização de preço ou estoque.
- **192 · P2 · médio** — Comparar similares por código e especificação técnica. Verificação: Permitir alternativas aprovadas, sem trocar material de uma OS sozinho.

### Compras e fornecedores

- **193 · P0 · médio** — Conferir entrada por chave de XML e fornecedor. Verificação: Bloquear importação duplicada mesmo se o arquivo tiver outro nome.
- **194 · P1 · médio** — Relacionar requisição, cotação, pedido e entrada. Verificação: Gestor enxerga a origem e o saldo ainda não entregue.
- **195 · P1 · médio** — Dividir pedido entre fornecedores com análise de frete. Verificação: Comparar preço total, prazo e disponibilidade por item.
- **196 · P1 · médio** — Inspecionar quantidades recebidas antes de dar entrada. Verificação: Conferir itens faltantes, extras e defeitos de forma separada.
- **197 · P1 · médio** — Registrar tolerância e autorização de diferença. Verificação: Preço ou quantidade acima do pedido exige revisão.
- **198 · P1 · médio** — Preencher produtos do XML via correspondência validada. Verificação: NCM e descrição não sobrescrevem automaticamente o cadastro de referência.
- **199 · P1 · médio** — Criar retorno ao fornecedor com comprovante. Verificação: Vincular quantidade, motivo, transporte e crédito esperado.
- **200 · P1 · médio** — Atualizar prazo de entrega informado. Verificação: Avisar apenas a equipe e as OS dependentes que precisam de replanejamento.
- **201 · P1 · médio** — Mostrar histórico de cotação comparável. Verificação: Só comparar itens equivalentes na mesma unidade, com impostos e frete visíveis.
- **202 · P1 · médio** — Consolidar demandas de várias OS num pedido. Verificação: Cada linha preserva o vínculo com seu destino e prioridade.
- **203 · P1 · médio** — Acompanhar pedidos faturados sem recebimento. Verificação: Distinguir documento recebido, material a caminho e estoque físico disponível.
- **204 · P2 · médio** — Avaliar fornecedores por atraso e devolução. Verificação: Métricas calculadas em pedidos fechados com amostra e período visíveis.
- **205 · P2 · médio** — Registrar fabricante, distribuidor e assistência. Verificação: Cada relacionamento tem canal e política de devolução próprios.
- **206 · P2 · pequeno** — Salvar filtros de compra recorrente. Verificação: Consultar tubos por bitola ou peças por fabricante em um toque.
- **207 · P2 · médio** — Definir múltiplos de compra e embalagem. Verificação: Converter caixa fechada em unidades sem alterar a quantidade cotada.
- **208 · P2 · médio** — Guardar tabela de preço e vigência por fornecedor. Verificação: Mostrar origem e data antes de sugerir reaproveitamento.

### Financeiro e conciliação

- **209 · P0 · grande** — Separar venda, recebível e baixa. Verificação: Registro comercial não entra como recebido sem o evento de liquidação.
- **210 · P0 · grande** — Conciliar Pix, cartão e boleto por identificador. Verificação: Divergência de valor, tarifa ou data entra em fila de investigação.
- **211 · P0 · médio** — Impedir repetição de baixa financeira. Verificação: Segunda tentativa idêntica reabre baixa anterior em vez de duplicar saldo.
- **212 · P0 · médio** — Tratar estornos e chargeback como movimentos vinculados. Verificação: Preservar baixa original e mostrar diferença no caixa e na venda.
- **213 · P1 · médio** — Exibir previsto, vencido e realizado separados. Verificação: Painéis de meta e fluxo não somam previsões como caixa efetivo.
- **214 · P1 · médio** — Associar receitas e despesas a obra, contrato ou unidade. Verificação: Centro de custo admite rateio explícito e rastreável.
- **215 · P1 · médio** — Mostrar taxa de cartão e valor líquido. Verificação: Conferir bruto, taxa, data de repasse e diferença na conciliação.
- **216 · P1 · médio** — Separar capital de giro de resultado operacional. Verificação: Entrada de financiamento não vira receita, preservando movimento de caixa.
- **217 · P1 · médio** — Controlar pagamentos parciais e desconto de quitação. Verificação: Saldo remanescente e motivo aparecem antes da baixa.
- **218 · P1 · médio** — Revisar cobrança duplicada por título. Verificação: Alerta por documento de origem e parcela antes de criar cobrança.
- **219 · P1 · médio** — Acompanhar recebíveis por unidade pública pagadora. Verificação: Empenho, nota e pagamento permanecem ligados.
- **220 · P1 · médio** — Aplicar período fechado com reabertura autorizada. Verificação: Ajuste posterior registra justificativa, autor e efeito no relatório.
- **221 · P2 · médio** — Projeção de caixa por cenário. Verificação: Separar premissas, recebimentos confirmados e riscos de atraso.
- **222 · P2 · médio** — Gerar relatório de inadimplência por idade. Verificação: Exibir faixas e próximo contato; não acionar cliente automaticamente.
- **223 · P2 · pequeno** — Mostrar extrato de conta com origem do movimento. Verificação: Clicar no item abre baixa, sangria, aquisição ou ajuste correspondente.
- **224 · P2 · médio** — Importar extrato com revisão de associações múltiplas. Verificação: Um recebimento agrupado pode ser conciliado com várias parcelas identificadas.

### Fiscal e faturamento

- **225 · P0 · grande** — Validar documento antes de transmitir. Verificação: Apontar campo e orientação em vez da resposta bruta de banco ou provedor.
- **226 · P0 · grande** — Consultar documento após queda de conexão. Verificação: Verificar chave ou protocolo antes de tentar nova emissão.
- **227 · P0 · médio** — Separar rascunho, processamento, autorizado e rejeitado. Verificação: Só autorização confirmada gera documento fiscal definitivo.
- **228 · P0 · médio** — Configurar ambiente fiscal por empresa. Verificação: Homologação nunca envia documento ao ambiente de produção.
- **229 · P1 · médio** — Revisar configuração de NFS-e Nacional. Verificação: Vincular parâmetros vigentes por serviço e empresa, com confirmação do responsável fiscal.
- **230 · P1 · médio** — Auditar NCM, CFOP e unidade do cadastro. Verificação: Pendência cadastral aponta o item específico bloqueando a validação.
- **231 · P1 · médio** — Separar mercadoria e prestação no faturamento. Verificação: Apresentar os documentos aplicáveis conforme configuração e revisão fiscal.
- **232 · P1 · médio** — Controlar versões de certificados e vencimentos. Verificação: Alertar com antecedência configurada sem expor certificados ou senhas.
- **233 · P1 · médio** — Preservar XML, recibo e representação gráfica. Verificação: O registro autorizado continua íntegro mesmo se clientes e produtos mudarem.
- **234 · P1 · médio** — Tratar cancelamento, substituição e correção por fluxo distinto. Verificação: Cada ação mostra permissões, justificativa e restrições do tipo de documento.
- **235 · P1 · médio** — Vincular empenho e medição ao faturamento público. Verificação: Conferir identificação do tomador e referências exigidas antes de emitir.
- **236 · P1 · médio** — Conferir divergência entre total da venda e valor fiscal. Verificação: Mostrar composição, desconto, frete e arredondamento na mesma tela.
- **237 · P2 · médio** — Exportar pacote por competência para contabilidade. Verificação: Organizar autorizadas, canceladas e pendências com totalizadores.
- **238 · P2 · médio** — Preparar cessão de crédito com modelo timbrado padrão. Verificação: Importar apenas dados confirmados da NFS-e, preservando versão do modelo.
- **239 · P2 · médio** — Registrar comprovante de entrega fiscal ao tomador. Verificação: Separar geração de PDF da entrega efetiva pelo canal autorizado.
- **240 · P2 · médio** — Montar fila de retenções e exceções para revisão fiscal. Verificação: Não preencher alíquotas ou retenções por suposição.

### Obras e infraestrutura

- **241 · P0 · médio** — Registrar medição e alteração de escopo separadamente. Verificação: Quantidade executada não incorpora aditivo sem aprovação.
- **242 · P1 · médio** — Visualizar obra por quadra, casa, cômodo e etapa. Verificação: Abrir ponto específico de infraestrutura sem navegar por toda a obra.
- **243 · P1 · médio** — Registrar bitola e metragem prevista e instalada. Verificação: Memória de cálculo permite comparar perda e consumo de cobre.
- **244 · P1 · médio** — Medir progresso por ponto concluído. Verificação: Separar tubulação, dreno, tampa e teste, sem contar parcialmente como finalizado.
- **245 · P1 · médio** — Associar evidência fotográfica ao ponto exato. Verificação: Foto tem data, etapa e referência de local.
- **246 · P1 · médio** — Guardar aprovação de serviço fora do contrato. Verificação: Operação vê responsável, valor e data sem alterar o escopo original.
- **247 · P1 · médio** — Programar equipe, veículos e kits por frente. Verificação: Replanejar equipe sem perder os pontos comprometidos.
- **248 · P1 · médio** — Mostrar bloqueios de execução por terceiros. Verificação: Exemplo: forro, elétrica ou liberação da unidade; prazo e dono visíveis.
- **249 · P1 · médio** — Planejar entrega de materiais por fase. Verificação: Evitar levar o kit completo antes da liberação necessária.
- **250 · P1 · médio** — Apurar perdas e reaproveitamento por etapa. Verificação: Comparar metros previstos, consumidos, devolvidos e descartados.
- **251 · P1 · médio** — Gerar boletim de medição para aprovação. Verificação: Selecionar período e validar pontos e anexos antes de emitir.
- **252 · P2 · médio** — Comparar custo orçado com realizado por casa. Verificação: Mão de obra, combustível e materiais aparecem separados.
- **253 · P2 · médio** — Exportar mapa de entrega para o cliente. Verificação: Compartilhar só dados revisados e itens de sua obra.
- **254 · P2 · médio** — Manter versão de planta e fotos de referência. Verificação: Clonar apontamentos não troca croqui já utilizado como evidência.
- **255 · P2 · médio** — Criar modelo replicável de casa ou unidade. Verificação: Copiar estrutura sem compartilhar medições ou aprovações entre casas.
- **256 · P2 · médio** — Registrar inspeção e garantia da obra encerrada. Verificação: Retorno após entrega mantém vínculo ao local e termo aceito.

### Pessoas, veículos e ferramentas

- **257 · P0 · médio** — Alertar vencimento de treinamentos e credenciais. Verificação: Aviso identifica requisito da tarefa, colaborador e data verificada.
- **258 · P1 · médio** — Planejar alocação por competência técnica. Verificação: Atividades específicas exigem qualificação marcada, sem inferir pela função.
- **259 · P1 · médio** — Registrar entrega e devolução de ferramentas por veículo. Verificação: Inventário inclui responsável, estado e motivo de falta.
- **260 · P1 · médio** — Controlar calibração de instrumentos. Verificação: Impedir que instrumento fora da validade apareça como apto em laudo.
- **261 · P1 · médio** — Criar checklist de saída e retorno do veículo. Verificação: Quilometragem, itens obrigatórios e ocorrências ficam com o turno.
- **262 · P1 · médio** — Manter custódia de EPI com histórico. Verificação: Trocas, devoluções e pendências aparecem sem expor dados de RH ao técnico.
- **263 · P1 · médio** — Definir disponibilidade por férias, licença e plantão. Verificação: Agenda respeita bloqueios registrados sem expor motivo particular.
- **264 · P1 · médio** — Rever permissões quando colaborador muda de equipe. Verificação: Alteração exige revisão dos módulos que passam a ficar visíveis.
- **265 · P1 · médio** — Integrar ponto em campo com contingência. Verificação: Apontamento local tem data e motivo e aguarda conferência quando necessário.
- **266 · P1 · médio** — Separar rota planejada e deslocamento registrado. Verificação: Coleta limitada ao trabalho autorizado e visível ao colaborador.
- **267 · P1 · médio** — Agendar revisão, documento e manutenção de frota. Verificação: Veículo vencido ou indisponível deixa de ser sugerido.
- **268 · P2 · pequeno** — Exibir responsável atual por ativo de uso compartilhado. Verificação: Evitar procurar ferramenta ou instrumento em carros diferentes.
- **269 · P2 · médio** — Registrar troca de turno com checklist curto. Verificação: Pendências de ferramentas e visitas acompanham a passagem de responsabilidade.
- **270 · P2 · médio** — Apurar renovação de treinamentos em lote. Verificação: Identificar prazos por equipe sem emitir certificado sem evidência.
- **271 · P2 · médio** — Acompanhar avarias e ocorrências com foto. Verificação: Registrar cuidado e ação corretiva sem baixar o patrimônio automaticamente.
- **272 · P2 · médio** — Padronizar apontamento de tempo e retrabalho. Verificação: Separar atendimento, deslocamento, espera e correção de retorno.

### Licitações e propostas públicas

- **273 · P0 · médio** — Validar documentos item a item antes da decisão. Verificação: Mostrar exigência, trecho e página do edital, evidência e pendência.
- **274 · P0 · médio** — Alertar retificações e divergências de prazo. Verificação: Preservar as duas fontes e bloquear alerta de "confirmado" se estiverem em conflito.
- **275 · P0 · médio** — Conferir atestados por TR, quantidade e tecnologia. Verificação: Somar somente experiências aceitas; não pressupor que split vale como VRF.
- **276 · P1 · médio** — Priorizar manutenção, higienização, PMOC e instalação. Verificação: Separar serviços de vendas de aparelhos e usar raio geográfico configurável.
- **277 · P1 · médio** — Unificar oportunidades duplicadas por identificador oficial. Verificação: Mostrar mesmo edital em PNCP, Compras.gov ou portal de origem sem contar duas vezes.
- **278 · P1 · médio** — Distinguir prazo da proposta, disputa e entrega. Verificação: Exibir data, hora, fuso e link oficial de cada etapa.
- **279 · P1 · médio** — Calcular composição com deslocamento, imposto, peças e equipe. Verificação: Mostrar margem e preço mínimo interno sem enviar lance automaticamente.
- **280 · P1 · médio** — Gerar dossiê de certidões com validade na data da sessão. Verificação: Documento vencido ou insuficiente impede status interno de "pronto".
- **281 · P1 · médio** — Pré-preencher planilha de proposta para conferência humana. Verificação: Unidade, preço, marca e lote são revisados antes de qualquer envio.
- **282 · P1 · médio** — Impedir mistura entre versões do edital e seus anexos. Verificação: Análise registra a versão aplicável e o histórico de correções.
- **283 · P1 · médio** — Usar checklist de visita técnica e declarações. Verificação: Separar exigência obrigatória, facultativa e não identificada.
- **284 · P1 · médio** — Controlar diligências com responsável e prazo. Verificação: Documentos e justificativas viram pendências de resposta, sem envio automático.
- **285 · P2 · médio** — Construir trilha de decisão participar ou não. Verificação: Registrar margem, capacidade e condições que motivaram a decisão.
- **286 · P2 · médio** — Verificar situação da fonte do radar. Verificação: Indicar portais indisponíveis e última leitura, sem tratá-los como sem oportunidades.
- **287 · P2 · médio** — Simular preço e lances para decisão manual. Verificação: Respeitar intervalo e tetos carregados de fonte oficial; aprovação e envio permanecem humanos.
- **288 · P2 · médio** — Converter vitória em contrato e agenda de entregas. Verificação: Adjudicação, assinatura e ordem de fornecimento ficam em estados separados.

### Documentos e portal do cliente

- **289 · P0 · médio** — Impedir que links externos exponham dados de outro cliente. Verificação: Link é restrito ao documento, à unidade e à finalidade autorizada.
- **290 · P1 · médio** — Criar página de acompanhamento da OS. Verificação: Cliente vê etapa, horários confirmados e documentos liberados.
- **291 · P1 · médio** — Confirmar ou pedir remarcação em link validado. Verificação: Solicitação de mudança entra na fila; novo horário não é garantido antes de validar.
- **292 · P1 · médio** — Padronizar relatório, canhoto e comprovante. Verificação: Escolher impressão A4 ou térmica sem recompor os dados manualmente.
- **293 · P1 · médio** — Versionar modelos e preservar documentos emitidos. Verificação: Mudança de logo ou texto não altera arquivos já assinados.
- **294 · P1 · médio** — Exibir autenticação de laudos por QR. Verificação: Página de conferência mostra só dados mínimos e estado de autenticidade.
- **295 · P1 · médio** — Marcar documento cancelado e rascunho. Verificação: Marca visível impede confundir prévia com documento final.
- **296 · P1 · médio** — Gerar termo de aceite com trilha. Verificação: Registrar documento aceito, data e método autorizado.
- **297 · P1 · médio** — Distinguir arquivo privado e anexo compartilhável. Verificação: Técnico não compartilha fotos ou observações internas por padrão.
- **298 · P1 · médio** — Mostrar documentos por unidade para clientes com vários locais. Verificação: Contato autorizado filtra e baixa apenas suas unidades.
- **299 · P2 · médio** — Exportar histórico consolidado por período. Verificação: Cliente pode obter OS e comprovantes permitidos em pacote organizado.
- **300 · P2 · médio** — Mostrar visualização otimizada de PDF no celular. Verificação: Abrir sem baixar integralmente quando houver prévia disponível.
- **301 · P2 · médio** — Anotar rejeição de medição com motivo claro. Verificação: Usuário autorizado aponta linha, setor e correção esperada.
- **302 · P2 · médio** — Reemitir via com identificação de cópia. Verificação: Não alterar numeração, data de emissão nem arquivo original.
- **303 · P2 · médio** — Dar acesso temporário a parceiro autorizado. Verificação: Após a validade, link não pode mais abrir o documento.
- **304 · P2 · médio** — Capturar avaliação curta após conclusão verificada. Verificação: Limitar lembretes e evitar pesquisa para OS cancelada ou ainda pendente.

### Relatórios e análise

- **305 · P0 · médio** — Identificar de onde vem cada total. Verificação: Relatório concilia contagem e valor com os registros detalhados.
- **306 · P1 · médio** — Unificar corte de data e fuso nos relatórios. Verificação: Mesmo período compara corretamente agenda, OS, venda e caixa.
- **307 · P1 · médio** — Registrar filtros e versão junto à exportação. Verificação: Arquivo exportado informa sua abrangência e origem.
- **308 · P1 · médio** — Medir duração de etapas por serviço e equipe. Verificação: Calcular tempo de atendimento sem confundir espera com execução.
- **309 · P1 · médio** — Relatar visitas que exigiram retorno. Verificação: Separar falta de peça, reabertura de garantia e correção técnica.
- **310 · P1 · médio** — Acompanhar conversão de proposta por faixa de valor. Verificação: Excluir revisões duplicadas e identificar o estágio onde perdeu.
- **311 · P1 · médio** — Comparar taxa de primeira resolução por equipamento. Verificação: Usar OS vinculadas e janelas de observação equivalentes.
- **312 · P1 · médio** — Exibir margem por contrato descontando custo direto. Verificação: Evidenciar dados incompletos em vez de assumir custo zero.
- **313 · P1 · pequeno** — Guardar modelos de relatório mais usados pela gestão. Verificação: Abrir com filtros reutilizáveis sem alterar o modelo da equipe.
- **314 · P1 · médio** — Comparar agenda planejada e execução por região. Verificação: Mostrar deslocamentos, durações e eventuais registros sem data.
- **315 · P2 · médio** — Construir relatório de garantia e custo de retrabalho. Verificação: Reunir materiais, visitas e efeito financeiro.
- **316 · P2 · médio** — Monitorar estoque parado e giro por categoria. Verificação: Excluir reservas e distinguir peça estratégica de encalhe.
- **317 · P2 · médio** — Gerar projeção de demanda de PMOC por mês. Verificação: Usar vigências e periodicidades verificadas como premissas.
- **318 · P2 · médio** — Programar geração interna de relatório mensal. Verificação: Lista arquivos prontos com restrições de acesso e sem envio externo automático.
- **319 · P2 · médio** — Permitir comparação entre filiais com permissão. Verificação: Filiais são mostradas só a quem já pode consultá-las.
- **320 · P2 · médio** — Medir erros de cadastro que impedem faturar. Verificação: Mostrar frequência e exemplos anonimizados para atacar a causa.

### Segurança, suporte e integrações

- **321 · P0 · grande** — Validar isolamento entre empresas em cada operação. Verificação: Testar leitura, escrita, exportação e impressão com contas de empresas diferentes.
- **322 · P0 · grande** — Testar restauração de backup antes de precisar dele. Verificação: Restaurar em ambiente isolado e conferir OS, financeiro e fiscal.
- **323 · P0 · grande** — Criar alarme para falhas de integração e fila parada. Verificação: Detectar repetição, atraso persistente e ausência de confirmação sem vazar conteúdo.
- **324 · P0 · grande** — Usar versões controladas para publicação e reversão. Verificação: Homologar com dados fictícios, verificar após publicar e preservar caminho de reversão.
- **325 · P0 · médio** — Restringir operações críticas por função. Verificação: Cancelar, faturar, baixar e exportar exigem permissões distintas e auditadas.
- **326 · P0 · médio** — Registrar operações sensíveis com origem e resultado. Verificação: Mostrar autor, dado anterior, novo estado e falha sem expor credenciais.
- **327 · P1 · médio** — Criar alertas de sessão e acesso anômalo. Verificação: Responsável vê evento, empresa e botão de revogar sessão.
- **328 · P1 · médio** — Testar fluxos reais antes de liberar versão. Verificação: WhatsApp → agenda → OS → estoque → cobrança → fiscal com dados fictícios.
- **329 · P1 · médio** — Definir política de retenção de dados e anexos. Verificação: Limpeza preserva obrigações e pendências, com trilha de decisão.
- **330 · P1 · médio** — Integrar pagamentos e equipamentos por interfaces homologadas. Verificação: Validar portas, modelos e permissões antes de oferecer impressão ou ação de cobrança.
- **331 · P1 · médio** — Fornecer página de saúde operacional. Verificação: Exibir último sucesso de WhatsApp, banco, fiscal e storage, sem revelar segredos.
- **332 · P1 · médio** — Criar importação com análise e modo simulação. Verificação: Permitir corrigir arquivo e validar mudanças antes de aplicar.
- **333 · P1 · médio** — Reforçar acesso administrativo com MFA. Verificação: Aprovação ou alteração de permissões exige sessão confiável.
- **334 · P2 · médio** — Medir desempenho em equipamentos reais de campo. Verificação: Monitorar tempo para abrir próxima OS em 4G e tempo para imprimir no balcão.
- **335 · P2 · médio** — Criar fluxo seguro de atendimento ao erro. Verificação: Código para suporte, passos de resolução e possibilidade de anexar registro sem PII.
- **336 · P2 · médio** — Documentar responsável e rota de contingência por integração. Verificação: Cada dependência crítica tem dono, manual de falha e condições de retomada.
