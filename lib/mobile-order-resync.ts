import {orderSubmissionConfirmed,orderSubmissionFailure,type PendingOrderSubmission} from "./mobile-order-submission.ts";
import type {OrderDraft} from "./mobile-order-drafts";

/**
 * V80 — reenvio automático das OS preservadas no aparelho quando a conexão volta.
 * Reaproveita o mesmo comando gravado (mesmo requestId), então o servidor devolve o
 * recibo idempotente se a gravação anterior já tiver ocorrido. Nada novo é criado:
 * só envios já preparados pelo técnico são repetidos.
 */
export const maxAutomaticOrderAttempts=8;
export const orderRetryDelay=(attempts:number)=>Math.min(300000,5000*2**Math.min(Math.max(attempts,0),6));

/** GPS-bound actions that never left the device need a fresh position, so they stay with the open OS screen. */
export function needsFreshPosition(pending:PendingOrderSubmission,requiresJourney:boolean){
  return requiresJourney&&!pending.sentAt&&(pending.command.action==="start"||pending.command.action==="finish");
}
export function automaticRetryDue(pending:PendingOrderSubmission|undefined,now:number,requiresJourney:boolean){
  if(!pending||pending.blocked||needsFreshPosition(pending,requiresJourney))return false;
  const attempts=pending.attempts||0;
  if(attempts>=maxAutomaticOrderAttempts)return false;
  return now>=(pending.lastAttemptAt||0)+(attempts?orderRetryDelay(attempts):0);
}

export type ResyncDeps={
  list:()=>Promise<OrderDraft[]>;
  save:(orderId:string,draft:OrderDraft)=>Promise<void>;
  clear:(orderId:string)=>Promise<void>;
  post:(command:PendingOrderSubmission["command"])=>Promise<{ok:boolean;status:number;body:Record<string,unknown>|null}>;
  now:()=>number;
  online:()=>boolean;
};
export type ResyncResult={confirmed:string[];failed:string[];blocked:string[];skipped:string[]};

export async function resendPendingOrders(deps:ResyncDeps,options:{requiresJourney:boolean;excludeOrderId?:string}):Promise<ResyncResult>{
  const result:ResyncResult={confirmed:[],failed:[],blocked:[],skipped:[]};
  const drafts=(await deps.list()).filter(draft=>draft.pendingSubmission);
  for(const draft of drafts){
    const pending=draft.pendingSubmission!,orderId=pending.command.orderId;
    if(orderId===options.excludeOrderId||!automaticRetryDue(pending,deps.now(),options.requiresJourney)){result.skipped.push(orderId);continue;}
    if(!deps.online())break;
    const sent={...pending,sentAt:pending.sentAt||deps.now(),error:undefined};
    await deps.save(orderId,{...draft,pendingSubmission:sent});
    let failure:PendingOrderSubmission|undefined;
    try{
      const response=await deps.post(sent.command);
      if(response.ok&&response.body&&orderSubmissionConfirmed(sent,response.body)){
        await deps.clear(orderId).catch(()=>{});
        result.confirmed.push(orderId);continue;
      }
      failure=orderSubmissionFailure(sent,String(response.body?.error||"Envio não confirmado."),response.ok?undefined:response.status,deps.now());
    }catch(error){
      failure=orderSubmissionFailure(sent,error instanceof Error?error.message:"Resposta não recebida.",undefined,deps.now());
    }
    await deps.save(orderId,{...draft,pendingSubmission:failure});
    (failure.blocked?result.blocked:result.failed).push(orderId);
    if(!failure.blocked)break; // conexão instável: espera o próximo ciclo em vez de insistir em sequência
  }
  return result;
}
