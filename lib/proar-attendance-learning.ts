import type {ChatConversation,ChatMessage} from "./chatdesk-local.ts";
export const learningTopics=["Serviços","Região","Expediente","Como solicitar"] as const;
export type LearningTopic=typeof learningTopics[number];
export type FaqReview={version:number;reviewedAt:string;reviewedBy:string;fingerprint:string};
export type LearnedFaq={id:string;topic:LearningTopic;question:string;answer:string;enabled:boolean;review?:FaqReview;reviewRequested?:boolean};
/** Deterministic content identifier for change detection, not an auth token. */
export function faqFingerprint(row:Pick<LearnedFaq,"id"|"topic"|"question"|"answer">){let h=2166136261;for(const char of JSON.stringify([row.id,row.topic,row.question,row.answer])){h^=char.charCodeAt(0);h=Math.imul(h,16777619);}return (h>>>0).toString(16).padStart(8,"0");}
export function faqReviewFresh(row:LearnedFaq,now=Date.now()){const r=row.review,at=Date.parse(r?.reviewedAt||"");return Boolean(r&&Number.isSafeInteger(r.version)&&r.version>0&&r.reviewedBy&&r.fingerprint===faqFingerprint(row)&&Number.isFinite(at)&&at<=now&&now-at<=90*86400000);}

export const learningQuestion=(value:string)=>value.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase().replace(/[!?.,;:]+$/g,"").replace(/\s+/g," ").trim();
const sensitive=/\b(?:cpf|cnpj|rg|cep|senha|token|chave pix|boleto|cartao|conta bancaria|processo judicial|prontuario|endereco|rua|avenida|telefone|whatsapp|e-mail|email)\b|@|https?:|www\.|(?:\d[\s().-]*){7,}/i;
const risky=/\b(?:preco|valor|quanto|desconto|parcelas?|pagamento|garantia|diagnostico|codigo de erro|falha|vazament[oa]|capacitor|compressor|sensor|recarregar|recarga|solda|disjuntor|garantimos|prometemos|confirmad[oa]|reservad[oa]|agendad[oa]|protocolo|ordem de servico|medicamento|paciente)\b|r\$|\b\d+\s*reais\b/i;
const allowedQuestion:Record<LearningTopic,RegExp>={
 "Serviços":/^(?:(?:voces|a empresa|a polartech) (?:fazem|faz|realizam|realiza|oferecem|oferece|trabalham com|trabalha com|atendem|atende)|quais (?:sao )?(?:os )?servicos|que servicos)\b/,
 "Região":/^(?:(?:voces|a empresa|a polartech) (?:atendem|atende|atuam|atua) (?:em|na|no)|(?:onde|em quais cidades|quais cidades) (?:voces|a empresa|a polartech)?\s*(?:atendem|atende|atuam|atua)|qual (?:e )?a area de atendimento)\b/,
 "Expediente":/^(?:qual (?:e )?o horario (?:de atendimento|de funcionamento|comercial)|(?:que horas|quando) (?:voces|a empresa|a polartech) (?:abrem|abre|fecham|fecha)|voces atendem (?:aos sabados|aos domingos|nos feriados))\b/,
 "Como solicitar":/^(?:como (?:solicitar|pedir|solicito|peco|funciona) (?:uma? )?(?:visita|atendimento|manutencao|instalacao|higienizacao|orcamento)|como falar com a equipe)\b/,
};
function clean(value:unknown,max:number){
 if(typeof value!=="string")throw Error("Revise a pergunta e a resposta.");
 const v=value.trim();
 if(v.length<5||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||sensitive.test(learningQuestion(v))||risky.test(learningQuestion(v)))throw Error("Use apenas informação geral da empresa, sem dados pessoais, valores, promessas ou diagnósticos.");
 return v;
}
export function validateLearnedFaqs(value:unknown):LearnedFaq[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>50)throw Error("A base aceita até 50 respostas revisadas.");
 const ids=new Set<string>(),questions=new Set<string>();
 return value.map(raw=>{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Resposta de aprendizado inválida.");
  const v=raw as Record<string,unknown>,topic=v.topic as LearningTopic;
  if(typeof v.id!=="string"||!/^[a-zA-Z0-9-]{1,80}$/.test(v.id)||ids.has(v.id)||!learningTopics.includes(topic)||typeof v.enabled!=="boolean")throw Error("Identificação ou categoria de aprendizado inválida.");
  const question=clean(v.question,140),answer=clean(v.answer,400),normalized=learningQuestion(question);
  if(!allowedQuestion[topic].test(normalized)||questions.has(normalized))throw Error("Cadastre uma pergunta geral inédita da categoria escolhida.");
  ids.add(v.id);questions.add(normalized);
  // Explicitly drop all extra source metadata and raw message fields.
  const review=v.review as FaqReview|undefined;
  const metadata=review&&Number.isSafeInteger(review.version)&&review.version>0&&typeof review.reviewedAt==="string"&&Number.isFinite(Date.parse(review.reviewedAt))&&typeof review.reviewedBy==="string"&&review.reviewedBy.length<=100&&/^[a-f0-9]{8}$/.test(review.fingerprint)?{version:review.version,reviewedAt:review.reviewedAt,reviewedBy:review.reviewedBy,fingerprint:review.fingerprint}:undefined;
  return {id:v.id,topic,question,answer,enabled:v.enabled,...(metadata?{review:metadata}:{})};
 });
}
export function learnedFaqReply(rows:readonly LearnedFaq[]|undefined,text:string,requireReview=false,now=Date.now()){
 const normalized=learningQuestion(text);
 if(!normalized||sensitive.test(normalized)||risky.test(normalized))return null;
 const match=rows?.filter(row=>row.enabled&&learningQuestion(row.question)===normalized);
 if(match?.length!==1||requireReview&&!faqReviewFresh(match[0],now))return null;
 // Revalidate before use as a plain-text answer, never as instructions or tools.
 try{const [row]=validateLearnedFaqs(match);return {key:"aprendizado:"+row.id+(requireReview&&row.review?":v"+row.review.version:""),reply:row.answer};}catch{return null;}
}
function matchingOrigin(m:ChatMessage,account:string,instance:string,channel:string){
 return !m.hiddenLocally&&!m.editedAt&&!m.mediaKind&&m.origin?.channel===channel&&m.origin.accountNumber===account&&m.origin.instance===instance;
}
/** Only a review aid inside an already-open, resolved conversation. No automatic
 * export, storage, training, or reuse of the customer's message. */
