# Arth — Grow Your World

A cozy, local-first game where your real savings grow a 3D world. This is the first demo: **ghost mode only** (a fictional sample portfolio, no real data).

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # sample-portfolio + stats tests
npm run build
```

## What's in the demo

- **The world:** an island laid out from the portfolio itself (so a real CAS import with 20 stocks lays itself out the same way), split into four towns by what the money does: **the Highlands** (Stock Peaks and the Fund Forest: growth), **Mining Town** (the Gold Mine and the Quarry), **the Harbour** (FD Farms, the Savings Lake and the pier: safe and liquid) and the **Old Village** at the centre, with the goals on the southern headlands.
- **The coastline grows from what's on it:** every holding, goal and road claims ground around itself; the claims melt together, noise roughens the edge, and coves are carved between the towns, so the island's shape follows the portfolio instead of being a disc. Any sea it encloses is filled in, so the only inland water is still the savings lake.
  - **Stock Peaks:** each stock is a mountain. **Fund Forest:** each fund is a grove; the big tree is the fund, every small tree one SIP instalment. **FD Farms:** fenced crop fields that ripen toward maturity; bonds are hedged fields. **Gold Mine:** gold is the pile by the mine. **Savings Lake:** your bank balance.
  - Height/area = value · colour = return · motion = volatility · **gold ring = what you put in** (gains rise above it; a loss leaves it floating over the top) · storms = the market fell that month.
- **Goals as landmarks:** a house, a school and a lighthouse on the southern headlands. The stone path from the plaza is paved as far as the goal is funded, with a lantern at the frontier; the landmark lights up at 100%.
- **The अ hero island:** the Rozha One glyph extruded into a floating island above a gold coin, off the north-west coast (`scripts/extract-glyph.mjs` regenerates the outline).
- **Scenery** (not data): grass, flowers, rocks, round bushes, ferns, mushrooms, logs, scree, crystals, driftwood, a barn, scarecrows, a pier. There are no scenery trees, so a tree always means a fund, and the only inland water is the savings lake.
- **The Quarry (debts):** beside the Gold Mine, on the mining road: a worked site with gravel, spoil berms, cut stone, a tipper cart and the foreman's hut. Assets rise above the ground, debts dig into it. Each **loan is a terraced pit**: depth = what's still owed (same scale as mountain heights), wall colour = interest rate, one terrace per year of EMIs left, with a haul road spiralling down; every EMI fills it a little, and a paid-off loan becomes meadow with a "cleared" stone. Each **credit card is a fenced plot**: fence = limit, covered ground = this month's bill, cut back to stubble when paid in full, tall red thorns for any balance carried past the due date. Net worth everywhere is *own − owe*. (Sample data only for now; manual entry comes with the data phase, since Indian loans and cards aren't in CAS statements.)
- **Villagers:** Meera the farmer, Kabir the forest ranger, Tenzin the mountain guide, Ravi the miner, Lakshmi the lake keeper, Gopal the quarry foreman and Joseph the fisher (out on the walkable pier). They stroll and work, stop and wave when you come close, and press **E** to talk: each explains their zone using *your* numbers at the current month (which FD is ripening, which grove has the most instalments, which peak swings most). They describe; they never advise.
- **Wildlife:** butterflies (they shelter in storms), gulls over the coast, fish jumping offshore, a deer herd that bolts if you get close, rabbits, and zebu cows by the barn. Animals keep to open meadow, sea and sky, away from holdings, so their motion is never mistaken for volatility.
- **Overview / Walk:** orbit the island, or walk it (WASD/arrows, Shift run, Space jump, drag to look, scroll to zoom). Walk up to anything and press **E** to inspect it. **Click a place on the minimap to travel there.**
- **Time slider:** press ▶ to replay three years (Dec 2023 → Dec 2026) and watch the world, and the goal paths, grow.
- **Click anything** for its numbers. The **Numbers** tab is the full 2D fallback, including goals.

## Layout

- `src/data/`: unified portfolio model (`types.ts`), seeded sample generator, stats and formatting
- `src/world/`: the React Three Fiber scene. `layout.ts` decides where everything goes, `coast.ts` grows the coastline, `terrain.ts` builds the heightfield, `mapping.ts` holds every value→visual rule
- `src/ui/`: overlay panels (inspector, timeline, numbers view, chart)

No network calls and no telemetry. Fonts are bundled locally.
