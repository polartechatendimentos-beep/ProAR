import type { ServiceIntake } from "./chatdesk-local";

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
  for (const field of steps[service]) {
    const value = String(intake?.[field] ?? "").trim();
    const [label, question] = questions[field];
    if (value) recorded.push({label, value});
    else if (!next) next = question;
  }
  return {recorded, next};
}
