# ProAR IA — roteiro de 100 melhorias
Data: 26/12/2026. Meta de produto: resolver até 90% dos atendimentos elegíveis com segurança. 
O percentual é uma meta, não um resultado medido. Nenhum item é considerado entregue em produção apenas porque consta neste roteiro.
A PR #723 é a base em homologação. Os recursos já existentes devem ser reaproveitados e auditados, sem duplicar módulos.

## Ordem de implantação e critérios
A. Fundação: identificar empresa, conta e cliente; contexto verificado, consentimento, prioridade de risco, permissões e entrega rastreável. 
B. Atendimento técnico e comercial: dúvidas, mídia, acervo, catálogo, cálculo, proposta; nunca inventar diagnóstico, preço, estoque, garantia ou disponibilidade.
C. Operações: agenda, confirmação explícita, OS idempotente, acompanhamento e retorno; versão e estado da operação conferidos antes de executar.
D. CRM e pós-venda: ciclo de atendimento, consentimento, histórico, campanhas e pagamentos verificados. 
E. Supervisão: qualidade, métricas, aprendizagem revisada e redução de transferências, sem substituir revisão humana necessária.
Cada fase exige testes de regressão e integração, teste de interface, comparação com produção e autorização para publicar/ativar. 
Nunca usar um cliente real em testes de disparo ou criar OS/financeiro de teste em produção.
Legenda: [ ] verificar/reaproveitar/implementar/homologar. A marcação só é atualizada com evidência de homologação.

## Conversação
- [ ] 01. Interpretar erros, linguagem informal e abreviações.
- [ ] 02. Usar contexto recente confirmado.
- [ ] 03. Entender informação fragmentada em várias mensagens.
- [ ] 04. Interpretar áudio transcrito.
- [ ] 05. Reconhecer etiquetas e equipamentos em fotos.
- [ ] 06. Reconhecer correções de informações.
- [ ] 07. Separar solicitações de equipamentos diferentes.
- [ ] 08. Reconhecer intenção sem menu.
- [ ] 09. Evitar saudações e perguntas repetidas.
- [ ] 10. Ajustar tom ao perfil e à urgência.

## Cliente
- [ ] 11. Buscar cadastro pelo telefone exato.
- [ ] 12. Reconhecer cliente recorrente.
- [ ] 13. Detectar cadastro duplicado.
- [ ] 14. Consultar OS abertas sem expor pesquisa.
- [ ] 15. Consultar histórico após verificar titular.
- [ ] 16. Identificar equipamentos vinculados.
- [ ] 17. Consultar garantia vigente.
- [ ] 18. Reconhecer contratos/PMOC.
- [ ] 19. Identificar unidades, filiais e setores.
- [ ] 20. Atualizar cadastro após confirmação.

## Técnico
- [ ] 21. Consultar acervo em linguagem natural.
- [ ] 22. Validar código com marca/modelo exato.
- [ ] 23. Reconhecer foto do visor.
- [ ] 24. Interpretar LEDs de manual homologado.
- [ ] 25. Triagem guiada por sintomas.
- [ ] 26. Indícios de risco elétrico e encaminhamento.
- [ ] 27. Orientações iniciais seguras.
- [ ] 28. Distinguir hipótese de diagnóstico confirmado.
- [ ] 29. Solicitar fotos úteis ao problema.
- [ ] 30. Resumo técnico para OS.

## Comercial
- [ ] 31. Consultar preços vigentes.
- [ ] 32. Consultar disponibilidade de estoque.
- [ ] 33. Recomendar equipamento com dados do ambiente.
- [ ] 34. Calcular orçamento por quantidade/material.
- [ ] 35. Selecionar tabela autorizada para cliente.
- [ ] 36. Informar condições de pagamento verificadas.
- [ ] 37. Calcular parcelas.
- [ ] 38. Gerar PDF padronizado.
- [ ] 39. Receber aprovação expressa do cliente.
- [ ] 40. Converter orçamento aprovado em OS idempotente.

## Agenda
- [ ] 41. Consultar disponibilidade real.
- [ ] 42. Selecionar profissional habilitado.
- [ ] 43. Considerar duração registrada.
- [ ] 44. Organizar região com localização confirmada.
- [ ] 45. Respeitar disponibilidade, férias e expediente.
- [ ] 46. Oferecer horários alternativos.
- [ ] 47. Confirmar serviço, local, data e hora.
- [ ] 48. Agendar após aceite explícito.
- [ ] 49. Reagendar mesma OS autorizada.
- [ ] 50. Lista de espera por vaga.

## Execução
- [ ] 51. Lembrete de agendamento.
- [ ] 52. Confirmar presença.
- [ ] 53. Avisar técnico a caminho com status real.
- [ ] 54. Consultar status da OS.
- [ ] 55. Avisar pendência de peças.
- [ ] 56. Explicar atrasos confirmados.
- [ ] 57. Enviar relatório somente ao destinatário autorizado.
- [ ] 58. Retorno e garantia.
- [ ] 59. Registrar informação nova durante execução.
- [ ] 60. Notificar conclusão real.

