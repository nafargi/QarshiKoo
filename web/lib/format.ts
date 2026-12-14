/** Fixed demo clock. The whole mock runs "as of" this moment (org timezone America/New_York). */
export const TODAY = "2026-10-19";
export const NOW_LABEL = "19 Oct 2026, 10:42";
export const NOW_STAMP = "2026-10-19 10:42";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
});

export function money(cents: number): string {
  return usd.format(cents / 100);
}

/** Whole-dollar form for dense summaries. */
export function moneyShort(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

function utc(d: string): number {
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, day);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}

export function addDays(d: string, n: number): string {
  const t = new Date(utc(d) + n * 86_400_000);
  return t.toISOString().slice(0, 10);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function dateLabel(d: string | null | undefined): string {
  if (!d) return "Undated";
  const [y, m, day] = d.slice(0, 10).split("-").map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

export function dateShort(d: string): string {
  const [, m, day] = d.slice(0, 10).split("-").map(Number);
  return `${day} ${MONTHS[m - 1]}`;
}

export function stampLabel(s: string): string {
  return `${dateShort(s)}, ${s.slice(11, 16)}`;
}

export function relDay(d: string): string {
  const n = daysBetween(TODAY, d);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

/** Small synchronous hash for the mock's content hashes and audit chain (not cryptographic). */
export function fnv(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 + c, 2246822519) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}

export const pct = (n: number) => `${Math.round(n * 100)}%`;
