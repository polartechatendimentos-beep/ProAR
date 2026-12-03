import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requirePermission } from "../../../../lib/permissions";
import { validateFiscalPayload } from "../../../../lib/fiscal-validation";

export const runtime = "nodejs";



export async function POST(request: NextRequest) {
  const access = requirePermission(request, "fiscal.emitir");
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
  const user = access.session;
  const body = await request.json();
  const validation = validateFiscalPayload({
    ...body,
    kind: "NFSE",
    // The OS form supplies the configured national code in nfse; validate the same field sent to SEFIN.
    service: { ...body?.service, serviceCode: String(body?.nfse?.serviceCode ?? "") },
  });
  if (!validation.valid) return NextResponse.json({ error:"Pré-validação fiscal reprovada.", validation }, { status:422 });
  const providerUrl = process.env.PROAR_SEFIN_NACIONAL_ADAPTER_URL;
  const providerToken = process.env.PROAR_SEFIN_NACIONAL_ADAPTER_TOKEN;
  if (!providerUrl || !providerToken) {
    return NextResponse.json({ error: "Adaptador do Sistema Nacional NFS-e não configurado no servidor. Nenhuma DPS foi transmitida." }, { status: 428 });
  }
  if (!body?.serviceOrderId || !body?.customer?.document || !body?.service?.description || Number(body?.service?.value || 0) <= 0) {
    return NextResponse.json({ error: "Dados obrigatórios da NFS-e incompletos." }, { status: 400 });
  }
  if (!String(body?.nfse?.municipalityCode || "").match(/^\d{7}$/) || !String(body?.nfse?.serviceCode || "").trim()) {
    return NextResponse.json({ error: "Configure o código IBGE do município e o código de serviço antes de preparar a DPS nacional." }, { status: 422 });
  }
  const idempotencyKey = String(body.idempotencyKey || createHash("sha256").update(`${user.companyId}:${body.serviceOrderId}:${body.service.value}`).digest("hex"));
  const response = await fetch(providerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${providerToken}`, "Idempotency-Key": idempotencyKey },
    body: JSON.stringify({ ...body, issuer: "SEFIN Nacional", requestedBy: user.username, companyId: user.companyId, idempotencyKey }),
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return NextResponse.json({ error: result?.error || result?.message || "A SEFIN Nacional não confirmou a emissão da NFS-e.", status:"Rejeitada", provider: result }, { status: 502 });
  const provider = result?.result ?? result?.data ?? result;
  const statusText = String(provider?.status ?? provider?.situacao ?? provider?.state ?? "").toLocaleLowerCase("pt-BR");
  const fiscalIdentifier = provider?.number ?? provider?.numero ?? provider?.nfseNumber ?? provider?.chave ?? provider?.key ?? provider?.protocol ?? provider?.protocolo ?? provider?.verificationCode ?? provider?.codigoVerificacao;
  const authorized = Boolean(provider?.authorized === true || provider?.autorizada === true || provider?.issued === true || ["autorizada","autorizado","authorized","aprovada","aprovado"].includes(statusText)) && Boolean(fiscalIdentifier);
  if (!authorized) {
    const processing = ["processando","processing","pendente","pending","recebida","received"].includes(statusText);
    return NextResponse.json({ issued:false, status:processing ? "Processando" : "Rejeitada", idempotencyKey, provider:result, error:processing ? undefined : "O provedor respondeu, mas não retornou autorização fiscal válida." }, { status:processing ? 202 : 422 });
  }
  return NextResponse.json({ issued:true, status:"Autorizada", idempotencyKey, result });
}
