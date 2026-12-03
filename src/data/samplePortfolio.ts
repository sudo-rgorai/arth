/**
 * Ghost-mode sample portfolio: three years of a fictional Indian investor's money.
 * All fund, bank and company names are invented. Deterministic (seeded), so the demo
 * looks the same every time.
 */
import { gaussian, mulberry32 } from './random';
import type { Debt, DebtPoint, Goal, Holding, Point, Portfolio } from './types';

const START_YEAR = 2023;
const START_MONTH = 12; // Dec 2023
const N_MONTHS = 37; // through Dec 2026

export function monthLabel(i: number): string {
  const total = START_YEAR * 12 + (START_MONTH - 1) + i;
  const y = Math.floor(total / 12);
  const m = (total % 12) + 1;
  return `${y}-${String(m).padStart(2, '0')}`;
}

/** Month index relative to the sample start; may be outside [0, N). */
function indexOf(ym: string): number {
  const [y, m] = ym.split('-').map(Number);
  return y * 12 + (m - 1) - (START_YEAR * 12 + (START_MONTH - 1));
}

const months = Array.from({ length: N_MONTHS }, (_, i) => monthLabel(i));
const calMonth = (i: number) => Number(months[i].slice(5));

function marketSeries(rng: () => number): number[] {
  const r = months.map((_, i) => (i === 0 ? 0 : 0.011 + 0.035 * gaussian(rng)));
  // Scripted episodes so the time slider has a story: a sharp autumn-2024 correction
  // and a shorter dip in early 2026. SIPs keep running through both (Steady Hand).
  const episodes: Record<string, number> = {
    '2024-09': -0.055,
    '2024-10': -0.075,
    '2024-11': -0.035,
    '2024-12': 0.02,
    '2025-01': 0.045,
    '2026-02': -0.05,
    '2026-03': -0.042,
    '2026-04': 0.05,
  };
  for (const [ym, v] of Object.entries(episodes)) r[indexOf(ym)] = v;
  return r;
}

interface PriceSpec {
  beta: number;
  drift: number; // extra monthly drift
  vol: number; // idiosyncratic monthly vol
}

function priceSeries(rng: () => number, mkt: number[], s: PriceSpec): number[] {
  const p = [100];
  for (let i = 1; i < N_MONTHS; i++) {
    const r = s.beta * mkt[i] + s.drift + s.vol * gaussian(rng);
    p.push(p[i - 1] * Math.max(0.5, 1 + r));
  }
  return p;
}

/** Turn a price series plus a list of purchases into a month-by-month history. */
function unitsHistory(price: number[], buys: (i: number) => number): Point[] {
  let units = 0;
  let invested = 0;
  return price.map((p, i) => {
    const amt = buys(i);
    if (amt > 0) {
      units += amt / p;
      invested += amt;
    }
    return { invested, value: units * p };
  });
}

const sip = (from: number, amount: number) => (i: number) => (i >= from ? amount : 0);
const lumps = (byMonth: Record<number, number>) => (i: number) => byMonth[i] ?? 0;
const plus = (...fs: ((i: number) => number)[]) => (i: number) => fs.reduce((s, f) => s + f(i), 0);

function fdHistory(principal: number, ratePct: number, start: number, tenure: number): Point[] {
  return months.map((_, i) => {
    if (i < start || i >= start + tenure) return { invested: 0, value: 0 };
    const quarters = Math.floor((i - start) / 3);
    return { invested: principal, value: principal * (1 + ratePct / 400) ** quarters };
  });
}

function fdMaturityValue(principal: number, ratePct: number, tenure: number) {
  return principal * (1 + ratePct / 400) ** Math.floor(tenure / 3);
}

