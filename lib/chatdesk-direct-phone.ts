export function directPhone(primary: unknown, alternate: unknown) {
  const phoneOf = (jid: unknown) => typeof jid === "string"
    ? /^([1-9]\d{9,14})(?::\d{1,5})?@s\.whatsapp\.net$/.exec(jid)?.[1]
    : undefined;
  const phone = phoneOf(primary);
  const alias = phoneOf(alternate);
  if (phone) return alias && alias !== phone ? undefined : phone;
  if (primary == null || (typeof primary === "string" && /^\d+(?::\d{1,5})?@lid$/.test(primary))) return alias;
}
