import { useMemo } from 'react';
import {
  CLASS_INFO,
  CLASS_ORDER,
  formatINR,
  formatMonth,
  debtAt,
  emisLeft,
  formatPct,
  goalProgress,
  pointAt,
  returnOf,
  totalsAt,
} from '../data/stats';
import type { Portfolio } from '../data/types';
import { INVESTED_COLOR, VALUE_COLOR } from './Inspector';
import { LineChart } from './LineChart';

/** The 2D fallback: every number behind the world, at the selected month. */
export function TableView({ portfolio, t, onSelect }: {
  portfolio: Portfolio;
  t: number;
  onSelect: (id: string) => void;
}) {
  const totals = totalsAt(portfolio, t);
  const debtTotal = portfolio.debts.reduce((sum, d) => sum + debtAt(d, t).outstanding, 0);
  const series = useMemo(() => {
    const ts = portfolio.months.map((_, i) => totalsAt(portfolio, i));
    return [
      { label: 'Assets', color: VALUE_COLOR, values: ts.map((x) => x.value) },
      { label: 'Invested', color: INVESTED_COLOR, dashed: true, values: ts.map((x) => x.invested) },
    ];
  }, [portfolio]);

  const groups = CLASS_ORDER.map((c) => {
    const rows = portfolio.holdings
      .filter((h) => h.assetClass === c)
      .map((h) => ({ h, pt: pointAt(h, t) }))
      .filter((r) => r.pt.value > 0);
    const sub = totalsAt(portfolio, t, (h) => h.assetClass === c);
    return { c, rows, sub };
  }).filter((g) => g.rows.length);

  return (
    <div className="table-view">
      <div className="table-inner">
        <section className="panel">
          <h2>What you own over time</h2>
          <LineChart months={portfolio.months} series={series} t={t} height={200} />
        </section>

        <section className="panel">
          <h2>Allocation · {formatMonth(portfolio.months[Math.round(t)])}</h2>
          <div className="bars">
            {groups.map(({ c, sub }) => {
              const share = sub.value / totals.value;
              return (
                <div className="bar-row" key={c}>
                  <span className="bar-label">{CLASS_INFO[c].label}</span>
                  <span className="bar-track"><span className="bar-fill" style={{ width: `${share * 100}%` }} /></span>
                  <span className="bar-value">{(share * 100).toFixed(0)}%</span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel wide">
          <h2>Goals · {formatMonth(portfolio.months[Math.round(t)])}</h2>
          <div className="goals">
            {portfolio.goals.map((g) => {
              const { funded, fraction } = goalProgress(portfolio, g, t);
              return (
                <button key={g.id} className="goal-row" onClick={() => onSelect(g.id)}>
                  <span className="goal-name">
                    {g.name}
                    <span className="muted small"> by {formatMonth(g.by)}</span>
                  </span>
                  <span className="goal-bar"><span style={{ width: `${fraction * 100}%` }} /></span>
                  <span className="num">{formatINR(funded)} of {formatINR(g.target)} · {(fraction * 100).toFixed(0)}%</span>
                </button>
              );
            })}
          </div>
        </section>

        {portfolio.debts.length > 0 && (
          <section className="panel wide">
            <h2>What you owe · {formatMonth(portfolio.months[Math.round(t)])}</h2>
            <table>
              <thead>
                <tr>
                  <th>Debt</th>
                  <th>World</th>
                  <th className="num">Rate</th>
                  <th className="num">EMI / limit</th>
                  <th className="num">Owed</th>
                  <th className="num">Status</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.debts.map((d) => {
                  const pt = debtAt(d, t);
                  const loan = d.kind === 'loan';
                  const status = loan
                    ? pt.outstanding > 0
                      ? `${emisLeft(d, t)} EMIs left`
                      : t < (d.startMonth ?? 0) ? 'Not yet taken' : 'Paid off'
                    : pt.carried > 0
                      ? `${formatINR(pt.carried)} carried`
                      : 'Paid in full';
                  return (
                    <tr key={d.id} onClick={() => onSelect(d.id)} className="clickable">
                      <td>
                        {d.name}
                        <div className="muted small">{d.lender}</div>
                      </td>
                      <td className="muted">{loan ? 'Pit' : 'Bramble plot'}</td>
                      <td className="num">{d.rate}%</td>
                      <td className="num">{formatINR(loan ? d.emi ?? 0 : d.limit ?? 0)}</td>
                      <td className="num">{formatINR(pt.outstanding)}</td>
                      <td className={`num ${!loan && pt.carried > 0 ? 'down' : ''}`}>{status}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={4}>Total owed</th>
                  <td className="num">{formatINR(debtTotal)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
            <p className="networth-line">
              <strong>Net worth {formatINR(totals.value - debtTotal)}</strong>
              <span className="muted"> = {formatINR(totals.value)} you own − {formatINR(debtTotal)} you owe</span>
            </p>
          </section>
        )}

        <section className="panel wide">
          <table>
            <thead>
              <tr>
                <th>Holding</th>
                <th>World</th>
                <th className="num">Invested</th>
                <th className="num">Value</th>
                <th className="num">Return</th>
              </tr>
            </thead>
            {groups.map(({ c, rows, sub }) => (
              <tbody key={c}>
                <tr className="group">
                  <th colSpan={2}>{CLASS_INFO[c].label}</th>
                  <td className="num">{c === 'savings' ? '' : formatINR(sub.invested)}</td>
                  <td className="num">{formatINR(sub.value)}</td>
                  <td className="num">{c === 'savings' ? '' : formatPct(returnOf(sub))}</td>
                </tr>
                {rows.map(({ h, pt }) => {
                  const r = returnOf(pt);
                  return (
                    <tr key={h.id} onClick={() => onSelect(h.id)} className="clickable">
                      <td>
                        {h.name}
                        <div className="muted small">{h.detail}</div>
                      </td>
                      <td className="muted">{CLASS_INFO[c].terrain}</td>
                      <td className="num">{c === 'savings' ? '—' : formatINR(pt.invested)}</td>
                      <td className="num">{formatINR(pt.value)}</td>
                      <td className={`num ${r > 0 ? 'up' : r < 0 ? 'down' : ''}`}>{c === 'savings' ? '—' : formatPct(r)}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
            <tfoot>
              <tr>
                <th colSpan={2}>Total</th>
                <td className="num">{formatINR(totals.invested)}</td>
                <td className="num">{formatINR(totals.value)}</td>
                <td className="num">{formatPct(returnOf(totals))}</td>
              </tr>
            </tfoot>
          </table>
        </section>
      </div>
    </div>
  );
}
