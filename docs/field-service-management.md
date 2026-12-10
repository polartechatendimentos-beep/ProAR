# Field Service — gestão técnica avançada
Continuação #457. Painéis administrativos na Agenda, somente administrador com acesso Financeiro e Funcionários; usam a base autorizada já carregada. Não adicionam API, banco, cron, chamadas de IA ou alterações automáticas.
1. Certificados e NR: datas cadastradas, pendências e referências NR10/NR35, não validação legal.
2. Roteiro cronológico por técnico/dia, links individuais com endereço existente, sem geocodificação, matriz de trânsito, região automática ou otimização.
3. Inventário vinculado de ferramentas, equipamentos, veículos e EPI sem devolução. Compatibilidade automática depende de requisitos por serviço e condição confirmada, não implementada.
4. Mão de obra registrada; margem apenas quando total e seis parcelas explícitas de custo conciliam com totalCost.
5. Agrupamentos por IDs de técnico, cliente e equipamento único, sem rateio ou lucro contábil.
6. Média de quatro semanas de OS agendadas e carga prevista para sete dias; não previsão de demanda validada nem capacidade disponível.
7. Assistente de recomendações determinísticas com explicação; IA generativa especializada não incluída. Sem execução.
Corrige fixture de renderização anterior que não resolvia import de competências. Testar permissões, projeção de dados, campos de custos, datas, endereços, responsividade e CI. Dados incompletos não produzem margem presumida. Nenhum dado real consultado ou alterado.

## Complemento: roteiro regional, recursos e IA
Cidade apenas quando o endereço da OS coincide com o cadastro vinculado, técnico ativo único. Lista cronológica, sem otimização por distância. Requisitos temporários por OS definidos pelo operador; compara vínculos ativos por nome e tipo sem comprovar condição. Capacidade total informada manualmente para cenário de sete dias; não pressupõe jornada. Copilot generativo opcional via POST administrativo, mesma origem, empresa da sessão e credencial existente; apenas dez contagens numéricas permitidas, sem valores financeiros ou PII. A IA recebe dados agregados do navegador, não revalidados na fonte; saída consultiva, sem execução. Homologar integração autenticada, credencial, ausência de chave, saída inválida e payload fora da lista. Não houve chamada real ao provedor.
