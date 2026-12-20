# ProAR — pacote integrado para homologação (18/12/2026)

Este pacote reúne as entregas Dynamics já implementadas no trabalho até 18/12. É um candidato de integração, não é a conclusão do roteiro V81–V160 e não é uma publicação. Base de produção: `6d5446d044e009a7c06adb8bf41bc44448e9ef8d`.

| PR de origem | Head incorporado | Escopo declarado |
|---|---|---|
| [#621](https://github.com/polartechatendimentos-beep/ProAR/pull/621) | `8bbd7998655d44e11d0da9e1d0f2395648469d93` | Dynamics V81–V82 — validação da programação e qualidade das medições |
| [#624](https://github.com/polartechatendimentos-beep/ProAR/pull/624) | `c3127cdb017a07aba6b08783ce1ff7cf4412bac5` | ProAR: prazo contratual e revisão de rotas na base atual (V83–V84) |
| [#625](https://github.com/polartechatendimentos-beep/ProAR/pull/625) | `11f9fb731ffd8caf8b30d64681f09e92a84e7e30` | V85 ProAR: validar atribuição supervisionada e conflitos de agenda |
| [#627](https://github.com/polartechatendimentos-beep/ProAR/pull/627) | `33766bdfbc11062071d88ca39e5de8dd054c410d` | V86 ProAR: integrar ficha técnica por QR ao Mobile |
| [#628](https://github.com/polartechatendimentos-beep/ProAR/pull/628) | `8a744b209c9cc221384a77382954b6faaa9c90b0` | V87 · Conferência supervisionada da OS no Mobile |
| [#629](https://github.com/polartechatendimentos-beep/ProAR/pull/629) | `4533484ef0c1edcc37f07451e74206e28b1546f3` | V88: histórico de medições do equipamento para revisão técnica |
| [#630](https://github.com/polartechatendimentos-beep/ProAR/pull/630) | `088e40b76cb8539bd53b157d951afe8d5294c9a4` | V131/V134: conferir vencimento e simular fluxo por janela |
| [#631](https://github.com/polartechatendimentos-beep/ProAR/pull/631) | `5c52bdd1826682cd98927cd347d94646aa85ae6d` | Dynamics V153/V158/V159: catálogo único, simulação local e monitoramento preciso |
| [#632](https://github.com/polartechatendimentos-beep/ProAR/pull/632) | `a95d76b2c79971d566ea209758839099ea8aa539` | V128: visão ponderada do portfólio de obras |
| [#633](https://github.com/polartechatendimentos-beep/ProAR/pull/633) | `1356bce127b0c669708812bdeb79264b99c11bcf` | V97/V101: revisão de cadastros no CRM e proteção na carteira de retorno |
| [#634](https://github.com/polartechatendimentos-beep/ProAR/pull/634) | `e6df9d05803b4c8bfb6cc17bb7c65ff4c8f07709` | Dynamics Estoque: conversão kg↔m, prazo de reposição e fonte de custo (V139/V140/V144) |
| [#635](https://github.com/polartechatendimentos-beep/ProAR/pull/635) | `f75559d2d925effee3fbafd777403887f78ce0ac` | Dynamics V89–V96: fila, SLA e histórico da Central de Atendimento |
| [#636](https://github.com/polartechatendimentos-beep/ProAR/pull/636) | `8a63715386dab1e6407dc962ce81ffa4f7f8671e` | Dynamics V105–V112: conciliar revisão comercial, vigências e previsão |
| [#637](https://github.com/polartechatendimentos-beep/ProAR/pull/637) | `4c34d89148b1aebd5a62b9f52f0c51b02ac474af` | V149: revalidar dados salvos na conferência fiscal |
| [#638](https://github.com/polartechatendimentos-beep/ProAR/pull/638) | `34b99caa5176d65c3414921af0c720619d0cb996` | V102: recorrência por fonte e período na aba CRM |
| [#639](https://github.com/polartechatendimentos-beep/ProAR/pull/639) | `71f7db41d19a652f011e3ce0233b64f05c76f5e0` | Dynamics Copilot: validação de etapas, respostas seguras e pausa da IA (V114/V119/V120) |
| [#640](https://github.com/polartechatendimentos-beep/ProAR/pull/640) | `3382ec939e9e45c92a3f5fae2790678a83c21ab7` | V93: busca, autoria e proteção de revisões na base de conhecimento |
| [#641](https://github.com/polartechatendimentos-beep/ProAR/pull/641) | `484113e0de0dc488ab04a8a4e688d293a9485dda` | V122: reconciliar planejamento de materiais com a produção |
| [#642](https://github.com/polartechatendimentos-beep/ProAR/pull/642) | `c5173e7d3dab73ae03969e1552904a8e7006fc02` | V95: reabrir atendimento só após mensagem nova verificada |
| [#643](https://github.com/polartechatendimentos-beep/ProAR/pull/643) | `d457693c1767d988e3ab1f32c6c9307c57e5cf33` | V96: registrar resultado e separar resolução de encerramento |
| [#644](https://github.com/polartechatendimentos-beep/ProAR/pull/644) | `be92f5802ce918512c6c462c279de1143b9b268a` | V106: gerar retorno de orçamento interno sem duplicidade |

Os PRs #622, #623 e #626 não entram separadamente: a reconciliação #624 (V83–84) e a cadeia iniciada no #627 (V86) os substituem. O #641 substitui o #455 como recorte conciliado para este pacote; não aplique ambos. Não inclui o PR #464 inteiro, proposta de migração de metas comerciais, nem o PR antigo #495 inteiro. V108 e outras opções ainda pendentes no roteiro não viraram entregas por serem citadas aqui. As funcionalidades apenas inventariadas nos PRs continuam com o estado documentado em cada fonte.

A colisão em `lib/chatdesk-local.ts` foi reconciliada preservando a reabertura com mensagem nova, a classificação de encerramento e o recibo de retorno de orçamento. O pacote não altera migrações, cron, dependências, configuração de deploy ou variáveis de ambiente.

## Antes de publicar
- Conferir o CI de integração deste SHA. Não usar o resultado isolado de um PR como prova do pacote.
- Homologar com dados fictícios: Atendimento e mídia nas caixas autorizadas; Agenda e atribuição simultânea; Mobile offline com perda de conexão e baixa supervisionada; QR e medidas com os limites registrados; Obras (rascunho, concorrência e compras estimadas); caixa/fiscal em modo consultivo; configurações e isolamento multiempresa.
- Validar push em celular com Central fechada e dispositivo autorizado; testar conectores somente em ambiente apropriado. Não enviar campanha, cobrança ou comunicação real para homologar.
- Exigir autorização de publicação separada, conferir SHA e dependências e preservar versão anterior para reversão. Depois da promoção, checar saúde, módulos autenticados e logs; reverter se ocorrer falha de gravação, isolamento ou regressão operacional.

Não mescle os PRs individuais e este pacote em duplicidade.
