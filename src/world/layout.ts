/**
 * Where everything goes. Generated from the portfolio (how many holdings of each kind,
 * which goals), so a real CAS import with 20 stocks lays itself out just like the sample.
 */
import { maxHoldingValue } from '../data/stats';
import type { Goal, Holding, Portfolio } from '../data/types';
import { type Blob, type Coast, coastAlong, coastBound } from './coast';
import { pitMouth, pitRadius } from './mapping';

export type ZoneKey = 'equity' | 'mutual_fund' | 'fields' | 'savings' | 'gold' | 'debts';
export type Pt = readonly [number, number];

export type TownKey = 'village' | 'highlands' | 'harbour' | 'mining';

/** A town groups neighbouring zones by what the money does. Its ground is one lobe of the island. */
export interface Town {
  key: TownKey;
  name: string;
  /** Centre of its zones (minimap label). */
  x: number;
  z: number;
  zones: ZoneKey[];
}

export interface Zone {
  key: ZoneKey;
  name: string;
  x: number;
  z: number;
  /** Rough footprint radius (minimap, themed scenery). */
  r: number;
  /** Where the path from the plaza arrives and the zone's signpost stands. */
  entrance: Pt;
}

export interface Slot {
  x: number;
  z: number;
  /** Radius kept flat and free of scenery. */
  clear: number;
}

export interface GoalSite extends Slot {
  goal: Goal;
  /** The path from the plaza; its paved length shows progress. */
  path: Pt[];
}

export interface Path {
  points: Pt[];
}

/** Scenery set-pieces (not data). Kept flat and clear of scattered scenery. */
export interface Prop {
  kind: 'barn' | 'scarecrow' | 'spoil' | 'pier' | 'stones' | 'tipper' | 'hut' | 'boulders';
  x: number;
  z: number;
  r: number;
  /** Facing (radians, rotation about y). */
  angle: number;
}

export interface VillagerDef {
  id: string;
  name: string;
  role: string;
  look: 'farmer' | 'miner' | 'ranger' | 'guide' | 'keeper' | 'fisher' | 'foreman';
  /** Which zone they know about (drives their dialogue). */
  zone: ZoneKey | 'coast';
  /** Waypoints they stroll between, pausing at each to work. */
  route: Pt[];
  idle: 'hoe' | 'dig' | 'look' | 'fish';
  /** Seated on the pier instead of walking: fixed spot, height and facing. */
  seat?: { x: number; z: number; y: number; heading: number };
}

export interface Layout {
  /** How far the land can reach from the origin (sizes the terrain). */
  radius: number;
  /** The coastline's claims (see coast.ts). */
  coast: Coast;
  towns: Town[];
  plaza: { x: number; z: number; r: number };
  spawn: { x: number; z: number };
  zones: Record<ZoneKey, Zone>;
  /** Holding id → where it stands. */
  slots: Record<string, Slot>;
  goals: GoalSite[];
  /** Dirt paths (zone access). Goal paths live on their GoalSite. */
  paths: Path[];
  /** The floating अ island, out over the sea. */
  hero: { x: number; y: number; z: number };
  props: Prop[];
  villagers: VillagerDef[];
  /** Debt slots: the worked quarry ground (berms, gravel) hugs each of these. */
  quarrySites: Slot[];
}

const ZONE_OF: Record<Holding['assetClass'], ZoneKey> = {
  equity: 'equity',
  mutual_fund: 'mutual_fund',
  fd: 'fields',
  bond: 'fields',
  savings: 'savings',
  gold: 'gold',
};

/** Stock Peaks stand on this arc around the plaza (degrees; metres). */
export const PEAK_ARC = { from: -172, to: -76, inner: 104, outer: 130 };
const PEAK_MID = (PEAK_ARC.from + PEAK_ARC.to) / 2;

const CLEAR: Record<ZoneKey, number> = { equity: 18, mutual_fund: 11, fields: 13, savings: 25, gold: 19, debts: 13 };

const deg = (d: number) => (d * Math.PI) / 180;
const polar = (a: number, r: number): Pt => [Math.cos(a) * r, Math.sin(a) * r];
const xz = ([x, z]: Pt) => ({ x, z });
const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];

/** A gently bent path between two points (midpoint pushed sideways). */
function bentPath(a: Pt, b: Pt, bend: number): Pt[] {
  const mx = (a[0] + b[0]) / 2;
  const mz = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz) || 1;
  const m: Pt = [mx + (-dz / len) * bend, mz + (dx / len) * bend];
  return [a, m, b];
}

