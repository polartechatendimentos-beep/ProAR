import { NextResponse } from "next/server";
import { and, asc, eq, gte, lte, notInArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { licitacoes, ordensServico, works } from "@/db/schema";
import { readSession } from "@/lib/proar-auth";

export const dynamic = "force-dynamic";
const LIMIT = 100;
const ROLES = new Set(["Administrador", "Gerência", "superadmin", "manager"]);
const headers = { "Cache-Control": "private, no-store" };
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers });

/** Read-only monitoring. Never modifies orders, contracts or customer records. */
export async function GET(request: Request) {
  try {
    // Do not allow the application's development authentication fallback here.
    if (!(process.env.JWT_SECRET || process.env.AUTH_SECRET)) {
      return reply({ success: false, error: "Autenticação segura ainda não configurada." }, 503);
    }
    const session = await readSession(request).catch(() => null);
    if (!session) return reply({ success: false, error: "Entre no sistema para consultar os alertas." }, 401);
    if (!ROLES.has(session.role)) return reply({ success: false, error: "Acesso restrito à gestão." }, 403);
    const companyId = session.companyId;
    if (typeof companyId !== "number" || !Number.isSafeInteger(companyId) || companyId < 1) {
      return reply({ success: false, error: "Sessão sem empresa válida. Entre novamente." }, 403);
    }
    const now = new Date();
    const until = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const [orders, projects, deadlines] = await Promise.all([
      db.select({ id: ordensServico.id, reference: ordensServico.numeroTarefa, due: ordensServico.dataAgendamento, status: ordensServico.status })
        .from(ordensServico).where(and(eq(ordensServico.companyId, companyId),
          lte(ordensServico.dataAgendamento, now), isNull(ordensServico.checkIn),
          notInArray(ordensServico.status, ["Concluído", "Cancelado"])))
        .orderBy(asc(ordensServico.dataAgendamento)).limit(LIMIT + 1),
      db.select({ id: works.id, reference: works.codigo, due: works.previsaoTermino, status: works.status })
        .from(works).where(and(eq(works.companyId, companyId), eq(works.status, "em_andamento"),
          lte(works.previsaoTermino, now), isNull(works.dataConclusao)))
        .orderBy(asc(works.previsaoTermino)).limit(LIMIT + 1),
      db.select({ id: licitacoes.id, reference: licitacoes.titulo, due: licitacoes.dataFimProposta, status: licitacoes.status })
        .from(licitacoes).where(and(eq(licitacoes.companyId, companyId), eq(licitacoes.status, "em_andamento"),
          gte(licitacoes.dataFimProposta, now), lte(licitacoes.dataFimProposta, until)))
        .orderBy(asc(licitacoes.dataFimProposta)).limit(LIMIT + 1),
    ]);
    return reply({ success: true, checkedAt: now.toISOString(), companyId, limit: LIMIT, groups: [
      { key: "os", label: "OS com horário vencido e sem check-in", truncated: orders.length > LIMIT, items: orders.slice(0, LIMIT) },
      { key: "obras", label: "Obras em andamento com previsão vencida", truncated: projects.length > LIMIT, items: projects.slice(0, LIMIT) },
      { key: "contratos", label: "Propostas de licitação vencendo em 7 dias", truncated: deadlines.length > LIMIT, items: deadlines.slice(0, LIMIT) },
    ] });
  } catch {
    return reply({ success: false, error: "Não foi possível consultar os dados operacionais. Tente novamente." }, 500);
  }
}
