import {knowledgeChangedMessage} from "../../../../lib/ai-knowledge-revision";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readAiKnowledgeSnapshot, writeAiKnowledge, type AiKnowledgeEntry } from "../../../../lib/ai-knowledge";
import { readSession } from "../../../../lib/proar-auth";
import { sessionCompany } from "../../../../lib/permissions";

export const runtime = "nodejs";
const MAX_ENTRIES = 1600;
const MAX_BATCH = 100;
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});
const isAdmin = (session: { role?: string; permissions?: string[] }) =>
  session.role === "Administrador" || Boolean(session.permissions?.includes("*"));

export async function POST(request: NextRequest) {
  const session = readSession(request.cookies.get("proar_session")?.value);
  if (!session) return reply({ error: "Sua sessão expirou. Entre novamente no ProAR." }, 401);
  const scope = sessionCompany(session);
  if (!scope.ok) return reply({ error: scope.error }, scope.status);
  if (!isAdmin(session)) return reply({ error: "Somente administradores podem importar exemplos." }, 403);

  const raw = await request.text();
  if (raw.length > 500_000) return reply({ error: "O lote ficou grande demais. Importe até 100 exemplos por vez." }, 413);
  let body: { entries?: unknown };
  try { body = JSON.parse(raw) as typeof body; }
  catch { return reply({ error: "O lote não está em JSON válido." }, 400); }

  if (!Array.isArray(body.entries) || body.entries.length < 1 || body.entries.length > MAX_BATCH) {
    return reply({ error: "Envie de 1 a 100 exemplos por lote." }, 400);
  }
  const snapshot=await readAiKnowledgeSnapshot(scope.companyId).catch(()=>null);
  if(!snapshot)return reply({error:"Base de conhecimento indisponível."},503);
  const current=snapshot.items;
  if (current.length + body.entries.length > MAX_ENTRIES) {
    return reply({ error: "A base pode conter até 1.600 exemplos. Este lote ultrapassaria o limite." }, 409);
  }

  const now = new Date().toISOString();
  const normalizeQuestion = (value: string) => value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const seen = new Set(current.map(entry => normalizeQuestion(entry.question)));
  const imported: AiKnowledgeEntry[] = [];
  for (const candidate of body.entries) {
    if (!candidate || typeof candidate !== "object") return reply({ error: "Cada exemplo precisa ter área, dúvida e resposta." }, 400);
    const item = candidate as Record<string, unknown>;
    const question = typeof item.question === "string" ? item.question.trim() : "";
    const answer = typeof item.answer === "string" ? item.answer.trim() : "";
    const topic = typeof item.topic === "string" ? item.topic.trim().slice(0, 40) : "Atendimento";
    if (question.length < 3 || question.length > 600) return reply({ error: "Cada dúvida deve ter de 3 a 600 caracteres." }, 400);
    if (answer.length < 3 || answer.length > 1600) return reply({ error: "Cada resposta deve ter de 3 a 1.600 caracteres." }, 400);
    const key = normalizeQuestion(question);
    if (seen.has(key)) return reply({ error: "O lote contém uma dúvida repetida ou já cadastrada: " + question }, 409);
    seen.add(key);
    imported.push({
      id: randomUUID(),
      revision:1,
      topic,
      question,
      answer,
      createdAt: now,
      updatedAt: now,
      updatedBy: String(session.displayName || session.username || "Administrador").slice(0, 100),
    });
  }

  const saved=await writeAiKnowledge(snapshot,[...imported,...current]);
  if(!saved.ok){
    return reply({error:saved.conflict?knowledgeChangedMessage:"Não foi possível salvar o lote de treinamento."},saved.conflict?409:502);
  }
  return reply({ savedCount: imported.length, entries: imported });
}
