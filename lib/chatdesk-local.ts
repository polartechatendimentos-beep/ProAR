import {chatTraffic, type TrafficSummary} from "./chatdesk-traffic.ts";
import type { MarketingConsentEvent } from "./chatdesk-marketing-consent";
import type { BroadcastConsent } from "./chatdesk-broadcast-draft";
import { formatOutgoingReply, missingReplyFields } from "./chatdesk-composer.ts";
import type { ChatCompanyProfile } from "./chatdesk-company-profile";
import { cancelPendingAutomaticReplies } from "./chatdesk-automatic-hold.ts";
import { isChatSnoozed, chatDismissalIndex, firstUnansweredChatMessage, isChatManuallyAnswered, latestChatInbound } from "./chatdesk-next-action.ts";
import type { DeliveryStatus, PendingDeliveryReceipt } from "./chatdesk-delivery";

export const chatSectors = ["Geral", "Técnico", "Financeiro", "Comercial", "PMOC"] as const;
export type ChatSector = typeof chatSectors[number];
export const chatStages = ["Novo contato", "Em atendimento", "Orçamento", "Aguardando cliente", "Concluído"] as const;
export type ChatStage = typeof chatStages[number];
export type ServiceIntake = {
  intents?: ChatIntent[];
  urgent?: boolean;
  updatedAt: string;
  service?: string;
  symptom?: string;
  errorCode?: string;
  leakReport?: string;
  labelInaccessible?: boolean;
  entryPermission?: string;
  siteHours?: string;
  serviceReturn?: string;
  faultFrequency?: string;
  operatingSymptom?: string;
  applianceCount?: number;
  multipleAppliancesReported?: boolean;
  since?: string;
  city?: string;
  district?: string;
  site?: string;
  address?: string;
  room?: string;
  appliance?: string;
  capacity?: string;
  infrastructure?: string;
  preference?: string;
  media?: string;
  pending: string[];
  lastQuestion?: string;
  responses?: {key:string; text:string; at:string}[];
};
export type ChatAutomationReason = {flowId:string;flowName:string;matchMode:"any"|"all";matchStrategy?:ChatAutomationMatchStrategy;matchedKeywords:string[];sector:ChatSector;routedSector?:ChatSector;routedStage?:ChatStage;appliedTags?:string[]};
export type ChatAutomationAction = "claimed" | "paused" | "resumed";
export type ChatTransfer = { from: ChatSector; to: ChatSector; reason: string; summary: string; returnOf?: string };
export type PendingChatTransfer = ChatTransfer & { id: string; requestedAt: string };
export type ChatShiftHandoff = { pending: string; commitment: string; dueAt?: string };
export const complaintCategories = ["Execução", "Atraso", "Cobrança", "Comunicação"] as const;
export const returnDependencies = ["Peça", "Fabricante", "Cliente"] as const;
export type ComplaintRecord = {
  dependency?: typeof returnDependencies[number];
  manufacturerProtocol?: string;
  updateDate?: string;
  category: typeof complaintCategories[number];
  report: string;
  previousFault?: string;
  currentSymptom?: string;
  solution?: string;
  acceptance?: "Aguardando resposta" | "Aceita pelo cliente" | "Recusada pelo cliente";
};

export function validateComplaintRecord(raw: unknown): ComplaintRecord {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Registro de reclamação inválido.");
  const fields = raw as Record<string, unknown>;
  const category = complaintCategories.find(value => value === fields.category);
  if (!category) throw new Error("Selecione a categoria da reclamação.");
  function field(name: string, max: number) {
    const value = fields[name];
    if (value == null) return "";
    if (typeof value !== "string" || value.trim().length > max) throw new Error("Revise o tamanho dos campos da reclamação.");
    return value.trim();
  }
  const report = field("report", 700);
  if (!report) throw new Error("Descreva o ocorrido.");
  const dependencyText = field("dependency", 25);
  const dependency = returnDependencies.find(option => option === dependencyText);
  if (dependencyText && !dependency) throw new Error("Selecione uma dependência de retorno válida.");
  const manufacturerProtocol = field("manufacturerProtocol", 80);
  const updateDate = field("updateDate", 10);
  if (updateDate) {
    const date = new Date(updateDate + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(updateDate) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== updateDate) {
      throw new Error("Informe uma data de atualização válida.");
    }
  }
  const previousFault = field("previousFault", 350);
  const currentSymptom = field("currentSymptom", 350);
  const solution = field("solution", 500);
  const acceptance = fields.acceptance;
  if (solution && acceptance !== "Aguardando resposta" && acceptance !== "Aceita pelo cliente" && acceptance !== "Recusada pelo cliente") throw new Error("Indique a resposta do cliente à solução.");
  if (!solution && acceptance) throw new Error("Registre a solução antes do aceite.");
  return { category, report, ...(dependency && {dependency}), ...(manufacturerProtocol && {manufacturerProtocol}), ...(updateDate && {updateDate}), ...(previousFault && {previousFault}), ...(currentSymptom && {currentSymptom}),
    ...(solution && {solution, acceptance: acceptance as ComplaintRecord["acceptance"]}) };
}

export function complaintSummary(record: ComplaintRecord) {
  return ["Reclamação · " + record.category, record.report,
    record.previousFault && "Defeito anterior: " + record.previousFault,
    record.currentSymptom && "Sintoma atual: " + record.currentSymptom,
    record.dependency && "Retorno depende de: " + record.dependency,
    record.manufacturerProtocol && "Protocolo do fabricante: " + record.manufacturerProtocol,
    record.updateDate && "Atualização prometida: " + record.updateDate.split("-").reverse().join("/"),
    record.solution && "Solução oferecida: " + record.solution,
    record.acceptance && "Resposta do cliente: " + record.acceptance].filter(Boolean).join("\n");
}

export type ComplaintClosure = { sourceId:string; cause:string; elapsedMinutes:number; costCents?:number };
export type ChatMessage = { resolutionEvent?: {kind:"closed"|"reopened"; subject:string}; partReceipt?: {sourceId:string; stage:"arrived" | "seen"}; complaintClosure?: ComplaintClosure; completedComplaintUpdate?: string; complaint?: ComplaintRecord; shiftHandoff?: ChatShiftHandoff; internalReplyTo?: string; transfer?: ChatTransfer; automationAction?: ChatAutomationAction; id: string; direction: "in" | "out" | "note" | "event"; text: string; at: string; actor?: string; status?: string; dispatchAt?: string; providerMessageId?: string; retryOfId?: string; assistantReplyKey?: string; assistantNudge?: boolean; hoursNoticeFor?: string; pilotTurn?: boolean; replyToId?: string; mediaFileName?: string; mediaFingerprint?: string; budgetDocument?: { id: string; version: string; sha256: string }; mediaKind?: "foto" | "áudio" | "vídeo" | "documento"; deliveryStatus?: DeliveryStatus; automationReason?:ChatAutomationReason };
export type ChatFollowUpTask = { id:string; dueAt:string; note:string; ownerUsername:string; ownerName:string; createdAt:string; status:"Pendente"|"Concluída"; completedAt?:string; completedBy?:string; sourceKey?:string; sourceRule?:string; sourceNoteId?:string };
export type ChatConversation = { pendingTransfer?: PendingChatTransfer; marketingConsent?:BroadcastConsent; marketingConsentHistory?:MarketingConsentEvent[]; source?:string; snoozedUntil?: string; pin?: { reason: string; until: string }; followUpTask?:ChatFollowUpTask; markedAsAnswered?: { at: string; inboundId: string }; tags?:string[]; companyId: string; phone: string; name: string; sector: ChatSector; stage: ChatStage; assignee: string; revision: number; botPaused: boolean; optOut: boolean; messages: ChatMessage[]; requests: string[]; updatedAt: string; orderId?: string; assistantHandoffAt?: string; mediaTrial?: Partial<Record<"foto"|"áudio",{id:string;at:string;state:string}>>; intake?: ServiceIntake; pendingDeliveryReceipts?: PendingDeliveryReceipt[]; queueActivity?: { resolutionSubjects?: ResolutionSubject[]; traffic?:TrafficSummary; complaintReturns?: ComplaintReturnCounts; arrivedParts?: number; complaintUpdateDate?: string; transferDates?: string[]; shiftHandoffAt?: string; visit?: { startsAt: string; requestedChange: boolean }; subject?: string; site?: string; linkedUnit?: string; city?: string; service?: string; unansweredSince?: string | null; urgent?: boolean; incoming?: ChatMessage; humanReplyAt?: string; lastOutbound?: Pick<ChatMessage, "at" | "status" | "deliveryStatus"> } };
export type ChatActor = { username: string; displayName: string; role: string; sectors: ChatSector[]; writeSectors: ChatSector[]; canWrite: boolean; admin: boolean };
export type LocalChatSettings = { companyId: string; revision: number; botEnabled: boolean; botActivatedAt?: string; botTestPhone?: string; companyName: string; greeting: string; profile?: ChatCompanyProfile; quickReplies?: ChatQuickReply[]; flows?: ChatAutomationFlow[]; businessHours?: BusinessDay[]; followUp?: {enabled:boolean;delayMinutes:number;enabledAt:string} };
const normalized = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export type ChatAutomationMatchStrategy = "contains" | "words" | "exact";
export type ChatAutomationFlow = { id:string; name:string; enabled:boolean; keywords:string[]; matchMode:"any"|"all"; matchStrategy?:ChatAutomationMatchStrategy; excludeKeywords?:string[]; sector:"Todos"|ChatSector; response:string; targetSector?:ChatSector; targetStage?:ChatStage; addTags?:string[] };
export const polartechChatAutomationTemplates:ChatAutomationFlow[] = [
  {id:"polartech_orcamento",name:"Orçamento de serviço",enabled:false,keywords:["orçamento","cotação","quanto custa","qual o valor"],matchMode:"any",sector:"Todos",response:"Olá! Vamos preparar seu orçamento. Qual serviço você precisa e em qual cidade será realizado? Se for para um aparelho, informe também a marca e a capacidade em BTUs, se souber.",targetSector:"Comercial",targetStage:"Orçamento",addTags:["Orçamento"]},
  {id:"polartech_instalacao",name:"Instalação de ar-condicionado",enabled:false,keywords:["instalação","instalar ar","instalar aparelho","instalação de ar"],matchMode:"any",sector:"Todos",response:"Olá! Para encaminhar seu pedido de instalação, informe a cidade, a capacidade em BTUs e se o aparelho já foi adquirido. A equipe vai conferir as informações e orientar os próximos passos.",targetSector:"Comercial",targetStage:"Em atendimento",addTags:["Instalação"]},
  {id:"polartech_manutencao",name:"Manutenção e higienização",enabled:false,keywords:["manutenção","higienização","não gela","pingando","barulho no ar"],matchMode:"any",sector:"Todos",response:"Olá! Vamos entender o que está acontecendo. Informe a cidade, a marca e o modelo do aparelho, o que você percebeu e quando o problema começou. Nossa equipe vai avaliar o atendimento indicado.",targetSector:"Técnico",targetStage:"Em atendimento",addTags:["Manutenção"]},
  {id:"polartech_pmoc",name:"PMOC",enabled:false,keywords:["PMOC","plano de manutenção","manutenção de vários aparelhos"],matchMode:"any",sector:"Todos",response:"Olá! Para direcionar seu pedido de PMOC, informe a cidade, o número aproximado de aparelhos e os endereços das unidades atendidas. A equipe técnica vai revisar essas informações.",targetSector:"PMOC",targetStage:"Em atendimento",addTags:["PMOC"]},
];

