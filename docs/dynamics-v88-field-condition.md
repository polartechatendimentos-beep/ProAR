# V88 — Evidências para revisão da condição em campo

Reconcilia a proposta de histórico de medições do #495 com o passaporte de equipamento da V86. A consulta de OS já existente é o único ponto de entrada. Não introduz banco, segundo endpoint, alteração de cadastro, limiar universal de placa, previsão de data de falha ou geração automática de OS.

## Critérios

- Somente o passaporte interno de uma OS autorizada pode exibir as medições. Usa o mesmo estado da empresa e cliente e rejeita vínculos ambíguos, locais conflitantes/ausentes em histórico de local conhecido e OS com mais de um equipamento.
- Usa check-out registrado, nunca a data agendada. Considera até 90 dias, no máximo as 12 datas de leitura mais recentes por grandeza e uma leitura por dia no horário de Brasília. Exibe a diferença observada quando há pelo menos três datas e sete dias entre extremos. Os valores históricos devem ser avaliados por um responsável técnico, pois as condições de medição podem não ser comparáveis.
- Falta de evidência não significa equipamento em bom estado. Nenhum estado técnico, diagnóstico, alerta externo, cobrança ou programação é alterado.

## Homologação

No Mobile de teste, abra uma OS fictícia e consulte o equipamento pela lista ou etiqueta. Compare com a ficha de uma OS sem medições e outro equipamento com três manutenções concluídas. Verifique que valores de outras unidades e OS compartilhadas não aparecem, que a consulta do cliente não mostra o painel técnico e que a consulta offline conserva a restrição da V86. Nenhuma alteração em produção é necessária para testar.
