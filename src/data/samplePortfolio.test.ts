import { describe, expect, it } from 'vitest';
import { generateSamplePortfolio } from './samplePortfolio';
import { debtsAt, emisLeft, goalProgress, monthsToMaturity, netWorthAt, pointAt, totalsAt } from './stats';

describe('sample portfolio', () => {
  const p = generateSamplePortfolio();

  it('is deterministic', () => {
    expect(generateSamplePortfolio()).toEqual(p);
  });

  it('has aligned, finite, non-negative histories', () => {
    for (const h of p.holdings) {
      expect(h.history).toHaveLength(p.months.length);
      for (const pt of h.history) {
        expect(Number.isFinite(pt.value)).toBe(true);
        expect(pt.value).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('covers every asset class', () => {
    const classes = new Set(p.holdings.map((h) => h.assetClass));
    expect([...classes].sort()).toEqual(['bond', 'equity', 'fd', 'gold', 'mutual_fund', 'savings']);
  });

  it('totals equal the sum of holdings', () => {
    const last = p.months.length - 1;
    const sum = p.holdings.reduce((s, h) => s + h.history[last].value, 0);
    expect(totalsAt(p, last).value).toBeCloseTo(sum, 6);
  });

  it('a matured FD disappears and its money lands in savings', () => {
    const fd = p.holdings.find((h) => h.id === 'fd-sahyadri')!;
    const sav = p.holdings.find((h) => h.id === 'savings')!;
    expect(fd.history[23].value).toBeGreaterThan(0);
    expect(fd.history[24].value).toBe(0);
    expect(sav.history[24].value - sav.history[23].value).toBeGreaterThan(300_000);
  });

  it('has an FD ready to harvest at the latest month', () => {
    const last = p.months.length - 1;
    const ready = p.holdings.filter((h) => {
      const m = monthsToMaturity(p, h, last);
      return h.assetClass === 'fd' && m !== null && m > 0 && m <= 3;
    });
    expect(ready.map((h) => h.id)).toEqual(['fd-narmada']);
  });

  it('pointAt snaps rather than fades in new holdings', () => {
    const stock = p.holdings.find((h) => h.id === 'eq-deccan')!;
    expect(pointAt(stock, 13.4).value).toBe(0);
    expect(pointAt(stock, 13.6).value).toBeGreaterThan(0);
  });

  it('goals are funded by real holdings and partly done', () => {
    const last = p.months.length - 1;
    const ids = new Set(p.holdings.map((h) => h.id));
    for (const g of p.goals) {
      for (const id of g.fundedBy) expect(ids.has(id)).toBe(true);
      const { fraction } = goalProgress(p, g, last);
      expect(fraction).toBeGreaterThan(0);
      expect(fraction).toBeLessThan(1);
    }
  });

  it('a holding funds at most one goal', () => {
    const all = p.goals.flatMap((g) => g.fundedBy);
    expect(new Set(all).size).toBe(all.length);
  });

  it('the car loan amortises to zero by the end of its tenure', () => {
    const loan = p.debts.find((d) => d.id === 'loan-car')!;
    const s = loan.startMonth!;
    expect(loan.history[s].outstanding).toBe(400_000);
    // Outstanding falls every month, and every EMI includes some interest.
    for (let i = s + 1; i < p.months.length; i++) {
      expect(loan.history[i].outstanding).toBeLessThan(loan.history[i - 1].outstanding);
      expect(loan.history[i].interest).toBeGreaterThan(0);
    }
    // Extend the amortisation to the end of tenure: the balance should land on ~0.
    let bal = loan.history[p.months.length - 1].outstanding;
    for (let i = p.months.length; i <= s + loan.tenureMonths!; i++) bal = bal * (1 + loan.rate / 1200) - loan.emi!;
    expect(Math.abs(bal)).toBeLessThan(1);
    expect(emisLeft(loan, p.months.length - 1)).toBe(s + 60 - (p.months.length - 1));
  });

  it('the card carries a balance only after Diwali 2025, then clears', () => {
    const card = p.debts.find((d) => d.kind === 'card')!;
    const carriedMonths = card.history.map((h, i) => (h.carried > 0 ? p.months[i] : null)).filter(Boolean);
    expect(carriedMonths).toEqual(['2025-10', '2025-11']);
    expect(card.history[p.months.indexOf('2025-12')].carried).toBe(0);
    for (const h of card.history) expect(h.outstanding).toBeLessThanOrEqual(card.limit!);
  });

  it('net worth is assets minus debts', () => {
    const last = p.months.length - 1;
    expect(netWorthAt(p, last)).toBeCloseTo(totalsAt(p, last).value - debtsAt(p, last), 6);
    expect(debtsAt(p, last)).toBeGreaterThan(0);
  });
});
