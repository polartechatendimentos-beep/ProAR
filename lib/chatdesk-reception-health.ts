/** Read-only health signal derived from confirmed provider configuration and the queue sample.
 * Absence of recent traffic must never be treated as a proven outage or delivery guarantee. */
export type ReceptionHealthInput = {
 connection:"open"|"closed"|"unknown"|"not_configured";
 webhook:"configured"|"needs_setup"|"unknown";
 lastInbound:string|null;
 checkedAt:string;queueChecked?:boolean;partial?:boolean;
};
export function receptionHealth(data:ReceptionHealthInput):{tone:"warning"|"error"|"info";title:string;detail:string}{
 if(data.connection==="closed"||data.connection==="not_configured")
  return {tone:"error",title:"Conexão não está aberta",detail:"Confira o estado do WhatsApp da empresa e o pareamento na aba de conexão."};
 if(data.webhook==="needs_setup")return {tone:"error",title:"Recebimento não configurado corretamente",detail:"Confira a configuração do webhook antes de ativar as respostas automáticas."};
 if(data.connection!=="open"||data.webhook!=="configured"||!data.queueChecked)
  return {tone:"warning",title:"Recebimento não confirmado",detail:"Não foi possível conferir todos os sinais. Atualize o diagnóstico antes de concluir que está funcionando."};
 const checked=Date.parse(data.checkedAt),last=Date.parse(data.lastInbound||"");
 if(!Number.isFinite(last)||!Number.isFinite(checked)||last>checked)
  return {tone:"warning",title:"Nenhuma entrada recente confirmada",detail:"Confira o histórico e faça um teste de recebimento em número autorizado. Uma amostra sem mensagens não comprova falha."};
 const elapsedHours=Math.floor((checked-last)/3_600_000);
 if(elapsedHours>=24){
  const days=Math.floor(elapsedHours/24);
  return {tone:"warning",title:`Sem nova entrada registrada há ${days} ${days===1?"dia":"dias"}`,detail:"Conexão e webhook estão configurados, mas não há registro recente na fila consultada. Pode não ter havido mensagens; valide o recebimento com um número autorizado."};
 }
 return {tone:"info",title:"Entrada recente encontrada",detail:"A configuração foi confirmada e existe entrada recente. Isso não comprova que toda nova mensagem será recebida."};
}