export function validateChatAutomationFlows(value:unknown):ChatAutomationFlow[]{
  if(value===undefined)return [];
  if(!Array.isArray(value)||value.length>50)throw new Error("Cadastre até 50 automações.");
  const ids=new Set<string>();
  return value.map((raw,index)=>{
    if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error(`Automação ${index+1} inválida.`);
    const flow=raw as Record<string,unknown>,id=String(flow.id||"").trim(),name=String(flow.name||"").trim(),response=String(flow.response||"").trim();
    const keywords=Array.isArray(flow.keywords)?flow.keywords.map(item=>String(item).trim()).filter(Boolean).slice(0,20):[];
    const excludeKeywords=Array.isArray(flow.excludeKeywords)?[...new Set(flow.excludeKeywords.map(item=>String(item).trim()).filter(Boolean))]:[];
    if(flow.excludeKeywords!==undefined&&!Array.isArray(flow.excludeKeywords))throw new Error(`Palavras de exclusão inválidas na automação ${index+1}.`);
    if(excludeKeywords.length>20||excludeKeywords.some(word=>word.length<2||word.length>80))throw new Error(`Informe até 20 palavras de exclusão de 2 a 80 caracteres na automação ${index+1}.`);
    const addTags=Array.isArray(flow.addTags)?[...new Set(flow.addTags.map(item=>String(item).trim()).filter(Boolean))].slice(0,10):[];
    const matchMode=flow.matchMode==="all"?"all":"any",sector=String(flow.sector||"Todos");
    const targetSector=String(flow.targetSector||""),targetStage=String(flow.targetStage||"");
    const matchStrategy=flow.matchStrategy===undefined?"contains":flow.matchStrategy;
    if(matchStrategy!=="contains"&&matchStrategy!=="words"&&matchStrategy!=="exact")throw new Error(`Correspondência inválida na automação ${index+1}.`);
    if(matchStrategy==="exact"&&matchMode==="all"&&new Set(keywords.map(automationExactText)).size>1)throw new Error(`Use qualquer expressão para correspondência exata na automação ${index+1}.`);
    if(matchStrategy==="words"&&keywords.some(word=>!automationWordText(word)))throw new Error(`Informe palavras ou números na automação ${index+1}.`);
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||ids.has(id))throw new Error(`Identificação inválida ou repetida na automação ${index+1}.`);
    if(name.length<2||name.length>80)throw new Error(`Informe um nome de 2 a 80 caracteres na automação ${index+1}.`);
    if(!keywords.length||keywords.some(word=>word.length<2||word.length>80))throw new Error(`Informe de 1 a 20 palavras-chave de 2 a 80 caracteres na automação ${index+1}.`);
    if(response.length<2||response.length>1200)throw new Error(`A resposta da automação ${index+1} deve ter de 2 a 1.200 caracteres.`);
    if(!["Todos",...chatSectors].includes(sector as ChatSector|"Todos"))throw new Error(`Setor inválido na automação ${index+1}.`);
    if(targetSector&&!chatSectors.includes(targetSector as ChatSector))throw new Error(`Setor de destino inválido na automação ${index+1}.`);
    if(targetStage&&!chatStages.includes(targetStage as ChatStage))throw new Error(`Etapa de destino inválida na automação ${index+1}.`);
    if(addTags.some(tag=>tag.length>30))throw new Error(`As etiquetas da automação ${index+1} devem ter até 30 caracteres.`);
    ids.add(id);
    return {id,name,enabled:flow.enabled===true,keywords,matchMode,sector:sector as ChatAutomationFlow["sector"],response,...(matchStrategy!=="contains"?{matchStrategy}:{}),...(excludeKeywords.length?{excludeKeywords}:{}),...(targetSector?{targetSector:targetSector as ChatSector}:{}),...(targetStage?{targetStage:targetStage as ChatStage}:{}),...(addTags.length?{addTags}:{})};
  });
}
const automationExactText=(value:string)=>normalized(value).trim().replace(/\s+/g," ");
const automationWordText=(value:string)=>normalized(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ");
export function chatAutomationKeywordMatches(text:string,keyword:string,strategy:ChatAutomationMatchStrategy="contains"){
  if(!keyword.trim())return false;
  if(strategy==="exact")return automationExactText(text)===automationExactText(keyword);
  if(strategy==="words"){
    const term=automationWordText(keyword);
    return Boolean(term)&&(" "+automationWordText(text)+" ").includes(" "+term+" ");
  }
  return normalized(text).includes(normalized(keyword));
}
export function matchChatAutomation(flows:ChatAutomationFlow[]|undefined,text:string,sector:ChatSector){
  return (flows||[]).find(flow=>flow.enabled&&(flow.sector==="Todos"||flow.sector===sector)&&flow.keywords.length>0&&!(flow.excludeKeywords||[]).some(keyword=>chatAutomationKeywordMatches(text,keyword))&&(flow.matchMode==="all"?flow.keywords.every(keyword=>chatAutomationKeywordMatches(text,keyword,flow.matchStrategy)):flow.keywords.some(keyword=>chatAutomationKeywordMatches(text,keyword,flow.matchStrategy))))||null;
}
export function isRecentAutomaticReplyEcho(messages: readonly ChatMessage[], incoming: Pick<ChatMessage,"id"|"text"|"at">) {
  const text = automationExactText(incoming.text);
  const at = Date.parse(incoming.at);
  if (!text || !Number.isFinite(at)) return false;
  return messages.some(message => {
    const sentAt = Date.parse(message.at);
    return message.id !== incoming.id && message.direction === "out" && message.actor === "local-assistant"
      && message.deliveryStatus !== "failed" && ["accepted", "dispatching", "unknown"].includes(message.status || "")
      && at >= sentAt - 1000 && at - sentAt <= 5 * 60_000 && automationExactText(message.text) === text;
  });
}

export function explainChatAutomationMatch(flow:ChatAutomationFlow,text:string,sector:ChatSector):ChatAutomationReason {
  return {
    flowId:flow.id,
    flowName:flow.name,
    matchMode:flow.matchMode,
    ...(flow.matchStrategy?{matchStrategy:flow.matchStrategy}:{}),
    matchedKeywords:flow.keywords.filter(keyword=>chatAutomationKeywordMatches(text,keyword,flow.matchStrategy)),
    sector,
    ...(flow.targetSector?{routedSector:flow.targetSector}:{}),
    ...(flow.targetStage?{routedStage:flow.targetStage}:{}),
    ...(flow.addTags?.length?{appliedTags:[...flow.addTags]}:{}),
  };
}
export type ChatIntent = "Orçamento" | "Manutenção" | "Instalação" | "Agendamento" | "Licitação" | "Dúvida geral";
export type BusinessDay = { day:number; opens:string; closes:string };
export function detectChatIntents(text:string):ChatIntent[] {
  const value=normalized(text);
  const patterns:[ChatIntent,RegExp][] = [
    ["Licitação",/\b(?:licitacao|licitacoes|edital|pregao|pncp|compras publicas)\b/],
    ["Agendamento",/\b(?:agendar|agendamento|reagendar|remarcar|cancelar (?:a |o )?(?:visita|horario)|(?:podem|conseguem) vi(?:r|m)|tem como vir)\b/],
    ["Instalação",/\b(?:instalacao|instalam|instalar|desinstalacao|remocao|retirada do aparelho)\b/],
    ["Manutenção",/\b(?:manutencao|higienizacao|pmoc|nao (?:gela|(?:esta|ta) gelando)|nao liga|barulho|defeito|esta pingando|pingando|pinga|vazamento|gotejando|limpeza do ar|parou de gelar)\b/],
    ["Orçamento",/\b(?:orcamento|preco|quanto (?:custa|fica)|qual (?:e )?o valor|cotacao)\b/],
  ];
  const found=patterns.filter(([,pattern])=>pattern.test(value)).map(([label])=>label);
  return found.length ? found : ["Dúvida geral"];
}
export function validateBusinessHours(raw:unknown):BusinessDay[] {
  if (!Array.isArray(raw) || raw.length>7) throw new Error("Informe até sete dias de expediente.");
  const days = new Set<number>();
  return raw.map((row:BusinessDay)=>{
    const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
    if(!row || !Number.isInteger(row.day)||row.day<0||row.day>6||days.has(row.day)||typeof row.opens!=="string"||typeof row.closes!=="string"
      || !time.test(row.opens)|| !time.test(row.closes)||row.opens>=row.closes) throw new Error("Horário inválido: informe abertura e fechamento no mesmo dia.");
    days.add(row.day);
    return {day:row.day,opens:row.opens,closes:row.closes};
  });
}
const weekdayLabel=["domingo","segunda-feira","terça-feira","quarta-feira","quinta-feira","sexta-feira","sábado"];
export function businessHoursNotice(hours:BusinessDay[]|undefined, now=new Date()) {
  if (!hours?.length || !Number.isFinite(now.getTime())) return null;
  const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  for(let offset=0;offset<=7;offset++){
    const parts=Object.fromEntries(fmt.formatToParts(new Date(now.getTime()+offset*86400000)).map(p=>[p.type,p.value]));
    const date=parts.year+"-"+parts.month+"-"+parts.day;
    const day=new Date(date+"T12:00:00Z").getUTCDay();
    const time=parts.hour+":"+parts.minute;
    const window=hours.find(row=>row.day===day);
    if(!window)continue;
    if(offset===0 && time>=window.opens && time<window.closes)return null;
    if(offset===0 && time>=window.opens)continue;
    return {key:date+"T"+window.opens,text:"A equipe está fora do expediente. O próximo expediente começa "+(offset===0?"hoje":weekdayLabel[day])+" às "+window.opens+". Sua solicitação fica registrada por aqui."};
  }
  return null;
}

const isNudge = (text: string) => /^[.…]+$/u.test(text.trim());
const fluidLeak = /\b(?:vazamento de|vazando|vaza)\s+(?:(?:o|do)\s+)?(?:gas|fluido|refrigerante)\b/;
const waterLeak = /\b(?:vazamento de agua|(?:pingando|vazando|escorrendo) agua|agua (?:pingando|vazando|escorrendo))\b/;
const leakIntent = /\b(?:ping(?:a|ando|ano|andu|ou)|gotej(?:a|ando|ou)|vazando(?!\s+(?:(?:o|do)\s+)?(?:gas|fluido|refrigerante)\b)(?: agua)?|vazamento de agua|(?:cai|caindo|escorre|escorrendo) agua)\b/;
export function localTriage(text: string) {
  const value = normalized(text);
  const urgent = /(?:agua\s+(?:perto|proxima|caindo)\s+(?:d[oa]s?\s+|n[ao]s?\s+)?(?:tomada|fiacao|componentes? eletricos?|partes? eletricas?)|(?:cheiro|odor) de queimad|fumegando|fumaca|faisca|choque eletric|curto.circuito|fio(?:s)? (?:esta(?:o)? )?derretend|disjuntor (?:esta )?(?:desarmand|caind)|tomada (?:esta )?(?:esquentand|derretend))/.test(value);
  const optOut = /(?:nao (?:quero|desejo) (?:mais )?receber|nao (?:me )?(?:mande|envie) mais mensagens|pare de (?:me )?enviar|pare de mandar mensagens|retire meu (?:numero|contato)|cancelar (?:as )?mensagens|remover meu (?:numero|contato))/.test(value) || /^(?:sair|parar|stop|cancelar)[.!\s]*$/.test(value.trim());
  const financialRequest = /\b(?:boletos?|pix|notas? fisca(?:l|is)|cobrancas?|pagamentos?|financeir[oa]s?|faturas?|recibos?|reembolsos?|estornos?|duplicatas?)\b/;
  const matches: [ChatSector, RegExp][] = [["Financeiro", financialRequest], ["PMOC", /\bpmoc\b|contrato|laudo|preventiva|certificado/], ["Comercial", /orcamento|preco|comprar|venda|instalacao/], ["Técnico", /nao (?:gela|(?:esta|ta) gelando)|pingando|pinga\b|gotejando|goteja\b|caindo agua|escorrendo agua|vazando|vazamento|erro|defeito|barulho|manutencao|higienizacao|limpeza do ar|parou de gelar/]];
  const found = matches.filter(([, expression]) => expression.test(value)).map(([sector]) => sector);
  const sector: ChatSector = urgent || leakIntent.test(value) ? "Técnico" : found[0] || "Geral";
  const suggestions: Record<ChatSector, string> = {
    Geral: "Olá! Para encaminhar seu atendimento, informe como podemos ajudar e o local do serviço.",
    Técnico: "Olá! Informe a marca, o modelo, o sintoma observado e o local do equipamento. Se possível, envie uma foto da etiqueta e do código exibido. Nossa equipe fará a avaliação técnica.",
    Financeiro: "Olá! Para localizar seu atendimento financeiro, informe o nome do cliente e a referência da OS ou documento. A equipe financeira conferirá a solicitação.",
    Comercial: "Olá! Para preparar seu orçamento, informe o serviço desejado, a capacidade do equipamento e o endereço do atendimento.",
    PMOC: "Olá! Informe a unidade, a quantidade de equipamentos e a necessidade de manutenção ou PMOC. A equipe responsável conferirá os registros e dará continuidade.",
  };
  const reply = optOut ? "Registramos sua solicitação para interromper as mensagens automáticas." : urgent ? "Por segurança, interrompa o uso do equipamento e aguarde a avaliação de um profissional qualificado. Vou encaminhar sua solicitação à equipe técnica." : suggestions[sector];
  return { sector, urgent, optOut, mixed: found.length > 1, reason: urgent ? "Relato de possível risco elétrico." : found.length ? `Termos relacionados a ${found.join(" e ")}.` : "Mensagem sem categoria identificada.", reply, mode: "local-rules" as const };
}

const leakInside = /\b(?:evaporadora|unidade interna|unidade de dentro|parte de dentro|aparelho interno|por dentro|parte interna|dentro do (?:quarto|imovel|ambiente|apartamento)|dentro de casa)\b/;
const leakOutside = /\b(?:condensadora|unidade externa|unidade de fora|parte de fora|aparelho externo|por fora|parte externa|lado de fora|fora de casa)\b/;
const leakWhen = /\b(?:quando (?:liga|desliga)|so (?:quando|a noite|de manha)|o tempo todo|direto|desde (?:ontem|hoje)|a noite|de manha)\b/;
const inaccessibleLabel = /^(?:(?:a )?etiqueta (?:esta |e )?inacessivel|nao consigo (?:ver|acessar|fotografar) a etiqueta)[.!\s]*$/;
const labelAlternative = ' Se a etiqueta estiver fora de alcance, responda “Etiqueta inacessível”.';
const equipmentDetail = /\b(?:marca|modelo|etiqueta|fujitsu|carrier|gree|elgin|samsung|midea|daikin|philco|tcl|lg|agr[aá]tto|(?:[0-9]{1,6}|[0-9]{1,3}[. ][0-9]{3})\s*btus?)\b/;
const applianceIdentity = /\b(?:fujitsu|carrier|gree|elgin|samsung|midea|daikin|philco|tcl|lg|agratto|consul|electrolux|springer|hitachi|komeco|panasonic)\b|\bmodelo\s*[:−-]?\s*[a-z]{1,7}[- ]?\d{2,}[a-z0-9-]*\b/;
const placeDetail = /\b(?:(?:moro|sou|estou|fica) (?:em|de|no|na)\s+[a-z]{2,}|(?:cidade(?: de)?|bairro|rua|avenida)\s+[a-z]{2,}|mirassol|rio preto|balsamo|jaci|olimpia|tanabi|bady bassitt)\b/;
const serviceSite = /\b(?:escola(?: municipal| estadual)?|creche|emei|emef|colegio|clinica|unidade de saude|ubs|prefeitura|empresa)\b/;
const siteNameKnown = /\b(?:rua|avenida|av\.|travessa|alameda)\s+[^\n,;!?]{3,90}[, ]+\d{1,6}\b|\blocal de atendimento identificado\b|\b(?:escola(?: municipal| estadual)?|creche|emei|emef|colegio|clinica|ubs)\s+(?!municipal\b|estadual\b|no\b|na\b|em\b|do\b|da\b|de\b|aqui\b|centro\b|bairro\b|que\b|esta\b|fica\b)[a-z]{2,}(?:\s+[-a-z]+)?/;
const serviceRoom = /\b(?:sala de aula|sala\s+(?:(?:infantil\s+)?[0-9]{1,3}[a-z]?|d[ao]s?\s+[a-z]+)|secretaria|recepcao|diretoria|biblioteca|cozinha|refeitorio|laboratorio|setor de atendimento)\b/;
const localCity = /\b(?:mirassol|[a-z ]{0,13}rio preto|balsamo|jaci|olimpia|tanabi|bady bassitt|neves paulista|sao jose do rio preto)\b|\b(?:cidade(?: de)?|(?:sou|moro) (?:de|em)|estou em)\s+(?!(?:casa|na|no|uma?|escola|bairro|centro|atendimento)\b)[a-z]{2,}/;
const localNeighborhood = /\b(?:bairro\s+[a-z]{2,}|centro|bairro informado)\b/;
const installationIntent = /\b(?:instalacao|instalar|instalam)\b/;
const capacityDetail = /\b(?:(?:[0-9]{1,6}|[0-9]{1,3}[. ][0-9]{3})\s*btus?|[0-9]{1,2}\s*(?:mil|k))\b/;
const infrastructureDetail = /\b(?:tubulacao|infraestrutura|cobre|ponto eletrico|nao tem nada|sem infra)\b/;
const leakingReplies = {
  where: "A água está saindo da unidade de dentro ou da unidade de fora?",
  clarify: "Só para confirmar: é na unidade de dentro, na de fora ou nas duas?",
  inside: "Certo, está pingando pela unidade de dentro. Em qual cidade e bairro fica o aparelho?",
  outside: "Entendi, está saindo do lado de fora. Acontece com o aparelho ligado ou só depois de desligar?",
  both: "Entendi, está saindo água nas duas unidades. Isso acontece com o aparelho ligado ou depois que desliga?",
  place: "Em qual cidade e bairro fica o aparelho?",
  city: "E em qual cidade fica o aparelho?",
  neighborhood: "E em qual bairro fica o aparelho?",
  "site-name": "Qual é o nome da unidade onde fica o aparelho?",
  school: "Qual é o nome da escola?",
  "site-room": "Em qual sala ou setor fica o aparelho?",
  brand: "Você sabe a marca ou o modelo do aparelho? Se for mais fácil, pode mandar uma foto da etiqueta." + labelAlternative,
  complete: "Obrigado! Com essas informações, a equipe técnica pode avaliar o próximo passo.",
} as const;

const mediaPlaceholder = (message: ChatMessage) => normalized(message.text).startsWith("mensagem sem texto.");
const schoolQuestion = (key?: string) => ["leak:school","leak:school-after-room","leak:site-name"].includes(key || "");
const genericSite = (value: string) => /^(?:escola|creche|colegio)(?: municipal| estadual)?(?: (?:de|em|do|da) (?:balsamo|mirassol|jaci|olimpia|tanabi|rio preto|sao jose do rio preto|bady bassitt|neves paulista))?[.!\s]*$/.test(normalized(value));
const acceptedQuestion = (message: ChatMessage) => message.direction === "out" && message.actor === "local-assistant"
  && message.deliveryStatus !== "failed" && (!message.status || message.status === "accepted" || message.deliveryStatus === "delivered" || message.deliveryStatus === "read");
const quotedQuestion = (history: ChatMessage[], event: ChatMessage) => event.replyToId ? history.findLast(message =>
  (message.id === event.replyToId || message.providerMessageId === event.replyToId) && acceptedQuestion(message)
  && Date.parse(event.at) >= Math.floor(Date.parse(message.at)/1000)*1000 && Date.parse(event.at) - Date.parse(message.at) <= 30 * 60_000) : undefined;

/** Expand a short answer only when a prior, related question gives it meaning. */
function interpretChatAnswers(active: ChatMessage[], eventPosition: number) {
  let question: ChatMessage | undefined;
  const revised = new Map<string, { value: string; clarifyLocation: boolean }>();
  for (const [index, message] of active.slice(0, eventPosition + 1).entries()) {
    if (message.direction === "out") {
      question = acceptedQuestion(message) ? message : undefined;
      continue;
    }
    if (message.direction !== "in") continue;
    const original = normalized(message.text);
    if (isNudge(original) || mediaPlaceholder(message)) continue;
    const answer = original.trim().replace(/[.!?,…\s]+$/gu, "");
    const related = message.replyToId ? quotedQuestion(active.slice(0,index),message) : question;
    const key = related?.assistantReplyKey;
    const timely = related && Math.floor(Date.parse(message.at)/1000) >= Math.floor(Date.parse(related.at)/1000);
    let value = original, clarifyLocation = false;
    if (timely && (key === "leak:where" || key === "leak:clarify")) {
      if (/^(?:(?:e|na|no|do|pela|pelo)\s+)*(?:a\s+|de\s+)?(?:dentro|interna|interno|lado de dentro)$/.test(answer)) value = "unidade de dentro";
      else if (/^(?:(?:e|na|no|do|pela|pelo)\s+)*(?:a\s+|de\s+)?(?:fora|externa|externo|lado de fora)$/.test(answer)) value = "unidade de fora";
      else if (/^(?:(?:nas|nos|em)\s+)?(?:(?:as|os)\s+)?(?:duas|dois|ambas|ambos)$|^dentro e fora$/.test(answer)) value = "unidade de dentro e unidade de fora";
      else if (/^(?:sim|nao|isso|acho que sim|nao sei)$/.test(answer)) clarifyLocation = true;
    } else if (timely && (key === "leak:outside" || key === "leak:both")) {
      if (/^(?:so )?(?:(?:com (?:ele|o aparelho) |quando esta ))?ligad[oa]$/.test(answer)) value = "quando liga";
      else if (/^(?:so )?(?:(?:com (?:ele|o aparelho) |quando esta ))?desligad[oa]$/.test(answer)) value = "quando desliga";
    } else if (timely && /^installation:[01]{2}0$/.test(key || "")) {
      if (/^(?:sim|ja tem|tem sim|ja existe)$/.test(answer)) value = "ja tem tubulacao de cobre";
      else if (/^(?:nao|nao tem|nao tenho|ainda nao)$/.test(answer)) value = "nao tem tubulacao de cobre";
    } else if (timely && schoolQuestion(key)
      && /^(?:[a-z][a-z0-9.'’-]*\s+){0,8}[a-z][a-z0-9.'’-]{2,}$/.test(answer)
      && !genericSite(answer) && !serviceRoom.test(answer) && !/^(?:sim|isso|centro|obrigad[oa]|beleza|entendi|valeu)$/.test(answer)
      && !/^(?:(?:eu )?nao\b|(?:pode|consegue|por favor|qual)\b|(?:escola|creche|colegio) (?:municipal|estadual)$)/.test(answer)
      && localTriage(answer).sector === "Geral" && !localTriage(answer).optOut
      && !placeDetail.test(answer) && !customerFollowUp.test(answer) && !equipmentDetail.test(answer)) {
      // Remember that the requested name was provided without reprinting it.
      value = "local de atendimento identificado";
    } else if (timely && key === "leak:site-room" && /^(?:sala\s+)?[0-9]{1,3}[a-z]?$/.test(answer)) {
      value = "setor de atendimento";
    } else if (timely && key === "leak:neighborhood"
      && /^(?:jardim|vila|parque|residencial|loteamento)\s+[a-z]/.test(answer)) {
      value = "bairro informado";
    }
    revised.set(message.id, { value, clarifyLocation });
    // A question is bound to the next inbound turn, not an arbitrary later text.
    question = undefined;
  }
  return revised;
}

/** Select a reply only when it advances this conversation; never quote user input. */
export function eventReplyPlan(messages: ChatMessage[], eventId: string, activatedAt: string, now = Date.now()) {
  const activation = Date.parse(activatedAt);
  const event = messages.find(message => message.id === eventId && message.direction === "in");
  if (!event || !Number.isFinite(activation) || Date.parse(event.at) < activation) return null;
  const nudge = isNudge(event.text);
  // A new punctuation-only follow-up may use recent history from before a
  // rollout. Only the new event can send; no old messages are replayed.
  const history = messages.slice(0, messages.indexOf(event));
  const lastHuman = history.findLastIndex(message => message.direction === "out" && message.actor !== "local-assistant");
  const priorNudge = history.slice(lastHuman + 1).findLast(message => message.direction === "out" && message.actor === "local-assistant" && message.assistantNudge);
  const resumedAt = Date.parse(priorNudge?.at || "");
  const continuing = !nudge && resumedAt >= Math.max(activation, now - 15 * 60_000);
  const since = nudge ? now - 45 * 60_000
    : continuing ? resumedAt - 45 * 60_000
    : Math.max(activation, now - 30 * 60_000);
  let active = (continuing ? messages.slice(lastHuman + 1) : messages).filter(message => Date.parse(message.at) >= since);
  if (nudge) {
    const pos = active.indexOf(event);
    if (pos < 0 || active.slice(pos + 1).some(message => message.direction === "in" || message.direction === "out")) return null;
    const recentHuman = active.slice(0, pos).findLastIndex(message => message.direction === "out" && message.actor !== "local-assistant");
    active = active.slice(recentHuman + 1);
    const turns = active.slice(0, pos - recentHuman - 1);
    const lastDetail = turns.findLastIndex(message => message.direction === "in" && /[\p{L}\p{N}]/u.test(message.text)
      && !message.text.startsWith("Mensagem sem texto."));
    if (lastDetail < 0 || turns.slice(lastDetail + 1).some(message => message.assistantNudge)) return null;
    if (event.replyToId) {
      const quote = turns.findIndex(message => message.id === event.replyToId || message.providerMessageId === event.replyToId);
      // Match only stored same-chat messages, never re-use provider-embedded quoted text.
      if (quote < 0 || !["in", "out"].includes(turns[quote].direction)) return null;
      const newerTopic = turns.slice(quote + 1).some(message => message.direction === "in"
        && (leakIntent.test(normalized(message.text)) || installationIntent.test(normalized(message.text))));
      if (newerTopic) return null;
    }
  }
  const eventPosition = active.indexOf(event);
  if (eventPosition < 0) return null;
  const bots = active.filter(message => message.actor === "local-assistant" && message.direction === "out");
  const recent = bots.filter(message => now - Date.parse(message.at) < 5 * 60_000);
  const triage = localTriage(event.text);
  if (triage.optOut) return null;
  const interpreted = interpretChatAnswers(active, eventPosition);
  const read = (message: ChatMessage) => interpreted.get(message.id)?.value ?? normalized(message.text);
  const value = read(event);
  const lastQuestion = active.slice(0, eventPosition).findLast(message => message.direction === "out");
  const lastKey = lastQuestion?.actor === "local-assistant" ? lastQuestion.assistantReplyKey || "" : "";
  const asksForPerson = /\b(?:falar com (?:uma pessoa|um humano|um atendente|a equipe|o tecnico|um tecnico)|atendimento humano|(?:pode|consegue|por favor) me ligar|me liga(?:m|r)?|quero um atendente)\b/.test(value);
  const cannotAnswer = /^(?:(?:eu )?nao (?:sei|lembro)(?: (?:a marca|o modelo|o nome|o bairro|a cidade|a sala|o setor))?|nao tenho certeza|nao consigo (?:ver|conferir))[.!?,…\s]*$/u.test(value.trim());
  const unresolvedQuestion = /^(?:leak:(?:clarify|inside|outside|both|place|city|neighborhood|school|site-name|site-room|brand)|installation:[01]{3})$/.test(lastKey);
  if (!triage.urgent && (asksForPerson || (cannotAnswer && unresolvedQuestion)) && !bots.some(message => message.assistantReplyKey === "handoff")) {
    return { key: "handoff", reply: "Tudo bem. Deixei a conversa para a equipe continuar daqui.", first: bots.length === 0, handoff: true as const };
  }
  if (value === normalized(event.text) && !interpreted.get(event.id)?.clarifyLocation
    && /^(?:sim|nao|dentro|fora|interna|externa|ligad[oa]|desligad[oa])[.!?,…\s]*$/u.test(value.trim())) return null;
  if (!triage.urgent && triage.sector === "Geral" && customerFollowUp.test(value) && !leakInside.test(value) && !leakOutside.test(value) && !equipmentDetail.test(value) && !placeDetail.test(value)) return null;
  const inbound = active.slice(0, eventPosition + 1).filter(message => message.direction === "in" && Date.parse(message.at) <= Date.parse(event.at));
  const idx = inbound.findIndex(message => leakIntent.test(normalized(message.text)));
  const clarifyLocation = interpreted.get(event.id)?.clarifyLocation === true;
  const leakTopic = (nudge && idx >= 0) || leakIntent.test(value) || (idx >= 0 && (clarifyLocation || leakInside.test(value) || leakOutside.test(value) || leakWhen.test(value) || equipmentDetail.test(value) || applianceIdentity.test(value) || placeDetail.test(value) || localNeighborhood.test(value) || serviceSite.test(value) || siteNameKnown.test(value) || serviceRoom.test(value)));
  const installationIndex = inbound.reduce((last, message, index) => installationIntent.test(normalized(message.text)) ? index : last, -1);
  const installationTopic = installationIntent.test(value) || (installationIndex >= 0
    && (nudge || capacityDetail.test(value) || placeDetail.test(value) || infrastructureDetail.test(value))
    && (idx < 0 || installationIndex > idx));
  if (nudge && !leakTopic && !installationTopic) return null;
  // Give material, deduplicated steps room to progress without making
  // generic replies more frequent or replaying a question.
  if (recent.length >= (leakTopic || installationTopic ? 8 : 4) && !triage.urgent) return null;
  let key = "sector:" + triage.sector, reply = triage.reply;
  if (triage.urgent) key = "urgent";
  else if (leakTopic && !(nudge && installationTopic) && triage.sector !== "Financeiro" && triage.sector !== "PMOC") {
    const facts = (idx < 0 ? inbound : inbound.slice(idx)).map(read).join("\n");
    const inside = leakInside.test(facts), outside = leakOutside.test(facts);
    const locationKnown = inside || outside;
    const situationKnown = leakWhen.test(facts);
    const applianceKnown = applianceIdentity.test(facts);
    const cityKnown = localCity.test(facts);
    const neighborhoodKnown = localNeighborhood.test(facts);
    const institution = serviceSite.test(facts);
    const school = /\b(?:escola|creche|emei|emef|colegio)\b/.test(facts);
    const step = !locationKnown ? (clarifyLocation ? "clarify" : "where")
      : institution && !siteNameKnown.test(facts) ? (school ? "school" : "site-name")
      : institution && !serviceRoom.test(facts) ? "site-room"
      : !cityKnown && !neighborhoodKnown && inside && !outside ? "inside"
      : outside && !situationKnown && !cityKnown && !neighborhoodKnown ? (inside ? "both" : "outside")
      : !cityKnown && !neighborhoodKnown ? "place"
      : !cityKnown ? "city"
      : !neighborhoodKnown ? "neighborhood"
      : !institution && !applianceKnown ? "brand" : "complete";
    key = "leak:" + step;
    reply = leakingReplies[step];
    if ((!nudge || step === "complete") && bots.some(message => message.assistantReplyKey === key)) return null;
  } else if (installationTopic && ["Comercial", "Geral"].includes(triage.sector)) {
    const facts = inbound.slice(Math.max(0, installationIndex)).map(read).join("\n");
    const capacityKnown = capacityDetail.test(facts);
    const placeKnown = placeDetail.test(facts);
    const infrastructureKnown = infrastructureDetail.test(facts);
    key = `installation:${Number(capacityKnown)}${Number(placeKnown)}${Number(infrastructureKnown)}`;
    const missing = [
      !capacityKnown && "a capacidade do aparelho em BTUs",
      !placeKnown && "a cidade e o bairro",
      !infrastructureKnown && "se já há tubulação de cobre instalada",
    ].filter(Boolean);
    reply = missing.length
      ? `Para preparar seu orçamento de instalação, pode informar ${missing.join(", ").replace(/, ([^,]+)$/, " e $1")}?`
      : "Obrigado pelos detalhes da instalação. A equipe pode usar esses dados para avaliar o orçamento. O valor depende da conferência do local e dos materiais necessários.";
    if ((!nudge || key === "installation:111") && bots.some(message => message.assistantReplyKey === key)) return null;
  } else if (triage.sector === "Geral" && bots.length) return null;
  else if (triage.sector === "Geral" && /^(?:oi+|ola|bom dia|boa tarde|boa noite)(?:[!.?,\s]*(?:tudo bem|tudo bom))?[!.?,\s]*$/.test(value.trim())) {
    reply = "Oi! Como posso ajudar com seu ar-condicionado?";
  }
  if (recent.some(message => (message.assistantReplyKey === key || message.text.endsWith(reply))
    && (!nudge || now - Date.parse(message.at) < 60_000 || ["processing","dispatching","unknown"].includes(message.status||"")))) return null;
  if (recent.length && !triage.urgent && !leakTopic && !installationTopic && recent.some(message => !message.assistantReplyKey)) return null;
  const handoff = key === "leak:complete" || key === "installation:111";
  return { key, reply: handoff ? "Obrigado! Deixei seu atendimento para a equipe conferir e dar continuidade." : bots.length ? reply.replace(/^Olá!\s*/, "") : reply, first: bots.length === 0, handoff, nudge };
}

const serviceAside = (value:string) => /\b(?:voces (?:fazem|faz|atendem|trabalham com)|tambem (?:fazem|faz|atendem)|tem (?:servico|como fazer))\b|^(?:fazem|faz|e sobre|tambem tem)\b/.test(value)
  && /\b(?:instalacao|instalam|higienizacao|limpeza|manutencao|pmoc)\b/.test(value);
const visitAside = (value:string) => /\b(?:como funciona|o que e|para que serve|o que (?:fazem|e feito) na)\b.*\b(?:visita|avaliacao)\b|\b(?:na visita tecnica|na avaliacao tecnica)\b.*\b(?:o que|como)\b/.test(value);
const detailCorrection = /\b(?:corrigindo|correcao|na verdade|retificando|mudei|o correto|endereco novo|novo endereco|endereco certo|troquei|e outro)\b/;
const worried = (value:string) => /\b(?:estou|to|ficamos|fiquei|muito) (?:bem |muito )?(?:preocupad[oa]s?|irritad[oa]s?|chatead[oa]s?|nervos[oa]s?|indignad[oa]s?)\b|\b(?:estou com medo|to com medo|e urgente|muita urgencia|preciso urgente|nao posso esperar|ninguem me responde|ja falei (?:isso|duas vezes)|ja (?:mandei|passei) (?:isso|esses dados))\b/.test(value);
const usefulQuestion = (text?:string) => text?.match(/(?:^|[.!?]\s+)([^.!?]+\?)\s*$/u)?.[1]?.trim();
export function recordIntakeReply(intake:ServiceIntake|undefined,key:string,text:string,at:string,hold:boolean) {
  if (!intake) return intake;
  const question = usefulQuestion(text);
  return {...intake,lastQuestion:hold ? undefined : question || intake.lastQuestion,
    responses:[...(intake.responses || []).slice(-7),{key,text:text.slice(0,320),at}]};
}

const intakeLocalCities = /\b(?:são josé do rio preto|rio preto|mirassol|bálsamo|balsamo|jaci|olímpia|olimpia|tanabi|bady bassitt|neves paulista)\b/iu;
const compact = (value?: string) => value?.trim().replace(/[\s.,!?]+$/u, "").slice(0, 200) || undefined;

/** Evidence for staff review, not an address lookup or a confirmed diagnosis. */
function reportedApplianceCount(text: string) {
  // Only accept a single, explicit quantity. Separate groups need operator review.
  if (text.includes("?")) return;
  const matches = [...text.matchAll(/(?<![\d.,-])\b([1-9]\d{0,2}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:aparelhos?|equipamentos?|splits?|ar(?:es)?[ -]condicionados?)\b/g)];
  if (matches.length !== 1) return;
  const prefix = text.slice(0, matches[0].index);
  if (/\b(?:nao|talvez|entre|ou|mais de|menos de|cerca de|aproximadamente)\b[^.!;]*$/.test(prefix)) return;
  if (/\b(?:\d+|um|dois|tres|quatro|cinco)\s*(?:a|e|-)\s*$/.test(prefix)) return;
  const numbers:Record<string,number> = {um:1,uma:1,dois:2,duas:2,tres:3,quatro:4,cinco:5,seis:6,sete:7,oito:8,nove:9,dez:10};
  return numbers[matches[0][1]] ?? Number(matches[0][1]);
}

function reportedOperatingSymptom(text: string) {
  const equipment = "(?:o (?:ar(?:[ -]condicionado)?|aparelho|equipamento|split) )?";
  const lead = "(?:^|[.!;]\\s*|\\b(?:agora|corrigindo|na verdade)[,:]?\\s+)";
  const off = new RegExp(lead + equipment + "nao liga(?: mais)?[.!\\s]*$");
  const running = new RegExp(lead + equipment + "(?:liga|esta ligado|ta ligado)[, ]+(?:(?:mas|porem|e)\\s+)?nao (?:gela|refrigera|esfria|(?:esta|ta) gelando)\\b");
  if (text.includes("?")) return;
  if (off.test(text)) return "Não liga";
  if (running.test(text)) return "Liga, mas não refrigera";
}

export function updateServiceIntake(previous: ServiceIntake | undefined, messages: ChatMessage[], eventId: string): ServiceIntake | undefined {
  const index = messages.findIndex(message => message.direction === "in" && message.id === eventId);
  if (index < 0) return previous;
  const event = messages[index];
  if (previous && Date.parse(event.at) < Date.parse(previous.updatedAt)) return previous;
  const chat = messages.slice(0, index);
  const before = event.replyToId ? quotedQuestion(chat,event) : chat.findLast(acceptedQuestion);
  const facts: ServiceIntake = previous && Date.parse(event.at) - Date.parse(previous.updatedAt) <= 24 * 60 * 60_000
    ? {...previous, pending: []} : {updatedAt: event.at, pending: []};
  const value = event.text.trim();
  const clue = normalized(value);
  const prompt = before?.assistantReplyKey;
  const recentPrompt = before && Math.abs(Date.parse(event.at) - Date.parse(before.at)) < 30 * 60_000;
  const correcting = detailCorrection.test(clue);
  const labels=detectChatIntents(value).filter(label=>label!=="Dúvida geral");
  if(labels.length) facts.intents=Array.from(new Set([...(facts.intents || []),...labels]));
  facts.urgent ||= localTriage(value).urgent;
  const aside = Boolean((facts.symptom || facts.service) && (serviceAside(clue) || visitAside(clue)));
  if (!aside && !clue.includes("?")) {
    const liquid = waterLeak.exec(clue);
    const fluid = fluidLeak.exec(clue);
    const mention = liquid || fluid;
    if (mention && !(liquid && fluid) && !/\b(?:nao|sem)\b[^.,;!]*$/.test(clue.slice(0, mention.index))) {
      facts.leakReport = liquid ? "Água relatada" : "Suspeita de vazamento de fluido";
    }
  }
  if (inaccessibleLabel.test(clue)) facts.labelInaccessible = true;
  if (!aside && !clue.includes("?")) {
    const returnReport = /^(?:(?:corrigindo|na verdade)[, ]+)?(?:e (?:um )?|preciso (?:de |do )?)?retorno (?:da|do|de uma?|de um) (?:instalacao|manutencao|higienizacao|visita|servico)\b/u;
    if (returnReport.test(clue)) facts.serviceReturn = compact(value);
    else if (/^(?:(?:corrigindo|na verdade)[, ]+)?nao e (?:um )?retorno\b/u.test(clue)) delete facts.serviceReturn;
  }
  const applianceCount = reportedApplianceCount(clue);
  if (applianceCount !== undefined) {
    facts.applianceCount = applianceCount;
    delete facts.multipleAppliancesReported;
  } else if (!/[?]/.test(clue) && !/\b(?:ou|talvez|entre)\b/.test(clue)) {
    // Separate rooms with explicit equipment mentions warrant review, even without a total.
    const locations = new Set([...clue.matchAll(/\b(?:split|aparelho|equipamento|ar[ -]condicionado)\s+(?:do|da|no|na)\s+((?:sala|quarto|suite|recepcao|cozinha|escritorio)(?:\s+\d+)?)(?!\w)/g)].map(match => match[1]));
    if (locations.size >= 2) {
      facts.multipleAppliancesReported = true;
      delete facts.applianceCount;
    }
  }
  const operatingSymptom = aside ? undefined : reportedOperatingSymptom(clue);
  if (operatingSymptom) facts.operatingSymptom = operatingSymptom;
  const standalone = /^[\p{L}\p{N}][\p{L}\p{N} .'-]{0,70}$/u.test(value) && !/^(?:oi|sim|não|nao|ok|obrigad[oa]|não sei|nao sei)$/iu.test(value);
  if (!aside && (operatingSymptom || fluidLeak.test(clue) || leakIntent.test(clue) || /\b(?:nao (?:gela|(?:esta|ta) gelando)|parou de gelar|nao liga|barulho|cheiro de queimado|agua perto|falha|erro|higienizacao|limpeza do ar|manutencao)\b/.test(clue))) {
    facts.symptom = compact(value);
    facts.service = /\b(?:higienizacao|limpeza do ar)\b/.test(clue) ? "Higienização" : "Avaliação técnica";
  }
  else if (!aside && installationIntent.test(clue) && (!facts.symptom || correcting)) { facts.service = "Instalação"; facts.symptom = undefined; }
  // Capture only an explicitly reported equipment code, preserving its spelling.
  const reportedCode = value.match(/\b(?:c[oó]digo\s+de\s+(?:erro|falha)|erro)\s*[:=#-]?\s*((?:[a-z]{1,4}[-.]?)?\d[a-z\d]*(?:[-.\/][a-z\d]+)*)\b/iu)?.[1];
  if (!aside && reportedCode && reportedCode.length <= 20) facts.errorCode = reportedCode;
  if (!aside && facts.symptom) {
    const frequency = clue.match(/^(?:e\s+)?(intermitente|continu[oa])\s*[.!]?$/u)
      ?? clue.match(/\b(?:falha|defeito|problema|sintoma)\s+(?:e\s+)?(intermitente|continu[oa])\b/u);
    if (frequency && !/\b(?:nao|sem|talvez)\b/.test(clue.slice(0,frequency.index).split(/[.!?;]/).at(-1) || "") && !clue.includes("?")) facts.faultFrequency = frequency[1] === "intermitente" ? "Intermitente" : "Contínuo";
  }
  const namedCity = value.match(/(?:sou de|moro em|cidade de)\s+([\p{L}][\p{L} '’-]{1,55}?)(?=\s*(?:,|\bbairro\b|\/|[.!?]|$))/iu)?.[1];
  const bareDistrict = value.replace(intakeLocalCities, "").trim();
  const namedDistrict = bareDistrict.match(/\bbairro\s+([\p{L}][\p{L} '’-]{1,55})(?=[,.!?/]|$)/iu)?.[1];
  const describesSiteHours = /^(?:(?:a escola|a ubs|a loja|o comercio|a unidade)\s+)?(?:so (?:recebe|atende|permite (?:entrada|visitas))|horario (?:permitido|de acesso)\s*:)/u.test(clue);
  const namedSite = describesSiteHours ? undefined : value.match(/\b(?:escola|creche|emei|emef|colégio|clínica|ubs|prefeitura)\b[^,;!?\n]{0,90}/iu)?.[0];
  const knownCity = !namedSite || namedCity ? value.match(intakeLocalCities)?.[0] : undefined;
  const namedRoom = value.match(/\b(?:sala\s+(?:de aula|(?:infantil\s+)?[0-9]{1,3}[a-z]?|d[ao]s?\s+[\p{L}]+)|secretaria|recepção|diretoria|biblioteca|cozinha|refeitório|laboratório)\b/iu)?.[0];
  const address = value.match(/\b(?:rua|avenida|av\.|estrada|travessa|alameda)\s+[^\n!?;]{3,125}/iu)?.[0];
  const priorLocation = [facts.city, facts.district, facts.site, facts.address];
  if (knownCity || namedCity) {
    const city = compact(knownCity || namedCity);
    if (facts.city && city && normalized(facts.city) !== normalized(city)) {
      delete facts.district; delete facts.address; delete facts.site; delete facts.room;
    }
    facts.city = city;
  }
  if (namedDistrict || /^centro[.!]?$/i.test(value)) {
    const district = compact(namedDistrict || "Centro");
    if (correcting && facts.district && district && normalized(facts.district) !== normalized(district)) {
      delete facts.address; delete facts.site; delete facts.room;
    }
    facts.district = district;
  }
  if (namedSite && (!facts.site || genericSite(facts.site) || !genericSite(namedSite))) facts.site = compact(namedSite);
  else if (!describesSiteHours && !namedSite && recentPrompt && schoolQuestion(prompt) && standalone && !mediaPlaceholder(event)
    && !namedRoom && !knownCity && !namedDistrict && !address && !equipmentDetail.test(clue) && !customerFollowUp.test(clue)) facts.site = compact(value);
  if (address) {
    const nextAddress = compact(address);
    if (correcting && facts.address && nextAddress && normalized(facts.address) !== normalized(nextAddress)) {
      delete facts.site; delete facts.room;
    }
    facts.address = nextAddress;
  }
  if (namedRoom || (recentPrompt && prompt === "leak:site-room" && standalone && !mediaPlaceholder(event) && !namedSite)) facts.room = compact(namedRoom || value);
  const currentLocation = [facts.city, facts.district, facts.site, facts.address];
  if (priorLocation.some((old, index) => old && normalized(old) !== normalized(currentLocation[index] || ""))) {
    delete facts.entryPermission;
    delete facts.siteHours;
  }
  if (!value.includes("?") && !aside) {
    const noPermissionNeeded = /^(?:nao precisa|nao e (?:necessaria|preciso)|dispensa)(?: de)? autorizacao (?:para|pra) (?:entrar|entrada)/u;
    const permissionNeeded = /^(?:(?:a entrada|o acesso) (?:exige|requer) autorizacao|(?:precisa|precisam|e preciso)(?: de)? autorizacao (?:para|pra) entrar)/u;
    if (noPermissionNeeded.test(clue)) facts.entryPermission = "Dispensada segundo o cliente";
    else if (permissionNeeded.test(clue)) facts.entryPermission = "Necessária segundo o cliente";
    if (describesSiteHours) {
      facts.siteHours = compact(value);
    }
  }
  const appliance = clue.match(applianceIdentity)?.[0] || clue.match(capacityDetail)?.[0];
  if (appliance) facts.appliance = compact(appliance);
  const capacity = clue.match(capacityDetail)?.[0];
  if (capacity) facts.capacity = compact(capacity);
  if (facts.service==="Instalação" && (infrastructureDetail.test(clue) || (recentPrompt && /^installation:110(?::clarify)?$/.test(prompt || "") && /^(?:sim|nao)[.!]?$/i.test(clue)))) {
    facts.infrastructure = /\b(?:nao|sem)\b/.test(clue) ? "Não informada como existente" : /^(?:sim|ja tem|tem sim)|\b(?:ja tem|ja existe|tem tubulacao|tem infraestrutura)\b/.test(clue) ? "Existente segundo o cliente" : undefined;
  }
  // A duration without "há"/"desde" is meaningful only as a response to
  // the recent onset question, not as a scheduling preference or a new topic.
  const answeringOnset = recentPrompt && before && (event.replyToId || before === chat.findLast(message => message.direction === "out"))
    && (prompt === "tecnico:inicio" || /\b(?:desde quando|quando (?:isso )?come[cç]ou)\b/i.test(before.text))
    && Boolean(facts.symptom);
  const shortOnset = /^[\s]*(?:(?:faz\s+)?(?:uns?\s+|umas?\s+)?(?:(?:\d{1,3}|um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)\s+(?:horas?|dias?|semanas?|mes(?:es)?|anos?)|(?:semanas?|dias?|mes|ano)\s+passad[oa]s?)|hoje|ontem|anteontem|(?:segunda|terca|quarta|quinta|sexta)(?:-feira)?|sabado|domingo)(?:\s+(?:atras|de manha|a tarde|a noite))?[.!\s]*$/u;
  const symptomContext = Boolean(facts.symptom && (facts.symptom === compact(value) || /^(?:desde|h[áa] |o (?:problema|defeito|sintoma) (?:começou|ocorre)|começou )/iu.test(value)));
  const since = !aside && !value.includes("?") && symptomContext && value.match(/\b(?:desde\s+[^,;.!?\n]{2,48}|h[áa]\s+(?:\d{1,3}|um[aa]?|dois|três)\s+(?:dias?|semanas?|meses?|horas?))/iu)?.[0]
    || (answeringOnset && !aside && !event.mediaKind && shortOnset.test(clue) ? value : undefined);
  if (since) facts.since = compact(since);
  const mentionsPeriod = /(?:^|[^\p{L}\p{N}])(?:de manhã|à tarde|à noite|amanhã|segunda-feira|terça-feira|quarta-feira|quinta-feira|sexta-feira|sábado|domingo)(?![\p{L}\p{N}])/iu.test(value);
  const schedulingAnswer = recentPrompt && /(?:prefer|qual.*(?:dia|horario|periodo))/.test(normalized(before.text));
  const explicitPreference = /\b(?:prefiro|preferimos|minha preferencia|so posso|so consigo)\b/.test(clue);
  const barePeriod = /^(?:de manha|a tarde|a noite|amanha|(?:segunda|terca|quarta|quinta|sexta)-feira|sabado|domingo)(?: (?:de manha|a tarde|a noite))?[.!]?$/.test(clue);
  if (!since && !value.includes("?") && (explicitPreference || schedulingAnswer || barePeriod) &&
      (mentionsPeriod || /\b\d{1,2}(?:h(?:\d{2})?|:\d{2})\b/i.test(value))) {
    facts.preference = compact(value);
  }
  if (event.mediaKind) facts.media = event.mediaKind;
  if (before?.text && usefulQuestion(before.text) && !facts.lastQuestion) facts.lastQuestion = usefulQuestion(before.text);
  if (facts.lastQuestion && (
    (/cidade/i.test(facts.lastQuestion) && (knownCity || namedCity) && (!/bairro/i.test(facts.lastQuestion) || facts.district)) ||
    (/bairro/i.test(facts.lastQuestion) && (namedDistrict || /^centro/i.test(value)) && (!/cidade/i.test(facts.lastQuestion) || facts.city)) ||
    (/nome da escola|nome da unidade|endere[cç]o/i.test(facts.lastQuestion) && (address || (facts.site && !genericSite(facts.site)))) ||
    (/sala ou setor/i.test(facts.lastQuestion) && facts.room) ||
    (/desde quando|quando isso come[cç]ou/i.test(facts.lastQuestion) && facts.since) ||
    (/marca|modelo/i.test(facts.lastQuestion) && appliance) ||
    (/o que est[aá] acontecendo/i.test(facts.lastQuestion) && facts.symptom)
  )) delete facts.lastQuestion;
  facts.updatedAt = event.at;
  facts.pending = [
    !facts.service && !facts.symptom && "serviço ou problema",
    facts.symptom && !facts.since && !installationIntent.test(normalized(facts.symptom)) && "quando começou",
    !facts.city && "município", !facts.district && "bairro", !facts.address && (!facts.site || genericSite(facts.site)) && "endereço ou nome da unidade",
    facts.site && !facts.room && "sala ou setor", facts.service==="Instalação" && !facts.capacity && "capacidade em BTUs",
    facts.service==="Instalação" && !facts.infrastructure && "tubulação de cobre",
    facts.service!=="Instalação" && !facts.labelInaccessible && !facts.appliance && "marca/modelo ou etiqueta (se disponível)",
  ].filter((item): item is string => typeof item === "string");
  return facts;
}

// New turns in the pilot must either advance, ask one useful question, or be
// routed to a person. Distinct exception paths prevent fake send confirmations.
export function pilotReplyPlan(messages: ChatMessage[], eventId: string, activatedAt: string, now = Date.now(), agendaFailed = false, appointmentHandled = false, intake?: ServiceIntake) {
  const event = messages.find(message => message.id === eventId && message.direction === "in");
  if (!event || localTriage(event.text).optOut || Date.parse(event.at) <= Date.parse(activatedAt)) return null;
  const earlier = messages.slice(0, messages.indexOf(event));
  const recent = earlier.filter(message => Date.parse(message.at) >= now - 30 * 60_000);
  const bots = recent.filter(message => message.direction === "out" && message.actor === "local-assistant");
  const first = !bots.length;
  const safeHandoff = "Já registrei as informações e encaminhei para nossa equipe. Assim que confirmarem, seguimos por aqui.";
  const handoff = (key: string, reply = safeHandoff) => ({key, reply, first, handoff: true});
  const value = normalized(event.text.trim());
  const triage = localTriage(event.text);
  const plan = eventReplyPlan(messages, eventId, activatedAt, now);
  if (triage.urgent) return handoff("urgent", "Por segurança, desligue o aparelho apenas se puder fazer isso sem contato com água ou partes elétricas. Evite tocar no equipamento. Registrei o caso para avaliação da equipe técnica.");
  if (appointmentHandled) return {key:"agenda:recorded",reply:"Registrei sua resposta sobre o agendamento. Se precisar ajustar algum detalhe, me avise por aqui.",first,handoff:false};
  if (agendaFailed) return handoff("agenda:failure", "Não consegui concluir a confirmação na agenda. Deixei a conversa para nossa equipe verificar. Seguimos por aqui.");
  const intents = detectChatIntents(value);
  if (intents.includes("Licitação") || (intents.includes("Manutenção") && (intents.includes("Instalação") || intents.includes("Agendamento") || intents.includes("Orçamento")) && !serviceAside(value))) {
    const lines = intents.map(intent=>({
      Licitação:"Sobre a licitação, a equipe pode conferir o edital ou o número do pregão.",
      Instalação:"Para a instalação, a equipe vai separar os dados do aparelho e do local.",
      Manutenção:leakIntent.test(value) ? "Para o vazamento, recomendo uma visita técnica: pode haver várias causas." : "Para a manutenção, a equipe vai verificar o problema relatado.",
      Agendamento:"Para marcar horário, a equipe precisa conferir a agenda. Nenhuma visita foi reservada.",
      "Orçamento":"O orçamento depende dos dados de cada serviço; não vou te passar um valor sem confirmação.",
      "Dúvida geral":"Sua dúvida ficou registrada.",
    })[intent]);
    return handoff("triagem:equipe",lines.join(" ")+" Separei os assuntos para a equipe continuar por aqui.");
  }
  if (intents.includes("Orçamento") && !intents.includes("Instalação") && !intents.includes("Manutenção") && !/quanto|valor|preco/.test(value)) {
    return {key:"orcamento:servico",reply:"Para preparar o orçamento, qual serviço você precisa?",first,handoff:false};
  }
  if (/\b(?:podem|conseguem|da para) vi(?:r|m) (?:ver|olhar)\b/.test(value) && !intake?.symptom) {
    return {key:"tecnico:visita-triagem",reply:"Podemos verificar uma visita técnica. O que está acontecendo com o aparelho?",first,handoff:false};
  }
  if (/\b(?:agendar|marcar (?:uma? |o )?(?:visita|atendimento)|horario (?:disponivel|para)|(?:podem|conseguem|tem como) vir)\b/.test(value)) {
    return handoff("agenda:review", "Vou pedir à equipe que confira a agenda antes de oferecer um horário. Nenhum horário foi reservado; seguimos por aqui.");
  }
  if (/\b(?:quanto (?:custa|fica)|qual (?:e )?o (?:valor|preco|prazo)|garantia|preco|faz por)\b/.test(value)) return handoff("informacao:review", "Preciso confirmar essa informação com a equipe para te passar a orientação certa. Seguimos por aqui.");
  if ((intake?.symptom || intake?.service) && (serviceAside(value) || visitAside(value))) {
    const answer = visitAside(value) ? "Na visita, o técnico avalia o aparelho no local para identificar a causa e orientar o próximo passo."
      : /\bpmoc\b/.test(value) ? "Sim, a PolarTech faz PMOC."
      : /\b(?:instalacao|instalam)\b/.test(value) ? "Sim, também fazemos instalação."
      : /\b(?:limpeza|higienizacao)\b/.test(value) ? "Sim, também fazemos higienização."
      : "Sim, também fazemos manutenção.";
    const question = intake.lastQuestion;
    return {key:"assunto:retomar",reply:answer+(question ? " Voltando ao seu atendimento: "+question : " Podemos continuar com o problema do seu aparelho por aqui."),first,handoff:false};
  }
  if (intake && detailCorrection.test(value)) {
    const changed = /\b(?:rua|avenida|estrada|travessa|alameda)\b/.test(value) && intake.address ? "o endereço"
      : /\bbairro\b/.test(value) && intake.district ? "o bairro"
      : /\bcidade\b/.test(value) && intake.city ? "a cidade"
      : /\b(?:escola|unidade)\b/.test(value) && intake.site ? "a unidade"
      : serviceRoom.test(value) && intake.room ? "a sala"
      : (applianceIdentity.test(value) || capacityDetail.test(value)) && intake.appliance ? "os dados do aparelho"
      : "";
    if (changed) {
      const next = !intake.city ? "Em qual cidade fica o aparelho?" : !intake.district ? "Em qual bairro fica o aparelho?"
        : !intake.address && (!intake.site || genericSite(intake.site)) ? "Qual é o endereço ou o nome da unidade?"
        : intake.site && !intake.room ? "Em qual sala ou setor fica o aparelho?"
        : intake.symptom && !intake.since ? "Desde quando isso está acontecendo?"
        : !intake.labelInaccessible && !intake.appliance ? "Você sabe a marca ou o modelo do aparelho?" : "";
      if (next) return {key:"dados:corrigidos",reply:"Certo, atualizei "+changed+" na ficha. "+next,first,handoff:false};
      return handoff("dados:corrigidos","Certo, atualizei "+changed+" na ficha. Deixei o atendimento para a equipe seguir por aqui.");
    }
  }
  if (worried(value) && !leakIntent.test(value) && !triage.urgent) {
    if (intake?.lastQuestion && !bots.some(message => message.assistantReplyKey === "acolhimento")) {
      return {key:"acolhimento",reply:"Entendo a sua preocupação. Para seguir com o atendimento, só preciso confirmar uma coisa: "+intake.lastQuestion,first,handoff:false};
    }
    return handoff("acolhimento:equipe","Entendo a sua preocupação. Já deixei o caso para a equipe dar continuidade por aqui.");
  }
  if (intake?.labelInaccessible && (inaccessibleLabel.test(value) || plan?.key === "leak:brand")) {
    return handoff("tecnico:etiqueta-inacessivel", "Registrei que a etiqueta está inacessível. A equipe pode continuar com as informações disponíveis.");
  }
  const pendingTechnical = bots.some(message => message.assistantReplyKey === "piloto:detalhes-tecnicos");
  if (pendingTechnical && intake?.since && !intake.labelInaccessible && !intake.appliance && !event.mediaKind
    && !bots.some(message => message.assistantReplyKey === "piloto:etiqueta") && !/\b(?:nao sei|nao tenho|nao consigo)\b/.test(value)) {
    return {key:"piloto:etiqueta",reply:"Você sabe a marca ou o modelo do aparelho? Se preferir, pode mandar uma foto da etiqueta." + labelAlternative,first,handoff:false};
  }
  if (pendingTechnical && (intake?.since || intake?.appliance || event.mediaKind === "foto" || /\b(?:nao sei|nao tenho|nao consigo)\b/.test(value))) return handoff("leak:complete");
  if (plan?.key === "leak:complete" && !pendingTechnical && intake && (!intake.since || (!intake.appliance && !intake.labelInaccessible))) {
    const time = !intake.since ? "Desde quando isso está acontecendo?" : "";
    const label = !intake.labelInaccessible && !intake.appliance ? "Se souber, qual é a marca ou o modelo? Pode mandar uma foto da etiqueta também." + labelAlternative : "";
    return {key:"piloto:detalhes-tecnicos",reply:time || label,first,handoff:false};
  }
  if (plan?.key === "leak:school") return {...plan, reply:"Entendi, é uma escola. Qual é o nome da escola ou o endereço?"};
  if (intake?.room && intake.site && genericSite(intake.site) && !intake.address
    && (serviceRoom.test(value) || /^(?:sala\s+)?[0-9]{1,3}[a-z]?$/.test(value))
    && !bots.some(message => message.assistantReplyKey === "leak:school-after-room")) {
    return {key:"leak:school-after-room",reply:"Anotei a sala. Qual é o nome da escola ou o endereço?",first,handoff:false};
  }
  if (intake?.service === "Instalação" && !isNudge(value) && !event.mediaKind
    && !customerFollowUp.test(value) && (!plan?.handoff || plan.key==="installation:111")) {
    const steps:[string,string,boolean][] = [
      ["installation:btu","Para preparar seu orçamento, qual é a capacidade do aparelho em BTUs?",Boolean(intake.capacity)],
      ["installation:cidade","Em qual cidade será a instalação?",Boolean(intake.city)],
      ["installation:bairro","Em qual bairro será a instalação?",Boolean(intake.district)],
      ["installation:110","O local já tem tubulação de cobre instalada?",Boolean(intake.infrastructure)],
    ];
    const step=steps.find(([, , complete])=>!complete);
    if (!step) return handoff("installation:111");
    const [key, reply] = step;
    if (!bots.some(message=>message.assistantReplyKey===key)) return {key,reply,first,handoff:false};
    const lastCustomer=recent.findLast(message=>message.direction==="in");
    if (lastCustomer && normalized(lastCustomer.text.trim())===value) return null;
    if (/\b(?:nao sei|nao tenho certeza|nao consigo)\b/.test(value)) return handoff("installation:review");
    if (bots.some(message=>message.assistantReplyKey===key+":clarify")) return handoff("installation:review");
    return {key:key+":clarify",reply:"Só para eu registrar certo: "+reply,first,handoff:false};
  }
  if (plan?.handoff) return {...plan, reply: safeHandoff};
  if (plan && !plan.key.startsWith("sector:")) {
    if (plan.key === "leak:inside" || plan.key === "leak:place") {
      if (!intake?.city && intake?.district) return {...plan,key:"leak:city",reply:leakingReplies.city};
      if (!intake?.city && !intake?.district) return {...plan,reply:(plan.key === "leak:inside" ? "Certo, está pingando pela unidade de dentro. " : "")+"Em qual cidade fica o aparelho?"};
    }
    if (leakIntent.test(value) && plan.key.startsWith("leak:")
      && !bots.some(message => message.assistantReplyKey?.startsWith("leak:"))) {
      return {...plan, reply:"Pode haver várias causas para o vazamento. Recomendo uma visita técnica para avaliar. " + plan.reply};
    }
    return plan;
  }
  // Never treat a placeholder as a verified image, transcription or symptom.
  if (event.mediaKind && value.startsWith("mensagem sem texto.")) {
    const key = "anexo:" + event.mediaKind;
    if (bots.some(message => message.assistantReplyKey === key)) return handoff("anexo:review", "Recebi os anexos e deixei a conversa para a equipe conferir. Seguimos por aqui.");
    const reply = event.mediaKind === "áudio" ? "Recebi o áudio, mas não consegui ouvir por aqui. Pode me contar por texto o que está acontecendo?"
      : event.mediaKind === "foto" ? "Recebi a foto. Pode me dizer se ela mostra a etiqueta ou o problema do aparelho?"
      : "Recebi o anexo. Pode me dizer por texto o que devo considerar nele?";
    return {key, reply, first, handoff: false};
  }
  if (isNudge(value)) return plan; // The nudge guard owns blank/repeated references.
  if (intake?.symptom && !leakIntent.test(normalized(intake.symptom)) && !installationIntent.test(normalized(intake.symptom))
    && ["Técnico", "Geral"].includes(triage.sector) && !customerFollowUp.test(value)) {
    const steps: [string, string, boolean][] = [
      ["inicio", "Desde quando isso começou?", Boolean(intake.since)],
      [!intake.city ? "cidade" : "bairro", !intake.city ? "Em qual cidade fica o aparelho?" : "Em qual bairro fica o aparelho?", Boolean(intake.city && intake.district)],
      ["unidade", "Pode me dizer o endereço ou o nome da unidade?", Boolean(intake.address || (intake.site && !genericSite(intake.site)))],
      ["etiqueta", "Se souber, qual é a marca ou o modelo? Pode mandar uma foto da etiqueta também." + labelAlternative, Boolean(intake.appliance || intake.labelInaccessible)],
    ];
    const step = steps.find(([, , done]) => !done);
    if (step) {
      const key = "tecnico:" + step[0];
      if (!bots.some(message => message.assistantReplyKey === key)) return {key,reply:step[1],first,handoff:false};
      if (/\b(?:nao sei|nao lembro|nao tenho|nao consigo)\b/.test(value)) return handoff("tecnico:review");
    } else return handoff("tecnico:complete");
  }
  const prevCustomer = recent.findLast(message => message.direction === "in" && !isNudge(message.text));
  if (prevCustomer && normalized(prevCustomer.text.trim()) === value && !customerFollowUp.test(value)) return null;
  if (/^(?:ok|t[aá]|beleza|certo|entendi|(?:muito )?obrigad[oa]|valeu)[.!\s]*$/i.test(value)) {
    if (bots.some(message => message.assistantReplyKey === "cortesia")) return null;
    const pending = bots.at(-1)?.text.includes("?");
    if (pending) return {key:"cortesia",reply:"Tudo bem. Quando puder, me mande essa informação para eu continuar.",first,handoff:false};
    return {key:"cortesia",reply:"Por nada! Se precisar de mais alguma coisa, me avise por aqui.",first,handoff:false};
  }
  if (plan && (plan.key !== "sector:Geral" || /^(?:oi+|ola|bom dia|boa tarde|boa noite)\b/.test(value))) return plan;
  if (customerFollowUp.test(value) || bots.some(message => message.assistantReplyKey === "esclarecer")) return handoff("handoff");
  return {key:"esclarecer",reply:"Pode me contar um pouco mais sobre o que você precisa? Assim eu encaminho da forma certa.",first,handoff:false};
}

/** A pending human transfer is not a manual pause. Acknowledge new facts without
 * reopening automation, interfering with a handler, or promising availability. */
export function handoffSupplementPlan(chat: ChatConversation, eventId: string, now = Date.now(), appointmentHandled = false, agendaFailed = false) {
  const handoff = Date.parse(chat.assistantHandoffAt || "");
  if (!chat.botPaused || chat.assignee || chat.optOut || chat.stage === "Concluído" || !Number.isFinite(handoff) || now - handoff > 24 * 60 * 60_000) return null;
  const position = chat.messages.findIndex(message => message.id === eventId && message.direction === "in");
  if (position < 0) return null;
  const event = chat.messages[position];
  if (Date.parse(event.at) < Math.floor(handoff/1000)*1000) return null;
  const previous = chat.messages.slice(0,position);
  if (previous.some(message => message.direction === "out" && message.actor !== "local-assistant" && Date.parse(message.at) >= handoff)) return null;
  const value = normalized(event.text).trim().replace(/[.!?,…]+$/u,"").trim();
  const quoted = quotedQuestion(previous,event);
  const kind = agendaFailed ? "agenda-falha" : appointmentHandled ? "agenda-confirmacao"
    : event.mediaKind ? "anexo" : siteNameKnown.test(value) || (schoolQuestion(quoted?.assistantReplyKey) && /^[\p{L}][\p{L} '-]{2,60}$/u.test(value)
      && !genericSite(value) && !/^(?:sim|nao|obrigad[oa]|valeu|certo|beleza|entendi|isso|nao sei|nao lembro|centro)$/.test(value)) && !serviceRoom.test(value) ? "unidade"
    : serviceRoom.test(value) ? "sala"
    : applianceIdentity.test(value) || capacityDetail.test(value) ? "equipamento"
    : /\b(?:quando (?:podem|conseguem)|tem como vir|cons(?:egue|eguem) vi(?:r|m)|(?:a|de) (?:manha|tarde|noite)|amanha)\b/.test(value) ? "preferencia"
    : /\b(?:desde|bairro)\s+[a-z]|\b(?:rua|avenida)\s/.test(value) ? "dados" : "";
  if (!kind || localTriage(event.text).optOut) return null;
  const supplements = previous.filter(message => message.direction === "out" && message.actor === "local-assistant" && Date.parse(message.at) >= handoff
    && message.assistantReplyKey?.startsWith("suplemento:"));
  if (supplements.length >= 5 || supplements.some(message => message.assistantReplyKey === "suplemento:" + kind)) return null;
  const replies: Record<string,string> = {
    unidade:"Anotei o nome da escola ou o endereço na ficha. A equipe vai ver esse complemento por aqui.",
    sala:"Anotei a sala na ficha para a equipe.",
    equipamento:"Anotei os dados do aparelho na ficha para a equipe.",
    anexo:"Recebi o anexo e deixei junto da conversa para a equipe conferir.",
    preferencia:"Deixei seu pedido com a equipe para conferir a agenda. Ainda não há horário confirmado.",
    dados:"Anotei esse complemento na ficha para a equipe.",
    "agenda-falha":"Não consegui concluir a confirmação na agenda. A equipe pode conferir o pedido por aqui.",
    "agenda-confirmacao":"Registrei sua resposta sobre o agendamento.",
  };
  const reply = kind === "unidade" && /^(?:escola|creche|colegio)\b/.test(value) ? "Anotei o nome da escola na ficha para a equipe." : replies[kind];
  return {key:"suplemento:"+kind,reply,first:false,handoff:false};
}

export function chatSignature(actor: ChatActor) {
  return `*${actor.displayName.slice(0, 100)} — ${actor.role.slice(0, 70)}:*`;
}
export function localOrderDraft(chat: ChatConversation) {
  return { client: chat.name, phone: chat.phone, sector: chat.sector, symptoms: chat.messages.filter(message => message.direction === "in").slice(-5).map(message => message.text).join("\n").slice(0, 2500), notes: "Rascunho de solicitação. Confirmar cliente, equipamento, local e agenda antes de abrir a OS. Nenhum diagnóstico ou peça foi confirmado." };
}
export function canReadChat(actor: ChatActor, chat: ChatConversation) { return actor.admin || actor.sectors.includes(chat.sector); }
export class ChatPendingChanged extends Error {}
export function canMarkChatAnswered(actor: ChatActor, chat: ChatConversation, nowMs: number) {
  return (actor.admin || (actor.sectors.includes(chat.sector) && actor.writeSectors.includes(chat.sector)))
    && (!chat.assignee || actor.admin || chat.assignee === actor.username)
    && !chat.optOut && chatQueuePriority(chat, nowMs).waiting;
}
export function canQuoteCustomerMessage(message: ChatMessage) {
  return message.direction === "in" && /^[a-zA-Z0-9_-]{1,512}$/.test(message.id)
    && !message.mediaKind && Boolean(message.text.trim())
    && message.text !== "Mensagem sem texto. Consulte o anexo no WhatsApp.";
}

export function canRetryChatMessage(chat: ChatConversation, actor: ChatActor, message: ChatMessage) {
  return canReadChat(actor, chat) && (actor.admin || actor.writeSectors.includes(chat.sector))
    && (actor.admin || !chat.assignee || chat.assignee === actor.username)
    && !chat.optOut && chat.stage !== "Concluído" && message.direction === "out"
    && message.deliveryStatus === "failed" && Boolean(message.providerMessageId && message.text.trim())
    && message.text !== "Mensagem sem texto. Consulte o anexo no WhatsApp."
    && !message.mediaKind && message.actor !== "local-assistant"
    && (!message.replyToId || chat.messages.some(item => item.id === message.replyToId && canQuoteCustomerMessage(item)))
    && !chat.messages.some(item => item.retryOfId === message.id && item.status !== "blocked-context");
}

export function canAcceptChatTransfer(actor: ChatActor, chat: ChatConversation) {
  const pending = chat.pendingTransfer;
  return Boolean(pending && pending.from === chat.sector && chat.stage !== "Concluído"
    && (actor.admin || (actor.sectors.includes(pending.to) && actor.writeSectors.includes(pending.to))));
}

export function applyChatCommand(chat: ChatConversation, actor: ChatActor, command: { requestId: string; action: string; text?: string; sector?: string; stage?: string; paused?: boolean; orderId?: string; inboundId?: string; dueAt?: string; messageId?: string; quoteId?: string; transferReason?: string; transferSummary?: string; returnOf?: string; transferId?: string; taskOwner?: string; sourceNoteId?: string; commitment?: string; complaint?: unknown }, now: string) {
  const canWriteSource = canReadChat(actor, chat) && (actor.admin || actor.writeSectors.includes(chat.sector));
  if (!canWriteSource && !(command.action === "acceptTransfer" && canAcceptChatTransfer(actor, chat))) {
    throw new Error("Acesso negado para este atendimento.");
  }
  if (!/^[a-f0-9-]{36}$/i.test(command.requestId)) throw new Error("Identificação de operação inválida.");
  if (chat.requests.includes(command.requestId)) return { chat, replay: true };
  if (chat.messages.length >= 1500) throw new Error("Este atendimento atingiu o limite do histórico. Solicite arquivamento à gestão.");
  const next = structuredClone(chat);
  const event = (text: string, automationAction?: ChatAutomationAction) => next.messages.push({
    id: command.requestId, direction: "event", actor: actor.username, at: now, text,
    ...(automationAction ? { automationAction } : {}),
    ...(chat.stage !== next.stage && (chat.stage === "Concluído" || next.stage === "Concluído") ? {
      resolutionEvent:{kind:next.stage === "Concluído" ? "closed" as const : "reopened" as const,
        subject:next.intake?.service?.trim().slice(0,100) || "Sem assunto informado"}
    } : {}),
  });
  switch (command.action) {
    case "markAnswered": {
      const inbound = latestChatInbound(next);
      if (!inbound || inbound.id !== command.inboundId || !canMarkChatAnswered(actor, next, Date.parse(now))) {
        throw new ChatPendingChanged("A pendência mudou ou pertence a outro atendente. Atualize e confira a conversa.");
      }
      next.markedAsAnswered = { at: now, inboundId: inbound.id };
      event(`${actor.displayName} marcou a pendência como respondida internamente, sem enviar mensagem.`);
      break;
    }
    case "claimNext": {
      const inbound = latestChatInbound(next);
      const since = firstUnansweredChatMessage(next.messages.slice(chatDismissalIndex(next) + 1));
      if (next.assignee?.trim() || next.optOut || isChatSnoozed(next, Date.parse(now)) || next.stage === "Concluído" || !since
        || Date.parse(since) > Date.parse(now) || !inbound || inbound.id !== command.inboundId) {
        throw new ChatPendingChanged("Esta conversa mudou na fila. Atualize e escolha a próxima.");
      }
      next.assignee = actor.username;
      next.botPaused = true;
      next.stage = "Em atendimento";
      event(`${actor.displayName} assumiu o atendimento.`, "claimed");
      break;
    }
    case "claim": if (next.assignee && next.assignee !== actor.username && !actor.admin) throw new Error("Atendimento já atribuído. Solicite transferência ao responsável."); next.assignee = actor.username; next.botPaused = true; delete next.assistantHandoffAt; next.stage = "Em atendimento"; event(`${actor.displayName} assumiu o atendimento.`, "claimed"); break;
    case "transfer":
    case "transferBack": {
      if (!actor.admin && next.assignee && next.assignee !== actor.username) {
        throw new Error("Somente o responsável ou a gestão pode transferir esta conversa.");
      }
      if (next.stage === "Concluído") throw new ChatPendingChanged("Reabra a conversa antes de transferir.");
      if (next.pendingTransfer) throw new ChatPendingChanged("Já existe uma transferência aguardando aceite.");
      const previous = next.messages.findLast(message => message.direction === "event" && message.transfer);
      const returning = command.action === "transferBack";
      if (returning && (!previous?.transfer || previous.id !== command.returnOf || previous.transfer.to !== next.sector)) {
        throw new ChatPendingChanged("A transferência anterior mudou. Atualize a conversa.");
      }
      const destination = returning ? previous!.transfer!.from : command.sector as ChatSector;
      if (!chatSectors.includes(destination) || destination === next.sector) throw new Error("Selecione outro setor válido.");
      const reason = command.transferReason?.trim() || "";
      const summary = command.transferSummary?.trim() || "";
      if (reason.length > 160 || summary.length > 1000) throw new Error("Informe um motivo de até 160 caracteres e um resumo de até 1.000.");
      if (!reason || !summary) throw new Error("Informe o motivo e o resumo da transferência.");
      next.pendingTransfer = {
        id: command.requestId, requestedAt: now, from: next.sector, to: destination, reason, summary,
        ...(returning ? { returnOf: previous!.id } : {}),
      };
      next.botPaused = true;
      event(`${actor.displayName} solicitou transferência para ${destination}.`);
      break;
    }
    case "acceptTransfer": {
      const pending = next.pendingTransfer;
      if (!pending || pending.id !== command.transferId || !canAcceptChatTransfer(actor, next)) {
        throw new ChatPendingChanged("Esta transferência mudou ou não está disponível ao seu setor.");
      }
      const { id: _id, requestedAt: _requestedAt, ...transfer } = pending;
      next.sector = transfer.to;
      next.assignee = actor.username;
      next.botPaused = true;
      if (next.followUpTask?.status === "Pendente"
        && next.followUpTask.ownerUsername === "team:"+transfer.from) {
        next.followUpTask.ownerUsername = "team:"+transfer.to;
        next.followUpTask.ownerName = "Equipe "+transfer.to;
      }
      delete next.pendingTransfer;
      next.messages.push({
        id: command.requestId, direction: "event", actor: actor.username, at: now,
        text: `${actor.displayName} aceitou a transferência de ${transfer.from} para ${transfer.to}.`,
        transfer,
      });
      break;
    }
    case "cancelTransfer": {
      if (!actor.admin && next.assignee && next.assignee !== actor.username) throw new Error("Somente o responsável ou a gestão pode cancelar.");
      if (!next.pendingTransfer || next.pendingTransfer.id !== command.transferId) {
        throw new ChatPendingChanged("Esta transferência mudou. Atualize a conversa.");
      }
      delete next.pendingTransfer;
      event(`${actor.displayName} cancelou a transferência pendente.`);
      break;
    }
    case "stage": if (!chatStages.includes(command.stage as ChatStage)) throw new Error("Etapa inválida."); next.stage = command.stage as ChatStage; if (next.stage === "Concluído") { delete next.assistantHandoffAt; delete next.snoozedUntil; delete next.pendingTransfer; } event(`Etapa alterada para ${next.stage} por ${actor.displayName}.`); break;
    case "snooze":
    case "resume": {
      if (!actor.admin && next.assignee && next.assignee !== actor.username) throw new Error("Somente o responsável ou a gestão pode alterar o adiamento.");
      if (command.action === "resume") {
        delete next.snoozedUntil;
        event(`${actor.displayName} devolveu a conversa à fila.`);
        break;
      }
      const until = Date.parse(command.dueAt || "");
      if (next.stage === "Concluído" || !Number.isFinite(until) || until <= Date.parse(now)) {
        throw new Error("Escolha uma conversa aberta e informe um prazo futuro.");
      }
      next.snoozedUntil = new Date(until).toISOString();
      event(`${actor.displayName} adiou a conversa.`);
      break;
    }
    case "pin":
    case "unpin": {
      if (!actor.admin && next.assignee && next.assignee !== actor.username) throw new Error("Somente o responsável ou a gestão pode alterar a fixação.");
      if (command.action === "unpin") {
        delete next.pin;
        event(`${actor.displayName} desafixou a conversa.`);
        break;
      }
      const reason = String(command.text || "").trim();
      const until = Date.parse(command.dueAt || "");
      if (next.stage === "Concluído" || reason.length < 3 || reason.length > 200 || !Number.isFinite(until) || until <= Date.parse(now)) {
        throw new Error("Escolha uma conversa aberta e informe motivo de 3 a 200 caracteres e prazo futuro.");
      }
      next.pin = { reason, until: new Date(until).toISOString() };
      event(`${actor.displayName} fixou a conversa.`);
      break;
    }
    case "shiftHandoff": {
      if (next.stage === "Concluído") throw new ChatPendingChanged("A passagem de turno exige uma conversa aberta.");
      if (!actor.admin && next.assignee && next.assignee !== actor.username) {
        throw new Error("Somente o responsável ou a gestão pode registrar a passagem.");
      }
      const pending = command.text?.trim() || "";
      const commitment = command.commitment?.trim() || "";
      if (pending.length < 3 || pending.length > 600 || commitment.length > 600) {
        throw new Error("Informe pendências de 3 a 600 caracteres e compromissos de até 600.");
      }
      const due = command.dueAt ? Date.parse(command.dueAt) : undefined;
      if (due !== undefined && (!commitment || !Number.isFinite(due) || due <= Date.parse(now))) {
        throw new Error("Informe um compromisso e um prazo futuro.");
      }
      next.messages.push({
        id: command.requestId, direction: "note", actor: actor.username, at: now,
        text: "Passagem de turno registrada.",
        shiftHandoff: { pending, commitment, ...(due !== undefined ? { dueAt: new Date(due).toISOString() } : {}) },
      });
      break;
    }
    case "followUp": {
      const due = Date.parse(String(command.dueAt || ""));
      const created = Date.parse(now);
      const note = String(command.text || "").trim();
      if (!Number.isFinite(due) || due <= created || due > created + 365 * 86400000) throw new Error("Escolha um prazo futuro, dentro de 12 meses.");
      if (note.length < 3 || note.length > 300) throw new Error("Descreva a tarefa em 3 a 300 caracteres.");
      if (next.followUpTask?.status === "Pendente") throw new Error("Conclua a tarefa de retorno atual antes de criar outra.");
      if (command.taskOwner && !["self","sector"].includes(command.taskOwner)) throw new Error("Responsável da tarefa inválido.");
      const source = command.sourceNoteId && next.messages.find(message=>message.id===command.sourceNoteId && message.direction==="note");
      if (command.sourceNoteId && !source) throw new ChatPendingChanged("A nota original não está disponível nesta conversa.");
      const assignedToSector = command.taskOwner === "sector";
      next.followUpTask = { ...(source ? {sourceNoteId: source.id} : {}), id: command.requestId, dueAt: new Date(due).toISOString(), note, ownerUsername: assignedToSector ? "team:"+next.sector : actor.username, ownerName: assignedToSector ? "Equipe "+next.sector : actor.displayName, createdAt: now, status: "Pendente" };
      event(`Tarefa de retorno criada por ${actor.displayName} para ${new Date(due).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}.`);
      break;
    }
    case "completeFollowUp": {
      const task = next.followUpTask;
      if (!task || task.status !== "Pendente") throw new Error("Não há tarefa de retorno pendente nesta conversa.");
      const assignedTeam=task.ownerUsername==="team:"+next.sector&&actor.writeSectors.includes(next.sector);
      if (!actor.admin && task.ownerUsername !== actor.username && !assignedTeam) throw new Error("Somente o responsável, a equipe responsável ou a gestão pode concluir esta tarefa.");
      next.followUpTask = { ...task, status: "Concluída", completedAt: now, completedBy: actor.username };
      event(`Tarefa de retorno concluída por ${actor.displayName}.`);
      break;
    }
    case "bot": {
      if (typeof command.paused !== "boolean") throw new Error("Estado inválido.");
      if (next.assignee && next.assignee !== actor.username && !actor.admin) throw new Error("Solicite a liberação ao responsável.");
      if (!command.paused) {
        if (next.pendingTransfer) throw new ChatPendingChanged("Resolva a transferência pendente antes de liberar o assistente.");
        if (!next.botPaused) throw new ChatPendingChanged("O assistente já está liberado. Atualize a conversa.");
        if (next.optOut) throw new ChatPendingChanged("Registre a nova autorização do cliente antes de liberar o assistente.");
        if (next.stage === "Concluído") throw new ChatPendingChanged("Reabra o atendimento antes de liberar o assistente.");
        next.assignee = "";
      }
      next.botPaused = command.paused;
      delete next.assistantHandoffAt;
      event(`Assistente ${next.botPaused ? "pausado" : "liberado"} por ${actor.displayName}.`, next.botPaused ? "paused" : "resumed");
      break;
    }
    case "retrySend": {
      const original = next.messages.find(message => message.id === command.messageId);
      if (!original || !canRetryChatMessage(next, actor, original)) {
        throw new ChatPendingChanged("Esta mensagem não está disponível para reenvio. Atualize o histórico e confira a situação.");
      }
      next.messages.push({
        id: command.requestId, direction: "out", text: original.text, at: now,
        actor: actor.username, status: "processing", retryOfId: original.id,
        ...(original.replyToId ? { replyToId: original.replyToId } : {}),
      });
      next.assignee ||= actor.username;
      next.botPaused = true;
      break;
    }
    case "replyNote": {
      const source = next.messages.find(message=>message.direction==="note" && message.id===command.sourceNoteId);
      const text = command.text?.trim() || "";
      if (!source) throw new ChatPendingChanged("A nota original não está disponível nesta conversa.");
      if (!text || text.length>3000) throw new Error("Escreva uma resposta interna de até 3.000 caracteres.");
      next.messages.push({ id: command.requestId, direction: "note", internalReplyTo: source.id, text, actor: actor.username, at: now });
      break;
    }
    case "partArrived":
    case "partArrivalSeen": {
      const sourceId = command.sourceNoteId || "";
      const arrival = command.action === "partArrived";
      const current = complaintPartStates(next.messages).get(sourceId);
      if (current !== (arrival ? "waiting" : "arrived")) throw new ChatPendingChanged("A situação da peça mudou. Confira a reclamação.");
      next.messages.push({id:command.requestId, direction:"note", actor:actor.username, at:now, internalReplyTo:sourceId,
        partReceipt:{sourceId, stage:arrival ? "arrived" : "seen"},
        text:arrival ? "Peça recebida. Recepção, conferir o retorno ao cliente." : "Aviso de chegada da peça conferido pela equipe."});
      break;
    }
    case "closeComplaint": {
      const original = next.messages.find(m => m.id === command.sourceNoteId && m.direction === "note" && m.complaint);
      if (!original || next.messages.some(m => m.complaintClosure?.sourceId === original.id)) {
        throw new ChatPendingChanged("Reclamação indisponível ou já encerrada.");
      }
      const raw = command.complaint;
      if (!raw || typeof raw !== "object" || !("cause" in raw) || typeof raw.cause !== "string") throw new Error("Informe a causa apurada.");
      const cause = raw.cause.trim();
      if (!cause || cause.length > 350) throw new Error("Informe a causa apurada em até 350 caracteres.");
      const costCents = "costCents" in raw ? raw.costCents : undefined;
      if (costCents !== undefined && (typeof costCents !== "number" || !Number.isSafeInteger(costCents) || costCents < 0 || costCents > 999999999)) {
        throw new Error("Custo de retrabalho inválido.");
      }
      const elapsedMinutes = Math.floor((Date.parse(now) - Date.parse(original.at)) / 60000);
      if (!Number.isFinite(elapsedMinutes) || elapsedMinutes < 0) throw new Error("Confira a data de abertura da reclamação.");
      const closure: ComplaintClosure = {sourceId:original.id, cause, elapsedMinutes, ...(typeof costCents === "number" ? {costCents} : {})};
      const summary = ["Reclamação encerrada", "Causa apurada: " + cause, "Tempo até a resolução: " + elapsedMinutes + " min"];
      if (closure.costCents !== undefined) summary.push("Custo de retrabalho: " + (closure.costCents / 100).toLocaleString("pt-BR", {style:"currency", currency:"BRL"}));
      next.messages.push({id:command.requestId, at:now, actor:actor.username, direction:"note",
        internalReplyTo:original.id, complaintClosure:closure, text:summary.join("\n")});
      break;
    }
    case "completeComplaintUpdate": {
      const original = openComplaintUpdates(next.messages).find(m => m.id === command.sourceNoteId);
      if (!original) throw new ChatPendingChanged("Este lembrete já foi concluído ou não pertence à conversa.");
      next.messages.push({id: command.requestId, direction: "note", at: now, actor: actor.username,
        completedComplaintUpdate: original.id, text: "Atualização da reclamação registrada pela equipe.", internalReplyTo: original.id});
      break;
    }
    case "complaint": {
      const complaint = validateComplaintRecord(command.complaint);
      next.messages.push({ id: command.requestId, direction: "note", at: now, actor: actor.username,
        text: complaintSummary(complaint), complaint });
      break;
    }
    case "note": case "send": {
      const text = String(command.text || "").trim();
      if (!text || text.length > 3000) throw new Error("Escreva uma mensagem de até 3.000 caracteres.");
      if (command.action === "send" && missingReplyFields(text).length) throw new Error("Preencha os campos do modelo antes de enviar.");
      if (command.action === "send" && next.assignee && next.assignee !== actor.username && !actor.admin) throw new Error("Assuma o atendimento ou solicite transferência ao responsável.");
      if (command.action === "send" && next.optOut) throw new Error("O cliente solicitou a interrupção das mensagens. Confira a solicitação antes de responder.");
      const quote = command.action === "send" && command.quoteId
        ? next.messages.find(message => message.id === command.quoteId && canQuoteCustomerMessage(message))
        : undefined;
      if (command.action === "send" && command.quoteId && !quote) throw new ChatPendingChanged("A mensagem citada não está disponível nesta conversa.");
      next.messages.push({ ...(quote ? { replyToId: quote.id } : {}), id: command.requestId, direction: command.action === "note" ? "note" : "out", text: command.action === "note" ? text : formatOutgoingReply(chatSignature(actor), text), at: now, actor: actor.username, ...(command.action === "send" ? { status: "processing" } : {}) });
      if (command.action === "send") { next.assignee ||= actor.username; next.botPaused = true; }
      break;
    }
    case "linkOrder": if (!command.orderId) throw new Error("Informe uma OS existente desta empresa."); next.orderId = command.orderId; event(`OS ${command.orderId} vinculada por ${actor.displayName}.`); break;
    case "consent": {
      if (!actor.admin || String(command.text || "").trim().length < 10) throw new Error("Somente a gestão pode registrar a nova autorização, com justificativa.");
      next.optOut = false; next.botPaused = true;
      event(`Nova autorização registrada por ${actor.displayName}: ${String(command.text).trim().slice(0, 500)}. Assistente permanece pausado para conferência.`); break;
    }
    default: throw new Error("Operação inválida.");
  }
  if (["claim", "claimNext", "transfer", "transferBack", "acceptTransfer", "send", "retrySend", "consent"].includes(command.action)
    || (command.action==="bot"&&command.paused) || (command.action==="stage"&&next.stage==="Concluído")) {
    delete next.assistantHandoffAt;
    next.messages=cancelPendingAutomaticReplies(next).messages;
  }
  next.requests = [...next.requests, command.requestId].slice(-1500); next.updatedAt = now;
  return { chat: next, replay: false };
}

export type ChatQuickReply = { shortcut: string; sector: ChatSector | "Todos"; service?: string; text: string };
export const defaultChatQuickReplies: ChatQuickReply[] = [
  {shortcut:"/endereco",sector:"Todos",text:"Pode informar o endereço completo e um ponto de referência para o atendimento?"},
  {shortcut:"/etiqueta",service:"Diagnóstico",sector:"Técnico",text:"Pode enviar uma foto legível da etiqueta do equipamento e informar o sintoma observado?"},
  {shortcut:"/acesso",sector:"Todos",text:"É preciso autorização para entrar no local? Se houver alguma restrição de horário para a visita, pode informar também?"},
  {shortcut:"/ambiente",service:"Diagnóstico",sector:"Técnico",text:"Se puder, envie uma foto geral do ambiente mostrando onde o aparelho está instalado. Pode tirar de onde você está, com o equipamento fechado."},
  {shortcut:"/agenda",sector:"Todos",text:"Quais dias e períodos são melhores para você? Vou conferir a disponibilidade na nossa agenda."},
  {shortcut:"/pmoc",service:"PMOC",sector:"PMOC",text:"Informe a unidade e a quantidade de equipamentos para conferirmos seu atendimento de manutenção e PMOC."},
];
export function groupQuickRepliesByService(replies: ChatQuickReply[]) {
  const groups = new Map<string, { service: string; replies: ChatQuickReply[] }>();
  for (const reply of replies) {
    const service = reply.service?.trim() || "Geral";
    const key = service.toLocaleLowerCase("pt-BR");
    const group = groups.get(key) ?? { service, replies: [] as ChatQuickReply[] };
    group.replies.push(reply);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.service.localeCompare(b.service, "pt-BR"));
}

export function validateChatQuickReplies(value: unknown): ChatQuickReply[] {
  if (!Array.isArray(value) || value.length > 30) throw new Error("Cadastre até 30 respostas rápidas.");
  const seen = new Set<string>();
  return value.map(item => {
    if (!item || typeof item !== "object") throw new Error("Resposta rápida inválida.");
    const shortcut = String(item.shortcut || "").trim().toLowerCase();
    const text = String(item.text || "").trim();
    const sector = String(item.sector || "");
    if (!/^\/[a-z0-9_-]{2,24}$/.test(shortcut) || seen.has(shortcut)) throw new Error("Use atalhos únicos como /agenda ou /etiqueta.");
    if (text.length < 3 || text.length > 1200 || !["Todos",...chatSectors].includes(sector)) throw new Error("Informe o setor e um texto de 3 a 1200 caracteres.");
    if (item.service != null && (typeof item.service !== "string" || item.service.trim().length > 48)) throw new Error("Informe um serviço de até 48 caracteres.");
    const service = item.service?.trim();
    seen.add(shortcut);
    return {shortcut,text,...(service ? {service} : {}),sector:sector as ChatQuickReply["sector"]};
  });
}
const customerFollowUp = /\b(?:no aguardo|aguardando (?:um |o )?(?:retorno|resposta)|(?:sem|nenhum) retorno|(?:nao|ainda nao) (?:respondeu|responderam|retornou|retornaram)|nao esqueca (?:de mim|do meu)|algum(?:a)? (?:retorno|novidade|posicao)|(?:ninguem|nada) (?:ainda|apareceu|retornou)|(?:faz|tem) .{1,24}que (?:estou esperando|estou aguardando))\b/;
export const lastHumanReplyAt = (chat: ChatConversation) => chat.messages.findLast(message =>
  message.direction === "out" && message.actor !== "local-assistant" && message.deliveryStatus !== "failed" &&
  (!message.status || message.status === "accepted" || (message.status === "observed" && message.actor === "WhatsApp Web"))
)?.at;
const recentDay = (at: number, now: number) => Number.isFinite(at) && Number.isFinite(now) && now >= at && now - at < 24 * 60 * 60_000;

export function chatQueuePriority(chat: ChatConversation, nowMs: number) {
  const lastCustomer = latestChatInbound(chat);
  const humanReplyAt = chat.queueActivity ? chat.queueActivity.humanReplyAt : lastHumanReplyAt(chat);
  const lastOutbound = chat.queueActivity ? chat.queueActivity.lastOutbound : chat.messages.findLast(message => message.direction === "out");
  const customerAt = Date.parse(lastCustomer?.at || "");
  const open = chat.stage !== "Concluído";
  const waiting = open && !isChatManuallyAnswered(chat) && Number.isFinite(customerAt) && (!humanReplyAt || customerAt > Date.parse(humanReplyAt));
  const elapsed = waiting && Number.isFinite(nowMs) ? Math.max(0, nowMs - customerAt) : 0;
  const urgent = Boolean(waiting && (chat.intake?.urgent || chat.queueActivity?.urgent || (lastCustomer && localTriage(lastCustomer.text).urgent)));
  const followUp = Boolean(waiting && lastCustomer && recentDay(customerAt, nowMs) && customerFollowUp.test(normalized(lastCustomer.text)));
  const handoff = Boolean(waiting && !chat.assignee && chat.assistantHandoffAt && !chat.optOut);
  const outboundAt = Date.parse(lastOutbound?.at || "");
  const deliveryIssue = open && recentDay(outboundAt, nowMs) && lastOutbound
    ? lastOutbound.deliveryStatus === "failed" || lastOutbound.status === "disconnected" ? "failed"
      : !lastOutbound.deliveryStatus && (lastOutbound.status === "unknown" || (["processing","dispatching"].includes(lastOutbound.status||"") && nowMs - outboundAt >= 2 * 60_000)) ? "uncertain"
        : null
    : null;
  return { waiting, urgent, followUp, handoff, deliveryIssue, waitingMinutes: Math.floor(elapsed / 60000), band: !open ? 4 : urgent ? 0 : followUp || handoff || deliveryIssue ? 1 : waiting ? 2 : 3 };
}
export function activeChatPin(chat: ChatConversation, nowMs: number) {
  return chat.stage !== "Concluído" && chat.pin && Date.parse(chat.pin.until) > nowMs ? chat.pin : undefined;
}
export function sortChatQueue(items: ChatConversation[], nowMs: number) {
  return [...items].sort((a,b)=>{const first=chatQueuePriority(a,nowMs),second=chatQueuePriority(b,nowMs);return first.band-second.band || Number(Boolean(activeChatPin(b,nowMs)))-Number(Boolean(activeChatPin(a,nowMs))) || second.waitingMinutes-first.waitingMinutes || Date.parse(b.updatedAt)-Date.parse(a.updatedAt);});
}
export function recentChatTransfers(chat: ChatConversation, nowMs: number) {
  const timestamps = chat.queueActivity?.transferDates
    ?? chat.messages.filter(message=>message.direction==="event" && message.transfer).map(message=>message.at);
  return timestamps.filter(value=>{
    const at=Date.parse(value);
    return at<=nowMs && at>nowMs-86400000;
  }).length;
}

export function complaintPartStates(messages: ChatMessage[]) {
  const states = new Map<string, "waiting" | "arrived" | "seen">();
  for (const message of messages) {
    if (message.direction !== "note") continue;
    if (message.complaint?.dependency === "Peça") states.set(message.id, "waiting");
    if (message.partReceipt) states.set(message.partReceipt.sourceId, message.partReceipt.stage);
    if (message.complaintClosure && states.get(message.complaintClosure.sourceId) === "waiting") states.delete(message.complaintClosure.sourceId);
  }
  return states;
}

export function openComplaintUpdates(messages: ChatMessage[]) {
  const completed = new Set(messages.filter(m => m.direction === "note").map(m => m.completedComplaintUpdate));
  return messages.filter(m => m.direction === "note" && m.complaint?.updateDate && !completed.has(m.id))
    .sort((a, b) => a.complaint!.updateDate!.localeCompare(b.complaint!.updateDate!));
}
const complaintCalendar = new Intl.DateTimeFormat("en-CA", { timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit", day:"2-digit" });
type ComplaintReturnCounts = {onTime:number; late:number; pending:number};

export function complaintReturnCounts(messages: ChatMessage[]): ComplaintReturnCounts {
  const completedAt = new Map<string, number>();
  for (const message of messages) {
    const source = message.completedComplaintUpdate;
    if (message.direction !== "note" || !source) continue;
    const at = Date.parse(message.at);
    if (Number.isFinite(at)) completedAt.set(source, Math.min(at, completedAt.get(source) ?? Infinity));
  }
  const counts = {onTime:0, late:0, pending:0};
  for (const message of messages) {
    const due = message.complaint?.updateDate;
    if (message.direction !== "note" || !due) continue;
    const at = completedAt.get(message.id);
    if (at === undefined) counts.pending++;
    else if (complaintCalendar.format(at) <= due) counts.onTime++;
    else counts.late++;
  }
  return counts;
}

export function complaintReminder(date: string | undefined, now: number) {
  if (!date || !now) return "";
  const today = complaintCalendar.format(now);
  const days = (Date.parse(date + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86400000;
  if (days < 0) return "Atualização atrasada";
  if (days === 0) return "Atualização prometida para hoje";
  if (days === 1) return "Atualização prometida para amanhã";
  return "";
}

type ResolutionSubject = {subject:string; closed:number; reopened:number};
export function resolutionSubjects(messages: ChatMessage[]): ResolutionSubject[] {
  const groups = new Map<string,ResolutionSubject>();
  let closed: ResolutionSubject | undefined;
  for (const message of messages) {
    const event = message.resolutionEvent;
    if (message.direction !== "event" || !event) continue;
    if (event.kind === "closed" && !closed) {
      const key = event.subject.toLocaleLowerCase("pt-BR");
      closed = groups.get(key) ?? {subject:event.subject,closed:0,reopened:0};
      closed.closed++;
      groups.set(key,closed);
    } else if (event.kind === "reopened" && closed) {
      closed.reopened++;
      closed = undefined;
    }
  }
  return [...groups.values()];
}

export function chatQueueSummary(chat: ChatConversation): ChatConversation {
  // Internal notes and receipt buffering never leave the summary or count as a public reply.
  const { pendingDeliveryReceipts: _pending, intake, mediaTrial: _mediaTrial, pendingTransfer: _pendingTransfer, followUpTask, ...visible } = chat;
  const incoming = chat.messages.findLast(message => message.direction === "in");
  const outbound = chat.messages.findLast(message => message.direction === "out");
  const subject = [intake?.service, intake?.symptom].map(value => value?.trim()).filter(Boolean).join(" · ").replace(/\s+/g, " ").trim().slice(0, 140);
  const site = intake?.site?.replace(/\s+/g, " ").trim().slice(0, 100);
  const latestTransfer = chat.messages.filter(message=>message.direction==="event" && message.transfer)
    .map(message=>message.at).filter(value=>Number.isFinite(Date.parse(value)))
    .sort((a,b)=>Date.parse(a)-Date.parse(b)).slice(-3);
  const shiftHandoffAt = chat.messages.findLast(message=>message.direction==="note" && message.shiftHandoff)?.at;
  const lastOutbound = outbound && { at: outbound.at, status: outbound.status, deliveryStatus: outbound.deliveryStatus };
  return { ...visible, followUpTask: followUpTask && {...followUpTask,note:"",sourceNoteId:undefined}, messages: chat.messages.filter(message=>message.direction==="in"||message.direction==="out").slice(-1), requests: [], queueActivity: { resolutionSubjects:resolutionSubjects(chat.messages), traffic:chatTraffic(chat.messages), complaintReturns:complaintReturnCounts(chat.messages), arrivedParts:[...complaintPartStates(chat.messages).values()].filter(state => state === "arrived").length, complaintUpdateDate:openComplaintUpdates(chat.messages)[0]?.complaint?.updateDate, transferDates:latestTransfer, shiftHandoffAt, subject, site, city: intake?.city?.trim().slice(0, 100), service: intake?.service?.trim().slice(0, 100), unansweredSince: firstUnansweredChatMessage(chat.messages.slice(chatDismissalIndex(chat) + 1)), urgent:intake?.urgent, incoming, humanReplyAt: lastHumanReplyAt(chat), lastOutbound } };
}
