import type { ChatMessage, ComplaintRecord, ServiceIntake } from "./chatdesk-local";

const questions = {
  applianceCount: ["Quantidade", "Quantos aparelhos precisam de atendimento?"],
  capacity: ["Capacidade", "Qual é a capacidade em BTUs do aparelho?"],
  infrastructure: ["Infraestrutura", "Já existe tubulação de cobre no local da instalação?"],
  appliance: ["Equipamento", "Qual é a marca e o modelo do equipamento?"],
  symptom: ["Sintoma", "O que acontece quando você liga o equipamento?"],
  faultFrequency: ["Frequência", "O problema acontece sempre ou de vez em quando?"],
  site: ["Unidade", "Qual é a unidade que precisa de atendimento?"],
  room: ["Ambiente", "Em qual sala ou ambiente estão os aparelhos?"],
  address: ["Endereço", "Qual é o endereço onde o serviço será realizado?"],
  preference: ["Preferência", "Qual período é melhor para receber nossa equipe?"],
} as const;
type Field = keyof typeof questions;

export const intakeServices = ["Instalação", "Higienização", "Defeito", "PMOC", "Orçamento"] as const;
export type IntakeService = typeof intakeServices[number];
const steps: Record<IntakeService, Field[]> = {
  "Instalação": ["capacity", "infrastructure", "address", "preference"],
  "Higienização": ["applianceCount", "appliance", "address", "preference"],
  "Defeito": ["symptom", "faultFrequency", "appliance", "address"],
  "PMOC": ["site", "applianceCount", "room", "address"],
  "Orçamento": ["appliance", "applianceCount", "capacity", "address"],
};

export function guidedIntake(service: IntakeService, intake?: ServiceIntake) {
  const recorded: {label: string; value: string}[] = [];
  let next = "";
  const answeredQuestions: {question:string;label:string}[] = [];
  for (const field of steps[service]) {
    const raw = field === "symptom" ? intake?.symptom || intake?.operatingSymptom || intake?.leakReport : intake?.[field];
    const value = String(raw ?? "").trim();
    const [label, question] = questions[field];
    if (value) {
      recorded.push({label, value});
      answeredQuestions.push({question, label});
    }
    else if (!next) next = question;
  }
  return {recorded, next, answeredQuestions};
}

export function repeatedDraftFields(draft: string, answers: {question:string; label:string}[]) {
  const normalize = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const words = " " + normalize(draft) + " ";
  return answers.filter(answer => words.includes(" " + normalize(answer.question) + " ")).map(answer => answer.label);
}

export function equipmentRoomQuestion(intake?: ServiceIntake) {
  if (intake?.multipleAppliancesReported) return "Qual serviço precisa ser feito em cada aparelho e em qual ambiente ele está?";
  if (!intake?.applianceCount || intake.applianceCount < 2) return "";
  return "Em qual ambiente está cada um dos " + intake.applianceCount +
    " aparelhos? Se puder, identifique cada um pelo modelo ou pela capacidade.";
}

export function intakeHandoffSummary(intake?: ServiceIntake) {
  if (!intake) return "";
  const fields: [keyof ServiceIntake, string][] = [
    ["service", "Serviço"], ["site", "Unidade"], ["room", "Ambiente"], ["address", "Endereço"],
    ["district", "Bairro"], ["city", "Cidade"], ["applianceCount", "Quantidade de aparelhos"],
    ["appliance", "Equipamento"], ["capacity", "Capacidade"], ["infrastructure", "Infraestrutura"],
    ["symptom", "Relato"], ["operatingSymptom", "Funcionamento"], ["faultFrequency", "Frequência"],
    ["since", "Desde quando"], ["errorCode", "Código informado"], ["leakReport", "Vazamento relatado"],
    ["serviceReturn", "Retorno"], ["entryPermission", "Acesso"], ["siteHours", "Horário do local"],
    ["preference", "Preferência de horário"],
  ];
  const lines = fields.flatMap(([key, label]) => {
    const value = intake[key];
    return (typeof value === "string" && value.trim()) || typeof value === "number"
      ? [label + ": " + String(value).trim()] : [];
  });
  if (intake.multipleAppliancesReported) lines.push("Aparelhos em ambientes distintos: conferir o serviço de cada um");
  if (intake.labelInaccessible) lines.push("Etiqueta inacessível");
  if (intake.urgent) lines.push("Prioridade sinalizada na triagem");
  if (intake.pending?.length) lines.push("A confirmar: " + intake.pending.join(", "));
  return lines.length ? ["Resumo da triagem", ...lines].join("\n") : "";
}

export function differentConversationUnit(site: string | undefined, selected: string) {
  const fold = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  return Boolean(site?.trim() && selected.trim() && fold(site) !== fold(selected));
}

export function transferDraft(messages: ChatMessage[], intake?: ServiceIntake) {
  const excerpt = (value: string, limit: number) => {
    const compact = value.trim().replace(/\s+/g, " ");
    return compact.length <= limit ? compact : compact.slice(0, limit - 1).trimEnd() + "…";
  };
  const lines: string[] = [];
  if (intake?.service) lines.push("Serviço informado: " + excerpt(intake.service, 90));
  if (intake?.symptom) lines.push("Relato da triagem: " + excerpt(intake.symptom, 120));
  const inbound = messages.filter(m => m.direction === "in" && m.text.trim());
  const latest = inbound.at(-1);
  if (latest) lines.push("Última mensagem do cliente: " + excerpt(latest.text, 230));
  const outbound = messages.findLast(m => m.direction === "out" && m.text.trim() &&
    (m.deliveryStatus === "delivered" || m.deliveryStatus === "read"));
  if (outbound) lines.push("Última resposta com entrega confirmada: " + excerpt(outbound.text, 180));
  if (intake?.pending?.length) lines.push("A confirmar: " + excerpt(intake.pending.join(", "), 150));
  return lines.join("\n");
}

const complaintReplies: Record<ComplaintRecord["category"], {short:string; detail:string}> = {
  "Execução": {short:"Vou conferir a ordem de serviço com a equipe técnica.", detail:"A equipe precisa avaliar o relato e a intervenção registrada para confirmar a causa e orientar o próximo passo."},
  "Atraso": {short:"Vou consultar o andamento da visita com a equipe responsável.", detail:"Vou conferir a programação e se há uma previsão atualizada para informar a você."},
  "Cobrança": {short:"Vou conferir a cobrança com o financeiro.", detail:"Vou comparar os valores do documento com as condições registradas no atendimento e solicitar a conferência de qualquer diferença."},
  "Comunicação": {short:"Vou revisar o histórico para identificar a informação que ficou pendente.", detail:"Com essa informação, vou consultar o setor responsável e trazer a orientação pelo atendimento."}
};

export function complaintDraft(category: ComplaintRecord["category"], detailed: boolean) {
  const reply = complaintReplies[category];
  if (!reply) return "";
  const opening = "Entendi sua reclamação. " + reply.short;
  return detailed ? opening + " " + reply.detail : opening;
}
