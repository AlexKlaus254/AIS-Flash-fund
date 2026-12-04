export const usd = (n: number, opts: { cents?: boolean } = {}) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: opts.cents ? 2 : 0,
    maximumFractionDigits: opts.cents ? 2 : n % 1 === 0 ? 0 : 2,
  }).format(n);

export const usdCents = (n: number) => usd(n, { cents: true });

export const pct = (fraction: number) =>
  `${(fraction * 100).toFixed((fraction * 100) % 1 === 0 ? 0 : 1)}%`;

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export function relativeTime(iso: string, now = new Date()): string {
  const diff = (now.getTime() - new Date(iso).getTime()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return rtf.format(-Math.round(diff), "second");
  if (abs < 3600) return rtf.format(-Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(-Math.round(diff / 3600), "hour");
  if (abs < 604800) return rtf.format(-Math.round(diff / 86400), "day");
  if (abs < 2629800) return rtf.format(-Math.round(diff / 604800), "week");
  return rtf.format(-Math.round(diff / 2629800), "month");
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
