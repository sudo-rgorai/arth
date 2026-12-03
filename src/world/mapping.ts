/**
 * The visual vocabulary: how money becomes terrain. Every number here is a mapping
 * from a real property (value, return, volatility, maturity) to a visual one.
 */
import { Color } from 'three';

/** Tallest a single holding can get (world units), reached by the largest value ever held. */
export const MAX_HEIGHT = 40;
/** Smallest visible height so a small holding is still clickable. */
export const MIN_HEIGHT = 1;
/** Largest lake radius / field side, reached by the largest savings / FD value ever held. */
export const MAX_LAKE_RADIUS = 18;
export const MAX_FIELD_SIDE = 16;

/** Height is linear in value: twice the money, twice the height. */
export function heightFor(value: number, maxValue: number): number {
  if (value <= 0) return 0;
  return Math.max(MIN_HEIGHT, (value / maxValue) * MAX_HEIGHT);
}

/** Lakes and fields are flat, so *area* is linear in value. */
export function sideFor(value: number, maxValue: number, maxSide: number): number {
  if (value <= 0) return 0;
  return Math.max(1.5, Math.sqrt(value / maxValue) * maxSide);
}

const RED = new Color('#B8483E');
const NEUTRAL = new Color('#B9A77E');
const GREEN = new Color('#5E9E5C');
const DEEP_GREEN = new Color('#2E7443');

/** Colour = returns. Red when below cost, sand at break-even, deepening green as gains grow. */
export function returnColor(r: number, out = new Color()): Color {
  if (r < 0) return out.copy(NEUTRAL).lerp(RED, Math.min(1, -r / 0.2));
  // sqrt so modest gains already read as green, not as break-even sand
  if (r < 0.12) return out.copy(NEUTRAL).lerp(GREEN, Math.sqrt(r / 0.12));
  return out.copy(GREEN).lerp(DEEP_GREEN, Math.min(1, (r - 0.12) / 0.5));
}

const YOUNG = new Color('#7DBE6A');
const RIPE = new Color('#E2B94B');

/** Crops ripen as an FD approaches maturity (0 = just sown, 1 = harvest). */
export function cropColor(progress: number, out = new Color()): Color {
  return out.copy(YOUNG).lerp(RIPE, Math.min(1, Math.max(0, progress)) ** 1.5);
}

/** Frame-rate independent easing factor. */
export const ease = (lambda: number, dt: number) => 1 - Math.exp(-lambda * dt);

/** Footprint radius of a mountain of height h (shared by the mesh and its collider). */
export const mountainRadius = (h: number) => (h > 0 ? 3 + h * 0.4 : 0);
/** Canopy width scale of a fund tree of height h. */
export const treeWidth = (h: number) => (h > 0 ? 0.6 + h * 0.2 : 0);
/** Gold pile radius for height h. */
export const pileRadius = (h: number) => (h > 0 ? 0.8 + h * 0.3 : 0);

/**
 * Colour = interest rate for debts. Costly debt is a negative return, so it uses the same
 * palette: cheap loans stay near sand, a 40%+ card balance is full red.
 */
export function rateColor(ratePct: number, out = new Color()): Color {
  return returnColor(-(ratePct / 100) * 0.6, out);
}

/** Mouth radius of a loan's pit, from what was borrowed (fixed for the loan's life). */
export function pitRadius(principal: number, maxValue: number): number {
  return Math.min(11, Math.max(5, 5 + Math.sqrt(principal / maxValue) * 6));
}

/** The pit's flared mouth: the top terrace widens into a gentle slope instead of a sheer edge. */
export const pitMouth = (radius: number) => radius * 1.3;
