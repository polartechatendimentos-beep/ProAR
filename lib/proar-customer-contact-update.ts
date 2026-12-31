import {createHash} from "node:crypto";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import {matchInboundCustomer,inboundMatchTarget} from "./proar-inbound-customer.ts";
type Patch={email:string}|{street:string;addressNumber:string;neighborhood:string;city:string;state:string;zipCode:string;complement?:string;address:string};
export type CustomerContactProposal={reviewer?:string;proposalText?:string;companyId:string;customerId:string;phone:string;origin:WhatsAppOrigin;sourceEventId:string;requestId:string;reference:string;createdAt:number;expiresAt:number;revision:number;patch:Patch;priorFingerprint:string};
const clean=(v:unknown,max=120)=>typeof v==="string"&&v.trim()&&v.trim().length<=max&&!/[\u0000-\u001f\u007f<>]/.test(v)?v.trim():"";
const same=(a:WhatsAppOrigin|undefined,b:WhatsAppOrigin)=>Boolean(a?.accountNumber&&a.accountNumber===b.accountNumber&&a.channel===b.channel&&a.instance===b.instance);
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const editableKeys=["email","address","street","addressNumber","neighborhood","city","state","zipCode","complement"] as const;
const fingerprint=(row:ActionRow)=>hash(editableKeys.map(k=>[k,row[k]??null]));
/** Accept only explicit structured contact changes, not CNPJ/name/phone,
 * credit, permissions, billing settings or arbitrary fields. The proposal is
 * made from a literal customer instruction, not a guessed value. */
export function parseCustomerContactUpdate(text:string):Patch|null{
 const fields=text.split("|").map(s=>s.trim());
 if(fields[0]?.toLocaleUpperCase("pt-BR")!=="ATUALIZAR CADASTRO")return null;
 if(fields[1]?.toUpperCase()==="EMAIL"&&fields.length===3){
  const email=clean(fields[2],180);
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)?{email}:null;
 }
 if(fields[1]?.toUpperCase()!=="ENDEREÇO"&&fields[1]?.toUpperCase()!=="ENDERECO")return null;
 if(![8,9].includes(fields.length))return null;
 const [street,addressNumber,neighborhood,city,stateRaw,zipRaw,complementRaw]=fields.slice(2);
 const values=[street,addressNumber,neighborhood,city].map(s=>clean(s));
 const state=clean(stateRaw,2).toUpperCase(),zipCode=clean(zipRaw,9).replace("-",""),complement=complementRaw===undefined?"":clean(complementRaw);
 if(values.some(s=>!s)||! /^(?:AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(state)||! /^\d{8}$/.test(zipCode)||complementRaw!==undefined&&!complement)return null;
 const [s,n,b,c]=values;
 return {street:s,addressNumber:n,neighborhood:b,city:c,state,zipCode,complement,address:[s+", "+n,complement,b,c+" - "+state,zipCode].filter(Boolean).join(", ")};
}
export function prepareCustomerContactProposal(state:ActionState,companyId:string,chat:ChatConversation,origin:WhatsAppOrigin,event:ChatMessage,requestId:string,now:number,reviewerVerifiedHolder:boolean):CustomerContactProposal|null{
 if(!reviewerVerifiedHolder||chat.optOut||chat.stage==="Concluído"||!Number.isFinite(now)||!Number.isSafeInteger(state._revision)||state._revision===undefined||! /^[a-f0-9-]{36}$/i.test(requestId)||!inboundMatchTarget(chat,companyId,chat.phone,origin,event.id))return null;
 const actual=chat.messages.find(m=>m.id===event.id);
 if(!actual||actual.direction!=="in"||actual.mediaKind||actual.text!==event.text||actual.at!==event.at||!same(actual.origin,origin)||!Number.isFinite(Date.parse(actual.at))||now-Date.parse(actual.at)>15*60_000||Date.parse(actual.at)>now)return null;
 const match=matchInboundCustomer(state.customers,chat.phone),patch=parseCustomerContactUpdate(actual.text);
 if(match.status!=="found"||!match.customerId||!patch)return null;
 const customer=state.customers.find(r=>r.id===match.customerId);if(!customer)return null;
 // Primary address can be distinct from a branch/service location; do not alter
 // it based on a chat when a multi-unit customer has unresolved location scope.
 if("address" in patch&&(Number(customer.units)>0||(state.moduleRecords["Unidades e setores"]||[]).some(r=>r.customerId===customer.id)))return null;
 if(Object.entries(patch).every(([k,v])=>customer[k]===v))return null;
 const reference=hash([companyId,requestId,event.id,match.customerId,origin,patch]).slice(0,10).toUpperCase();
 return {companyId,customerId:match.customerId,phone:chat.phone,origin:{...origin},sourceEventId:event.id,requestId,reference,createdAt:now,expiresAt:now+15*60_000,revision:state._revision,patch,priorFingerprint:fingerprint(customer)};
}
/** Pure CAS-ready proposal, not an ERP update. Requires an accepted proposal
 * message in this conversation, direct explicit confirmation and a fresh
 * authenticated employee who verified the holder; stale changes are refused.
 * The caller must authorize clientes.editar, preserve audit and commit ERP CAS. */
