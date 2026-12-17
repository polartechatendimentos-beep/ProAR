import { NextRequest, NextResponse } from "next/server";
import { databaseFetch, masterDatabaseConfig } from "../../../../lib/supabase-rest";
import { requirePermission, sessionCompany } from "../../../../lib/permissions";
import { npsCompanyPrefix, summarizeNps, type NpsAnswer } from "../../../../lib/service-order-nps";

export const dynamic = "force-dynamic";
const privateHeaders = { "Cache-Control": "private, no-store" };
const safe = (value: unknown) => String(value || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120);

/** Respostas da pesquisa de satisfação feitas pelos clientes no link de acompanhamento da OS (somente leitura). */
export async function GET(request: NextRequest) {
  const auth = requirePermission(request, "os.visualizar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status, headers: privateHeaders });
  const scope = sessionCompany(auth.session);
  if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status, headers: privateHeaders });
  const { url, key } = masterDatabaseConfig();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503, headers: privateHeaders });
  const prefix = npsCompanyPrefix(scope.companyId);
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=like.${encodeURIComponent(prefix)}*&select=payload&order=updated_at.desc&limit=500`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível carregar as avaliações." }, { status: 502, headers: privateHeaders });
  const rows = await response.json() as { payload?: Partial<NpsAnswer> & { companyId?: string } }[];
  const answers = rows.map(row => row.payload).filter((payload): payload is Partial<NpsAnswer> & { companyId?: string } => Boolean(payload) && payload!.companyId === safe(scope.companyId))
    .map(payload => ({ orderId: String(payload.orderId || ""), client: String(payload.client || ""), service: String(payload.service || ""), score: Number(payload.score), comment: String(payload.comment || ""), category: payload.category ?? "detrator", answeredAt: String(payload.answeredAt || "") }))
    .filter(answer => Number.isInteger(answer.score) && answer.score >= 0 && answer.score <= 10);
  return NextResponse.json({ summary: summarizeNps(answers), answers: answers.slice(0, 50) }, { headers: privateHeaders });
}
