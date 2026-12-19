import {entryMatchesRevision,knowledgeChangedMessage} from "../../../lib/ai-knowledge-revision";
import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readAiKnowledgeSnapshot, writeAiKnowledge, type AiKnowledgeEntry } from "../../../lib/ai-knowledge";
import { readSession } from "../../../lib/proar-auth";
import { sessionCompany } from "../../../lib/permissions";

export const runtime = "nodejs";
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const isAdmin = (session: { role?: string; permissions?: string[] }) => session.role === "Administrador" || Boolean(session.permissions?.includes("*"));

function context(request: NextRequest) {
  const session = readSession(request.cookies.get("proar_session")?.value);
  if (!session) return { error: reply({ error: "Sua sessão expirou. Entre novamente no ProAR." }, 401) };
  const scope = sessionCompany(session);
  if (!scope.ok) return { error: reply({ error: scope.error }, scope.status) };
  return { session, companyId: scope.companyId };
}

export async function GET(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  if(!isAdmin(ctx.session))return reply({entries:[],canManage:false});
  const snapshot=await readAiKnowledgeSnapshot(ctx.companyId).catch(()=>null);
  return snapshot?reply({entries:snapshot.items,canManage:true}):reply({error:"Base de conhecimento indisponível."},503);
}

export async function POST(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  if (!isAdmin(ctx.session)) return reply({ error: "Somente administradores podem ensinar a IA." }, 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const answer = typeof body.answer === "string" ? body.answer.trim() : "";
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 40) : "Atendimento";
  if (question.length < 3 || question.length > 600) return reply({ error: "Informe uma dúvida de 3 a 600 caracteres." }, 400);
  if (answer.length < 3 || answer.length > 1600) return reply({ error: "Informe uma resposta aprovada de 3 a 1.600 caracteres." }, 400);
  const snapshot=await readAiKnowledgeSnapshot(ctx.companyId).catch(()=>null);
  if(!snapshot)return reply({error:"Base de conhecimento indisponível."},503);
  const entries=snapshot.items;
  if (entries.length >= 1600) return reply({ error: "A base chegou ao limite de 1.600 exemplos. Remova exemplos antigos antes de adicionar outro." }, 409);
  const now = new Date().toISOString();
  const entry: AiKnowledgeEntry = { id: randomUUID(), revision:1, topic, question, answer, createdAt: now, updatedAt: now, updatedBy: String(ctx.session.displayName || ctx.session.username || "Administrador").slice(0, 100) };
  const saved=await writeAiKnowledge(snapshot,[entry,...entries]);
  if(!saved.ok)return reply({error:saved.conflict?knowledgeChangedMessage:"Não foi possível salvar o exemplo de treinamento."},saved.conflict?409:502);
  return reply({ saved: true, entry });
}

export async function PUT(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  if (!isAdmin(ctx.session)) return reply({ error: "Somente administradores podem corrigir o treinamento." }, 403);
  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id : "";
  const snapshot=await readAiKnowledgeSnapshot(ctx.companyId).catch(()=>null);
  if(!snapshot)return reply({error:"Base de conhecimento indisponível."},503);
  const entries=snapshot.items;
  const existing = entries.find(entry => entry.id === id);
  if (!existing) return reply({ error: "Exemplo não encontrado." }, 404);
  if(!entryMatchesRevision(existing,body.expectedRevision))return reply({error:knowledgeChangedMessage},409);
  const question = typeof body.question === "string" ? body.question.trim() : existing.question;
  const answer = typeof body.answer === "string" ? body.answer.trim() : existing.answer;
  const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 40) : existing.topic;
  if (question.length < 3 || question.length > 600 || answer.length < 3 || answer.length > 1600) return reply({ error: "Revise os limites da dúvida e da resposta." }, 400);
  const updated: AiKnowledgeEntry = { ...existing, revision:(existing.revision??0)+1, question, answer, topic, updatedAt: new Date().toISOString(), updatedBy: String(ctx.session.displayName || ctx.session.username || "Administrador").slice(0, 100) };
  const saved=await writeAiKnowledge(snapshot,entries.map(entry=>entry.id===id?updated:entry));
  if(!saved.ok)return reply({error:saved.conflict?knowledgeChangedMessage:"Não foi possível atualizar o exemplo."},saved.conflict?409:502);
  return reply({ saved: true, entry: updated });
}

export async function DELETE(request: NextRequest) {
  const ctx = context(request);
  if ("error" in ctx) return ctx.error;
  if (!isAdmin(ctx.session)) return reply({ error: "Somente administradores podem remover exemplos." }, 403);
  const id = request.nextUrl.searchParams.get("id") || "";
  const snapshot=await readAiKnowledgeSnapshot(ctx.companyId).catch(()=>null);
  if(!snapshot)return reply({error:"Base de conhecimento indisponível."},503);
  const entries=snapshot.items;
  const remaining = entries.filter(entry => entry.id !== id);
  if (remaining.length === entries.length) return reply({ error: "Exemplo não encontrado." }, 404);
  const version=request.nextUrl.searchParams.get("revision");
  const existing=entries.find(entry=>entry.id===id)!;
  if(version===null||!entryMatchesRevision(existing,Number(version)))return reply({error:knowledgeChangedMessage},409);
  const saved=await writeAiKnowledge(snapshot,remaining);
  if(!saved.ok)return reply({error:saved.conflict?knowledgeChangedMessage:"Não foi possível remover o exemplo."},saved.conflict?409:502);
  return reply({ deleted: true, entries: remaining });
}
