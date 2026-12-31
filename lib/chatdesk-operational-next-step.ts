import {chatQueuePriority,type ChatConversation} from "./chatdesk-local.ts";
import {isChatAttended,latestChatInbound} from "./chatdesk-next-action.ts";
import {activeTechnicalChatOwner} from "./proar-technical-chat-owner-state.ts";

export const operationalSteps={
  reply:"Responder cliente", technical:"Acompanhar técnico", resolution:"Revisar resolução",
  quote:"Acompanhar orçamento", customer:"Aguardar cliente", scheduled:"Conferir OS vinculada",
  followUp:"Cumprir retorno", delivery:"Conferir envio", review:"Revisar atendimento", closed:"Concluído",
} as const;
export type OperationalStep=keyof typeof operationalSteps;
export type OperationalStepFilter="all"|OperationalStep;

export function suggestsCustomerResolved(chat:ChatConversation):boolean{
  const message=latestChatInbound(chat);
  if(!message||message.direction!=="in"||message.mediaKind||message.hiddenLocally)return false;
  const value=message.text.normalize("NFD").replace(/[\p{M}\p{Emoji_Modifier}]/gu,"").toLowerCase()
    .replace(/[.!?,;:😊🙂🙏👍\uFE0F]/gu," ").replace(/\s+/g," ").trim();
  // Suggest review only for complete, explicit resolution/refusal. No automatic closing.
  return /^(?:(?:bom dia|boa tarde|boa noite) )?(?:ja consegui resolver|ja resolvi(?: o problema)?|ja foi resolvido|nao preciso mais(?: do servico| de atendimento)?|nao quero mais(?: o servico)?)(?: (?:muito )?obrigad[oa])?$/.test(value);
}
export function chatOperationalStep(chat:ChatConversation,now:number):OperationalStep{
  if(isChatAttended(chat)||chat.stage==="Concluído")return "closed";
  const priority=chatQueuePriority(chat,now);
  // A new urgent request always stays actionable; opt-outs require internal review.
  if(chat.optOut)return "review";
  if(priority.urgent)return "reply";
  if(priority.deliveryIssue)return "delivery";
  if(activeTechnicalChatOwner(chat,now)||priority.handoff||Boolean(chat.assistantHandoffAt&&chat.sector==="Técnico"))return "technical";
  if(priority.waiting)return suggestsCustomerResolved(chat)?"resolution":"reply";
  if(chat.followUpTask?.status==="Pendente"&&Date.parse(chat.followUpTask.dueAt)<=now)return "followUp";
  if(chat.orderId)return "scheduled";
  if(chat.stage==="Orçamento")return "quote";
  if(chat.stage==="Aguardando cliente")return "customer";
  if(chat.followUpTask?.status==="Pendente")return "followUp";
  return "review";
}
export function operationalStepCounts(chats:readonly ChatConversation[],now:number):Record<OperationalStep,number>{
  const counts=Object.fromEntries(Object.keys(operationalSteps).map(key=>[key,0])) as Record<OperationalStep,number>;
  for(const chat of chats)counts[chatOperationalStep(chat,now)]++;
  return counts;
}

export function technicalHandoffReview(chat:ChatConversation,now:number){
  if(!chat.assistantHandoffAt||chat.optOut||isChatAttended(chat)||chat.stage==="Concluído")return null;
  const handoff=Date.parse(chat.assistantHandoffAt);
  if(!Number.isFinite(handoff)||!Number.isFinite(now)||handoff>now)return null;
  const minutes=Math.floor((now-handoff)/60_000),owner=activeTechnicalChatOwner(chat,now);
  if(owner)return {state:"claimed" as const,label:"Técnico assumiu",detail:owner.name,minutes};
  if(chat.technicalRelayOwner?.handoffAt===chat.assistantHandoffAt&&chat.technicalRelayOwner.expiresAt<=now)
    return {state:"expired" as const,label:"Ponte técnica expirada",detail:"Confira o retorno antes de liberar outro atendimento.",minutes};
  const alerts=chat.technicalTransferAlerts;
  if(alerts&&Number.isFinite(Date.parse(alerts.at))&&Date.parse(alerts.at)>=handoff&&alerts.results.some(result=>result.status==="accepted"))
    return {state:"waiting" as const,label:"Aguardando aceite do técnico",detail:"Aviso aceito pelo WhatsApp; ainda não comprova que o técnico assumiu.",minutes};
  return {state:"review" as const,label:"Encaminhamento a conferir",detail:"Nenhum aceite técnico confirmado nesta transferência.",minutes};
}