export function reviewableLearningExamples(chat:ChatConversation,account:string){
 if(chat.stage!=="Concluído"||chat.optOut||!account)return [];
 const channel=chat.channelId??"principal";
 const messages=chat.messages.filter(m=>m.direction==="in"||m.direction==="out"),last=messages.at(-1),instance=last?.origin?.instance;
 if(!last||!instance||last.origin?.accountNumber!==account)return [];
 const result:{id:string;question:string;answer:string;at:string}[]=[];
 for(let i=messages.length-1;i>0&&result.length<3;i--){
  const answer=messages[i],question=messages[i-1];
  if(answer.direction!=="out"||question.direction!=="in"||!answer.actor||/assistente|assistant|bot|automacao|automático|proar ia/i.test(answer.actor)||answer.assistantReplyKey||answer.status!=="accepted"||!answer.providerMessageId||answer.deliveryStatus==="failed"||!matchingOrigin(answer,account,instance,channel)||!matchingOrigin(question,account,instance,channel))continue;
  if(answer.replyToId&&answer.replyToId!==question.id&&answer.replyToId!==question.providerMessageId)continue;
  const delay=Date.parse(answer.at)-Date.parse(question.at);
  if(!Number.isFinite(delay)||delay<0||delay>24*60*60_000||!question.text.trim()||!answer.text.trim())continue;
  result.push({id:answer.id,question:question.text.slice(0,500),answer:answer.text.slice(0,500),at:answer.at});
 }
 return result;
}
