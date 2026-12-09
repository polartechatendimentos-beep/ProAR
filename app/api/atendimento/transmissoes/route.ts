import { NextRequest, NextResponse } from "next/server";
import { chatAccess, chatDb, chatPrefix } from "@/lib/chatdesk-store";
import { sessionFromRequest } from "@/lib/permissions";
import { assertActiveWhatsAppCompany } from "@/lib/evolution-tenant";
import { databaseFetch } from "@/lib/supabase-rest";
import { tenantHeaders } from "@/lib/tenant-rest";
import { broadcastAudiencePreview, parseBroadcastSegment, type BroadcastSegment, type BroadcastAudienceRecord } from "@/lib/chatdesk-broadcast-draft";

export const runtime = "nodejs";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const PAGE_SIZE=100;
const MAX_PAGES=10;

export async function GET(request:NextRequest) {
  const access=chatAccess(request);
  if(!access?.actor.admin)return sessionFromRequest(request)
    ? reply({error:"Somente administradores da empresa podem simular o público."},403)
    : reply({error:"Entre no ProAR para consultar o público."},401);
  let segment:BroadcastSegment;
  try {segment=parseBroadcastSegment(request.nextUrl.searchParams.get("sector"),request.nextUrl.searchParams.get("stage"));}catch{return reply({error:"Segmento inválido."},400);}
  try {
    const checkedAt=new Date();
    await assertActiveWhatsAppCompany(access.companyId);
    const db=await chatDb(access.companyId);
    const prefix=chatPrefix(access.companyId);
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
        if(!/^[1-9]\d{9,14}$/.test(phoneKey) || row.id<=after || row.payload?.companyId!==access.companyId ||
          typeof row.payload.phone!=="string" || row.payload.phone.replace(/\D/g,"")!==phoneKey)throw new Error("Fila inconsistente.");
        const {companyId,phone,optOut,marketingConsent,sector,stage}=row.payload;
        audience.push({companyId,phone,optOut,marketingConsent,sector,stage});
        after=row.id;
      }
      if(rows.length<=PAGE_SIZE)return reply({...broadcastAudiencePreview(access.companyId,audience,checkedAt.getTime(),true,segment),checkedAt:checkedAt.toISOString()});
    }
    return reply({eligible:null,complete:false});
  } catch {
    return reply({error:"Não foi possível conferir os consentimentos agora. Nenhum público foi calculado."},503);
  }
}