## Financeiro e relacionamento
- [ ] 61. Classificar solicitação financeira.
- [ ] 62. Consultar cobrança com titularidade.
- [ ] 63. Segunda via de título Pix/boleto.
- [ ] 64. Confirmar pagamento após conciliação.
- [ ] 65. Vencimentos e condições autorizadas.
- [ ] 66. Enviar NFS-e emitida ao destinatário autorizado.
- [ ] 67. Pesquisa de satisfação.
- [ ] 68. Reclamações prioritárias.
- [ ] 69. Lembretes de manutenção conforme periodicidade aplicável.
- [ ] 70. Renovação contratual com autorização.

## CRM e canais
- [ ] 71. Oportunidades de conversas qualificadas.
- [ ] 72. Funil por eventos confiáveis.
- [ ] 73. Segmento e potencial de leads.
- [ ] 74. Orçamentos pendentes.
- [ ] 75. Follow-up com consentimento e frequência.
- [ ] 76. Motivo de perda confirmado.
- [ ] 77. Histórico omnicanal por identidade confirmada.
- [ ] 78. Autonomia por conta WhatsApp isolada.
- [ ] 79. Interpretação de anexos relevantes e autorizados.
- [ ] 80. Resumo para equipe.

## Aprendizado e confiabilidade
- [ ] 81. Dúvidas frequentes revisadas.
- [ ] 82. Respostas humanas aprovadas como conhecimento.
- [ ] 83. Detectar catálogo desatualizado.
- [ ] 84. Detectar respostas que não resolveram.
- [ ] 85. Versionar conhecimento.
- [ ] 86. Simular fluxo antes de ativar.
- [ ] 87. Cenários fictícios inesperados.
- [ ] 88. Nível de confiança baseado em evidência.
- [ ] 89. Encaminhar fora do conhecimento disponível.
- [ ] 90. Auditoria de decisões e operações.

## Supervisão
- [ ] 91. Atendimento resolvido autonomamente com evidência.
- [ ] 92. Indicador de transferência humana.
- [ ] 93. Motivo da transferência.
- [ ] 94. Priorizar urgentes/atrasados.
- [ ] 95. Monitorar conexões WhatsApp e e-mail.
- [ ] 96. Recuperar falhas sem duplicação.
- [ ] 97. Pausar ao assumir conversa.
- [ ] 98. Retomar de forma controlada.
- [ ] 99. Isolar empresas e permissões.
- [ ] 100. Relatório de oportunidades para reduzir atendimento manual.

## Medição
Distinguir respostas produzidas, aceitas, entregues, resolvidas, aguardando confirmação e transferidas. Uma resposta enviada não comprova solução. 
Exibir denominador e escopo, excluindo grupos, origem incerta e opt-out; identificar amostras parciais. A meta de 90% só pode ser comparada com medida validada de resolução, não com taxa de mensagens respondidas.

## Evidências verificadas em homologação de código
26/12/2026 — HEAD 694fa2adc95674aefebcdd79245184c700b9b697: GitHub Actions 1.675/1.675, sem vulnerabilidades detectadas; preview Vercel READY, /api/health e /atendimento 200 e /api/atendimento/ia-audit sem sessão 403. Nenhuma homologação autenticada/ativação real está comprovada.
- 02–03, 06–09, 25–30: contexto verificado de sintomas, fragmentos em sequência, origem/conta, correções e novo equipamento separados; interpretação documental exige modelo exato. Testes `proar-technical-dialogue.test.mjs`; áudio e OCR de mídia real ainda exigem validação própria.
- 11, 13–14: consulta interna de cadastro e OS pelo telefone canônico, status e vínculo explícito; teste `proar-inbound-customer.test.mjs`. Não comprova titularidade; não grava novo cliente.
- 31, 35, 41, 43, 45, 47–48: serviço/tabela autorizados, janela de horário, confirmação explícita, CAS e revalidação; testes `proar-autonomous-continuity.test.mjs`, `proar-autonomous-simulation.test.mjs`. Apenas canal original; não comprova habilitação técnica específica por equipamento nem execução em produção.
- 81–82, 86–87: FAQ revisada, catálogo de simulações fictícias; aprendizado curado, não treinamento automático nem garantia de solução.
- 91–92: cobertura de resposta entregue, exceções, revisão humana e agendamento comprovado em `proar-ia-coverage.test.mjs`. Ainda não mede a taxa de resolução de todos os tipos de demanda, nem todos os canais.
- 78, 90, 93–99: painel de prontidão por número e supervisão contextual; WhatsApps adicionais continuam assistidos, sem envio autônomo. A validação de transporte ao vivo está pendente.
- 46: HEAD d9c11e4, 1.678/1.678 testes, preview 200/200/403. Alternativas de horários consultadas no ERP, sem reservar. Escolha 1/2 só de resposta aceita e verificada; nova oferta revalida agenda, preço e endereço; confirmação posterior separada. Somente próximos dias consultados e profissionais ativos.

