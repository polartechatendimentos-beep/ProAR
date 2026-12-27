# Matriz de execução e homologação — ProAR IA (100 pontos)

Atualização: 27/12/2026. Esta matriz acompanha os 100 itens originais do roteiro sem alterar a numeração. A PR #724 é de desenvolvimento; produção #723 permanece preservada. Último checkpoint completo confirmado: faefe90d15a5dd961b04bc247f3dacb49ec4d924, CI 52070169614, 1.802 testes. Avisos de vaga e status validados em código; pós-venda em validação.

**C** = recurso implementado com evidência de código/teste, não significa homologação real; **P** = cobertura parcial ou assistida, integração/escopo ainda pendente; **V** = alteração recente em validação. Nenhum item recebe neste momento status de ativação integral em produção. Etapas posteriores: homologar cenário em base de teste, conferir interface, aprovar ativação de cada canal e medir resultado real. O número de testes não mede a taxa de resolução autônoma.

| Nº | Melhoria | Situação | Evidência de implementação/teste (nome do módulo) | Critério ainda necessário |
|---:|---|:---:|---|---|
| 01 | Interpretar erros, linguagem informal e abreviações. | C | proar-attendance-intent-normalization / respectivos testes | Diálogos reais em português e supervisão |
| 02 | Usar contexto recente confirmado. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 03 | Entender informação fragmentada em várias mensagens. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 04 | Interpretar áudio transcrito. | P | ia-midia / proar-attendance-audio-evidence / photo-evidence / media-review-proof | Credencial do provedor, autorização por anexo, mídia real em conta teste; OCR de visor não equivale a diagnóstico |
| 05 | Reconhecer etiquetas e equipamentos em fotos. | P | ia-midia / proar-attendance-audio-evidence / photo-evidence / media-review-proof | Credencial do provedor, autorização por anexo, mídia real em conta teste; OCR de visor não equivale a diagnóstico |
| 06 | Reconhecer correções de informações. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 07 | Separar solicitações de equipamentos diferentes. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 08 | Reconhecer intenção sem menu. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 09 | Evitar saudações e perguntas repetidas. | C | proar-technical-dialogue / proar-autonomous-continuity | Simulação autenticada com mensagens fragmentadas e mudança de assunto |
| 10 | Ajustar tom ao perfil e à urgência. | C | proar-attendance-tone / teste de tom | Conferir estilos no cadastro da empresa |
| 11 | Buscar cadastro pelo telefone exato. | C | proar-inbound-customer / customer-history-summary | Cadastro e conversa reais, mantendo dados internos |
| 12 | Reconhecer cliente recorrente. | C | proar-inbound-customer / customer-history-summary | Cadastro e conversa reais, mantendo dados internos |
| 13 | Detectar cadastro duplicado. | C | proar-inbound-customer / customer-history-summary | Cadastro e conversa reais, mantendo dados internos |
| 14 | Consultar OS abertas sem expor pesquisa. | C | proar-inbound-customer / customer-history-summary | Cadastro e conversa reais, mantendo dados internos |
| 15 | Consultar histórico após verificar titular. | P | proar-customer-history-summary / customer-coverage-summary / ia-context | Titularidade, vínculo exato e registros vigentes; consultas assistidas |
| 16 | Identificar equipamentos vinculados. | P | proar-customer-history-summary / customer-coverage-summary / ia-context | Titularidade, vínculo exato e registros vigentes; consultas assistidas |
| 17 | Consultar garantia vigente. | P | proar-customer-history-summary / customer-coverage-summary / ia-context | Titularidade, vínculo exato e registros vigentes; consultas assistidas |
| 18 | Reconhecer contratos/PMOC. | P | proar-customer-history-summary / customer-coverage-summary / ia-context | Titularidade, vínculo exato e registros vigentes; consultas assistidas |
| 19 | Identificar unidades, filiais e setores. | P | proar-customer-history-summary / customer-coverage-summary / ia-context | Titularidade, vínculo exato e registros vigentes; consultas assistidas |
| 20 | Atualizar cadastro após confirmação. | C | ia-customer-contact / proar-customer-contact-update | Homologar confirmação e edição de cadastro fictício, sem alterar cliente real |
| 21 | Consultar acervo em linguagem natural. | P | proar-technical-code-lookup / proar-natural-technical-query / mobile-error-catalog | Cobertura limitada às fontes/modelos homologados; ampliar acervo com fontes primárias |
| 22 | Validar código com marca/modelo exato. | P | proar-technical-code-lookup / proar-natural-technical-query / mobile-error-catalog | Cobertura limitada às fontes/modelos homologados; ampliar acervo com fontes primárias |
| 23 | Reconhecer foto do visor. | P | ia-midia / proar-attendance-audio-evidence / photo-evidence / media-review-proof | Credencial do provedor, autorização por anexo, mídia real em conta teste; OCR de visor não equivale a diagnóstico |
| 24 | Interpretar LEDs de manual homologado. | P | proar-technical-code-lookup / proar-natural-technical-query / mobile-error-catalog | Cobertura limitada às fontes/modelos homologados; ampliar acervo com fontes primárias |
| 25 | Triagem guiada por sintomas. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 26 | Indícios de risco elétrico e encaminhamento. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 27 | Orientações iniciais seguras. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 28 | Distinguir hipótese de diagnóstico confirmado. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 29 | Solicitar fotos úteis ao problema. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 30 | Resumo técnico para OS. | C | proar-technical-dialogue / proar-ia-handoff | Conferir cenários de urgência, limites e resumo técnico |
| 31 | Consultar preços vigentes. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 32 | Consultar disponibilidade de estoque. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 33 | Recomendar equipamento com dados do ambiente. | P | proar-residential-capacity / respectivos testes | Estimativa preliminar residencial; casos complexos dependem de avaliação |
| 34 | Calcular orçamento por quantidade/material. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 35 | Selecionar tabela autorizada para cliente. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 36 | Informar condições de pagamento verificadas. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 37 | Calcular parcelas. | C | proar-attendance-commercial / proar-commercial-quote-preview / proar-commercial-payment-policy | Homologar catálogo/tabelas e pagamento autorizados; estoque só consulta |
| 38 | Gerar PDF padronizado. | C | proar-budget-pdf / teste PDF | Papel timbrado real, paginação e visual do PDF em sessão |
| 39 | Receber aprovação expressa do cliente. | C | budget-link / proar-public-quote-conversion / respectivos testes | Aceite na versão publicada e conversão piloto, com ERP de teste sem efeitos em produção |
| 40 | Converter orçamento aprovado em OS idempotente. | C | budget-link / proar-public-quote-conversion / respectivos testes | Aceite na versão publicada e conversão piloto, com ERP de teste sem efeitos em produção |
| 41 | Consultar disponibilidade real. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 42 | Selecionar profissional habilitado. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 43 | Considerar duração registrada. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 44 | Organizar região com localização confirmada. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 45 | Respeitar disponibilidade, férias e expediente. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 46 | Oferecer horários alternativos. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 47 | Confirmar serviço, local, data e hora. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 48 | Agendar após aceite explícito. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 49 | Reagendar mesma OS autorizada. | C | proar-autonomous-plan / regional-slots / continuity / simulation / store | Agenda autenticada, competência e confirmação do cliente; validar canais individualmente |
| 50 | Lista de espera por vaga. | C | proar-agenda-waitlist / waitlist-store / autonomous-continuity | Aviso único em piloto com 1.800 testes aprovados; homologação do transporte; não reserva sem aceite |
| 51 | Lembrete de agendamento. | P | proar-appointment-origin / chatdesk-appointment-reply / evolution-jobs | Job de lembrete e aceite exatos; homologar por número, não assumir origem legada |
| 52 | Confirmar presença. | P | proar-appointment-origin / chatdesk-appointment-reply / evolution-jobs | Job de lembrete e aceite exatos; homologar por número, não assumir origem legada |
| 53 | Avisar técnico a caminho com status real. | C | proar-service-status-pilot / piloto cron WhatsApp / testes | 1.802 testes aprovados; homologação de consentimento, evento e entrega; casos sem status comprovado continuam revisão |
| 54 | Consultar status da OS. | P | proar-attendance-execution / ia-context | Consulta e rascunho verificado, não resposta autônoma em todos os casos |
| 55 | Avisar pendência de peças. | C | proar-service-status-pilot / piloto cron WhatsApp / testes | 1.802 testes aprovados; homologação de consentimento, evento e entrega; casos sem status comprovado continuam revisão |
| 56 | Explicar atrasos confirmados. | C | proar-service-status-pilot / piloto cron WhatsApp / testes | 1.802 testes aprovados; homologação de consentimento, evento e entrega; casos sem status comprovado continuam revisão |
| 57 | Enviar relatório somente ao destinatário autorizado. | P | ia-order-document / proar-attendance-order-artifact / artifact-proof | PDF e anexo manual verificado; validar artefato real autorizado sem disparar a cliente |
| 58 | Retorno e garantia. | P | proar-attendance-execution / customer-coverage-summary / AttendanceSystemLookup | Garantia e retorno dependem de vínculo e avaliação; sem abrir nova OS automaticamente |
| 59 | Registrar informação nova durante execução. | C | proar-attendance-order-note / ia-context POST | Homologar nota em OS de teste com permissão e revisão CAS |
| 60 | Notificar conclusão real. | C | proar-service-status-pilot / piloto cron WhatsApp / testes | 1.802 testes aprovados; homologação de consentimento, evento e entrega; casos sem status comprovado continuam revisão |
| 61 | Classificar solicitação financeira. | P | proar-attendance-finance / ia-financeiro / respectivos testes | Consulta assistida; titularidade e conciliação antes de divulgar ou confirmar baixa |
| 62 | Consultar cobrança com titularidade. | P | proar-attendance-finance / ia-financeiro / respectivos testes | Consulta assistida; titularidade e conciliação antes de divulgar ou confirmar baixa |
| 63 | Segunda via de título Pix/boleto. | P | proar-financial-artifact / ia-financial-document / artifact-proof | Cópia original revisada e anexada manualmente; provedor fiscal/bancário não disponibilizado |
| 64 | Confirmar pagamento após conciliação. | P | proar-attendance-finance / ia-financeiro / respectivos testes | Consulta assistida; titularidade e conciliação antes de divulgar ou confirmar baixa |
| 65 | Vencimentos e condições autorizadas. | P | proar-attendance-finance / ia-financeiro / respectivos testes | Consulta assistida; titularidade e conciliação antes de divulgar ou confirmar baixa |
| 66 | Enviar NFS-e emitida ao destinatário autorizado. | P | proar-financial-artifact / ia-financial-document / artifact-proof | Cópia original revisada e anexada manualmente; provedor fiscal/bancário não disponibilizado |
| 67 | Pesquisa de satisfação. | V | proar-relationship-pilot / tracking-proof / ia-pos-venda / NPS readiness | Aviso piloto com consentimento e janela de atendimento; CI e homologação pendentes |
| 68 | Reclamações prioritárias. | C | proar-attendance-complaint / triagem e testes | Homologar escalonamento humano |
| 69 | Lembretes de manutenção conforme periodicidade aplicável. | V | proar-relationship-pilot / tracking-proof / ia-pos-venda / NPS readiness | Aviso piloto com consentimento e janela de atendimento; CI e homologação pendentes |
| 70 | Renovação contratual com autorização. | V | proar-relationship-pilot / tracking-proof / ia-pos-venda / NPS readiness | Aviso piloto com consentimento e janela de atendimento; CI e homologação pendentes |
| 71 | Oportunidades de conversas qualificadas. | C | chatdesk-crm / proar-crm-evidence / attendance-saved-quotes | Conferir sinal derivado de eventos, dados financeiros e motivo real da perda; sem movimentação inventada |
| 72 | Funil por eventos confiáveis. | C | chatdesk-crm / proar-crm-evidence / attendance-saved-quotes | Conferir sinal derivado de eventos, dados financeiros e motivo real da perda; sem movimentação inventada |
| 73 | Segmento e potencial de leads. | C | chatdesk-crm / proar-crm-evidence / attendance-saved-quotes | Conferir sinal derivado de eventos, dados financeiros e motivo real da perda; sem movimentação inventada |
| 74 | Orçamentos pendentes. | C | chatdesk-crm / proar-crm-evidence / attendance-saved-quotes | Conferir sinal derivado de eventos, dados financeiros e motivo real da perda; sem movimentação inventada |
| 75 | Follow-up com consentimento e frequência. | P | proar-crm-evidence / crm-followups / chatdesk-follow-up | Cadência consultiva com consentimento; verificar transporte autorizado, cancelamento imediato e frequência |
| 76 | Motivo de perda confirmado. | C | chatdesk-crm / proar-crm-evidence / attendance-saved-quotes | Conferir sinal derivado de eventos, dados financeiros e motivo real da perda; sem movimentação inventada |
| 77 | Histórico omnicanal por identidade confirmada. | C | chatdesk-timeline / webmail / LinkedEmailHistory / testes | Caixas de e-mail reais autorizadas e vínculo por conta; histórico limitado/indica parcial |
| 78 | Autonomia por conta WhatsApp isolada. | C | proar-additional-pilot / whatsapp-channel-profile / autonomous-continuity | Ativar e testar separadamente apenas os números e contato teste autorizados |
| 79 | Interpretação de anexos relevantes e autorizados. | P | ia-midia / proar-attendance-audio-evidence / photo-evidence / media-review-proof | Credencial do provedor, autorização por anexo, mídia real em conta teste; OCR de visor não equivale a diagnóstico |
| 80 | Resumo para equipe. | C | proar-ia-handoff / attendance-supervision | Conferir resumo e transferência no ambiente autenticado |
| 81 | Dúvidas frequentes revisadas. | C | proar-attendance-learning / proar-knowledge-governance | Aprovação de conhecimento pela gestão; não treinar automaticamente com mensagens |
| 82 | Respostas humanas aprovadas como conhecimento. | C | proar-attendance-learning / proar-knowledge-governance | Aprovação de conhecimento pela gestão; não treinar automaticamente com mensagens |
| 83 | Detectar catálogo desatualizado. | C | proar-ia-quality / proar-autonomous-audit / proar-technical-dialogue | Amostras com resultado comprovado e revisão humana |
| 84 | Detectar respostas que não resolveram. | C | proar-ia-quality / proar-autonomous-audit / proar-technical-dialogue | Amostras com resultado comprovado e revisão humana |
| 85 | Versionar conhecimento. | C | proar-attendance-learning / proar-knowledge-governance | Aprovação de conhecimento pela gestão; não treinar automaticamente com mensagens |
| 86 | Simular fluxo antes de ativar. | C | proar-autonomous-simulation / testes | Simulador autenticado, cenários fictícios e interface |
| 87 | Cenários fictícios inesperados. | C | proar-autonomous-simulation / testes | Simulador autenticado, cenários fictícios e interface |
| 88 | Nível de confiança baseado em evidência. | C | proar-ia-quality / proar-autonomous-audit / proar-technical-dialogue | Amostras com resultado comprovado e revisão humana |
| 89 | Encaminhar fora do conhecimento disponível. | C | proar-ia-quality / proar-autonomous-audit / proar-technical-dialogue | Amostras com resultado comprovado e revisão humana |
| 90 | Auditoria de decisões e operações. | C | proar-autonomous-audit / proar-technical-relay-store / provas de execução | Conferir trilha por empresa e conta |
| 91 | Atendimento resolvido autonomamente com evidência. | C | proar-ia-resolution / proar-autonomous-audit / proar-attendance-supervision | Medir dados reais após ativação; 90% é meta, ainda não comprovada |
| 92 | Indicador de transferência humana. | C | proar-ia-resolution / proar-autonomous-audit / proar-attendance-supervision | Medir dados reais após ativação; 90% é meta, ainda não comprovada |
| 93 | Motivo da transferência. | C | proar-ia-resolution / proar-autonomous-audit / proar-attendance-supervision | Medir dados reais após ativação; 90% é meta, ainda não comprovada |
| 94 | Priorizar urgentes/atrasados. | C | proar-ia-resolution / proar-autonomous-audit / proar-attendance-supervision | Medir dados reais após ativação; 90% é meta, ainda não comprovada |
| 95 | Monitorar conexões WhatsApp e e-mail. | P | monitor de integração / webmail health / painel WhatsApp | Conferir disponibilidade real, latência e entrega por conta; ausência de evento não é erro |
| 96 | Recuperar falhas sem duplicação. | C | proar-technical-recovery / technical-dispatch-history / chatdesk-automatic-hold | Homologar falha real/sintética em conta teste, retomada manual sem repetir |
| 97 | Pausar ao assumir conversa. | C | proar-technical-recovery / technical-dispatch-history / chatdesk-automatic-hold | Homologar falha real/sintética em conta teste, retomada manual sem repetir |
| 98 | Retomar de forma controlada. | C | proar-technical-recovery / technical-dispatch-history / chatdesk-automatic-hold | Homologar falha real/sintética em conta teste, retomada manual sem repetir |
| 99 | Isolar empresas e permissões. | C | whatsapp-channel-routing-regression / tenant checks / permission checks | Validação autenticada com perfis separados e tenant de teste |
| 100 | Relatório de oportunidades para reduzir atendimento manual. | C | proar-ia-resolution / proar-autonomous-audit / proar-attendance-supervision | Medir dados reais após ativação; 90% é meta, ainda não comprovada |

Contagem provisória: 71 implementados com evidência de código/teste; 26 parciais; 3 em validação. Total: 100. As classificações devem refletir a evidência de cada nova homologação. Não são uma declaração de entrega em produção.
