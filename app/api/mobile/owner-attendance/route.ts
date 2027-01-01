import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatSettings,listFullVisibleChats} from "@/lib/chatdesk-store";
import {ownerSummaryAllowed} from "@/lib/mobile-owner-summary";
import {hasPermission,sessionCompany} from "@/lib/permissions";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalWhatsAppChannels} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {scanUnifiedChannel} from "@/lib/chatdesk-unified-scan";
import {masterDatabaseConfig,databaseFetch} from "@/lib/supabase-rest";
import {npsCompanyPrefix} from "@/lib/service-order-nps";
import {ownerAttendanceQueue,ownerAttendanceNps} from "@/lib/mobile-owner-attendance";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow"}});
/** Aggregate only: no message, customer identity or survey comment leaves this route. */
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access||!sessionCompany(access.session).ok||!ownerSummaryAllowed(access.session,hasPermission(access.session,"financeiro.visualizar"))||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar"))return reply({error:"Indicadores restritos ao gestor com acesso autorizado."},403);
 const company=access.companyId,now=new Date(),channels=["principal",...additionalWhatsAppChannels] as const;
 try{await assertActiveWhatsAppCompany(company);}catch{return reply({error:"Empresa ou fonte de dados indisponível."},503);}
 const queue=async()=>{
  const [principal,settings]=await Promise.all([evolutionConnection(company).then(value=>({value,failed:false})).catch(()=>({value:null,failed:true})),chatSettings(company).catch(()=>null)]);
  const origins=await Promise.all(channels.map(async channel=>{
   try{
    const config=channel==="principal"?principal.value?.config:extraEvolutionConfig(company,channel);
    if(!config)return {channel,origin:null,state:channel==="principal"&&principal.failed?"unavailable" as const:"unconfigured" as const};
    const origin=await verifiedWhatsAppOrigin(config,channel);
    return {channel,origin,state:origin.accountNumber?"scanned" as const:"unavailable" as const};
   }catch{return {channel,origin:null,state:"unavailable" as const};}
  }));
  const sources=await Promise.all(origins.map(async source=>{
   if(source.state!=="scanned")return source;
   if(origins.filter(s=>s.origin?.accountNumber===source.origin?.accountNumber).length!==1)return {...source,state:"conflict" as const};
   const snapshot=await scanUnifiedChannel(async offset=>{
    const page=await listFullVisibleChats(company,access.actor,offset,50,source.channel==="principal"?undefined:source.channel);
    return {companyId:company,channel:source.channel,...page};
   },company,source.channel,2);
   return {...source,snapshot};
  }));
  return ownerAttendanceQueue(sources,company,now,settings?.serviceLevel,settings?.businessHours);
 };
 const satisfaction=async()=>{
  const {url,key}=masterDatabaseConfig();if(!url||!key)return ownerAttendanceNps(null,company,now);
  const response=await databaseFetch(url+"/rest/v1/proar_state?id=like."+encodeURIComponent(npsCompanyPrefix(company))+"*&select=id,payload&order=updated_at.desc,id.asc&limit=501",{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});
  if(!response.ok)return ownerAttendanceNps(null,company,now);
  return ownerAttendanceNps(await response.json(),company,now);
 };
 const [q,s]=await Promise.all([queue().catch(()=>ownerAttendanceQueue(channels.map(channel=>({channel,state:"unavailable"})),company,now)),satisfaction().catch(()=>ownerAttendanceNps(null,company,now))]);
 return reply({companyId:company,checkedAt:now.toISOString(),queue:q,satisfaction:s});
}
