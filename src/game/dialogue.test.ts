import { describe, expect, it } from 'vitest';
import { generateSamplePortfolio } from '../data/samplePortfolio';
import { computeLayout } from '../world/layout';
import { villagerLines } from './dialogue';

describe('villager dialogue', () => {
  const p = generateSamplePortfolio();
  const { villagers } = computeLayout(p);

  it('every villager has something to say at every month', () => {
    for (let t = 0; t < p.months.length; t++) {
      for (const v of villagers) {
        const lines = villagerLines(v, p, t);
        expect(lines.length, `${v.name} @${t}`).toBeGreaterThan(0);
        for (const l of lines) {
          expect(l, `${v.name} @${t}`).not.toMatch(/NaN|undefined|Infinity/);
        }
      }
    }
  });

  it('never gives buy/sell advice', () => {
    for (let t = 0; t < p.months.length; t++) {
      for (const v of villagers) {
        for (const l of villagerLines(v, p, t)) expect(l.toLowerCase()).not.toMatch(/\b(you should|buy now|sell now|must buy|must sell)\b/);
      }
    }
  });

  it('the farmer knows which FD is ripening at the latest month', () => {
    const meera = villagers.find((v) => v.id === 'v-meera')!;
    expect(villagerLines(meera, p, p.months.length - 1).join(' ')).toMatch(/Narmada Bank FD is golden/);
  });

  it('the foreman notices the carried card balance after Diwali, and not otherwise', () => {
    const gopal = villagers.find((v) => v.id === 'v-gopal')!;
    expect(villagerLines(gopal, p, p.months.indexOf('2025-10')).join(' ')).toMatch(/tall thorns/);
    expect(villagerLines(gopal, p, p.months.length - 1).join(' ')).toMatch(/paid in full/);
  });
});
