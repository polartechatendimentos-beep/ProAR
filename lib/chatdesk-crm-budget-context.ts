import { updateServiceIntake, type ChatMessage, type ServiceIntake } from "./chatdesk-local.ts";

const fields = {
  site: "Local informado",
  room: "Ambiente",
  address: "Endereço informado",
  district: "Bairro",
  city: "Cidade",
  appliance: "Aparelho",
  capacity: "Capacidade",
} satisfies Partial<Record<keyof ServiceIntake, string>>;

export function crmBudgetContext(messages: ChatMessage[], source: ChatMessage, service: string, until: number, now: Date) {
  const started = Date.parse(source.at);
  const end = Math.min(started + 24 * 60 * 60_000, now.getTime());
  const relevant = messages.filter(message => {
    const at = Date.parse(message.at);
    return at >= started && at <= end && at < until;
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, 100);
  let intake: ServiceIntake | undefined;
  for (const event of relevant) {
    if (event.direction === "in") intake = updateServiceIntake(intake, relevant, event.id);
  }
  if (!intake || (intake.service && intake.service !== service)) return [];
  const facts = intake;
  return (Object.keys(fields) as Array<keyof typeof fields>).flatMap(field => {
    const text = facts[field]?.replace(/\s+/g, " ").trim().slice(0, 160);
    return text ? [{ field, label: fields[field], text }] : [];
  });
}