export function prepareConfirmedCustomerContactUpdate(state:ActionState,companyId:string,chat:ChatConversation,proposal:CustomerContactProposal,confirmationId:string,actor:{canEdit:boolean;holderVerified:boolean;username:string},now:number){
 if(!Number.isFinite(proposal.createdAt)||proposal.expiresAt!==proposal.createdAt+15*60_000||! /^[a-f0-9-]{36}$/i.test(proposal.requestId)||proposal.reference!==hash([companyId,proposal.requestId,proposal.sourceEventId,proposal.customerId,proposal.origin,proposal.patch]).slice(0,10).toUpperCase()||!actor.canEdit||!actor.holderVerified||!actor.username.trim()||chat.optOut||chat.stage==="Concluído"||companyId!==proposal.companyId||chat.companyId!==companyId||chat.phone!==proposal.phone||state._revision!==proposal.revision||!Number.isFinite(now)||now>=proposal.expiresAt||!inboundMatchTarget(chat,companyId,chat.phone,proposal.origin,confirmationId))return null;
 const last=chat.messages.findLast(m=>m.direction==="in"),source=chat.messages.find(m=>m.id===proposal.sourceEventId);
 if(!last||last.id!==confirmationId||last.mediaKind||!source||source.direction!=="in"||source.mediaKind||source.hiddenLocally||source.editedAt||!same(source.origin,proposal.origin)||!Number.isFinite(Date.parse(last.at))||Date.parse(last.at)<proposal.createdAt||Date.parse(last.at)>now||last.text.trim().toUpperCase()!=="CONFIRMO CADASTRO "+proposal.reference)return null;
 const approved=chat.messages.slice(0,chat.messages.indexOf(last)).findLast(m=>m.direction==="in"||m.direction==="out");
 if(!approved||approved.direction!=="out"||(!proposal.reviewer&&(approved.actor!=="local-assistant"||approved.id!=="local:"+proposal.sourceEventId||approved.assistantReplyKey!=="cadastro:proposta:"+proposal.reference))||(proposal.reviewer&&(!proposal.proposalText||proposal.proposalText!==customerContactDraft(proposal)||approved.actor!==proposal.reviewer||!approved.providerMessageId||approved.text!==proposal.proposalText&&(!approved.text.endsWith("\n"+proposal.proposalText)||!/^\*[^\r\n*]{1,100}(?:(?: — | - )[^\r\n*]{1,70})?:\*\n$/.test(approved.text.slice(0,-proposal.proposalText.length)))))||approved.status!=="accepted"||approved.deliveryStatus==="failed"||approved.hiddenLocally||approved.editedAt||!same(approved.origin,proposal.origin)||Date.parse(approved.at)<proposal.createdAt||Date.parse(approved.at)>Date.parse(last.at)||!Number.isFinite(Date.parse(approved.at)))return null;
 const patch=parseCustomerContactUpdate(source.text),match=matchInboundCustomer(state.customers,chat.phone),customer=state.customers.find(r=>r.id===proposal.customerId);
 if(!patch||hash(patch)!==hash(proposal.patch)||match.status!=="found"||match.customerId!==proposal.customerId||!customer||fingerprint(customer)!==proposal.priorFingerprint)return null;
 if("address" in patch&&(Number(customer.units)>0||(state.moduleRecords["Unidades e setores"]||[]).some(r=>r.customerId===customer.id)||proposal.reviewer&&state.serviceOrders.some(r=>r.customerId===customer.id&&!/^(?:conclu[ií]d[ao]|cancelad[ao]|faturad[ao])$/i.test(String(r.status??"")))))return null;
 const next=structuredClone(state);
 const index=next.customers.findIndex(r=>r.id===proposal.customerId);
 next.customers[index]={...next.customers[index],...patch,changeReason:"Atualização cadastral explicitamente confirmada na Central",updatedAt:new Date(now).toISOString(),updatedBy:actor.username,...(proposal.reviewer?{contactUpdateReference:proposal.reference,contactUpdateRequestId:proposal.requestId}: {})};
 return {next,customerId:proposal.customerId,requestId:proposal.requestId,expectedRevision:proposal.revision};
}

/** Review-only text is generated from the literal customer request. The
 * operator uses the ordinary authorized WhatsApp composer; no auto send. */
export function customerContactDraft(proposal:CustomerContactProposal){
 return "Vamos confirmar a alteração solicitada no seu cadastro: "+("email" in proposal.patch?"e-mail "+proposal.patch.email:"endereço "+proposal.patch.address)+". Se os dados estiverem corretos, responda CONFIRMO CADASTRO "+proposal.reference+".";
}
export function prepareStaffCustomerContactProposal(state:ActionState,companyId:string,chat:ChatConversation,origin:WhatsAppOrigin,event:ChatMessage,requestId:string,now:number,reviewer:string,holderVerified:boolean){
 if(!reviewer.trim())return null;
 const p=prepareCustomerContactProposal(state,companyId,chat,origin,event,requestId,now,holderVerified);
 if(!p)return null;
 if("address" in p.patch&&state.serviceOrders.some(r=>r.customerId===p.customerId&&!/^(?:conclu[ií]d[ao]|cancelad[ao]|faturad[ao])$/i.test(String(r.status??""))))return null;
 return {...p,reviewer,proposalText:customerContactDraft(p)};
}
export function persistedCustomerContactUpdate(state:Pick<ActionState,"customers">,proposal:CustomerContactProposal){
 const matches=state.customers.filter(r=>r.id===proposal.customerId),c=matches[0];
 return matches.length===1&&c.contactUpdateReference===proposal.reference&&c.contactUpdateRequestId===proposal.requestId&&Object.entries(proposal.patch).every(([k,v])=>c[k]===v);
}
