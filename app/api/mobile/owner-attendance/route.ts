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
import {npsCompanyPrefix,npsRecordId} from "@/lib/service-order-nps";
import {ownerAttendanceQueue,ownerAttendanceNps,ownerNpsCoverage} from "@/lib/mobile-owner-attendance";
import {loadAutonomousState} from "@/lib/proar-autonomous-store";
import {validTrackingId,serviceTrackingId} from "@/lib/proar-service-tracking-proof";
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
  const {url,key}=masterDatabaseConfig();if(!url||!key)return {score:ownerAttendanceNps(null,company,now),coverage:ownerNpsCoverage(null,null,null,company,now)};
  const read=async(query:string)=>{
   const response=await databaseFetch(url+"/rest/v1/proar_state?"+query,{headers:{apikey:key,Authorization:"Bearer "+key},cache:"no-store"});
   if(!response.ok)return null;
   const data=await response.json();return Array.isArray(data)?data:null;
  };
  const answers=await read("id=like."+encodeURIComponent(npsCompanyPrefix(company))+"*&select=id,payload&order=updated_at.desc,id.asc&limit=501");
  const score=ownerAttendanceNps(answers,company,now);
  let coverage=ownerNpsCoverage(null,null,null,company,now);
  try{
   const modules=access.session.entitledModules;
   if(Array.isArray(modules)&&!modules.includes("Ordens de serviço"))return {score,coverage};
   const {state}=await loadAutonomousState(company);
   const orders=state.serviceOrders.filter(o=>o?.npsEnabled===true&&validTrackingId(o.id)&&typeof o.checkOutAt==="string"&&Number.isFinite(Date.parse(o.checkOutAt))&&new Date(o.checkOutAt).toLocaleDateString("en-CA",{timeZone:"America/Sao_Paulo"}).slice(0,7)===score.month);
   const unique=[...new Set(orders.map(o=>String(o.id)))];
   // Bounded exact-ID queries; no cross-tenant prefix scans or N+1.
   let snapshots:unknown[]|null=unique.length>500?null:[],cohortAnswers:unknown[]|null=unique.length>500?null:[];
   if(snapshots)for(let i=0;i<unique.length;i+=50){
    const batch=unique.slice(i,i+50),exact=(ids:string[])=>read("id=in.("+encodeURIComponent(ids.join(","))+")&select=id,payload&limit=51");
    const snapshotIds=batch.map(id=>serviceTrackingId(company,id)),answerIds=batch.map(id=>npsRecordId(company,id));
    const [part,replies]=await Promise.all([exact(snapshotIds),exact(answerIds)]);
    if(!part||!replies||part.length>batch.length||replies.length>batch.length||part.some(r=>!snapshotIds.includes(r?.id))||replies.some(r=>!answerIds.includes(r?.id))){snapshots=null;cohortAnswers=null;break;}
    snapshots.push(...part);cohortAnswers!.push(...replies);
   }
   coverage=ownerNpsCoverage(state,snapshots,cohortAnswers,company,now);
  }catch{/* No reliable OS denominator: keep NPS available independently. */}
  return {score,coverage};
 };
 const [q,s]=await Promise.all([queue().catch(()=>ownerAttendanceQueue(channels.map(channel=>({channel,state:"unavailable"})),company,now)),satisfaction().catch(()=>({score:ownerAttendanceNps(null,company,now),coverage:ownerNpsCoverage(null,null,null,company,now)}))]);
 return reply({companyId:company,checkedAt:now.toISOString(),queue:q,satisfaction:s.score,coverage:s.coverage});
}
