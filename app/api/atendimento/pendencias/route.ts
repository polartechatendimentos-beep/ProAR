import { NextRequest, NextResponse } from "next/server";
import { GET as getOperationalState } from "../../state/route";
import {GET as getWhatsAppAccounts} from "../whatsapp-contas/route";
import {resolveWhatsAppDefault} from "@/lib/whatsapp-default-inbox";
import {confirmedInboxAccounts} from "@/lib/whatsapp-inbox-navigation";
import {channelChatPrefix,type AdditionalWhatsAppChannel} from "@/lib/whatsapp-channel-identity";
import {chatQueueSummary} from "@/lib/chatdesk-local";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
import { chatAccess, chatDb, chatPrefix, chatSettings, listFullVisibleChats, listChats } from "../../../../lib/chatdesk-store";
import { databaseFetch } from "../../../../lib/supabase-rest";
import { tenantHeaders } from "../../../../lib/tenant-rest";
import { dailyActionableDigest, digestDayStart } from "../../../../lib/daily-actionable-digest";
import { loadedChatdeskQueue } from "@/lib/chatdesk-summary";
import {followUpOverview} from "@/lib/chatdesk-followup-operational";
import type { ChatConversation } from "../../../../lib/chatdesk-local";
import type { AccessState } from "../../../../lib/state-access";

export const runtime = "nodejs";
export const maxDuration = 30;
const pageSize = 100;
const maximumPages = 10;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function readRecentChats(companyId: string, start: string, channel?:AdditionalWhatsAppChannel) {
  const db = await chatDb(companyId);
  const prefix = channel?channelChatPrefix(companyId,channel):chatPrefix(companyId);
  const chats: ChatConversation[] = [];
  let after = "";
  for (let page = 0; page < maximumPages; page++) {
    const params = new URLSearchParams({ select: "id,payload", "updated_at": `gte.${start}`, order: "id.asc", limit: String(pageSize + 1) });
    // Cursor pagination is not shifted by updates to unrelated conversation rows.
    params.set("id", `like.${prefix}*`);
    if (after) params.append("id", `gt.${after}`);
    const response = await databaseFetch(`${db.url}/rest/v1/proar_state?${params}`, { headers: tenantHeaders(db.key), cache: "no-store" });
    if (!response.ok) throw new Error("Fila de mensagens indisponível.");
    const rows: { id: string; payload: ChatConversation }[] = await response.json();
    for (const row of rows.slice(0, pageSize)) {
      const phone = row.id.startsWith(prefix) ? row.id.slice(prefix.length) : "";
      if (!/^[1-9]\d{9,14}$/.test(phone) || row.payload?.companyId !== companyId || row.payload?.phone !== phone || row.payload?.channelId !== channel) throw new Error("Registros da fila inconsistentes.");
      chats.push(row.payload);
      after = row.id;
    }
    if (rows.length <= pageSize) return { chats, complete: true };
  }
  return { chats, complete: false };
}

export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  // All three areas combined are restricted to company administrators.
  // Requiring a company-bearing session also avoids the legacy state GET's recovery write branch.
  if (!access?.actor.admin || !access.session.companyId) return reply({ error: "O fechamento está disponível para administradores da empresa." }, 403);
  try {
    const now = new Date();
    const [stateResponse,settings,accountsResponse] = await Promise.all([
      getOperationalState(request),
      chatSettings(access.companyId),
      getWhatsAppAccounts(request).catch(()=>null),
    ]);
    const result: { state?: AccessState } = await stateResponse.json();
    if (!stateResponse.ok || !result.state) return reply({ error: "Não foi possível conferir orçamento e agenda da empresa." }, 503);
    let queue:null|ReturnType<typeof loadedChatdeskQueue>=null;
    let returnSummary:ReturnType<typeof followUpOverview>|null=null;
    const summarize=(items:ChatConversation[],hasMore:boolean)=>({queue:loadedChatdeskQueue(items,now.getTime(),hasMore),returns:followUpOverview(items,now.getTime())});
    let recent:{chats:ChatConversation[];complete:boolean}={chats:[],complete:false};
    let queueScope:{label:string;accountNumber:string;channel:InboxWhatsAppChannel}|null=null;
    let recentConfirmed=false;
    if(accountsResponse?.ok){
      const body=await accountsResponse.json() as {accounts?:{channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean;label?:string}[];defaultAccountNumber?:string};
      const accounts=Array.isArray(body.accounts)?body.accounts:[];
      const resolved=resolveWhatsAppDefault(body.defaultAccountNumber,accounts);
      const channel=resolved.kind==="additional"?resolved.channel:undefined;
      const account=resolved.kind==="unavailable"?undefined:confirmedInboxAccounts(accounts).find(item=>item.channel===(channel||"principal"));
      if(account?.accountNumber){
        queueScope={label:account.label||"WhatsApp",accountNumber:account.accountNumber,channel:account.channel};
        const [q,r]=await Promise.allSettled([
          channel?listFullVisibleChats(access.companyId,access.actor,0,50,channel).then(page=>summarize(page.items.map(chatQueueSummary),page.hasMore)):listChats(access.companyId,access.actor,0,pageSize).then(page=>summarize(page.items,page.hasMore)),
          readRecentChats(access.companyId,digestDayStart(now),channel),
        ]);
        if(q.status==="fulfilled"){queue=q.value.queue;returnSummary=q.value.returns;}
        if(r.status==="fulfilled"){recent=r.value;recentConfirmed=true;}
      }
    }
    return reply({...dailyActionableDigest({ ...recent, pilotPhone: settings.botTestPhone, orders: result.state.serviceOrders || [], quotes: result.state.moduleRecords?.["Orçamentos"] || [], sales: result.state.moduleRecords?.["Vendas"] || [] },now),queue,returnSummary,queueScope,recentConfirmed});
  } catch {
    return reply({ error: "Não foi possível conferir todas as pendências da empresa agora." }, 503);
  }
}
