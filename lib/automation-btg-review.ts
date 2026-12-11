export type BtgReviewCharge={status:string;titleId?:string|null;endToEnd?:string|null;lastWebhook?:string|null;pollFailures?:number|null;pollResult?:string|null};
export type BtgReviewKind="review"|"pending"|"confirmed"|"linked";
export const btgReviewLabels:Record<BtgReviewKind,string>={review:"Requer conferência",pending:"Aguardando confirmação",confirmed:"Confirmado no sandbox, sem título",linked:"Candidato à simulação de baixa"};
/** Classificação consultiva. Um aviso webhook nunca equivale a pagamento confirmado. */
export function classifyBtgReview(c:BtgReviewCharge):BtgReviewKind{
 if(c.status==="paid"){
  if(typeof c.endToEnd!=="string"||!/^[A-Za-z0-9_-]{8,100}$/.test(c.endToEnd))return "review";
  return c.titleId?"linked":"confirmed";
 }
 if(c.status==="active"||c.status==="creating"){
  if(c.lastWebhook==="instant-collection.paid"||c.lastWebhook==="instant-collection.unlinked"||c.pollResult==="error"||(c.pollFailures??0)>0)return "review";
  return "pending";
 }
 return "review";
}
export function summarizeBtgReview(charges:readonly BtgReviewCharge[]){
 const totals:Record<BtgReviewKind,number>={review:0,pending:0,confirmed:0,linked:0};
 for(const c of charges)totals[classifyBtgReview(c)]++;
 return totals;
}
