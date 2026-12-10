# Automação 360 — governança de regras do Atendimento
Base: produção 40af2dc6. Reutiliza o motor do Dot e aponta para /automacoes, central operacional já publicada no piloto PolarTech (#448). Não altera o banco, agenda, envio de e-mail ou WhatsApp, permissões ou configuração real.
- Teste até 20 mensagens fictícias por setor; verifique exclusões, prioridade, regras pausadas e concorrência.
- Exporte a configuração em edição em JSON v2 (importação compatível com v1), sem histórico de conversas; mantenha em local seguro. Importação é aditiva, com novos IDs, regras pausadas e limite total de 50. Salvar é ação separada.
- Modelos adicionais: venda de equipamentos, insumos, garantia e licitações.
- Homologação: validar TypeScript, lint, testes, build; testar importação inválida, cópia pausada, preservação de regras ativas e ausência de envio; testar navegação administrativa.
- PRs paralelos #449 (motor operacional v2), #447/#446 (catálogo e agenda), #445 (pausa/menu), #427 (integração anterior): não mesclar automaticamente nem substituir o que já foi publicado. Reconciliar em revisão antes de qualquer nova ativação. Campanhas, histórico integral e automações externas seguem pendentes de implementação/homologação.

- Correspondência configurável por trecho (legado), palavras/expressões inteiras ou mensagem exata. Exclusões sempre por trecho; nenhum fluxo existente muda automaticamente. Simulação em lote permite indicar o ID da regra esperada ou nenhuma regra, com resultados de aprovação/divergência apenas na sessão. Isso testa o seletor de regras, não o webhook completo nem o envio real.
