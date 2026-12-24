# Auditoria operacional de 23/12 — pacote de correções
Base: PR 660 (ea95b7b93743758234217c8d642afcba3f3fd560), que já inclui padronização visual anterior. Este pacote é cumulativo sobre a base e não deve ser publicado separadamente dela como se fosse uma versão concorrente.
A revisão foi feita na interface autenticada da PolarTech; números observados são fotografia daquela data e não são constantes no código.

| Frente | Mudança do pacote | Aceitação antes de publicar |
|---|---|---|
| Painel/Atendimento | Contagem da fila WhatsApp carregada com a mesma regra de pendência humana; ausência/consulta incompleta nunca vira zero definitivo. Separação entre fila acumulada e pendência do dia; refresh visível. Destaque para conexão/última entrada, mídia e limites do piloto, filtros compactos. | Comparar Painel, caixa principal, fechamento e filtro de pendentes no mesmo usuário/tenant, inclusive com histórico antigo. Mensagem de teste em número autorizado e teste físico de notificações; verificar recebimento e não apenas conexão. |
| Webmail | Distinção explícita de sessão temporária/conta salva e retorno do formulário; restauração de seleção, limpeza do cookie correto. | Reconectar uma conta autorizada e verificar novo acesso, troca de usuário/empresa, desconexão e mensagem de teste. Não coletar senha em logs. |
| Automação | Guia de primeiros fluxos internos com rascunho desativado; diferencia regras do ERP das respostas WhatsApp. | Simular cada regra; definir responsável, ação, consentimentos e limites. Não ativar indiscriminadamente, não processar eventos antigos. |
| Painel/Agenda/OS/PDV | Agenda do dia e ações antes do detalhe de atrasos; indicadores extras recolhíveis; cards semanais em duas linhas e serviço integral no clique, data brasileira visível; catálogo de balcão reduzido, total/troco/ação no carrinho. | Conferir desktop e telefone, modo TV, alto contraste, teclado, pesquisa e estados vazios. Venda de teste em ambiente isolado incluindo Pix/cartão/a prazo, nenhum pagamento real. |
| Operação e cadastros | Fila guiada de OS atrasadas/sem técnico/faturamento, contatos inválidos, estado fiscal e cobrança, baixas legadas. Cadastro de equipamento pré-vinculado à OS e validações PMOC de cliente, local, responsável, equipamentos e periodicidade. | Confirmar cada OS antes de concluir/reagendar; validar relação empresa/cliente/unidade e evitar emissão duplicada. Verificar orçamento aprovado→OS→execução→financeiro e estoque em banco de homologação. |
| Mobile | Cliente e ações principais em destaque; horários Brasília; consulta não cria rascunho vazio; validade offline clara, proteção da restauração e reconciliação de envio incerto; seleção autorizada por QR e etiqueta. | Desconectar rede em telefone de teste, recarregar, salvar com anexos, reconectar, repetir o envio, testar conflito e expiração. Limite de 8h e permissões preservados; não afirmar offline ilimitado. |
| Obras | Agrupa aliases de etapa sem alterar registros, distingue avanço físico/finalizadas e unidades sem atualização, filtro por etapa/quadra. | Comparar 147 unidades e mapa existente, sem acionar envio a cliente; testar planejamento, filtros e diário em ambiente isolado. |
| Licitações | Apresenta cobertura, fonte, raio, data, atualização pendente e parcial/erro, sem falso zero. Descarta respostas de filtros antigos. | Conferir resultado frente ao portal oficial; testar fonte indisponível, corrida de filtros e atualização progressiva. Não envia proposta. |

## Dependências que não são resolvidas por publicar código
- WhatsApp: conta conectada não demonstra entrega. Diagnóstico requer mensagem de outro número autorizado, retorno e teste de push.
- E-mail: credenciais da empresa/usuário deverão ser vinculadas com consentimento; não são copiadas/alteradas pelo pacote.
- Fiscal (NF-e, NFC-e, NFS-e, DF-e) e Mercado Pago: adaptar credenciais e homologação específicas; nenhum documento fiscal emitido ou pagamento efetuado.
- Conciliação de título legado, encerramento das OS existentes, complementação de contatos e planos PMOC são operações reais que exigem conferência. Cadastro/etiqueta não é feito com valores presumidos.
- Validação em teste local não comprova sincronização em dispositivo físico ou entrega externa.
- Nenhuma configuração de produção, banco, fluxo ativo ou dado da PolarTech foi modificado na preparação.
