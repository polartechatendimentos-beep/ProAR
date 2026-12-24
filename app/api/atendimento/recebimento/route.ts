import {unresolvedMessageSummary} from "@/lib/chatdesk-unresolved-inbox";
import { NextRequest, NextResponse } from "next/server";
import { chatAccess,listFullVisibleChats } from "../../../../lib/chatdesk-store";
import { chatWebhookToken } from "../../../../lib/chatdesk-events";
import { requiredSecret } from "../../../../lib/security-env";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";
import { tenantSlugFromHost } from "../../../../lib/tenant-host";
import { latestChatInbound } from "@/lib/chatdesk-next-action";
export const runtime = "nodejs";
export const maxDuration=60;
const reply=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
class ReceptionTargetError extends Error { status:number; constructor(message:string,status:number){super(message);this.status=status;} }
function receptionTarget(request:NextRequest,access:NonNullable<ReturnType<typeof chatAccess>>){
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

    const url = new URL(`api/whatsapp/web/events/${encodeURIComponent(access.companyId)}`, base).href;
    const token = chatWebhookToken(access.companyId, requiredSecret("PROAR_TENANT_MASTER_KEY"));
    return {url,token};
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return reply({error:"Acesso restrito ao administrador."},403);
 try{
  await assertActiveWhatsAppCompany(access.companyId);
  const {url,token}=receptionTarget(request,access);
  const connection=await evolutionConnection(access.companyId);
  if(!connection)return reply({connection:"not_configured",webhook:"unknown",lastInbound:null,checkedAt:new Date().toISOString()});
  const [state,hook,queue,review]=await Promise.allSettled([
    evolutionRequestWithConfig(connection.config,"instance/connectionState"),
    evolutionRequestWithConfig(connection.config,"webhook/find"),
    listFullVisibleChats(access.companyId,access.actor,0,100),
    unresolvedMessageSummary(access.companyId,"principal")
  ]);
  const providerState=state.status==="fulfilled"?state.value?.instance?.state:undefined;
  const connected=providerState==="open"?"open":typeof providerState==="string"&&providerState.trim()?"closed":"unknown";
  const webhook=hook.status==="fulfilled"?(hook.value?.webhook||hook.value):null;
  const configured=webhook?.enabled===true&&webhook.url===url&&webhook.headers?.["x-proar-webhook-secret"]===token&&Array.isArray(webhook.events)&&["MESSAGES_UPSERT","MESSAGES_UPDATE"].every(event=>webhook.events.includes(event))&&webhook.byEvents!==true;
  const last=queue.status==="fulfilled"?queue.value.items.flatMap(chat=>{const msg=latestChatInbound(chat);return msg&&Number.isFinite(Date.parse(msg.at))?[Date.parse(msg.at)]:[];}):[];
  return reply({connection:connected,webhook:hook.status==="rejected"||!webhook||typeof webhook.enabled!=="boolean"?"unknown":configured?"configured":"needs_setup",lastInbound:last.length?new Date(Math.max(...last)).toISOString():null,review:review.status==="fulfilled"?review.value:null,queueChecked:queue.status==="fulfilled",partial:queue.status==="fulfilled"&&queue.value.hasMore,checkedAt:new Date().toISOString()});
 }catch(error){return error instanceof ReceptionTargetError?reply({error:error.message},error.status):reply({error:"Não foi possível consultar a recepção nesta empresa."},503);}
}
export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" || (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  const access = chatAccess(request);
  if (!access?.actor.admin) return NextResponse.json({ error: "Acesso restrito ao administrador da empresa." }, { status: 403 });
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const {url,token}=receptionTarget(request,access);
    const connection=await evolutionConnection(access.companyId);
    if(!connection)throw Error("Conecte o WhatsApp da empresa primeiro.");
    const events = ["MESSAGES_UPSERT", "MESSAGES_UPDATE"];
    await evolutionRequestWithConfig(connection.config, "webhook/set", { webhook: { enabled: true, url, headers: { "x-proar-webhook-secret": token }, events, byEvents: false, base64: false } });
    const stored = await evolutionRequestWithConfig(connection.config, "webhook/find");
    const webhook = stored.webhook || stored;
    if (webhook.enabled !== true || webhook.url !== url || webhook.headers?.["x-proar-webhook-secret"] !== token || !Array.isArray(webhook.events) || !events.every(event => webhook.events.includes(event))) throw new Error("O servidor não confirmou o recebimento seguro. Confira a configuração.");
    return NextResponse.json({ configured: true }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível ativar o recebimento." }, { status: error instanceof ReceptionTargetError?error.status:502 }); }
}
