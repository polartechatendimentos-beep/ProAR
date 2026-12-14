import type {ChatMessage,ChatOperation} from "../../lib/chatdesk-local.ts";

export const operations={
 received:"Cliente enviou",
 outgoing:"Mensagem da equipe",
 outreach:"Equipe iniciou contato",
 assistant:"Resposta automática",
 followup:"Lembrete ou retorno",
 note:"Nota interna",
 mail:"E-mail recebido",
 prospect:"Prospecção · rascunho",
 assignment:"Equipe ou setor",
 stage:"Etapa alterada",
 order:"OS vinculada",
 permission:"Permissão alterada",
 dismissed:"Pendência baixada",
 event:"Registro do sistema",
} as const;
export type OperationVisual=keyof typeof operations;

const eventOperations:ReadonlySet<ChatOperation>=new Set(["assignment","stage","followup","order","permission","dismissed"]);
export function messageOperation(message?:ChatMessage):OperationVisual|null {
 if(!message)return null;
 switch(message.direction){
  case "in":return "received";
  case "out":
   if(message.assistantNudge)return "followup";
   if(message.assistantReplyKey||message.actor==="local-assistant")return "assistant";
   return message.operation==="outreach"?"outreach":"outgoing";
  case "note":return "note";
  case "event":return message.operation&&eventOperations.has(message.operation)?message.operation:"event";
 }
}