export function generateSamplePortfolio(seed = 3141): Portfolio {
  const rng = mulberry32(seed);
  const mkt = marketSeries(rng);
  const holdings: Holding[] = [];

  const market = (
    id: string,
    name: string,
    assetClass: Holding['assetClass'],
    detail: string,
    spec: PriceSpec,
    buys: (i: number) => number,
    extra: Partial<Holding> = {},
  ) => {
    const price = priceSeries(rng, mkt, spec);
    holdings.push({ id, name, assetClass, detail, price, history: unitsHistory(price, buys), ...extra });
  };

  // --- Equity (mountains) ---
  market('eq-indus', 'Indus Software Ltd', 'equity', 'IT services · 1 buy',
    { beta: 1.1, drift: 0.004, vol: 0.055 }, lumps({ 1: 100_000 }));
  market('eq-kaveri', 'Kaveri Power Ltd', 'equity', 'Utilities · bought the dip',
    { beta: 1.2, drift: 0.006, vol: 0.065 }, lumps({ 5: 60_000, 11: 40_000 }));
  market('eq-himalaya', 'Himalaya Consumer Ltd', 'equity', 'FMCG · defensive',
    { beta: 0.6, drift: 0.002, vol: 0.03 }, lumps({ 0: 80_000 }));
  market('eq-deccan', 'Deccan Steel Ltd', 'equity', 'Metals · cyclical',
    { beta: 1.5, drift: -0.012, vol: 0.075 }, lumps({ 14: 70_000 }));

  // --- Mutual funds (forest, one tree per fund) ---
  market('mf-banyan', 'Banyan Flexi Cap Fund', 'mutual_fund', 'Flexi cap · Direct · SIP ₹10k',
    { beta: 0.95, drift: 0.001, vol: 0.01 }, sip(0, 10_000), { plan: 'direct' });
  market('mf-peepal', 'Peepal Nifty 50 Index Fund', 'mutual_fund', 'Index · Direct · SIP ₹8k',
    { beta: 1.0, drift: 0, vol: 0.003 }, sip(0, 8_000), { plan: 'direct' });
  market('mf-neem', 'Neem Small Cap Fund', 'mutual_fund', 'Small cap · Regular · SIP ₹5k',
    { beta: 1.4, drift: 0.002, vol: 0.025 }, plus(lumps({ 4: 150_000 }), sip(6, 5_000)), { plan: 'regular' });
  market('mf-tulsi', 'Tulsi Short Duration Fund', 'mutual_fund', 'Debt · Direct',
    { beta: 0, drift: 0.0062, vol: 0.002 }, lumps({ 2: 200_000 }), { plan: 'direct' });
  market('mf-ashoka', 'Ashoka ELSS Tax Saver', 'mutual_fund', 'ELSS · Direct · tax-season top-ups',
    { beta: 1.05, drift: 0.001, vol: 0.012 }, (i) => (calMonth(i) === 1 || calMonth(i) === 3 ? 25_000 : 0),
    { plan: 'direct' });

  // --- Fixed deposits (plains / crop fields) ---
  const fds = [
    { id: 'fd-sahyadri', name: 'Sahyadri Bank FD', principal: 300_000, rate: 7.1, start: 0, tenure: 24 },
    { id: 'fd-narmada', name: 'Narmada Bank FD', principal: 200_000, rate: 7.4, start: 14, tenure: 24 },
    { id: 'fd-godavari', name: 'Godavari Small Finance Bank FD', principal: 100_000, rate: 8.0, start: 20, tenure: 36 },
  ];
  for (const f of fds) {
    holdings.push({
      id: f.id,
      name: f.name,
      assetClass: 'fd',
      detail: `${f.rate}% · ${f.tenure / 12 >= 1 ? `${f.tenure / 12} yr` : `${f.tenure} mo`}`,
      rate: f.rate,
      startMonth: f.start,
      maturity: monthLabel(f.start + f.tenure),
      history: fdHistory(f.principal, f.rate, f.start, f.tenure),
    });
  }

  // --- Bond (a hedged field on the plains) ---
  market('bond-gsec', 'GoI 7.18% 2033 G-Sec', 'bond', 'Government bond · coupon 7.18%',
    { beta: 0, drift: 0.0058, vol: 0.004 }, lumps({ 6: 150_000 }),
    { rate: 7.18, startMonth: 6, maturity: '2033-08' });

  // --- Gold (the mine): Dhanteras buys each autumn ---
  market('gold', 'Gold (SGB + coins)', 'gold', 'Sovereign Gold Bonds & coins',
    { beta: -0.15, drift: 0.013, vol: 0.03 }, lumps({ 0: 60_000, 11: 40_000, 23: 40_000 }));

  // --- Savings (the lake) ---
  const sahyadri = fds[0];
  const maturedAt = sahyadri.start + sahyadri.tenure;
  let bal = 240_000;
  const savings: Point[] = months.map((_, i) => {
    if (i > 0) {
      bal = bal * (1 + 0.03 / 12) + 7_000 + 6_000 * gaussian(rng);
      if (i === maturedAt) bal += fdMaturityValue(sahyadri.principal, sahyadri.rate, sahyadri.tenure);
      if (i === 14) bal -= 200_000; // moved into the Narmada FD
      if (i === 20) bal -= 100_000; // moved into the Godavari FD
      if (i === 28) bal -= 60_000; // family wedding
    }
    // A bank account has no "cost": what you hold is what you have.
    return { invested: bal, value: bal };
  });
  holdings.push({
    id: 'savings', name: 'Savings account', assetClass: 'savings', detail: '3% interest · instant access',
    rate: 3, history: savings,
  });

  // --- Added later. Appended after savings so every holding above keeps its exact numbers. ---
  market('eq-konkan', 'Konkan Ports Ltd', 'equity', 'Infrastructure · ports',
    { beta: 1.3, drift: 0.005, vol: 0.05 }, lumps({ 2: 120_000 }));
  market('eq-satpura', 'Satpura Cement Ltd', 'equity', 'Cement · cyclical',
    { beta: 0.9, drift: -0.004, vol: 0.045 }, lumps({ 7: 75_000 }));
  market('eq-thar', 'Thar Solar Ltd', 'equity', 'Renewables · high growth, high swing',
    { beta: 1.6, drift: 0.006, vol: 0.09 }, lumps({ 9: 50_000, 20: 50_000 }));
  market('eq-sundarban', 'Sundarban Finance Ltd', 'equity', 'Financials · lender',
    { beta: 1.2, drift: 0.001, vol: 0.04 }, lumps({ 3: 90_000 }));
  market('mf-kadamba', 'Kadamba Balanced Advantage Fund', 'mutual_fund', 'Hybrid · Direct · one lump sum',
    { beta: 0.55, drift: 0.002, vol: 0.008 }, lumps({ 3: 250_000 }), { plan: 'direct' });
  market('mf-arjuna', 'Arjuna Mid Cap Fund', 'mutual_fund', 'Mid cap · Direct · SIP ₹6k',
    { beta: 1.25, drift: 0.002, vol: 0.018 }, sip(8, 6_000), { plan: 'direct' });
  market('bond-ncd', 'Coastal Highways 8.1% NCD 2029', 'bond', 'Corporate bond (NCD) · AA+',
    { beta: 0, drift: 0.0066, vol: 0.003 }, lumps({ 10: 100_000 }),
    { rate: 8.1, startMonth: 10, maturity: '2029-03' });

  const goals: Goal[] = [
    {
      id: 'goal-home', name: 'Home down payment', target: 2_000_000, by: '2030-12', landmark: 'house',
      fundedBy: ['mf-banyan', 'mf-peepal', 'mf-kadamba', 'fd-narmada'],
    },
    {
      id: 'goal-education', name: "Child's education", target: 1_500_000, by: '2036-06', landmark: 'school',
      fundedBy: ['mf-ashoka', 'mf-tulsi', 'bond-ncd'],
    },
    {
      id: 'goal-retirement', name: 'Retirement', target: 30_000_000, by: '2050-12', landmark: 'lighthouse',
      fundedBy: ['mf-neem', 'mf-arjuna', 'eq-indus', 'eq-kaveri', 'eq-himalaya', 'eq-deccan', 'eq-konkan',
        'eq-satpura', 'eq-thar', 'eq-sundarban', 'gold', 'bond-gsec'],
    },
  ];

  return { label: 'Ghost portfolio (sample)', months, marketReturn: mkt, holdings, goals, debts: sampleDebts(seed) };
}

