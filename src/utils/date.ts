export function nowIso(): string {
  return new Date().toISOString();
}

export function formatRelative(iso: string | undefined): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "—";
  const diff = Date.now() - then;
  const abs = Math.abs(diff);
  const fmt = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"} ago`;
  if (abs < 60_000) return "just now";
  if (abs < 3_600_000) return fmt(Math.floor(abs / 60_000), "minute");
  if (abs < 86_400_000) return fmt(Math.floor(abs / 3_600_000), "hour");
  if (abs < 30 * 86_400_000) return fmt(Math.floor(abs / 86_400_000), "day");
  return new Date(iso).toLocaleDateString();
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString();
}
