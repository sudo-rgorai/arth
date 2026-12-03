/**
 * What villagers say. Every line describes the player's own numbers at the current month
 * in plain words; none of it is advice ("buy", "sell", "you should") — villagers explain,
 * the player decides.
 */
import {
  debtAt,
  emisLeft,
  formatCompact,
  formatINR,
  formatMonth,
  formatPct,
  monthsToMaturity,
  pointAt,
  purchasesUpTo,
  returnOf,
  volatilityAt,
} from '../data/stats';
import type { Holding, Portfolio } from '../data/types';
import type { VillagerDef } from '../world/layout';

const held = (p: Portfolio, t: number, ...classes: Holding['assetClass'][]) =>
  p.holdings.filter((h) => classes.includes(h.assetClass) && pointAt(h, t).value > 0);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function farmer(p: Portfolio, t: number): string[] {
  const fds = held(p, t, 'fd');
  const bonds = held(p, t, 'bond');
  const lines = [
    'Welcome to the farms! Each fenced field is a fixed deposit. The bigger the field, the more money is planted in it.',
  ];
  const next = fds
    .map((h) => ({ h, left: monthsToMaturity(p, h, t) ?? Infinity }))
    .filter((x) => x.left > 0)
    .sort((a, b) => a.left - b.left)[0];
  if (next && next.left <= 3) {
    lines.push(
      `${next.h.name} is golden: it matures in ${plural(Math.max(1, Math.round(next.left)), 'month')}. ` +
        'When it does, you choose what happens next: renew it, move it somewhere else, or let it flow into the lake.',
    );
  } else if (next) {
    lines.push(`Nothing's ripe this season. ${next.h.name} is next, in about ${plural(Math.round(next.left), 'month')}.`);
  } else {
    lines.push('No deposits planted right now. The soil is resting.');
  }
  if (bonds.length) {
    lines.push(
      `The fields with hedgerows are bonds: ${plural(bonds.length, 'of them', 'of them')}. ` +
        'Their colour follows their return, like everything else on the island.',
    );
  }
  return lines;
}

function ranger(p: Portfolio, t: number): string[] {
  const funds = held(p, t, 'mutual_fund');
  if (!funds.length) return ['The forest is quiet. Plant a fund and a grove will grow here.'];
  const counts = funds.map((h) => ({ h, n: purchasesUpTo(h, t) })).sort((a, b) => b.n - a.n);
  const lines = [
    'Every grove is one mutual fund. The tall tree is what the fund is worth today. Each little tree around it is one instalment you put in.',
    `${counts[0].h.name} has the thickest grove: ${plural(counts[0].n, 'small tree')}. That's ${plural(counts[0].n, 'month')} of showing up.`,
  ];
  const regular = funds.find((h) => h.plan === 'regular');
  if (regular) {
    lines.push(
      `${regular.name} is a regular plan. Part of what it costs goes to a distributor as commission; ` +
        'the direct plan of the same fund usually costs a little less each year.',
    );
  }
  return lines;
}

function guide(p: Portfolio, t: number): string[] {
  const stocks = held(p, t, 'equity');
  if (!stocks.length) return ['No peaks yet. When you own a share, a mountain rises here.'];
  const jumpiest = stocks.map((h) => ({ h, v: volatilityAt(h, t) })).sort((a, b) => b.v - a.v)[0];
  const below = stocks.filter((h) => returnOf(pointAt(h, t)) < 0);
  const lines = [
    'Each peak is one stock. Its height is what it is worth; the gold ring around it is what you paid.',
    `${jumpiest.h.name} shimmers the most. Over the last year it has swung about ${Math.round(jumpiest.v * 100)}% a year.`,
  ];
  lines.push(
    below.length
      ? `${plural(below.length, 'peak is', 'peaks are')} below ${below.length === 1 ? 'its' : 'their'} ring right now: worth less than you paid. Red rock, see?`
      : 'Every peak stands above its ring today: each one is worth more than you paid.',
  );
  return lines;
}

