import { uppercaseRegistrationText } from "./registration-uppercase.ts";

/** Deliberately bounded local commands. Incoming WhatsApp text is never executed. */
export type ActionRow = Record<string, unknown>;
export type ActionState = { customers: ActionRow[]; serviceOrders: ActionRow[]; moduleRecords: Record<string, ActionRow[]>; _revision?: number };
export type DeskAction = { kind: "customer" | "waiting" | "schedule" | "reschedule" | "confirmation"; fields: string[]; firstVisitOnly?: boolean };
const digits = (value: unknown) => String(value || "").replace(/\D/g, "");
export function actionPhone(value: unknown) {
  let phone = digits(value);
  if (phone.length === 10 || phone.length === 11) phone = `55${phone}`;
  if (!/^55\d{10,11}$/.test(phone)) throw new Error("Informe um telefone brasileiro com DDD.");
  return phone;
}
export function parseDeskAction(command: string): DeskAction {
  if (command.length > 2500) throw new Error("Comando muito longo.");
  const [verb, ...fields] = command.split("|").map(value => value.trim());
  const verbs = { cadastrar: "customer", aguardar: "waiting", agendar: "schedule", reagendar: "reschedule", programar: "reschedule", confirmar: "confirmation" } as const;
  const kind = Object.hasOwn(verbs,verb.toLowerCase()) ? verbs[verb.toLowerCase() as keyof typeof verbs] : undefined;
  if (!kind) throw new Error("Use cadastrar, agendar, reagendar ou confirmar, separando os campos por |.");
  const count = kind === "waiting" ? 4 : kind === "customer" ? 3 : kind === "schedule" ? 7 : kind === "reschedule" ? 5 : 1;
  const withExtraField = (kind === "schedule" || kind === "reschedule") && fields.length === count + 1;
  if ((!withExtraField && fields.length !== count) || fields.some(value => !value || value.length > 500)) throw new Error("Preencha todos os campos do modelo de comando.");
  return verb.toLowerCase() === "programar" ? { kind, fields, firstVisitOnly:true } : { kind, fields };
}
const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
const beforeVisit = (row: ActionRow) => !row.startedAt && !row.checkInAt && !row.checkOutAt;
const confirmableStatus = (row: ActionRow) => beforeVisit(row) && ["agendada", "reagendada", "cliente confirmado"].includes(normalize(row.status));
function futureSlot(row: ActionRow, now: Date) {
  const date = String(row.date || ""), time = String(row.time || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  const start = new Date(`${date}T${time}:00-03:00`);
  return start > now && new Date(`${date}T12:00:00Z`).toISOString().slice(0,10) === date;
}
const closedOrder = (row: ActionRow) => /cancelad|concluid|finalizad|encerrad|faturad/.test(normalize(row.status));
export function awaitsFirstVisit(order: ActionRow) {
  return normalize(order.status) === "aberta" && !order.date && !order.time && !order.startedAt && !order.checkInAt && !order.checkOutAt;
}
export function savedDeskAction(state: ActionState, action: DeskAction, requestId: string) {
  if (action.kind === "customer") return state.customers.find(row => row.id === `CLI-CHAT-${requestId}`);
  if (action.kind === "schedule" || action.kind === "waiting") return state.serviceOrders.find(row => row.id === `OS-CHAT-${requestId}`);
  if (action.kind === "reschedule") return state.serviceOrders.find(row => row.id === action.fields[0] && row.chatdeskScheduleRequestId === requestId);
}
export function prepareDeskAction(state: ActionState, action: DeskAction, requestId: string, now = new Date()): { next: ActionState; record: ActionRow; replay: boolean; summary: string; phone?: string } {
  if (!/^[a-f0-9-]{36}$/i.test(requestId)) throw new Error("Solicitação inválida.");
  const next = structuredClone(state);
  const id = `${action.kind === "customer" ? "CLI" : "OS"}-CHAT-${requestId}`;
  const replay = savedDeskAction(next, action, requestId);
  if (replay) return { next, record: replay, replay: true, summary: `Já registrado: ${replay.id}` };
  if (action.kind === "customer") {
    const [rawName, rawPhone, address] = action.fields;
    const name = uppercaseRegistrationText(rawName);
    if (name.length < 3 || name.length > 150) throw new Error("Informe o nome completo do cliente (3 a 150 caracteres).");
    const phone = actionPhone(rawPhone);
    const existing = next.customers.find(row => [row.phone, row.whatsapp].some(value => value && actionPhoneSafe(value) === phone));
    if (existing) throw new Error(`Este telefone já pertence ao cliente ${existing.id}. Use o cadastro existente.`);
    const record = { id, name, legalName: name, phone, whatsapp: phone, address, doc: "", contact: name, units: 0, status: "Ativo", createdAt: now.toISOString(), source: "Central de atendimento", changeReason: "Cadastro solicitado pelo assistente operacional" };
    next.customers.push(record);
    return { next, record, replay: false, summary: `Cadastrar ${name} • ${phone} • ${address}. CPF/CNPJ não informado; cadastro inicial para atendimento.` };
  }
  if (action.kind === "waiting") {
    const [customerId, service, address, priority] = action.fields;
    const customer = next.customers.find(row => row.id === customerId);
    if (!customer || /inativ/i.test(String(customer.status))) throw new Error("Selecione um cliente ativo.");
    if (!["Baixa","Normal","Alta","Urgente"].includes(priority)) throw new Error("Escolha a prioridade da visita.");
    const duplicate = next.serviceOrders.find(row => row.customerId === customerId && awaitsFirstVisit(row)
      && normalize(row.service) === normalize(service) && normalize(row.address) === normalize(address));
    if (duplicate) throw new Error(`Este serviço já aguarda agendamento para o endereço na OS ${duplicate.id}.`);
    const record = { id, customerId, client:customer.name, service, address, priority, status:"Aberta", tone:"blue",
      date:"", time:"", tech:"", createdAt:now.toISOString(), source:"Central de atendimento", changeReason:"Entrada na fila de primeira visita" };
    next.serviceOrders.push(record);
    return { next, record, replay:false, summary:`Abrir OS na fila de primeira visita para ${customer.name} • ${service} • ${address} • prioridade ${priority}. A data e a equipe serão definidas no agendamento.` };
  }
  if (action.kind === "confirmation") {
    const order = next.serviceOrders.find(row => row.id === action.fields[0]);
    if (!order || !confirmableStatus(order)) throw new Error("Selecione uma OS já agendada ou reagendada e ainda não iniciada.");
    if (normalize(order.status) === "cliente confirmado" || normalize(order.appointmentConfirmation) === "confirmado") throw new Error("O cliente já confirmou este horário. Não envie outro pedido.");
    if (normalize(order.appointmentConfirmation) === "reagendamento solicitado") throw new Error("O cliente pediu reagendamento. Atualize o horário da mesma OS antes de solicitar confirmação.");
    const customer = next.customers.find(row => row.id === order.customerId);
    if (!customer || /inativ/i.test(String(customer.status))) throw new Error("Agendamento sem cliente ativo vinculado. Corrija a OS antes do envio.");
    const phone = actionPhone(customer.whatsapp || customer.phone);
    if(uniqueAppointmentCustomer(next.customers,phone)?.id !== customer.id) throw new Error("Mais de um cliente usa este WhatsApp. Confira o cadastro antes de solicitar a confirmação.");
    if (!futureSlot(order, now)) throw new Error("A OS precisa ter data e horário futuros válidos.");
    const service = String(order.service || "").trim(), address = typeof order.address === "string" ? order.address.trim() : "";
    if (!service || !address) throw new Error("Preencha o serviço e o endereço na OS antes de solicitar confirmação.");
    const message = `Olá, ${customer.name}! Seu atendimento de ${service} está agendado para ${String(order.date).split("-").reverse().join("/")} às ${order.time}, em ${address}. Podemos confirmar sua presença? Responda CONFIRMAR ${order.id} ou REAGENDAR ${order.id}. Para não receber mensagens, responda SAIR.`;
    return { next, record: order, replay: false, summary: message, phone };
  }
  const moving = action.kind === "reschedule";
  const existing = moving ? next.serviceOrders.find(row => row.id === action.fields[0]) : undefined;
  const firstVisit = Boolean(existing && awaitsFirstVisit(existing));
  if (action.firstVisitOnly && !firstVisit) throw new Error("Esta OS saiu da espera. Atualize a ficha antes de programar a visita.");
  if (moving && !firstVisit && (!existing || !confirmableStatus(existing))) {
    throw new Error("Selecione uma OS agendada, reagendada ou confirmada. Não é possível reprogramar uma OS encerrada ou em execução por aqui.");
  }
  const [targetId, date, time, rawDuration, tech, service, address] = action.fields;
  const customerId = moving ? existing?.customerId : targetId;
  const customer = next.customers.find(row => row.id === customerId);
  if (!customer || /inativ/i.test(String(customer.status))) throw new Error("Cliente ativo não encontrado. Use o ID exibido na consulta ou corrija o vínculo da OS.");
  if (customer.financialStatus === "Bloqueado" || customer.billingBlocked === true) throw new Error("O cliente está bloqueado financeiramente. Solicite a liberação antes de criar ou alterar a OS.");
  const start = new Date(`${date}T${time}:00-03:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isFinite(start.getTime()) || new Date(`${date}T12:00:00Z`).toISOString().slice(0,10) !== date || start <= now) throw new Error("Informe uma data e um horário futuros válidos (horário de Brasília).");
  const durationMinutes = Number(rawDuration);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 480) throw new Error("Duração deve estar entre 15 e 480 minutos.");
  const employees = next.moduleRecords["Funcionários"] || [];
  const active = employees.filter(row => !/inativ|arquivad|excluid|bloquead/.test(normalize(row.status)));
  const byId = active.filter(row => row.id === tech);
  const matches = byId.length ? byId : active.filter(row => [row.name, row.employeeName].some(value => normalize(value) === normalize(tech)));
  if (matches.length !== 1) throw new Error("Técnico ativo não encontrado de forma única. Selecione pelo ID na consulta.");
  const employee = matches[0];
  const techName = String(employee.name || employee.employeeName || employee.id);
  const previousTeam = Array.isArray(existing?.technicianIds) ? existing.technicianIds : [];
  const previousLead = existing?.employeeId || existing?.techId;
  const retainedTeam = previousTeam.filter(id => id !== existing?.employeeId && id !== existing?.techId);
  // When the selected lead already belongs to the crew, exchange roles in that crew.
  const secondaryIds = moving
    ? [...new Set(retainedTeam.flatMap(id => id !== employee.id ? [id] : previousLead ? [previousLead] : []))]
    : action.fields.slice(7);
  const team = [employee, ...secondaryIds.map(id => {
    const matches = active.filter(row => row.id === id);
    if (matches.length !== 1 || id === employee.id) throw new Error("Selecione profissionais ativos e distintos para a equipe.");
    return matches[0];
  })];
  const teamIds = team.map(member => member.id);
  const teamNames = team.map(member => normalize(member.name || member.employeeName || member.id));
  const teamLabel = team.map(member => String(member.name || member.employeeName || member.id)).join(" e ");
  const minute = (value: unknown) => { const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value || "")); return match ? Number(match[1])*60 + Number(match[2]) : NaN; };
  const from = minute(time), to = from + durationMinutes;
  if (to > 1440) throw new Error("O atendimento precisa terminar no mesmo dia.");
  const uniqueCustomerName = next.customers.filter(row => normalize(row.name) === normalize(customer.name)).length === 1;
  const sameCustomer = (row: ActionRow) => row.customerId ? row.customerId === customerId : uniqueCustomerName && normalize(row.client) === normalize(customer.name);
  if (!moving) {
    const duplicate = next.serviceOrders.find(row => !closedOrder(row) && sameCustomer(row) && row.date === date && row.time === time && normalize(row.service) === normalize(service));
    if (duplicate) throw new Error(`Já existe uma OS para este cliente, serviço e horário: ${duplicate.id}. Use Reagendar OS existente para alterar a programação.`);
  } else if (existing!.date === date && existing!.time === time && (existing!.employeeId || existing!.techId ? (existing!.employeeId || existing!.techId) === employee.id : normalize(existing!.tech) === normalize(techName)) && Number(existing!.estimatedDurationMinutes || existing!.durationMinutes) === durationMinutes) {
    throw new Error("A OS já está programada com esses dados. Nenhuma alteração é necessária.");
  }
  const conflict = next.serviceOrders.find(order => {
    if (order.id === existing?.id || order.date !== date || closedOrder(order)) return false;
    const assigned = [order.employeeId, order.techId, ...(Array.isArray(order.technicianIds) ? order.technicianIds : [])];
    const sharedVehicle = typeof existing?.vehicleId === "string" && existing.vehicleId.trim() !== "" && existing.vehicleId === order.vehicleId;
    const sharedTechnician = assigned.some(id => !!id && teamIds.includes(id)) ||
      (!order.employeeId && !order.techId && teamNames.includes(normalize(order.tech)));
    if (!sharedVehicle && !sharedTechnician && !sameCustomer(order)) return false;
    const start = minute(order.time);
    const duration = Number(order.estimatedDurationMinutes ?? order.durationMinutes);
    if (!Number.isFinite(start) || !Number.isInteger(duration) || duration <= 0 || start + duration > 1440)
      throw new Error(`Revise o horário e a duração de ${order.id} antes de agendar esta equipe, veículo ou cliente.`);
    return from < start + duration && to > start;
  });
  if (conflict) throw new Error(`Conflito de agenda com ${conflict.id}. Escolha outro horário.`);
  const timing = { ...(teamIds.length > 1 || previousTeam.length ? {technicianIds:teamIds} : {}), tech: techName, employeeId: employee.id, techId: employee.id, date, time, durationMinutes, estimatedDurationMinutes: durationMinutes, tone: "blue", avatar: techName.slice(0,2).toUpperCase(), appointmentConfirmation: "Pendente" };
  if (existing) {
    const oldSlot = `${String(existing.date || "").split("-").reverse().join("/")} ${existing.time || ""}`.trim();
    const sameSlot = existing.date === date && existing.time === time;
    const reason = action.fields[5];
    const status = firstVisit ? "Agendada" : sameSlot && existing.status === "Cliente confirmado" ? existing.status : "Reagendada";
    const timeline = Array.isArray(existing.timeline) ? existing.timeline : [];
    const newSlot = date.split("-").reverse().join("/") + " às " + time;
    const record = { ...existing, ...timing, appointmentConfirmation: sameSlot ? (existing.appointmentConfirmation || "Pendente") : "Pendente", ...(!firstVisit && !sameSlot ? { previousVisitDate: existing.date, previousVisitTime: existing.time, appointmentScheduleRevision: requestId, appointmentConfirmedAt: null, appointmentReplyMessageId: null } : {}), status, chatdeskScheduleRequestId: requestId,
      changeReason: reason || "Programação alterada pela Central de atendimento",
      timeline: [...timeline, {id:"reschedule:" + requestId, createdAt:now.toISOString(), previousStatus:existing.status,
        status, technician:teamLabel, internalNote: firstVisit ? `Primeira visita programada para ${newSlot} (${durationMinutes} min).${reason ? " Motivo: " + reason : ""}` : `Reprogramação de ${oldSlot || "horário a definir"} para ${newSlot} (${durationMinutes} min).${reason ? " Motivo: " + reason : ""}`,
        customerVisible:false, whatsappQueued:false}],
     };
    next.serviceOrders = next.serviceOrders.map(row => row.id === existing.id ? record : row);
    return { next, record, replay: false, summary: `${firstVisit ? "Programar primeira visita da" : "Reagendar"} ${existing.id} • ${customer.name} • ${existing.service || "Serviço já cadastrado"} • de ${oldSlot || "horário a definir"} para ${date.split("-").reverse().join("/")} às ${time} (${durationMinutes} min) • ${teamLabel}. ${reason ? "Motivo: " + reason + ". " : ""}A mesma OS será preservada. Nenhuma mensagem será enviada.` };
  }
  const record = { id, customerId, client: customer.name, unit: "", service, ...timing, address, status: "Agendada", createdAt: now.toISOString(), source: "Central de atendimento", changeReason: "Agendamento solicitado pelo assistente operacional" };
  next.serviceOrders.push(record);
  return { next, record, replay: false, summary: `Agendar ${customer.name} • ${service} • ${date.split("-").reverse().join("/")} às ${time} (${durationMinutes} min) • ${teamLabel} • ${address}. Confirmação do cliente pendente.` };
}
function actionPhoneSafe(value: unknown) { try { return actionPhone(value); } catch { return ""; } }
function customersByPhone(customers: readonly ActionRow[], phone: string) {
  return phone ? customers.filter(row => [row.whatsapp,row.phone].some(value=>actionPhoneSafe(value)===phone)) : [];
}
export function customerDuplicateCandidates(customers: readonly ActionRow[], draft: { name: string; phone: string; address: string }) {
  const name = normalize(draft.name), address = normalize(draft.address), phone = actionPhone(draft.phone);
  const nameWords = [...new Set(name.split(" ").filter(word => word.length > 2))];
  const addressTerms = address.split(" ").filter(word => word.length > 3
    && !["rua", "avenida", "numero", "bairro"].includes(word));
  return customers.flatMap(row => {
    const existingName = normalize(row.name), existingAddress = normalize(row.address);
    const samePhone = [row.phone, row.whatsapp].some(value => actionPhoneSafe(value) === phone);
    const sameName = name.length >= 3 && name === existingName;
    const existingNameWords = new Set(existingName.split(" "));
    const similarName = nameWords.length > 1 && nameWords.filter(word => existingNameWords.has(word)).length >= 2;
    const existingAddressWords = new Set(existingAddress.split(" "));
    const similarAddress = address.length >= 5 && (address === existingAddress || new Set(
      addressTerms.filter(word => existingAddressWords.has(word)),
    ).size >= 2);
    const reasons = [
      samePhone && "Mesmo telefone ou WhatsApp",
      sameName ? "Mesmo nome" : similarName && "Nome parecido",
      similarAddress && "Endereço igual ou parecido",
    ].filter((reason): reason is string => Boolean(reason));
    if (!reasons.length || typeof row.id !== "string") return [];
    return [{
      id: row.id, name: String(row.name || ""), phone: String(row.phone || row.whatsapp || ""),
      address: String(row.address || ""), status: String(row.status || ""),
      reasons, samePhone, score: Number(samePhone) * 8 + Number(sameName) * 4 + Number(similarName) * 2 + Number(similarAddress),
    }];
  }).sort((first, second) => second.score - first.score || first.id.localeCompare(second.id))
    .slice(0, 8).map(({score: _score, ...candidate}) => candidate);
}

export function chatCustomerAddressFromCep(current: string, result: { street?: string; neighborhood?: string; city?: string; state?: string; zipCode: string }) {
  if (current.trim()) return current;
  return [result.street, result.neighborhood, [result.city, result.state].filter(Boolean).join(" / "), result.zipCode]
    .filter(Boolean).join(", ").slice(0, 500);
}

export function uniqueAppointmentCustomer(customers: readonly ActionRow[], phone: string) {
  const matches = customersByPhone(customers,actionPhoneSafe(phone));
  return matches.length === 1 && matches[0].id ? matches[0] : undefined;
}
export function parseAppointmentReply(text: string) {
  const match = /^(CONFIRMAR|REAGENDAR)\s+#?(OS-[A-Z0-9-]{1,90})$/i.exec(text.trim());
  return match ? { orderId: match[2].toUpperCase(), status: match[1].toUpperCase() === "CONFIRMAR" ? "Confirmado" : "Reagendamento solicitado" } : null;
}
export function appointmentSource(order: ActionRow) { return `appointment:${order.id}:${order.date}:${order.time}${order.appointmentScheduleRevision ? `:${order.appointmentScheduleRevision}` : ""}`; }
export function appointmentReplyAllowed(order: ActionRow, customer: ActionRow | undefined, phone: string, eventAt: string, job: ActionRow | undefined, now = new Date()) {
  const event = Date.parse(eventAt), sent = Date.parse(String(job?.createdAt || ""));
  return Boolean(customer && customer.id === order.customerId && !/inativ/i.test(String(customer.status)) && actionPhoneSafe(customer.whatsapp || customer.phone) === phone && confirmableStatus(order) && job?.status === "accepted" && job.sourceId === appointmentSource(order) && Number.isFinite(event) && Number.isFinite(sent) && event >= sent && event <= now.getTime()+300000 && now.getTime()-event < 86400000 && futureSlot(order, now));
}

export function chatCustomerContext(state: ActionState, rawPhone: string, filters: {unit?: string; equipmentId?: string} = {}, now = new Date()) {
  const matches = customersByPhone(state.customers, actionPhone(rawPhone));
  if (matches.length !== 1) return {customer:null, ambiguous:matches.length>1, orders:[], equipment:[], units:[], equipmentOptions:[], sharedAddresses:[], materialPending:[], waitingVisits:[], visitUpdates:[], upcoming:[], orderCount:0, equipmentCount:0, filteredOrderCount:0};
  const customer = matches[0];
  const customerName = normalize(customer.name);
  const uniqueName = Boolean(customerName) && state.customers.filter(row => normalize(row.name) === customerName).length === 1;
  const belongs = (row: ActionRow) => row.customerId ? row.customerId===customer.id : uniqueName && row.client===customer.name;
  const orders = state.serviceOrders.filter(belongs);
  const equipment = (state.moduleRecords.Equipamentos || []).filter(belongs);
  const unitName = (row: ActionRow) => typeof row.unit === "string" ? row.unit.trim() : "";
  const units = Array.from(new Set([...orders, ...equipment].map(unitName).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
  const equipmentOptions = equipment.flatMap(row => typeof row.id === "string" && row.id ? [{id:row.id, name:row.name, serialNumber:row.serialNumber}] : []);
  const selectedEquipment = filters.equipmentId && equipment.find(row => row.id === filters.equipmentId);
  const foreignEquipment = filters.equipmentId && !selectedEquipment && (state.moduleRecords.Equipamentos || []).some(row => row.id === filters.equipmentId);
  const linkedEquipment = (row: ActionRow) => Array.isArray(row.equipmentIds) && row.equipmentIds.length ? row.equipmentIds : [row.equipmentId];
  const filteredOrders = orders.filter(row =>
    (!filters.unit || filters.unit === unitName(row)) &&
    (!filters.equipmentId || (!foreignEquipment && linkedEquipment(row).includes(filters.equipmentId))));
  const orderSlot = (row: ActionRow) => `${row.date || ""} ${row.time || ""}`;
  filteredOrders.sort((a,b) => orderSlot(b).localeCompare(orderSlot(a)));
  // Noon in São Paulo keeps the calendar date stable across month and year boundaries.
  const today = now.toLocaleDateString("sv-SE", {timeZone:"America/Sao_Paulo"});
  const tomorrow = new Date(Date.parse(today + "T12:00:00-03:00") + 86400000).toISOString().slice(0,10);
  type SiteVisit = {id:string; date:string; time:string; service:string};
  const sites = new Map<string, {address:string; unit:string; visits:SiteVisit[]}>();
  for (const row of filteredOrders) {
    const address = typeof row.address === "string" ? row.address.trim() : "";
    if (!address || !confirmableStatus(row) || !futureSlot(row,now)) continue;
    const unit = unitName(row);
    const key = JSON.stringify([address.toLocaleLowerCase("pt-BR").replace(/\s+/g," "), row.unitId || unit]);
    const group = sites.get(key) ?? {address, unit, visits:[]};
    group.visits.push({id:String(row.id), date:String(row.date), time:String(row.time), service:String(row.service || "")});
    sites.set(key,group);
  }
  const sharedAddresses = [...sites.values()].filter(group=>group.visits.length > 1);
  for (const group of sharedAddresses) group.visits.reverse();
  const materialPending = filteredOrders.filter(row =>
    ["aguardando peca","aguardando material","aguardando pecas","aguardando materiais"].includes(normalize(row.status))
  ).map(row => ({id:String(row.id), service:String(row.service || ""), unit:unitName(row), status:String(row.status)}));
  const visitUpdates = filteredOrders.filter(row => {
    if (row.date !== today || row.startedAt || row.checkInAt || row.checkOutAt) return false;
    const onWay = normalize(row.status) === "tecnico a caminho";
    return onWay || (confirmableStatus(row) && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(row.time))
      && new Date(today + "T" + row.time + ":00-03:00") < now);
  }).reverse().map(row => ({
    id:String(row.id), service:String(row.service || ""), date:today, time:String(row.time || ""),
    onWay:normalize(row.status) === "tecnico a caminho",
  }));
  const projectOrder = (row: ActionRow) => ({id:row.id,executionAddress:typeof row.address === "string" ? row.address.trim() : "",service:row.service,status:row.status,date:row.date,time:row.time,unit:row.unit,sector:row.sector,room:row.room,
    scheduleHistory: Array.isArray(row.timeline) ? row.timeline.filter(entry =>
      typeof entry?.id === "string" && entry.id.startsWith("reschedule:") &&
      typeof entry.internalNote === "string" && /^(Reprogramação de |Primeira visita programada para )/.test(entry.internalNote)
    ).map(entry => ({id:entry.id, description:entry.internalNote})).reverse() : [],
    recordedParts: normalize(row.status) === "concluida" && Array.isArray(row.catalogItems)
      ? row.catalogItems.flatMap(item => item?.kind === "Produto" && typeof item.name === "string" && item.name.trim()
        && typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity > 0
        ? [{name: item.name.trim(), quantity: item.quantity}] : [])
      : [],
    accessRequest: confirmableStatus(row) && futureSlot(row,now)
      ? `Para a visita de ${String(row.date).split("-").reverse().join("/")} às ${row.time}, pode confirmar ${row.address ? "se o endereço é " + String(row.address).trim() : "o endereço completo"}? Quem poderá receber a equipe no local? Se houver portaria ou instruções para a entrada, por favor nos avise.`
      : undefined,
    visitMessage: confirmedVisitMessage(row, now),
    previousVisit: row.appointmentScheduleRevision && row.previousVisitDate && row.previousVisitTime
      ? {date:String(row.previousVisitDate), time:String(row.previousVisitTime)} : undefined,
    whatsappConfirmedAt: row.customerId === customer.id && row.appointmentConfirmation === "Confirmado"
      && typeof row.appointmentReplyMessageId === "string" && row.appointmentReplyMessageId.trim()
      && typeof row.appointmentConfirmedAt === "string" && Number.isFinite(Date.parse(row.appointmentConfirmedAt))
      ? row.appointmentConfirmedAt : undefined,
    needsConfirmationTomorrow: row.date === tomorrow && confirmableStatus(row)
      && normalize(row.status) !== "cliente confirmado" && ["", "pendente"].includes(normalize(row.appointmentConfirmation)),

  });
  // Include completed visits outside the five-row history shown on the card.
  const completed = filteredOrders.filter(row => normalize(row.status) === "concluida");
  function completionTime(row: ActionRow) {
    const checkout = typeof row.checkOutAt === "string" ? Date.parse(row.checkOutAt) : NaN;
    if (Number.isFinite(checkout)) return checkout;
    const scheduled = Date.parse(String(row.date) + "T" + (row.time || "00:00") + ":00-03:00");
    return Number.isFinite(scheduled) ? scheduled : -Infinity;
  }
  completed.sort((a,b) => completionTime(b) - completionTime(a));
  const equipmentTechnicians = new Map<string, {key:string; name:string; visits:number; latestOrder:string}>();
  if (filters.equipmentId && equipmentOptions.some(option => option.id === filters.equipmentId)) {
    const names = new Map((state.moduleRecords["Funcionários"] || []).map(row => [row.id, row.name || row.employeeName]));
    for (const order of completed) {
      const primary = order.employeeId || order.techId;
      const identifiers = [primary, ...(Array.isArray(order.technicianIds) ? order.technicianIds : [])];
      const ids = [...new Set(identifiers.filter((id): id is string => typeof id === "string" && !!id.trim()))];
      for (const id of ids.length ? ids : [""]) {
        const label = (id && names.get(id)) || ((!id || id === primary) && order.tech);
        if (typeof label !== "string" || !label.trim()) continue;
        const key = id ? "id:" + id : "nome:" + label.trim().toLocaleLowerCase("pt-BR");
        const prior = equipmentTechnicians.get(key);
        if (prior) prior.visits++;
        else equipmentTechnicians.set(key, {key, name:label.trim(), visits:1, latestOrder:String(order.id)});
      }
    }
  }
  const defects = new Map<string, {description:string; orders:string[]}>();
  if (selectedEquipment) {
    for (const row of filteredOrders) {
      if (linkedEquipment(row).length !== 1 || !row.assistance || typeof row.assistance !== "object") continue;
      const report = (row.assistance as ActionRow).reportedDefect;
      if (typeof report !== "string" || !normalize(report) || typeof row.id !== "string") continue;
      const key = normalize(report);
      const entry = defects.get(key) ?? {description:report.trim(), orders:[] as string[]};
      if (!entry.orders.includes(row.id)) entry.orders.push(row.id);
      defects.set(key,entry);
    }
  }
  const repeatedDefects = [...defects.values()].filter(entry => entry.orders.length > 1);
  const maintenance = equipment.flatMap(row => {
    const date = row.nextMaintenanceDate;
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today) return [];
    const time = Date.parse(date + "T12:00:00Z");
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== date) return [];
    if ((filters.unit && unitName(row) !== filters.unit) || (filters.equipmentId && row.id !== filters.equipmentId)) return [];
    return [{date, name:String(row.name || row.id), unit:unitName(row)}];
  }).sort((a,b) => a.date.localeCompare(b.date));
  const addressHistory: {orderId:string; address:string; date:string}[] = [];
  const observedAddresses = new Set<string>();
  const roomHistory: {orderId:string; unit:string; room:string; date:string}[] = [];
  if (selectedEquipment) {
    for (const row of completed) {
      if (linkedEquipment(row).length !== 1) continue;
      const address = typeof row.address === "string" ? row.address.trim() : "";
      const addressKey = normalize(address);
      if (addressKey && !observedAddresses.has(addressKey)) {
        observedAddresses.add(addressKey);
        addressHistory.push({orderId:String(row.id), address, date:String(row.date || "")});
      }
      if (typeof row.room !== "string" || !row.room.trim()) continue;
      const room = row.room.trim();
      const unit = unitName(row);
      const previous = roomHistory.at(-1);
      if (previous && previous.room === room && previous.unit === unit) continue;
      roomHistory.push({orderId:String(row.id), unit, room, date:String(row.date || "")});
    }
  }
  const latest = completed[0];
  const latestCompleted = latest ? {
    id: String(latest.id), service: String(latest.service || ""), unit: unitName(latest),
    date: String(latest.date || ""), tech: typeof latest.tech === "string" ? latest.tech.trim() : "",
  } : undefined;
  const priorities = ["Urgente", "Alta", "Normal", "Baixa"];
  const waitingVisits = filteredOrders.filter(awaitsFirstVisit).map(row => {
    const priority = priorities.find(value => normalize(value) === normalize(row.priority)) || "Normal";
    return { ...projectOrder(row), priority, duration:Number(row.estimatedDurationMinutes || row.durationMinutes) || 60 };
  }).sort((a,b) => priorities.indexOf(a.priority) - priorities.indexOf(b.priority));
  const tomorrowVisits = filteredOrders.filter(row => row.date === tomorrow && confirmableStatus(row) && futureSlot(row, now)).reverse()
    .flatMap(row => {
      const reply = normalize(row.appointmentConfirmation);
      const changeRequested = reply === "reagendamento solicitado";
      if (!changeRequested && (normalize(row.status) === "cliente confirmado" || !["", "pendente"].includes(reply))) return [];
      return [{id:String(row.id), time:String(row.time || ""), unit:unitName(row), changeRequested}];
    });
  const upcoming = filteredOrders.filter(row=>beforeVisit(row) && !closedOrder(row) && futureSlot(row,now)).reverse().slice(0,3).map(projectOrder);
  return {
    customer:{id:customer.id,name:customer.name,address:customer.address,phone:customer.phone},
    ambiguous:false, orderCount:orders.length, equipmentCount:equipment.length, filteredOrderCount:filteredOrders.length,
    unitQuestion: units.length > 1 ? "Qual unidade precisa de atendimento? Pode informar o nome ou o endereço da unidade?" : undefined,
    nextMaintenance:maintenance[0], repeatedDefects, tomorrowVisits, roomHistory, addressHistory, units, equipmentOptions, sharedAddresses, materialPending, waitingVisits, visitUpdates, upcoming, latestCompleted, equipmentTechnicians:[...equipmentTechnicians.values()], orders:filteredOrders.slice(0,5).map(projectOrder),
    equipment:(filters.equipmentId ? equipment.filter(row => row.id === filters.equipmentId) : equipment).slice(0,5).map(row=>({id:row.id,name:row.name,brand:row.brand,model:row.model,capacityBtus:row.capacityBtus,serialNumber:row.serialNumber})),
  };
}

export function confirmedVisitMessage(order: ActionRow, now: Date) {
  const status = normalize(order.status);
  const confirmed = status === "cliente confirmado" || (["agendada", "reagendada"].includes(status)
    && normalize(order.appointmentConfirmation) === "confirmado");
  if (normalize(order.appointmentConfirmation) === "reagendamento solicitado") return undefined;
  if (!confirmed || !beforeVisit(order) || !futureSlot(order, now)) return undefined;
  const date = String(order.date).split("-").reverse().join("/");
  return `Sua visita está confirmada para ${date} às ${order.time} (horário de Brasília).`;
}

export function queueVisitNotice(
  state: Pick<ActionState, "customers" | "serviceOrders">,
  chat: { phone: string; orderId?: string; queueActivity?: { incoming?: { text: string; at: string } } },
  now: Date,
) {
  const incoming = chat.queueActivity?.incoming;
  const today = now.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  if (!incoming || !Number.isFinite(Date.parse(incoming.at)) || Date.parse(incoming.at) > now.getTime()
    || new Date(incoming.at).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }) !== today) return;
  const words = normalize(incoming.text);
  const changeTerms = /\b(?:cancelar|cancele|cancelamento|reagendar|reagende|reagendamento|remarcar|remarque|remarcacao|desmarcar|desmarque)\b/g;
  const clauses = incoming.text.split(/[.!?;,\n]|\b(?:mas|porém|contudo)\b/iu).map(normalize);
  const request = clauses.some(clause => Array.from(clause.matchAll(changeTerms)).some(match => {
    const prefix = clause.slice(0, match.index).trimEnd();
    return !/\b(?:nao|nem|sem)(?: (?:quero|desejo|preciso|pretendo|precisa|precisamos|solicito|solicitar|de|o|a))*$/.test(prefix);
  }));
  const references = new Set(incoming.text.toUpperCase().match(/\bOS-[A-Z0-9]+(?:-[A-Z0-9]+)*\b/g) || []);
  if (references.size > 1) return;
  const [reference] = references;
  if (!request && !reference && !/\b(?:visita|agendamento|horario|tecnico)\b/.test(words)) return;
  const customer = uniqueAppointmentCustomer(state.customers, chat.phone);
  if (!customer) return;
  const orderId = reference || (chat.orderId ? chat.orderId.trim().replace(/^#/, "").toUpperCase() : "");
  const visits = state.serviceOrders.filter(order => order.customerId === customer.id
    && (!orderId || String(order.id).trim().replace(/^#/, "").toUpperCase() === orderId)
    && order.date === today && beforeVisit(order) && !closedOrder(order) && futureSlot(order, now));
  if (visits.length !== 1) return;
  const order = visits[0];
  const startsAt = new Date(`${today}T${order.time}:00-03:00`).toISOString();
  return { startsAt, requestedChange: Boolean(request) };
}

export function queueLinkedUnit(state: Pick<ActionState, "customers" | "serviceOrders">, chat: {phone: string; orderId?: string}) {
  if (!chat.orderId) return;
  const customer = uniqueAppointmentCustomer(state.customers, chat.phone);
  if (!customer) return;
  const orders = state.serviceOrders.filter(order => order.id === chat.orderId);
  if (orders.length !== 1 || orders[0].customerId !== customer.id) return;
  const unit = orders[0].unit;
  return typeof unit === "string" ? unit.replace(/\s+/g, " ").trim().slice(0,100) || undefined : undefined;
}

function validBudgetInstallments(raw: unknown) {
  if (raw == null) return true;
  if (!Array.isArray(raw)) return false;
  let totalCents = 0;
  for (const installment of raw) {
    const value = installment?.value;
    if (typeof value !== "number") return false;
    const cents = Math.round(value * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0) return false;
    totalCents += cents;
    if (!Number.isSafeInteger(totalCents)) return false;
  }
  return true;
}

function budgetScopeIssue(items: unknown) {
  if (items == null) return undefined;
  if (!Array.isArray(items)) return "Corrija a lista de itens do orçamento na Gestão.";
  const index = items.findIndex(item => typeof item?.description !== "string" || !item.description.trim());
  if (index >= 0) return "Preencha a descrição do item " + (index + 1) + " do orçamento na Gestão.";
}

export function chatBudgetPreviews(state: ActionState, phone: string, canReadOrders = false, comparisonHistory = false) {
  const customer = uniqueAppointmentCustomer(state.customers, phone);
  if (!customer) return [];
  const ordersByBudget = new Map<string, string[]>();
  for (const order of canReadOrders ? state.serviceOrders : []) {
    if (order.customerId !== customer.id || typeof order.sourceBudgetId !== "string" || typeof order.id !== "string") continue;
    const ids = ordersByBudget.get(order.sourceBudgetId) || [];
    if (!ids.includes(order.id)) ordersByBudget.set(order.sourceBudgetId, [...ids, order.id]);
  }
  const active = (row: ActionRow) => !/substituid|cancelad/.test(normalize(row.status));
  const ordered = (state.moduleRecords?.["Orçamentos"] || [])
    .filter(row => row.customerId === customer.id && typeof row.id === "string" && (comparisonHistory || active(row))
      && typeof row.value === "number" && Number.isFinite(row.value) && row.value >= 0 && validBudgetInstallments(row.paymentInstallments))
    .sort((first, second) => String(second.date || "").localeCompare(String(first.date || "")))
  const recent = ordered.slice(0, comparisonHistory ? 20 : 5);
  if (comparisonHistory) {
    const linked = new Set(ordered.filter(active).slice(0, 5).map(row => row.alternativeToBudgetId));
    for (const row of ordered.slice(20)) {
      if (linked.delete(row.id)) recent.push(row);
    }
  }
  return recent.map(row => {
      const scopeIssue = budgetScopeIssue(row.purchaseItems);
      return {
        id: String(row.id),
        reference: typeof row.reference === "string" ? row.reference : "",
        ...(typeof row.alternativeToBudgetId === "string" && (state.moduleRecords["Orçamentos"] || [])
          .some(source => source.id === row.alternativeToBudgetId && source.customerId === customer.id)
          ? { alternativeToBudgetId: row.alternativeToBudgetId } : {}),
        validUntil: typeof row.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.endDate) ? row.endDate : "",
        total: row.value as number,
        ...(typeof row.discount === "number" && Number.isFinite(row.discount) && row.discount > 0 ? { discount: row.discount } : {}),
        scopeComplete: !scopeIssue,
        ...(scopeIssue ? {scopeIssue} : {}),
        paymentMethod: typeof row.paymentMethod === "string" ? row.paymentMethod : "",
        orderIds: ordersByBudget.get(String(row.id)) || [],
        scope: (Array.isArray(row.purchaseItems) ? row.purchaseItems : [])
          .flatMap(item => typeof item?.description === "string" ? [{
            description: item.description,
            quantity: typeof item.quantity === "number" && Number.isFinite(item.quantity) ? item.quantity : null,
            unit: typeof item.unitOfMeasure === "string" ? item.unitOfMeasure : "",
            unitValue: typeof item.unitValue === "number" && Number.isFinite(item.unitValue) && item.unitValue >= 0 ? item.unitValue : null,
            priceRule: typeof item.priceRule === "string" ? item.priceRule : "",
            ...(item.kind === "Serviço" && item.optional === true ? { optional: true } : {}),
            ...(typeof item.discountPercent === "number" && Number.isFinite(item.discountPercent) &&
              item.discountPercent > 0 && item.discountPercent <= 100 ? { discountPercent: item.discountPercent } : {}),
          }] : []),
        installments: (Array.isArray(row.paymentInstallments) ? row.paymentInstallments : [])
          .flatMap(item => typeof item?.value === "number" && Number.isFinite(item.value) && item.value > 0 ? [Math.round(item.value * 100)] : []),
      };
    });
}
