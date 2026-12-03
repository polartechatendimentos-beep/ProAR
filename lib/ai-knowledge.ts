import { databaseFetch } from "./supabase-rest";
import { safeCompanyId } from "./openai-credential";
import { resolveTenantDb, tenantHeaders } from "./tenant-rest";

export type AiKnowledgeEntry = {
  id: string;
  topic: string;
  question: string;
  answer: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
};
const stateId = (companyId: string) => \`ai-knowledge-\${safeCompanyId(companyId)}\`;

export async function readAiKnowledge(companyId: string): Promise<AiKnowledgeEntry[]> {
  const db = await resolveTenantDb(safeCompanyId(companyId));
  if (!db.url || !db.key) return [];
  const response = await databaseFetch(\`\${db.url}/rest/v1/proar_state?id=eq.\${encodeURIComponent(stateId(companyId))}&select=payload\`, {
    headers: tenantHeaders(db.key),
    cache: "no-store",
  });
  if (!response.ok) return [];
  const rows = await response.json() as { payload?: { entries?: unknown } }[];
  const entries = rows[0]?.payload?.entries;
  return Array.isArray(entries) ? entries.filter((entry): entry is AiKnowledgeEntry =>
    Boolean(entry && typeof entry === "object" && typeof (entry as AiKnowledgeEntry).id === "string"
      && typeof (entry as AiKnowledgeEntry).question === "string" && typeof (entry as AiKnowledgeEntry).answer === "string")
  ).slice(0, 100) : [];
}

export async function writeAiKnowledge(companyId: string, entries: AiKnowledgeEntry[]): Promise<boolean> {
  const db = await resolveTenantDb(safeCompanyId(companyId));
  if (!db.url || !db.key) return false;
  const now = new Date().toISOString();
  const response = await databaseFetch(\`\${db.url}/rest/v1/proar_state?on_conflict=id\`, {
    method: "POST",
    headers: { ...tenantHeaders(db.key), Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: stateId(companyId), payload: { entries: entries.slice(0, 100), updatedAt: now }, updated_at: now }),
    cache: "no-store",
  });
  return response.ok;
}
