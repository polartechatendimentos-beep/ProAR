import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { automationFlows, automationRuns } from "@/db/schema";
import { readSession } from "@/lib/proar-auth";
import { executeFlow, manualEventKey, parseDefinition } from "@/lib/automation-engine";

export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
const fail = (error: string, status: number) => json({ success: false, error }, status);
async function authorized(request: Request) {
  if (!(process.env.JWT_SECRET || process.env.AUTH_SECRET)) return null;
  const session = await readSession(request).catch(() => null);
  if (!session || !["admin", "manager", "superadmin"].includes(session.role) ||
      !Number.isSafeInteger(session.id) || !Number.isSafeInteger(session.companyId) || Number(session.companyId) < 1) return null;
  return { userId: session.id, companyId: Number(session.companyId) };
}
function validId(id: unknown): id is number { return typeof id === "number" && Number.isSafeInteger(id) && id > 0; }
function safeMutation(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return !!request.headers.get("authorization")?.startsWith("Bearer ");
  try { return new URL(origin).host === new URL(request.url).host; } catch { return false; }
}
export async function GET(request: Request) {
  const session = await authorized(request);
  if (!session) return fail("Sessão administrativa com empresa vinculada obrigatória.", 403);
  try {
    const [flows, runs] = await Promise.all([
      db.select().from(automationFlows).where(eq(automationFlows.companyId, session.companyId)).orderBy(desc(automationFlows.id)),
      db.select().from(automationRuns).where(eq(automationRuns.companyId, session.companyId)).orderBy(desc(automationRuns.id)).limit(100)
    ]);
    return json({ success: true, flows, runs });
  } catch (error) { console.error("automation list", error); return fail("Não foi possível carregar a central. Verifique a migração do banco.", 500); }
}
export async function POST(request: Request) {
  const session = await authorized(request);
  if (!session || !safeMutation(request)) return fail("Acesso administrativo não autorizado.", 403);
  let body: Record<string, unknown>;
  try { body = await request.json(); if (!body || typeof body !== "object") throw Error(); } catch { return fail("Requisição inválida.", 400); }
  try {
    if (body.operation === "save") {
      let definition;
      try { definition = parseDefinition(body.definition); } catch (error) { return fail(error instanceof Error ? error.message : "Fluxo inválido.", 400); }
      if (body.id == null) {
        const [flow] = await db.insert(automationFlows).values({ ...definition, companyId: session.companyId, createdBy: session.userId }).returning();
        return json({ success: true, flow }, 201);
      }
      if (!validId(body.id)) return fail("ID inválido.", 400);
      const [flow] = await db.update(automationFlows).set({ ...definition, updatedAt: new Date() })
        .where(and(eq(automationFlows.id, body.id), eq(automationFlows.companyId, session.companyId))).returning();
      return flow ? json({ success: true, flow }) : fail("Fluxo não encontrado.", 404);
    }
    if (body.operation === "test" || body.operation === "run") {
      if (!validId(body.id)) return fail("ID inválido.", 400);
      const [flow] = await db.select().from(automationFlows).where(and(eq(automationFlows.id, body.id), eq(automationFlows.companyId, session.companyId))).limit(1);
      if (!flow) return fail("Fluxo não encontrado.", 404);
      const test = body.operation === "test";
      if (!test && (!flow.enabled || flow.trigger !== "manual")) return fail("Ative um fluxo manual para executá-lo.", 409);
      const payload = { status: typeof body.status === "string" ? body.status.slice(0, 120) : "", cidade: typeof body.cidade === "string" ? body.cidade.slice(0, 120) : "" };
      const run = await executeFlow(flow, payload, manualEventKey(), test ? "test" : "live", session.userId);
      return json({ success: true, run });
    }
    if (body.operation === "resolve") {
      if (!validId(body.id) || !["approve", "reject", "complete"].includes(String(body.decision))) return fail("Decisão inválida.", 400);
      const decision = body.decision;
      const from = decision === "complete" ? "pending_task" : "awaiting_approval";
      const status = decision === "approve" ? "pending_task" : decision === "reject" ? "rejected" : "completed";
      const [run] = await db.update(automationRuns).set({ status, actorId: session.userId, updatedAt: new Date() })
        .where(and(eq(automationRuns.id, body.id), eq(automationRuns.companyId, session.companyId), eq(automationRuns.mode, "live"), eq(automationRuns.status, from))).returning();
      return run ? json({ success: true, run }) : fail("Execução indisponível para esta decisão.", 409);
    }
    return fail("Operação desconhecida.", 400);
  } catch (error) { console.error("automation mutation", error); return fail("Falha ao processar operação.", 500); }
}
