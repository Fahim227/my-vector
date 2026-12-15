export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = s % 60;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${x} s`;
  return `${x} s`;
}

export function formatBytes(b: number): string {
  return b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`;
}

/** Whole hours until `expiresAt`, never negative. */
export function hoursLeft(expiresAt: Date, now: number = Date.now()): number {
  return Math.max(0, Math.round((expiresAt.getTime() - now) / 3600e3));
}
