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
import {equipmentWarranty} from "./chatdesk-equipment-warranty.ts";
import {customerHierarchy} from "./customer-hierarchy.ts";
import {pmocPlanReadiness} from "./pmoc-plan-readiness.ts";
import type {PmocVisitPlan} from "./pmoc-visit-monitor.ts";
export type SelfServiceKind="status"|"payment"|"balance"|"invoice"|"copy"|"return"|"history"|"equipment"|"warranty"|"location"|"pmoc";
type Plan={key:string;reply:string;first:boolean;handoff:boolean;followUpTask?:ChatFollowUpTask};
const norm=(v:unknown)=>typeof v==="string"?v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim():"";
const safeId=(id:unknown):id is string=>typeof id==="string"&&/^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(id);
const words:Record<SelfServiceKind,string>={status:"STATUS",payment:"PAGAMENTO",balance:"VENCIMENTO",invoice:"NOTA",copy:"SEGUNDA VIA",return:"GARANTIA",history:"HISTORICO",equipment:"EQUIPAMENTOS",warranty:"PRAZO GARANTIA",location:"LOCAL",pmoc:"PMOC"};
const fromWord=(v:string):SelfServiceKind|null=>(Object.keys(words) as SelfServiceKind[]).find(k=>words[k]===v.normalize("NFD").replace(/\p{Diacritic}/gu,"").toUpperCase())??null;
const command=/^CONSULTAR\s+(STATUS|PAGAMENTO|VENCIMENTO|NOTA|SEGUNDA VIA|GARANTIA|HIST[ÓO]RICO|EQUIPAMENTOS|PRAZO GARANTIA|LOCAL|PMOC)\s+OS\s+([#A-Za-z0-9][A-Za-z0-9-]{0,95})\s*\|\s*([^\r\n|]{10,180})[.!]?$/i;
function intent(text:string):SelfServiceKind|null{
 const q=norm(text);
 if(/\b(?:cancelar|reagendar|estorno|reembolso|desconto|contestar|pagar agora|parcelar|alterar|mudar|orcamento)\b/.test(q))return null;
 if(/\b(?:prazo|vencimento|validade|ate quando|vigencia)\b/.test(q)&&/\bgarantia\b/.test(q))return "warranty";
 if(/\b(?:historico|servicos anteriores|atendimentos anteriores|ultima manutencao)\b/.test(q)&&/\b(?:qual|quais|quando|consultar|ver|mostrar|informe|informar|preciso)\b/.test(q))return "history";
 if(/\b(?:quais|qual|consultar|ver|cadastrad[oa]s?)\b/.test(q)&&/\b(?:equipamentos?|aparelhos?)\b/.test(q)&&/\b(?:os|ordem|cadastro|vinculad[oa]s?)\b/.test(q))return "equipment";
 if(/\b(?:qual|consultar|conferir|vinculad[oa])\b/.test(q)&&/\b(?:unidade|filial|setor|ambiente|sala)\b/.test(q)&&/\b(?:os|ordem|servico)\b/.test(q))return "location";
 if(/\bpmoc\b/.test(q)&&(/\b(?:consultar|vigencia|vencimento|ativo|ativa|cadastrado)\b/.test(q)||/\btenho (?:um )?pmoc\b/.test(q)))return "pmoc";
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
/** Natural requests to check a visit are not new bookings. Read the existing
 * record only for a verified destination with explicit consent and a unique,
 * customer-supplied service address. Do not treat a planned time as an ETA. */
function appointmentQuestion(text:string){
 const q=norm(text);
 if(/\b(?:nao|cancelar|reagendar|remarcar|marcar|agendar|novo|outra|orcamento|valor|preco|parcelar|quando posso|horario disponivel|disponibilidade)\b/.test(q))return false;
 return /\b(?:horario|que horas|quando)\b/.test(q)&&/\b(?:vem|vao vir|vai vir|vir[aã]o|chega|chegar|chegam|passam|atendimento|visita|tecnico|agendamento|programado)\b/.test(q)
  || /\b(?:confirmar|confirma|confirmacao)\b/.test(q)&&/\b(?:horario|visita|agendamento)\b/.test(q);
}
function plannedVisitReply(state:ActionState,chat:ChatConversation,e:ChatMessage,now:Date,origin:NonNullable<ReturnType<typeof crmConversationOrigin>>):Plan|null{
 const ms=now.getTime(),turns=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),p=turns.at(-2);
 const challenge=Boolean(p?.assistantReplyKey==="proar-ia:self-appointment-identify"&&p.direction==="out"&&p.actor==="local-assistant"&&p.status==="accepted"&&p.providerMessageId&&["delivered","read"].includes(p.deliveryStatus||"")&&!p.hiddenLocally&&!p.editedAt&&ms-Date.parse(p.at)>=0&&ms-Date.parse(p.at)<=20*60000&&(!e.replyToId||e.replyToId===p.id||e.replyToId===p.providerMessageId));
 if(!appointmentQuestion(e.text)&&!challenge)return null;
 const ask:Plan={key:"proar-ia:self-appointment-identify",reply:"Para conferir a programação certa, pode me informar o endereço completo da visita?",first:false,handoff:false};
 const match=matchInboundCustomer(state.customers,chat.phone);
 if(match.status!=="found")return challenge?maskedReview():ask;
 const customer=state.customers.find(c=>c.id===match.customerId);
 if(!customer||customer.whatsappOptOut===true)return challenge?maskedReview():ask;
 const orders=state.serviceOrders.filter(o=>o.customerId===match.customerId&&!/^(?:cancelad[oa]|concluid[oa]|finalizad[oa]|encerrad[oa]|faturad[oa]|servico concluido)$/.test(norm(o.status)));
 // A linked but unverified extra operation makes a generic query ambiguous.
 const addressProof=(o:ActionRow)=>{
  const address=norm(o.address);
  if(address.length<12||! /\b\d{1,6}\b/.test(address)||/\b(?:a definir|nao informado|sem endereco)\b/.test(address))return false;
  return turns.some(m=>(!challenge||m.id===e.id)&&crmSourceMessage(chat,m,origin)&&Number.isFinite(Date.parse(m.at))&&Date.parse(m.at)<=ms&&ms-Date.parse(m.at)<=7*86400000&&(" "+norm(m.text)+" ").includes(" "+address+" "));
 };
 const candidates=orders.filter(addressProof);
 if(candidates.length!==1)return challenge?maskedReview():ask;
 const o=candidates[0];
 if(!safeId(o.id)||state.serviceOrders.filter(row=>row.id===o.id).length!==1||o.whatsappConsent!==true||o.whatsappOptOut===true||customerPhone(o.whatsappPhone)!==chat.phone||o.autonomousOriginChannel&&(o.autonomousOriginChannel!==origin.channel||o.autonomousOriginAccount!==origin.accountNumber||o.autonomousOriginInstance!==origin.instance)||!o.autonomousOriginChannel&&origin.channel!=="principal")return maskedReview();
 // Never answer a generic visit query with a different explicitly linked OS.
 if(chat.orderId&&chat.orderId!==o.id)return maskedReview();
 const date=typeof o.date==="string"?o.date:"",time=typeof o.time==="string"?o.time:"",today=agendaToday(now);
 const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(now);
 const status=executionStatus({id:o.id,service:"",status:String(o.status??""),date,time,unit:"",late:validAgendaDate(date)&&date<today&&!o.checkInAt&&!o.checkOutAt},now);
 if(!status||status.closed)return maskedReview();
 if(["tecnico a caminho","tecnico no local","em atendimento"].includes(norm(o.status)))return {key:"proar-ia:self-appointment-status",reply:status.detail,first:false,handoff:false};
 if(!["agendada","reagendada","cliente confirmado"].includes(norm(o.status))||!validAgendaDate(date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||date<today||date===today&&time<=clock){
  const task:ChatFollowUpTask={id:"visit:"+createHash("sha256").update(JSON.stringify([chat.companyId,origin.channel,origin.instance,o.id,e.id])).digest("hex").slice(0,32),sourceKey:String(o.id),sourceRule:"selfservice-visit",dueAt:now.toISOString(),createdAt:now.toISOString(),note:"Cliente pediu confirmação do horário de visita. Conferir programação atual da OS "+o.id+" e retornar; não há previsão de chegada confirmada.",ownerUsername:"team:Atendimento",ownerName:"Equipe de Atendimento",status:"Pendente"};
  return {key:"proar-ia:self-appointment-review",reply:"Preciso conferir a programação atual com a equipe antes de confirmar o horário de chegada.",first:false,handoff:true,...(chat.followUpTask?.status==="Pendente"?{}:{followUpTask:task})};
 }
 return {key:"proar-ia:self-appointment-status",reply:"O horário programado no sistema é "+date.split("-").reverse().join("/")+" às "+time+". Esse é o horário agendado, não uma previsão de chegada em tempo real.",first:false,handoff:false};
}
/** The customer provides both their order reference and the address already
 * known to them. Combined with original physical account and matched active
 * customer, this only authorizes a minimal status answer, not bank data,
 * documents, identity changes or unrestricted service history. */
export function planVerifiedSelfService(state:ActionState,settings:LocalChatSettings,chat:ChatConversation,e:ChatMessage,now=new Date()):Plan|null{
 const ms=now.getTime(),origin=crmConversationOrigin(chat),t=localTriage(e.text);
 if(!settings.autonomous?.enabled||!settings.autonomous.selfServiceEnabled||!settings.botEnabled||!settings.botTestPhone||settings.botTestPhone!==chat.phone||settings.companyId!==chat.companyId||chat.botPaused||chat.assignee||chat.optOut||chat.stage==="Concluído"||activeTechnicalChatOwner(chat,ms)||!origin||!crmSourceMessage(chat,e,origin)||t.urgent||t.complaint||t.optOut||chat.messages.findLast(m=>m.direction==="in"||m.direction==="out")?.id!==e.id||!Number.isFinite(Date.parse(e.at))||Date.parse(e.at)>ms||ms-Date.parse(e.at)>15*60000)return null;
 const visit=plannedVisitReply(state,chat,e,now,origin);if(visit)return visit;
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
 if(["history","equipment","warranty","location","pmoc"].includes(kind)){
  // A verified service address is not permission to inspect the entire customer.
  // Limit results to the requested OS or previous services explicitly opted in
  // on the same destination, location and original business account.
  const samePlace=(row:ActionRow)=>row.customerId===o.customerId&&row.whatsappConsent===true&&row.whatsappOptOut!==true&&customerPhone(row.whatsappPhone)===chat.phone&&norm(row.address)===norm(address)&&(row.autonomousOriginChannel===origin.channel&&row.autonomousOriginAccount===origin.accountNumber&&row.autonomousOriginInstance===origin.instance);
  const unique=(all:ActionRow[],id:unknown)=>safeId(id)&&all.filter(row=>row.id===id).length===1;
  const completed=(row:ActionRow)=>/^(concluid[ao]|finalizad[ao]|encerrad[ao]|faturad[ao])$/.test(norm(row.status));
  const pastDate=(row:ActionRow)=>{const raw=String(row.completedAt||row.checkOutAt||""),time=Date.parse(raw);return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw)&&validAgendaDate(raw.slice(0,10))&&Number.isFinite(time)&&time<=ms?time:null;};
  const formatDate=(d:string)=>d.split("-").reverse().join("/");
  if(kind==="history"){
   const records=state.serviceOrders.filter(row=>samePlace(row)&&completed(row));
   if(!records.length||records.some(row=>!unique(state.serviceOrders,row.id)||pastDate(row)===null))return maskedReview();
   const last=records.reduce((maximum,row)=>Math.max(maximum,pastDate(row)!),0);
   return {key:"proar-ia:self-history",reply:"Encontrei "+records.length+" atendimento(s) concluído(s) com registro confirmado para este mesmo local e contato. O último foi em "+formatDate(agendaToday(new Date(last)))+". Posso conferir a situação de uma OS específica pelo número.",first:false,handoff:false};
  }
  if(kind==="location"){
   const all=state.moduleRecords["Unidades e setores"],ids=[o.unitId,o.sectorId,o.roomId,o.structureId].filter(v=>v!==undefined&&v!==null&&v!=="");
   if(!Array.isArray(all)||!ids.length||ids.some(id=>!unique(all,id)))return maskedReview();
   if(typeof customer.name!=="string"||!safeId(customer.id))return maskedReview();
   const active=all.filter(row=>row.customerId===o.customerId&&/^ativ[oa]$/.test(norm(row.status)));
   const nodes=customerHierarchy({id:customer.id,name:customer.name},active);
   const selected=nodes.find(n=>n.id===(o.roomId||o.structureId||o.sectorId||o.unitId)&&!n.issue);
   if(!selected||!ids.every(id=>selected.path.includes(String(id)))||selected.path.some(id=>!unique(all,id)))return maskedReview();
   const labels=["unit","sector","room"].filter(k=>nodes.some(n=>selected.path.includes(n.id)&&n.kind===k)).map(k=>k==="unit"?"unidade":k==="sector"?"setor":"ambiente");
   if(!labels.length)return maskedReview();
   return {key:"proar-ia:self-location",reply:prefix+"O vínculo de "+labels.join(", ")+" consta no cadastro desse endereço. A equipe pode conferir os nomes e eventuais alterações sem expor outros locais.",first:false,handoff:false};
  }
  const all=state.moduleRecords.Equipamentos;
  if(!Array.isArray(all)||!Array.isArray(o.equipmentIds)||!o.equipmentIds.length||o.equipmentIds.length>30||new Set(o.equipmentIds).size!==o.equipmentIds.length)return maskedReview();
  const equipmentIds=o.equipmentIds;
  const eq=equipmentIds.map(id=>all.find(r=>r.id===id));
  if(o.equipmentIds.some(id=>!unique(all,id))||eq.some(row=>!row||row.customerId!==o.customerId||!/^ativ[oa]$/.test(norm(row.status))||["unitId","sectorId","roomId"].some(key=>row[key]&&row[key]!==o[key]||o[key]&&row[key]!==o[key])))return maskedReview();
  const equipment=eq as ActionRow[];
  if(kind==="equipment"){
   const safe=(v:unknown)=>typeof v==="string"&&/^[\p{L}0-9][\p{L}0-9 ._/-]{0,39}$/u.test(v)&&v===v.trim()&&!/https|@/i.test(v)?v:"";
   const descriptions=equipment.map(r=>{const brand=safe(r.brand),model=safe(r.model);return brand&&model?brand+" "+model:"";});
   return {key:"proar-ia:self-equipment",reply:prefix+"Há "+equipment.length+" equipamento(s) cadastrado(s) e vinculado(s) a esta OS."+(descriptions.every(Boolean)&&descriptions.length<=5?" Modelos registrados: "+descriptions.join("; ")+".":" A equipe pode conferir os modelos na ficha técnica."),first:false,handoff:false};
  }
  if(kind==="warranty"){
   const warranty=equipment.map(row=>equipmentWarranty(row,agendaToday(now)));
   if(warranty.length!==1||!["within","expired"].includes(warranty[0].state)||!warranty[0].estimatedUntil)return maskedReview();
   return {key:"proar-ia:self-warranty",reply:prefix+"Pelas datas registradas, a referência estimada de prazo da garantia do equipamento é "+formatDate(warranty[0].estimatedUntil)+". Isso não confirma cobertura do defeito, condições do fabricante ou garantia do serviço. A equipe técnica precisa conferir.",first:false,handoff:true};
  }
  if(kind==="pmoc"){
   const plans=state.moduleRecords.PMOC;
   if(!Array.isArray(plans))return maskedReview();
   const linked=plans.filter(p=>p.plannedVisitOrderId===o.id);
   if(linked.length!==1)return maskedReview();
   const p=linked[0],today=agendaToday(now);
   if(!unique(plans,p.id)||p.customerId!==o.customerId||norm(p.status)!=="ativo"||typeof p.startsAt!=="string"||!validAgendaDate(p.startsAt)||p.startsAt>today||typeof p.expiresAt!=="string"||!validAgendaDate(p.expiresAt)||p.expiresAt<today||!Array.isArray(p.equipmentIds)||p.equipmentIds.some(id=>!equipmentIds.includes(id))||["unitId","sectorId","roomId"].some(k=>p[k]&&p[k]!==o[k]))return maskedReview();
   if(typeof p.technicalResponsible!=="string"||pmocPlanReadiness(p as unknown as PmocVisitPlan,[{id:String(customer.id)}],equipment,today).length)return maskedReview();
   return {key:"proar-ia:self-pmoc",reply:prefix+"Há um plano PMOC ativo vinculado a esta visita, com vigência cadastrada até "+formatDate(p.expiresAt)+". Isso não confirma a execução ou a regularidade técnica; a equipe pode conferir os registros.",first:false,handoff:false};
  }
  return maskedReview();
 }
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
