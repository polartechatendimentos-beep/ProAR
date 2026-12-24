import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {additionalWhatsAppChannels} from "@/lib/whatsapp-channel-identity";
export const runtime="nodejs";
export async function GET(request:NextRequest){
 const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
 const access=chatAccess(request);if(!access)return reply({error:"Acesso negado."},403);
 try{
  await assertActiveWhatsAppCompany(access.companyId);
  const principal=(await evolutionConnection(access.companyId))?.config;
  const channels=["principal",...additionalWhatsAppChannels] as const;
  const accounts=await Promise.all(channels.map(async channel=>{
   const config=channel==="principal"?principal:extraEvolutionConfig(access.companyId,channel);
   const origin=config?await verifiedWhatsAppOrigin(config,channel):undefined;
   return {channel,accountNumber:origin?.accountNumber};
  }));
  const duplicates=new Set(accounts.filter(a=>a.accountNumber&&accounts.filter(b=>b.accountNumber===a.accountNumber).length>1).map(a=>a.accountNumber));
  return reply({accounts:accounts.map(a=>({channel:a.channel,accountNumber:duplicates.has(a.accountNumber)?undefined:a.accountNumber,conflict:duplicates.has(a.accountNumber)}))});
 }catch{return reply({error:"Não foi possível confirmar os números."},503);}
}
