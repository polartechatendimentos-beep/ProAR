import { createHash } from "node:crypto";
import { fieldCustomerNotes } from "@/lib/customer-service-notes";
import {expiryOfValidatedSession} from "@/lib/mobile-session-expiry";
import { NextRequest, NextResponse } from "next/server";
import { sessionFromRequest, hasPermission, sessionCompany } from "../../../../lib/permissions";
import { tenantHeaders } from "../../../../lib/tenant-rest";
import { databaseFetch } from "../../../../lib/supabase-rest";
import { mobileOwnerSummary,ownerSummaryAllowed } from "@/lib/mobile-owner-summary";
import { mobileFieldOrders, mobileFieldSummary } from "../../../../lib/mobile-field";
import { routeContext } from "../../../../lib/work-route-store";
import { fieldOrderFingerprint, eligibleFieldEquipment } from "../../../../lib/mobile-workday";

import { assignedSignatureEmployee, safeSignatureImage } from "../../../../lib/service-order-signatures";

export const dynamic = "force-dynamic";

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" };

export async function GET(request: NextRequest) {
  const session = sessionFromRequest(request);
  if (!session) return NextResponse.json({ error: "Entre no ProAR para acessar o aplicativo de campo.", loginRequired: true }, { status: 401, headers: privateHeaders });
  if (!hasPermission(session, "os.visualizar")) {
    return NextResponse.json({ error: "Seu perfil não tem permissão para consultar ordens de serviço." }, { status: 403, headers: privateHeaders });
  }
  const company = sessionCompany(session);
  if (!company.ok) return NextResponse.json({ error: company.error }, { status: company.status, headers: privateHeaders });
  try {
    const employeeContext = await routeContext(session);
    if (employeeContext.employee?.mobileAccessEnabled === false && !hasPermission(session,"rotas.visualizar")) return NextResponse.json({error:"Acesso mobile desativado para este funcionário."},{status:403,headers:privateHeaders});
    const { db, company: canonicalCompanyId, state } = employeeContext;
    const primaryId = process.env.PROAR_PRIMARY_COMPANY_ID || "polartech-principal";
    const keys = !db.dedicated && canonicalCompanyId === primaryId ? ["main", "polartech"] : [];
    const records = new Map<string, Record<string, unknown>>();
    for (const order of Array.isArray(state.serviceOrders) ? state.serviceOrders : []) {
      const id = String(order.id || "");
      if (id && !records.has(id)) records.set(id, order);
    }

    const customerNames = new Map<string, string>();
    const customerNotes = new Map<string, ReturnType<typeof fieldCustomerNotes>>();
    for (const customer of Array.isArray(state.customers) ? state.customers : []) {
      const id = String(customer.id ?? "").trim();
      const name = typeof customer.name === "string" ? customer.name.trim() : "";
      if (id && name && !customerNames.has(id)) customerNames.set(id, name);
      if (id && !customerNotes.has(id)) { const notes = fieldCustomerNotes(customer as Record<string, unknown>); if (notes) customerNotes.set(id, notes); }
    }
    for (const key of keys) {
      const response = await databaseFetch(`${db.url}/rest/v1/proar_state?id=eq.${encodeURIComponent(key)}&select=payload`, {
        headers: tenantHeaders(db.key), cache: "no-store",
      });
      if (!response.ok) throw new Error("TENANT_STATE_READ_FAILED");
      const rows = await response.json() as { payload?: { _companyId?: string; serviceOrders?: Record<string, unknown>[] } }[];
      for (const row of rows) {
        if (!row.payload || (row.payload._companyId && row.payload._companyId !== canonicalCompanyId)) continue;
        for (const item of Array.isArray(row.payload.serviceOrders) ? row.payload.serviceOrders : []) {
          const id = String(item.id || "");
          if (id && !records.has(id)) records.set(id, item);
        }
      }
    }
    // Only group authorized orders in this snapshot. Never expose the underlying customer identifier.
    const historyGroups=new Map<string,string>();
    const orders = mobileFieldOrders([...records.values()], {
      username: session.username,
      displayName: session.displayName,
      role: session.role,
      employeeId: employeeContext.actor?.employeeId,
    }).map(order => {
      const source = records.get(order.id)!;
      const customerId = String(source.customerId ?? "").trim();
      if(customerId&&!historyGroups.has(customerId))historyGroups.set(customerId,String(historyGroups.size+1));
      return {
        ...order,
        ...(customerId?{customerHistoryGroup:historyGroups.get(customerId)}:{}),
        client: customerNames.get(customerId)?.slice(0, 150) || order.client,
        ...(customerNotes.get(customerId) ? { customerNotes: customerNotes.get(customerId) } : {}),
        editToken: fieldOrderFingerprint(source),
        technicianSignaturePreview: safeSignatureImage(assignedSignatureEmployee(source, state.moduleRecords?.Funcionários || [])?.employeeSignature),
        equipmentOptions: eligibleFieldEquipment(source, state.moduleRecords?.Equipamentos || []).map(item => ({
          id: String(item.id),
          label: String(item.physicalCode || item.name || item.serialNumber || item.id).slice(0, 150),
        })),
      };
    });
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
    const snapshot = {
      connected: true,
      stateFound: true,
      mode: "operational",
      user: { displayName: session.displayName || session.username, role: session.role, canEdit:hasPermission(session,"os.editar"), canApprove:hasPermission(session,"aprovacoes.aprovar"), scope:`${company.companyId}:${session.username}`, linkedEmployee:Boolean(employeeContext.actor), employeeId:employeeContext.actor?.employeeId, employeeName:employeeContext.actor?.employeeName, manager:hasPermission(session,"rotas.visualizar") },
      orders,
      ...(ownerSummaryAllowed(session,hasPermission(session,"financeiro.visualizar"))?{ownerSummary:mobileOwnerSummary([...records.values()],state.moduleRecords||{},today,hasPermission(session,"comercial.editar"))}:{}),
      summary: mobileFieldSummary(orders, today),
      notice: "OS reais. Técnicos precisam de jornada ativa para atuar nos atendimentos.",
    };
    const token = request.cookies.get("proar_session")?.value || "";
    const etag = '"' + createHash("sha256").update(token).update(today).update(JSON.stringify(snapshot)).digest("hex") + '"';
    const headers = { ...privateHeaders, ETag: etag };
    if (request.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers });
    }
    return NextResponse.json({
      ...snapshot,
      offlineAccessUntil: expiryOfValidatedSession(token),
      lastReadAt: new Date().toISOString(),
    }, { headers });
  } catch {
    return NextResponse.json({
      error: "Não foi possível carregar as ordens de serviço. Nenhum dado demonstrativo foi exibido.",
      code: "MOBILE_SYNC_UNAVAILABLE",
    }, { status: 503, headers: privateHeaders });
  }
}

