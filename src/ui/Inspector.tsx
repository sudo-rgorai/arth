import {
  CLASS_INFO,
  formatINR,
  formatMonth,
  formatPct,
  monthsToMaturity,
  pointAt,
  returnOf,
  volatilityAt,
} from '../data/stats';
import type { Holding, Portfolio } from '../data/types';
import { LineChart } from './LineChart';

const ENCODING: Record<Holding['assetClass'], string> = {
  equity: 'Height = value · colour = return · shimmering peak = volatility · gold ring = what you put in',
  mutual_fund: 'Big tree: height = value · canopy colour = return · sway = volatility · gold ring = what you put in. Each small tree = one instalment.',
  fd: 'Field area = value · crops ripen as maturity nears',
  bond: 'Field area = value · hedge colour = return',
  gold: 'Pile height = value · pennant colour = return · flutter = volatility · gold ring = what you put in',
  savings: 'Lake area = balance · calm because savings don’t swing',
};

export const VALUE_COLOR = '#2F8A55';
export const INVESTED_COLOR = '#C38F35';

export function Inspector({ portfolio, holding, t, onClose }: {
  portfolio: Portfolio;
  holding: Holding;
  t: number;
  onClose: () => void;
}) {
  const pt = pointAt(holding, t);
  const ret = returnOf(pt);
  const vol = volatilityAt(holding, t);
  const left = monthsToMaturity(portfolio, holding, t);
  const info = CLASS_INFO[holding.assetClass];
  const held = pt.value > 0;
  const isSavings = holding.assetClass === 'savings';

  return (
    <aside className="panel inspector">
      <header>
        <div>
          <div className="eyebrow">{info.label} · {info.terrain}</div>
          <h2>{holding.name}</h2>
          <div className="muted">{holding.detail}</div>
        </div>
        <button className="icon" onClick={onClose} aria-label="Close details">×</button>
      </header>

      {!held ? (
        <p className="muted">
          {left !== null && left <= 0 ? 'Matured — the money moved to your savings lake.' : 'Not held in this month.'}
        </p>
      ) : (
        <dl className="stats">
          <div><dt>Value</dt><dd>{formatINR(pt.value)}</dd></div>
          {!isSavings && <div><dt>Invested</dt><dd>{formatINR(pt.invested)}</dd></div>}
          {!isSavings && (
            <div>
              <dt>Return</dt>
              <dd className={ret >= 0 ? 'up' : 'down'}>{formatINR(pt.value - pt.invested)} ({formatPct(ret)})</dd>
            </div>
          )}
          {holding.rate !== undefined && <div><dt>Rate</dt><dd>{holding.rate}% a year</dd></div>}
          {vol > 0.02 && <div><dt>Volatility</dt><dd>{(vol * 100).toFixed(0)}% a year</dd></div>}
          {holding.maturity && <div><dt>Matures</dt><dd>{formatMonth(holding.maturity)}</dd></div>}
        </dl>
      )}

      {held && holding.assetClass === 'fd' && left !== null && left <= 3 && (
        <p className="callout">
          <strong>Ready to harvest.</strong> This FD matures in {Math.max(1, Math.round(left))} month{Math.round(left) === 1 ? '' : 's'}.
          Decide now: renew, move it to a debt fund, or top up your emergency lake.
        </p>
      )}
      {held && holding.plan === 'regular' && (
        <p className="callout">
          <strong>Regular plan.</strong> Part of what you pay goes to a distributor as commission. The direct plan of
          the same fund usually costs about 0.5–1% a year less.
        </p>
      )}

      <LineChart
        months={portfolio.months}
        t={t}
        height={120}
        series={
          isSavings
            ? [{ label: 'Balance', color: VALUE_COLOR, values: holding.history.map((p) => p.value) }]
            : [
                { label: 'Value', color: VALUE_COLOR, values: holding.history.map((p) => p.value) },
                { label: 'Invested', color: INVESTED_COLOR, dashed: true, values: holding.history.map((p) => p.invested) },
              ]
        }
      />
      <p className="encoding">{ENCODING[holding.assetClass]}</p>
    </aside>
  );
}