A sequência avança por evidência, sem duplicar componentes já existentes. Antes da ativação, testar com número de teste autorizado, revisar permissões/consentimento e conferir entrega real; não afirmar que todo o roteiro está concluído.

- 30 e 80: resumo interno de encaminhamento reconstituído do trecho verificado, campos relatados, informações pendentes e prioridade; sem reutilizar ficha obsoleta, sem copiar dados financeiros/credenciais reconhecidos e sem compartilhar automaticamente. Testes aguardando CI; operador precisa revisar.

- 92–93 e 100: registro por turno de continuidade ou encaminhamento, distribuição de motivos para melhoria dos fluxos e cobertura sem apagar revisão humana anterior. Espera pela escolha de horário não é transferência. Motivos antigos não comprovados ficam fora da distribuição; CI pendente.

## 26/12/2026 — checkpoint de produção e sequência
- PR #723 publicada: commit 7bbde64abf567fe3bdbd35495746bbeb0a2c64c9, 1.703 testes aprovados, sem vulnerabilidades; home, Atendimento, Mobile e Automações acessíveis. Simulador técnico executado com sessão de administrador: confirmação fictícia e exclusividade do primeiro responsável. Não foi transmitida mensagem real pelo novo fluxo.
- Dos primeiros 50 itens, há evidência de código/testes relacionados aos itens 02, 03, 06–09, 11, 13–14, 25–30, 31, 35, 41, 43, 45–48 (23 itens). Isso não constitui conclusão integral: ainda precisamos conferir a operação real por conta, e o índice de 90% não foi medido.
- PR #724 avança 01: normalização conservadora de abreviações e erros comuns, classificação de intenção, segurança e respostas curtas vinculadas à pergunta anterior. Preserva texto, dados cadastrados e códigos originais. Testes de regressão adicionados, CI pendente.
- PR #724 avança 78, 80, 96 e 97: reserva do histórico do retorno técnico, reconhecimento de aceite do provedor, reconciliação de eco e proteção contra duplicidade. Não está ligado ao webhook e não faz envio real.
- A partir daqui, seguir numericamente as lacunas, sem reimplementar recursos comprovados: 04 áudio com transcrição validada; 05 etiqueta fotográfica sem inferência; 10 tom por empresa; 12, 15–20 identificação e histórico, titularidade, equipamentos, garantia, contrato e unidade; demais grupos conforme lista. As primeiras 50 são um checkpoint intermediário, não o fim do plano. Em cada item, separar desenvolvimento, teste de domínio, homologação autenticada e ativação por canal. Não marcar uma funcionalidade concluída por existir uma tela.

### Checkpoint #724 em desenvolvimento
- HEAD 11168c0, CI 52039428456: 1.730 testes de domínio aprovados, zero falhas/vulnerabilidades; build interrompido por novos commits. NÃO é homologação integral nem publicação. V4 e V5 são adaptadores e evidência revisável, sem rota/ativação real; V12, V15–19 consulta interna com vínculos explícitos e permissões; V20 proposta CAS-ready de alteração de contato/endereço, sem gravação conectada.
- V21–24: referência primária SEMP TCL, manual 810506LO (capa, p.31, p.32–34), https://blobmarketingsemp.blob.core.windows.net/website/2023/07/MANUAL_TCL_TAC-09_24CSA_CHSA.pdf#page=31. Cobertura do sinal do display interno apenas nos modelos explicitamente listados. Sequências de LEDs independentes, cores, série ou versão não conferida não recebem interpretação. Consulta natural reconhece marca/código e conserva sufixos. V23 ainda depende de ligar a evidência revisada da foto ao fluxo com autorização. Testes em andamento.

- Checkpoint #724 HEAD b9a4dc2d747c3add14ccf9d69e8c8c7b717d9392 (CI 52040784832): 1.736/1.736 testes, zero falhas e vulnerabilidades detectadas, typecheck, lint, build, smoke e fixtures PDF/OCR aprovados; preview dpl_Bzvs5htnFreh31gZiuH8rmPuwrea READY, health confirmou commit e ambiente preview, Atendimento e Mobile HTTP 200, simulador sem sessão 403. A consulta natural continua solicitando um código/modelo quando há ambiguidade. V32/V34–35 cálculo de cotação e estoque registrado testados, sem reserva. Homologação autenticada e publicação ainda pendentes.
- V33: estimativa preliminar para um cômodo residencial comum com área, altura, ocupação, eletrônicos e sol confirmados. Fonte LG Brasil, publicação 22/01/2026: https://www.lg.com/br/sobre-a-lg/press-media/como-calcular-a-potencia-ideal-do-ar-condicionado/ (conferida 26/12/2026). Limites operacionais conservadores, encaminhar casos complexos, não selecionar modelo nem prometer capacidade definitiva. Tela de apoio e rascunho revisável, sem envio automático.
- V36–37: condições comerciais explicitamente autorizadas no perfil por empresa e tabela; não há condição padrão nem fallback para outra tabela. Parcelas de cartão calculadas em centavos sem perda, total final informado, outros métodos sem parcelamento nem vencimento presumido. Cotação revalidada e expira em cinco minutos; troca de contexto limpa dados e confirmação. Não gera cobrança, pagamento, OS, estoque ou envio. Novas alterações aguardam CI e validação na interface.

