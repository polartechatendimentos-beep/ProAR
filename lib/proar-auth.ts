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
  entitledModules?: string[];
};
export const SESSION_SECONDS = 60 * 60 * 12;
export const REMEMBERED_ADMIN_SECONDS = 60 * 60 * 24 * 7;
type RememberedSource = "manager" | "tiago" | "static";

// Only explicitly authenticated environment-backed accounts can obtain a longer
// lease. Tenant employees/trial users retain the existing 12h policy until
// their live account state can be revalidated on each request.
function rememberedCredential(username: string, source: RememberedSource): string | null {
  if (source === "manager") {
    const manager = (process.env.PROAR_MANAGER_USER?.trim() || "admin").toLocaleLowerCase("pt-BR");
    const password = process.env.PROAR_MANAGER_PASSWORD;
    return username === manager && password ? JSON.stringify([source, manager, password]) : null;
  }
  if (source === "tiago") {
    const password = process.env.PROAR_POLARTECH_TIAGO_PASSWORD;
    return username === "tiago.viana" && password ? JSON.stringify([source, username, password]) : null;
  }
  const user = users().find(item => item.active && item.username === username && item.role === "Administrador");
  return user?.passwordHash ? JSON.stringify([source, username, user.displayName, user.role, user.permissions, user.passwordHash]) : null;
}

function rememberedStamp(username: string, source: RememberedSource) {
  const credential = rememberedCredential(username, source);
  return credential ? sign("remembered-admin:" + credential) : null;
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
  const user = users().find(item => item.active && item.username === username); if (!user) return ""; return createSessionForUser(user);
}
export function createSessionForUser(user: Omit<ProARUser, "passwordHash" | "active">, rememberedSource?: RememberedSource) {
  const stamp = rememberedSource && user.role === "Administrador" && !user.legacy && !user.trialExpiresAt
    ? rememberedStamp(user.username, rememberedSource) : null;
  const expiresAt = Math.floor(Date.now() / 1000) + (stamp ? REMEMBERED_ADMIN_SECONDS : SESSION_SECONDS);
  // Types do not strip runtime properties; signed tokens are encoded, not encrypted.
  // Explicitly allowlist claims to keep password hashes and other internal data out.
  const { username, displayName, role, permissions, companyId, companySlug, trialExpiresAt, legacy, entitledModules } = user;
  const data = Buffer.from(JSON.stringify({ username, displayName, role, permissions, companyId, companySlug, trialExpiresAt, legacy, entitledModules, exp: expiresAt, ...(stamp ? { rememberedSource, rememberedStamp: stamp } : {}) }), "utf8").toString("base64url");
  return `v2.${data}.${sign(`v2.${data}`)}`;
}
export function readSession(token?: string | null): Omit<ProARUser, "passwordHash" | "active"> | null {
  if (!token || token.length > 16384 || token.split(".").length !== 3) return null;
  if (token.startsWith("v2.")) {
    const [, data, signature] = token.split("."); if (!data || !signature || !safeEqual(signature, sign(`v2.${data}`))) return null;
    try { const parsed = JSON.parse(Buffer.from(data, "base64url").toString("utf8")); if (typeof parsed.exp !== "number" || !Number.isFinite(parsed.exp) || parsed.exp <= Date.now() / 1000 || typeof parsed.username !== "string" || !parsed.username || typeof parsed.role !== "string" || !Array.isArray(parsed.permissions ?? []) || !(parsed.permissions ?? []).every((p: unknown) => typeof p === "string")) return null; if (parsed.rememberedSource !== undefined || parsed.rememberedStamp !== undefined) {
      if (parsed.role !== "Administrador" || parsed.legacy || parsed.trialExpiresAt ||
          !["manager","tiago","static"].includes(parsed.rememberedSource) || typeof parsed.rememberedStamp !== "string") return null;
      const expected = rememberedStamp(parsed.username, parsed.rememberedSource);
      if (!expected || !safeEqual(expected, parsed.rememberedStamp)) return null;
    } if (parsed.trialExpiresAt && new Date(parsed.trialExpiresAt).getTime() < Date.now()) return null; return { username: parsed.username, displayName: parsed.displayName, role: parsed.role, permissions: parsed.permissions ?? [], companyId: parsed.companyId, companySlug: parsed.companySlug, trialExpiresAt: parsed.trialExpiresAt, legacy: parsed.legacy === true, entitledModules: Array.isArray(parsed.entitledModules) ? parsed.entitledModules : undefined }; } catch { return null; }
  }
  const [encodedUsername, expiresAt, signature] = token.split("."); if (!encodedUsername || !expiresAt || !signature || !Number.isFinite(Number(expiresAt)) || Number(expiresAt) <= Date.now() / 1000) return null;
  const payload = `${encodedUsername}.${expiresAt}`; if (!safeEqual(signature, sign(payload))) return null; let username: string; try { username = decodeURIComponent(encodedUsername); } catch { return null; } const user = users().find(item => item.active && item.username === username); if (!user) return null;
  return { username: user.username, displayName: user.displayName, role: user.role, permissions: user.permissions };
}

/** Cookie lifetime is taken from the server-issued token, never the browser. */
export function sessionCookieLifetime(token: string): number {
  if (!readSession(token)) return 0;
  const { exp } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  return Math.max(0, Math.floor(exp - Date.now() / 1000));
}
