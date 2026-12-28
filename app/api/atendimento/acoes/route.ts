import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { GET as getState, PUT as putState } from "../../state/route";
import { chatdeskCatalog } from "../../../../lib/chatdesk-commercial-context";
import {customerCoverageSummary} from "@/lib/proar-customer-coverage-summary";
import {customerHistorySummary} from "@/lib/proar-customer-history-summary";
import { chatAccess } from "../../../../lib/chatdesk-store";
import { hasPermission } from "../../../../lib/permissions";
import { requiredSecret } from "../../../../lib/security-env";
import { parseDeskAction, prepareDeskAction, savedDeskAction, appointmentSource, chatCustomerContext, actionPhone as actionPhoneForSearch, type ActionState } from "../../../../lib/chatdesk-actions";
import { assertActiveWhatsAppCompany } from "../../../../lib/evolution-tenant";
import { dispatchEvolutionJob } from "../../../../lib/evolution-jobs";
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sign = (value: string) => createHmac("sha256", requiredSecret("PROAR_SESSION_SECRET")).update(`desk-action:${value}`).digest("hex");
async function operationalState(request: NextRequest) {
  const response = await getState(request);
  const data = await response.json();
  if (!response.ok || !data.state) throw new Error(data.error || "Base operacional indisponível.");
  return data.state as ActionState;
}
function actionPermission(access: NonNullable<ReturnType<typeof chatAccess>>, kind: string) {
  const permissions = kind === "customer" ? ["clientes.visualizar", "clientes.editar"] as const : ["os.visualizar", "os.editar", "clientes.visualizar"] as const;
  if (!permissions.every(permission => hasPermission(access.session, permission))) throw new Error("Seu perfil não permite esta ação no sistema.");
  // Scoped technicians cannot check the complete team calendar for overlapping bookings.
  if (["schedule", "reschedule"].includes(kind) && /^(técnico|tecnico|prestador)/i.test(access.session.role)) throw new Error("Peça ao responsável pela agenda para distribuir este atendimento.");
}
export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access) return reply({ error: "Entre com um usuário autorizado." }, 403);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const state = await operationalState(request);
    const catalogQuery=request.nextUrl.searchParams.get("catalogQuery");
    if(catalogQuery!==null){
      const allowed=["Produtos","Serviços"].filter(module=>Object.hasOwn(state.moduleRecords,module));
      const quantity=Number(request.nextUrl.searchParams.get("quantity")||"1");
      const records=chatdeskCatalog(state,catalogQuery,quantity,allowed);
      const canStock=hasPermission(access.session,"estoque.visualizar");
      return reply({catalog:records.map(row=>({...row,stock:canStock?row.stock:null})),checkedAt:new Date().toISOString(),priceTable:"Padrão",limited:true});
    }
    const contextPhone = request.nextUrl.searchParams.get("contextPhone");
    if (contextPhone) {
      const unit = request.nextUrl.searchParams.get("unit") || undefined;
      const equipmentId = request.nextUrl.searchParams.get("equipmentId") || undefined;
      const linkedOrderId = request.nextUrl.searchParams.get("linkedOrderId") || undefined;
      const context=chatCustomerContext(state,contextPhone,{unit,equipmentId,linkedOrderId});
      if(!access.actor.admin||!context.customer||!hasPermission(access.session,"clientes.visualizar"))return reply({context});
      const customerId=context.customer.id;
      const budgetRows=state.moduleRecords.Orçamentos;
      const budgetCandidates=Array.isArray(budgetRows)?budgetRows.filter(row=>row.customerId===customerId):null;
      const budgets=budgetCandidates&&budgetCandidates.every(row=>typeof row.id==="string"&&row.id.trim()&&budgetRows.filter(other=>other.id===row.id).length===1)?budgetCandidates:null;
      const coverage=customerCoverageSummary(state,contextPhone,{locations:Array.isArray(state.moduleRecords["Unidades e setores"]),pmoc:Array.isArray(state.moduleRecords.PMOC)&&hasPermission(access.session,"equipamentos.visualizar"),publicContracts:Array.isArray(state.moduleRecords.Certames)&&hasPermission(access.session,"licitacoes.visualizar")});
      const history=hasPermission(access.session,"os.visualizar")?customerHistorySummary(state,contextPhone,hasPermission(access.session,"equipamentos.visualizar")):null;
      return reply({context:{...context,overview360:{history,coverage,budgets:budgets?{count:budgets.length,rows:[...budgets].sort((a,b)=>String(b.date||"").localeCompare(String(a.date||""))).slice(0,3).map(row=>({id:row.id,status:row.status,date:row.date}))}:null}}});
    }
    const query = String(request.nextUrl.searchParams.get("q") || "").trim().toLocaleLowerCase("pt-BR").slice(0,100);
    const modules = Object.entries(state.moduleRecords || {}).map(([module, rows]) => ({ module, count: rows.length }));
    const phoneMatches = (value:unknown) => {try {return query.replace(/\D/g, "").length >= 10 && actionPhoneForSearch(value) === actionPhoneForSearch(query);}catch{return false;}};
    const queryTokens = query.split(/\s+/).filter(token => token.length >= 4);
    const matches = (row: Record<string,unknown>) => {
      if (!query) return true;
      if (phoneMatches(row.phone) || phoneMatches(row.whatsapp)) return true;
      const searchable = [row.id,row.name,row.client,row.phone,row.whatsapp,row.address,row.service,row.date].map(value => String(value || "").toLocaleLowerCase("pt-BR"));
      return searchable.some(value => value.includes(query) || queryTokens.some(token => value.includes(token)));
    };
    const matchedCustomers = state.customers.filter(matches);
    const matchedCustomerIds = new Set(matchedCustomers.map(row=>row.id));
    const customers = matchedCustomers.slice(0,30).map(row => ({ id: row.id, name: row.name, phone: row.phone || row.whatsapp, whatsapp: row.whatsapp, address: row.address }));
    const orders = state.serviceOrders.filter(row=>matches(row)||matchedCustomerIds.has(row.customerId)).slice(0,50).map(row => ({ id: row.id, client: row.client, service: row.service, address: row.address, duration: row.estimatedDurationMinutes || row.durationMinutes, technicianId: row.employeeId || row.techId, date: row.date, time: row.time, tech: row.tech, status: row.status, confirmation: row.appointmentConfirmation || "Pendente" }));
    const technicians = (state.moduleRecords["Funcionários"] || []).filter(row => !/inativ/i.test(String(row.status))).map(row => ({ id: row.id, name: row.name || row.employeeName || row.id }));
    const requestedModule = String(request.nextUrl.searchParams.get("module") || "");
    const moduleRows = requestedModule && Object.hasOwn(state.moduleRecords,requestedModule) ? state.moduleRecords[requestedModule] : [];
    const records = moduleRows.filter(row => !query || [row.id,row.name,row.client,row.description,row.status,row.date].some(value=>String(value||"").toLocaleLowerCase("pt-BR").includes(query))).slice(0,50).map(row=>({id:row.id,name:row.name||row.description||row.client||row.id,client:row.client,status:row.status,date:row.date}));
    return reply({ modules, customers, orders, technicians, records, limited: true, mode: "local-guided", capabilities: { customer: hasPermission(access.session,"clientes.editar") && hasPermission(access.session,"clientes.visualizar"), schedule: hasPermission(access.session,"os.editar") && technicians.length > 0 && !/^(técnico|tecnico|prestador)/i.test(access.session.role), reschedule: hasPermission(access.session,"os.editar") && hasPermission(access.session,"os.visualizar") && hasPermission(access.session,"clientes.visualizar") && technicians.length > 0 && !/^(técnico|tecnico|prestador)/i.test(access.session.role), confirmation: hasPermission(access.session,"os.editar") } });
  } catch { return reply({ error: "Não foi possível consultar os dados da empresa. Atualize a sessão e tente novamente." }, 503); }
}
export async function POST(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") !== "same-origin" || request.headers.get("origin") !== request.nextUrl.origin) return reply({ error: "Origem inválida." }, 403);
  const access = chatAccess(request);
  if (!access) return reply({ error: "Não autorizado." }, 403);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const raw = await request.text();
    if (raw.length > 12000) return reply({ error: "Solicitação muito grande." }, 413);
    const body = JSON.parse(raw);
    const command = String(body.command || "");
    const action = parseDeskAction(command);
    actionPermission(access, action.kind);
    const state = await operationalState(request);
    if(body.checkSlot===true){
      if(body.review||!["schedule","reschedule"].includes(action.kind))return reply({error:"Selecione uma programação para consulta."},400);
      try{
        const prepared=prepareDeskAction(state,action,randomUUID());
        return reply({available:true,summary:prepared.summary,checkedAt:new Date().toISOString(),reserved:false});
      }catch(error){return reply({available:false,reason:error instanceof Error?error.message:"Não foi possível verificar o horário.",reserved:false});}
    }
    let requestId = randomUUID();
    if (body.review) {
      const [encoded, signature] = String(body.review).split(".");
      const expected = sign(encoded);
      if (!signature || signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature),Buffer.from(expected))) throw new Error("Revisão inválida. Prepare a ação novamente.");
      const review = JSON.parse(Buffer.from(encoded,"base64url").toString());
      if (review.company !== access.companyId || review.user !== access.session.username || review.command !== command || review.exp < Date.now()) throw new Error("Revisão expirada ou de outro usuário. Prepare novamente.");
      requestId = review.requestId;
      // Preserve idempotence on an HTTP retry even after the revision changed.
      const prior = savedDeskAction(state, action, requestId);
      if (action.kind !== "confirmation" && prior) return reply({ saved: true, replay: true, recordId: prior.id, message: "Esta ação já foi registrada no sistema." });
      if (review.stateHash !== hash(state)) throw new Error("A base mudou desde a revisão. Prepare a ação novamente para conferir os dados atuais.");
    }
    const prepared = prepareDeskAction(state, action, requestId);
    if (!body.review) {
      const encoded = Buffer.from(JSON.stringify({ company: access.companyId, user: access.session.username, command, requestId, stateHash: hash(state), exp: Date.now()+5*60*1000 })).toString("base64url");
      return reply({ summary: prepared.summary, review: `${encoded}.${sign(encoded)}`, kind: action.kind });
    }
    if (action.kind === "confirmation") {
      const phone = prepared.phone!;
      // A schedule-specific durable outbox key prevents double sends from new previews.
      const source = appointmentSource(prepared.record);
      const result = await dispatchEvolutionJob(access.companyId,source,phone,`${prepared.summary}\n\n${access.actor.displayName} — ${access.actor.role}`);
      return reply({ status: result.status, message: result.status === "accepted" ? "Solicitação de confirmação aceita pelo WhatsApp. A presença continua pendente até a resposta do cliente." : "Envio sem confirmação ou bloqueado. Consulte o histórico antes de tentar novamente." });
    }
    const headers = new Headers(request.headers);
    headers.set("content-type","application/json");
    const saved = await putState(new NextRequest(new URL("/api/state",request.url), { method: "PUT", headers, body: JSON.stringify({ ...prepared.next, _baseRevision: state._revision || 0 }) }));
    const result = await saved.json();
    if (!saved.ok || !result.saved) return reply({ error: result.error || "Não foi possível salvar a ação." },saved.status);
    const persisted = result.state && savedDeskAction(result.state, action, requestId);
    if (!persisted || persisted.id !== prepared.record.id || (action.kind === "reschedule" && (persisted.date !== prepared.record.date || persisted.time !== prepared.record.time || persisted.tech !== prepared.record.tech))) return reply({error:"Gravação sem confirmação do registro. Consulte o sistema antes de repetir."},409);
    return reply({ saved: true, recordId: prepared.record.id, message: action.kind === "customer" ? "Cliente cadastrado no ProAR." : action.kind === "reschedule" ? "Horário atualizado na mesma OS. Nenhuma mensagem foi enviada." : "Agendamento criado na agenda do ProAR. A confirmação do cliente está pendente." });
  } catch (error) { return reply({ error: error instanceof Error ? error.message : "Ação indisponível." },400); }
}
