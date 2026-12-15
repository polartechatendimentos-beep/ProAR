import { get, put } from "@vercel/blob";
import type { MediaPut } from "./order-media-store";

export const orderMediaStorageReady = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

/** Envio privado e idempotente: se o arquivo (mesmo hash) já existe, confirma e segue. */
export const blobMediaPut: MediaPut = async (pathname, bytes, contentType) => {
  try {
    await put(pathname, bytes, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: false });
  } catch (error) {
    const existing = await get(pathname, { access: "private", useCache: false }).catch(() => null);
    if (!existing || existing.statusCode !== 200) throw error;
    await existing.stream?.cancel?.().catch(() => {});
  }
};
