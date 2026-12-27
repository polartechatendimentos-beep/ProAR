import {createHash} from "node:crypto";
import type {ActionState,ActionRow} from "./chatdesk-actions.ts";
import {actionPhone} from "./chatdesk-actions.ts";
import type {ChatConversation,ChatMessage,ChatFollowUpTask,LocalChatSettings} from "./chatdesk-local.ts";
import {localTriage} from "./chatdesk-local.ts";
import {crmConversationOrigin,crmSourceMessage} from "./proar-crm-evidence.ts";
import {matchInboundCustomer} from "./proar-inbound-customer.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";
import {executionStatus} from "./proar-attendance-execution.ts";
import {attendanceFinanceContext,financeQuestion} from "./proar-attendance-finance.ts";
import {agendaToday,validAgendaDate} from "./agenda-calendar.ts";
export type SelfServiceKind="status"|"payment"|"balance"|"invoice"|"copy"|"return";
type Plan={key:string;reply:string;first:boolean;handoff:boolean;followUpTask?:ChatFollowUpTask};
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim():"";
const safeId=(id:unknown):id is string=>typeof id==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(id);
const words:Record<SelfServiceKind,string>={status:"STATUS",payment:"PAGAMENTO",balance:"VENCIMENTO",invoice:"NOTA",copy:"SEGUNDA VIA",return:"GARANTIA"};
const fromWord=(v:string):SelfServiceKind|null=>(Object.keys(words) as SelfServiceKind[]).find(k=>words[k]===v.toUpperCase())??null;
const command=/^CONSULTAR\s+(STATUS|PAGAMENTO|VENCIMENTO|NOTA|SEGUNDA VIA|GARANTIA)\s+OS\s+([#A-Za-z0-9][A-Za-z0-9-]{0,95})\s*\|\s*([^\r\n|]{10,180})[.!]?$/i;
function intent(text:string):SelfServiceKind|null{
 const q=norm(text);
 if(/\b(?:cancelar|reagendar|estorno|reembolso|desconto|contestar|pagar agora|parcelar|alterar|mudar|orcamento)\b/.test(q))return null;
 if(/\b(?:garantia|retorno tecnico|retorno do tecnico)\b/.test(q))return "return";
 if(/\b(?:status|andamento|acompanhar|situacao|tecnico a caminho|tecnico chegou)\b/.test(q)&&/\b(?:os|ordem|servico|atendimento|tecnico)\b/.test(q))return "status";
 const f=financeQuestion(text);
 return f==="invoice"?"invoice":f==="payment"?"payment":f==="second-copy"?"copy":f==="balance"?"balance":null;
}
function previousKind(chat:ChatConversation,e:ChatMessage,now:number){
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),p=turns.at(-2);
 const prefix="proar-ia:self-identify:";
 if(turns.at(-1)?.id!==e.id||!p||p.direction!=="out"||p.actor!=="local-assistant"||p.status!=="accepted"||!p.providerMessageId||!["delivered","read"].includes(p.deliveryStatus||"")||!p.assistantReplyKey?.startsWith(prefix)||p.hiddenLocally||p.editedAt||p.mediaKind||e.replyToId&&e.replyToId!==p.id&&e.replyToId!==p.providerMessageId||!Number.isFinite(Date.parse(p.at))||Date.parse(p.at)>now||now-Date.parse(p.at)>20*60000)return null;
 const k=p.assistantReplyKey.slice(prefix.length) as SelfServiceKind;
 return Object.hasOwn(words,k)?k:null;
}
function maskedReview():Plan{
 return {key:"proar-ia:self-review",reply:"Para proteger os dados do atendimento, precisamos conferir essas informações com a equipe. Vou deixar a solicitação para revisão, sem confirmar dados de terceiros.",first:false,handoff:true};
}
function suppliedOrderId(text:string){
 const matches=[...text.matchAll(/\bOS\s*#?([A-Za-z0-9][A-Za-z0-9-]{0,95})\b/gi)].map(m=>m[1]).filter(value=>/\d/.test(value));
 return matches.length===1?matches[0]:null;
}
function customerPhone(v:unknown){try{return actionPhone(v);}catch{return "";}}
const money=(n:number)=>(n/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
/** The customer provides both their order reference and the address already
 * known to them. Combined with original physical account and matched active
 * customer, this only authorizes a minimal status answer, not bank data,
 * documents, identity changes or unrestricted service history. */
export function planVerifiedSelfService(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,e:ChatMessage,now=new Date()):Plan|null{
 const ms=now.getTime(),origin=crmConversationOrigin(chat),t=localTriage(e.text);
 if(!settings.autonomous?.enabled||!settings.autonomous.selfServiceEnabled||!settings.botEnabled||!settings.botTestPhone||settings.botTestPhone!==chat.phone||settings.companyId!==chat.companyId||chat.botPaused||chat.assignee||chat.optOut||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,ms)||!origin||!crmSourceMessage(chat,e,origin)||t.urgent||t.complaint||t.optOut||chat.messages.findLast(m=>m.direction==="in"||m.direction==="out")?.id!==e.id||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>ms||ms-Date.parse(e.at)>15*60000)return null;
 const direct=command.exec(e.text.trim()),prior=previousKind(chat,e,ms);
 const rawSimple=prior?/^(?:OS\s+#?)?([#A-Za-z0-9][A-Za-z0-9-]{0,95})(?:\s*\|\s*|\s*;\s*|\s*,\s*|\s+-\s+|\s+)([^\r\n|]{10,180})$/i.exec(e.text.trim()):null;
 const simple=rawSimple&&(/\d/.test(rawSimple[1])||e.text.includes("|"))?rawSimple:null;
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),priorSource=turns.at(-3),priorPrompt=turns.at(-2);
 const priorId=prior&&priorSource?.direction==="in"&&crmSourceMessage(chat,priorSource,origin)?suppliedOrderId(priorSource.text):null;
 const addressOnly=prior&&priorId&&priorPrompt?.text.includes("OS "+priorId+",")&&!simple&&!direct&&e.text.trim().length>=12&&e.text.trim().length<=180?e.text.trim():null;
 const kind=direct?fromWord(direct[1]):simple||addressOnly?prior:intent(e.text);
 if(!kind)return null;
 // For privacy, the challenge never indicates whether the phone, OS or
 // address exists, and never displays an address pulled from the ERP.
 if(!direct&&!simple&&!addressOnly){const supplied=suppliedOrderId(e.text);return {key:"proar-ia:self-identify:"+kind,reply:supplied?"Para conferir a OS "+supplied+", pode me informar o endereço completo do atendimento?":"Para conferir com segurança, preciso do número da OS e do endereço completo do atendimento. Pode me passar os dois, separados por uma barra (|)?",first:false,handoff:false};}
 const id=direct?.[2]??simple?.[1]??priorId,address=direct?.[3]??simple?.[2]??addressOnly;
 if(!safeId(id)||!address||norm(address).length<12)return maskedReview();
 const match=matchInboundCustomer(state.customers,chat.phone),rows=state.serviceOrders.filter(o=>String(o.id).toUpperCase()===id.toUpperCase()),o=rows[0];
 if(match.status!=="found"||rows.length!==1||!o||o.customerId!==match.customerId||norm(o.address)!==norm(address)||!safeId(o.id)||o.whatsappOptOut===true||o.whatsappPhone&&customerPhone(o.whatsappPhone)!==chat.phone||o.autonomousOriginChannel&&(o.autonomousOriginChannel!==origin.channel||o.autonomousOriginAccount!==origin.accountNumber||o.autonomousOriginInstance!==origin.instance))return maskedReview();
 const customer=state.customers.find(c=>c.id===match.customerId);if(!customer||customer.whatsappOptOut===true)return maskedReview();
 const prefix="Sobre a OS "+o.id+": ";
 if(kind==="status"){
  const date=typeof o.date==="string"?o.date:"",status=executionStatus({id:o.id,service:"",status:String(o.status??""),date,time:"",unit:"",late:validAgendaDate(date)&&date<agendaToday(now)&&!o.checkInAt&&!o.checkOutAt},now);
  return status?{key:"proar-ia:self-status",reply:prefix+status.detail,first:false,handoff:false}:maskedReview();
 }
 if(kind==="return"){
  // A return request is not an approved warranty or a new scheduled OS.
  // Existing pending work is preserved and the technical team receives context.
  if(!/^(concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(norm(o.status))||(!Number.isFinite(Date.parse(String(o.checkOutAt??o.completedAt??"")))||Date.parse(String(o.checkOutAt??o.completedAt??""))>ms))return maskedReview();
  const id="return:"+createHash("sha256").update(JSON.stringify([chat.companyId,o.id,e.id])).digest("hex").slice(0,32),at=now.toISOString();
  const followUpTask:ChatFollowUpTask={id,sourceKey:String(o.id),sourceRule:"selfservice-return",dueAt:at,createdAt:at,note:"Solicitação de retorno/garantia vinculada à OS "+o.id+". Conferir sintoma e condições aplicáveis; nenhuma cobertura, custo ou novo agendamento foi confirmado.",ownerUsername:"team:Técnico",ownerName:"Equipe Técnica",status:"Pendente"};
  return {key:"proar-ia:self-return",reply:prefix+(chat.followUpTask?.status==="Pendente"?"A equipe técnica vai conferir sua solicitação junto ao retorno pendente.":"Registrei sua solicitação de retorno para a equipe técnica conferir as condições da garantia.")+" Ainda não confirmei cobertura nem nova visita.",first:false,handoff:true,...(chat.followUpTask?.status==="Pendente"?{}:{followUpTask})};
 }
 if(o.whatsappConsent!==true||customerPhone(o.whatsappPhone)!==chat.phone)return maskedReview();
 const context=attendanceFinanceContext(state,chat.phone,{finance:kind!=="invoice",fiscal:kind==="invoice"},now);
 if(context.status!=="found")return maskedReview();
 if(kind==="invoice"){
  const fiscal=context.fiscal.filter(r=>r.id===o.id);
  return {key:"proar-ia:self-fiscal",reply:fiscal.length===1&&fiscal[0].state==="issued"?prefix+"A NFS-e consta emitida. A equipe precisa conferir o documento antes de disponibilizar a cópia.":prefix+"A equipe precisa conferir a situação da nota fiscal.",first:false,handoff:true};
 }
 if(kind==="copy")return {key:"proar-ia:self-finance-copy",reply:prefix+"Vou deixar a solicitação da segunda via para o financeiro conferir o documento e destinatário. Não vou gerar código ou link sem validação.",first:false,handoff:true};
 const source:ActionRow[]=(state.moduleRecords.Financeiro??[]).filter(x=>x.transactionType==="Receber"&&x.serviceOrderId===o.id),titles=context.titles.filter(r=>r.orderId===o.id);
 if(source.length!==1||titles.length!==1||titles[0].id!==source[0].id)return maskedReview();
 const title=titles[0];
 if(title.state==="reconciled")return {key:"proar-ia:self-payment",reply:prefix+"O pagamento consta integralmente recebido, com conciliação bancária registrada.",first:false,handoff:false};
 if(title.state==="settled")return {key:"proar-ia:self-payment-review",reply:prefix+"A baixa consta no sistema, mas ainda precisamos conferir a conciliação bancária.",first:false,handoff:true};
 if(kind==="balance"&&["open","partial"].includes(title.state)&&title.balanceCents!==null&&title.dueDate)return {key:"proar-ia:self-payment-balance",reply:prefix+"O saldo nominal registrado é "+money(title.balanceCents)+", com vencimento em "+title.dueDate.split("-").reverse().join("/")+". Se precisar da segunda via ou de condições diferentes, a equipe pode conferir.",first:false,handoff:false};
 return {key:"proar-ia:self-payment-review",reply:prefix+"Precisamos conferir o pagamento com o financeiro antes de confirmar a baixa.",first:false,handoff:true};
}