/** Point `dist` short of `to`, on the line from `from`. */
function shortOf(from: Pt, to: Pt, dist: number): Pt {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz) || 1;
  return [to[0] - (dx / len) * dist, to[1] - (dz / len) * dist];
}

export function computeLayout(p: Portfolio): Layout {
  const plaza = { x: 0, z: 0, r: 10 };
  const of = (k: ZoneKey) => p.holdings.filter((h) => ZONE_OF[h.assetClass] === k);
  const slots: Record<string, Slot> = {};

  // The Highlands. Stock Peaks: staggered rows along a north-western arc; more stocks → more
  // rows, balanced.
  const stocks = of('equity');
  const rows = Math.max(1, Math.ceil(stocks.length / 7));
  const perRow = Math.max(1, Math.ceil(stocks.length / rows));
  const span = PEAK_ARC.to - PEAK_ARC.from;
  stocks.forEach((h, i) => {
    const row = i % rows;
    const k = Math.floor(i / rows);
    const inRow = Math.ceil((stocks.length - row) / rows);
    const step = span / Math.max(inRow, perRow);
    const a = deg(PEAK_ARC.from + (k + 0.5) * step + (row % 2) * step * 0.5);
    // Rows 26 m apart (closer when there are many).
    const r = rows === 1 ? 116 : PEAK_ARC.inner + row * Math.min(26, 52 / (rows - 1));
    const [x, z] = polar(a, r);
    slots[h.id] = { x, z, clear: CLEAR.equity };
  });

  // Fund Forest: groves on a sunflower spiral in the west, below the peaks.
  const forest: Pt = [-115, 50];
  const funds = of('mutual_fund');
  // Spiral spacing shrinks for big fund lists so the forest stays on the island.
  const spacing = Math.min(21, 52 / Math.sqrt(Math.max(1, funds.length - 1)));
  funds.forEach((h, i) => {
    const r = spacing * Math.sqrt(i);
    const a = i * 2.39996 + 0.6;
    slots[h.id] = { x: forest[0] + Math.cos(a) * r, z: forest[1] + Math.sin(a) * r, clear: CLEAR.mutual_fund };
  });

  // The Harbour. FD Farms: a grid of fields in the east, three to a row.
  const farm: Pt = [122, 42];
  const fields = of('fields');
  const cols = 3;
  const frows = Math.ceil(fields.length / cols);
  fields.forEach((h, i) => {
    const c = i % cols;
    const r = Math.floor(i / cols);
    slots[h.id] = { x: farm[0] + (c - (cols - 1) / 2) * 25, z: farm[1] + (r - (frows - 1) / 2) * 25, clear: CLEAR.fields };
  });

  // The Harbour: the savings lake sits south of the farms, by the coast.
  const lake: Pt = [92, 118];
  of('savings').forEach((h) => (slots[h.id] = { x: lake[0], z: lake[1], clear: CLEAR.savings }));
  // Mining Town, to the north-east.
  const mine: Pt = [150, -95];
  of('gold').forEach((h) => (slots[h.id] = { x: mine[0], z: mine[1], clear: CLEAR.gold }));

  // The Quarry: debts, beside the Gold Mine — together a small mining district between the
  // farms, the mine and the peaks. Loans (pits) take the first spots, then cards (plots).
  const scaleMax = maxHoldingValue(p, ['equity', 'mutual_fund', 'gold']);
  const quarry: [number, number] = [99, -72];
  const debtSpots: Pt[] = [[87, -67], [112, -78], [63, -71]];
  [...p.debts].sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'loan' ? -1 : 1)).forEach((d, i) => {
    const [x, z] = debtSpots[i] ?? add(quarry, polar(deg(150 + (i - debtSpots.length) * 40), 40));
    const clear = d.kind === 'loan' ? pitMouth(pitRadius(d.principal ?? 0, scaleMax)) + 6 : CLEAR.debts;
    slots[d.id] = { x, z, clear };
  });
  const quarrySites = p.debts.map((d) => slots[d.id]);
  if (quarrySites.length) {
    // District centre = middle of the sites (for the title, minimap and signpost).
    quarry[0] = quarrySites.reduce((a, s) => a + s.x, 0) / quarrySites.length;
    quarry[1] = quarrySites.reduce((a, s) => a + s.z, 0) / quarrySites.length;
  }
  // The mining road leaves the farm path, passes the quarry gate and climbs to the mine.
  const quarryGate: Pt = [91, -45];
  const miningBend: Pt = [119, -47];

  const zoneDefs: [ZoneKey, string, Pt, number][] = [
    ['equity', 'Stock Peaks', polar(deg(PEAK_MID), 112), 55],
    ['mutual_fund', 'Fund Forest', forest, 58],
    ['fields', 'FD Farms', farm, 42],
    ['savings', 'Savings Lake', lake, 26],
    ['gold', 'Gold Mine', mine, 18],
    ['debts', 'The Quarry', quarry, 30],
  ];
  const zones = {} as Record<ZoneKey, Zone>;
  for (const [key, name, [x, z], r] of zoneDefs) {
    const entrance =
      key === 'equity' ? polar(deg(PEAK_MID), 74) : key === 'debts' ? quarryGate : shortOf([plaza.x, plaza.z], [x, z], r + 4);
    zones[key] = { key, name, x, z, r, entrance };
  }

  const paths: Path[] = [
    { points: bentPath([0, 0], zones.equity.entrance, 6) },
    { points: bentPath([0, 0], zones.mutual_fund.entrance, -7) },
    { points: bentPath([0, 0], zones.fields.entrance, 5) },
    { points: bentPath([0, 0], zones.savings.entrance, 6) },
    { points: [zones.fields.entrance, quarryGate, miningBend, zones.gold.entrance] },
  ];

  // Goals fan out south of the village; the farthest-off goal's lighthouse stands on a headland.
  const goalSpots: Record<Goal['landmark'], Pt> = {
    house: [-60, 105],
    school: [-4, 138],
    lighthouse: [40, 178],
  };
  const used = new Set<string>();
  const goals: GoalSite[] = p.goals.map((goal, i) => {
    let [x, z] = goalSpots[goal.landmark];
    // Two goals with the same landmark kind: fan them out along the coast.
    if (used.has(goal.landmark)) [x, z] = polar(deg(100 + i * 18), 150);
    used.add(goal.landmark);
    const start = polar(Math.atan2(z, x), plaza.r + 1);
    return { goal, x, z, clear: 12, path: bentPath(start, shortOf(start, [x, z], 8), (i % 2 ? -1 : 1) * 9) };
  });

  // Scenery set-pieces around the zones.
  const toMine = Math.atan2(zones.gold.entrance[1] - mine[1], zones.gold.entrance[0] - mine[0]);
  const props: Prop[] = [
    // Barn doors (its local -x side) face the fields.
    { kind: 'barn', x: farm[0] + 30, z: farm[1] - ((frows - 1) / 2) * 25 - 24, r: 13, angle: Math.atan2(36, 30) },
    ...(frows > 1
      ? [-0.5, 0.5].map((c) => ({ kind: 'scarecrow' as const, x: farm[0] + c * 25, z: farm[1], r: 1.5, angle: c }))
      : []),
    ...[1, -1].map((side) => ({
      kind: 'spoil' as const,
      x: mine[0] + Math.cos(toMine + side * 1.9) * 21,
      z: mine[1] + Math.sin(toMine + side * 1.9) * 21,
      r: 6,
      angle: side,
    })),
    // Quarry site: cut stone, spoil, a tipper cart, the foreman's hut, a boulder boundary.
    ...quarryDressing(quarrySites, Object.values(slots), [zones.fields.entrance, quarryGate, miningBend, zones.gold.entrance]),
  ];

  // The coast grows around everything placed so far.
  const townCentre = (keys: ZoneKey[]): Pt => [
    keys.reduce((a, k) => a + zones[k].x, 0) / keys.length,
    keys.reduce((a, k) => a + zones[k].z, 0) / keys.length,
  ];
  const coast = buildCoast(plaza, Object.values(slots), goals, props, paths);
  // Fill in the heart of the island (no lagoons between the village and its towns)…
  for (const keys of [['equity', 'mutual_fund'], ['gold', 'debts'], ['fields', 'savings']] as ZoneKey[][]) {
    const [x, z] = townCentre(keys);
    coast.soft.push({ x: x * 0.5, z: z * 0.5, r: 50 });
  }
  // …and carve coves between the towns, so each sits on its own stretch of coast.
  coast.bays.push(
    { x: 92, z: -182, r: 46 }, // north: between the peaks and the mine
    { x: 212, z: -42, r: 40 }, // east: between the mine and the farms
    { x: -200, z: 8, r: 42 }, // west: between the peaks and the forest
  );
  // The Harbour pier runs out to sea from the shore east of the lake.
  const pierAt = coastAlong(coast, lake, deg(12), 10);
  props.push({ kind: 'pier', ...xz(pierAt.at), r: 6, angle: pierAt.normal });

  const townDefs: [TownKey, string, ZoneKey[]][] = [
    ['highlands', 'The Highlands', ['equity', 'mutual_fund']],
    ['mining', 'Mining Town', ['gold', 'debts']],
    ['harbour', 'Harbour', ['fields', 'savings']],
  ];
  const towns: Town[] = [
    { key: 'village', name: 'Old Village', x: plaza.x, z: plaza.z + 40, zones: [] },
    ...townDefs.map(([key, name, keys]) => {
      const [x, z] = townCentre(keys);
      return { key, name, x, z, zones: keys };
    }),
  ];

  // Villagers: one per zone, walking routes that stay clear of the holdings themselves.
  const allSlots = Object.values(slots);
  const free = (x: number, z: number) => allSlots.every((sl) => Math.hypot(x - sl.x, z - sl.z) > sl.clear + 2);
  /** Push a point away from `c` until it's clear of every holding. */
  const nudge = (c: Pt, p: Pt): Pt => {
    let [x, z] = p;
    const dx = x - c[0];
    const dz = z - c[1];
    const len = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < 12 && !free(x, z); i++) {
      x += (dx / len) * 3;
      z += (dz / len) * 3;
    }
    return [x, z];
  };
  const [mex, mez] = zones.gold.entrance;
  const mf = Math.atan2(mex - mine[0], mez - mine[1]);
  const mineLocal = (lx: number, lz: number): Pt => [
    mine[0] + lx * Math.cos(mf) + lz * Math.sin(mf),
    mine[1] - lx * Math.sin(mf) + lz * Math.cos(mf),
  ];
  const lakeDock = Math.atan2(plaza.z - lake[1], plaza.x - lake[0]);
  const pier = props.find((p) => p.kind === 'pier')!;
  const fieldsBottom = farm[1] + (frows / 2) * 25 + 4;
  const villagers: VillagerDef[] = [
    {
      id: 'v-meera', name: 'Meera', role: 'farmer', look: 'farmer', zone: 'fields', idle: 'hoe',
      route: [[farm[0] - 37, farm[1] + 2], [farm[0], farm[1] + 2], [farm[0] + 37, farm[1] + 2], [farm[0], fieldsBottom]],
    },
    {
      id: 'v-kabir', name: 'Kabir', role: 'forest ranger', look: 'ranger', zone: 'mutual_fund', idle: 'look',
      route: [-80, -40, 0, 40, 80].map((d) => nudge(forest, add(forest, polar(deg(d), 40)))),
    },
    {
      id: 'v-tenzin', name: 'Tenzin', role: 'mountain guide', look: 'guide', zone: 'equity', idle: 'look',
      route: [-45, -15, 15, 45].map((d) => nudge([0, 0], polar(deg(PEAK_MID + d), 70))),
    },
    {
      id: 'v-ravi', name: 'Ravi', role: 'miner', look: 'miner', zone: 'gold', idle: 'dig',
      route: [mineLocal(-1.6, 9.5), mineLocal(1.9, 13), mineLocal(1.9, 17.5)],
    },
    {
      id: 'v-lakshmi', name: 'Lakshmi', role: 'lake keeper', look: 'keeper', zone: 'savings', idle: 'look',
      route: [-0.4, 0, 0.4].map((d) => add(lake, polar(lakeDock + d, 29))),
    },
    {
      id: 'v-gopal', name: 'Gopal', role: 'quarry foreman', look: 'foreman', zone: 'debts', idle: 'look',
      route: p.debts.length
        ? p.debts.map((d) => {
            const sl = slots[d.id];
            // Walk the near rim of each pit/plot, on the plaza side.
            return add([sl.x, sl.z], polar(Math.atan2(-sl.z, -sl.x) + 0.6, sl.clear - 2));
          })
        : [zones.debts.entrance],
    },
    {
      id: 'v-joseph', name: 'Joseph', role: 'fisher', look: 'fisher', zone: 'coast', idle: 'fish', route: [],
      seat: {
        x: pier.x + Math.cos(pier.angle) * 21,
        z: pier.z + Math.sin(pier.angle) * 21,
        y: 0.64,
        heading: Math.atan2(Math.cos(pier.angle), Math.sin(pier.angle)),
      },
    },
  ];

  return {
    radius: coastBound(coast),
    coast,
    towns,
    plaza,
    spawn: { x: 4, z: 16 },
    zones,
    slots,
    goals,
    paths,
    hero: { x: -150, y: 58, z: -200 },
    props,
    villagers,
    quarrySites,
  };
}

