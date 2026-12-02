/**
 * Island terrain, built once from the layout into a heightfield grid. `height(x, z)` samples
 * that grid, so walking, placement and the rendered mesh all agree, and lookups are cheap.
 */
import { createContext, useContext } from 'react';
import { coastSdf } from './coast';
import type { Layout, Pt } from './layout';

export const SEA_LEVEL = -0.6;
export const LAND_BASE = 0.4;

function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return sum;
}

export const smoothstep = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** Inland distance where the ground meets the sea (the land ramps up over ~10 m from the coast line). */
const WATERLINE = 6;
/** Inland distance where the beach gives way to meadow. */
const BEACH = 14;

function distToSegment(px: number, pz: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

function distToPolyline(x: number, z: number, line: readonly Pt[]): number {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, distToSegment(x, z, line[i - 1], line[i]));
  return d;
}

export class Terrain {
  readonly size: number;
  readonly segments: number;
  readonly layout: Layout;
  private readonly grid: Float32Array;
  /** Metres inland from the coast line (negative at sea), per grid vertex. */
  private readonly inlandGrid: Float32Array;
  private readonly clearings: { x: number; z: number; r: number }[];
  private readonly dirt: (readonly Pt[])[];
  private readonly goalPaths: (readonly Pt[])[];

  constructor(layout: Layout, segments?: number) {
    this.layout = layout;
    this.size = Math.ceil((layout.radius + 24) * 2);
    // About 1.15 m per cell, capped for the mesh's sake.
    this.segments = segments ?? Math.min(560, Math.round(this.size / 1.15));
    this.clearings = [
      { x: layout.plaza.x, z: layout.plaza.z, r: layout.plaza.r },
      ...Object.values(layout.slots).map((s) => ({ x: s.x, z: s.z, r: s.clear })),
      ...layout.goals.map((g) => ({ x: g.x, z: g.z, r: g.clear })),
      ...layout.props.map((p) => ({ x: p.x, z: p.z, r: p.r })),
    ];
    this.dirt = layout.paths.map((p) => p.points);
    this.goalPaths = layout.goals.map((g) => g.path);

    const n = this.segments + 1;
    const step = this.size / this.segments;
    const at = (i: number) => -this.size / 2 + i * step;
    this.inlandGrid = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.inlandGrid[j * n + i] = -coastSdf(layout.coast, at(i), at(j));
    this.fillEnclosedSea();
    this.grid = new Float32Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.grid[j * n + i] = this.raw(at(i), at(j), this.inlandGrid[j * n + i]);
  }

  /**
   * Water inland would read as savings, so any sea the coast happens to enclose (a lagoon
   * where two towns' claims meet) is filled in: flood the real sea from the edge of the map,
   * and whatever water it can't reach becomes land.
   */
  private fillEnclosedSea() {
    const n = this.segments + 1;
    const g = this.inlandGrid;
    const sea = new Uint8Array(n * n);
    const stack: number[] = [];
    for (let k = 0; k < n; k++) stack.push(k, (n - 1) * n + k, k * n, k * n + n - 1);
    while (stack.length) {
      const k = stack.pop()!;
      if (sea[k] || g[k] >= WATERLINE) continue;
      sea[k] = 1;
      const i = k % n;
      const j = (k - i) / n;
      if (i > 0) stack.push(k - 1);
      if (i < n - 1) stack.push(k + 1);
      if (j > 0) stack.push(k - n);
      if (j < n - 1) stack.push(k + n);
    }
    // Then the beach: shore ground reachable from that sea. Enclosed water, and sandy hollows
    // with no sea to belong to, become meadow.
    for (let k = 0; k < n * n; k++) if (sea[k]) stack.push(k);
    const shore = new Uint8Array(n * n);
    while (stack.length) {
      const k = stack.pop()!;
      if (shore[k] || g[k] >= BEACH) continue;
      shore[k] = 1;
      const i = k % n;
      if (i > 0) stack.push(k - 1);
      if (i < n - 1) stack.push(k + 1);
      if (k >= n) stack.push(k - n);
      if (k < n * (n - 1)) stack.push(k + n);
    }
    for (let k = 0; k < n * n; k++) if (!shore[k] && g[k] < BEACH) g[k] = BEACH;
  }

  /** Metres inland from the coast line: about 6 at the water's edge, negative out at sea. */
  inland(x: number, z: number): number {
    return this.sample(this.inlandGrid, x, z, -40);
  }

  distToPath(x: number, z: number): number {
    let d = Infinity;
    for (const line of this.dirt) d = Math.min(d, distToPolyline(x, z, line));
    return d;
  }

  distToGoalPath(x: number, z: number): number {
    let d = Infinity;
    for (const line of this.goalPaths) d = Math.min(d, distToPolyline(x, z, line));
    return d;
  }

