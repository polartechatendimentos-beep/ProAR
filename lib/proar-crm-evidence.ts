import {localTriage,type ChatConversation,type ChatMessage} from "./chatdesk-local.ts";
import type {WhatsAppOrigin} from "./whatsapp-account-origin.ts";
import type {ActionRow,ActionState} from "./chatdesk-actions.ts";
import {attendanceFinanceContext} from "./proar-attendance-finance.ts";
import {budgetVersion} from "./budget-link.ts";
import {complaintIntent} from "./proar-attendance-complaint.ts";
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").trim().toLowerCase():"";
const same=(a:WhatsAppOrigin|undefined,b:WhatsAppOrigin|undefined)=>Boolean(a&&b&&a.accountNumber&&a.accountNumber===b.accountNumber&&a.channel===b.channel&&a.instance===b.instance);
export function crmConversationOrigin(chat:ChatConversation,live?:WhatsAppOrigin|null){
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),origin=turns.at(-1)?.origin;
 if(!origin?.accountNumber||!/^[1-9]\d{9,14}$/.test(origin.accountNumber)||!origin.instance||origin.channel!==(chat.channelId??"principal")||turns.some(m=>!same(m.origin,origin)))return null;
 if(live!==undefined&&!same(live??undefined,origin))return null;
 return origin;
}
export function crmSourceMessage(chat:ChatConversation,message:ChatMessage,verified=crmConversationOrigin(chat)){
 return Boolean(message.direction==="in"&&!message.hiddenLocally&&!message.editedAt&&!message.mediaKind&&same(message.origin,verified??undefined)&&!complaintIntent(message.text)&&!localTriage(message.text).urgent&&!localTriage(message.text).optOut);
}
export function quoteOriginMatches(quote:ActionRow,chat:ChatConversation){
 const o=crmConversationOrigin(chat);return Boolean(o&&quote.crmOriginChannel===o.channel&&quote.crmOriginAccount===o.accountNumber&&quote.crmOriginInstance===o.instance);
}
export function crmLeadPriority(chat:ChatConversation,customer:ActionRow|undefined,source:ChatMessage|undefined){
 if(!source||!crmSourceMessage(chat,source)||chat.optOut||chat.stage==="Concluído")return null;
 const text=norm(source.text),reasons=["Pedido de serviço identificado"];let score=30;
 if(/\b(?:orcamento|preco|valor|quanto custa|agendar|marcar)\b/.test(text)){score+=25;reasons.push("Intenção comercial explícita");}
 if(/\b\d{1,2}(?:[. ]?000|k| mil)\s*(?:btus?)?\b/.test(text)){score+=10;reasons.push("Capacidade informada");}
 if(/\b(?:rua|avenida|bairro|cidade)\b/.test(text)){score+=10;reasons.push("Local informado");}
 if(customer){score+=15;reasons.push("Cadastro único encontrado");}
 return {score,reasons};
}
/** A recorded budget edit is not a sent proposal. Only an accepted, exact
 * account message identifying this quote can anchor the 2/24/72h cadence.
 * Return a review task candidate, never a message or an automatic send. */
export function crmFollowUp(chat:ChatConversation,quote:ActionRow,now:Date){
 const o=crmConversationOrigin(chat),key=String(quote.id??"");
 if(!o||!quoteOriginMatches(quote,chat)||!key||chat.optOut||chat.stage==="Concluído"||chat.followUpTask?.status==="Pendente"||chat.assignee)return null;
 const source=chat.messages.find(m=>m.id===quote.crmSourceEventId&&crmSourceMessage(chat,m));
 if(!source||!/\b(?:orcamento|preco|valor|quanto)\b/.test(norm(source.text)))return null;
 const consent=chat.marketingConsent;
 if(!consent||consent.status!=="granted"||consent.channel!=="whatsapp"||consent.purpose!=="marketing"||!consent.evidenceId||!Number.isFinite(Date.parse(consent.recordedAt))||Date.parse(consent.recordedAt)>now.getTime())return null;
 const grant=chat.marketingConsentHistory?.at(-1);
 if(!grant||grant.status!=="granted"||grant.source!=="customer_message"||grant.evidenceId!==consent.evidenceId||grant.recordedAt!==consent.recordedAt||!chat.messages.some(m=>m.id===grant.sourceMessageId&&crmSourceMessage(chat,m)&&norm(m.text).replace(/[.!]+$/,"")==="aceito receber ofertas e promocoes pelo whatsapp"))return null;
 const turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out");
 const sent=turns.filter(m=>m.direction==="out"&&same(m.origin,o)&&!m.hiddenLocally&&!m.editedAt&&m.status==="accepted"&&m.deliveryStatus!=="failed"&&m.providerMessageId&&m.text.split(/[^#A-Za-z0-9-]+/).includes(key)&&Date.parse(m.at)>=Date.parse(source.at));
 if(!sent.length||sent.length>3)return null;
 const first=sent[0],index=turns.indexOf(first);
 if(turns.slice(index+1).some(m=>m.direction==="in"||m.direction==="out"&&!sent.includes(m)))return null;
 const at=Date.parse(first.at),last=Date.parse(sent.at(-1)!.at);
 if(!Number.isFinite(at)||!Number.isFinite(last)||at>now.getTime()||last>now.getTime()||now.getTime()-at>7*86400000)return null;
 const hours=[2,24,72][sent.length-1],due=at+hours*3600000;
 if(now.getTime()<due||now.getTime()-last<2*3600000)return null;
 return {hours,dueAt:new Date(due).toISOString()};
}
export function crmLossEvidence(quote:ActionRow){
 if(norm(quote.status)!=="perdido")return null;
 const approval=quote.clientApproval as ActionRow|undefined;
 if(approval?.decision==="Recusado"&&approval.version===budgetVersion(quote))return {kind:"client" as const,label:"Recusa registrada pelo cliente"};
 const reason=typeof quote.lossReason==="string"?quote.lossReason.trim().slice(0,180):"";
 return reason.length>=3?{kind:"staff" as const,label:reason}:null;
}
export function crmOrderStage(state:ActionState,order:ActionRow,chat:ChatConversation,allowed:{finance?:boolean;fiscal?:boolean},now=new Date()){
 const status=norm(order.status);
 if(["cancelada","cancelado"].includes(status))return "closed";
 if(["agendada","reagendada","cliente confirmado"].includes(status))return "scheduled";
 if(["tecnico a caminho","tecnico no local","em atendimento","em andamento","em execucao","aguardando material","aguardando peca","aguardando aprovacao","aguardando retorno","aguardando assinatura"].includes(status))return "executing";
 if(!["concluida","concluido","servico concluido","finalizada","encerrada","faturada"].includes(status))return "converted";
 if(allowed.finance||allowed.fiscal){
  const c=attendanceFinanceContext(state,chat.phone,{finance:allowed.finance===true,fiscal:allowed.fiscal===true},now);
  const exact=(state.moduleRecords.Financeiro??[]).filter(t=>t.serviceOrderId===order.id&&t.transactionType==="Receber"),titles=c.titles.filter(t=>t.orderId===order.id);
  if(allowed.finance&&c.status==="found"&&exact.length>0&&exact.length===titles.length&&titles.every(t=>t.state==="reconciled"&&t.amountCents!==null)&&typeof order.total==="number"&&order.total>0&&titles.reduce((sum,t)=>sum+(t.amountCents??0),0)===Math.round(order.total*100))return "paid";
  if(allowed.fiscal&&c.fiscal.some(f=>f.id===order.id&&f.state==="issued"))return "invoiced";
 }
 return "completed";
}
