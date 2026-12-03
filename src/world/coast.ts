/**
 * The coastline, grown from what stands on the land. Every holding, goal, prop and road
 * claims some ground around itself; those claims melt together (smooth union), noise roughs
 * up the edge, and a few bays are carved between the towns. So the island's shape follows
 * the portfolio, instead of being a disc with things placed on it.
 *
 * `coastSdf` is a signed distance (roughly in metres): negative on land, positive at sea.
 */
import type { Pt } from './layout';
import { fbm } from './terrain';

export interface Blob {
  x: number;
  z: number;
  r: number;
}

export interface Link {
  a: Pt;
  b: Pt;
  /** Half-width of the strip of land along the road. */
  w: number;
}

export interface Coast {
  /** Loose claims: the coast wanders around these. */
  soft: Blob[];
  /** Hard claims: always land within r, whatever the noise does. */
  core: Blob[];
  /** Roads: soft and hard strips of land, so towns are always joined. */
  links: Link[];
  /** Sea carved between towns (never cuts into a hard claim). */
  bays: Blob[];
}

function segDist(x: number, z: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - (a[0] + t * dx), z - (a[1] + t * dz));
}

/** Polynomial smooth minimum: blends two distance fields over `k` metres. */
function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

/** Hard claims keep at least this much road on each side. */
const CORE_ROAD = 7;

export function coastSdf(c: Coast, x: number, z: number): number {
  let soft = Infinity;
  for (const b of c.soft) soft = smin(soft, Math.hypot(x - b.x, z - b.z) - b.r, 34);
  for (const l of c.links) soft = smin(soft, segDist(x, z, l.a, l.b) - l.w, 24);
  // Rough the edge: broad headlands and coves, then a finer crinkle.
  soft += (fbm(x * 0.011 + 3.1, z * 0.011 + 8.7, 4) - 0.5) * 46 + (fbm(x * 0.05 + 1.3, z * 0.05 + 2.9, 3) - 0.5) * 9;
  for (const b of c.bays) soft = Math.max(soft, b.r - Math.hypot(x - b.x, z - b.z));
  let hard = Infinity;
  for (const b of c.core) hard = Math.min(hard, Math.hypot(x - b.x, z - b.z) - b.r);
  for (const l of c.links) hard = Math.min(hard, segDist(x, z, l.a, l.b) - CORE_ROAD);
  return smin(soft, hard, 10);
}

/** How far the land can reach from the origin (sizes the terrain grid). */
export function coastBound(c: Coast): number {
  let r = 0;
  for (const b of [...c.soft, ...c.core]) r = Math.max(r, Math.hypot(b.x, b.z) + b.r);
  for (const l of c.links) r = Math.max(r, Math.hypot(...l.a) + l.w, Math.hypot(...l.b) + l.w);
  return r + 26;
}

/** Walk from `from` along `angle` to where the sea starts; returns the point `back` metres inland. */
export function coastAlong(c: Coast, from: Pt, angle: number, back: number): { at: Pt; normal: number } {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  let t = 0;
  while (t < 600 && coastSdf(c, from[0] + dx * t, from[1] + dz * t) < 0) t += 0.5;
  // Outward normal = gradient of the distance field at the shoreline (smoothed over a few metres).
  const [sx, sz] = [from[0] + dx * t, from[1] + dz * t];
  const e = 4;
  const gx = coastSdf(c, sx + e, sz) - coastSdf(c, sx - e, sz);
  const gz = coastSdf(c, sx, sz + e) - coastSdf(c, sx, sz - e);
  const normal = Math.atan2(gz, gx);
  return { at: [sx - Math.cos(normal) * back, sz - Math.sin(normal) * back], normal };
}
