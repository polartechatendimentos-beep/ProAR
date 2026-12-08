export const replyModes=["responder","completar","melhorar","cordial","direto"] as const;
export type ReplyMode=typeof replyModes[number];
export const isReplyMode=(value:unknown):value is ReplyMode=>replyModes.some(mode=>mode===value);

const greeting=/^(?:ol[aá]+|oi+|bo[mn]\s+dia+|boa\s+tarde+|boa\s+noite+)[\s!?.]*$/iu;
function titleCase(value:string){return value.replace(/^\p{Ll}/u,initial=>initial.toLocaleUpperCase("pt-BR"));}
function greet(value:string){
 if(!greeting.test(value))return "";
 if(/^bo[mn]/i.test(value))return "Bom dia";
 if(/^boa\s+tarde/i.test(value))return "Boa tarde";
 if(/^boa\s+noite/i.test(value))return "Boa noite";
 return /^oi/i.test(value)?"Oi":"Olá";
}
export function localChatReply(draft:string,mode:ReplyMode,lastInbound=""){
 const body=draft.trim().slice(0,1500);
 const hello=greet(body||lastInbound.trim())||"Olá";
 if(!body||greet(body)){
  if(mode==="melhorar")return hello+"!";
  if(mode==="cordial")return hello+"! Tudo bem? Como posso ajudar?";
  if(mode==="direto")return hello+"! Como posso ajudar?";
  return hello+"! Como posso te ajudar hoje?";
 }
 // Correções de forma: não completar endereços, preços, diagnósticos ou promessas.
 const lines=body.split(/\r?\n/).map(line=>line.trim().replace(/[ \t]{2,}/g," "));
 const text=titleCase(lines.join("\n"));
 if(mode==="cordial"&&!/^(?:ol[aá]|oi|bom dia|boa tarde|boa noite)\b/i.test(text)&&text.length<=1495)return "Olá! "+text;
 return text;
}
