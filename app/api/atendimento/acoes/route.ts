import { awaitsFirstVisit } from "../../../../lib/chatdesk-actions";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { GET as getState, PUT as putState } from "../../state/route";
import { chatdeskCatalog, commercialContractContext, contractCatalog } from "../../../../lib/chatdesk-commercial-context";
import { chatAccess, readChat, changeChat, chatDb } from "../../../../lib/chatdesk-store";
import { canReadChat } from "../../../../lib/chatdesk-local";
import { hasPermission } from "../../../../lib/permissions";
import { requiredSecret } from "../../../../lib/security-env";
import { parseDeskAction, prepareDeskAction, savedDeskAction, appointmentSource, customerDuplicateCandidates, chatBudgetPreviews, chatCustomerContext, actionPhone as actionPhoneForSearch, type ActionState } from "../../../../lib/chatdesk-actions";
import { assertActiveWhatsAppCompany, evolutionConnection } from "../../../../lib/evolution-tenant";
import { budgetPdf } from "../../../../lib/chatdesk-budget-pdf";
import { dispatchEvolutionJob } from "../../../../lib/evolution-jobs";
import { runBudgetDispatch } from "../../../../lib/chatdesk-budget-dispatch";
import { sendBudgetDocument } from "../../../../lib/chatdesk-budget-send";
import { evolutionRequestWithConfig } from "../../../../lib/proar-evolution";
import { databaseFetch } from "../../../../lib/supabase-rest";
import { tenantHeaders } from "../../../../lib/tenant-rest";
import { archiveBudgetPdf, budgetArchiveHash, budgetArchiveId, readArchivedBudgetPdf } from "../../../../lib/chatdesk-budget-archive";
import { budgetVersion } from "../../../../lib/chatdesk-budget-version";
import { chatAgendaAvailability, chatAgendaTechnicians } from "../../../../lib/chatdesk-agenda";

