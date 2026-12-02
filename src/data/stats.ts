import type { AssetClass, Debt, DebtPoint, Goal, Holding, Point, Portfolio } from './types';

/** Interpolated point at fractional month `t`. */
export function pointAt(h: Holding, t: number): Point {
  const n = h.history.length;
  const tc = Math.min(Math.max(t, 0), n - 1);
  const i = Math.floor(tc);
  const f = tc - i;
  const a = h.history[i];
  const b = h.history[Math.min(i + 1, n - 1)];
  // Don't fade between "not held" and "held": snap so a new holding appears in its month.
  if (a.value === 0 || b.value === 0) return f < 0.5 ? a : b;
  return { invested: a.invested + (b.invested - a.invested) * f, value: a.value + (b.value - a.value) * f };
}

/** Absolute return as a fraction (0.12 = +12%). */
export function returnOf(p: Point): number {
  return p.invested > 0 ? p.value / p.invested - 1 : 0;
}

/** Annualised volatility of the unit price over the trailing 12 months (fraction). */
export function volatilityAt(h: Holding, t: number): number {
  if (!h.price) return 0;
  const end = Math.min(Math.round(t), h.price.length - 1);
  const start = Math.max(1, end - 11);
  const rs: number[] = [];
  for (let i = start; i <= end; i++) rs.push(h.price[i] / h.price[i - 1] - 1);
  if (rs.length < 2) return 0;
  const mean = rs.reduce((s, r) => s + r, 0) / rs.length;
  const v = rs.reduce((s, r) => s + (r - mean) ** 2, 0) / (rs.length - 1);
  return Math.sqrt(v) * Math.sqrt(12);
}

export interface Totals {
  invested: number;
  value: number;
}

export function totalsAt(p: Portfolio, t: number, filter?: (h: Holding) => boolean): Totals {
  let invested = 0;
  let value = 0;
  for (const h of p.holdings) {
    if (filter && !filter(h)) continue;
    const pt = pointAt(h, t);
    invested += pt.invested;
    value += pt.value;
  }
  return { invested, value };
}

export const CLASS_ORDER: AssetClass[] = ['equity', 'mutual_fund', 'fd', 'bond', 'gold', 'savings'];

export const CLASS_INFO: Record<AssetClass, { label: string; terrain: string }> = {
  equity: { label: 'Stocks', terrain: 'Mountains' },
  mutual_fund: { label: 'Mutual funds', terrain: 'Grove' },
  fd: { label: 'Fixed deposits', terrain: 'Crop fields' },
  bond: { label: 'Bonds', terrain: 'Hedged field' },
  gold: { label: 'Gold', terrain: 'Gold pile' },
  savings: { label: 'Bank savings', terrain: 'Lake' },
};

/** Largest single-holding value ever, for a fixed height scale across all time. */
export function maxHoldingValue(p: Portfolio, classes: AssetClass[]): number {
  let m = 1;
  for (const h of p.holdings) {
    if (!classes.includes(h.assetClass)) continue;
    for (const pt of h.history) m = Math.max(m, pt.value);
  }
  return m;
}

/** Months from `t` until a holding matures (negative if past). */
export function monthsToMaturity(p: Portfolio, h: Holding, t: number): number | null {
  if (!h.maturity) return null;
  const [y, m] = h.maturity.split('-').map(Number);
  const [y0, m0] = p.months[0].split('-').map(Number);
  return y * 12 + m - (y0 * 12 + m0) - t;
}

const inrFull = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });

export function formatINR(v: number): string {
  return inrFull.format(Math.round(v));
}

/** ₹4.2L / ₹1.05Cr style. */
export function formatCompact(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? '−' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(0)}k`;
  return `${sign}₹${a.toFixed(0)}`;
}

export function formatPct(r: number): string {
  const s = (r * 100).toFixed(1);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${s.replace('-', '')}%`;
}

export function formatMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

/** How far along a goal is at month t: value of its earmarked holdings vs the target. */
export function goalProgress(p: Portfolio, g: Goal, t: number): { funded: number; fraction: number } {
  let funded = 0;
  for (const id of g.fundedBy) {
    const h = p.holdings.find((x) => x.id === id);
    if (h) funded += pointAt(h, t).value;
  }
  return { funded, fraction: Math.min(1, funded / g.target) };
}

/** Months from `t` until a 'YYYY-MM' date. */
export function monthsUntil(p: Portfolio, ym: string, t: number): number {
  const [y, m] = ym.split('-').map(Number);
  const [y0, m0] = p.months[0].split('-').map(Number);
  return y * 12 + m - (y0 * 12 + m0) - t;
}

/** Number of purchases (months where money went in) up to month t — SIP instalments, top-ups. */
export function purchasesUpTo(h: Holding, t: number): number {
  let n = 0;
  const end = Math.min(Math.floor(t + 0.5), h.history.length - 1);
  for (let i = 0; i <= end; i++) {
    const prev = i === 0 ? 0 : h.history[i - 1].invested;
    if (h.history[i].invested > prev + 1) n++;
  }
  return n;
}

/** Debt at fractional month t (interpolated like holdings; snaps when a debt starts or ends). */
export function debtAt(d: Debt, t: number): DebtPoint {
  const n = d.history.length;
  const tc = Math.min(Math.max(t, 0), n - 1);
  const i = Math.floor(tc);
  const f = tc - i;
  const a = d.history[i];
  const b = d.history[Math.min(i + 1, n - 1)];
  if (a.outstanding === 0 || b.outstanding === 0) return f < 0.5 ? a : b;
  const mix = (x: number, y: number) => x + (y - x) * f;
  return { outstanding: mix(a.outstanding, b.outstanding), carried: mix(a.carried, b.carried), interest: mix(a.interest, b.interest) };
}

/** Everything owed at month t. */
export function debtsAt(p: Portfolio, t: number): number {
  return p.debts.reduce((s, d) => s + debtAt(d, t).outstanding, 0);
}

/** Net worth = what you own − what you owe. */
export function netWorthAt(p: Portfolio, t: number): number {
  return totalsAt(p, t).value - debtsAt(p, t);
}

/** Loan: EMIs still to pay after month t. */
export function emisLeft(d: Debt, t: number): number {
  if (d.kind !== 'loan' || d.startMonth === undefined || !d.tenureMonths) return 0;
  return Math.max(0, d.startMonth + d.tenureMonths - Math.round(t));
}

/** Total interest charged from the start up to month t. */
export function interestPaidUpTo(d: Debt, t: number): number {
  let s = 0;
  for (let i = 0; i <= Math.min(Math.round(t), d.history.length - 1); i++) s += d.history[i].interest;
  return s;
}

/** 'YYYY-MM' for a month index (may lie outside the portfolio's range). */
export function monthLabelAt(p: Portfolio, i: number): string {
  const [y0, m0] = p.months[0].split('-').map(Number);
  const total = y0 * 12 + (m0 - 1) + i;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}
