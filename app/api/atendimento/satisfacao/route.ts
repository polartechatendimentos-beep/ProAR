import { NextRequest, NextResponse } from "next/server";
import { databaseFetch, masterDatabaseConfig } from "../../../../lib/supabase-rest";
import { requirePermission, sessionCompany } from "../../../../lib/permissions";
import { npsCompanyPrefix, npsReportSample } from "../../../../lib/service-order-nps";

export const dynamic = "force-dynamic";
const privateHeaders = { "Cache-Control": "private, no-store" };


/** Respostas da pesquisa de satisfação feitas pelos clientes no link de acompanhamento da OS (somente leitura). */
export async function GET(request: NextRequest) {
  const auth = requirePermission(request, "os.visualizar");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status, headers: privateHeaders });
  const scope = sessionCompany(auth.session);
  if (!scope.ok) return NextResponse.json({ error: scope.error }, { status: scope.status, headers: privateHeaders });
  const { url, key } = masterDatabaseConfig();
  if (!url || !key) return NextResponse.json({ error: "Base de dados indisponível." }, { status: 503, headers: privateHeaders });
  const prefix = npsCompanyPrefix(scope.companyId);
  const response = await databaseFetch(`${url}/rest/v1/proar_state?id=like.${encodeURIComponent(prefix)}*&select=payload&order=updated_at.desc&limit=501`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, cache: "no-store" });
  if (!response.ok) return NextResponse.json({ error: "Não foi possível carregar as avaliações." }, { status: 502, headers: privateHeaders });
  const rows = await response.json() as { payload?: unknown }[];
  return NextResponse.json(npsReportSample(rows,scope.companyId), { headers: privateHeaders });
}
