export function executionEvidence(checkIn: unknown, checkOut: unknown, now = Date.now()) {
  const start = typeof checkIn === "string" ? Date.parse(checkIn) : NaN;
  const end = typeof checkOut === "string" ? Date.parse(checkOut) : NaN;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end > now) return null;
  const seconds = Math.floor((end - start) / 1000);
  const duration = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  return { checkIn: new Date(start), checkOut: new Date(end), duration };
}

export function reportCompany(sessionCompany: unknown, requested?: unknown): number | null {
  if (typeof sessionCompany !== "number" || !Number.isSafeInteger(sessionCompany) || sessionCompany <= 0) return null;
  if (requested !== undefined && requested !== null && String(requested) !== String(sessionCompany)) return null;
  return sessionCompany;
}
