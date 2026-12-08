import { createHash } from "node:crypto";
import { commitJsonState } from "./state-commit.ts";

export function budgetArchiveHash(pdf: ArrayBuffer | Buffer) {
  return createHash("sha256").update(pdf instanceof ArrayBuffer ? new Uint8Array(pdf) : pdf).digest("hex");
}

export function budgetArchiveId(companyId: string, phone: string, messageId: string) {
  return "chatdesk-budget-pdf:" + createHash("sha256").update(JSON.stringify([companyId, phone, messageId])).digest("hex");
}

type ArchiveDb = { url: string; headers: Record<string, string>; fetcher: (url: string, init: RequestInit) => Promise<Response> };
const maxBytes = 512 * 1024;

export async function archiveBudgetPdf(db: ArchiveDb, id: string, hash: string, pdf: ArrayBuffer) {
  if (pdf.byteLength > maxBytes || budgetArchiveHash(pdf) !== hash) throw new Error("PDF fora do limite de armazenamento.");
  const result = await commitJsonState(db.fetcher, db.url, db.headers, id, null, {
    sha256: hash, pdf: Buffer.from(pdf).toString("base64"),
  });
  if (!result.ok) throw new Error("Não foi possível guardar o PDF.");
}

export async function readArchivedBudgetPdf(db: ArchiveDb, id: string, hash: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await db.fetcher(db.url + "/rest/v1/proar_state?select=payload&id=eq." + encodeURIComponent(id) + "&limit=1", {
    headers: db.headers, cache: "no-store",
  });
  if (!response.ok) throw new Error("Arquivo indisponível.");
  const rows = await response.json() as {payload?: {sha256?: string; pdf?: string}}[];
  const record = rows[0]?.payload;
  if (!record || record.sha256 !== hash || typeof record.pdf !== "string" || record.pdf.length > Math.ceil(maxBytes / 3) * 4) return null;
  const pdf = Buffer.from(record.pdf, "base64");
  if (pdf.length > maxBytes || budgetArchiveHash(pdf) !== hash) return null;
  return Uint8Array.from(pdf);
}
