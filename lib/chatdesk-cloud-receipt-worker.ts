import {timingSafeEqual} from "node:crypto";
import {marketingContactKey} from "./chatdesk-marketing-contact-key.ts";
import type {CloudReceipt} from "./chatdesk-cloud-marketing";
import type {MarketingLedger} from "./chatdesk-marketing-ledger";
import {reconcileCloudReceipt} from "./chatdesk-marketing-dispatch.ts";
export function verifyWebhookChallenge(query:URLSearchParams,token:string){
 const value=query.get("hub.verify_token")||"",challenge=query.get("hub.challenge")||"";
 if(!token||query.get("hub.mode")!=="subscribe"||!challenge||challenge.length>200||value.length>512)return null;
 const a=Buffer.from(value),b=Buffer.from(token);
 return a.length===b.length&&timingSafeEqual(a,b)?challenge:null;
}
export type ReceiptDeps={read:(phone:string)=>Promise<MarketingLedger|null>;commit:(phone:string,previous:MarketingLedger,next:MarketingLedger)=>Promise<"saved"|"conflict"|"error">;now:()=>string};
/** Only existing attempts are reconciled. Never create contacts, histories or outbound jobs from a webhook. */
export async function applyMarketingReceipts(companyId:string,receipts:CloudReceipt[],deps:ReceiptDeps){
 const result={updated:0,ignored:0,retry:false};
 for(const receipt of receipts){
  let settled=false;
  for(let attempt=0;attempt<2;attempt++){
   const ledger=await deps.read(receipt.phone);
   if(!ledger){result.ignored++;settled=true;break;}
   if(ledger.companyId!==companyId||ledger.contactKey!==marketingContactKey(companyId,receipt.phone))throw Error("Invalid tenant or contact.");
   const next=reconcileCloudReceipt(ledger,receipt,deps.now());
   if(!next){result.ignored++;settled=true;break;}
   const status=await deps.commit(receipt.phone,ledger,next);
   if(status==="saved"){result.updated++;settled=true;break;}
   if(status==="error")break;
  }
  if(!settled)result.retry=true;
 }
 return result;
}
