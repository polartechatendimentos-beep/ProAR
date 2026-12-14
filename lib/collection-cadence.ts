// Régua de cobrança: para cada conta a receber em aberto, a etapa do dia e a mensagem pronta
// para o atendente enviar pelo WhatsApp. Referência: lembretes de vencimento e controle de
// inadimplentes do Conta Azul. Nada é enviado automaticamente: o link abre o WhatsApp com o
// texto preenchido e a pessoa decide se envia.

export type CadenceStage = "Lembrete D-3" | "Vence hoje" | "Atraso D+3" | "Atraso D+10" | "Atraso D+30";
export type CadenceTitle = { id: string; name?: string; client?: string; customerId?: string; transactionType?: string; status?: string; value?: number; settledValue?: number; date?: string; dueDate?: string; category?: string };
export type CadenceCustomer = { id?: string; name: string; phone?: string; whatsapp?: string };
export type CadenceItem = {
  titleId: string; client: string; stage: CadenceStage; dueDate: string; daysFromDue: number;
  openValue: number; phone: string | null; message: string; whatsappUrl: string | null;
};

const stages: { stage: CadenceStage; from: number; to: number }[] = [
  { stage: "Lembrete D-3", from: -3, to: -1 },
  { stage: "Vence hoje", from: 0, to: 0 },
  { stage: "Atraso D+3", from: 1, to: 9 },
  { stage: "Atraso D+10", from: 10, to: 29 },
  { stage: "Atraso D+30", from: 30, to: 120 },
];

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const validDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T00:00:00Z`));
const money = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brDate = (iso: string) => iso.split("-").reverse().join("/");
const firstName = (name: string) => (name.trim().split(/\s+/)[0] || "").toLocaleLowerCase("pt-BR").replace(/^./, letter => letter.toLocaleUpperCase("pt-BR"));

export function whatsappNumber(...values: Array<string | undefined>) {
  for (const value of values) {
    const digits = String(value || "").replace(/\D/g, "");
    if (/^55\d{10,11}$/.test(digits)) return digits;
    if (/^\d{10,11}$/.test(digits)) return `55${digits}`;
  }
  return null;
}

const isPayable = (title: CadenceTitle) => title.transactionType === "Pagar" || (!title.transactionType && /pagar|compra|fornecedor/i.test(`${title.name || ""} ${title.category || ""}`));

export function cadenceMessage(stage: CadenceStage, input: { client: string; company: string; value: number; dueDate: string; reference: string }) {
  const hello = `Olá, ${firstName(input.client) || "tudo bem"}! Aqui é da ${input.company}.`;
  const what = `${input.reference} no valor de ${money(input.value)}, com vencimento em ${brDate(input.dueDate)}`;
  switch (stage) {
    case "Lembrete D-3": return `${hello} Passando para lembrar: ${what}. Se precisar do boleto ou da chave Pix, é só responder aqui.`;
    case "Vence hoje": return `${hello} Hoje vence ${what}. Se já pagou, pode desconsiderar e, se puder, envie o comprovante por aqui.`;
    case "Atraso D+3": return `${hello} Não identificamos o pagamento de ${what}. Pode ter sido só um esquecimento. Precisa que reenviemos o boleto ou a chave Pix?`;
    case "Atraso D+10": return `${hello} ${what.replace(/^./, letter => letter.toLocaleUpperCase("pt-BR"))} segue em aberto. Podemos combinar uma data ou uma forma de pagamento que fique melhor para você?`;
    case "Atraso D+30": return `${hello} Precisamos regularizar ${what}, em aberto há mais de 30 dias. Responda por aqui para combinarmos uma negociação.`;
  }
}

/** Contas a receber com saldo, na etapa da régua correspondente ao dia (fuso de São Paulo informado em `today`). */
export function collectionCadence(titles: readonly CadenceTitle[], customers: readonly CadenceCustomer[], today: string, company: string): CadenceItem[] {
  if (!validDay(today)) return [];
  const todayNumber = dayNumber(today);
  const items: CadenceItem[] = [];
  for (const title of titles) {
    if (isPayable(title) || /cancelad|recebida$|paga$/i.test(String(title.status || ""))) continue;
    const openValue = Math.round((Number(title.value || 0) - Number(title.settledValue || 0)) * 100) / 100;
    const dueDate = String(title.dueDate || title.date || "");
    if (openValue <= 0 || !validDay(dueDate)) continue;
    const daysFromDue = todayNumber - dayNumber(dueDate);
    const stage = stages.find(row => daysFromDue >= row.from && daysFromDue <= row.to)?.stage;
    if (!stage) continue;
    const client = String(title.client || "Cliente");
    const customer = customers.find(row => (title.customerId && row.id === title.customerId) || row.name === client);
    const phone = whatsappNumber(customer?.whatsapp, customer?.phone);
    const reference = String(title.name || "sua conta").replace(/^Conta a receber\s*•\s*/i, "a conta ");
    const message = cadenceMessage(stage, { client, company, value: openValue, dueDate, reference });
    items.push({ titleId: title.id, client, stage, dueDate, daysFromDue, openValue, phone, message, whatsappUrl: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(message)}` : null });
  }
  return items.sort((a, b) => b.daysFromDue - a.daysFromDue || a.client.localeCompare(b.client));
}