/**
 * Every place claims ground: a loose claim the coast wanders around, and a hard one that is
 * always land. Roads claim a strip, so the towns stay joined.
 */
function buildCoast(plaza: { x: number; z: number; r: number }, slots: Slot[], goals: GoalSite[], props: Prop[], paths: Path[]): Coast {
  const soft: Blob[] = [{ x: plaza.x, z: plaza.z, r: 58 }];
  const core: Blob[] = [{ x: plaza.x, z: plaza.z, r: 26 }];
  for (const s of slots) {
    soft.push({ x: s.x, z: s.z, r: s.clear + 26 });
    core.push({ x: s.x, z: s.z, r: s.clear + 16 });
  }
  for (const g of goals) {
    // The lighthouse is meant for the shore: a small claim makes it a headland.
    const tip = g.goal.landmark === 'lighthouse';
    soft.push({ x: g.x, z: g.z, r: g.clear + (tip ? 8 : 24) });
    core.push({ x: g.x, z: g.z, r: g.clear + (tip ? 6 : 12) });
  }
  for (const p of props) {
    soft.push({ x: p.x, z: p.z, r: p.r + 16 });
    core.push({ x: p.x, z: p.z, r: p.r + 7 });
  }
  const links = [
    ...paths.flatMap((p) => p.points.slice(1).map((b, i) => ({ a: p.points[i], b, w: 16 }))),
    ...goals.flatMap((g) => g.path.slice(1).map((b, i) => ({ a: g.path[i], b, w: 22 }))),
  ];
  return { soft, core, links, bays: [] };
}

