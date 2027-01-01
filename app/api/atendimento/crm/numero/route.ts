import {NextRequest,NextResponse} from "next/server";
import {GET as getState,PUT as putState} from "../../../state/route";
import {chatAccess,readChat,changeChat} from "@/lib/chatdesk-store";
import {isChatAttended} from "@/lib/chatdesk-next-action";
import {canReadChat} from "@/lib/chatdesk-local";
import {canWriteCrmChat,prepareCrmContactSource,parseCrmAction,prepareCrmAction,confirmedCrmAction,crmItemsForChat,CrmError} from "@/lib/chatdesk-crm";
import {crmConversationOrigin,quoteOriginMatches} from "@/lib/proar-crm-evidence";
import {additionalChannel,additionalWhatsAppChannels,type AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {hasPermission} from "@/lib/permissions";
import {stateSaveOutcome,type ConfirmedState} from "@/lib/state-save-confirmation";
export const runtime="nodejs";
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
type Access=NonNullable<ReturnType<typeof chatAccess>>;
async function liveOrigin(companyId:string,channel:AdditionalWhatsAppChannel|"principal",account:string){
 const principal=(await evolutionConnection(companyId))?.config;
 const origins=await Promise.all((["principal",...additionalWhatsAppChannels] as const).map(async id=>{
  const config=id==="principal"?principal:extraEvolutionConfig(companyId,id);
  return config?verifiedWhatsAppOrigin(config,id):null;
 }));
 const origin=origins.find(o=>o?.channel===channel);
 return origin?.accountNumber===account&&origins.filter(o=>o?.accountNumber===account).length===1?origin:null;
}
async function operationalState(request:NextRequest,access:Access):Promise<ConfirmedState>{
 const response=await getState(request);
 if(!response.ok)throw new CrmError("Base operacional indisponível.",503);
 const body=await response.json(),state=body.state as ConfirmedState|null;
 const slug=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
 const canonical=String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal";
 const expected=String(access.session.companySlug||"").trim().toLowerCase()===slug?canonical:access.companyId;
 if(body.canonicalCompanyId!==expected||(state?._companyId&&state._companyId!==expected))throw new CrmError("Base operacional de outra empresa.",403);
 if(!state||!Number.isSafeInteger(state._revision)||!Array.isArray(state.customers)||!Array.isArray(state.serviceOrders)||!state.moduleRecords||typeof state.moduleRecords!=="object"||Array.isArray(state.moduleRecords))throw new CrmError("Base operacional ainda não disponível.",503);
 return state;
}
/** Exact single-conversation review, independent of CRM pagination. */
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar")||!hasPermission(access.session,"comercial.editar"))return reply({error:"Sem permissão para operar o CRM."},403);
 try{
  const params=request.nextUrl.searchParams,selected=params.get("channel"),account=params.get("account"),phone=params.get("phone");
  if(!selected||!["principal","2","3","4"].includes(selected)||!account||!/^[1-9]\d{9,14}$/.test(account)||!phone||!/^[1-9]\d{9,14}$/.test(phone))return reply({error:"Número ou contato inválido."},400);
  const channel=selected==="principal"?"principal":additionalChannel(selected);
  await assertActiveWhatsAppCompany(access.companyId);
  const [chat,origin]=await Promise.all([readChat(access.companyId,phone,channel==="principal"?undefined:channel),liveOrigin(access.companyId,channel,account)]);
  if(!chat||chat.companyId!==access.companyId||(chat.channelId||"principal")!==channel||chat.phone!==phone||!canReadChat(access.actor,chat)||!canWriteCrmChat(access.actor,chat))return reply({error:"Conversa indisponível ou sem permissão."},403);
  if(!origin||!crmConversationOrigin(chat,origin))return reply({error:"Origem física não confirmada. Confira a conexão."},409);
  const state=await operationalState(request,access);
  const rows=crmItemsForChat(state,chat,{draft:true,convert:false,source:false,originVerified:true});
  const items=rows.map(row=>{
   const quote=row.budgetId?(state.moduleRecords["Orçamentos"]||[]).find(q=>q.id===row.budgetId):undefined;
   const verified=Boolean(quote&&quoteOriginMatches(quote,chat));
   return {key:row.key,customerName:row.customerName,service:row.service,stage:row.stage,canDraft:row.canDraft===true&&!chat.optOut&&!state.customers.some(c=>c.id===row.customerId&&c.whatsappOptOut===true)&&!isChatAttended(chat)&&chat.stage!=="Concluído",budgetId:verified?row.budgetId:undefined,nextAction:row.budgetId&&!verified?"Orçamento antigo sem origem comprovada. Confira no ERP.":row.nextAction};
  });
  return reply({companyId:access.companyId,scope:{channel,accountNumber:account},phone,chatRevision:chat.revision,stateRevision:state._revision,items});
 }catch(error){return error instanceof CrmError?reply({error:error.message},error.status):reply({error:"Não foi possível consultar o orçamento desta conversa."},503);}
}
/** Explicit account and channel are required for every write. */
export async function POST(request:NextRequest){
 if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
 const access=chatAccess(request);
 if(!access||request.headers.get("X-Proar-Company-ID")!==access.companyId||!hasPermission(access.session,"clientes.visualizar")||!hasPermission(access.session,"os.visualizar")||!hasPermission(access.session,"comercial.editar"))return reply({error:"Sem permissão para operar o CRM."},403);
 try{
  if(Number(request.headers.get("content-length")||0)>2048)return reply({error:"Solicitação muito grande."},413);
  const raw=await request.text();if(raw.length>2048)return reply({error:"Solicitação muito grande."},413);
  let body;try{body=JSON.parse(raw);}catch{return reply({error:"Solicitação inválida."},400);}
  if(!body||typeof body!=="object"||Array.isArray(body)||!["principal","2","3","4"].includes(body.channel)||typeof body.account!=="string"||!/^[1-9]\d{9,14}$/.test(body.account)||!Number.isSafeInteger(body.chatRevision)||body.chatRevision<0||!Number.isSafeInteger(body.stateRevision)||body.stateRevision<0||!["draft","convert","source"].includes(body.action)||typeof body.key!=="string"||!/^[a-f0-9]{64}$/.test(body.key))return reply({error:"Confirme o número, a oportunidade e as revisões."},400);
  if(body.channel==="principal"&&(body.mode!=="conversation"||body.action!=="draft"))return reply({error:"Use a conferência de orçamento desta conversa."},400);
  const channel=body.channel==="principal"?"principal":additionalChannel(body.channel),account=body.account;
  const action=parseCrmAction({action:body.action,phone:body.phone,key:body.key,budgetId:body.budgetId,source:body.source});
  if(action.action!=="source"&&!action.key)return reply({error:"Ação inválida."},400);
  const role=String(access.session.role||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"");
  if(action.action==="convert"&&(!hasPermission(access.session,"os.editar")||/^(tecnico|prestador)/i.test(role)))return reply({error:"Seu perfil não permite abrir OS."},403);
  await assertActiveWhatsAppCompany(access.companyId);
  const [chat,origin]=await Promise.all([readChat(access.companyId,action.phone,channel==="principal"?undefined:channel),liveOrigin(access.companyId,channel,account)]);
  const permitted=(c:typeof chat)=>Boolean(c&&c.companyId===access.companyId&&(c.channelId||"principal")===channel&&c.phone===action.phone&&canReadChat(access.actor,c)&&canWriteCrmChat(access.actor,c));
  if(!chat||!permitted(chat))return reply({error:"Conversa indisponível ou sem permissão."},403);
  if(!origin||!crmConversationOrigin(chat,origin))return reply({error:"Origem física não confirmada. Atualize o CRM."},409);
  const state=await operationalState(request,access);
  if(action.action==="source"){
   if(channel==="principal"||chat.revision!==body.chatRevision||state._revision!==body.stateRevision)return reply({error:"A conversa ou o ERP mudou desde a conferência. Atualize antes de confirmar."},409);
   if(!crmItemsForChat(state,chat,{draft:false,convert:false,source:true,originVerified:true}).some(item=>item.key===body.key))return reply({error:"Oportunidade não vinculada ao contato."},409);
   const scope={channel,accountNumber:account};
   if(chat.source===action.source)return reply({companyId:access.companyId,scope,phone:action.phone,saved:true,replay:true,source:chat.source});
   const currentOrigin=await liveOrigin(access.companyId,channel,account);
   if(!currentOrigin||currentOrigin.instance!==origin.instance||!crmConversationOrigin(chat,currentOrigin))return reply({error:"Número mudou. Atualize o CRM."},409);
   const changed=await changeChat(access.companyId,action.phone,previous=>{
    if(!previous||!permitted(previous)||!crmConversationOrigin(previous,currentOrigin))return null;
    return prepareCrmContactSource(previous,access.actor,action.source,body.chatRevision);
   },channel);
   if(!changed.changed||!changed.chat||!permitted(changed.chat)||changed.chat.source!==action.source||changed.chat.revision!==body.chatRevision+1)return reply({error:"Origem não confirmada ou conversa alterada. Atualize antes de repetir."},409);
   return reply({companyId:access.companyId,scope,phone:action.phone,saved:true,replay:false,source:changed.chat.source,message:"Origem do contato registrada. Orçamentos anteriores preservados."});
  }
  const prepared=prepareCrmAction(state,chat,action);
  if(!prepared.replay&&body.mode==="conversation"&&action.action==="draft"){
   const proposal=(prepared.next.moduleRecords["Orçamentos"]||[]).find(q=>q.id===prepared.budgetId);
   if(!proposal||state.customers.some(c=>c.id===proposal.customerId&&c.whatsappOptOut===true)||isChatAttended(chat)||chat.stage==="Concluído")return reply({error:"Atendimento encerrado, contato bloqueado ou cadastro não confirmado."},409);
  }
  const scope={channel,accountNumber:account};
  const success=(replay:boolean,budgetId=prepared.budgetId,orderId=prepared.orderId)=>reply({companyId:access.companyId,scope,phone:action.phone,saved:true,replay,budgetId,orderId,message:replay?"Registro já confirmado no ProAR.":orderId?"OS aberta sem horário ou técnico reservado.":"Rascunho salvo sem preço e sem envio."});
  if(prepared.replay)return success(true);
  if(chat.revision!==body.chatRevision||state._revision!==body.stateRevision)return reply({error:"A conversa ou o ERP mudou desde a conferência. Atualize antes de confirmar."},409);
  const [current,currentOrigin]=await Promise.all([readChat(access.companyId,action.phone,channel==="principal"?undefined:channel),liveOrigin(access.companyId,channel,account)]);
  if(!current||!permitted(current)||current.revision!==chat.revision||!currentOrigin||!crmConversationOrigin(current,currentOrigin))return reply({error:"Conversa ou número mudou. Atualize o CRM."},409);
  const headers=new Headers(request.headers);headers.set("content-type","application/json");headers.delete("content-length");
  const saved=await putState(new NextRequest(new URL("/api/state",request.url),{method:"PUT",headers,body:JSON.stringify({...prepared.next,_baseRevision:state._revision})}));
  const response=await saved.json().catch(()=>null),confirmed=stateSaveOutcome(saved.status,response,state._revision);
  if(!confirmed.confirmed){
   if(confirmed.conflict){
    const [latest,fresh,freshOrigin]=await Promise.all([operationalState(request,access),readChat(access.companyId,action.phone,channel==="principal"?undefined:channel),liveOrigin(access.companyId,channel,account)]);
    if(fresh&&permitted(fresh)&&freshOrigin&&crmConversationOrigin(fresh,freshOrigin)){
     const landed=prepareCrmAction(latest,fresh,action);
     if(landed.replay)return success(true,landed.budgetId,landed.orderId);
    }
   }
   return reply({error:confirmed.error},saved.ok?409:saved.status);
  }
  if(!confirmedCrmAction(confirmed.state,prepared,chat))return reply({error:"O banco não confirmou o vínculo. Consulte o ERP antes de repetir."},409);
  return success(false);
 }catch(error){return error instanceof CrmError?reply({error:error.message},error.status):reply({error:"Não foi possível confirmar a gravação. Atualize o CRM antes de repetir."},503);}
}