- Checkpoint #724 HEAD 25bbd701029f1eaff22f72a1bf86235dc60fa45a, CI 52042142517: 1.742 testes aprovados, zero falhas ou vulnerabilidades detectadas, build/fixtures aprovados; preview dpl_CNudBThPsgUqnoKvHL4br2Bj7PZj READY, health exato, Atendimento/Mobile 200, simulador sem sessão 403. V33 e V36–37 código e regressões verificados; configurações comerciais reais e interface autenticada não homologadas.
- V38–40: reaproveitado o link público do orçamento existente, agora vinculado ao registro salvo da empresa, cadastro exato, versão dos itens, condições financeiras, validade e token rotativo quando o orçamento muda. Proposta A4 imprimível / salvável como PDF pelo navegador, com razão/nome e CNPJ do cadastro; nenhuma mensagem foi enviada. Aceite explícito do cliente para versão apresentada, persistência otimista (sem sobrescrever decisão concorrente), registro interno exige resposta vigente. Aprovação gerencial não equivale ao aceite do cliente. Conversão manual persistida em OS exige aceite, cliente exato e versão de link quando utilizada, além das proteções anteriores contra duplicidade e divergência de valor. Não criou OS real; automação de conversão e PDF idêntico ao padrão visual oficial ainda requerem homologação. CI pendente.

- Central de Atendimento (V38–39 e V74): consulta interna de orçamentos já registrados, somente pelo cadastro único/ativo vinculado ao telefone exato e conta WhatsApp comprovada antes e depois da busca, com permissões comercial e clientes. Lista compacta e atalho ao registro oficial do ERP, sem expor links públicos, dados de cobrança, margem ou notas; rascunho de status só após confirmar cliente/unidade e consulta vigente (5 minutos), sem incluir valor automaticamente. Registros similares sem vínculo e duplicidades sinalizados. Três novos testes; CI integral pendente.

- Checkpoint #724 169e2e2945ea6e41d919a63a1644fc61f36984b1, CI 52044860392: 1.748/1.748 testes, zero falhas e vulnerabilidades, build, smoke e fixtures aprovados. Preview dpl_ArHHopyQEokkKRK1aUMwcpUb7X6U READY, health exato, Atendimento/Mobile 200, simulador sem sessão 403. Corrigida validação da data e preservado sigilo: custos internos detalhados não aparecem na proposta pública; apenas ajuste agregado necessário para reconciliar total. Nenhuma publicação.
- V42: tipo de atendimento exigido por cada serviço deve ser explicitamente configurado no perfil autônomo da empresa. Seleção de horários filtra competências registradas dos técnicos ativos, identificação única, função e expediente; ausência/incompatibilidade impede oferta e encaminha para revisão, sem impedir consulta comercial. Revalida o mesmo tipo e a mesma competência antes de gravar OS, preservando tipo confirmado e sem inferir certificações NR ou autorização legal. Simulador usa técnico fictício com configuração correspondente e informa quando não há mapeamento. Testes adicionados, CI pendente; nenhuma configuração real ativada.

- V44: agenda autônoma reaproveita o planejamento por competência e região cadastrada. Para o mesmo horário, prioriza profissional com atendimento adjacente na mesma cidade/UF confirmada e depois menor carga de agenda. Não deduz local por nome ou endereço incompleto, nem estima distância/ETA. Bloqueia sobreposição, horário ambíguo e troca entre cidades comprovadamente diferentes sem intervalo; revalida o profissional e o horário no aceite. Rotas são sugestões, não reservas. Testes adicionados em branch de continuação isolada para não interromper o CI da V42; integração/validação pendentes.

- Checkpoint #724 eb55edb6e464a18e04d35193672bc62f5ff9de0d, CI 52046506289: 1.755 testes aprovados, zero falhas/vulnerabilidades, build/smoke/PDF/OCR aprovados. Preview dpl_HNmf6bMrNHB9rDdEg9gtGTVEHiTD READY, health exato, Atendimento e Mobile 200, simulador protegido 403 sem sessão. V42–44 testados; não houve ativação nem agendamento real.
- V49: piloto de reagendamento desabilitado por padrão, ativação separada por empresa. Para uma OS futura e não iniciada criada antes pela ProAR IA, exige referência única, telefone/cadastro, endereço informado e nova data/hora; mantém serviço, cliente, valor e identificador da OS. Oferta expira em 20 minutos, cliente deve confirmar explicitamente, revalida competência/região/agenda e fingerprint da OS original, gravação CAS reutiliza operação existente. Repetição reconhece a mesma OS, não abre outra. Formato inicial estruturado; pedidos livres ou registros legados permanecem com equipe. Testes novos; CI pendente. Nenhum envio ou alteração real.

