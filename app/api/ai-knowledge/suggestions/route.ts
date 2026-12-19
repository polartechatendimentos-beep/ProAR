import {knowledgeChangedMessage} from "../../../../lib/ai-knowledge-revision";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  readAiKnowledgeSnapshot,
  readAiKnowledgeSuggestionSnapshot,
  readAiKnowledgeSuggestions,
  writeAiKnowledge,
  writeAiKnowledgeSuggestions,
  type AiKnowledgeEntry,
  type AiKnowledgeSuggestion,
} from "../../../../lib/ai-knowledge";
import { readSession } from "../../../../lib/proar-auth";
import { sessionCompany } from "../../../../lib/permissions";

export const runtime = "nodejs";
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});
const isAdmin = (session: { role?: string; permissions?: string[] }) =>
  session.role === "Administrador" || Boolean(session.permissions?.includes("*"));

function context(request: NextRequest) {
  const session = readSession(request.cookies.get("proar_session")?.value);
  if (!session) return { error: reply({ error: "Sua sessão expirou. Entre novamente no ProAR." }, 401) };
  const scope = sessionCompany(session);
  if (!scope.ok) return { error: reply({ error: scope.error }, scope.status) };
  return { session, companyId: scope.companyId };
}

function redactPersonalData(value: string) {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[contato removido]")
    .replace(/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, "[documento removido]")
    .replace(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, "[documento removido]")
    .replace(/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[-.\s]?\d{4}\b/g, "[telefone removido]")
    .trim();
}

export async function GET(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  if (!isAdmin(ctx.session)) return reply({ error: "Somente administradores podem revisar sugestões." }, 403);
  return reply({ suggestions: await readAiKnowledgeSuggestions(ctx.companyId) });
}

export async function POST(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "review") {
    if (!isAdmin(ctx.session)) return reply({ error: "Somente administradores podem aprovar ou recusar sugestões." }, 403);
    const id = typeof body.id === "string" ? body.id : "";
    const decision = body.decision === "approve" ? "approve" : body.decision === "reject" ? "reject" : "";
    if (!id || !decision) return reply({ error: "Informe a sugestão e a decisão." }, 400);
    const queue=await readAiKnowledgeSuggestionSnapshot(ctx.companyId).catch(()=>null);
    if(!queue)return reply({error:"Fila de sugestões indisponível."},503);
    const suggestions=queue.items;
    const suggestion = suggestions.find(item => item.id === id);
    if (!suggestion) return reply({ error: "Sugestão não encontrada ou já revisada." }, 404);

    if (decision === "approve") {
      const snapshot=await readAiKnowledgeSnapshot(ctx.companyId).catch(()=>null);
      if(!snapshot)return reply({error:"Base de conhecimento indisponível."},503);
      const entries=snapshot.items;
      if (entries.length >= 1600) return reply({ error: "A base já atingiu 1.600 exemplos. Remova um exemplo antes de aprovar." }, 409);
      const duplicate = entries.some(entry =>
        entry.question.trim().toLocaleLowerCase("pt-BR") === suggestion.question.trim().toLocaleLowerCase("pt-BR")
      );
      if (duplicate) return reply({ error: "Já existe um exemplo com essa dúvida. Edite ou remova o exemplo existente antes de aprovar." }, 409);
      const now = new Date().toISOString();
      const entry: AiKnowledgeEntry = {
        id: randomUUID(),
        revision:1,
        topic: suggestion.topic,
        question: suggestion.question,
        answer: suggestion.answer,
        createdAt: now,
        updatedAt: now,
        updatedBy: String(ctx.session.displayName || ctx.session.username || "Administrador").slice(0, 100),
      };
      const saved=await writeAiKnowledge(snapshot,[entry,...entries]);
      if(!saved.ok)return reply({error:saved.conflict?knowledgeChangedMessage:"Não foi possível adicionar o exemplo aprovado à base da IA."},saved.conflict?409:502);
    }

    const remaining = suggestions.filter(item => item.id !== id);
    const stored=await writeAiKnowledgeSuggestions(queue,remaining);
    if(!stored.ok){
      return reply({ error: decision === "approve" ? "Exemplo aprovado, mas não foi possível limpar a fila. Atualize a tela antes de tentar novamente." : stored.conflict?knowledgeChangedMessage:"Não foi possível recusar a sugestão." }, stored.conflict?409:502);
    }
    return reply({ reviewed: true, decision, suggestions: remaining });
  }

  if (body.privacyReviewed !== true) {
    return reply({ error: "Confirme que revisou o texto e removeu dados que identifiquem o cliente." }, 400);
  }
  const question = typeof body.question === "string" ? redactPersonalData(body.question).slice(0, 600) : "";
  const answer = typeof body.answer === "string" ? redactPersonalData(body.answer).slice(0, 1600) : "";
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 40) || "Atendimento" : "Atendimento";
  if (question.length < 3) return reply({ error: "A dúvida precisa ter ao menos 3 caracteres." }, 400);
  if (answer.length < 3) return reply({ error: "A resposta precisa ter ao menos 3 caracteres." }, 400);

  const queue=await readAiKnowledgeSuggestionSnapshot(ctx.companyId).catch(()=>null);
  if(!queue)return reply({error:"Fila de sugestões indisponível."},503);
  const suggestions=queue.items;
  if (suggestions.length >= 500) return reply({ error: "A fila de sugestões está cheia. Peça a um administrador para revisá-la." }, 409);
  const duplicate = suggestions.some(item =>
    item.question.trim().toLocaleLowerCase("pt-BR") === question.toLocaleLowerCase("pt-BR")
  );
  if (duplicate) return reply({ error: "Essa dúvida já está aguardando revisão." }, 409);
  const suggestion: AiKnowledgeSuggestion = {
    id: randomUUID(),
    topic,
    question,
    answer,
    createdAt: new Date().toISOString(),
    createdBy: String(ctx.session.displayName || ctx.session.username || "Equipe").slice(0, 100),
  };
  const stored=await writeAiKnowledgeSuggestions(queue,[suggestion,...suggestions]);
  if(!stored.ok){
    return reply({error:stored.conflict?knowledgeChangedMessage:"Não foi possível enviar a sugestão para revisão."},stored.conflict?409:502);
  }
  return reply({ submitted: true, message: "Sugestão enviada para revisão do administrador." }, 201);
}
