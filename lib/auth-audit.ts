import { createHmac } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { requiredSecret } from "./security-env.ts";

export type AuthAuditOutcome = "success" | "invalid" | "denied" | "limited" | "unavailable" | "invalid_request";

export function authAuditOutcome(status: number): AuthAuditOutcome {
  if (status >= 200 && status < 300) return "success";
  if (status === 401) return "invalid";
  if (status === 403) return "denied";
  if (status === 429) return "limited";
  if (status >= 500) return "unavailable";
  return "invalid_request";
}

// The application does not store the request body, session, IP or user identity.
export function authAuditTenant(host: string, secret: string): string {
  return createHmac("sha256", secret).update("proar-auth-audit-host-v1:" + host.trim().toLowerCase()).digest("hex");
}

export const AUTH_AUDIT_SQL = `
INSERT INTO proar_auth_audit_hourly (hour_utc, tenant_key, outcome, total)
VALUES (date_trunc('hour', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC', $1, $2, 1)
ON CONFLICT (hour_utc, tenant_key, outcome)
DO UPDATE SET total = proar_auth_audit_hourly.total + 1`;

export async function recordAuthAudit(request: Request, status: number): Promise<void> {
  if (process.env.PROAR_AUTH_AUDIT_ENABLED !== "true") return;
  try {
    const host = new URL(request.url).hostname;
    const url = process.env.PROAR_NEON_DATABASE_URL ?? process.env.PROAR_NEON_POSTGRES_URL ?? process.env.PROAR_NEON_POSTGRES_URL_NON_POOLING ?? process.env.PROAR_NEON_DATABASE_URL_UNPOOLED;
    if (!url) throw new Error("unavailable");
    const key = authAuditTenant(host, requiredSecret("PROAR_SESSION_SECRET"));
    await neon(url).query(AUTH_AUDIT_SQL, [key, authAuditOutcome(status)]);
  } catch {
    // Audit failure does not deny legitimate sign-in or expose request data.
    console.warn("AUTH_AUDIT_WRITE_FAILED");
  }
}
