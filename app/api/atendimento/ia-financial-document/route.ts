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
import {GET as getState} from "../../state/route";
import {authorizedFinancialArtifact,validOriginalPdf,type FinancialArtifactKind} from "@/lib/proar-financial-artifact";
import {registerFinancialArtifact,readFinancialArtifact} from "@/lib/proar-financial-artifact-store";
import {artifactHash,signAttendanceArtifact} from "@/lib/proar-attendance-artifact-proof";
import {requiredSecret} from "@/lib/security-env";
import type {ActionState} from "@/lib/chatdesk-actions";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer"}});
export async function POST(request:NextRequest){
 const a=chatAccess(request);
 if(!a||request.headers.get("X-Proar-Company-ID")!==a.companyId||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin||!a.actor.canWrite||!hasPermission(a.session,"clientes.visualizar")||/^(tecnico|prestador)/.test(a.session.role.normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase()))return reply({error:"Sem permissão para documento financeiro."},403);
 try{
  const multipart=request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data")??false;
  const length=Number(request.headers.get("content-length")||0);
  if(multipart&&(!length||length>4200000)||!multipart&&length>2048)return reply({error:"Arquivo ou solicitação excede o limite."},413);
  let body:Record<string,unknown>;
  if(multipart){const form=await request.formData();body=Object.fromEntries(form.entries());}
  else{const raw=await request.text();if(raw.length>2048)return reply({error:"Solicitação excede o limite."},413);body=JSON.parse(raw);}
  const {phone,channel:channelName,accountNumber,eventId,recordId,kind,holderVerified,originalVerified,file}=body??{};
  if(holderVerified!==true&&holderVerified!=="true"||typeof phone!=="string"||typeof accountNumber!=="string"||![phone,accountNumber].every(n=>/^[1-9]\d{9,14}$/.test(n))||typeof channelName!=="string"||!["principal","2","3","4"].includes(channelName)||typeof eventId!=="string"||!eventId||eventId.length>200||typeof recordId!=="string"||! /^[#a-zA-Z0-9][a-zA-Z0-9-]{0,95}$/.test(recordId)||typeof kind!=="string"||!["nfse","boleto","pix"].includes(kind))return reply({error:"Confirme titularidade e registro exato."},422);
  const fiscal=kind==="nfse",modules=a.session.entitledModules,entitled=(m:string)=>!Array.isArray(modules)||modules.includes(m);
  if(!entitled("Clientes")||fiscal&&(!entitled("Central Fiscal")||!entitled("Ordens de serviço")||!hasPermission(a.session,"os.visualizar")||!hasPermission(a.session,"fiscal.consultar"))||!fiscal&&(!entitled("Financeiro")||!hasPermission(a.session,"financeiro.visualizar")))return reply({error:"Documento fora do escopo autorizado."},403);
  if(multipart&&((fiscal?!hasPermission(a.session,"fiscal.emitir"):!hasPermission(a.session,"financeiro.editar"))||originalVerified!=="true"||!(file instanceof File)||file.type!=="application/pdf"||file.size>4000000))return reply({error:"Para registrar, confirme a cópia original e use um perfil autorizado."},403);
  const channel=channelName==="principal"?undefined:additionalChannel(channelName);
  await assertActiveWhatsAppCompany(a.companyId);
  const config=channel?extraEvolutionConfig(a.companyId,channel):(await evolutionConnection(a.companyId))?.config;
  if(!config)return reply({error:"Conexão indisponível."},409);
  const [origin,chat]=await Promise.all([verifiedWhatsAppOrigin(config,channel??"principal"),readChat(a.companyId,phone,channel)]);
  const can=(c:NonNullable<typeof chat>)=>canReadChat(a.actor,c)&&(a.actor.admin||a.actor.writeSectors.includes(c.sector))&&(!c.assignee||c.assignee===a.actor.username||a.actor.admin)&&!activeTechnicalChatOwner(c,Date.now());
  if(!chat||!can(chat)||origin.accountNumber!==accountNumber||await isWhatsAppContactBlocked(a.companyId,phone))return reply({error:"Atendimento ou destinatário não confirmado."},409);
  const res=await getState(request),data=await res.json(),state=data.state as ActionState|undefined;
  if(!res.ok||!state||data.canonicalCompanyId!==a.companyId||!Number.isSafeInteger(state._revision))return reply({error:"Base financeira autorizada indisponível."},503);
  const target=authorizedFinancialArtifact(state,a.companyId,chat,origin,eventId,kind as FinancialArtifactKind,recordId);
  if(!target)return reply({error:"Não há documento confirmado para o registro e método atuais. Confira o financeiro."},409);
  const [latest,live,freshResponse]=await Promise.all([readChat(a.companyId,phone,channel),verifiedWhatsAppOrigin(config,channel??"principal"),getState(request)]);
  const fresh=await freshResponse.json();
  if(!latest||latest.revision!==chat.revision||!can(latest)||live.accountNumber!==origin.accountNumber||live.instance!==origin.instance||!freshResponse.ok||fresh.canonicalCompanyId!==a.companyId||fresh.state?._revision!==state._revision||authorizedFinancialArtifact(fresh.state,a.companyId,latest,live,eventId,kind as FinancialArtifactKind,recordId)?.fingerprint!==target.fingerprint)return reply({error:"Registro ou conversa mudou."},409);
  if(multipart&&file instanceof File){
   const bytes=new Uint8Array(await file.arrayBuffer());if(!validOriginalPdf(bytes))return reply({error:"PDF original inválido."},422);
   await registerFinancialArtifact(a.companyId,target,bytes,a.actor.username);
   return reply({saved:true,message:"Cópia original revisada registrada. Nenhuma emissão, cobrança ou mensagem enviada."});
  }
  const doc=await readFinancialArtifact(a.companyId,target);
  if(!doc)return reply({error:"Cópia original não cadastrada ou desatualizada. Não foi gerado boleto, Pix ou NFS-e artificialmente."},409);
  const after=await readChat(a.companyId,phone,channel);
  if(!after||after.revision!==latest.revision||await isWhatsAppContactBlocked(a.companyId,phone))return reply({error:"A conversa mudou durante a recuperação."},409);
  const requestId=randomUUID(),proof=signAttendanceArtifact({companyId:a.companyId,actor:a.actor.username,phone,origin,eventId,recordId,kind:kind as FinancialArtifactKind,stateRevision:state._revision!,chatRevision:chat.revision,requestId,sha256:artifactHash(doc.bytes),expiresAt:Date.now()+300000},requiredSecret("PROAR_TENANT_MASTER_KEY"));
  return new Response(new Uint8Array(doc.bytes).buffer,{headers:{"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=copia-documento.pdf","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Proar-Artifact-Proof":proof,"X-Proar-Artifact-Request":requestId,"X-Content-Type-Options":"nosniff"}});
 }catch{return reply({error:"Não foi possível confirmar a cópia do documento. Confira o registro."},409);}
}
