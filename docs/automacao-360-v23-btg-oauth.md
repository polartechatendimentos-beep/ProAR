# Automação 360 — V23: autorização e QR BTG sandbox
Referências oficiais:
- https://developers.empresas.btgpactual.com/docs/sandbox
- https://developers.empresas.btgpactual.com/es/docs/starting-doc/Integrando/Fluxo%20de%20autoriza%C3%A7%C3%A3o/Authorization%20Code%20com%20PKCE
- https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/APIs/definicoes-gerais
- https://developers.empresas.btgpactual.com/en/docs/tecspecs/Banking%20-%20PixCashin-spec
- https://developers.empresas.btgpactual.com/docs/starting-doc/Integrando/Webhooks/utilize-webhooks-para-receber-atualiza%C3%A7%C3%B5es-sobre-produtos-conectados

O sandbox oficial usa CNPJ fixo 30306294000145 e respostas pré-determinadas; não demonstra pagamento real ou dinâmica de estados. Não simular confirmação real. O suporte a webhooks de sandbox é limitado. Não houve tráfego ao banco nesta entrega.
## Configuração
Registrar aplicativo PKCE no ambiente sandbox da Área do Desenvolvedor. Autorizar escopos openid e empresas.btgpactual.com/pix-cash-in. Cadastrar callback exato https://polartech.proar.online/api/automation/btg-pix/oauth/callback. Configurar PROAR_BTG_SANDBOX_ENABLED=true, PROAR_BTG_SANDBOX_COMPANY_ID=30306294000145, PROAR_BTG_SANDBOX_CLIENT_ID, PROAR_BTG_OAUTH_ENCRYPTION_KEY (segredo aleatório de alta entropia com 32+ caracteres), PROAR_BTG_SANDBOX_PIX_KEY de testes. Sem segredos no Git ou no chat. A autenticação exige sessão ProAR ativa no retorno. OAuth usa PKCE S256, estado aleatório armazenado apenas como hash, verificador criptografado, expiração de 10 min e consumo único por empresa/ator. Troca de código no servidor com issuer fixo. Aceita token Bearer de escopo explícito e duração limitada, não utiliza id_token para autenticar o usuário ProAR. Criptografia AES-GCM vinculada à empresa/aplicativo/CNPJ. Sem refresh token persistido: renovação exige novo consentimento; remover sessão local não revoga no banco. Se OAuth não estiver configurado, mantém opção anterior de token de teste manual; quando OAuth configurado não faz fallback a esse token. Não habilita DPoP nem fluxo de cliente confidencial; homologar tipo de aplicativo, retorno issuer e escopo com BTG antes de usar. 
## QR
Aceita location.url apenas HTTPS, host estático BTG e caminho exato do CNPJ sandbox e locationId; proxy autenticado limita PNG a 256 KiB/1024px sem redirecionamento. Não gera QR local nem decodifica imagem para comparar com EMV; se banco não fornecer endereço compatível, conserva copia e cola. Nunca usar em pagamento real. 
## Testes
Migração V23 (quatro comandos) aplicada em banco isolado; testes SQL confirmam isolamento, expiração, consumo único e ausência de tokens reais. Testes unitários PKCE, AES-GCM e QR adicionados. CI pendente. Falta fluxo OAuth real, resposta Pix oficial em sandbox e confirmação de layout autenticada. Sem webhook, baixa, autorização de produção ou transferência. Nenhuma mudança de CSS.
