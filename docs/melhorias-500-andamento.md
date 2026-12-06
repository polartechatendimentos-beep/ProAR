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
