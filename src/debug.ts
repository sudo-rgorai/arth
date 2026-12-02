/**
 * Dev-only hooks for automated checks (e.g. teleporting next to a villager in a browser test).
 * Attached to `window.__arth` only in development builds; production never exposes it.
 */
export const debug: Record<string, unknown> = {};

if (import.meta.env.DEV) (window as unknown as { __arth: typeof debug }).__arth = debug;
