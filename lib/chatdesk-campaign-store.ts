import {createHash} from "node:crypto";
import {chatDb} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {CAMPAIGN_LIMIT,type CampaignState} from "@/lib/chatdesk-campaign-library";
const recordId=(companyId:string)=>"chatdesk-campaign-library:"+createHash("sha256").update(companyId).digest("hex");
export async function readCampaignState(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const db=await chatDb(companyId),id=recordId(companyId),headers=tenantHeaders(db.key);
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers,cache:"no-store"});
 if(!response.ok)throw Error("Biblioteca indisponível.");
 const rows=await response.json() as {payload:CampaignState}[];
 if(!Array.isArray(rows)||rows.length>1)throw Error("Biblioteca inconsistente.");
 const previous=rows[0]?.payload??null;
 if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||previous.revision<1||!Array.isArray(previous.campaigns)||previous.campaigns.length>CAMPAIGN_LIMIT))throw Error("Biblioteca inconsistente.");
 const state=previous??{companyId,revision:0,campaigns:[]};
 return {db,id,headers,previous,state};
}

