import {NextRequest,NextResponse} from "next/server";
import {chatAccess,listFullVisibleChats} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {chatQueueSummary} from "@/lib/chatdesk-local";
import {scanUnifiedChannel,unifiedInitialPages,unifiedMaxPages} from "@/lib/chatdesk-unified-scan";
import {directoryNamesForVisibleChats} from "@/lib/chatdesk-directory-name-store";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
/** Read-only, authorized slice. Never triggers the primary inbox's automatic
 * distribution/closing or polls provider history. */
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Acesso negado à fila."},403);
 const params=request.nextUrl.searchParams,selected=params.get("channel"),depth=Number(params.get("depth")||unifiedInitialPages);
 if(!selected||!["principal","2","3","4"].includes(selected)||!Number.isSafeInteger(depth)||depth<1||depth>unifiedMaxPages)return reply({error:"Canal ou extensão de consulta inválida."},400);
 try{
  const channel=selected==="principal"?undefined:additionalChannel(selected);
  await assertActiveWhatsAppCompany(access.companyId);
  const scope=channel??"principal";
  const snapshot=await scanUnifiedChannel(async offset=>{
   const page=await listFullVisibleChats(access.companyId,access.actor,offset,50,channel);
   return {companyId:access.companyId,channel:scope,...page,items:page.items.map(chatQueueSummary)};
  },access.companyId,scope,depth);
  const items=await directoryNamesForVisibleChats(access,snapshot.items);
  return reply({companyId:access.companyId,...snapshot,items});
 }catch{return reply({error:"Não foi possível consultar este número."},503);}
}
