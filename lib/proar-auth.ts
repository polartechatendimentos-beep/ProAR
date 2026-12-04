import { createHmac, timingSafeEqual } from "node:crypto";
import { verifyPassword } from "./password.ts";
import { requiredSecret } from "./security-env.ts";

type ProARUser = {
  username: string;
  displayName: string;
  passwordHash: string;
  role: string;
  permissions: string[];
  active: boolean;
  companyId?: string;
  companySlug?: string;
  trialExpiresAt?: string;
  legacy?: boolean;
  employeeVersion?: string;
  entitledModules?: string[];
};
const SESSION_SECONDS = 60 * 60 * 12;
export const sessionMaxAge = (user: Pick<ProARUser,"role"|"legacy"|"permissions">) =>
  user.legacy ? (user.role==="Administrador" || user.permissions.includes("*") ? 2 : 4)*60*60 : SESSION_SECONDS;

export function signEmployeeVersion(input:string) {
 return createHmac("sha256",requiredSecret("PROAR_SESSION_SECRET")).update("employee-access:v1:"+input).digest("hex");
}

function users(): ProARUser[] {
  try {
    const environmentUsers = (JSON.parse(process.env.PROAR_USERS_JSON ?? "[]") as Partial<ProARUser>[]).map(user => ({
      username: user.username ?? "", displayName: user.displayName ?? user.username ?? "", passwordHash: user.passwordHash ?? "", role: user.role ?? "Administrador", permissions: user.permissions ?? ["*"], active: user.active ?? true,
    }));
    return environmentUsers;
  } catch { return []; }
}
function safeEqual(left: string, right: string) { const a = Buffer.from(left); const b = Buffer.from(right); return a.length === b.length && timingSafeEqual(a, b); }
export function authenticate(username: string, password: string) {
  const normalized = username.trim().toLocaleLowerCase("pt-BR"); const user = users().find(item => item.active && item.username.toLocaleLowerCase("pt-BR") === normalized); if (!user) return null;
  return verifyPassword(password, user.passwordHash) ? user : null;
}

function sign(payload: string) { return createHmac("sha256", requiredSecret("PROAR_SESSION_SECRET")).update(payload).digest("hex"); }
export function createSession(username: string) {
  const user = users().find(item => item.username === username); if (!user) return ""; return createSessionForUser(user);
}
export function createSessionForUser(user: Omit<ProARUser, "passwordHash" | "active">) {
  const expiresAt = Math.floor(Date.now() / 1000) + sessionMaxAge(user);
  const data = Buffer.from(JSON.stringify({ ...user, exp: expiresAt }), "utf8").toString("base64url");
  return `v2.${data}.${sign(`v2.${data}`)}`;
}
export function readSession(token?: string | null): Omit<ProARUser, "passwordHash" | "active"> | null {
  if (!token || token.length > 16384 || token.split(".").length !== 3) return null;
  if (token.startsWith("v2.")) {
    const [, data, signature] = token.split("."); if (!data || !signature || !safeEqual(signature, sign(`v2.${data}`))) return null;
    try { const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")); if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || parsed.exp <= Date.now() / 1000 || typeof parsed.username !== "string" || !parsed.username || typeof parsed.role !== "string" || !Array.isArray(parsed.permissions ?? []) || !(parsed.permissions ?? []).every((p: unknown) => typeof p === "string")) return null; if (parsed.trialExpiresAt && new Date(parsed.trialExpiresAt).getTime() < Date.now()) return null; return { username: parsed.username, displayName: parsed.displayName, role: parsed.role, permissions: parsed.permissions ?? [], companyId: parsed.companyId, companySlug: parsed.companySlug, trialExpiresAt: parsed.trialExpiresAt, legacy: parsed.legacy === true, employeeVersion: typeof parsed.employeeVersion === "string" && /^[0-9a-f]{64}$/.test(parsed.employeeVersion) ? parsed.employeeVersion : undefined, entitledModules: Array.isArray(parsed.entitledModules) ? parsed.entitledModules : undefined }; } catch { return null; }
  }
  const [encodedUsername, expiresAt, signature] = token.split("."); if (!encodedUsername || !expiresAt || !signature || !Number.isFinite(Number(expiresAt)) || Number(expiresAt) <= Date.now() / 1000) return null;
  const payload = `${encodedUsername}.${expiresAt}`; if (!safeEqual(signature, sign(payload))) return null; let username: string; try { username = decodeURIComponent(encodedUsername); } catch { return null; } const user = users().find(item => item.active && item.username === username); if (!user) return null;
  return { username: user.username, displayName: user.displayName, role: user.role, permissions: user.permissions };
}