/**
 * Scenery for the quarry: hut, cut stone, a tipper cart and spoil heaps on the worked ground
 * just outside each pit/plot, and a loose ring of boulders around the outer edge. Everything
 * stays clear of every holding/debt slot and of the mining road.
 */
function quarryDressing(sites: Slot[], avoid: Slot[], road: Pt[]): Prop[] {
  if (!sites.length) return [];
  const distToRoad = (x: number, z: number) => {
    let d = Infinity;
    for (let i = 1; i < road.length; i++) {
      const [ax, az] = road[i - 1];
      const [bx, bz] = road[i];
      const dx = bx - ax;
      const dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      d = Math.min(d, Math.hypot(x - (ax + t * dx), z - (az + t * dz)));
    }
    return d;
  };
  const props: Prop[] = [];
  const free = (x: number, z: number, r: number, slack: number) =>
    avoid.every((s) => Math.hypot(x - s.x, z - s.z) > s.clear + r - slack) &&
    distToRoad(x, z) > r + 4 &&
    props.every((p) => Math.hypot(p.x - x, p.z - z) > p.r + r + 1.5);
  const cx = sites.reduce((a, s) => a + s.x, 0) / sites.length;
  const cz = sites.reduce((a, s) => a + s.z, 0) / sites.length;
  const face = (x: number, z: number) => Math.atan2(cx - x, cz - z);

  // Set-pieces sit on the worked apron just outside a site's clearing.
  const kinds: [Prop['kind'], number][] = [
    ['hut', 3], ['stones', 2.4], ['tipper', 2.2], ['spoil', 4], ['stones', 2.4], ['spoil', 4],
  ];
  let k = 0;
  for (let i = 0; i < 72 && k < kinds.length; i++) {
    const site = sites[i % sites.length];
    const [kind, rad] = kinds[k];
    const a = deg(i * 53 + 10);
    const [x, z] = add([site.x, site.z], polar(a, site.clear + rad - 1));
    if (!free(x, z, rad, 2)) continue;
    props.push({ kind, x, z, r: rad, angle: face(x, z) });
    k++;
  }
  // Does the straight line from a to b cross the road? (Boulders stay on the quarry's side.)
  const crossesRoad = (a: Pt, b: Pt) => {
    const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    for (let i = 1; i < road.length; i++) {
      const c = road[i - 1];
      const d = road[i];
      if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true;
    }
    return false;
  };
  // Boulders loosely ring the outside of the worked ground.
  for (const site of sites) {
    for (let i = 0; i < 18; i++) {
      const a = deg(i * 20 + 7);
      const [x, z] = add([site.x, site.z], polar(a, site.clear + 11));
      if (!free(x, z, 1.5, -4) || crossesRoad([site.x, site.z], [x, z]) || distToRoad(x, z) < 8) continue;
      props.push({ kind: 'boulders', x, z, r: 1.5, angle: a });
    }
  }
  return props;
}