- 49: CI 52047445340, 1.757/1.757, zero falhas e vulnerabilidades; preview confirmado, sem ativação. 50: piloto opt-in de lista de espera, consentimento explícito no último retorno aceito, reconsulta da agenda, tarefa interna única e cancelamento no opt-out; sem reserva/disparo de encaixe. CI e homologação pendentes.

- V51–52: confirmação de presença segue mecanismo existente e passa a exigir comprovante do envio aceito, conta física/instância original e destinatário exato; registros antigos sem prova ficam para revisão, não autorizam alteração automática. V53–56 e 60: consulta de andamento com origem conferida antes/depois, status conhecidos e rascunho revisado por atendente (5 min), sem inventar ETA/causa de atraso/material/pagamento. Não realiza avisos proativos; homologação e confirmação real pendentes.

- V57–59: atalho contextual à OS/relatório e histórico de garantia, sem compartilhar documento ou prometer cobertura. Nota interna de novo relato durante execução, revisão explícita por funcionário autorizado, evento original e conta conferidos, vínculo único cliente/OS, idempotência e CAS nativa; não muda status/preço/agenda e nunca envia mensagem. Texto sensível identificado, mídia e mensagens alteradas/antigas ficam fora. Testes sintéticos novos; CI/homologação pendentes. Envio direto de relatório ainda não implementado neste fluxo.

- V61–66: classificação financeira e consulta interna autorizada por empresa, acesso financeiro/fiscal, conta verificada antes/depois e cliente único. Títulos por cliente/OS vinculados, saldo nominal em centavos, baixa distinta de conciliação com evidência de extrato, estornos e divergências conferidos; não usa nome, Pix, dados bancários, chave fiscal nem tokens. NFS-e somente se registro emitido/autorizado com número/valor/data. Rascunho após titularidade confirmada, validade 5 min; atalhos ao ERP para segunda via. Nenhuma cobrança/NFS-e emitida ou documento enviado automaticamente; ainda requer integração de artefato autorizado para envio direto. CI pendente.

- V68: reclamação explícita ou serviço não resolvido recebe acolhimento e encaminhamento prioritário, separado de risco elétrico. Não repete orçamento, abre OS ou promete prazo; bloqueia menu/FAQ e preço/agendamento autônomos nesse turno. Mensagem negativa genérica e avaliações positivas não viram reclamação. Reaproveita fila, pausa e transferência; CI pendente.

- V67/69/70: painel de pós-venda por cliente e origem comprovados, consulta de NPS existente por snapshot/registro únicos e conta/prontuário, sem revelar token nem comentário; resposta baixa sinaliza revisão prioritária. Lembrete preventivo exige autorização e data real coincidente com OS concluída; PMOC/contratos com término explícito e acesso específico, sem inferir renovação. Atalhos para equipe revisar. Não houve envio nem alteração contratual. Testes pendentes.

- V71–77: CRM por origem física comprovada e conta atual; oportunidades excluem mensagens antigas sem prova, editadas/ocultas e reclamações. Rascunhos novos vinculam origem, conversão exige mesma conta/cliente e aceite vigente. Score explicável por dados informados (não probabilidade); etapas exatas de OS e pagamento conciliado quando autorizado; recuperação 2/24/72h exige envio aceito e referência, consentimento, sem resposta posterior ou tarefa pendente. Motivo de perda só registrado explicitamente, distinguindo equipe e cliente. V74 consulta de orçamentos já disponível. Caixa principal identificada; histórico omnicanal completo ainda não integrado. Testes pendentes.

- V04/05/23/79: conectadas transcrição e leitura de foto ao copiloto das contas WhatsApp (principal/adicionais). Piloto desativado por padrão, chave própria validada, autorização explícita do anexo, conta/instância/evento/provedor conferidos antes/depois, revisão assinada e válida por 5 min com CAS, sem alterar mensagem original, diagnóstico, cadastro, agenda ou resposta. Campos ilegíveis vazios, áudio revisável pelo atendente. Nenhum acesso real à IA de clientes neste desenvolvimento. CI e homologação autenticada pendentes.
  Reserva de análise por mensagem (10 min) impede custo duplicado concorrente; somente metadados no registro da conversa.

- V78/80/96/97: ponte técnica com binding real em webhooks autenticados (principal/adicionais), desligada por variável de ambiente até homologação. Alerta interno com protocolo; responsável registrado assume via comando, confirmação prepara envio, reserva CAS no histórico original, revalidação da conta/posse/opt-out e envio idempotente por origem verificada; só limpa pendência após aceite registrado no histórico e CAS do protocolo. Resultado incerto bloqueia repetição. IA não responde enquanto responsável técnico está ativo. Não houve mensagem real nem ativação. Caixa adicional ainda depende de handoff durável gerado pelo fluxo (automação conversacional plena por conta pendente). CI pendente.

