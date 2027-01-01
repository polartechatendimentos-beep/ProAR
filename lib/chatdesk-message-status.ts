/** A provider acceptance is not proof that the recipient received the message. */
export function chatMessageStatus(status?:string,delivery?:string){
 if(delivery==="read")return {icon:"✓✓",label:"Lida no WhatsApp",tone:"read"};
 if(delivery==="delivered")return {icon:"✓✓",label:"Entrega confirmada pelo WhatsApp",tone:"delivered"};
 if(delivery==="failed")return {icon:"!",label:"Falha informada pelo WhatsApp",tone:"failed"};
 if(status==="accepted"||status==="sent")return {icon:"✓",label:"Enviada ao WhatsApp; entrega não confirmada",tone:"sent"};
 if(status==="processing"||status==="pending")return {icon:"…",label:"Em processamento",tone:"pending"};
 if(status==="blocked-optout")return {icon:"!",label:"Bloqueado por pedido do cliente",tone:"failed"};
 if(status==="disconnected")return {icon:"!",label:"Desconectado; confira antes de reenviar",tone:"failed"};
 return status||delivery?{icon:"?",label:"Sem confirmação; conferir",tone:"unknown"}:null;
}
