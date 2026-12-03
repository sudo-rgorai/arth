import { describe, expect, it } from 'vitest';
import { generateSamplePortfolio } from '../data/samplePortfolio';
import type { Holding, Portfolio } from '../data/types';
import { computeLayout } from './layout';
import { Terrain } from './terrain';

function check(p: Portfolio) {
  const layout = computeLayout(p);
  const terrain = new Terrain(layout, 200);
  const spots = [
    ...Object.entries(layout.slots).map(([id, s]) => ({ id, ...s })),
    ...layout.goals.map((g) => ({ id: g.goal.id, x: g.x, z: g.z })),
  ];
  return { layout, terrain, spots };
}

describe('layout', () => {
  it('places every holding and goal of the sample on dry land', () => {
    const p = generateSamplePortfolio();
    const { layout, terrain, spots } = check(p);
    expect(Object.keys(layout.slots).sort()).toEqual([...p.holdings, ...p.debts].map((h) => h.id).sort());
    for (const s of spots) expect(terrain.isWater(s.x, s.z), s.id).toBe(false);
  });

  it('grows the coast around every holding, clear of the beach', () => {
    const { layout, terrain } = check(generateSamplePortfolio());
    for (const [id, s] of Object.entries(layout.slots)) expect(terrain.inland(s.x, s.z), id).toBeGreaterThan(s.clear + 10);
  });

  it('is not a disc: the coast swings well in and out', () => {
    const { terrain } = check(generateSamplePortfolio());
    const reach = Array.from({ length: 72 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      let r = 0;
      while (r < 400 && !terrain.isWater(Math.cos(a) * r, Math.sin(a) * r)) r += 1;
      return r;
    });
    expect(Math.max(...reach) - Math.min(...reach)).toBeGreaterThan(60);
  });

  it('splits the island into towns that cover every zone once', () => {
    const { layout } = check(generateSamplePortfolio());
    const zones = layout.towns.flatMap((t) => t.zones).sort();
    expect(zones).toEqual(Object.keys(layout.zones).sort());
  });

  it('keeps a big portfolio on the island with holdings apart', () => {
    const base = generateSamplePortfolio();
    const clone = (cls: Holding['assetClass'], n: number) => {
      const proto = base.holdings.find((h) => h.assetClass === cls)!;
      return Array.from({ length: n }, (_, i) => ({ ...proto, id: `${cls}-${i}` }));
    };
    const p: Portfolio = {
      ...base,
      holdings: [...clone('equity', 20), ...clone('mutual_fund', 12), ...clone('fd', 6), ...clone('bond', 3), ...clone('savings', 1), ...clone('gold', 1)],
    };
    const { terrain, spots } = check(p);
    for (const s of spots) expect(terrain.isWater(s.x, s.z), s.id).toBe(false);
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const d = Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z);
        expect(d, `${spots[i].id} vs ${spots[j].id}`).toBeGreaterThan(12);
      }
    }
  });
});
