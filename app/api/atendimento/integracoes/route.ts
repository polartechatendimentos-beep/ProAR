import {NextRequest,NextResponse} from "next/server";
import {chatAccess,listFullVisibleChats} from "@/lib/chatdesk-store";
import {chatWebhookToken} from "@/lib/chatdesk-events";
import {requiredSecret} from "@/lib/security-env";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig,extraConnectionState} from "@/lib/evolution-extra-channel";
import {additionalWhatsAppChannels,additionalChannelScope} from "@/lib/whatsapp-channel-identity";
import {evolutionRequestWithConfig} from "@/lib/proar-evolution";
import {tenantSlugFromHost} from "@/lib/tenant-host";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
import {verifiedInboundEvidence,webhookEvidence,markDuplicateOwners,type WhatsAppIntegrationHealth} from "@/lib/integration-reception-monitor";
export const runtime="nodejs";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
class ReceptionTargetError extends Error { status:number; constructor(message:string,status:number){super(message);this.status=status;} }
function receptionTarget(request:NextRequest,access:NonNullable<ReturnType<typeof chatAccess>>,channel:InboxWhatsAppChannel){
    // Use a direct tenant origin only when the signed session belongs to that
    // exact subdomain. The shared origin remains the default for other setups.
    const tenantSlug = tenantSlugFromHost(request.nextUrl.hostname);
    if (tenantSlug && access.session.companySlug && tenantSlug !== access.session.companySlug) {
      throw new ReceptionTargetError("Sessão não pertence a esta empresa.",403);
    }
    const directTenant = tenantSlug && tenantSlug === access.session.companySlug
      && request.nextUrl.protocol === "https:" && !request.nextUrl.port;
    const configured = directTenant ? request.nextUrl.origin : process.env.PROAR_WHATSAPP_WEBHOOK_BASE_URL;
    if (!configured) throw new ReceptionTargetError("O recebimento aguarda a configuração do endereço público desta versão do ProAR.",503);
    const base = new URL(configured);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash || base.pathname !== "/" || !/(^|\.)(proar\.online|proar\.app)$/.test(base.hostname)) throw new Error("Endereço público inválido.");

    const url = new URL(channel==="principal"?`api/whatsapp/web/events/${encodeURIComponent(access.companyId)}`:`api/whatsapp/channels/events/${encodeURIComponent(access.companyId)}/${channel}`, base).href;
    const token = chatWebhookToken(channel==="principal"?access.companyId:additionalChannelScope(access.companyId,channel), requiredSecret("PROAR_TENANT_MASTER_KEY"));
    return {url,token};
}

export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso restrito à administração."},403);
 try{
  await assertActiveWhatsAppCompany(access.companyId);
  const channels=["principal",...additionalWhatsAppChannels] as const;
  const rows=await Promise.all(channels.map(async(channel):Promise<WhatsAppIntegrationHealth>=>{
   const base:WhatsAppIntegrationHealth={channel,connection:"unknown",webhook:"unknown",lastInbound:null,checkedAt:new Date().toISOString(),queueChecked:false,partial:false,unverifiedCount:0};
   try{
    const config=channel==="principal"?(await evolutionConnection(access.companyId))?.config:extraEvolutionConfig(access.companyId,channel);
    if(!config)return {...base,connection:"not_configured"};
    const state=channel==="principal"?(await evolutionRequestWithConfig(config,"instance/connectionState"))?.instance?.state:await extraConnectionState(config).then(value=>value.exists?value.state:"not_configured");
    const connection=state==="open"?"open":state==="close"||state==="connecting"?"closed":state==="not_configured"?"not_configured":"unknown";
    // A missing optional instance is not evidence of an outage.
    if(connection==="not_configured")return {...base,connection};
    const expected=receptionTarget(request,access,channel);
    const [origin,hook,queue]=await Promise.allSettled([
      verifiedWhatsAppOrigin(config,channel),evolutionRequestWithConfig(config,"webhook/find"),
      listFullVisibleChats(access.companyId,access.actor,0,100,channel==="principal"?undefined:channel)
    ]);
    const accountNumber=origin.status==="fulfilled"?origin.value.accountNumber:undefined;
    const checkedAt=new Date().toISOString();
    const inbound=queue.status==="fulfilled"?verifiedInboundEvidence(queue.value.items,access.companyId,channel,config.instance,accountNumber,checkedAt):{lastInbound:null,unverifiedCount:0};
    return {...base,...inbound,accountNumber,connection,checkedAt,webhook:hook.status==="fulfilled"?webhookEvidence(hook.value,expected):"unknown",queueChecked:queue.status==="fulfilled"&&Boolean(accountNumber),partial:queue.status==="fulfilled"&&queue.value.hasMore};
   }catch{return base;}
  }));
  return reply({companyId:access.companyId,rows:markDuplicateOwners(rows)});
 }catch{return reply({error:"Monitor de WhatsApp indisponível."},503);}
}