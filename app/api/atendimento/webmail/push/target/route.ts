import {NextRequest,NextResponse} from "next/server";
import {chatAccess,listFullVisibleChats} from "@/lib/chatdesk-store";
import {requiredSecret} from "@/lib/security-env";
import {resolveInboxConversationTarget} from "@/lib/chatdesk-inbox-push";
import {pushCompany,pushOperatorAllowed} from "@/lib/chatdesk-inbox-push-store";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin||access.companyId!==pushCompany()||!pushOperatorAllowed(access.actor.username))return reply({error:"Acesso não autorizado."},403);
 const target=request.nextUrl.searchParams.get("target");
 if(!target||! /^[a-f0-9]{64}$/.test(target))return reply({error:"Destino inválido."},400);
 try{
  const page=await listFullVisibleChats(access.companyId,access.actor,0,100);
  const phone=resolveInboxConversationTarget(target,access.companyId,page.items.map(chat=>chat.phone),requiredSecret("PROAR_TENANT_MASTER_KEY"));
  return phone?reply({phone}):reply({error:"Conversa não localizada nas entradas recentes. Consulte a fila do WhatsApp."},404);
 }catch{return reply({error:"Não foi possível consultar o destino."},503);}
}
