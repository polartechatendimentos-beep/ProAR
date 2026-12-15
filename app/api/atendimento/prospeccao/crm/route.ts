import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {readProspectState} from "@/lib/chatdesk-prospect-store";
import {crmProspectPage,reviewedCrmPhone} from "@/lib/chatdesk-prospect-crm";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 const params=request.nextUrl.searchParams;
 try{
  const {state}=await readProspectState(access.companyId);
  if(params.get("action")==="conversation"){
   const phone=reviewedCrmPhone(state,params.get("planId")||"",params.get("leadId")||"");
   if(!phone)return reply({error:"Oportunidade não qualificada, bloqueada ou sem telefone revisado."},409);
   const chat=await readChat(access.companyId,phone);
   if(!chat||!canReadChat(access.actor,chat))return reply({error:"Não há atendimento existente para este telefone. Nenhum cadastro criado."},404);
   if(chat.optOut||chat.marketingConsent?.status==="revoked")return reply({error:"Contato com recusa registrada. Não abra para prospecção."},409);
   return reply({phone,name:chat.name,matched:true});
  }
  const offset=Number(params.get("offset")||0),query=params.get("q")||"",filter=params.get("filter")||"todos";
  if(!Number.isSafeInteger(offset)||offset<0||offset>10000||query.length>120||!["todos","bloqueados","duplicados","qualificados"].includes(filter))return reply({error:"Filtro inválido."},400);
  return reply(crmProspectPage(state,query,offset,filter));
 }catch{return reply({error:"Não foi possível consultar as oportunidades da empresa."},503);}
}