/** Standard EMI for a reducing-balance loan. */
export function emiFor(principal: number, ratePct: number, months: number): number {
  const r = ratePct / 1200;
  return (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
}

/**
 * A car loan and a credit card. Uses its own random stream so adding debts never changes
 * any holding above. The card is paid in full every month except after Diwali 2025, when
 * a balance is carried for two months and then cleared.
 */
function sampleDebts(seed: number): Debt[] {
  const rng = mulberry32(seed + 7);

  const principal = 400_000;
  const rate = 9.5;
  const tenure = 60;
  const start = indexOf('2024-06');
  const emi = emiFor(principal, rate, tenure);
  let bal = 0;
  const loan: DebtPoint[] = months.map((_, i) => {
    if (i < start) return { outstanding: 0, carried: 0, interest: 0 };
    if (i === start) {
      bal = principal;
      return { outstanding: bal, carried: 0, interest: 0 };
    }
    if (bal <= 0) return { outstanding: 0, carried: 0, interest: 0 };
    const interest = bal * (rate / 1200);
    bal = Math.max(0, bal + interest - emi);
    return { outstanding: bal, carried: 0, interest };
  });

  const apr = 42;
  const limit = 150_000;
  const diwali = indexOf('2025-10');
  // What gets paid against each statement (Infinity = paid in full).
  const payments: Record<number, number> = { [diwali]: 40_000, [diwali + 1]: 50_000 };
  let carried = 0;
  const card: DebtPoint[] = months.map((_, i) => {
    const spend = i === diwali ? 110_000 : 22_000 + rng() * 16_000;
    const interest = carried * (apr / 1200);
    const statement = carried + interest + spend;
    const paid = Math.min(statement, payments[i] ?? Infinity);
    carried = statement - paid;
    return { outstanding: statement, carried, interest };
  });

  return [
    {
      id: 'loan-car', name: 'Car loan', lender: 'Sahyadri Bank', kind: 'loan', rate,
      principal, emi, startMonth: start, tenureMonths: tenure, history: loan,
    },
    {
      id: 'card-rewards', name: 'Rewards credit card', lender: 'Godavari Bank', kind: 'card', rate: apr,
      limit, history: card,
    },
  ];
}