- V81–90: conhecimento geral com revisão versionada pelo administrador autenticado, expiração 90 dias, impressão de conteúdo para detectar alteração, histórico de eventos sem conversa original, simulação local e bloqueio de respostas não revistas quando governança ativa. Auditoria de catálogo por correspondência exata (sinal de revisão, não inferência de erro), clientes que repetem pergunta/relatam não resolução após entrega, motivo de reclamação/competência. Supervisão da posse técnica e resumo com campos de mídia revisada, sem diagnóstico. CI pendente.

- Checkpoint #724 df0a41687836ff2a1950cdb1eff3ec7acdb722d1, CI 52057592846: 1.773/1.773 testes, zero falhas e vulnerabilidades detectadas, typecheck, lint, build, smoke, fixtures e probes aprovados. Preview dpl_G1784AecN6ZdctLcVUw7RwRJKDcH confirmou SHA, Atendimento 200 e monitor sem sessão 403. Ponte técnica com confirmação, reserva do envio e aceite persistido; revisão/versionamento de conhecimento. Não houve envio real nem ativação.
- V91/92/94/99/100: monitor administrativo passa a distinguir evidência explícita de resolução após resposta entregue, agendamento verificado no ERP, revisão humana, entrega a conferir, origem incerta e exceções. Consulta paginada em cada número; não extrapola histórico parcial, não remove origem incerta do denominador conservador, nem considera agradecimento simples como resolução. Identificação de conta mascarada e nenhum texto de clientes. A taxa observada não comprova 90% de resolução real. Testes e homologação pendentes.

- Checkpoint b28febf1499105b5f4ca3ce1397aea9fa5a440ac, CI 52058917699: 1.776/1.776 testes, sem falhas/vulnerabilidades, build e smoke aprovados. Preview pro-etd47hfya-tav-s.vercel.app health exato/Atendimento 200, monitor sem sessão 403. Não representa homologação autenticada ou resolução de clientes reais.
- V78: piloto adicional independente, com autorização de administrador, número e instância física verificados, início registrado pelo servidor, flag operacional desativada por padrão e apenas o contato de teste da empresa. Conversas existentes necessitam liberação expressa. Triagem e FAQ locais, reserva CAS, validação antes do transporte, pausa humana, eco exato e interrupção de envios incertos. Sem agendamento/consulta de preço automática por número adicional nesta fase. Testes sintéticos, sem disparo real.

- CI 52060733320 detectou duas referências TypeScript a origem opcional do eco; corrigido sem relaxar verificação. V78 + 31/41–50: oferta adicional inclui canal físico e instância na identificação idempotente, confirmações só pela mesma conta; ERP guarda origem exata, revalida configuração, titularidade, preço, disponibilidade, competência e revisão de conversa. Reagendamento exige origem original no adicional; oferta anterior à reativação não é reutilizada. O piloto permanece restrito ao contato de teste e desativado por padrão. Nenhuma OS real foi criada. CI e homologação pendentes.

- V96/V98: recuperação da ponte técnica apenas por identificador exato do job durável, conta/instância, hash do destinatário e texto, registro de aceite e horário compatível com a reserva. Concilia histórico pendente/unknown somente com prova positiva, sem reenviar; encerra a posse apenas sem rascunho/envio pendente e com histórico sem incerteza, mantendo assistente pausado. Admin e origem revalidados. Interface de gestão nas caixas principal e adicionais. Métrica de resolução passa a incluir agendamento adicional com origem registrada no ERP e evento exato; sem prova exclui resolução. Testes novos em branch de desenvolvimento; aguardando CI.

- Checkpoint e19140089256a926fe989d848f8892c43dbe5eec CI 52061018420: 1.781/1.781 testes, sem falhas e vulnerabilidades detectadas, build/smoke/fixtures aprovados, preview dpl_FJrCjykprTgHj1RoUp7Bx4u6juDB health exato, Atendimento 200, monitor/canal adicional sem sessão 403. Piloto por número e agenda extra validados em código, não ativados.
- V20: atualização assistida de cadastro na Central com permissão de edição, titularidade verificada pelo operador, proposta estruturada em mensagem real, aceitação do cliente por código único, conta física, aceite do provedor e texto exato. Só e-mail/endereço; não altera telefone, documento, crédito, filial ou endereço com OS em aberto. Registra no ERP pelo ledger e revisão CAS, prova idempotente; sem envio automático nem dado real alterado. V10: tom formal/acolhedor/direto no planejador contextual principal/adicional, preserva orientações de risco, confirmação, conteúdo aprendido/revisado e valores. Testes de regressão em desenvolvimento.

- Checkpoint 69c5b748c0fc42778e8b6a86da993926d66a2ae0 CI 52061884853: 1.784/1.784 testes, sem falhas/vulnerabilidades, build e smoke aprovados, preview dpl_9A5UoMmTwApi2Bcn64nvHFtNHLnz health exato/Atendimento 200, recuperação GET 405 (rota POST, não comprova autorização em sessão). Recuperação e encerramento de ponte em código validados; envio real não testado.
- V38: download de PDF A4 real a partir do orçamento publicado e versão vigente, com identidade e logo cadastrada na empresa, formato azul do papel timbrado de relatórios, cabeçalho de tabela por página e total/condições. Sem custo interno, token, ID da empresa ou cliente além dos dados já autorizados na proposta. Logo somente dados raster cadastrados, dimensão limitada, sem consulta a URL externa. O navegador informa falha ou conclusão. Testes PDF sintético e paginação; fidelidade ao modelo comercial PolarTech depende da homologação visual autenticada.

