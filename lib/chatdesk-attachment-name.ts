// The extension comes from the verified file signature. The display name may come from WhatsApp.
export function attachmentDisposition(name: string | undefined, extension: string) {
  const leaf = (name ?? "").split(/[\\/]/).at(-1) ?? "";
  const stem = leaf.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"|?*]/gu, "")
    .trim().replace(/\.[a-zA-Z0-9]{1,12}$/, "").replace(/^\.+|[. ]+$/g, "");
  const safeStem = Array.from(stem).slice(0, 80).join("");
  const fallback = 'attachment; filename="anexo.' + extension + '"';
  if (!safeStem) return fallback;
  const encoded = encodeURIComponent(safeStem + "." + extension)
    .replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
  return fallback + "; filename*=UTF-8''" + encoded;
}

export function attachmentDownloadName(header: string | null) {
  const encoded = header?.match(/;\s*filename\*=UTF-8''([^;\s]+)/i)?.[1];
  if (encoded) {
    try { return decodeURIComponent(encoded); } catch { /* Use the plain filename below. */ }
  }
  return header?.match(/filename="([^"]+)"/i)?.[1] || "anexo";
}
