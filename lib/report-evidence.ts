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

export function validateReportAttachments(checklist: unknown, before: unknown, after: unknown) {
  const isChecklist = (value: unknown): value is Record<string, boolean> =>
    typeof value === "object" && value !== null && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype &&
    Object.entries(value).every(([key, checked]) => key.trim().length > 0 && typeof checked === "boolean");
  const isPhotos = (value: unknown): value is string[] =>
    Array.isArray(value) && value.every(photo => typeof photo === "string" && photo.trim().length > 0);
  const checks = checklist ?? {};
  const photosBefore = before ?? [];
  const photosAfter = after ?? [];
  if (!isChecklist(checks) || !isPhotos(photosBefore) || !isPhotos(photosAfter)) return null;
  return { checklist: checks, fotosAntes: photosBefore, fotosDepois: photosAfter };
}

export function optionalSchedule(value: unknown): Date | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : undefined;
}
