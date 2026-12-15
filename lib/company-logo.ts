import { createHash } from "node:crypto";

export function parseImageDataUrl(value: unknown) {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=\s]+)$/.exec(String(value || ""));
  if (!match) return null;
  return { mime: match[1] === "image/jpg" ? "image/jpeg" : match[1], bytes: Buffer.from(match[2].replace(/\s/g, ""), "base64") };
}

/** URL estável da logomarca: muda quando o conteúdo muda, então o cache pode ser permanente. */
export function companyLogoUrl(slug: string, dataUrl: string) {
  return `/api/company-logo?slug=${encodeURIComponent(slug)}&v=${createHash("sha256").update(dataUrl).digest("hex").slice(0, 16)}`;
}
