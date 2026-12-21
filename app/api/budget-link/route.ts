import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { databaseFetch, masterDatabaseConfig } from "../../../lib/supabase-rest";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { budgetLinkId, budgetLinkPayload, decideBudget, type BudgetLinkPayload } from "../../../lib/budget-link";

const headers = (key: string) => ({ apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
const brazilDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const publicView = (payload: BudgetLinkPayload) => { const { companyId: _c, budgetId: _b, version: _v, ...rest } = payload; void _c; void _b; void _v; return rest; };

async function byToken(url: string, key: string, token: string) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=like.budgetlink-*&payload->>token=eq.${encodeURIComponent(token)}&select=id,payload`, { headers: headers(key), cache: "no-store" }).catch(() => null);
  if (!response?.ok) return null;
  const rows = await response.json() as { id: string; payload: BudgetLinkPayload }[];
  return rows[0] ?? null;
}
const save = (url: string, key: string, id: string, payload: BudgetLinkPayload) => databaseFetch(`${url}/rest/v1/proar_state?on_conflict=id`, { method: "POST", headers: { ...headers(key), Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ id, payload, updated_at: new Date().toISOString() }) });

/** Público com ?token= (cliente) ou autenticado com ?list=1 (respostas da empresa). */
export async function GET(request: NextRequest) {
  const { url, key } = masterDatabaseConfig();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503 });
  if (request.nextUrl.searchParams.get("list") === "1") {
    const auth = requirePermission(request, "comercial.editar");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const scope = sessionCompany(auth.session);
    if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status });
    const prefix = budgetLinkId(scope.companyId, "").replace(/budget$/, "");
    const response = await databaseFetch(`${url}/rest/v1/proar_state?id=like.${encodeURIComponent(prefix)}*&select=payload`, { headers: headers(key), cache: "no-store" });
    if (!response.ok) return NextResponse.json({ error: "Não foi possível ler as respostas." }, { status: 502 });
    const rows = await response.json() as { payload: BudgetLinkPayload }[];
    return NextResponse.json({ links: rows.map(row => ({ budgetId: row.payload.budgetId, token: row.payload.token, version: row.payload.version, decision: row.payload.decision ?? null })) });
  }
  const token = request.nextUrl.searchParams.get("token")?.trim() || "";
  if (token.length < 20) return NextResponse.json({ error: "Link de orçamento inválido." }, { status: 400 });
  const row = await byToken(url, key, token);
  return row ? NextResponse.json({ budget: publicView(row.payload), today: brazilDay() }) : NextResponse.json({ error: "Orçamento não encontrado ou link desativado." }, { status: 404 });
}

/** Empresa publica (ou atualiza) o link de um orçamento. */
export async function PUT(request: NextRequest) {
  const auth = requirePermission(request, "comercial.editar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { url, key } = masterDatabaseConfig();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503 });
  const body = await request.json().catch(() => null) as { budget?: Record<string, unknown>; companyName?: string; companyPhone?: string } | null;
  if (!body?.budget?.id) return NextResponse.json({ error: "Orçamento inválido." }, { status: 400 });
  const scope = sessionCompany(auth.session);
  if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status });
  const id = budgetLinkId(scope.companyId, body.budget.id);
  const current = await databaseFetch(`${url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`, { headers: headers(key), cache: "no-store" });
  const previous = current.ok ? ((await current.json()) as { payload?: BudgetLinkPayload }[])[0]?.payload ?? null : null;
  const payload = budgetLinkPayload(body.budget, { id: String(scope.companyId), name: String(body.companyName || "Empresa"), phone: body.companyPhone ? String(body.companyPhone).slice(0, 30) : undefined }, previous?.token || randomBytes(24).toString("base64url"), previous);
  const saved = await save(url, key, id, payload);
  return saved.ok ? NextResponse.json({ saved: true, token: payload.token, decision: payload.decision ?? null }) : NextResponse.json({ error: "Não foi possível publicar o link." }, { status: 502 });
}

/** Cliente aprova (escolhendo uma opção, quando houver) ou recusa pelo link. */
export async function POST(request: NextRequest) {
  const { url, key } = masterDatabaseConfig();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503 });
  const body = await request.json().catch(() => null) as { token?: string; decision?: string; name?: string; comment?: string; option?: string } | null;
  const token = String(body?.token || "").trim();
  if (token.length < 20) return NextResponse.json({ error: "Link de orçamento inválido." }, { status: 400 });
  const row = await byToken(url, key, token);
  if (!row) return NextResponse.json({ error: "Orçamento não encontrado ou link desativado." }, { status: 404 });
  try {
    const next = decideBudget(row.payload, body ?? {}, brazilDay(), new Date().toISOString());
    const saved = await save(url, key, row.id, next);
    return saved.ok ? NextResponse.json({ saved: true, budget: publicView(next) }) : NextResponse.json({ error: "Não foi possível registrar a resposta. Tente novamente." }, { status: 502 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Resposta inválida." }, { status: 409 });
  }
}
