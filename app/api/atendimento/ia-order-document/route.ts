import {randomUUID} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,readChat} from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {activeTechnicalChatOwner} from "@/lib/proar-technical-chat-owner-state";
import {hasPermission} from "@/lib/permissions";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {isWhatsAppContactBlocked} from "@/lib/whatsapp-channel-optout";
import {supabaseRest} from "@/lib/supabase-rest";
import {parseCompanyReportLogo} from "@/lib/company-report-logo";
import {GET as getState} from "../../state/route";
import {authorizedOrderReceipt} from "@/lib/proar-attendance-order-artifact";
import {renderAttendanceOrderReceipt} from "@/lib/proar-attendance-order-artifact-store";
import {artifactHash,signAttendanceArtifact} from "@/lib/proar-attendance-artifact-proof";
import {requiredSecret} from "@/lib/security-env";
import type {ActionState} from "@/lib/chatdesk-actions";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
/** Prepares only a reviewed artifact; does not send WhatsApp. The attachment
 * is sealed to the authenticated employee and exact conversation revision. */
export async function POST(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin||!a.actor.canWrite||!hasPermission(a.session,"clientes.visualizar")||!hasPermission(a.session,"os.visualizar"))return reply({error:"Sem permissão para relatório da OS."},403);
 const modules=a.session.entitledModules;if(Array.isArray(modules)&&(!modules.includes("Clientes")||!modules.includes("Ordens de serviço")))return reply({error:"Relatório indisponível no plano."},403);
 try{
  const raw=await request.text();if(raw.length>2048)return reply({error:"Solicitação muito grande."},413);
  const {phone,channel:channelName,accountNumber,eventId,orderId,holderVerified,includePhotos}=JSON.parse(raw)??{};
  if(holderVerified!==true||typeof includePhotos!=="boolean"||typeof phone!=="string"||typeof accountNumber!=="string"||![phone,accountNumber].every(n=>/^[1-9]\d{9,14}$/.test(n))||!["principal","2","3","4"].includes(channelName)||typeof eventId!=="string"||!eventId||eventId.length>200||typeof orderId!=="string"||! /^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(orderId))return reply({error:"Confirme identidade, unidade e ordem de serviço."},422);
  const channel=channelName==="principal"?undefined:additionalChannel(channelName);
  await assertActiveWhatsAppCompany(a.companyId);
  const config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const [origin,chat]=await Promise.all([verifiedWhatsAppOrigin(config,channel??"principal"),readChat(a.companyId,phone,channel)]);
  const can=(c:NonNullable<typeof chat>)=>canReadChat(a.actor,c)&&(a.actor.admin||a.actor.writeSectors.includes(c.sector))&&(!c.assignee||c.assignee===a.actor.username||a.actor.admin)&&!activeTechnicalChatOwner(c,Date.now());
  if(!chat||!can(chat)||origin.accountNumber!==accountNumber||await isWhatsAppContactBlocked(a.companyId,phone))return reply({error:"Conversa ou destinatário não autorizado."},409);
  const response=await getState(request),data=await response.json(),state=data.state as ActionState|undefined;
  if(!response.ok||!state||data.canonicalCompanyId!==a.companyId||!Number.isSafeInteger(state._revision))return reply({error:"Base autorizada indisponível."},503);
  const brandResponse=await supabaseRest("proar_companies?select=id,status,legal_name,trade_name,cnpj,address,city,state,zip_code,phone,whatsapp,email,state_registration,municipal_registration,logo_path&id=eq."+encodeURIComponent(a.companyId)+"&limit=2");
  const rows=brandResponse.ok?await brandResponse.json():null,b=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  if(!b||b.id!==a.companyId||b.status!=="active")return reply({error:"Papel timbrado indisponível."},409);
  const field=(v:unknown)=>typeof v==="string"?v.trim().slice(0,200):undefined;
  const company={legalName:field(b.legal_name),tradeName:field(b.trade_name),cnpj:field(b.cnpj),address:field(b.address),city:field(b.city),state:field(b.state),zipCode:field(b.zip_code),phone:field(b.phone),whatsapp:field(b.whatsapp),email:field(b.email),stateRegistration:field(b.state_registration),municipalRegistration:field(b.municipal_registration),logo:parseCompanyReportLogo(b.logo_path)||undefined};
  const receipt=authorizedOrderReceipt(state,a.companyId,chat,origin,eventId,orderId,company);
  if(!receipt)return reply({error:"Relatório concluído não comprovado para este cadastro."},409);
  if(includePhotos&&!receipt.completePhotos)return reply({error:"Há fotos fora do limite do relatório. Abra a OS para conferir o conjunto completo ou escolha a versão sem fotos."},409);
  const bytes=await renderAttendanceOrderReceipt(receipt,a.companyId,includePhotos);
  const [latest,live,currentState]=await Promise.all([readChat(a.companyId,phone,channel),verifiedWhatsAppOrigin(config,channel??"principal"),getState(request)]);
  const fresh=await currentState.json();
  if(!latest||latest.revision!==chat.revision||!can(latest)||live.accountNumber!==origin.accountNumber||live.instance!==origin.instance||!currentState.ok||fresh.canonicalCompanyId!==a.companyId||fresh.state?._revision!==state._revision||!authorizedOrderReceipt(fresh.state,a.companyId,latest,live,eventId,orderId,undefined)||await isWhatsAppContactBlocked(a.companyId,phone))return reply({error:"OS ou conversa mudou. Gere outra versão."},409);
  const requestId=randomUUID(),proof=signAttendanceArtifact({companyId:a.companyId,actor:a.actor.username,phone,origin,eventId,recordId:orderId,kind:"os-report",stateRevision:state._revision!,chatRevision:chat.revision,requestId,sha256:artifactHash(bytes),expiresAt:Date.now()+300000},requiredSecret("PROAR_TENANT_MASTER_KEY"));
  return new Response(new Uint8Array(bytes).buffer,{headers:{"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=relatorio-os.pdf","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Proar-Artifact-Proof":proof,"X-Proar-Artifact-Request":requestId,"X-Content-Type-Options":"nosniff"}});
 }catch(error){return reply({error:error instanceof Error&&/^(Há foto|Relatório|PDF excede|Assinatura não)/.test(error.message)?error.message:"Não foi possível preparar o relatório com segurança."},409);}
}
