/** Display and search only. Never changes a contact identity or delivery state. */
export function normalizeInboxSearch(value:string){return value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ").trim();}
export function inboxSearchMatches(query:string,values:readonly (string|undefined|null)[],phone?:string){
 const needle=normalizeInboxSearch(query),digits=/^[+\d\s().-]+$/.test(query)?query.replace(/\D/g,""):"";
 return !needle||values.some(value=>normalizeInboxSearch(value||"").includes(needle))||Boolean(phone&&digits.length>=3&&phone.replace(/\D/g,"").includes(digits));
}
const stampFormatter=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"});
const timeFormatter=new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",timeStyle:"short"});
export function inboxTimestamp(at:string,clockOnly=false){
 const date=new Date(at);
 return Number.isFinite(date.getTime())?(clockOnly?timeFormatter:stampFormatter).format(date):"";
}
export function inboxDeliveryLabel(value?:string){return value==="delivered"?"Entrega confirmada pelo WhatsApp":value==="read"?"Lida no WhatsApp":value==="failed"?"Falha informada pelo WhatsApp":"";}
export function inboxStatusLabel(value?:string){return value==="accepted"?"Enviada ao WhatsApp; entrega não confirmada":value==="processing"?"Em processamento":value==="blocked-optout"?"Bloqueado por pedido do cliente":value==="disconnected"?"Desconectado; confira antes de reenviar":value?"Sem confirmação; conferir":"";}
export function inboxMessageStatus(direction:string,delivery?:string,status?:string){
 if(direction==="in")return "Recebida";
 if(direction==="note")return "Nota interna";
 if(direction==="event")return "Registro interno";
 if(direction==="out")return inboxDeliveryLabel(delivery)||inboxStatusLabel(status);
 return "";
}
