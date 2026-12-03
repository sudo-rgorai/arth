import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { formatCompact, formatMonth } from '../data/stats';

export interface Series {
  label: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

interface Props {
  months: string[];
  series: Series[];
  /** Current time (fractional month) — drawn as a cursor line. */
  t: number;
  height?: number;
  /** Show a legend + end labels (on for ≥2 series). */
  legend?: boolean;
}

/** Track the container's pixel width so the SVG draws 1:1 (no stretched text). */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(300);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(120, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Small line chart with a hover crosshair + tooltip. One y-axis, always from zero. */
export function LineChart({ months, series, t, height = 160, legend = series.length > 1 }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [box, W] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const pad = { l: 8, r: legend ? 52 : 8, t: 10, b: 18 };
  const H = height;
  const n = months.length;

  const { max, x, y } = useMemo(() => {
    const max = Math.max(1, ...series.flatMap((s) => s.values)) * 1.08;
    const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
    const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
    return { max, x, y };
  }, [series, n, H, W, pad.l, pad.r, pad.t, pad.b]);

  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const area = (vals: number[]) => `${path(vals)}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`;

  const onMove = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((vx - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(Math.min(n - 1, Math.max(0, i)));
  };

  const yearTicks = months.map((m, i) => [m, i] as const).filter(([m]) => m.endsWith('-01'));

  return (
    <div className="chart" ref={box}>
      {legend && (
        <div className="chart-legend">
          {series.map((s) => (
            <span key={s.label}>
              <svg width="18" height="8" aria-hidden>
                <line x1="0" y1="4" x2="18" y2="4" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? '4 3' : undefined} />
              </svg>
              {s.label}
            </span>
          ))}
        </div>
      )}
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={series.map((s) => s.label).join(' and ') + ' over time'}
      >
        {[0.5, 1].map((f) => (
          <line key={f} className="grid" x1={pad.l} x2={W - pad.r} y1={y(max * f / 1.08)} y2={y(max * f / 1.08)} />
        ))}
        <line className="axis" x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} />
        {yearTicks.map(([m, i]) => (
          <text key={m} className="tick" x={x(i)} y={H - 4} textAnchor="middle">{m.slice(0, 4)}</text>
        ))}
        {series.length === 1 && <path d={area(series[0].values)} fill={series[0].color} opacity={0.12} />}
        {series.map((s) => (
          <path key={s.label} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2}
            strokeDasharray={s.dashed ? '5 4' : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        ))}
        {legend && endLabelYs(series.map((s) => y(s.values[n - 1]))).map((ly, k) => (
          <text key={series[k].label} className="end-label" x={W - pad.r + 6} y={ly + 4}>
            {formatCompact(series[k].values[n - 1])}
          </text>
        ))}
        <line className="cursor" x1={x(t)} x2={x(t)} y1={pad.t} y2={y(0)} />
        {hover !== null && (
          <>
            <line className="crosshair" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={y(0)} />
            {series.map((s) => (
              <circle key={s.label} cx={x(hover)} cy={y(s.values[hover])} r={4} fill={s.color} stroke="#F4F6F1" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            ))}
          </>
        )}
      </svg>
      {hover !== null && (
        <div className="tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <strong>{formatMonth(months[hover])}</strong>
          {series.map((s) => (
            <span key={s.label}>
              <i style={{ background: s.color }} />
              {s.label} {formatCompact(s.values[hover])}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Push end labels apart so close values don't print on top of each other. */
function endLabelYs(ys: number[], gap = 13): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) {
    order[k].y = Math.max(order[k].y, order[k - 1].y + gap);
  }
  const out = new Array<number>(ys.length);
  for (const o of order) out[o.i] = o.y;
  return out;
}
