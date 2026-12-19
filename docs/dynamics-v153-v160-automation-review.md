# V153–V160 — evolução da Automação 360

Base: branch production `6d5446d0`. As branches das PRs #449, #427 e #424 foram comparadas por referência; não são mescladas por esta entrega.

| Item | Estado nesta entrega |
|---|---|
| V153 | Catálogo único de gatilhos para validação TypeScript e opções do editor. Os mesmos 36 IDs foram preservados; fontes SQL e execução não mudam. |
| V154 | Existe editor E/OU com dois caminhos acíclicos em sequência. A prévia usa o mesmo avaliador puro e tem testes dos dois caminhos; não cria segundo editor, operações ou grafo. Paridade da execução SQL ainda depende da homologação. |
| V155 | SQL atual possui chaves de deduplicação e o RPA possui revisão de recuperação. Não houve mudança de fila. Homologação concorrente, atraso e retentativas reais não verificadas. |
| V156 | Agenda do RPA já usa São Paulo e requer aprovação; não houve mudança de agenda. Calendário por feriado e concorrência ainda não validados. |
| V157 | Nenhuma alteração de conector ou webhook. Disparos e testes de integração reais não fazem parte desta PR. |
| V158 | Prévia local de rascunho e fluxo salvo, sem criar qualquer execução; mostra caminho, etapas e espera. O teste operacional legado fica identificado como “Registrar teste” porque grava histórico. |
| V159 | Monitoramento existente não sinaliza normalidade se o ciclo é antigo, não confirmado, estiver em andamento ou a consulta falhar. Nenhuma recuperação automática. |
| V160 | Roteiro de homologação e retorno abaixo. Sem promoção, homologação em produção ou reversão executada. |

## Homologação em ambiente isolado

1. Abrir Automação 360 como administrador do ambiente de teste e criar rascunho fictício sem salvar.
2. Simular OS com status anterior igual ao de destino; confirmar “Nenhuma ação prevista”. Trocar o status no exemplo e conferir que a prévia anterior é invalidada.
3. Testar E/OU com caminho principal, alternativo e alternativo vazio; comparar ao teste registrado de um fluxo fictício autorizado no mesmo ambiente.
4. Confirmar no painel de rede que “Ver resultado” não dispara requisição; comparar quantidade de fluxos, tarefas, execuções e eventos antes/depois.
5. Simular uma resposta de monitoramento recente e outra sem sucesso válido. Conferir que a mensagem de normalidade só aparece na primeira, se não houver alertas. Testar layout no celular e no desktop.
6. Exigir CI do SHA exato e avaliação do ambiente de teste antes de considerar promoção. Sem alterações de banco, licitações, mensagens ou integrações neste ensaio.

## Retorno se houver regressão

Em homologação, reverter somente este commit na branch de testes e repetir abertura do editor, simulação registrada antiga e monitoramento. Se a mudança já tiver sido aprovada e publicada, usar implantação anterior verificada e confirmar vendedor/ambiente/perfis antes do retorno. Não existe migração a reverter. Não confundir este roteiro escrito com um rollback testado.
