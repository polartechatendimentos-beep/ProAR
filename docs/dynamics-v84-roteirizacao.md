# Dynamics V84 — conferência de roteiro sem reagendamento
Reutiliza a sequência de visitas da PR #495. Preserva os horários marcados e não troca visitas para economizar distância quando as janelas dos clientes não estão registradas. Não cria agenda, serviço de geocodificação, dependência ou automação paralela.

- Endereços marcadores, como "0" e "a confirmar", ficam ausentes para navegação.
- Estimativas usam check-ins confiáveis de OS concluídas com ID de cliente e endereço coincidentes; nomes não identificam clientes. GPS insuficiente aparece como pendência, não como prova de que o percurso cabe na agenda.
- Sobreposição, janela insuficiente para a viagem estimada ou janela fora da jornada registrada bloqueiam o link geral. A leitura do painel não envia endereços a um serviço externo. A navegação existente só abre mediante ação de um operador.
- Homologar a leitura da fila com duas cidades, jornada incompleta, endereço marcador, visita fora da jornada e intervalos antes/depois do mínimo. Não confirma disponibilidade, trânsito, rota ótima ou reagendamento.
