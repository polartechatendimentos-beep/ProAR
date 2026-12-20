# Técnico a caminho

1. No app de campo, dentro da OS, o técnico toca **Estou a caminho** (antes do check-in). Pode informar em quantos minutos chega e desmarcar "Avisar o cliente pelo WhatsApp".
2. A OS passa para "Técnico a caminho" e guarda `onTheWayAt`, `onTheWayBy`, `onTheWayEtaMinutes` e `onTheWayNotice`.
3. O cron `/api/cron/whatsapp` (a cada 5 minutos) manda um aviso por saída, só quando:
   - a variável `PROAR_ON_THE_WAY_NOTICE_ENABLED=true` está na Vercel;
   - a automação de envio da empresa está ligada (a mesma chave dos lembretes);
   - a saída tem no máximo 45 minutos e ainda não houve check-in;
   - o cliente está ligado à OS por um único cadastro (nunca pelo nome ou pelo telefone avulso da OS), tem WhatsApp válido e não recusou mensagens.
4. A fila de envio não repete o aviso da mesma saída. Previsão mostrada: de 10 min antes a 15 min depois da estimativa, sem estender a janela original. Se a estimativa já passou, não informa horário.

Mensagem (exemplo):

> Olá, Marina! Aqui é a PolarTech.
> O técnico Carlos está a caminho para o seu atendimento (OS 1024).
> Previsão de chegada: entre 14:10 e 14:35.
> Se não houver ninguém no local, é só responder esta mensagem.

Ainda não faz: mapa com a posição do técnico em tempo real no link da OS.
