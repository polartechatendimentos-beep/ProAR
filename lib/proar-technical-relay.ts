import {createHash} from "node:crypto";
export type Connection={channel:string;accountNumber:string;instance:string};
export type RelayCase={companyId:string;reference:string;connection:Connection;customerPhone:string;recipientPhones:string[];expiresAt:number;ownerPhone?:string;draft?:{text:string;token:string;sourceEventId:string;expiresAt:number};pendingDispatch?:{requestId:string;text:string;sourceEventId:string;confirmationEventId:string;expiresAt:number};processed:string[];lastDispatch?:{requestId:string;providerMessageId:string;acceptedAt:number}};
export type RelayEvent={companyId:string;phone:string;origin:Connection;id:string;text:string;at:number};
export type RelayLive={companyId:string;customerPhone:string;connection:Connection;handoffPending:boolean;optOut:boolean;assignedInCentral:boolean};
export type RelayPlan={state:RelayCase;status:"blocked"|"claimed"|"preview"|"ready_to_dispatch"|"cancelled";reply:string;dispatch?:{companyId:string;connection:Connection;to:string;text:string;requestId:string}};
const referencePattern="[A-Z0-9]{8,16}";
const caseRef=new RegExp("^ASSUMIR\\s+("+referencePattern+")$","i");
const replyRef=new RegExp("^RESPONDER\\s+("+referencePattern+")\\s+([\\s\\S]{1,2000})$","i");
const confirmRef=new RegExp("^CONFIRMAR ENVIO\\s+("+referencePattern+")\\s+([A-F0-9]{10})$","i");
const cancelRef=new RegExp("^CANCELAR ENVIO\\s+("+referencePattern+")$","i");
const same=(a:Connection,b:Connection)=>a.channel===b.channel&&a.accountNumber===b.accountNumber&&a.instance===b.instance;
export function technicalCommandReference(text:string):string|null{
 const v=text.trim(),m=caseRef.exec(v)||replyRef.exec(v)||confirmRef.exec(v)||cancelRef.exec(v);
 const ref=m?.[1]?.toUpperCase();
 return ref&&/^[A-F0-9]{12}$/.test(ref)?ref:null;
}
const registered=(phone:string)=>/^55\d{10,11}$/.test(phone);
const hash=(parts:unknown[])=>createHash("sha256").update(JSON.stringify(parts)).digest("hex");
/** Pure protocol planning. Caller must persist state with CAS and perform
 * a fresh permission/ownership/origin check before any real provider dispatch.
 * This module never sends, reserves or writes to the ERP. */
export function planTechnicalRelay(c:RelayCase,e:RelayEvent,live:RelayLive,now=Date.now()):RelayPlan{
 const blocked=(reply:string):RelayPlan=>({state:c,status:"blocked",reply});
 if(!c.companyId||e.companyId!==c.companyId||live.companyId!==c.companyId||live.customerPhone!==c.customerPhone||!same(c.connection,e.origin)||!same(c.connection,live.connection)||!registered(e.phone)||!registered(c.customerPhone)||!registered(c.connection.accountNumber)||e.phone===c.customerPhone||e.phone===c.connection.accountNumber||!c.recipientPhones.includes(e.phone)||!live.handoffPending||live.optOut||live.assignedInCentral||now>=c.expiresAt||!Number.isFinite(e.at)||e.at>now+60_000||now-e.at>5*60_000||!e.id||e.id.length>160)return blocked("Atendimento ou origem não confirmado. Abra a Central.");
 if(c.processed.includes(e.id))return blocked("Esta instrução já foi processada. Confira antes de repetir.");
 if(c.pendingDispatch)return blocked("Há um envio confirmado aguardando conferência. Não repita a mensagem.");
 if(c.processed.length>=100)return blocked("Limite de instruções deste protocolo. Abra a Central.");
 const value=e.text.trim(),claim=caseRef.exec(value),reply=replyRef.exec(value),confirm=confirmRef.exec(value),cancel=cancelRef.exec(value),match=claim||reply||confirm||cancel;
 if(!match||match[1].toUpperCase()!==c.reference)return blocked("Use a referência exata do atendimento. Nenhum texto foi encaminhado.");
 const next=structuredClone(c);next.processed.push(e.id);
 if(c.ownerPhone&&c.ownerPhone!==e.phone)return blocked("Outro responsável já assumiu este atendimento.");
 if(claim){next.ownerPhone=e.phone;return {state:next,status:"claimed",reply:"Atendimento assumido. Use RESPONDER "+c.reference+" seguido da mensagem."};}
 if(c.ownerPhone!==e.phone)return blocked("Assuma este atendimento antes de preparar uma resposta.");
 if(reply){
  const text=reply[2].trim();if(!text||text.length>2000)return blocked("Informe uma resposta de até 2.000 caracteres.");
  const token=hash([c.companyId,c.reference,e.phone,e.id,text,c.connection]).slice(0,10).toUpperCase();
  next.draft={text,token,sourceEventId:e.id,expiresAt:Math.min(c.expiresAt,now+5*60_000)};
  return {state:next,status:"preview",reply:"Prévia para o atendimento "+c.reference+":\n"+text+"\nAinda não enviada. Confirme com CONFIRMAR ENVIO "+c.reference+" "+token+"."};
 }
 if(cancel){delete next.draft;return {state:next,status:"cancelled",reply:"Rascunho cancelado. Nenhuma mensagem encaminhada."};}
 const draft=c.draft;
 if(!confirm||!draft||draft.expiresAt<=now||confirm[2].toUpperCase()!==draft.token)return blocked("Confirmação vencida ou inválida. Prepare uma nova resposta.");
 const requestId=hash([c.companyId,c.reference,draft.sourceEventId,draft.token]);
 delete next.draft;
 next.pendingDispatch={requestId,text:draft.text,sourceEventId:draft.sourceEventId,confirmationEventId:e.id,expiresAt:Math.min(c.expiresAt,now+5*60_000)};
 return {state:next,status:"ready_to_dispatch",reply:"Confirmação registrada para conferência final e envio. Entrega ainda não confirmada.",dispatch:{companyId:c.companyId,connection:{...c.connection},to:c.customerPhone,text:draft.text,requestId}};
}
