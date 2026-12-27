import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {hasPermission} from "@/lib/permissions";
import {GET as getState} from "../../state/route";
import {verifiedContextEvent} from "@/lib/proar-attendance-system-context";
import {buildPostSaleContext,npsReadiness} from "@/lib/proar-attendance-postsale";
import {npsRecordId} from "@/lib/service-order-nps";
import {databaseFetch,masterDatabaseConfig} from "@/lib/supabase-rest";
import type {ActionState} from "@/lib/chatdesk-actions";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {evolutionConnection,assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||!hasPermission(a.session,"clientes.visualizar")||/^(tecnico|prestador)/.test(a.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()))return reply({error:"Consulta de pós-venda não autorizada."},403);
 const modules=a.session.entitledModules,entitled=(name:string)=>!Array.isArray(modules)||modules.includes(name);
 const allowed={pmoc:entitled("PMOC")&&hasPermission(a.session,"equipamentos.visualizar"),contracts:entitled("Certames")&&hasPermission(a.session,"licitacoes.visualizar")};
 if(!entitled("Clientes")||!entitled("Ordens de serviço")||!hasPermission(a.session,"os.visualizar"))return reply({error:"Consulta de pós-venda indisponível para seu perfil ou plano."},403);
 const q=request.nextUrl.searchParams,company=q.get("companyId"),phone=q.get("phone"),channelName=q.get("channel"),account=q.get("accountNumber"),event=q.get("eventId");
 if(company!==a.companyId||!phone||!account||![phone,account].every(n=>/^[1-9]\d{9,14}$/.test(n))||!channelName||!["principal","2","3","4"].includes(channelName)||!event||event.length>150)return reply({error:"Origem ou conversa inválida."},422);
 const channel=channelName==="principal"?undefined:additionalChannel(channelName);
 try{
  await assertActiveWhatsAppCompany(a.companyId);
  const loadConfig=async()=>channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  const config=await loadConfig(),chat=await readChat(a.companyId,phone,channel);
  if(!chat||chat.phone!==phone||!canReadChat(a.actor,chat))return reply({error:"Atendimento indisponível."},404);
  if(!config)return reply({error:"Conexão indisponível."},409);
  const origin=await verifiedWhatsAppOrigin(config,channel??"principal");
  const valid=(c:typeof chat)=>c.phone===phone&&canReadChat(a.actor,c)&&verifiedContextEvent(c,a.companyId,channelName,account,event)&&c.messages.find(m=>m.id===event)?.origin?.instance===origin.instance;
  if(origin.accountNumber!==account||!valid(chat))return reply({error:"Conta ou conversa mudou."},409);
  const res=await getState(request),data=await res.json();
  if(!res.ok||!data.state||data.canonicalCompanyId!==a.companyId||data.state._companyId&&data.state._companyId!==a.companyId)return reply({error:"Base da empresa não confirmada."},503);
  const state=data.state as ActionState,context=buildPostSaleContext(state,phone,allowed);
  const {url,key}=masterDatabaseConfig();
  if(url&&key&&/^[A-Za-z0-9_-]{1,120}$/.test(a.companyId)){
   const headers={apikey:key,Authorization:"Bearer "+key};
   const read=async(id:string)=>{const res=await databaseFetch(url+"/rest/v1/proar_state?id=eq."+encodeURIComponent(id)+"&select=payload&limit=2",{headers,cache:"no-store"});if(!res.ok)return null;const rows=await res.json();return Array.isArray(rows)?rows.map(row=>row.payload):null;};
   await Promise.all(context.items.filter(item=>item.kind==="nps").map(async item=>{
    const order=state.serviceOrders.find(o=>o.id===item.orderId);if(!order||!/^[A-Za-z0-9_-]{1,120}$/.test(String(order.id)))return;
    try{const [snapshot,answers]=await Promise.all([read("osmap-"+a.companyId+"-"+order.id),read(npsRecordId(a.companyId,order.id))]);item.state=npsReadiness(a.companyId,order,snapshot?.length===1?snapshot[0]:undefined,answers);}catch{/* keep review; do not infer unanswered */}
   }));
  }
  const nextConfig=await loadConfig();if(!nextConfig)return reply({error:"Conexão mudou."},409);
  const [latest,live]=await Promise.all([readChat(a.companyId,phone,channel),verifiedWhatsAppOrigin(nextConfig,channel??"principal")]);
  if(!latest||!valid(latest)||live.accountNumber!==account||live.instance!==origin.instance)return reply({error:"Conta ou conversa mudou durante a consulta."},409);
  return reply({context,eventId:event,accountNumber:account});
 }catch{return reply({error:"Consulta de pós-venda indisponível."},503);}
}
