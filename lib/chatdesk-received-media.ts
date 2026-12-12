import { directPhone } from "./chatdesk-direct-phone.ts";

const formats = {
  "image/jpeg": ["foto", "jpg", /^ffd8ff/],
  "image/png": ["foto", "png", /^89504e470d0a1a0a/],
  "image/webp": ["foto", "webp", /^52494646.{8}57454250/],
  "audio/ogg": ["áudio", "ogg", /^4f676753/],
  "audio/mpeg": ["áudio", "mp3", /^(494433|ffe|fff)/],
  "audio/webm": ["áudio", "webm", /^1a45dfa3/],
  "audio/mp4": ["áudio", "m4a", /^.{8}66747970/],
  "video/mp4": ["vídeo", "mp4", /^.{8}66747970/],
  "application/pdf": ["documento", "pdf", /^255044462d/],
} as const;
export const receivedMediaLimit = 4_000_000;

export function receivedMedia(payload: Record<string, unknown>, identity: {id: string; jid: string; kind: string; fromMe?:boolean}) {
  const key = payload.key as {id?: unknown; remoteJid?: unknown; remoteJidAlt?: unknown; fromMe?: unknown} | undefined;
  const expectedPhone = directPhone(identity.jid, undefined);
  const hasAddress = key?.remoteJid !== undefined || key?.remoteJidAlt !== undefined;
  const addressMatches = expectedPhone
    ? directPhone(key?.remoteJid, key?.remoteJidAlt) === expectedPhone
    : key?.remoteJid === identity.jid;
  if ((key?.id !== undefined && key.id !== identity.id) ||
      (hasAddress && !addressMatches) ||
      (key?.fromMe !== undefined && key.fromMe !== (identity.fromMe ?? false)) ||
      (payload.messageId !== undefined && payload.messageId !== identity.id)) return null;
  const mime = typeof payload.mimetype === "string" ? payload.mimetype.split(";")[0].trim().toLowerCase() : "";
  if (!Object.hasOwn(formats, mime)) return null;
  const [kind, extension, signature] = formats[mime as keyof typeof formats];
  const base64 = payload.base64;
  if (identity.kind !== kind || typeof base64 !== "string" ||
      base64.length > 4 * Math.ceil(receivedMediaLimit / 3)) return null;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length < 12 || bytes.length > receivedMediaLimit || bytes.toString("base64") !== base64 ||
      !signature.test(bytes.subarray(0, 12).toString("hex"))) return null;
  return { bytes: Uint8Array.from(bytes), mime, extension };
}
