# Copilot Dynamics V113–V120

A base é a Central de Automação já instalada, sem nova ferramenta, migração ou execução externa de teste.

| Versão | Resultado |
|---|---|
| V113 | Reuso confirmado: modelos locais e geração de rascunhos desativados, antes do editor e sem gravação automática. |
| V114 | Condições compostas reaproveitadas; etapas de obra propostas pela IA passam por vocabulário oficial e aliases antes de chegar ao editor. O parser geral e os fluxos existentes não são alterados. |
| V115 | Copilot da Central não é o assistente do WhatsApp: validação ponta a ponta de catálogo, agenda e transferência segue pendente. |
| V116 | Recomendações administrativas existentes só recebem contadores conhecidos e não negativos. Copilot comercial completo, fontes e validação de sugestões seguem pendentes. |
| V117 | Reuso confirmado: modelos de obra e consulta de sugestões sem alterar medições. Homologação com dados fictícios ainda pendente. |
| V118 | OCR/etiquetas não foram alterados nesta entrega; segue pendente homologar proteção dos anexos e revisão humana. |
| V119 | Fixtures de recusa, resposta incompleta, chamada a ferramenta e texto inválido verificam o limite estrutural. Qualidade semântica, alucinação e isolamento em integração ainda pendentes. |
| V120 | Pausa por variável `PROAR_AUTOMATION_AI_PAUSED` (true/1/sim), sem bloquear modelos locais. Bloqueio conservador de identificadores óbvios e contadores agregados permitidos; não é anonimização. Limites de saída mantidos, sem armazenar a resposta no provedor. Sem controle de orçamento mensal nesta entrega. |

A pausa vale para os dois recursos de IA da Central de Automação (rascunho e conselhos), não para todas as integrações de IA do ProAR. Nenhuma variável foi alterada em produção.
