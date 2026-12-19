# ProAR • V105–V112, reconciliação comercial

Base: production `6d5446d044e009a7c06adb8bf41bc44448e9ef8d`. O head de #464 consultado era `667c515acd879fb997de1bd5e23f7bc5e698a87a` e preserva as propostas anteriores de análise comercial, contratos, metas e previsão. #523 (`e79463cd3177696c6ca5c47bf4061f149f2e2ffb`) não oferece os arquivos comerciais do #464. Não se incorpora nenhum dos branches antigos por inteiro.

| Versão | Estado nesta entrega | Evidência / pendência |
|---|---|---|
| V105 | Integrada para homologação | Automação 360 → Relacionamento → Prioridades e cenário comercial. Revisão por situação, validade, alçada e vínculo. |
| V106 | Reuso parcial | O painel aponta para o modelo existente de retorno de orçamento, inicialmente pausado e com tarefa interna. Teste da condição e da ação; execução durável, idempotência do evento real e reconciliação de tarefas no CRM ainda devem ser homologadas; não habilitei o modelo. |
| V107 | Integrada para homologação | Conta uma conversão com IDs explícitos e cliente verificado no orçamento e seus vínculos; status não confirmado ou vínculo conflitante exige revisão. Não implica recebimento. |
| V108 | Pendente | Não incorpora a migração nem a API de metas persistentes do #464. Requer reconciliação de schema, identidade de equipe e homologação separada. |
| V109 | Integrada para homologação | Cenário mensal com taxa manual ou histórica condicionada a amostra. Distingue valores em aberto de vendas e caixa. |
| V110 | Integrada para homologação (consultiva) | Painel no cadastro existente de contratos privados; janelas inclusivas de 30/60/90 dias e ligação ao módulo PMOC existente. Nenhuma renovação automática. |
| V111 | Integrada para homologação (consultiva) | Sugestões com cliente ativo, ID único e check-out válido; exclui manutenção posterior/pendente, negócio comercial pendente ou PMOC aplicável. Sem contato externo. |
| V112 | Integrada para homologação (manual e consultiva) | Usa totais fiscais mensais fornecidos e conferidos pela administração; teste retrospectivo sem observações futuras. Sem origem fiscal automática, armazenamento, emissão ou integração com caixa. |

## Homologação isolada

1. Com identidade de administrador e estado **sintético** marcado para a empresa do piloto, usar Automação 360 → Relacionamento e conferir V105, V107, V109 e V111. Excluir dados de outra empresa, IDs duplicados, estágios desconhecidos, validade impossível e visitas sem check-out. Abrir orçamento/OS pelo identificador.
2. Sem sessão, em outro tenant e com perfil não administrador, a API deve negar antes de tocar no banco. A API é GET com cache desabilitado; produtos/preços por item, contatos e textos privados não são retornados.
3. Testar contratos iniciados, futuros, vencidos e obrigações inválidas sem renovar. Conferir a diferença de dias em 30/60/90 e a passagem para o cadastro existente.
4. Usar somente fechamentos fiscais fictícios no teste, confirmar a origem e conferir 18 a 36 meses, série com lacuna, erros retrospectivos e distinção de simulação comercial. Resultado calculado no navegador.
5. Sem deploy, mudança de banco, alterações de ambiente, comunicação externa ou execução real de automação nesta entrega.
