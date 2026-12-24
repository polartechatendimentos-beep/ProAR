import { validAgendaDate } from "./agenda-calendar.ts";
import { nextPmocDate } from "./technical-compliance.ts";
import type { PmocVisitPlan } from "./pmoc-visit-monitor.ts";

type Row=Record<string,unknown>;
export function pmocEquipmentMatches(plan: Pick<PmocVisitPlan,"customerId"|"unitId"|"sectorId"|"roomId">, equipment: Row): boolean {
  if (!plan.customerId || equipment.customerId !== plan.customerId || !String(equipment.id||"") || /inativ|cancelad|arquivad/i.test(String(equipment.status||""))) return false;
  for (const key of ["unitId","sectorId","roomId"] as const) {
    if (plan[key] && equipment[key] !== plan[key]) return false;
  }
  return true;
}
export function pmocPlanReadiness(plan: PmocVisitPlan, customers: readonly {id:string}[], equipment: readonly Row[], today: string): string[] {
  const issues: string[]=[];
  if (!plan.customerId || !customers.some(customer=>customer.id===plan.customerId)) issues.push("Selecione o cliente cadastrado.");
  if (!plan.startsAt || !validAgendaDate(plan.startsAt)) issues.push("Informe a data real de início do plano.");
  if (plan.lastServiceAt && (!validAgendaDate(plan.lastServiceAt) || plan.lastServiceAt>today || (!!plan.startsAt && plan.lastServiceAt<plan.startsAt))) issues.push("Confira a data da última execução registrada.");
  if (!nextPmocDate(plan)) issues.push("Defina uma periodicidade válida para calcular o calendário.");
  if (plan.expiresAt && (!validAgendaDate(plan.expiresAt) || plan.expiresAt<today || (!!plan.startsAt && plan.expiresAt<plan.startsAt))) issues.push("Revise a vigência do plano.");
  if (!plan.technicalResponsible?.trim()) issues.push("Informe o responsável técnico confirmado.");
  const equipmentIds=Array.isArray(plan.equipmentIds)?plan.equipmentIds:[];
  if (!equipmentIds.length) issues.push("Vincule ao menos um equipamento cadastrado.");
  else if (equipmentIds.some(id=>!equipment.some(item=>item.id===id&&pmocEquipmentMatches(plan,item)))) issues.push("Confira os equipamentos: todos precisam pertencer ao cliente e local do plano.");
  return issues;
}
