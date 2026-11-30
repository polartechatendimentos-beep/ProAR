/** Presentation only: none of these local states means the operation was confirmed. */
export function desktopOsQueueDisplay({sending, review, online, scheduled}: {
  sending: boolean; review: boolean; online: boolean; scheduled: boolean;
}) {
  const action = scheduled ? "Enviar e verificar horário" : "Enviar rascunho";
  if (sending) return {label: "Verificando no servidor", tone: "progress", action: "Conferindo…", hint: "Aguarde a confirmação do servidor antes de criar outra OS."};
  if (review) return {label: "Revisão necessária", tone: "attention", action, hint: "Confira o motivo abaixo antes de tentar de novo."};
  if (!online) return {label: "Sem internet • aguardando envio", tone: "waiting", action, hint: "Volte a esta lista quando a conexão retornar para enviar o pedido."};
  return {label: "Aguardando envio manual", tone: "waiting", action, hint: "Envie o pedido abaixo. O servidor vai verificar os dados antes de confirmar."};
}

export function mobileOsQueueDisplay({blocked, changed, pending, sent, local, connected, authorized, busy, requiresEditor = false}: {
  blocked: boolean; changed: boolean; pending: boolean; sent: boolean; local: boolean;
  connected: boolean; authorized: boolean; busy: boolean; requiresEditor?: boolean;
}) {
  if (blocked || (changed && !sent)) return {label: "Revisão necessária", showRetry: false, canRetry: false, hint: "Abra a O.S. para comparar e revisar. Nenhum dado foi substituído automaticamente."};
  if (pending && requiresEditor && !sent) return {label: "Aguardando envio", showRetry: false, canRetry: false, hint: "Abra a O.S. para registrar a chegada ou concluir com as verificações necessárias."};
  if (pending) return {
    label: sent ? "Confirmação do servidor pendente" : "Aguardando envio",
    showRetry: true, canRetry: connected && authorized && !busy,
    hint: !authorized ? "Esta O.S. não está autorizada na lista atual. O registro local foi preservado."
      : !connected ? "Conecte ao ProAR e atualize a lista para reenviar."
      : busy ? "Aguarde a operação em andamento."
      : sent ? "Reenvie a operação original para verificar se já foi recebida." : "Envie a operação original quando estiver pronto.",
  };
  if (local) return {label: "Rascunho salvo neste aparelho", showRetry: false, canRetry: false, hint: "Retome a edição. O rascunho ainda não foi enviado."};
  return {label: connected ? "Carregada do servidor" : "Disponível na cópia offline", showRetry: false, canRetry: false, hint: ""};
}
