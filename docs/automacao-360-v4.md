# Automação 360 — distribuição de tarefas e escalonamento

## Alterações
- Etapas avançadas podem ter responsável por login de funcionário ativo e substituto opcional.
- A atribuição ocorre ao abrir a etapa, sem alterar permissões do funcionário.
- Aprovações exigem permissão de aprovação na sessão e no cadastro vigente (ou perfil Administrador).
- O cron existente de cinco minutos transfere uma tarefa vencida ao substituto elegível, uma única vez.
- Administração pode reatribuir tarefas abertas. Decisões e reatribuições permanecem no histórico.
- A página /automacoes/minhas-tarefas consulta apenas tarefas abertas do login autenticado da empresa principal.
- A migração v4 deve ser aplicada após v2 e v3. Não modifica registros operacionais, fluxos ou credenciais.

## Homologação
Testes SQL em branch isolada: atribuição inicial; tentativa de conclusão por terceiro negada; escalonamento único após vencimento; antigo responsável impedido de concluir; substituto conclui; próxima etapa de aprovação aberta; aprovação sem permissão negada; aprovação autorizada conclui processo. Diretório da empresa principal consultado apenas por contagem.

## Limitações
Sem distribuição por carga de trabalho, notificações externas, cadeia de escalonamento multinível ou gerenciamento automático de férias. Quando o responsável não está ativo, a tarefa fica na fila administrativa. O escopo ainda é o piloto PolarTech e o acesso autenticado completo pela interface deve ser testado. O link da fila pessoal não amplia a autorização. Substituição automática conserva o prazo original. A migração e a publicação dependem dos testes de CI e preview.
