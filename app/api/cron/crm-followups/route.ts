import { NextRequest,NextResponse } from "next/server";
import { databaseFetch,supabaseRest } from "../../../../lib/supabase-rest";
import { resolveTenantDb,tenantHeaders } from "../../../../lib/tenant-rest";
import { changeChat,listFullVisibleChats } from "../../../../lib/chatdesk-store";
import {reviewCompanyWaitlist} from "../../../../lib/proar-agenda-waitlist-store";
import {crmFollowUp} from "../../../../lib/proar-crm-evidence";
import {prepareQuoteReviewTask,quoteReviewAlreadyRecorded} from "../../../../lib/proar-crm-review-task";
import { crmItemsForChat } from "../../../../lib/chatdesk-crm";
import { chatSectors,type ChatActor,type ChatConversation } from "../../../../lib/chatdesk-local";

export const runtime="nodejs";
export const maxDuration=120;
const MAX_RUN_MS=90_000;
const PAGE_SIZE=100;
type State=Parameters<typeof crmItemsForChat>[0]&{_companyId?:string};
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
 const summary={companies:0,chatsScanned:0,tasksCreated:0,alreadyPresent:0,skippedPending:0,waitlistChecks:0,errors:0,deferred:false};
 try{
  for(let companyOffset=0;;companyOffset+=100){
   const response=await supabaseRest(`proar_companies?select=id,trade_name,legal_name&status=eq.active&order=id.asc&limit=100&offset=${companyOffset}`);
   if(!response.ok)throw new Error("Não foi possível consultar as empresas ativas.");
   const companies=await response.json() as Company[];
   if(!companies.length)break;
   for(const company of companies){
    if(Date.now()-started>MAX_RUN_MS){summary.deferred=true;return NextResponse.json(summary);}
    summary.companies++;
    if(process.env.PROAR_WAITLIST_REVIEW_ENABLED==="true"&&Date.now()-started<60000)try{summary.waitlistChecks+=await reviewCompanyWaitlist(company.id,now,Math.min(started+75000,Date.now()+45000));}catch{summary.errors++;}
    let state:State;
    try{state=await readOperationalState(company.id);}catch{summary.errors++;continue;}
    const actor:ChatActor={username:"system-cron",displayName:"Automação ProAR",role:"Administrador",sectors:[...chatSectors],writeSectors:[...chatSectors],canWrite:true,admin:true};
    for(let offset=0;;){
     if(Date.now()-started>MAX_RUN_MS){summary.deferred=true;return NextResponse.json(summary);}
     const page=await listFullVisibleChats(company.id,actor,offset,PAGE_SIZE);
     for(const chat of page.items as ChatConversation[]){
      summary.chatsScanned++;
      const overdue=crmItemsForChat(state,chat,{draft:false,convert:false,source:false},now).find(item=>item.followUpOverdue&&item.budgetId);
      if(!overdue)continue;
      if(overdue.followUpHours&&quoteReviewAlreadyRecorded(chat,overdue.key,overdue.followUpHours)){summary.alreadyPresent++;continue;}
      if(chat.followUpTask?.status==="Pendente"){summary.skippedPending++;continue;}
      if(summary.tasksCreated>=500){summary.deferred=true;return NextResponse.json(summary);}
      try{
       const latestState=await readOperationalState(company.id);
       const changed=await changeChat(company.id,chat.phone,previous=>{
        if(!previous||previous.optOut)return null;
        const latestNow=new Date();
        const item=crmItemsForChat(latestState,previous,{draft:false,convert:false,source:false},latestNow).find(item=>item.key===overdue.key&&item.followUpOverdue&&item.budgetId===overdue.budgetId&&item.followUpHours===overdue.followUpHours);
        if(!item||!item.budgetId)return null;
        const quotes=(latestState.moduleRecords["Orçamentos"]??[]).filter(q=>q.id===item.budgetId);
        const candidate=quotes.length===1?crmFollowUp(previous,quotes[0],latestNow):null;
        if(!candidate||candidate.hours!==item.followUpHours)return null;
        return prepareQuoteReviewTask(previous,item.key,item.budgetId,candidate,latestNow);
       });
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
