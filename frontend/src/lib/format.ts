// Deterministic formatters (no Intl) so server and browser render identically.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Indian-grouped rupee amount, e.g. 135970 -> ₹1,35,970 */
export function inr(amount: number): string {
  const digits = Math.round(Math.abs(amount)).toString();
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}` : last3;
  return `${amount < 0 ? "-" : ""}₹${grouped}`;
}

/** 2026-12-09 -> 09 Dec 2026 */
export function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  const month = MONTHS[Number(m) - 1];
  if (!y || !d || !month) return iso;
  return `${d} ${month} ${y}`;
}

/** 2026-12-10T09:12 -> 10 Dec 2026, 09:12 */
export function fmtDateTime(iso: string): string {
  const time = iso.slice(11, 16);
  return time ? `${fmtDate(iso)}, ${time}` : fmtDate(iso);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function pct(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}
