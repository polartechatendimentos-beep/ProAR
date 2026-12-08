import { createHash } from "node:crypto";

export const webmailCookie = "proar_webmail";
export const webmailLimit = 4;
export const webmailSessionSeconds = 8 * 60 * 60;
export type WebmailLogin = { user: string; pass: string };
type MailScope = { company: string; actor: string };
type Cookie = { name: string; value: string };
export const webmailAccountId = (scope:MailScope,user:string) =>
  createHash("sha256").update(JSON.stringify([scope.company,scope.actor,user.trim().toLowerCase()])).digest("hex").slice(0,24);

export function readWebmailAccounts(cookies:Cookie[],scope:MailScope,decrypt:(v:string)=>string,now=Date.now()) {
  const accounts = new Map<string,{id:string; name:string; login:WebmailLogin}>();
  const allowed = (name:string) => name === webmailCookie || new RegExp("^"+webmailCookie+"_[a-f0-9]{24}$").test(name);
  const sorted = cookies.filter(row=>allowed(row.name)).sort((a,b)=>Number(a.name===webmailCookie)-Number(b.name===webmailCookie));
  for (const entry of sorted) {
    try {
      const v = JSON.parse(decrypt(entry.value));
      if (v.purpose !== webmailCookie || v.company !== scope.company || v.actor !== scope.actor ||
          !Number.isFinite(v.until) || v.until <= now || typeof v.user !== "string" || !v.user || typeof v.pass !== "string" || !v.pass) continue;
      const id = webmailAccountId(scope,v.user);
      if (entry.name !== webmailCookie && entry.name !== webmailCookie+"_"+id) continue;
      if (!accounts.has(id)) accounts.set(id,{id,name:entry.name,login:{user:v.user,pass:v.pass}});
      if (accounts.size===webmailLimit) break;
    } catch { /* Ignore expired or invalid credentials. */ }
  }
  return accounts;
}
