export const feedbackChannels=["whatsapp","phone","email","in_person"] as const;
export type FeedbackChannel=typeof feedbackChannels[number];
const identifier=(v:unknown):v is string=>typeof v==="string"&&v.length>=1&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
export function parseFeedback(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Registro inválido.");
 const v=input as Record<string,unknown>;
 if(Object.keys(v).some(k=>!["orderId","customerId","requestId","score","channel","confirmed"].includes(k))||!identifier(v.orderId)||!identifier(v.customerId)||typeof v.requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v.requestId)||typeof v.score!=="number"||!Number.isInteger(v.score)||v.score<1||v.score>5||!feedbackChannels.includes(v.channel as FeedbackChannel)||v.confirmed!==true)throw Error("Confirme a resposta efetivamente recebida, a nota e o canal.");
 return {orderId:v.orderId,customerId:v.customerId,requestId:v.requestId,score:v.score,channel:v.channel as FeedbackChannel};
}
export function billingReviewDraft(id:string,dueDate:string,balance:number){
 if(!identifier(id)||!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)||!Number.isFinite(balance)||balance<=0||balance>1e12)throw Error("Título inválido.");
 const value=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(balance);
 return "Olá! Gostaríamos de conferir com você a situação do título "+id+", com vencimento em "+dueDate.split("-").reverse().join("/")+" e saldo registrado de "+value+". Caso já tenha realizado o pagamento ou identifique alguma divergência, por favor, nos informe para conferência. Obrigado.";
}
