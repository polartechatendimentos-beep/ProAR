import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { neon } from "@neondatabase/serverless";
import { AuthRequestError } from "./auth-request-security.ts";
import { requiredSecret } from "./security-env.ts";

export const AUTH_ATTEMPT_LIMIT = 30;
export const AUTH_WINDOW_SECONDS = 60;

// Only trust the platform's IP header when deployed on Vercel.
export function authRateLimitKey(headers: Headers, secret: string, onVercel: boolean): string | null {
  if (!onVercel) return null;
  const raw = headers.get("x-vercel-forwarded-for")?.trim() ?? "";
  const family = isIP(raw);
  if (!family) return null;
  const ip = family === 6 ? new URL("http://[" + raw + "]/").hostname.slice(1, -1) : raw;
  return createHmac("sha256", secret).update("proar-auth-ip-v1:" + ip).digest("hex");
}

export const AUTH_ATTEMPT_SQL = `
WITH expired AS (
  DELETE FROM proar_auth_rate_limit WHERE key IN (
    SELECT key FROM proar_auth_rate_limit
    WHERE window_ends_at < now() - interval '24 hours' AND key <> $1
    ORDER BY window_ends_at LIMIT 100 FOR UPDATE SKIP LOCKED
  )
), consumed AS (
  INSERT INTO proar_auth_rate_limit(key, attempts, window_ends_at)
  VALUES ($1, 1, now() + interval '60 seconds')
  ON CONFLICT (key) DO UPDATE SET
    attempts = CASE WHEN proar_auth_rate_limit.window_ends_at <= now() THEN 1
      ELSE LEAST(proar_auth_rate_limit.attempts + 1, 31) END,
    window_ends_at = CASE WHEN proar_auth_rate_limit.window_ends_at <= now()
      THEN now() + interval '60 seconds' ELSE proar_auth_rate_limit.window_ends_at END
  RETURNING attempts
)
SELECT attempts FROM consumed`;

export function authAttemptAllowed(attempts: unknown): boolean {
  return typeof attempts === "number" && Number.isInteger(attempts) && attempts >= 1 && attempts <= AUTH_ATTEMPT_LIMIT;
}

export async function enforceAuthRateLimit(request: Request) {
  // Deploy the migration and verify the environment before enabling this guard.
  if (process.env.PROAR_AUTH_RATE_LIMIT_ENABLED !== "true") return;
  let attempts: unknown;
  try {
    const key = authRateLimitKey(request.headers, requiredSecret("PROAR_SESSION_SECRET"), process.env.VERCEL === "1");
    const url = process.env.PROAR_NEON_DATABASE_URL ?? process.env.PROAR_NEON_POSTGRES_URL ?? process.env.PROAR_NEON_POSTGRES_URL_NON_POOLING ?? process.env.PROAR_NEON_DATABASE_URL_UNPOOLED;
    if (!key || !url) throw new Error("rate limit unavailable");
    const rows = await neon(url).query(AUTH_ATTEMPT_SQL, [key]);
    attempts = rows[0]?.attempts;
    if (typeof attempts !== "number" || !Number.isInteger(attempts) || attempts < 1 || attempts > AUTH_ATTEMPT_LIMIT + 1) throw new Error("invalid attempt counter");
  } catch {
    throw new AuthRequestError("Autenticação temporariamente indisponível. Tente novamente.", 503);
  }
  if (!authAttemptAllowed(attempts)) throw new AuthRequestError("Muitas tentativas. Aguarde um minuto e tente novamente.", 429);
}
