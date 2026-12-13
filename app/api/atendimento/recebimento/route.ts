import { NextRequest, NextResponse } from "next/server";
import { chatAccess, listFullVisibleChats } from "../../../../lib/chatdesk-store";
import { chatWebhookToken } from "../../../../lib/chatdesk-events";
import { requiredSecret } from "../../../../lib/security-env";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";
import { tenantSlugFromHost } from "../../../../lib/tenant-host";
import { latestChatInbound } from "../../../../lib/chatdesk-next-action";
export const runtime = "nodejs";
function receiptBase(request:NextRequest,access:NonNullable<ReturnType<typeof chatAccess>>) {
  const tenantSlug = tenantSlugFromHost(request.nextUrl.hostname);
  if (tenantSlug && access.session.companySlug && tenantSlug !== access.session.companySlug) throw Error("Sessão não pertence a esta empresa.");
  const directTenant = tenantSlug && tenantSlug === access.session.companySlug && request.nextUrl.protocol === "https:" && !request.nextUrl.port;
  const configured = directTenant ? request.nextUrl.origin : process.env.PROAR_WHATSAPP_WEBHOOK_BASE_URL;
  if (!configured) throw Error("Endereço público de recebimento não configurado.");
  const base = new URL(configured);
  if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash || base.pathname !== "/" || !/(^|\.)(proar\.online|proar\.app)$/.test(base.hostname)) throw Error("Endereço público inválido.");
  return base;
}
const events = ["MESSAGES_UPSERT", "MESSAGES_UPDATE"];
function receiptConfirmed(stored: {webhook?:unknown; [key:string]:unknown},url:string,token:string) {
  const webhook=(stored.webhook||stored) as {enabled?:unknown;url?:unknown;headers?:Record<string,unknown>;events?:unknown};
  return webhook.enabled===true&&webhook.url===url&&webhook.headers?.["x-proar-webhook-secret"]===token&&Array.isArray(webhook.events)&&events.every(event=>(webhook.events as unknown[]).includes(event));
}
export async function GET(request:NextRequest){
  const access=chatAccess(request);
  const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  if(!access?.actor.admin)return reply({error:"Acesso restrito ao administrador da empresa."},403);
  try{
    await assertActiveWhatsAppCompany(access.companyId);
    const base=receiptBase(request,access),connection=await evolutionConnection(access.companyId);
    const result={connection:"unknown",webhook:"unknown",lastInboundAt:null as string|null,sampleSize:0,partial:true};
    if(connection){
      const url=new URL(`api/whatsapp/web/events/${encodeURIComponent(access.companyId)}`,base).href;
      const token=chatWebhookToken(access.companyId,requiredSecret("PROAR_TENANT_MASTER_KEY"));
      await Promise.all([
        (async()=>{try{const state=await evolutionRequestWithConfig(connection.config,"instance/connectionState");result.connection=state?.instance?.state==="open"?"connected":"disconnected";}catch{}})(),
        (async()=>{try{const stored=await evolutionRequestWithConfig(connection.config,"webhook/find");result.webhook=receiptConfirmed(stored,url,token)?"configured":"not_configured";}catch{}})(),
        (async()=>{try{const page=await listFullVisibleChats(access.companyId,access.actor,0,100);const dates=page.items.map(c=>Date.parse(latestChatInbound(c)?.at||"")).filter(Number.isFinite);result.sampleSize=page.items.length;result.partial=Boolean(page.hasMore);if(dates.length)result.lastInboundAt=new Date(Math.max(...dates)).toISOString();}catch{}})()
      ]);
    }else result.connection="not_configured";
    return reply({...result,checkedAt:new Date().toISOString()});
  }catch{return reply({error:"Não foi possível verificar o recebimento nesta empresa."},503);}
}
export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" || (request.headers.get("origin") && request.headers.get("origin") !== request.nextUrl.origin)) return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  const access = chatAccess(request);
  if (!access?.actor.admin) return NextResponse.json({ error: "Acesso restrito ao administrador da empresa." }, { status: 403 });
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const base = receiptBase(request,access);
    const connection = await evolutionConnection(access.companyId);
    if (!connection) throw new Error("Conecte o WhatsApp da empresa primeiro.");
    const url = new URL(`api/whatsapp/web/events/${encodeURIComponent(access.companyId)}`, base).href;
    const token = chatWebhookToken(access.companyId, requiredSecret("PROAR_TENANT_MASTER_KEY"));
    await evolutionRequestWithConfig(connection.config, "webhook/set", { webhook: { enabled: true, url, headers: { "x-proar-webhook-secret": token }, events, byEvents: false, base64: false } });
    const stored = await evolutionRequestWithConfig(connection.config, "webhook/find");
    if (!receiptConfirmed(stored,url,token)) throw new Error("O servidor não confirmou o recebimento seguro. Confira a configuração.");
    return NextResponse.json({ configured: true }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Não foi possível ativar o recebimento." }, { status: 502 }); }
}
