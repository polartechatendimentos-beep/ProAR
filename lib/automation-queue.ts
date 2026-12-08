import { and, asc, eq, lte, inArray } from "drizzle-orm";
import { db } from "@/db";
import { automationEvents, automationFlows } from "@/db/schema";
import { executeFlow } from "@/lib/automation-engine";

const MAX_ATTEMPTS = 5;
const LEASE_MS = 5 * 60 * 1000;
type Event = typeof automationEvents.$inferSelect;

async function finish(event: Event, status: string, lastError: string | null, delayMs = 0) {
  await db.update(automationEvents).set({ status, lastError, nextAttemptAt: new Date(Date.now() + delayMs), updatedAt: new Date() })
    .where(and(eq(automationEvents.id,event.id),eq(automationEvents.status,"pending"),eq(automationEvents.attempts,event.attempts)));
}
export async function processAutomationQueue(companyId?: number, limit = 15) {
  const now = new Date();
  const pending = await db.select().from(automationEvents).where(and(
    eq(automationEvents.status,"pending"), lte(automationEvents.nextAttemptAt,now),
    companyId === undefined ? undefined : eq(automationEvents.companyId,companyId)
  )).orderBy(asc(automationEvents.nextAttemptAt),asc(automationEvents.id)).limit(Math.max(1,Math.min(limit,25)));
  const result = { claimed:0, processed:0, retry:0, failed:0 };
  for (const candidate of pending) {
    if (candidate.attempts >= MAX_ATTEMPTS) {
      await finish(candidate,"failed","Limite de tentativas atingido após interrupção.");
      result.failed++;
      continue;
    }
    const [event] = await db.update(automationEvents).set({
      attempts:candidate.attempts+1,nextAttemptAt:new Date(Date.now()+LEASE_MS),updatedAt:new Date()
    }).where(and(eq(automationEvents.id,candidate.id),eq(automationEvents.attempts,candidate.attempts),
      eq(automationEvents.status,"pending"),lte(automationEvents.nextAttemptAt,now))).returning();
    if (!event) continue;
    result.claimed++;
    try {
      const payload = event.payload as Record<string,unknown>;
      const ids = Array.isArray(payload.flowIds) ? payload.flowIds.filter((id): id is number => typeof id === "number" && Number.isSafeInteger(id)) : [];
      if (ids.length) {
        const flows = await db.select().from(automationFlows).where(and(eq(automationFlows.companyId,event.companyId),
          eq(automationFlows.trigger,event.trigger),eq(automationFlows.enabled,true),inArray(automationFlows.id,ids)));
        for (const flow of flows) await executeFlow(flow,payload,event.eventKey,"live",event.actorId ?? undefined);
      }
      await finish(event,"processed",null);
      result.processed++;
    } catch(error) {
      console.error("automation event failed",event.id,error);
      const exhausted = event.attempts >= MAX_ATTEMPTS;
      await finish(event,exhausted?"failed":"pending","Falha na execução; consulte o log do servidor.",Math.min(60,2 ** event.attempts)*60*1000);
      if (exhausted) result.failed++; else result.retry++;
    }
  }
  return result;
}