- CI 52062710531 encontrou um erro de lint (variável de layout PDF nunca reatribuída), corrigido no commit 178db0b3293a20c13f5a12b254e58dca8e0172ae. Typecheck original aprovado; CI corretiva em andamento.
- V40: aceite por link inclui autorização opcional específica para abrir a OS (sem agendar). Piloto exige flag operacional e autorização do administrador, contato de teste, envio do link exato aceito e entregue na conta física, cadastro único, versão atual, serviços autorizados/ativos, sem humano ou opt-out. Primeiro persiste o aceite no ERP; segunda CAS usa conversão nativa com alçada e amarração da proposta, não altera financeiro, estoque ou agenda. Repetição consulta prova do registro e nunca cria duplicidade. Nenhuma OS real criada. Testes sintéticos e homologação pendentes.

- Checkpoint 178db0b3293a20c13f5a12b254e58dca8e0172ae CI 52063433517: 1.789/1.789 testes, zero falhas e vulnerabilidades, build/smoke/fixtures aprovados. Preview dpl_7aTGm3QWJYaCQgsrYiUFjKDuB4mY health exato, Atendimento 200, cadastro GET 405 e PDF token inválido 404. V10/V20/V38 validados em código; PDF sintético multipágina, sem token. Homologação visual e autenticada ainda necessárias.
- V50: tarefa de espera guarda cadastro, serviço, preço/tabela, competência, data/horário, endereço, duração e origem exata do pedido. Cron CRM existente (15 minutos) verifica apenas o contato de teste da empresa, flag desativada por padrão, ligação comprovada, aceite e entrega do pedido, agenda atual e ERP. Alerta interno de vaga com data/hora, sem reserva e sem enviar WhatsApp; alteração de contexto/preço/OS exige revisão. Revisão repetida não duplica evento. Testes sintéticos em desenvolvimento. Envio de oferta após identificação da vaga permanece uma etapa separada.

- Checkpoints: ae012da7d136328720c5d03cd184f54b3a80a90c CI 52064242745, 1.791/1.791 testes; ba59ce50e0af40b0d2a4a6e2a1b462a5e897a220 CI 52065038218, 1.792/1.792, zero falhas/vulns, preview dpl_FwDsT4C1VBTKqKGSUnyhqAus7apL health exato, Atendimento 200 e cron sem autorização 401. V40 conversão e V50 conferência periódica interna em código; nenhum piloto ativado, sem validação autenticada real.
- V57: relatório nativo de OS concluída com cadastro único, identidade verificada, conta física e permissão. Logo e imagens reais privadas da OS, sem URLs externas. PDF com fotos só se todo conjunto estiver disponível e couber no limite; versão explícita sem fotos disponível. Prova HMAC de cinco minutos liga funcionário, conversa, origem, folheto exato, revisão da OS e identificador idempotente de envio. Prévia e envio manual pelo mesmo componente de mídia, revalida fonte antes de transportar. V63/V66: não há DANFSe/boleto/Pix original persistido apenas por número ou metadado de emissão; nova cópia original revisada pelo funcionário, armazenada em Blob privado por hash, vinculada à NFS-e emitida ou título em aberto do cadastro exato e método registrado. Se ausente, cancelada, alterada ou desatualizada, não inventa documento. Preparação e envio manual selado com mesmas proteções. Não cria cobrança, emite nova nota nem confirma pagamento. Testes e homologação em andamento; integração direta com provedor fiscal/bancário ainda depende de artefato e autorização reais.

- Checkpoint ba99113b6a2db1e9388aade462b7f650d8cbc156 CI 52065959953: 1.797/1.797 testes, sem falhas/vulnerabilidades, build/smoke/fixtures aprovados, preview dpl_HRMB9b5Cf1Hp1yAL9BqejZj5N9PR health exato e Atendimento 200. V57/63/66 documentos sintéticos validados; homologação de documentos reais pendente.
- V77: vínculo omnichannel só por cliente ativo único com telefone/e-mail exclusivos, conta física/instância e última entrada comprovadas, permissão e empresa revalidadas após consulta e antes de enviar resposta. Consulta de correspondências diretas recebidas e enviadas em caixas autorizadas, sem CC/BCC e com pasta na chave UID; limite e falhas indicam histórico parcial. WhatsApp principal e adicionais consultam e respondem e-mails vinculados (envio manual); sem enviar mensagens reais. Aguardando CI.

