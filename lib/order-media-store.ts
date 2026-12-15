// Fotos das OS como arquivos privados (Vercel Blob) em vez de base64 dentro do banco operacional.
// A OS guarda apenas o link /api/os-media/<sha256>.<ext>; o conteúdo é endereçado pelo hash, então
// regravar a mesma foto não duplica nada e o link nunca muda. Assinaturas continuam na OS
// (têm validação própria e valor de comprovante).
import { createHash } from "node:crypto";

export const ORDER_MEDIA_URL = /^\/api\/os-media\/([a-f0-9]{64})\.(jpg|png|webp)$/;
const DATA_IMAGE = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;
const MAX_BYTES = 8_000_000;
const EXT: Record<string, "jpg" | "png" | "webp"> = { jpeg: "jpg", png: "png", webp: "webp" };
const MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };

export const isOrderMediaUrl = (value: unknown): value is string => typeof value === "string" && ORDER_MEDIA_URL.test(value);
export const orderMediaMime = (ext: string) => MIME[ext] || "application/octet-stream";

export function orderMediaPath(companyId: string, sha: string, ext: string) {
  if (!/^[a-f0-9]{64}$/.test(sha) || !MIME[ext]) throw new Error("Arquivo de mídia inválido.");
  return `proar-private/os-media/${createHash("sha256").update(companyId).digest("hex")}/${sha}.${ext}`;
}

export type MediaPut = (pathname: string, bytes: Buffer, contentType: string) => Promise<void>;
type AnyOrder = Record<string, unknown>;
type StateLike = { serviceOrders?: AnyOrder[] } & Record<string, unknown>;

/**
 * Troca as fotos em data URL das OS por links de arquivo. Limita a quantidade por gravação
 * (o restante segue na próxima) e, se o envio falhar, mantém a foto como estava.
 */
export async function externalizeOrderMedia<T extends StateLike>(state: T, companyId: string, put: MediaPut, options: { maxUploads?: number } = {}): Promise<{ state: T; uploaded: number; kept: number }> {
  const orders = Array.isArray(state.serviceOrders) ? state.serviceOrders : [];
  if (!orders.length) return { state, uploaded: 0, kept: 0 };
  const maxUploads = options.maxUploads ?? 40;
  const done = new Map<string, string>();
  let uploaded = 0, kept = 0;
  const convert = async (value: unknown): Promise<unknown> => {
    if (typeof value !== "string") return value;
    const match = DATA_IMAGE.exec(value);
    if (!match) return value;
    if (done.has(value)) return done.get(value);
    if (uploaded >= maxUploads) { kept++; return value; }
    const bytes = Buffer.from(match[2], "base64");
    if (!bytes.length || bytes.length > MAX_BYTES) { kept++; return value; }
    const ext = EXT[match[1]], sha = createHash("sha256").update(bytes).digest("hex");
    try {
      await put(orderMediaPath(companyId, sha, ext), bytes, orderMediaMime(ext));
      const url = `/api/os-media/${sha}.${ext}`;
      done.set(value, url); uploaded++;
      return url;
    } catch { kept++; return value; }
  };
  let changed = false;
  const nextOrders: AnyOrder[] = [];
  for (const order of orders) {
    let next = order;
    for (const key of ["photoBefore", "photoAfter"]) {
      const value = order[key];
      const converted = await convert(value);
      if (converted !== value) { if (next === order) next = { ...order }; next[key] = converted; }
    }
    const photos = order.photos;
    if (photos && typeof photos === "object" && !Array.isArray(photos)) {
      let nextPhotos: Record<string, unknown> | null = null;
      for (const [category, items] of Object.entries(photos as Record<string, unknown>)) {
        if (!Array.isArray(items)) continue;
        const convertedItems = [] as unknown[];
        let itemChanged = false;
        for (const item of items) { const converted = await convert(item); if (converted !== item) itemChanged = true; convertedItems.push(converted); }
        if (itemChanged) { nextPhotos ||= { ...(photos as Record<string, unknown>) }; nextPhotos[category] = convertedItems; }
      }
      if (nextPhotos) { if (next === order) next = { ...order }; next.photos = nextPhotos; }
    }
    if (next !== order) changed = true;
    nextOrders.push(next);
  }
  return { state: changed ? { ...state, serviceOrders: nextOrders } : state, uploaded, kept };
}
