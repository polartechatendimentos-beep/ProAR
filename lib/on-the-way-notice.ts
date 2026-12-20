// "Técnico a caminho": the field app records the departure; the WhatsApp cron
// turns a recent departure into one notice for the customer. Pure helpers only.
type Row = Record<string, unknown>;

export const ON_THE_WAY_STATUS = "Técnico a caminho";
/** A departure older than this is not announced anymore (the technician may already be there). */
export const ON_THE_WAY_NOTICE_WINDOW_MINUTES = 45;
export const ON_THE_WAY_ETA_MAX_MINUTES = 240;

export type OnTheWayNotice = { orderId: string; sourceId: string; to: string; text: string };

const fold = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
const isRow = (value: unknown): value is Row => Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function isOnTheWayStatus(status: unknown) {
  return fold(status) === fold(ON_THE_WAY_STATUS);
}

export function validEtaMinutes(value: unknown): number | null {
  if (value === undefined || value === null || value === "" || value === 0) return null;
  const minutes = Number(value);
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > ON_THE_WAY_ETA_MAX_MINUTES) throw new RangeError(`Informe a previsão de chegada em minutos (1 a ${ON_THE_WAY_ETA_MAX_MINUTES}).`);
  return minutes;
}

function brazilWhatsApp(value: unknown) {
  const raw = String(value ?? "").replace(/\D/g, "");
  if (!raw) return "";
  const number = raw.length === 10 || raw.length === 11 ? `55${raw}` : raw;
  return /^55\d{10,11}$/.test(number) ? number : "";
}

const phoneKeys = ["whatsapp", "whatsappNumber", "clientWhatsapp", "celular", "mobile", "phone", "telefone", "phoneNumber", "contactPhone", "telefoneContato", "customerPhone", "clientPhone", "telefoneCliente"];
function phoneOf(row: Row | undefined) {
  if (!row) return "";
  for (const key of phoneKeys) {
    const number = brazilWhatsApp(row[key]);
    if (number) return number;
  }
  for (const contact of Array.isArray(row.contacts) ? row.contacts : []) {
    if (!isRow(contact)) continue;
    for (const key of ["whatsapp", "celular", "mobile", "phone", "telefone", "number"]) {
      const number = brazilWhatsApp(contact[key]);
      if (number) return number;
    }
  }
  return "";
}

/** The customer is found by id only; a name match could reach the wrong person. */
export function onTheWayCustomer(order: Row, customers: unknown[]) {
  const id = String(order.customerId ?? "").trim();
  if (!id) return undefined;
  const matches = customers.filter((item): item is Row => isRow(item) && String(item.id ?? "") === id);
  return matches.length === 1 ? matches[0] : undefined;
}

export function onTheWayPhone(order: Row, customers: unknown[]) {
  return phoneOf(onTheWayCustomer(order, customers));
}

const spTime = (date: Date) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
const roundTo5 = (ms: number, up: boolean) => { const step = 5 * 60000; return (up ? Math.ceil(ms / step) : Math.floor(ms / step)) * step; };

/** Preserve the original arrival window; never manufacture a later one for an expired estimate. */
export function etaWindow(departedAt: string, etaMinutes: number | null, now = new Date()) {
  if (!etaMinutes) return null;
  const departed = Date.parse(departedAt);
  if (!Number.isFinite(departed)) return null;
  const arrival = departed + etaMinutes * 60000;
  const current = now.getTime();
  if (!Number.isFinite(current) || arrival <= current) return null;
  const from = Math.max(roundTo5(arrival - 10 * 60000, false), roundTo5(current, true));
  const to = roundTo5(arrival + 15 * 60000, true);
  return { from: spTime(new Date(from)), to: spTime(new Date(to)) };
}

function greetingName(order: Row, customer: Row | undefined) {
  const contact = String(customer?.contactName ?? customer?.responsavel ?? "").trim();
  if (contact) return contact.split(" ")[0];
  const document = String(customer?.document ?? customer?.cpfCnpj ?? customer?.cpf ?? "").replace(/\D/g, "");
  if (document.length !== 11) return "";
  const name = String(customer?.name ?? order.client ?? "").trim();
  return name ? name.split(" ")[0] : "";
}

const firstName = (value: unknown) => {
  const name = String(value ?? "").trim();
  return !name || ["nao definido", "a definir", "sem tecnico"].includes(fold(name)) ? "" : name.split(" ")[0];
};

export function onTheWayText(input: { greeting: string; company: string; technician: string; orderNumber: string; window: { from: string; to: string } | null }) {
  const hello = input.greeting ? `Olá, ${input.greeting}!` : "Olá!";
  const who = input.technician ? `O técnico ${input.technician}` : "Nosso técnico";
  const lines = [
    `${hello} Aqui é a ${input.company || "equipe de atendimento"}.`,
    `${who} está a caminho para o seu atendimento (OS ${input.orderNumber}).`,
  ];
  if (input.window) lines.push(`Previsão de chegada: entre ${input.window.from} e ${input.window.to}.`);
  lines.push("Se não houver ninguém no local, é só responder esta mensagem.");
  return lines.join("\n");
}

/**
 * Orders whose departure was recorded in the last ON_THE_WAY_NOTICE_WINDOW_MINUTES and that still
 * wait for the technician. sourceId is unique per departure, so the send queue never repeats one.
 */
export function onTheWayNotices(state: { serviceOrders?: unknown[]; customers?: unknown[] } | null | undefined, company: string, now = new Date()): OnTheWayNotice[] {
  const notices: OnTheWayNotice[] = [];
  const customers = Array.isArray(state?.customers) ? state!.customers! : [];
  for (const order of Array.isArray(state?.serviceOrders) ? state!.serviceOrders! : []) {
    if (!isRow(order) || typeof order.id !== "string" || !order.id) continue;
    if (!isOnTheWayStatus(order.status) || order.checkInAt || order.onTheWayNotice === false) continue;
    const departedAt = String(order.onTheWayAt ?? "");
    const departed = Date.parse(departedAt);
    if (!Number.isFinite(departed)) continue;
    const age = now.getTime() - departed;
    if (age < -60000 || age > ON_THE_WAY_NOTICE_WINDOW_MINUTES * 60000) continue;
    const customer = onTheWayCustomer(order, customers);
    if (customer?.whatsappOptOut === true || order.whatsappOptOut === true) continue;
    const to = phoneOf(customer);
    if (!to) continue;
    let eta: number | null = null;
    try { eta = validEtaMinutes(order.onTheWayEtaMinutes); } catch { eta = null; }
    const text = onTheWayText({
      greeting: greetingName(order, customer),
      company: company.slice(0, 120),
      technician: firstName(order.tech),
      orderNumber: String(order.number ?? order.osNumber ?? order.id).slice(0, 40),
      window: etaWindow(departedAt, eta, now),
    });
    notices.push({ orderId: order.id, sourceId: `on-the-way:${order.id}:${departedAt}`, to, text });
  }
  return notices;
}