- V96/V98: gestão pode encerrar ponte técnica de envio incerto somente quando a reserva expirou, status terminal não confirmado e sem identificador/recibo do provedor, após conferência manual explícita e motivo auditado. Protocolo pendente e mensagem originais preservados (não repetíveis); IA continua pausada. Se houver aceite durável comprovado deve conciliar ao invés de encerrar sem prova. Nenhum envio real. Aguardando CI.

- Checkpoint 2ab7125b4bae794136f47d346bd014b8abae83f9 CI 52067632627: 1.799/1.799, zero falhas/vulnerabilidades, build/smoke/fixtures aprovados; preview dpl_JEDkYYPBAoNZ3CFLkufh3TDKQeyW health exato, Atendimento 200, webmail sem sessão 403. V77 e encerramento de ponte testados em código, sem operação real.
- V50 aviso único em piloto: configuração específica de gestão e flag operacional desativada por padrão, consentimento expresso por frase nova, contato de teste, pedido prévio entregue na conta exata, validação de preço/agenda/competência e revisão; reserva apenas de mensagem em CAS, job durável idempotente. Sem reserva de agenda, nova confirmação necessária, registro de aceite não equivale a entrega. Nunca repetir automaticamente após bloqueio/incerteza. CI pendente, sem disparo real.

- V53/55/56/60: piloto de avisos de status integrado ao cron WhatsApp existente, com flag desativada, autorização de gestão, OS vinculada ao único cadastro ativo, consentimento e opção de atualização do ERP explicitamente habilitados, conta física exata, contato de teste, sem humano ou nova mensagem pendente. Saída registrada recente (sem ETA), aguardando peça/material por transição atual, atraso do horário programado (sem inventar causa), conclusão com check-out e assinatura. Uma reserva CAS por evento; job idempotente, verificação final de ERP/conta/estado, sem reenvio incerto. Não altera OS, cobrança ou estoque. Piloto substitui aviso legado de saída do contato de teste quando ativo e evita job antigo; sem disparos reais. Aguardando CI.

- V67/69/70/75: piloto de relacionamento restrito à janela de 24h iniciada pelo cliente, horário comercial, contato teste, conta física e consentimento específico, flags desativadas. NPS exige OS concluída/assinada, snapshot atual, pesquisa sem resposta e link exato previamente entregue. Lembrete de manutenção exige periodicidade e título de lembrete exatos, consentimento em ambos e data vencida recentemente; renovação é apenas aviso da data de contrato vigente após pedido expresso com ID. Retorno de orçamento somente primeiro toque de 2h, proposta publicada/entregue, consentimento de marketing vigente, sem resposta nem decisão; 24/72h fora da janela exigem modelo autorizado pelo provedor e permanecem revisão interna. Um claim por evento entre contas, reserva CAS, nenhuma repetição de envio incerto. O acompanhamento público agora valida o token, OS existente e projeção salva do ERP antes de publicar, ler ou receber pesquisa; não aceita status ou notas livres na requisição. Sem mensagens reais, CI pendente.

- Checkpoint faefe90d15a5dd961b04bc247f3dacb49ec4d924 CI 52070169614: 1.802/1.802 testes, sem falhas/vulnerabilidades, build/smoke/fixtures aprovados, preview dpl_3uM4Bt5APBd158niPVVyTV7ZEuEP READY. Avisos de OS em piloto testados em código, não ativados. Alias durável no job legado agora impede repetição de lembrete/status mesmo após desativação do piloto (não equivale a envio). V75 lembrete de pergunta genérica também verifica origem física e job antigo; verificação CI pendente.

- Checkpoint 58c481e2c4650a1c9ed536f69941fe8113ae6798 CI 52070823501: 1.807/1.807 testes, zero falhas/vulnerabilidades; preview dpl_ByjbY7Zcy6mCnDrVm6rZTRhUn2zz health exato/Atendimento 200, cron sem sessão 401, token fictício da OS 404. Pós-venda código aprovado; homologação operacional não feita.
- V54/V58/V61/V62/V64/V65: piloto de autoatendimento por número da OS e endereço fornecidos pelo próprio cliente, cadastro único ativo, mesma origem física, limite de contato de teste, gestão e flag desativada. Consulta o status oficial permitido, saldo ou vencimento do único título inequívoco e só confirma pagamento conciliado por evidência; não divulga documento, dados bancários ou endereço cadastrado. Nota/segunda via e ambiguidades para equipe. Retorno/garantia cria tarefa interna vinculada à OS concluída e transfere, sem prometer cobertura ou nova OS. Origem e revisões conferidas antes do transporte. CI pendente.

- V51/V52: lembrete de agenda em piloto por conta física, contato teste único, consentimento específico e prazo de lembrete da OS, janela comercial e 24h iniciada pelo cliente. Reserva alias do job manual, CAS de mensagem e envio idempotente; mesma OS, novo horário nunca reservado pela resposta. Prova do job aceita resposta do adicional apenas se sourceId escopado, origem, destinatário, OS/revisão e evento atual conferem; aceita número de OS numérico além de OS-… . Flags desativadas; modelo de mensagem fora da janela ainda depende da integração homologada. CI pendente.
