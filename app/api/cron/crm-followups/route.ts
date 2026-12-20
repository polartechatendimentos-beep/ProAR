import { NextRequest,NextResponse } from "next/server";
import { databaseFetch,supabaseRest } from "../../../../lib/supabase-rest";
import { resolveTenantDb,tenantHeaders } from "../../../../lib/tenant-rest";
import { changeChat,listFullVisibleChats } from "../../../../lib/chatdesk-store";
import { nextQuoteFollowUp,appendQuoteFollowUp } from "../../../../lib/chatdesk-quote-followup";
import { chatSectors,type ChatActor,type ChatConversation } from "../../../../lib/chatdesk-local";

export const runtime="nodejs";
export const maxDuration=120;
const MAX_RUN_MS=90_000;
const PAGE_SIZE=100;
type State=Parameters<typeof nextQuoteFollowUp>[0]&{_companyId?:string};
type Company={id:string;trade_name?:string;legal_name?:string};
function unauthorized(request:NextRequest){
 const secret=process.env.CRON_SECRET||"";
 return !secret||request.headers.get("authorization")!==`Bearer ${secret}`;
}
async function readOperationalState(companyId:string){
 const db=await resolveTenantDb(companyId);
 if(!db.url||!db.key)throw new Error("Base operacional indisponível.");
 const id=db.dedicated?"main":companyId;
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!response.ok)throw new Error("Não foi possível consultar a base operacional.");
 const rows=await response.json() as {payload?:State}[];
 const state=rows[0]?.payload;
 if(state?._companyId&&state._companyId!==companyId)throw new Error("Base de outra empresa recusada.");
 if(!state||!Array.isArray(state.serviceOrders)||!Array.isArray(state.customers)||!state.moduleRecords)throw new Error("Base operacional ainda não está pronta.");
 return state;
}
export async function GET(request:NextRequest){
 if(unauthorized(request))return NextResponse.json({error:"Cron não autorizado."},{status:401});
 const started=Date.now(),now=new Date();
 const summary={companies:0,chatsScanned:0,tasksCreated:0,alreadyPresent:0,skippedPending:0,errors:0,deferred:false};
 try{
  for(let companyOffset=0;;companyOffset+=100){
   const response=await supabaseRest(`proar_companies?select=id,trade_name,legal_name&status=eq.active&order=id.asc&limit=100&offset=${companyOffset}`);
   if(!response.ok)throw new Error("Não foi possível consultar as empresas ativas.");
   const companies=await response.json() as Company[];
   if(!companies.length)break;
   for(const company of companies){
    if(Date.now()-started>MAX_RUN_MS){summary.deferred=true;return NextResponse.json(summary);}
    summary.companies++;
    let state:State;
    try{state=await readOperationalState(company.id);}catch{summary.errors++;continue;}
    const actor:ChatActor={username:"system-cron",displayName:"Automação ProAR",role:"Administrador",sectors:[...chatSectors],writeSectors:[...chatSectors],canWrite:true,admin:true};
    for(let offset=0;;){
     if(Date.now()-started>MAX_RUN_MS){summary.deferred=true;return NextResponse.json(summary);}
     const page=await listFullVisibleChats(company.id,actor,offset,PAGE_SIZE);
     for(const chat of page.items as ChatConversation[]){
      summary.chatsScanned++;
      if(chat.followUpTask?.status==="Pendente"){summary.skippedPending++;continue;}
      const overdue=nextQuoteFollowUp(state,chat,now);
      if(!overdue)continue;
      if(summary.tasksCreated>=500){summary.deferred=true;return NextResponse.json(summary);}
      try{
       const latestState=await readOperationalState(company.id);
       const changed=await changeChat(company.id,chat.phone,previous=>appendQuoteFollowUp(latestState,previous,overdue,company.id,chat.phone,now));
       if(changed.changed)summary.tasksCreated++;
       else summary.alreadyPresent++;
      }catch{summary.errors++;}
     }
     if(!page.hasMore||page.nextOffset===undefined)break;
     offset=page.nextOffset;
    }
   }
   if(companies.length<100)break;
  }
  return NextResponse.json({...summary,completedAt:new Date().toISOString()});
 }catch(error){
  return NextResponse.json({error:error instanceof Error?error.message:"Falha na geração das tarefas de retorno.",...summary},{status:502});
 }
}
