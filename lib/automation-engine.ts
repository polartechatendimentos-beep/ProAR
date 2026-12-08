import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { automationFlows, automationRuns } from "@/db/schema";
import { randomUUID } from "node:crypto";

export const triggers = ["manual", "obra.criada", "licitacao.criada", "documento.cadastrado", "checklist.criado"] as const;
export type Trigger = typeof triggers[number];
export type Condition = { field: "always" | "status" | "cidade" | "uf" | "risco" | "tipo"; equals: string };
export type Action = { kind: "task" | "approval"; title: string; detail: string };
export type Definition = { name: string; trigger: Trigger; condition: Condition; action: Action; enabled: boolean };
export function parseDefinition(input: unknown): Definition {
  if (!input || typeof input !== "object") throw new Error("Fluxo inválido.");
  const v = input as Record<string, unknown>;
  const c = v.condition as Partial<Condition> | undefined;
  const a = v.action as Partial<Action> | undefined;
  const name = typeof v.name === "string" ? v.name.trim() : "";
  if (!name || name.length > 120 || !triggers.includes(v.trigger as Trigger) ||
      !c || !["always", "status", "cidade", "uf", "risco", "tipo"].includes(c.field || "") ||
      typeof c.equals !== "string" || c.equals.length > 120 ||
      (c.field !== "always" && !c.equals.trim()) ||
      !a || !["task","approval"].includes(a.kind || "") ||
      typeof a.title !== "string" || !a.title.trim() || a.title.length > 160 ||
      typeof a.detail !== "string" || a.detail.length > 1000 ||
      typeof v.enabled !== "boolean") throw new Error("Preencha os campos válidos do fluxo.");
  return { name, trigger: v.trigger as Trigger, condition: { field: c.field!, equals: c.equals.trim() },
    action: { kind: a.kind!, title: a.title.trim(), detail: a.detail.trim() }, enabled: v.enabled };
}
export function matches(condition: Condition, payload: Record<string, unknown>): boolean {
  if (condition.field === "always") return true;
  const value = payload[condition.field];
  return typeof value === "string" && value.trim().toLocaleLowerCase("pt-BR") === condition.equals.trim().toLocaleLowerCase("pt-BR");
}
export async function executeFlow(flow: typeof automationFlows.$inferSelect, payload: Record<string, unknown>,
  eventKey: string, mode: "test" | "live", actorId?: number) {
  if (mode === "live" && !flow.enabled) return null;
  const condition = flow.condition as Condition;
  const action = flow.action as Action;
  const matched = matches(condition, payload);
  const status = !matched ? "ignored" : mode === "test" ? "simulated" : action.kind === "approval" ? "awaiting_approval" : "pending_task";
  const [run] = await db.insert(automationRuns).values({
    companyId: flow.companyId, flowId: flow.id, eventKey, mode, status,
    title: action.title, detail: action.detail, actorId
  }).onConflictDoNothing({ target: [automationRuns.flowId, automationRuns.eventKey] }).returning();
  return run || null;
}
export async function dispatchAutomation(companyId: number, trigger: Trigger, eventKey: string,
  payload: Record<string, unknown>, actorId?: number) {
  const flows = await db.select().from(automationFlows).where(and(eq(automationFlows.companyId, companyId),
    eq(automationFlows.trigger, trigger), eq(automationFlows.enabled, true)));
  return Promise.all(flows.map(flow => executeFlow(flow, payload, eventKey, "live", actorId)));
}
export function manualEventKey() { return "manual:" + randomUUID(); }
