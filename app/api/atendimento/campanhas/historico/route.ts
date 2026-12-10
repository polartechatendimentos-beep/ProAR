import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {readCampaignState} from "@/lib/chatdesk-campaign-store";
import {inspectMarketingContact} from "@/lib/chatdesk-marketing-ledger-store";
import {campaignReadiness} from "@/lib/chatdesk-marketing-preflight";
import {LedgerError} from "@/lib/chatdesk-marketing-ledger";
import {normalizeWhatsAppPhone} from "@/lib/chatdesk-phone";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access?.actor.admin)return reply({error:"Acesso administrativo necessário."},403);
 const phone=request.nextUrl.searchParams.get("phone")||"",id=request.nextUrl.searchParams.get("campaignId")||"";
 if(phone.length>32||!/^[+0-9 ()-]+$/.test(phone)||!/^[0-9a-f-]{36}$/i.test(id))return reply({error:"Informe uma campanha e um telefone válidos."},400);
 let number:string;try{number=normalizeWhatsAppPhone(phone);}catch{return reply({error:"Telefone inválido."},400);}
 try{
  const {state}=await readCampaignState(access.companyId);
  const campaign=state.campaigns.find(c=>c.id===id);if(!campaign)return reply({error:"Campanha não encontrada."},404);
  const now=Date.now(),{row,decision}=await inspectMarketingContact(access.companyId,number,campaign,now);
  return reply({decision,readiness:campaignReadiness(campaign,now),historyVerified:!!row.previous,attempts:(row.previous?.attempts||[]).slice(-20).reverse().map(a=>({campaignId:a.campaignId,at:a.at,status:a.status,updatedAt:a.updatedAt})),checkedAt:new Date(now).toISOString(),sendEnabled:false});
 }catch(e){if(e instanceof LedgerError&&e.code==="contact_not_found")return reply({error:"Contato não encontrado nesta empresa."},404);return reply({error:"Histórico indisponível. A consulta não autoriza envio."},503);}
}
