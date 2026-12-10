export const followupDecisions=["deferred","blocked","reviewed","open"] as const;
export type FollowupDecision=typeof followupDecisions[number];
const id=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
export function parseFollowup(input:unknown){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("Decisão inválida.");
 const x=input as Record<string,unknown>;
 if(Object.keys(x).some(k=>!["kind","sourceId","customerId","revision","requestId","decision","reviewOn","confirmed"].includes(k))||!["feedback","billing"].includes(String(x.kind))||!id(x.sourceId)||!id(x.customerId)||typeof x.revision!=="number"||!Number.isInteger(x.revision)||x.revision<0||x.revision>=2147483647||typeof x.requestId!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x.requestId)||!followupDecisions.includes(x.decision as FollowupDecision)||x.confirmed!==true)throw Error("Confirme a decisão de acompanhamento.");
 if(x.decision==="deferred"){
  if(typeof x.reviewOn!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x.reviewOn)||!Number.isFinite(Date.parse(x.reviewOn))||new Date(x.reviewOn).toISOString().slice(0,10)!==x.reviewOn)throw Error("Informe uma data de revisão válida.");
 }else if(x.reviewOn!==null)throw Error("Data somente para adiamento.");
 return {kind:x.kind as "feedback"|"billing",sourceId:x.sourceId,customerId:x.customerId,revision:x.revision,requestId:x.requestId,decision:x.decision as FollowupDecision,reviewOn:x.reviewOn as string|null};
}
