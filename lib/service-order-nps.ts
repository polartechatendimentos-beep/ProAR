// Pesquisa de satisfação (NPS 0–10) respondida pelo próprio cliente no link de acompanhamento da OS.
// Este módulo não envia mensagens: o pedido de avaliação sai somente quando a equipe pressiona o botão.

export type NpsCategory = "promotor" | "neutro" | "detrator";
export type NpsAnswer = { orderId: string; client: string; service: string; score: number; comment: string; category: NpsCategory; answeredAt: string };
export type NpsSummary = { count: number; promoters: number; passives: number; detractors: number; score: number | null; average: number | null };

export const NPS_COMMENT_MAX = 500;
const CONCLUDED_STATUSES = new Set(["concluída", "concluida"]);

export function npsCategory(score: number): NpsCategory {
  if (score >= 9) return "promotor";
  if (score >= 7) return "neutro";
  return "detrator";
}

/** A pesquisa abre somente com a OS concluída (após a assinatura) e com a pesquisa ativa na OS. */
export function npsSurveyOpen(order: object | null | undefined) {
  const fields = order as { status?: unknown; npsEnabled?: unknown } | null | undefined;
  if (!fields || fields.npsEnabled !== true) return false;
  return CONCLUDED_STATUSES.has(String(fields.status || "").trim().toLocaleLowerCase("pt-BR"));
}

export function validateNpsAnswer(input: unknown): { score: number; comment: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Resposta inválida.");
  const raw = input as Record<string, unknown>;
  const score = typeof raw.score === "number" ? raw.score : Number.NaN;
  if (!Number.isInteger(score) || score < 0 || score > 10) throw new Error("Escolha uma nota de 0 a 10.");
  if (raw.comment !== undefined && typeof raw.comment !== "string") throw new Error("Comentário inválido.");
  const comment = String(raw.comment || "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (comment.length > NPS_COMMENT_MAX) throw new Error(`O comentário pode ter até ${NPS_COMMENT_MAX} caracteres.`);
  return { score, comment };
}

const safePart = (value: unknown, fallback: string) => String(value || fallback).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) || fallback;
export function npsRecordId(companyId: unknown, orderId: unknown) {
  return `osnps-${safePart(companyId, "company")}-${safePart(orderId, "order")}`;
}
export function npsCompanyPrefix(companyId: unknown) {
  return `osnps-${safePart(companyId, "company")}-`;
}

export function summarizeNps(answers: readonly { score: number }[]): NpsSummary {
  const valid = answers.filter(answer => Number.isInteger(answer.score) && answer.score >= 0 && answer.score <= 10);
  const count = valid.length;
  const promoters = valid.filter(answer => answer.score >= 9).length;
  const detractors = valid.filter(answer => answer.score <= 6).length;
  const passives = count - promoters - detractors;
  if (!count) return { count, promoters, passives, detractors, score: null, average: null };
  const average = Math.round((valid.reduce((total, answer) => total + answer.score, 0) / count) * 10) / 10;
  return { count, promoters, passives, detractors, score: Math.round(((promoters - detractors) / count) * 100), average };
}

/** The dashboard reports only responses recorded by the exact authenticated company. */
export function npsReportSample(rows:readonly {payload?:unknown}[],companyId:string,limit=500){
 const answers:NpsAnswer[]=[];
 const seen=new Set<string>();
 for(const {payload} of rows.slice(0,limit)){
  if(!payload||typeof payload!=="object"||Array.isArray(payload))continue;
  const row=payload as Record<string,unknown>;
  if(!companyId||row.companyId!==companyId||typeof row.orderId!=="string"||!row.orderId.trim()||seen.has(row.orderId)||
     typeof row.score!=="number"||!Number.isInteger(row.score)||row.score<0||row.score>10||
     typeof row.answeredAt!=="string"||!Number.isFinite(Date.parse(row.answeredAt)))continue;
  seen.add(row.orderId);
  answers.push({orderId:row.orderId,client:String(row.client||""),service:String(row.service||""),score:row.score,
   comment:typeof row.comment==="string"?row.comment.slice(0,NPS_COMMENT_MAX):"",category:npsCategory(row.score),answeredAt:row.answeredAt});
 }
 return {summary:summarizeNps(answers),answers:answers.slice(0,50),sample:{limit,partial:rows.length>limit}};
}

const GOOGLE_REVIEW_HOSTS = new Set(["g.page", "maps.app.goo.gl", "search.google.com", "www.google.com", "google.com", "maps.google.com", "www.google.com.br", "google.com.br", "g.co"]);
/** Aceita somente um endereço https do Google para o convite de avaliação pública. */
export function safeGoogleReviewUrl(value: unknown) {
  const text = String(value || "").trim();
  if (!text || text.length > 300) return "";
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return "";
    if (!GOOGLE_REVIEW_HOSTS.has(url.hostname.toLowerCase())) return "";
    return url.toString();
  } catch {
    return "";
  }
}

/** Texto do pedido de avaliação que a equipe envia pelo próprio WhatsApp. */
export function npsRequestMessage(orderId: string, trackingUrl: string, companyName = "") {
  const company = companyName.trim() ? ` com a ${companyName.trim()}` : "";
  return `Olá! Concluímos o serviço da OS ${orderId}. Você pode avaliar o atendimento${company} em menos de um minuto, com uma nota de 0 a 10: ${trackingUrl}`;
}
