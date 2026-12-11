import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {primaryAutomationCompany} from "@/lib/automation-production";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {scanMarketingAudience} from "@/lib/chatdesk-campaign-audience";
import {databaseFetch} from "@/lib/supabase-rest";
import {commitJsonState} from "@/lib/state-commit";
import {processDueCampaignChecks} from "@/lib/chatdesk-campaign-check-worker";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=120;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const secret=process.env.CRON_SECRET;
 const a=Buffer.from(request.headers.get("authorization")||""),b=Buffer.from("Bearer "+(secret||""));
 if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return reply({error:"Não autorizado."},401);
 if(process.env.PROAR_CAMPAIGN_CHECK_AUTOMATION_ENABLED!=="true")return reply({enabled:false});
 const companyId=primaryAutomationCompany();
 try{
  const summary=await processDueCampaignChecks(companyId,{
   now:Date.now,
   read:async()=> (await readCampaignState(companyId)).state,
   scan:segment=>scanMarketingAudience(companyId,segment),
   commit:async(previous,next)=>{
    const row=await readCampaignState(companyId);
    if(!row.previous||row.state.revision!==previous.revision)return "conflict";
    const result=await commitJsonState(databaseFetch,row.db.url,row.headers,row.id,row.previous,next);
    return result.ok?"saved":result.conflict?"conflict":"error";
   }
  });
  return reply({enabled:true,...summary},summary.errors?503:200);
 }catch{return reply({error:"Falha ao conferir campanhas."},503);}
}
