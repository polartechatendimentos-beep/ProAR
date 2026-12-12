import {NextRequest,NextResponse} from "next/server";
import {databaseFetch,masterDatabaseConfig} from "@/lib/supabase-rest";
import {resolveTenantDb,tenantHeaders} from "@/lib/tenant-rest";
import {loadWhatsAppConfig} from "@/lib/proar-whatsapp";
import {tenantEvolutionAutomationEnabled} from "@/lib/evolution-tenant";
import {dispatchEvolutionJob,evolutionJobId} from "@/lib/evolution-jobs";
import {serverTenderAlerts,tenderAlertRecipient,tenderAlertText} from "@/lib/procurement/server-tender-alerts";
import type {PipelineRecord} from "@/lib/tender-pipeline";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(request:NextRequest){
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Não autorizado."},{status:401});
 if(process.env.PROAR_TENDER_ALERTS_WHATSAPP_ENABLED!=="true")return NextResponse.json({enabled:false});
 const started=Date.now(),company=process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal";
 const summary={enabled:true,eligible:0,accepted:0,duplicate:0,unknown:0,blocked:0,errors:0};
 try{
  if(!await tenantEvolutionAutomationEnabled(company))return NextResponse.json({...summary,reason:"Integração Evolution desabilitada."});
  const config=await loadWhatsAppConfig(company);
  const to=tenderAlertRecipient(config.tenderTo||"",process.env.PROAR_TENDER_ALERTS_WHATSAPP_TO||"");
  if(!to)return NextResponse.json({...summary,reason:"Destinatário específico não autorizado."});
  const db=await resolveTenantDb(company),master=masterDatabaseConfig();
  if(!db.url||!db.key||!master.url||!master.key)throw new Error("Base indisponível.");
  const stateId=db.dedicated?"main":company;
  async function getRecords(){
   const response=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(stateId)+"&limit=1",{headers:tenantHeaders(db.key),cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw new Error("Acompanhamento indisponível.");
   const rows=await response.json(),state=rows[0]?.payload;
   if(!state||state._companyId!==company)throw new Error("Identidade da base não confirmada.");
   const records=state.moduleRecords?.["Acompanhamento de licitações"];
   return (Array.isArray(records)?records:[]) as PipelineRecord[];
  }
  async function getTenders(){
   const response=await databaseFetch(master.url+"/rest/v1/proar_state?select=payload&id=eq.licitacoes&limit=1",{headers:tenantHeaders(master.key),cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw new Error("Monitor indisponível.");
   const rows=await response.json();
   return Array.isArray(rows[0]?.payload?.items)?rows[0].payload.items:[];
  }
  const [records,tenders]=await Promise.all([getRecords(),getTenders()]);
  const alerts=serverTenderAlerts(tenders,records);
  summary.eligible=alerts.length;
  // Query only ids eligible in this round, not the complete WhatsApp history.
  const ids=alerts.map(a=>evolutionJobId(company,"tender-alert:"+a.key));
  const attempted=new Set<string>();
  for(let i=0;i<ids.length;i+=25){
   const response=await databaseFetch(db.url+"/rest/v1/proar_state?select=id&id=in.("+ids.slice(i,i+25).map(encodeURIComponent).join(",")+")",{headers:tenantHeaders(db.key),cache:"no-store",signal:AbortSignal.timeout(5000)});
   if(!response.ok)throw new Error("Histórico de envios indisponível.");
   for(const row of await response.json())attempted.add(row.id);
  }
  for(const alert of alerts){
   if(Date.now()-started>35000||summary.accepted+summary.unknown+summary.blocked>=3)break;
   const source="tender-alert:"+alert.key;
   if(attempted.has(evolutionJobId(company,source)))continue;
   try{
    const result=await dispatchEvolutionJob(company,source,to,tenderAlertText(alert),async()=>{
     const latestConfig=await loadWhatsAppConfig(company);
     if(tenderAlertRecipient(latestConfig.tenderTo||"",process.env.PROAR_TENDER_ALERTS_WHATSAPP_TO||"")!==to||!await tenantEvolutionAutomationEnabled(company))return false;
     const [freshRecords,freshTenders]=await Promise.all([getRecords(),getTenders()]);
     return serverTenderAlerts(freshTenders,freshRecords).some(a=>a.key===alert.key);
    });
    if(result.status==="disconnected")break;
    if(result.status==="accepted")summary.accepted++;
    else if(result.status==="duplicate")summary.duplicate++;
    else if(result.status==="unknown")summary.unknown++;
    else summary.blocked++;
   }catch{summary.errors++;break;}
  }
  return NextResponse.json(summary);
 }catch{return NextResponse.json({...summary,error:"Não foi possível processar alertas com segurança."},{status:502});}
}
