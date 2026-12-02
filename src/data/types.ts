/** Unified portfolio model. Every source (CAS, broker, manual entry, sample data) maps into this. */

export type AssetClass = 'equity' | 'mutual_fund' | 'fd' | 'bond' | 'savings' | 'gold';

/** One month of one holding. `value === 0` means the holding wasn't held that month. */
export interface Point {
  /** Net money put in so far (₹). */
  invested: number;
  /** Market / accrued value at month end (₹). */
  value: number;
}

export interface Holding {
  id: string;
  name: string;
  assetClass: AssetClass;
  /** Short descriptor, e.g. "Flexi cap · Direct". */
  detail: string;
  /** For mutual funds: regular plans pay distributor commission. */
  plan?: 'direct' | 'regular';
  /** Annual rate (%) for FDs, bonds, savings. */
  rate?: number;
  /** Month index (into Portfolio.months) the FD/bond started. */
  startMonth?: number;
  /** Maturity as 'YYYY-MM'. */
  maturity?: string;
  /** Unit price index for market-linked assets; used to measure volatility without SIP cash-flow noise. */
  price?: number[];
  /** Aligned with Portfolio.months. */
  history: Point[];
}

/** One month of one debt. */
export interface DebtPoint {
  /** What is owed at month end (₹): loan principal left, or the card's statement balance. */
  outstanding: number;
  /** Card only: balance not paid by the due date, which starts charging interest. */
  carried: number;
  /** Interest charged this month (₹). */
  interest: number;
}

/** A loan or credit card. Shown in The Quarry: loans are pits, cards are fenced bramble plots. */
export interface Debt {
  id: string;
  name: string;
  lender: string;
  kind: 'loan' | 'card';
  /** Annual interest rate (%). For cards, the rate on carried balances. */
  rate: number;
  /** Loans: amount borrowed, EMI, start month index, tenure in months. */
  principal?: number;
  emi?: number;
  startMonth?: number;
  tenureMonths?: number;
  /** Cards: credit limit. */
  limit?: number;
  /** Aligned with Portfolio.months. */
  history: DebtPoint[];
}

/** A savings goal. Shown as a landmark at the end of a path whose paved length = progress. */
export interface Goal {
  id: string;
  name: string;
  /** Amount needed (₹). */
  target: number;
  /** Target month 'YYYY-MM'. */
  by: string;
  /** Holdings earmarked for this goal; their combined value is the progress. */
  fundedBy: string[];
  landmark: 'house' | 'school' | 'lighthouse';
}

export interface Portfolio {
  label: string;
  /** 'YYYY-MM', oldest first. */
  months: string[];
  /** Broad-market monthly return (fraction) per month; drives the weather. */
  marketReturn: number[];
  holdings: Holding[];
  goals: Goal[];
  debts: Debt[];
}
