import {createHash} from "node:crypto";
import {chatDb,readChat} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {normalizeWhatsAppPhone} from "@/lib/chatdesk-phone";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {broadcastAudiencePreview} from "@/lib/chatdesk-broadcast-draft";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {validateMarketingLedger,ledgerContactDecision,reserveMarketingAttempt,LedgerError,type MarketingLedger} from "@/lib/chatdesk-marketing-ledger";
import type {Campaign} from "@/lib/chatdesk-campaign-library";
export const marketingContactKey=(companyId:string,phone:string)=>createHash("sha256").update(JSON.stringify([companyId,normalizeWhatsAppPhone(phone)])).digest("hex");
const recordId=(key:string)=>"chatdesk-marketing-ledger:"+key;
export async function readMarketingLedger(companyId:string,phone:string){
 await assertActiveWhatsAppCompany(companyId);
 const contactKey=marketingContactKey(companyId,phone),id=recordId(contactKey),db=await chatDb(companyId),headers=tenantHeaders(db.key);
 const response=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers,cache:"no-store"});
 if(!response.ok)throw new LedgerError("history_unavailable");
 const rows=await response.json();
 if(!Array.isArray(rows)||rows.length>1)throw new LedgerError("history_unavailable");
 const previous=rows.length?validateMarketingLedger(rows[0]?.payload,companyId,contactKey):null;
 return {db,headers,id,contactKey,previous};
}
/** Internal CAS only. Never expose as an arbitrary browser write. */
export async function commitMarketingLedger(companyId:string,phone:string,expectedRevision:number,next:MarketingLedger){
 const row=await readMarketingLedger(companyId,phone);
 if((row.previous?.revision??0)!==expectedRevision)return "conflict" as const;
 if(next.revision!==expectedRevision+1)throw new LedgerError("invalid_revision");
 validateMarketingLedger(next,companyId,row.contactKey);
 const result=await commitJsonState(databaseFetch,row.db.url,row.headers,row.id,row.previous,next);
 return result.ok?"saved" as const:result.conflict?"conflict" as const:"error" as const;
}
export async function inspectMarketingContact(companyId:string,phone:string,campaign:Campaign,now:number){
 const number=normalizeWhatsAppPhone(phone);
 const chat=await readChat(companyId,number);
 if(!chat)throw new LedgerError("contact_not_found");
 const row=await readMarketingLedger(companyId,number);
 const consent=broadcastAudiencePreview(companyId,[chat],now,true,campaign.segment).eligible===1;
 const candidate={companyId,contactKey:row.contactKey,consent,optOut:chat.optOut!==false};
 return {row,candidate,decision:ledgerContactDecision(row.previous,campaign,candidate,now)};
}
/** Future worker entry point; only claims a reservation, never dispatches. Campaign and consent must be rechecked before a real provider call. */
export async function claimMarketingAttempt(companyId:string,phone:string,campaignId:string,attemptId:string){
 const {state}=await readCampaignState(companyId);
 const campaign=state.campaigns.find(c=>c.id===campaignId);
 if(!campaign)throw new LedgerError("campaign_not_ready");
 const {row,candidate}=await inspectMarketingContact(companyId,phone,campaign,Date.now());
 if(!row.previous)throw new LedgerError("history_unavailable");
 const next=reserveMarketingAttempt(row.previous,campaign,candidate,attemptId,new Date().toISOString());
 const result=await commitMarketingLedger(companyId,phone,row.previous.revision,next);
 if(result!=="saved")throw new LedgerError(result);
 return {status:"reserved" as const,id:attemptId};
}
