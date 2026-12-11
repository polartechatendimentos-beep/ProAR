import type {CloudReceipt} from "./chatdesk-cloud-marketing";
import type {MarketingLedger} from "./chatdesk-marketing-ledger";
import {transitionMarketingAttempt,LedgerError} from "./chatdesk-marketing-ledger.ts";
/** Testable orchestration. No production caller. A durable started reservation is required before I/O. */
export type DispatchDeps={
 read:()=>Promise<MarketingLedger>;
 commit:(prior:MarketingLedger,next:MarketingLedger)=>Promise<boolean>;
 authorize:()=>Promise<boolean>;
 submit:(authorize:()=>Promise<boolean>)=>Promise<{status:"blocked"|"accepted"|"unknown";providerMessageId?:string}>;
 now:()=>string;
};
export async function dispatchReservedMarketing(id:string,deps:DispatchDeps){
 const prior=await deps.read(),attempt=prior.attempts.find(a=>a.id===id);
 if(!attempt||attempt.status!=="reserved"||attempt.startedAt)return "not_available";
 if(!await deps.authorize()){
  const cancelled=transitionMarketingAttempt(prior,id,{status:"cancelled"},deps.now());
  return await deps.commit(prior,cancelled)?"blocked":"conflict";
 }
 const started=transitionMarketingAttempt(prior,id,{status:"started"},deps.now());
 if(!await deps.commit(prior,started))return "conflict";
 let result:{status:"blocked"|"accepted"|"unknown";providerMessageId?:string};
 try{result=await deps.submit(deps.authorize);}catch{result={status:"unknown"};}
 // A started attempt remains non-retryable even if authorization changed or the provider was unavailable.
 const current=await deps.read();
 if(current.companyId!==prior.companyId||current.contactKey!==prior.contactKey)return "reconcile";
 const existing=current.attempts.find(a=>a.id===id);
 if(!existing||existing.status!=="reserved"||!existing.startedAt)return "reconcile";
 try{
  const next=transitionMarketingAttempt(current,id,result.status==="accepted"?{status:"accepted",providerMessageId:result.providerMessageId}:result.status==="blocked"?{status:"failed"}:{status:"unknown"},deps.now());
  if(!await deps.commit(current,next))return "reconcile";
  return result.status;
 }catch{return "reconcile";}
}
/** Caller must pass ledger found by authenticated tenant + normalized recipient, never infer unknown IDs. */
export function reconcileCloudReceipt(ledger:MarketingLedger,receipt:CloudReceipt,at:string){
 const attempt=ledger.attempts.find(a=>a.providerMessageId===receipt.id);
 if(!attempt)return null;
 if(receipt.status==="accepted"||attempt.status===receipt.status||attempt.status==="read"||attempt.status==="delivered"&&receipt.status!=="read")return null;
 const eventAt=Date.parse(receipt.at),started=Date.parse(attempt.startedAt||""),observed=Date.parse(at);
 if(!Number.isFinite(eventAt)||!Number.isFinite(started)||!Number.isFinite(observed)||eventAt<Math.floor(started/1000)*1000||eventAt>observed+60000)return null;
 try{return transitionMarketingAttempt(ledger,attempt.id,receipt.status==="failed"?{status:"failed"}:{status:receipt.status,providerMessageId:receipt.id},at);}
 catch(e){if(e instanceof LedgerError)return null;throw e;}
}
