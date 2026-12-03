import { useMemo } from 'react';
import { debtAt, emisLeft, formatINR, formatMonth, interestPaidUpTo, monthLabelAt } from '../data/stats';
import type { Debt, Portfolio } from '../data/types';
import { INVESTED_COLOR, VALUE_COLOR } from './Inspector';
import { LineChart } from './LineChart';

const DEBT_COLOR = '#B8483E';

export function DebtInspector({ portfolio, debt, t, onClose }: {
  portfolio: Portfolio;
  debt: Debt;
  t: number;
  onClose: () => void;
}) {
  const pt = debtAt(debt, t);
  const isLoan = debt.kind === 'loan';
  const left = emisLeft(debt, t);
  const interestSoFar = interestPaidUpTo(debt, t);

  const series = useMemo(
    () =>
      isLoan
        ? [{ label: 'Still owed', color: DEBT_COLOR, values: debt.history.map((h) => h.outstanding) }]
        : [
            { label: 'Monthly bill', color: VALUE_COLOR, values: debt.history.map((h) => h.outstanding) },
            { label: 'Carried (charging interest)', color: INVESTED_COLOR, dashed: true, values: debt.history.map((h) => h.carried) },
          ],
    [debt, isLoan],
  );

  const started = !isLoan || t >= (debt.startMonth ?? 0) - 0.5;
  const paidMonths = debt.history.slice(0, Math.round(t) + 1).filter((h) => h.outstanding > 0 && h.carried === 0).length;
  const billedMonths = debt.history.slice(0, Math.round(t) + 1).filter((h) => h.outstanding > 0).length;

  return (
    <aside className="panel inspector">
      <header>
        <div>
          <div className="eyebrow">{isLoan ? 'Loan · Pit' : 'Credit card · Bramble plot'}</div>
          <h2>{debt.name}</h2>
          <div className="muted">{debt.lender} · {debt.rate}% a year</div>
        </div>
        <button className="icon" onClick={onClose} aria-label="Close details">×</button>
      </header>

      {!started ? (
        <p className="muted">Not taken yet. It starts in {formatMonth(monthLabelAt(portfolio, debt.startMonth ?? 0))}.</p>
      ) : isLoan ? (
        <>
          <dl className="stats">
            <div><dt>Still owed</dt><dd>{formatINR(pt.outstanding)}</dd></div>
            <div><dt>Borrowed</dt><dd>{formatINR(debt.principal ?? 0)}</dd></div>
            <div><dt>EMI</dt><dd>{formatINR(debt.emi ?? 0)}</dd></div>
            <div><dt>EMIs left</dt><dd>{left}</dd></div>
            <div><dt>Interest this month</dt><dd>{formatINR(pt.interest)}</dd></div>
            <div><dt>Interest so far</dt><dd>{formatINR(interestSoFar)}</dd></div>
          </dl>
          {pt.outstanding > 0 && (
            <p className="callout">
              Of this month's {formatINR(debt.emi ?? 0)} EMI, {formatINR(pt.interest)} was interest and{' '}
              {formatINR((debt.emi ?? 0) - pt.interest)} paid down the loan. Early on, more of each EMI is interest.
            </p>
          )}
        </>
      ) : (
        <>
          <dl className="stats">
            <div><dt>This month's bill</dt><dd>{formatINR(pt.outstanding)}</dd></div>
            <div><dt>Limit</dt><dd>{formatINR(debt.limit ?? 0)}</dd></div>
            <div><dt>Used</dt><dd>{Math.round((pt.outstanding / (debt.limit ?? 1)) * 100)}% of limit</dd></div>
            <div><dt>Carried</dt><dd className={pt.carried > 0 ? 'down' : ''}>{formatINR(pt.carried)}</dd></div>
            <div><dt>Interest this month</dt><dd>{formatINR(pt.interest)}</dd></div>
            <div><dt>Paid in full</dt><dd>{paidMonths} of {billedMonths} months</dd></div>
          </dl>
          {pt.carried > 0 ? (
            <p className="callout">
              <strong>{formatINR(pt.carried)} carried.</strong> Card interest here is {debt.rate}% a year and compounds
              monthly: that's the tall thorny patch.
            </p>
          ) : (
            <p className="callout">
              <strong>Paid in full.</strong> No interest this month: the plot is cut back to stubble.
            </p>
          )}
        </>
      )}

      <LineChart months={portfolio.months} t={t} height={120} series={series} />
      <p className="encoding">
        {isLoan
          ? 'Pit depth = still owed (same scale as mountain heights) · wall colour = interest rate · one terrace per year of EMIs left'
          : 'Fence = credit limit · covered ground = this month’s bill · tall red thorns = balance carried past the due date'}
      </p>
    </aside>
  );
}
