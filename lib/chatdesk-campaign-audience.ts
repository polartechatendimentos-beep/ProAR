import {chatDb,chatPrefix} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {broadcastAudiencePreview,type BroadcastSegment,type BroadcastAudienceRecord,type BroadcastAudiencePreview} from "@/lib/chatdesk-broadcast-draft";
const PAGE_SIZE=100,MAX_PAGES=10;
export async function scanMarketingAudience(companyId:string,segment:BroadcastSegment):Promise<BroadcastAudiencePreview&{checkedAt?:string}>{
    const checkedAt=new Date();
    await assertActiveWhatsAppCompany(companyId);
    const db=await chatDb(companyId);
    const prefix=chatPrefix(companyId);
    const audience:BroadcastAudienceRecord[]=[];
    let after="";
    for(let page=0;page<MAX_PAGES;page++){
      const params=new URLSearchParams({select:"id,payload",order:"id.asc",limit:String(PAGE_SIZE+1),id:`like.${prefix}*`});
      if(after)params.append("id",`gt.${after}`);
      const response=await databaseFetch(`${db.url}/rest/v1/proar_state?${params}`,{headers:tenantHeaders(db.key),cache:"no-store"});
      if(!response.ok)throw new Error("Fila indisponível.");
      const rows=await response.json() as {id:string;payload:BroadcastAudienceRecord}[];
      if(!Array.isArray(rows) || rows.length>PAGE_SIZE+1)throw new Error("Fila inconsistente.");
      for(const row of rows.slice(0,PAGE_SIZE)){
        const phoneKey=typeof row.id==="string" && row.id.startsWith(prefix)?row.id.slice(prefix.length):"";
        if(!/^[1-9]\d{9,14}$/.test(phoneKey) || row.id<=after || row.payload?.companyId!==companyId ||
          typeof row.payload.phone!=="string" || row.payload.phone.replace(/\D/g,"")!==phoneKey)throw new Error("Fila inconsistente.");
        const {companyId,phone,optOut,marketingConsent,sector,stage}=row.payload;
        audience.push({companyId,phone,optOut,marketingConsent,sector,stage});
        after=row.id;
      }
      if(rows.length<=PAGE_SIZE)return {...broadcastAudiencePreview(companyId,audience,checkedAt.getTime(),true,segment),checkedAt:checkedAt.toISOString()};
    }
    return {eligible:null,complete:false};
}
