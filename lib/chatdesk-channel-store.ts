import { createHash } from "node:crypto";
import { chatDb } from "./chatdesk-store";
import { databaseFetch } from "./supabase-rest";
import { tenantHeaders } from "./tenant-rest";
import { commitJsonState } from "./state-commit";
import { lastChannelEvent } from "./chatdesk-channel";

async function channelStorage(companyId: string) {
  const db = await chatDb(companyId);
  const id = "chatdesk-channel:" + createHash("sha256").update(companyId).digest("hex");
  const headers = tenantHeaders(db.key);
  const read = async () => {
    const response = await databaseFetch(db.url + "/rest/v1/proar_state?id=eq." + id + "&select=payload&limit=1", {headers, cache:"no-store"});
    if (!response.ok) throw new Error("Sincronização indisponível.");
    return await response.json() as {payload: {companyId: string; at: string; revision: number}}[];
  };
  return {db, id, headers, read};
}

export async function recordWhatsAppSync(companyId: string) {
  const at = new Date().toISOString();
  const storage = await channelStorage(companyId);
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = await storage.read();
    const current = rows[0]?.payload ?? null;
    if (current && current.companyId !== companyId) throw new Error("Empresa incompatível.");
    const previous = lastChannelEvent(rows, companyId);
    if (previous && Date.parse(at) - Date.parse(previous) < 60_000) return;
    const result = await commitJsonState(databaseFetch, storage.db.url, storage.headers, storage.id, current, {
      companyId, at, revision: (current?.revision ?? 0) + 1,
    });
    if (result.ok) return;
    if (!result.conflict) break;
  }
  throw new Error("Não foi possível atualizar a sincronização.");
}

export async function readWhatsAppSync(companyId: string) {
  const storage = await channelStorage(companyId);
  return lastChannelEvent(await storage.read(), companyId);
}
