import { agendaToday, validAgendaDate } from "./agenda-calendar.ts";
import { type ActionState, uniqueAppointmentCustomer } from "./chatdesk-actions.ts";
import { FIELD_SERVICE_TYPES, technicianCompetencyCandidates } from "./field-service-competencies.ts";

const validTime = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutes = (time: string) => Number(time.slice(0,2))*60 + Number(time.slice(3));
const timeLabel = (value: number) => String(Math.floor(value/60)).padStart(2,"0") + ":" + String(value%60).padStart(2,"0");
const nameKey = (name: unknown) => String(name ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export function chatAgendaTechnicians(state: ActionState, specialty = "") {
  const staff = (state.moduleRecords["Funcionários"] || []).flatMap(row => {
    if (typeof row.id !== "string" || !row.id) return [];
    const name = String(row.name || row.employeeName || row.id);
    return [{id:row.id,name,status:String(row.status ?? ""),serviceCompetencies:row.serviceCompetencies}];
  });
  if (!specialty) return staff.filter(row => !/inativ|arquivad|excluid|bloquead/.test(nameKey(row.status)))
    .map(({id,name}) => ({id,name}));
  if (!FIELD_SERVICE_TYPES.some(type => type === specialty)) throw new Error("Selecione uma especialidade cadastrada.");
  const eligible = new Set(technicianCompetencyCandidates(staff, specialty).eligible);
  return staff.filter(row => eligible.has(row.name.trim())).map(({id,name}) => ({id,name}));
}

type TravelEstimate = { address: string; minutes: number };

export function chatAgendaAvailability(state: ActionState, phone: string, date: string, from: string, to: string, duration: number, technicianId: string, now = new Date(), travel?: TravelEstimate, secondTechnicianId = "") {
  if (!validAgendaDate(date) || date < agendaToday(now) || !validTime.test(from) || !validTime.test(to) ||
      minutes(to) <= minutes(from) || !Number.isInteger(duration) || duration < 15 || duration > 480) {
    throw new Error("Informe data, faixa de horários e duração entre 15 e 480 minutos.");
  }
  const destination = nameKey(travel?.address).replace(/\s+/g, " ");
  if (travel && (!destination || destination.length > 300 || !Number.isInteger(travel.minutes) || travel.minutes < 1 || travel.minutes > 240)) {
    throw new Error("Informe o endereço da visita e uma estimativa de deslocamento entre 1 e 240 minutos.");
  }
  const customer = uniqueAppointmentCustomer(state.customers, phone);
  if (!customer || /inativ|excluid|arquivad/.test(nameKey(customer.status))) throw new Error("Vincule um cadastro ativo à conversa.");
  const ids = secondTechnicianId ? [technicianId, secondTechnicianId] : [technicianId];
  const staff = state.moduleRecords["Funcionários"] || [];
  if (new Set(ids).size !== ids.length || ids.some(id => !id || staff.filter(row => row.id === id).length !== 1)) {
    throw new Error("Selecione um técnico ativo ou dois técnicos distintos e com cadastro único.");
  }
  const technicians = staff.filter(row => typeof row.id === "string" && ids.includes(row.id) &&
    !/inativ|excluid|arquivad|bloquead/.test(nameKey(row.status)));
  if (technicians.length !== ids.length) throw new Error("Selecione um técnico ativo.");
  const names = technicians.map(row => nameKey(row.name || row.employeeName)).filter(Boolean);
  const customerName = nameKey(customer.name);
  const busy: {start:number; end:number}[] = [];
  for (const order of state.serviceOrders) {
    if (order.date !== date || /cancelad|concluid|finalizad|encerrad|faturad/.test(nameKey(order.status))) continue;
    const linked = [order.employeeId, order.techId, ...(Array.isArray(order.technicianIds) ? order.technicianIds : [])];
    const technicianMatches = ids.some(id => linked.includes(id)) || names.includes(nameKey(order.tech));
    const customerMatches = order.customerId === customer.id || (!order.customerId && customerName && nameKey(order.client) === customerName);
    if (!technicianMatches && !customerMatches) continue;
    if (!validTime.test(String(order.time ?? ""))) return { slots: [], incomplete: true };
    const start = minutes(String(order.time));
    const length = Number(order.estimatedDurationMinutes ?? order.durationMinutes);
    if (!Number.isInteger(length) || length < 1 || start + length > 1440) return { slots: [], incomplete: true };
    const previousAddress = nameKey(order.address).replace(/\s+/g, " ");
    const buffer = travel && technicianMatches && (!previousAddress || previousAddress !== destination) ? travel.minutes : 0;
    busy.push({ start: start-buffer, end: start+length+buffer });
  }
  const slots = [];
  for (let start = minutes(from); start + duration <= minutes(to) && slots.length < 8; start+=15) {
    const end = start+duration;
    if (new Date(date+"T"+timeLabel(start)+":00-03:00") <= now || busy.some(entry => start < entry.end && end > entry.start)) continue;
    slots.push({ start:timeLabel(start), end:timeLabel(end) });
  }
  return { slots, incomplete: false };
}
