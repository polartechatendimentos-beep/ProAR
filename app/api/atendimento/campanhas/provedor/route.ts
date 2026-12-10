import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {primaryAutomationCompany} from "@/lib/automation-production";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {verifyOfficialMarketingTemplate} from "@/lib/chatdesk-cloud-template-verification";
import type {CloudMarketingConfig} from "@/lib/chatdesk-cloud-marketing";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin||access.companyId!==primaryAutomationCompany())return reply({error:"Consulta restrita ao piloto administrativo."},403);
 const config:CloudMarketingConfig={companyId:access.companyId,phoneNumberId:process.env.PROAR_META_MARKETING_PHONE_ID||"",wabaId:process.env.PROAR_META_MARKETING_WABA_ID||"",apiVersion:process.env.PROAR_META_MARKETING_API_VERSION||"",accessToken:process.env.PROAR_META_MARKETING_ACCESS_TOKEN||"",appSecret:process.env.PROAR_META_MARKETING_APP_SECRET||""};
 const configured=!!(config.accessToken&&config.appSecret&&/^\d{5,30}$/.test(config.phoneNumberId)&&/^\d{5,30}$/.test(config.wabaId)&&/^v\d{1,2}\.\d$/.test(config.apiVersion));
 const id=request.nextUrl.searchParams.get("campaignId"),name=request.nextUrl.searchParams.get("template");
 if(!id&&!name)return reply({configured,sendEnabled:false});
 if(!configured)return reply({configured:false,sendEnabled:false,verification:"unavailable"});
 if(!id||!/^[0-9a-f-]{36}$/i.test(id)||!name||!/^[a-z0-9_]{1,512}$/.test(name))return reply({error:"Informe campanha e nome do modelo."},400);
 try{
  const {state}=await readCampaignState(access.companyId);
  const c=state.campaigns.find(x=>x.id===id&&x.status==="approved");
  if(!c)return reply({error:"Campanha aprovada não encontrada."},404);
  const verification=await verifyOfficialMarketingTemplate(config,{name,language:"pt_BR",approvedBody:c.message},c.message);
  return reply({configured:true,sendEnabled:false,verification,checkedAt:new Date().toISOString()});
 }catch{return reply({error:"Não foi possível consultar o modelo."},503);}
}
