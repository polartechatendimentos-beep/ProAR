import type {ChatMessage} from "./chatdesk-local";
type Evidence=Pick<ChatMessage,"direction"|"actor"|"assistantReplyKey"|"assistantNudge">;
export type MessageVisualKind="customer"|"outbound"|"automation"|"note"|"event";
export function messageVisualKind(message:Evidence):MessageVisualKind{
 if(message.direction==="in")return "customer";
 if(message.direction==="note")return "note";
 if(message.direction==="event")return "event";
 // Classify only explicit assistant evidence, never infer source from message content or a contact tag.
 if(message.actor==="local-assistant"||Boolean(message.assistantReplyKey)||message.assistantNudge===true)return "automation";
 return "outbound";
}
const labels:Record<MessageVisualKind,string>={customer:"Cliente",outbound:"Saída",automation:"Automação",note:"Nota interna",event:"Registro"};
export function messageVisualLabel(message:Evidence){return labels[messageVisualKind(message)];}
