import {createHash} from "node:crypto";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {verifiedContextEvent} from "./proar-attendance-system-context.ts";
import type {ChatConversation} from "./chatdesk-local.ts";
const executionStates=new Set(["Técnico a caminho","Técnico no local","Em atendimento","Aguardando material","Aguardando aprovação","Aguardando retorno","Aguardando assinatura"]);
export const validNoteOrderId=(id:unknown):id is string=>typeof id==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(id);
/** Only an actual customer report, explicitly reviewed by staff. Do not
 * interpret it as diagnosis or copy credentials, financial data or media. */
export function reportNoteText(chat:ChatConversation,eventId:string,now=Date.now()){
 const m=chat.messages.find(x=>x.id===eventId&&x.direction==="in");
 const text=typeof m?.text==="string"?m.text.trim():"",at=Date.parse(m?.at||"");
 if(!m||m.hiddenLocally||m.editedAt||m.mediaKind||!Number.isFinite(at)||at>now||now-at>86400000||text.length<5||text.length>600||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(text)||/(?:senha|token|codigo de acesso|contraseña|cart[aã]o|pix|boleto|cpf|cnpj|chave de acesso|credencial|password)/i.test(text.normalize("NFD").replace(/\p{Diacritic}/gu,""))||/(?:\d[ .\/-]?){9,}/.test(text))return null;
 return text;
}
export function noteEventId(chat:ChatConversation,account:string,eventId:string){
 const event=chat.messages.find(m=>m.id===eventId&&m.direction==="in");
 return "wa-report:"+createHash("sha256").update(JSON.stringify([chat.companyId,chat.phone,account,event?.origin?.instance,eventId])).digest("hex");
}
export function planOrderNote(state:ActionState,chat:ChatConversation,account:string,channel:string,eventId:string,orderId:string,expectedText:string,now=new Date()){
 if(!validNoteOrderId(orderId)||!verifiedContextEvent(chat,chat.companyId,channel,account,eventId))throw Error("Atendimento ou origem alterado.");
 const text=reportNoteText(chat,eventId,now.getTime());
 if(!text||text!==expectedText)throw Error("Relato alterado ou inadequado para nota interna.");
 const match=matchInboundCustomer(state.customers,chat.phone);
 if(match.status!=="found"||!match.customerId||chat.orderId&&chat.orderId!==orderId)throw Error("Confira o cadastro e a OS vinculada.");
 const rows=state.serviceOrders.filter(r=>r.id===orderId);
 if(rows.length!==1||rows[0].customerId!==match.customerId)throw Error("OS não confirmada para o cliente.");
 const row=rows[0],id=noteEventId(chat,account,eventId),note="Relato do cliente via WhatsApp (não é diagnóstico): "+text;
 const occurrences=state.serviceOrders.flatMap(r=>Array.isArray(r.timeline)?r.timeline.filter(e=>e&&typeof e==="object"&&e.id===id).map(e=>({order:r.id,event:e})):[]);
 if(occurrences.length){
  if(occurrences.length===1&&occurrences[0].order===orderId&&occurrences[0].event.internalNote===note&&occurrences[0].event.customerVisible===false&&occurrences[0].event.whatsappQueued===false)return {next:state,id,note,replay:true};
  throw Error("Relato já registrado em outra OS ou com dados inconsistentes.");
 }
 if(!executionStates.has(String(row.status)))throw Error("O registro é permitido apenas durante a execução da OS.");
 const next=structuredClone(state),target=next.serviceOrders.find(r=>r.id===orderId)!;
 target.timeline=[...(Array.isArray(target.timeline)?target.timeline:[]),{id,createdAt:now.toISOString(),previousStatus:row.status,status:row.status,technician:String(row.tech||""),internalNote:note,customerVisible:false,whatsappQueued:false}];
 target.changeReason="Relato recebido no atendimento, revisado pela equipe";
 return {next,id,note,replay:false};
}
export function persistedOrderNote(rows:readonly ActionRow[],orderId:string,id:string,note:string){
 const matches=rows.filter(r=>r.id===orderId);
 if(matches.length!==1||!Array.isArray(matches[0].timeline))return false;
 const entries=matches[0].timeline.filter(e=>e&&typeof e==="object"&&e.id===id);
 return entries.length===1&&entries[0].internalNote===note&&entries[0].customerVisible===false&&entries[0].whatsappQueued===false;
}
