# Dynamics V89–V96 — Central de Atendimento

Base: produção `6d5446d0`. Reutiliza Central, caixas, fila, API e permissões existentes; nenhum conector novo ou migração.

| Versão | Evidência nesta entrega | Pendente |
| --- | --- | --- |
| V89 | Ordenação da fila combinada, remoção de repetições por conta/validade/UID e descarte de callbacks de outro contexto. | Conferir navegação com duas caixas e mudança de sessão em homologação. |
| V90 | Distribuição aproveita a carga já atribuída e revalida revisão, setor e elegibilidade na atualização concorrente. | Homologar com dois operadores. |
| V91 | Histórico reaproveita vínculo confirmado entre os canais e elimina observações repetidas sem perder anexo. | Validar tipos de mídia reais em ambiente autorizado. |
| V92 | Push existente; nenhum código alterado nesta PR. | Testar WhatsApp/e-mail, app em segundo plano e revogação. |
| V93 | Não incluída. | Base de conhecimento com autoria e controle de revisão. |
| V94 | Variáveis conhecidas com contexto de rascunho; servidor bloqueia envio de modelo incompleto. | Homologar revisão do rascunho. |
| V95 | Corrida de encerramento automático corrigida (mudança recente cancela a tentativa). | Fluxo integral de incidente e reabertura. |
| V96 | NPS com notas numéricas reais, escopo exato, contagem sem repetição e indicação de janela parcial. | Indicador de resolução separado da pesquisa de satisfação. |

Somente dados fictícios nos testes. Não houve envio externo, mudança em produção, homologação de dispositivos ou alteração de banco.
