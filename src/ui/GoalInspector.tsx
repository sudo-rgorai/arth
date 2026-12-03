import { useMemo } from 'react';
import { formatINR, formatMonth, goalProgress, monthsUntil } from '../data/stats';
import type { Goal, Portfolio } from '../data/types';
import { INVESTED_COLOR, VALUE_COLOR } from './Inspector';
import { LineChart } from './LineChart';

const LANDMARK_NAME: Record<Goal['landmark'], string> = { house: 'House', school: 'School', lighthouse: 'Lighthouse' };

export function GoalInspector({ portfolio, goal, t, onClose }: {
  portfolio: Portfolio;
  goal: Goal;
  t: number;
  onClose: () => void;
}) {
  const { funded, fraction } = goalProgress(portfolio, goal, t);
  const left = Math.max(0, monthsUntil(portfolio, goal.by, t));
  const gap = Math.max(0, goal.target - funded);
  // Deliberately simple: what it takes with no growth at all. Honest, not a forecast.
  const perMonth = left > 0 ? gap / left : gap;
  const series = useMemo(
    () => [
      { label: 'Funded', color: VALUE_COLOR, values: portfolio.months.map((_, i) => goalProgress(portfolio, goal, i).funded) },
      { label: 'Target', color: INVESTED_COLOR, dashed: true, values: portfolio.months.map(() => goal.target) },
    ],
    [portfolio, goal],
  );
  const names = goal.fundedBy.map((id) => portfolio.holdings.find((h) => h.id === id)?.name ?? id);

  return (
    <aside className="panel inspector">
      <header>
        <div>
          <div className="eyebrow">Goal · {LANDMARK_NAME[goal.landmark]}</div>
          <h2>{goal.name}</h2>
          <div className="muted">By {formatMonth(goal.by)}</div>
        </div>
        <button className="icon" onClick={onClose} aria-label="Close details">×</button>
      </header>

      <div className="goal-bar" role="progressbar" aria-valuenow={Math.round(fraction * 100)} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${fraction * 100}%` }} />
      </div>

      <dl className="stats">
        <div><dt>Funded</dt><dd>{formatINR(funded)}</dd></div>
        <div><dt>Target</dt><dd>{formatINR(goal.target)}</dd></div>
        <div><dt>Progress</dt><dd>{(fraction * 100).toFixed(1)}%</dd></div>
        <div><dt>Time left</dt><dd>{left >= 12 ? `${(left / 12).toFixed(1)} years` : `${Math.round(left)} months`}</dd></div>
      </dl>

      {fraction < 1 && (
        <p className="callout">
          <strong>{formatINR(perMonth)} a month</strong> would close the gap by {formatMonth(goal.by)} even with zero growth.
          Any growth makes it less.
        </p>
      )}

      <LineChart months={portfolio.months} t={t} height={120} series={series} />
      <p className="encoding">
        Funded by: {names.join(', ')}.
      </p>
      <p className="encoding">Paved length of the path = progress. The landmark lights up when the goal is fully funded.</p>
    </aside>
  );
}