  /** 0 outside the quarry district → 1 on its worked gravel floor. */
  quarryness(x: number, z: number): number {
    let v = 0;
    for (const q of this.layout.quarrySites) {
      v = Math.max(v, smoothstep(q.clear + 14, q.clear + 4, Math.hypot(x - q.x, z - q.z)));
    }
    return v;
  }

  inClearing(x: number, z: number, margin = 0): boolean {
    return this.clearings.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + margin);
  }

  /** The procedural height before gridding. */
  private raw(x: number, z: number, inland: number): number {
    if (inland < -2) return -3;
    let h =
      (fbm(x * 0.016 + 11, z * 0.016 + 7, 5) - 0.42) * 14 +
      (fbm(x * 0.06 + 3, z * 0.06 + 3, 3) - 0.5) * 1.6 +
      (fbm(x * 0.2 + 1, z * 0.2 + 9, 2) - 0.5) * 0.35;
    // Soft floor at 0: inland ground never dips below the sea, so the only inland water
    // is the savings lake (water always means savings).
    h = 0.5 * (h + Math.sqrt(h * h + 0.6));
    // Quarry district: a lumpy ring of spoil berms around the worked ground, so the site
    // sits in a dug-out hollow rather than being punched into flat meadow.
    const pathDist = Math.min(this.distToPath(x, z), this.distToGoalPath(x, z));
    let ring = 0;
    let worked = 1;
    for (const q of this.layout.quarrySites) {
      const dq = Math.hypot(x - q.x, z - q.z);
      if (dq > q.clear + 16) continue;
      // Berms hug each pit/plot just outside its clearing; inside, the meadow is worked flat.
      ring = Math.max(ring, smoothstep(q.clear - 1, q.clear + 4, dq) * (1 - smoothstep(q.clear + 6, q.clear + 15, dq)));
      worked = Math.min(worked, smoothstep(q.clear, q.clear + 12, dq));
    }
    if (ring > 0 || worked < 1) {
      h = h * worked + ring * 2.4 * (0.45 + 0.55 * fbm(x * 0.09 + 40, z * 0.09 + 40, 3)) * smoothstep(4, 12, pathDist);
    }
    let flat = 1;
    for (const c of this.clearings) {
      const dc = Math.hypot(x - c.x, z - c.z);
      if (dc < c.r + 8) flat *= smoothstep(c.r * 0.75, c.r + 8, dc);
    }
    flat *= 0.35 + 0.65 * smoothstep(1.5, 7, pathDist);
    h *= flat;
    const land = smoothstep(0, 10, inland);
    return (h + LAND_BASE) * land + (1 - land) * -3;
  }

  /** Ground height at world (x, z), bilinear from the grid. */
  height(x: number, z: number): number {
    return this.sample(this.grid, x, z, -3);
  }

  private sample(g: Float32Array, x: number, z: number, outside: number): number {
    const n = this.segments + 1;
    const fx = ((x + this.size / 2) / this.size) * this.segments;
    const fz = ((z + this.size / 2) / this.size) * this.segments;
    if (fx < 0 || fz < 0 || fx >= this.segments || fz >= this.segments) return outside;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const u = fx - i;
    const v = fz - j;
    const a = g[j * n + i];
    const b = g[j * n + i + 1];
    const c = g[(j + 1) * n + i];
    const d = g[(j + 1) * n + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }

  /** Grid value at vertex (i, j) — used to build the mesh. */
  vertex(i: number, j: number): number {
    return this.grid[j * (this.segments + 1) + i];
  }

  /** Height of a walkable deck (the pier) at (x, z), or null if there's none. */
  deckHeight(x: number, z: number): number | null {
    for (const p of this.layout.props) {
      if (p.kind !== 'pier') continue;
      const dx = x - p.x;
      const dz = z - p.z;
      const along = dx * Math.cos(p.angle) + dz * Math.sin(p.angle);
      const across = -dx * Math.sin(p.angle) + dz * Math.cos(p.angle);
      if (along > -1 && along < 23 && Math.abs(across) < 1.1) return 0.64;
    }
    return null;
  }

  /** Can you stand here? Dry land, or a deck over the water. */
  walkable(x: number, z: number): boolean {
    return !this.isWater(x, z) || this.deckHeight(x, z) !== null;
  }

  /** Height you'd stand at: the ground, or the deck if one is higher. */
  standHeight(x: number, z: number): number {
    const deck = this.deckHeight(x, z);
    const ground = this.height(x, z);
    return deck === null ? ground : Math.max(deck, ground);
  }

  isWater(x: number, z: number): boolean {
    return this.height(x, z) < SEA_LEVEL + 0.15;
  }
}

export const TerrainContext = createContext<Terrain | null>(null);

export function useTerrain(): Terrain {
  const t = useContext(TerrainContext);
  if (!t) throw new Error('useTerrain outside <TerrainContext>');
  return t;
}
