import {createHash} from "node:crypto";
import {chatDb} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {PLAN_LIMIT,parseProspectFields,type ProspectState} from "@/lib/chatdesk-prospect-plans";
import {validateProspectBlocks} from "@/lib/chatdesk-prospect-campaign";
import {validatePipelineRecords} from "@/lib/chatdesk-prospect-pipeline";
export async function readProspectState(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const db=await chatDb(companyId),id="chatdesk-prospect-plans:"+createHash("sha256").update(companyId).digest("hex"),headers=tenantHeaders(db.key);
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers,cache:"no-store"});
 if(!response.ok)throw Error("Pesquisas indisponíveis.");
 const rows=await response.json() as {payload:ProspectState}[];
 if(!Array.isArray(rows)||rows.length>1)throw Error("Registro inconsistente.");
 const previous=rows[0]?.payload??null;
 if(previous){
  if(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||previous.revision<1||!Array.isArray(previous.plans)||previous.plans.length>PLAN_LIMIT)throw Error("Registro inconsistente.");
  if(previous.blocks!==undefined&&!validateProspectBlocks(previous.blocks))throw Error("Bloqueios inconsistentes.");
  for(const {id:planId,createdAt,updatedAt,updatedBy,...fields} of previous.plans){
   if(typeof planId!=="string"||typeof createdAt!=="string"||typeof updatedAt!=="string"||typeof updatedBy!=="string")throw Error("Registro inconsistente.");
   parseProspectFields(fields);
  }
 }
 if(previous?.pipeline!==undefined&&!validatePipelineRecords(previous.pipeline,previous))throw Error("Funil comercial inconsistente.");
 const state:ProspectState=previous??{companyId,revision:0,plans:[]};
 return {db,id,headers,previous,state};
}
