import {createHash} from "node:crypto";
import type {ActionState} from "./chatdesk-actions.ts";
import type {ChatConversation} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {attendanceFinanceContext} from "./proar-attendance-finance.ts";
import {matchInboundCustomer,inboundMatchTarget} from "./proar-inbound-customer.ts";
export type FinancialArtifactKind="nfse"|"boleto"|"pix";
export type FinancialArtifactTarget={kind:FinancialArtifactKind;recordId:string;customerId:string;fingerprint:string;label:string};
const hash=(values:unknown[])=>createHash("sha256").update(JSON.stringify(values)).digest("hex");
const money=(v:number)=>(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
/** Documents are originals reviewed by the employee, never synthesized from
 * partial fiscal metadata or a nominal financial balance. */
export function authorizedFinancialArtifact(state:ActionState,companyId:string,chat:ChatConversation,origin:WhatsAppOrigin,event:string,kind:FinancialArtifactKind,id:string,now=new Date()):FinancialArtifactTarget|null{
 if(chat.optOut||chat.stage==="Concluído"||!inboundMatchTarget(chat,companyId,chat.phone,origin,event)||! /^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(id))return null;
 const match=matchInboundCustomer(state.customers,chat.phone);
 if(match.status!=="found"||!match.customerId)return null;
 const context=attendanceFinanceContext(state,chat.phone,{finance:kind!=="nfse",fiscal:kind==="nfse"},now);
 if(context.status!=="found")return null;
 if(kind==="nfse"){
  const items=context.fiscal.filter(r=>r.id===id&&r.state==="issued"),rows=state.serviceOrders.filter(r=>r.id===id),r=rows[0];
  if(items.length!==1||rows.length!==1||!r||r.customerId!==match.customerId||typeof r.nfseNumber!=="string"||!r.nfseNumber.trim())return null;
  return {kind,recordId:id,customerId:match.customerId,fingerprint:hash([companyId,kind,id,match.customerId,r.nfseNumber,r.nfseVerificationCode??null,r.nfseValue,r.nfseIssuedAt]),label:"NFS-e "+r.nfseNumber+" · "+money(Math.round(Number(r.nfseValue)*100))};
 }
 const items=context.titles.filter(r=>r.id===id&&r.state==="open"&&r.amountCents!==null&&r.balanceCents===r.amountCents&&r.dueDate),rows=(state.moduleRecords.Financeiro||[]).filter(r=>r.id===id),r=rows[0],title=items[0];
 if(items.length!==1||rows.length!==1||!r||title.amountCents===null)return null;
 const method=String(r.paymentMethod??"").trim().toLowerCase();
 if(method!==kind)return null;
 return {kind,recordId:id,customerId:match.customerId,fingerprint:hash([companyId,kind,id,match.customerId,title.amountCents,title.dueDate,r.paymentMethod,r.serviceOrderId??null]),label:(kind==="pix"?"Pix":"Boleto")+" "+id+" · "+money(title.amountCents)+" · vencimento "+title.dueDate};
}
export function validOriginalPdf(bytes:Uint8Array){
 if(bytes.length<20||bytes.length>4_000_000)return false;
 const b=Buffer.from(bytes);
 return b.subarray(0,5).toString("ascii")==="%PDF-"&&b.subarray(Math.max(0,b.length-1024)).toString("latin1").includes("%%EOF");
}
