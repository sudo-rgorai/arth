import { useMemo } from 'react';
import { formatCompact, formatMonth, netWorthAt } from '../data/stats';
import type { Portfolio } from '../data/types';
import { stormFor } from '../world/Weather';
import { VALUE_COLOR } from './Inspector';

/** Play button + month scrubber over a net-worth sparkline. Storm months are marked. */
export function Timeline({ portfolio, t, playing, onScrub, onTogglePlay }: {
  portfolio: Portfolio;
  t: number;
  playing: boolean;
  onScrub: (t: number) => void;
  onTogglePlay: () => void;
}) {
  const n = portfolio.months.length;
  const totals = useMemo(() => portfolio.months.map((_, i) => netWorthAt(portfolio, i)), [portfolio]);
  const max = Math.max(...totals) * 1.05;
  const line = totals.map((v, i) => `${i ? 'L' : 'M'}${(i / (n - 1)) * 100},${30 - (v / max) * 28}`).join('');
  const month = portfolio.months[Math.round(t)];

  return (
    <div className="panel timeline">
      <button className="play" onClick={onTogglePlay} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="month">
        <strong>{formatMonth(month)}</strong>
        <span className="muted">{formatCompact(netWorthAt(portfolio, t))}</span>
      </div>
      <div className="track">
        <svg viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden>
          <path d={`${line}L100,30L0,30Z`} fill={VALUE_COLOR} opacity={0.14} />
          <path d={line} fill="none" stroke={VALUE_COLOR} strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="storms" aria-hidden>
          {portfolio.marketReturn.map((r, i) =>
            stormFor(r) > 0.3 ? <i key={i} style={{ left: `${(i / (n - 1)) * 100}%` }} title="Storm: market fell" /> : null,
          )}
        </div>
        <input
          type="range"
          min={0}
          max={n - 1}
          step={1}
          value={Math.round(t)}
          onChange={(e) => onScrub(Number(e.target.value))}
          aria-label="Month"
          aria-valuetext={formatMonth(month)}
        />
      </div>
    </div>
  );
}