async function archiveDb(companyId: string) {
  const db = await chatDb(companyId);
  return { url: db.url, headers: tenantHeaders(db.key), fetcher: databaseFetch };
}
export const runtime = "nodejs";
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const sign = (value: string) => createHmac("sha256", requiredSecret("PROAR_SESSION_SECRET")).update(`desk-action:${value}`).digest("hex");
const budgetFilename = (id: string) => "proar-orcamento-" + id.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 80) + ".pdf";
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
  if (["waiting", "schedule", "reschedule"].includes(kind) && /^(técnico|tecnico|prestador)/i.test(access.session.role)) throw new Error("Peça ao responsável pela agenda para distribuir este atendimento.");
}
export async function GET(request: NextRequest) {
  const access = chatAccess(request);
  if (!access) return reply({ error: "Entre com um usuário autorizado." }, 403);
  try {
    await assertActiveWhatsAppCompany(access.companyId);
    const archivedId = request.nextUrl.searchParams.get("archivedBudgetPdf");
    if (archivedId !== null) {
      if (!hasPermission(access.session, "comercial.editar") || !hasPermission(access.session, "clientes.visualizar"))
        return reply({ error: "Seu perfil não permite acessar o orçamento." }, 403);
      const phone = request.nextUrl.searchParams.get("contextPhone") || "";
      if (!/^[1-9]\d{9,14}$/.test(phone) || !/^[a-f0-9-]{36}$/i.test(archivedId))
        return reply({ error: "Identificação inválida." }, 400);
      const chat = await readChat(access.companyId, phone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Conversa indisponível." }, 404);
      const message = chat.messages.find(item => item.id === archivedId && item.direction === "out");
      if (!message?.budgetDocument) return reply({ error: "PDF indisponível no histórico." }, 404);
      const pdf = await readArchivedBudgetPdf(await archiveDb(access.companyId),
        budgetArchiveId(access.companyId, phone, archivedId), message.budgetDocument.sha256);
      if (!pdf) return reply({ error: "PDF indisponível no histórico." }, 404);
      return new Response(pdf, { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="' + budgetFilename(message.budgetDocument.id) + '"',
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      } });
    }
    const state = await operationalState(request);
    const catalogQuery=request.nextUrl.searchParams.get("catalogQuery");
    const catalogPhone = request.nextUrl.searchParams.get("catalogPhone");
    const catalogUnit = request.nextUrl.searchParams.get("catalogUnit") || undefined;
    const catalogContract = request.nextUrl.searchParams.get("catalogContract");
    const catalogUnits = request.nextUrl.searchParams.has("catalogUnits");
    let contractContext: ReturnType<typeof commercialContractContext> | undefined;
    if (catalogUnits || catalogUnit || catalogContract) {
      if (!(["clientes.visualizar", "comercial.editar", "licitacoes.visualizar"] as const)
        .every(permission => hasPermission(access.session, permission))) return reply({ error: "Seu perfil não permite consultar tabelas contratuais." }, 403);
      if (!catalogPhone || !/^55\d{10,11}$/.test(catalogPhone)) return reply({ error: "Selecione uma conversa de cliente." }, 400);
      const chat = await readChat(access.companyId, catalogPhone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Conversa indisponível." }, 404);
      contractContext = commercialContractContext(state, catalogPhone, catalogUnit);
      if (catalogUnit && !contractContext.unit) return reply({ error: "Unidade indisponível para este cliente." }, 404);
      if (catalogUnits) return reply({
        units: contractContext.units,
        contracts: contractContext.contracts.map(row => ({ id: row.id, name: row.contractNumber || row.name || row.id })),
      });
    }
    if(catalogQuery!==null){
      const allowed=["Produtos","Serviços"].filter(module=>Object.hasOwn(state.moduleRecords,module));
      const quantity=Number(request.nextUrl.searchParams.get("quantity")||"1");
      let records;
      try { records = chatdeskCatalog(state,catalogQuery,quantity,allowed); }
      catch (error) { return reply({ error: error instanceof Error ? error.message : "Quantidade inválida." }, 400); }
      const canStock=hasPermission(access.session,"estoque.visualizar");
      if (contractContext) {
        const eligible = catalogContract ? contractContext.contracts.filter(row => row.id === catalogContract) : contractContext.contracts;
        if (eligible.length !== 1) return reply({ error: "Selecione um contrato vigente para esta unidade." }, 409);
        const contract = eligible[0];
        return reply({
          catalog: contractCatalog(contract, catalogQuery, quantity, records).map(row => ({ ...row, stock: canStock ? row.stock : null })),
          checkedAt: new Date().toISOString(),
          priceTable: String(contract.contractNumber || contract.name || contract.id),
          limited: true,
        });
      }
      return reply({catalog:records.map(row=>({...row,stock:canStock?row.stock:null})),checkedAt:new Date().toISOString(),priceTable:"Padrão",limited:true});
    }
    const contextPhone = request.nextUrl.searchParams.get("contextPhone");
    if (contextPhone) {
      const unit = request.nextUrl.searchParams.get("unit") || undefined;
      const equipmentId = request.nextUrl.searchParams.get("equipmentId") || undefined;
      const chat = await readChat(access.companyId, contextPhone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Conversa indisponível." }, 404);
      if (request.nextUrl.searchParams.has("agendaAvailability")) {
        try { actionPermission(access, "schedule"); }
        catch { return reply({ error: "Seu perfil não permite consultar horários da equipe." }, 403); }
        const params = request.nextUrl.searchParams;
        try {
          const technicians = chatAgendaTechnicians(state, params.get("specialty") || "");
          if (!params.has("date")) return reply({ technicians });
          if (!technicians.some(row => row.id === params.get("technicianId"))) {
            return reply({ error: "Selecione um técnico disponível para a especialidade indicada." }, 400);
          }
          return reply(chatAgendaAvailability(state, contextPhone, params.get("date") || "", params.get("from") || "",
            params.get("to") || "", Number(params.get("duration")), params.get("technicianId") || ""));
        } catch (error) {
          return reply({ error: error instanceof Error ? error.message : "Consulta indisponível." }, 400);
        }
      }
      const mayViewBudget = hasPermission(access.session, "comercial.editar") && hasPermission(access.session, "clientes.visualizar");
      const budgets = mayViewBudget ? chatBudgetPreviews(state, contextPhone, hasPermission(access.session, "os.visualizar")) : [];
      const pdfId = request.nextUrl.searchParams.get("budgetPdf");
      if (pdfId !== null) {
        if (!mayViewBudget) return reply({ error: "Seu perfil não permite acessar o orçamento." }, 403);
        const budget = budgets.find(item => item.id === pdfId);
        if (!budget) return reply({ error: "Orçamento indisponível. Atualize a ficha do cliente." }, 404);
        if (request.nextUrl.searchParams.get("version") !== budgetVersion(budget))
          return reply({ error: "O orçamento mudou. Atualize a ficha antes de baixar." }, 409);
        if (!budget.scopeComplete) return reply({ error: budget.scopeIssue || "Confira o escopo do orçamento na Gestão." }, 422);
        const customer = chatCustomerContext(state, contextPhone).customer;
        if (!customer) return reply({ error: "Cliente indisponível." }, 404);
        const filename = budgetFilename(budget.id);
        return new Response(budgetPdf(budget, String(customer.name || "")), {
          headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="' + filename + '"', "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
        });
      }
      const maySendBudget = mayViewBudget && !chat.optOut && (access.actor.admin ||
        (access.actor.writeSectors.includes(chat.sector) && (!chat.assignee || chat.assignee === access.actor.username)));
      const context = chatCustomerContext(hasPermission(access.session, "os.visualizar") ? state : { ...state, serviceOrders: [] },contextPhone,{unit,equipmentId});
      return reply({
        context: {
          ...context,
          maySendBudget,
          waitingTechnicians: context.waitingVisits.length && hasPermission(access.session,"os.editar") && hasPermission(access.session,"clientes.visualizar") && !/^(técnico|tecnico|prestador)/i.test(access.session.role)
            ? chatAgendaTechnicians(state) : [],
          budgets: budgets.map(budget => {
            const record = (state.moduleRecords["Orçamentos"] || []).find(row => row.id === budget.id && row.customerId === context.customer?.id);
            const authorization = typeof record?.acceptanceAuthorization === "string" ? record.acceptanceAuthorization.slice(0, 120) : undefined;
            return { ...budget, version: budgetVersion(budget), acceptanceAuthorization: authorization };
          }),
          budgetComparisonHistory: mayViewBudget ? chatBudgetPreviews(state, contextPhone, false, true) : [],
        },
      });
    }
    const duplicatePhone = request.nextUrl.searchParams.get("duplicatePhone");
    if (duplicatePhone !== null) {
      if (!hasPermission(access.session, "clientes.visualizar") || !hasPermission(access.session, "clientes.editar")) {
        return reply({ error: "Seu perfil não permite verificar cadastros para criação." }, 403);
      }
      const name = (request.nextUrl.searchParams.get("duplicateName") || "").trim().slice(0, 150);
      const address = (request.nextUrl.searchParams.get("duplicateAddress") || "").trim().slice(0, 500);
      let phone: string;
      try { phone = actionPhoneForSearch(duplicatePhone); }
      catch { return reply({ error: "Informe um telefone brasileiro com DDD." }, 400); }
      if (name.length < 3 || address.length < 5) return reply({ error: "Preencha o nome e o endereço." }, 400);
      return reply({ candidates: customerDuplicateCandidates(state.customers, { name, phone, address }) });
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
    const orders = state.serviceOrders.filter(row=>matches(row)||matchedCustomerIds.has(row.customerId)).slice(0,50).map(row => ({ id: row.id, client: row.client, service: row.service, address: row.address, duration: row.estimatedDurationMinutes || row.durationMinutes, technicianId: row.employeeId || row.techId, waiting:awaitsFirstVisit(row), date: row.date, time: row.time, tech: row.tech, status: row.status, confirmation: row.appointmentConfirmation || "Pendente" }));
    const technicians = chatAgendaTechnicians(state);
    const requestedModule = String(request.nextUrl.searchParams.get("module") || "");
    const moduleRows = requestedModule && Object.hasOwn(state.moduleRecords,requestedModule) ? state.moduleRecords[requestedModule] : [];
    const records = moduleRows.filter(row => !query || [row.id,row.name,row.client,row.description,row.status,row.date].some(value=>String(value||"").toLocaleLowerCase("pt-BR").includes(query))).slice(0,50).map(row=>({id:row.id,name:row.name||row.description||row.client||row.id,client:row.client,status:row.status,date:row.date}));
    return reply({ modules, customers, orders, technicians, records, limited: true, mode: "local-guided", capabilities: { waiting: hasPermission(access.session,"os.editar") && hasPermission(access.session,"os.visualizar") && hasPermission(access.session,"clientes.visualizar") && !/^(técnico|tecnico|prestador)/i.test(access.session.role), customer: hasPermission(access.session,"clientes.editar") && hasPermission(access.session,"clientes.visualizar"), schedule: hasPermission(access.session,"os.editar") && technicians.length > 0 && !/^(técnico|tecnico|prestador)/i.test(access.session.role), reschedule: hasPermission(access.session,"os.editar") && hasPermission(access.session,"os.visualizar") && hasPermission(access.session,"clientes.visualizar") && technicians.length > 0 && !/^(técnico|tecnico|prestador)/i.test(access.session.role), confirmation: hasPermission(access.session,"os.editar") } });
  } catch { return reply({ error: "Não foi possível consultar os dados da empresa. Atualize a sessão e tente novamente." }, 503); }
}
async function dispatchBudget(request: NextRequest, access: NonNullable<ReturnType<typeof chatAccess>>, body: Record<string, unknown>) {
  if (!hasPermission(access.session, "comercial.editar") || !hasPermission(access.session, "clientes.visualizar"))
    return reply({ error: "Seu perfil não permite enviar orçamentos." }, 403);
  const { phone, budgetId, version, requestId } = body;
  if (typeof phone !== "string" || !/^[1-9]\d{9,14}$/.test(phone) || typeof budgetId !== "string"
      || typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId)) {
    return reply({ error: "Confira a conversa e o orçamento selecionados." }, 400);
  }
  const chat = await readChat(access.companyId, phone);
  if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Conversa indisponível." }, 404);
  if (!access.actor.admin && (!access.actor.writeSectors.includes(chat.sector) || (chat.assignee && chat.assignee !== access.actor.username)))
    return reply({ error: "Seu perfil não permite enviar mensagens nesta conversa." }, 403);
  const prior = chat.messages.find(item => item.id === requestId);
  if (prior) return reply({ message: "Solicitação já registrada. Confira o histórico.", status: prior.status });
  const connection = await evolutionConnection(access.companyId);
  if (!connection || (await evolutionRequestWithConfig(connection.config, "instance/connectionState"))?.instance?.state !== "open")
    return reply({ error: "Conecte o WhatsApp antes de enviar." }, 409);
  const state = await operationalState(request);
  const budget = chatBudgetPreviews(state, phone).find(item => item.id === budgetId);
  if (!budget || budgetVersion(budget) !== version)
    return reply({ error: "O orçamento mudou ou saiu da ficha. Atualize antes de enviar." }, 409);
  const customer = chatCustomerContext(state, phone).customer;
  if (!customer) return reply({ error: "Confira o cliente do orçamento na Gestão." }, 422);
  if (!budget.scopeComplete) return reply({ error: budget.scopeIssue || "Confira o escopo do orçamento na Gestão." }, 422);
  const filename = budgetFilename(budget.id);
  const pdf = budgetPdf(budget, String(customer.name || ""));
  const pdfHash = budgetArchiveHash(pdf);
  const outcome = await runBudgetDispatch({
    change: transform => changeChat(access.companyId, phone, transform),
    requestId, actor: access.actor, filename,
    version: { id: budget.id, version: budgetVersion(budget), sha256: pdfHash },
    text: ["Orçamento " + budget.id, budget.reference].filter(Boolean).join(" · "),
    archive: async () => archiveBudgetPdf(await archiveDb(access.companyId), budgetArchiveId(access.companyId, phone, requestId), pdfHash, pdf),
    recheck: async () => {
      const latestState = await operationalState(request);
      const latestCustomer = chatCustomerContext(latestState, phone).customer;
      if (!latestCustomer || latestCustomer.id !== customer.id || latestCustomer.name !== customer.name) return false;
      const latest = chatBudgetPreviews(latestState, phone).find(item => item.id === budgetId);
      return Boolean(latest && budgetVersion(latest) === version);
    },
    send: caption => sendBudgetDocument((path, payload) => evolutionRequestWithConfig(connection.config, path, payload), phone, filename, pdf, caption),
  });
  switch (outcome) {
    case "conflict": return reply({ error: "Esta solicitação pertence a outra operação ou revisão. Confira a ficha." }, 409);
    case "failed": return reply({ error: "O WhatsApp informou falha na entrega deste orçamento. Confira o histórico." }, 409);
    case "duplicate": return reply({ message: "Solicitação já registrada. Confira o histórico." });
    case "archive-failed": return reply({ error: "O PDF não pôde ser guardado. O envio foi interrompido." }, 503);
    case "blocked": return reply({ error: "O acesso, a autorização de envio ou a proposta mudou. Atualize a ficha." }, 409);
    case "accepted": return reply({ status: outcome, message: "PDF aceito pelo servidor. A entrega depende de confirmação do WhatsApp." });
    default: return reply({ status: outcome, message: "Envio sem confirmação. Confira o histórico antes de tentar novamente." });
  }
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
    if (body?.kind === "sendBudgetPdf") return await dispatchBudget(request, access, body);
    if (body?.kind === "agendaAvailability") {
      try { actionPermission(access, "schedule"); }
      catch { return reply({ error: "Seu perfil não permite consultar horários da equipe." }, 403); }
      const {phone,date,from,to,duration,technicianId,specialty,address,travelMinutes} = body;
      const secondTechnicianId = body.secondTechnicianId ?? "";
      if (![phone,date,from,to,duration,technicianId,specialty,address,travelMinutes].every(value => typeof value === "string") ||
        typeof secondTechnicianId !== "string" || !/^55\d{10,11}$/.test(phone)) return reply({ error: "Consulta de agenda inválida." }, 400);
      const chat = await readChat(access.companyId, phone);
      if (!chat || !canReadChat(access.actor, chat)) return reply({ error: "Conversa indisponível." }, 404);
      const state = await operationalState(request);
      const candidates = chatAgendaTechnicians(state, specialty);
      if (![technicianId, ...(secondTechnicianId ? [secondTechnicianId] : [])].every(id => candidates.some(row => row.id === id))) {
        return reply({ error: "Selecione um técnico disponível para a especialidade indicada." }, 400);
      }
      const travel = travelMinutes || address ? {address,minutes:Number(travelMinutes)} : undefined;
      return reply(chatAgendaAvailability(state, phone, date, from, to, Number(duration), technicianId, new Date(), travel, secondTechnicianId));
    }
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
    const expectedTeam = prepared.record.technicianIds;
    const teamMismatch = Array.isArray(expectedTeam) && JSON.stringify(persisted?.technicianIds) !== JSON.stringify(expectedTeam);
    if (!persisted || persisted.id !== prepared.record.id || teamMismatch || (action.kind === "reschedule" && (persisted.date !== prepared.record.date || persisted.time !== prepared.record.time || persisted.tech !== prepared.record.tech))) return reply({error:"Gravação sem confirmação do registro. Consulte o sistema antes de repetir."},409);
    return reply({ saved: true, recordId: prepared.record.id, message: action.kind === "waiting" ? "OS aberta na fila de primeira visita." : action.kind === "customer" ? "Cliente cadastrado no ProAR." : action.kind === "reschedule" ? "Horário atualizado na mesma OS. Nenhuma mensagem foi enviada." : "Agendamento criado na agenda do ProAR. A confirmação do cliente está pendente." });
  } catch (error) { return reply({ error: error instanceof Error ? error.message : "Ação indisponível." },400); }
}
