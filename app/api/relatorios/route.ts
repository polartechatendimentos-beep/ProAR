import { NextResponse } from "next/server";
import { db } from "@/db";
import { ordensServico } from "@/db/schema";
import { desc } from "drizzle-orm";

export async function GET() {
  try {
    const list = await db.select().from(ordensServico).orderBy(desc(ordensServico.criadoEm)).limit(50);

    return NextResponse.json({ success: true, count: list.length, data: list });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const start = typeof body.checkIn === "string" ? Date.parse(body.checkIn) : NaN;
    const end = typeof body.checkOut === "string" ? Date.parse(body.checkOut) : NaN;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end > Date.now()) {
      return NextResponse.json({ success: false, error: "Informe horários reais e válidos de execução." }, { status: 400 });
    }
    const seconds = Math.floor((end - start) / 1000);
    const duration = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
    const newOs = await db.insert(ordensServico).values({
      numeroTarefa: body.numeroTarefa || `77${Math.floor(100000 + Math.random() * 900000)}`,
      clienteNome: body.clienteNome,
      clienteCnpjCpf: body.clienteCnpjCpf,
      clienteContato: body.clienteContato,
      clienteTelefone: body.clienteTelefone,
      clienteEmail: body.clienteEmail,
      equipe: body.equipe || "TEAM 11",
      tipoTarefa: body.tipoTarefa || "Higienização",
      dataAgendamento: body.dataAgendamento ? new Date(body.dataAgendamento) : new Date(),
      checkIn: new Date(start),
      checkOut: new Date(end),
      duracao: duration,
      kmInformado: body.kmInformado || "0,00 Km",
      endereco: body.endereco,
      orientacao: body.orientacao,
      relatoExecucao: body.relatoExecucao,
      checklist: body.checklist || {},
      fotosAntes: body.fotosAntes || [],
      fotosDepois: body.fotosDepois || [],
      assinaturaTecnicoNome: body.assinaturaTecnicoNome,
      assinaturaTecnicoDoc: body.assinaturaTecnicoDoc,
      assinaturaClienteNome: body.assinaturaClienteNome,
      assinaturaClienteDoc: body.assinaturaClienteDoc,
      status: "Concluído",
    }).returning();

    return NextResponse.json({ success: true, data: newOs[0] });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
