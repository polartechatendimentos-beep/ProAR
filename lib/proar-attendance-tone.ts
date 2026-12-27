import type {ChatCompanyProfile} from "./chatdesk-company-profile";
import type {ChatMessage} from "./chatdesk-local";
type Plan={key:string;reply:string;first:boolean;handoff:boolean};
/** Deterministic style, not free-form rewriting. Exact prices, dates, codes,
 * accepted templates and instructions are never paraphrased. */
export function attendanceTone<T extends Plan>(plan:T,tone:ChatCompanyProfile["tone"]|undefined,event:ChatMessage|undefined,messages:readonly ChatMessage[],now:number):T{
 if(!tone||tone==="direto"||!event||plan.handoff||/^(?:urgent|complaint|agenda:|proar-ia:|cadastro:|aprendizado:|perfil:|menu:|tecnico:dialogo:)/.test(plan.key))return plan;
 let reply=plan.reply;
 if(tone==="formal"){
  const replacements:[string,string][]=[["Para te passar o valor certinho,","Para informar o valor com precisão,"],["Qual dia você prefere","Qual dia prefere"],["Você pode me informar","Poderia informar"],["Você sabe","Poderia informar"],["Me diga","Por favor, informe"],["Como posso te ajudar?","Como posso ajudar?"]];
  for(const [from,to] of replacements)if(reply.startsWith(from))reply=to+reply.slice(from.length);
 }else if(tone==="acolhedor"&&!plan.first&&/^(?:Podemos verificar uma visita técnica|Para preparar o orçamento|Pode me informar|Qual é o modelo|Qual o problema)/.test(reply)){
  // A warm acknowledgment once, only for the same verified recent thread.
  const origin=event.origin,already=origin?.accountNumber&&messages.some(m=>m.direction==="out"&&m.actor==="local-assistant"&&m.status==="accepted"&&m.origin?.accountNumber===origin.accountNumber&&m.origin?.channel===origin.channel&&m.origin?.instance===origin.instance&&now-Date.parse(m.at)>=0&&now-Date.parse(m.at)<30*60_000&&m.text.startsWith("Entendi. "));
  if(origin?.accountNumber&&!already)reply="Entendi. "+reply;
 }
 return reply===plan.reply?plan:{...plan,reply};
}
