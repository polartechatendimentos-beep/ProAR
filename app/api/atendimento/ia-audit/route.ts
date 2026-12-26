import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatSettings,listFullVisibleChats} from "@/lib/chatdesk-store";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {autonomousAudit} from "@/lib/proar-autonomous-audit";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access?.actor.admin)return reply({error:"Monitor restrito à administração."},403);
 const days=request.nextUrl.searchParams.get("days")||"1";
 if(!["1","7"].includes(days))return reply({error:"Período inválido."},422);
 try{
  const settings=await chatSettings(access.companyId),first=await listFullVisibleChats(access.companyId,access.actor,0,100);
  const second=first.hasMore?await listFullVisibleChats(access.companyId,access.actor,first.nextOffset,100):null;
  const storage=await loadAutonomousState(access.companyId).catch(()=>null);
  return reply(autonomousAudit(access.companyId,[...first.items,...(second?.items??[])],Boolean(second?.hasMore),settings,storage?.state??null,days==="7"?7:1));
 }catch{return reply({error:"Monitor indisponível. Nenhuma informação foi alterada."},503);}
}
