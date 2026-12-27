import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatSettings,listFullVisibleChats} from "@/lib/chatdesk-store";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {iaResolutionEvidence} from "@/lib/proar-ia-resolution";
import {additionalWhatsAppChannels} from "@/lib/whatsapp-channel-identity";
import {autonomousAudit} from "@/lib/proar-autonomous-audit";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access?.actor.admin||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Monitor restrito à administração."},403);
 const days=request.nextUrl.searchParams.get("days")||"1";
 if(!["1","7"].includes(days))return reply({error:"Período inválido."},422);
 try{
  const settings=await chatSettings(access.companyId),first=await listFullVisibleChats(access.companyId,access.actor,0,100);
  const second=first.hasMore?await listFullVisibleChats(access.companyId,access.actor,first.nextOffset,100):null;
  const storage=await loadAutonomousState(access.companyId).catch(()=>null);
  const primary={channel:"principal" as const,items:[...first.items,...(second?.items??[])],partial:Boolean(second?.hasMore)};
  const additional=await Promise.all(additionalWhatsAppChannels.map(async channel=>{
   try{const a=await listFullVisibleChats(access.companyId,access.actor,0,100,channel),b=a.hasMore?await listFullVisibleChats(access.companyId,access.actor,a.nextOffset,100,channel):null;
    return {channel,items:[...a.items,...(b?.items??[])],partial:Boolean(b?.hasMore)};
   }catch{return {channel,items:[],partial:true};}
  }));
  const period=days==="7"?7:1,now=new Date(),state=storage?.state??null;
  return reply({...autonomousAudit(access.companyId,primary.items,primary.partial,settings,state,period,now),resolution:iaResolutionEvidence(access.companyId,[primary,...additional],state,period,now)});
 }catch{return reply({error:"Monitor indisponível. Nenhuma informação foi alterada."},503);}
}
