export function audioDurationLabel(metadata: number | null, recorded: number | null) {
  const seconds = [metadata, recorded].find(value => value !== null && Number.isFinite(value) && value > 0);
  if (seconds == null) return null;
  const total = Math.max(1, Math.round(seconds));
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
