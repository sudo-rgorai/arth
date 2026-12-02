import { useEffect, useMemo, useRef } from 'react';
import type { PlayerState } from '../world/Player';
import type { Terrain } from '../world/terrain';

export interface TravelTarget {
  x: number;
  z: number;
  heading: number;
}

/** North-up map of the island: where you are, which way you face. Click a place to travel there. */
export function Minimap({ player, terrain, onTravel }: { player: PlayerState; terrain: Terrain; onTravel: (t: TravelTarget) => void }) {
  const arrow = useRef<SVGGElement>(null);
  const L = terrain.layout;
  const R = L.radius;

  // The island's shape, rasterised once from the terrain: grass inland, a sand rim at the shore.
  const land = useMemo(() => {
    const N = 220;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = N;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(N, N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = -R + ((i + 0.5) / N) * 2 * R;
        const z = -R + ((j + 0.5) / N) * 2 * R;
        if (terrain.isWater(x, z)) continue;
        const rgb = terrain.inland(x, z) < 10 ? [220, 205, 163] : [143, 191, 127];
        img.data.set([...rgb, 255], (j * N + i) * 4);
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL();
  }, [terrain, R]);

  const places = useMemo(() => {
    const face = (fx: number, fz: number, tx: number, tz: number) => Math.atan2(tx - fx, tz - fz);
    return [
      ...Object.values(L.zones).map((z) => ({
        key: z.key,
        name: z.name,
        x: z.x,
        z: z.z,
        r: z.r * 0.7,
        kind: 'zone' as const,
        // Land a little before the entrance sign so it's readable ahead of you.
        travel: (() => {
          const [ex, ez] = z.entrance;
          const len = Math.hypot(z.x - ex, z.z - ez) || 1;
          const x = ex - ((z.x - ex) / len) * 9;
          const zz = ez - ((z.z - ez) / len) * 9;
          return { x, z: zz, heading: face(x, zz, z.x, z.z) };
        })(),
      })),
      ...L.goals.map((g) => {
        // Stop well back along the path so the landmark is in view, not in your face.
        const [px, pz] = g.path[g.path.length - 1];
        const k = 24 / Math.max(1, Math.hypot(px - g.x, pz - g.z));
        const ex = g.x + (px - g.x) * k;
        const ez = g.z + (pz - g.z) * k;
        return {
          key: g.goal.id,
          name: g.goal.name,
          x: g.x,
          z: g.z,
          r: 7,
          kind: 'goal' as const,
          travel: { x: ex, z: ez, heading: face(ex, ez, g.x, g.z) },
        };
      }),
    ];
  }, [L]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const p = player.pos;
      // heading 0 faces +z (south on the map); SVG rotates clockwise.
      arrow.current?.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.z.toFixed(1)}) rotate(${(180 - (player.heading * 180) / Math.PI).toFixed(1)}) scale(${(R / 100).toFixed(2)})`);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [player, R]);

  const fs = R * 0.075;
  return (
    <div className="panel minimap" aria-label="Island map. Click a place to travel there.">
      <svg viewBox={`${-R} ${-R} ${R * 2} ${R * 2}`} width="100%" height="100%">
        <image href={land} x={-R} y={-R} width={R * 2} height={R * 2} />
        {L.paths.map((p, i) => (
          <polyline key={i} points={p.points.map(([x, z]) => `${x},${z}`).join(' ')} className="mm-path" style={{ strokeWidth: R * 0.014 }} />
        ))}
        {L.goals.map((g) => (
          <polyline key={g.goal.id} points={g.path.map(([x, z]) => `${x},${z}`).join(' ')} className="mm-goalpath" style={{ strokeWidth: R * 0.01 }} />
        ))}
        <circle
          cx={L.plaza.x} cy={L.plaza.z} r={L.plaza.r * 1.6} className="mm-plaza"
          onClick={() => onTravel({ x: L.spawn.x, z: L.spawn.z, heading: Math.PI })}
        >
          <title>Plaza</title>
        </circle>
        {places.map((p) => (
          <g key={p.key} className="mm-place" onClick={() => onTravel(p.travel)}>
            <title>Travel to {p.name}</title>
            <circle cx={p.x} cy={p.z} r={p.r} className={p.kind === 'zone' ? 'mm-zone' : 'mm-goal'} />
            {p.kind === 'zone' && (
              <text x={p.x} y={p.z} className="mm-label" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: fs, strokeWidth: fs * 0.25 }}>
                {p.name}
              </text>
            )}
          </g>
        ))}
        <g ref={arrow} pointerEvents="none">
          <path d="M0,-7 L5,5 L0,2.5 L-5,5 Z" className="mm-player" />
        </g>
      </svg>
    </div>
  );
}
