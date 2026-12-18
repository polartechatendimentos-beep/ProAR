import { databaseFetch, masterDatabaseConfig } from "../../../lib/supabase-rest";
import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission, sessionCompany } from "../../../lib/permissions";
import { npsCategory, npsRecordId, npsSurveyOpen, safeGoogleReviewUrl, validateNpsAnswer } from "../../../lib/service-order-nps";
import { chatSettings } from "../../../lib/chatdesk-store";

const config = masterDatabaseConfig;
const headers = (key: string) => ({ apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
const safe = (value: unknown, fallback: string) => String(value || fallback).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || fallback;
const snapshotId = (company: unknown, order: unknown) => `osmap-${safe(company,"company")}-${safe(order,"order")}`;
const privateHeaders = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow, noarchive" };
type TrackedOrder = Record<string, unknown> & { token?: string; companyId?: string; orderId?: string };

async function findTrackedOrder(url: string, key: string, token: string) {
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=like.osmap-*&select=payload`, { headers: headers(key), cache: "no-store" });
  if (!response.ok) return { ok: false as const };
  const rows = await response.json() as { payload?: TrackedOrder }[];
  return { ok: true as const, order: rows.find(row => row.payload?.token === token)?.payload };
}

async function readAnswer(url: string, key: string, order: TrackedOrder) {
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=eq.${encodeURIComponent(npsRecordId(order.companyId, order.orderId))}&select=payload&limit=1`, { headers: headers(key), cache: "no-store" });
  if (!response.ok) return null;
  const rows = await response.json() as { payload?: { score?: number } }[];
  return rows[0]?.payload ?? null;
}

async function googleReviewUrl(companyId: unknown) {
  try {
    const settings = await chatSettings(String(companyId || ""));
    return safeGoogleReviewUrl(settings.profile?.googleReviewUrl);
  } catch {
    return "";
  }
}

function publicOrder(order: TrackedOrder) {
  const { token: _token, companyId: _companyId, npsEnabled: _nps, ...visible } = order;
  return visible;
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token")?.trim();
  if (!token || token.length < 20) return NextResponse.json({ error: "Link de acompanhamento inválido." }, { status: 400, headers: privateHeaders });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503, headers: privateHeaders });
  const found = await findTrackedOrder(url, key, token);
  if (!found.ok) return NextResponse.json({ error: "Não foi possível carregar o acompanhamento." }, { status: 502, headers: privateHeaders });
  const order = found.order;
  if (!order) return NextResponse.json({ error: "Link não localizado ou desativado." }, { status: 404, headers: privateHeaders });
  const open = npsSurveyOpen(order);
  const answer = open ? await readAnswer(url, key, order) : null;
  const survey = open ? { available: true, answered: Boolean(answer), googleReviewUrl: answer ? await googleReviewUrl(order.companyId) : "" } : { available: false, answered: false, googleReviewUrl: "" };
  return NextResponse.json({ order: { ...publicOrder(order), token }, survey }, { headers: privateHeaders });
}

/** Resposta do cliente à pesquisa de satisfação: uma por OS, só com a OS concluída e a pesquisa ativa. */
export async function POST(request: NextRequest) {
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503, headers: privateHeaders });
  let body: Record<string, unknown>;
  try { body = await request.json() as Record<string, unknown>; } catch { return NextResponse.json({ error: "Resposta inválida." }, { status: 400, headers: privateHeaders }); }
  const token = String(body?.token || "").trim();
  if (token.length < 20 || token.length > 120) return NextResponse.json({ error: "Link de acompanhamento inválido." }, { status: 400, headers: privateHeaders });
  let answer: { score: number; comment: string };
  try { answer = validateNpsAnswer(body); } catch (reason) { return NextResponse.json({ error: reason instanceof Error ? reason.message : "Resposta inválida." }, { status: 400, headers: privateHeaders }); }
  const found = await findTrackedOrder(url, key, token);
  if (!found.ok) return NextResponse.json({ error: "Não foi possível registrar agora. Tente novamente." }, { status: 502, headers: privateHeaders });
  const order = found.order;
  if (!order) return NextResponse.json({ error: "Link não localizado ou desativado." }, { status: 404, headers: privateHeaders });
  if (!npsSurveyOpen(order)) return NextResponse.json({ error: "A pesquisa desta OS não está disponível." }, { status: 409, headers: privateHeaders });
  if (await readAnswer(url, key, order)) return NextResponse.json({ error: "Esta OS já foi avaliada. Obrigado!" }, { status: 409, headers: privateHeaders });
  const answeredAt = new Date().toISOString();
  const payload = { companyId: String(order.companyId || ""), orderId: String(order.orderId || ""), client: String(order.client || "").slice(0, 160), service: String(order.service || "").slice(0, 160), score: answer.score, comment: answer.comment, category: npsCategory(answer.score), answeredAt };
  const save = await databaseFetch(`${url}/rest/v1/proar_state`, { method: "POST", headers: { ...headers(key), Prefer: "return=minimal" }, body: JSON.stringify({ id: npsRecordId(order.companyId, order.orderId), payload, updated_at: answeredAt }) });
  if (save.status === 409) return NextResponse.json({ error: "Esta OS já foi avaliada. Obrigado!" }, { status: 409, headers: privateHeaders });
  if (!save.ok) return NextResponse.json({ error: "Não foi possível registrar agora. Tente novamente." }, { status: 502, headers: privateHeaders });
  return NextResponse.json({ saved: true, googleReviewUrl: await googleReviewUrl(order.companyId) }, { headers: privateHeaders });
}

export async function PUT(request: NextRequest) {
  const auth = requirePermission(request, "os.editar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { url, key } = config();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503 });
  const body = await request.json(); const scope = sessionCompany(auth.session, body.companyId); if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status }); const id = snapshotId(scope.companyId, body.orderId);
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=eq.${encodeURIComponent(id)}&select=payload`, { headers: headers(key), cache: "no-store" });
  const rows = response.ok ? await response.json() as { payload?: { token?: string } }[] : [];
  const token = body.token || rows[0]?.payload?.token || randomBytes(24).toString("base64url");
  const payload = { token, orderId:String(body.orderId || ""), companyId:safe(scope.companyId,"company"), client:String(body.client || ""), service:String(body.service || ""), date:String(body.date || ""), time:String(body.time || ""), status:String(body.status || ""), npsEnabled:body.npsEnabled === true, timeline:Array.isArray(body.timeline) ? body.timeline : [], updatedAt:new Date().toISOString() };
  const save = await databaseFetch(`${url}/rest/v1/proar_state?on_conflict=id`, { method:"POST", headers:{ ...headers(key), Prefer:"resolution=merge-duplicates,return=minimal" }, body:JSON.stringify({id,payload,updated_at:payload.updatedAt}) });
  return save.ok ? NextResponse.json({ saved:true, token }) : NextResponse.json({ error:"Não foi possível publicar o acompanhamento." }, { status:502 });
}