function miner(p: Portfolio, t: number): string[] {
  const gold = held(p, t, 'gold')[0];
  if (!gold) return ['No gold in the pile yet.'];
  const pt = pointAt(gold, t);
  const first = gold.history.findIndex((x) => x.value > 0);
  return [
    `That pile is your gold: ${formatCompact(pt.value)}. The taller it stands, the more it's worth.`,
    `You first put gold here in ${formatMonth(p.months[first])}. Since then it's ${formatPct(returnOf(pt))} on what you paid.`,
    'Gold often moves differently from shares. Watch the pennant on the hill: its colour is the return, its flutter is how jumpy the price has been.',
  ];
}

function keeper(p: Portfolio, t: number): string[] {
  const sav = held(p, t, 'savings')[0];
  if (!sav) return ['The lake is dry today.'];
  return [
    `This lake is your bank balance: ${formatCompact(pointAt(sav, t).value)}. Its size is the money; it's calm because savings don't swing.`,
    'Money you can reach in a day is your shelter when something goes wrong. Many people like to keep a few months of expenses here.',
    `A calm lake grows slowly, though${sav.rate ? `: about ${sav.rate}% a year` : ''}.`,
  ];
}

function fisher(p: Portfolio, t: number): string[] {
  const i = Math.round(t);
  const r = p.marketReturn[i] ?? 0;
  let worst = 1;
  for (let k = 1; k < p.marketReturn.length; k++) if (p.marketReturn[k] < p.marketReturn[worst]) worst = k;
  return [
    r < -0.03
      ? `Rough water this month: the market fell ${formatPct(r)}. That's what the storm is.`
      : r > 0.02
        ? `Fine sailing this month: the market rose ${formatPct(r)}.`
        : `Quiet sea this month: the market moved ${formatPct(r)}.`,
    `Worst storm I've seen here was ${formatMonth(p.months[worst])}: ${formatPct(p.marketReturn[worst])} in a single month. The island was still standing afterwards.`,
    'The sky shows the whole market, not your holdings. For those, walk the island.',
  ];
}

function foreman(p: Portfolio, t: number): string[] {
  const loans = p.debts.filter((d) => d.kind === 'loan');
  const cards = p.debts.filter((d) => d.kind === 'card');
  const lines = [
    'This is the quarry: what you owe. Mountains rise for what you own; pits go down for what you borrowed, just as deep as a mountain would be tall.',
  ];
  for (const d of loans) {
    const pt = debtAt(d, t);
    if (pt.outstanding <= 0) {
      lines.push(
        (d.startMonth ?? 0) > t
          ? `${d.name}: not dug yet.`
          : `${d.name} is filled in: paid off. That flat patch with the stone is where the pit used to be.`,
      );
      continue;
    }
    const left = emisLeft(d, t);
    lines.push(
      `${d.name}: ${formatCompact(pt.outstanding)} still to fill, at ${d.rate}% a year. ` +
        `Each EMI of ${formatINR(d.emi ?? 0)} tips some earth in; this month about ${formatINR(pt.interest)} of it was interest. ` +
        `${plural(left, 'EMI')} to go: count the terraces, one per year.`,
    );
  }
  for (const c of cards) {
    const pt = debtAt(c, t);
    const used = c.limit ? Math.round((pt.outstanding / c.limit) * 100) : 0;
    lines.push(
      pt.carried > 0
        ? `See those tall thorns in the ${c.name} plot? That's ${formatCompact(pt.carried)} carried past the due date. ` +
            `Carried card balances here cost about ${c.rate}% a year, and it compounds: the brambles spread every month they stay.`
        : `The ${c.name} plot is cut back: this month's bill was paid in full, so there's no interest. ` +
            `The fence is your limit; you used about ${used}% of it.`,
    );
  }
  return lines;
}

export function villagerLines(v: VillagerDef, p: Portfolio, t: number): string[] {
  switch (v.zone) {
    case 'fields':
      return farmer(p, t);
    case 'mutual_fund':
      return ranger(p, t);
    case 'equity':
      return guide(p, t);
    case 'gold':
      return miner(p, t);
    case 'savings':
      return keeper(p, t);
    case 'coast':
      return fisher(p, t);
    case 'debts':
      return foreman(p, t);
  }
}
