import {chatDb,chatPrefix} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import type {BroadcastSegment} from "@/lib/chatdesk-broadcast-draft";
import {scanBroadcastAudiencePages} from "@/lib/chatdesk-campaign-pagination";
const PAGE_SIZE=100,MAX_PAGES=10;

export async function scanMarketingAudience(companyId:string,segment:BroadcastSegment){
  const checkedAt=new Date();
  await assertActiveWhatsAppCompany(companyId);
  const db=await chatDb(companyId);
  const prefix=chatPrefix(companyId);
  return scanBroadcastAudiencePages({companyId,prefix,segment,checkedAt,pageSize:PAGE_SIZE,maxPages:MAX_PAGES,readPage:async (after,limit)=>{
    const params=new URLSearchParams({select:"id,payload",order:"id.asc",limit:String(limit),id:`like.${prefix}*`});
    if(after)params.append("id",`gt.${after}`);
    const response=await databaseFetch(`${db.url}/rest/v1/proar_state?${params}`,{headers:tenantHeaders(db.key),cache:"no-store"});
    if(!response.ok)throw new Error("Fila indisponível.");
    return response.json();
  }});
}
