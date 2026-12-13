import { NextResponse } from "next/server";
import { db } from "@/db";
import { ordensServico } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { readSession } from "@/lib/proar-auth";
import { executionEvidence, reportCompany, validateReportAttachments, optionalSchedule } from "@/lib/report-evidence";

export async function GET(request: Request) {
  try {
    const session = await readSession(request).catch(() => null);
    if (!session) return NextResponse.json({ success: false, error: "Não autorizado." }, { status: 401 });
    const companyId = reportCompany(session.companyId, new URL(request.url).searchParams.get("company_id"));
    if (companyId === null) return NextResponse.json({ success: false, error: "Empresa não autorizada." }, { status: 403 });
    const list = await db.select().from(ordensServico).where(eq(ordensServico.companyId, companyId)).orderBy(desc(ordensServico.criadoEm)).limit(50);

    return NextResponse.json({ success: true, count: list.length, data: list });
  } catch {
    return NextResponse.json({ success: false, error: "Não foi possível processar o relatório." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await readSession(request).catch(() => null);
    if (!session) return NextResponse.json({ success: false, error: "Não autorizado." }, { status: 401 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ success: false, error: "Dados inválidos." }, { status: 400 });
    const companyId = reportCompany(session.companyId, body.companyId);
    if (companyId === null) return NextResponse.json({ success: false, error: "Empresa não autorizada." }, { status: 403 });
    if (![body.clienteNome, body.clienteCnpjCpf, body.endereco].every(v => typeof v === "string" && v.trim())) return NextResponse.json({ success: false, error: "Preencha cliente, documento e endereço." }, { status: 400 });
    const evidence = executionEvidence(body.checkIn, body.checkOut);
    if (!evidence) return NextResponse.json({ success: false, error: "Informe horários reais e válidos de execução." }, { status: 400 });
    const attachments = validateReportAttachments(body.checklist, body.fotosAntes, body.fotosDepois);
    if (!attachments) return NextResponse.json({ success: false, error: "Checklist ou fotos inválidos." }, { status: 400 });
    const schedule = optionalSchedule(body.dataAgendamento);
    if (schedule === undefined) return NextResponse.json({ success: false, error: "Data de agendamento inválida." }, { status: 400 });
    const newOs = await db.insert(ordensServico).values({
      companyId,
      numeroTarefa: body.numeroTarefa || `77${Math.floor(100000 + Math.random() * 900000)}`,
      clienteNome: body.clienteNome,
      clienteCnpjCpf: body.clienteCnpjCpf,
      clienteContato: body.clienteContato,
      clienteTelefone: body.clienteTelefone,
      clienteEmail: body.clienteEmail,
      equipe: body.equipe || "TEAM 11",
      tipoTarefa: body.tipoTarefa || "Higienização",
      dataAgendamento: schedule,
      checkIn: evidence.checkIn,
      checkOut: evidence.checkOut,
      duracao: evidence.duration,
      kmInformado: body.kmInformado || "0,00 Km",
      endereco: body.endereco,
      orientacao: body.orientacao,
      relatoExecucao: body.relatoExecucao,
      ...attachments,
      assinaturaTecnicoNome: body.assinaturaTecnicoNome,
      assinaturaTecnicoDoc: body.assinaturaTecnicoDoc,
      assinaturaClienteNome: body.assinaturaClienteNome,
      assinaturaClienteDoc: body.assinaturaClienteDoc,
      status: "Concluído",
    }).returning();

    return NextResponse.json({ success: true, data: newOs[0] });
  } catch {
    return NextResponse.json({ success: false, error: "Não foi possível processar o relatório." }, { status: 500 });
  }
}
