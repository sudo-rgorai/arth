import { OrbitControls } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Vector3 } from 'three';
import {
  debtAt,
  emisLeft,
  formatCompact,
  formatPct,
  goalProgress,
  maxHoldingValue,
  monthsToMaturity,
  pointAt,
  purchasesUpTo,
  returnOf,
  volatilityAt,
} from '../data/stats';
import type { Portfolio } from '../data/types';
import { debug } from '../debug';
import { Decor } from './Decor';
import { Field, Grove, Lake, Mine, MOUND_RADIUS, Mountain, PILE_OFFSET } from './Features';
import { GoalPath, Landmark, LANDMARK_HEIGHT, LANDMARK_RADIUS } from './Goals';
import { CardPlot, LoanPit } from './Debts';
import { Ground, type Hole } from './Ground';
import { HeroIsland } from './HeroIsland';
import { heightFor, MAX_FIELD_SIDE, MAX_LAKE_RADIUS, mountainRadius, pileRadius, pitMouth, pitRadius, sideFor, treeWidth } from './mapping';
import { Player, type PlayerState, type WorldBodies } from './Player';
import { Scatter } from './Scatter';
import { Selectable } from './Selectable';
import { Signs } from './Signs';
import { Villagers, type VillagerBodies } from './Villagers';
import { Wildlife } from './Wildlife';
import { type Terrain, TerrainContext } from './terrain';
import { stormFor, Weather } from './Weather';

export type WorldMode = 'overview' | 'walk';

interface Props {
  portfolio: Portfolio;
  terrain: Terrain;
  t: number;
  mode: WorldMode;
  /** False while another view (Numbers) covers the world: freezes keyboard control. */
  interactive: boolean;
  selectedId: string | null;
  nearId: string | null;
  /** Villager currently in conversation. */
  talkingTo: string | null;
  player: PlayerState;
  onSelect: (id: string | null) => void;
  onNear: (id: string | null) => void;
  /** E pressed near something, or a villager clicked: App decides inspect vs talk. */
  onInteract: (id: string) => void;
}

// Aimed a little west of the island's middle, so the panels on the left don't cover it.
const OVERVIEW_CAMERA = new Vector3(-30, 330, 390);
const OVERVIEW_TARGET = new Vector3(-30, 0, 8);

export function World(props: Props) {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: OVERVIEW_CAMERA.toArray(), fov: 45, near: 0.3, far: 2400 }}
      onPointerMissed={(e) => {
        // A drag-to-look in walk mode shouldn't close the inspector.
        if (e.type === 'click' && props.mode === 'overview') props.onSelect(null);
      }}
    >
      <TerrainContext.Provider value={props.terrain}>
        <Scene {...props} />
      </TerrainContext.Provider>
    </Canvas>
  );
}

/** Puts the camera back to the overview pose whenever we leave walk mode. */
function OverviewRig() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.copy(OVERVIEW_CAMERA);
    camera.lookAt(OVERVIEW_TARGET);
  }, [camera]);
  return (
    <OrbitControls
      makeDefault
      target={OVERVIEW_TARGET.toArray()}
      enableDamping
      maxPolarAngle={1.35}
      minDistance={20}
      maxDistance={800}
    />
  );
}

function Scene({ portfolio, terrain, t, mode, interactive, selectedId, nearId, talkingTo, player, onSelect, onNear, onInteract }: Props) {
  const layout = terrain.layout;
  const focus = useRef(new Vector3());
  const bodies = useRef<WorldBodies>({ blockers: [], interactables: [] });
  // Villagers move, so they register live (mutated) bodies here.
  const villagerBodies = useRef<VillagerBodies>({ interactables: {}, blockers: {} });
  const holes = useRef<Hole[]>([]);
  debug.villagers = villagerBodies.current.interactables;
  const scales = useMemo(
    () => ({
      height: maxHoldingValue(portfolio, ['equity', 'mutual_fund', 'gold']),
      lake: maxHoldingValue(portfolio, ['savings']),
      field: maxHoldingValue(portfolio, ['fd', 'bond']),
    }),
    [portfolio],
  );

  useEffect(() => {
    if (mode === 'overview') focus.current.set(0, 0, -10);
  }, [mode]);

  const storm = stormFor(portfolio.marketReturn[Math.round(t)] ?? 0);

  // Rebuilt every render (t changes) so collisions follow the growing world.
  const blockers: WorldBodies['blockers'] = [];
  const interactables: WorldBodies['interactables'] = [];

  const select = (id: string) => onSelect(id);

  const holdings = portfolio.holdings.map((h, idx) => {
    const slot = layout.slots[h.id];
    if (!slot) return null;
    const { x, z } = slot;
    const pt = pointAt(h, t);
    const held = pt.value > 0;
    const ret = returnOf(pt);
    const vol = volatilityAt(h, t);
    const selected = selectedId === h.id && held;
    const near = nearId === h.id && held;
    const title = h.name;
    const subtitle = `${formatCompact(pt.value)} · ${formatPct(ret)}`;
    const common = { id: h.id, x, z, title, selected, near, onSelect: select };

    switch (h.assetClass) {
      case 'equity': {
        const height = heightFor(pt.value, scales.height);
        const r = mountainRadius(height);
        if (held) {
          blockers.push({ x, z, r: r * 0.8 });
          interactables.push({ id: h.id, name: h.name, x, z, reach: r + 5 });
        }
        return (
          <Selectable key={h.id} {...common} subtitle={subtitle} labelY={height} ringRadius={r + 1.2}>
            <Mountain height={height} investedHeight={held ? heightFor(pt.invested, scales.height) : 0} ret={ret} vol={vol} seed={idx * 1.7 + 0.4} />
          </Selectable>
        );
      }
      case 'mutual_fund': {
        const height = heightFor(pt.value, scales.height);
        const n = held ? purchasesUpTo(h, t) : 0;
        if (held) {
          blockers.push({ x, z, r: Math.max(0.6, treeWidth(height) * 0.12) });
          interactables.push({ id: h.id, name: h.name, x, z, reach: 10 });
        }
        return (
          <Selectable key={h.id} {...common} subtitle={`${subtitle} · ${n} instalment${n === 1 ? '' : 's'}`} labelY={height}
            ringRadius={treeWidth(height) * 0.5 + 1}>
            <Grove x={x} z={z} height={height} investedHeight={held ? heightFor(pt.invested, scales.height) : 0}
              ret={ret} vol={vol} seed={idx * 2.3} instalments={n} />
          </Selectable>
        );
      }
      case 'fd':
      case 'bond': {
        const side = sideFor(pt.value, scales.field, MAX_FIELD_SIDE);
        const left = monthsToMaturity(portfolio, h, t) ?? 0;
        const tenure = h.startMonth !== undefined && h.maturity ? left + (t - h.startMonth) : 1;
        const progress = tenure > 0 ? 1 - left / tenure : 0;
        const ready = h.assetClass === 'fd' && held && left <= 3;
        if (held) interactables.push({ id: h.id, name: h.name, x, z, reach: side * 0.7 + 3 });
        return (
          <Selectable key={h.id} {...common} subtitle={ready ? `${subtitle} · ready to harvest` : subtitle} labelY={1.5}
            ringRadius={side * 0.75 + 0.6}>
            <Field side={side} progress={progress} ready={ready} kind={h.assetClass} ret={ret} />
          </Selectable>
        );
      }
      case 'savings': {
        const radius = sideFor(pt.value, scales.lake, MAX_LAKE_RADIUS);
        const dockAngle = Math.atan2(layout.plaza.z - z, layout.plaza.x - x);
        if (held) {
          blockers.push({ x, z, r: radius - 0.4 });
          interactables.push({ id: h.id, name: h.name, x, z, reach: radius + 4 });
        }
        return (
          <Selectable key={h.id} {...common} subtitle={formatCompact(pt.value)} labelY={1} ringRadius={radius * 1.12 + 0.8}>
            <Lake radius={radius} dockAngle={dockAngle} />
          </Selectable>
        );
      }
      case 'gold': {
        const height = heightFor(pt.value, scales.height);
        const [ex, ez] = layout.zones.gold.entrance;
        const facing = Math.atan2(ex - x, ez - z);
        // The pile sits beside the entrance; rotate its local offset into world space.
        const px = x + PILE_OFFSET[0] * Math.cos(facing) + PILE_OFFSET[1] * Math.sin(facing);
        const pz = z - PILE_OFFSET[0] * Math.sin(facing) + PILE_OFFSET[1] * Math.cos(facing);
        blockers.push({ x, z, r: MOUND_RADIUS * 0.85 });
        if (held) {
          blockers.push({ x: px, z: pz, r: pileRadius(height) * 0.9 });
          interactables.push({ id: h.id, name: h.name, x, z, reach: MOUND_RADIUS + 10 });
        }
        return (
          <Selectable key={h.id} {...common} subtitle={subtitle} labelY={10} ringRadius={MOUND_RADIUS + 1.5}>
            <Mine height={height} investedHeight={held ? heightFor(pt.invested, scales.height) : 0} ret={ret} vol={vol} facing={facing} />
          </Selectable>
        );
      }
    }
  });

  const goals = layout.goals.map((site) => {
    const { funded, fraction } = goalProgress(portfolio, site.goal, t);
    const kind = site.goal.landmark;
    blockers.push({ x: site.x, z: site.z, r: LANDMARK_RADIUS[kind] });
    interactables.push({ id: site.goal.id, name: site.goal.name, x: site.x, z: site.z, reach: LANDMARK_RADIUS[kind] + 9 });
    return (
      <group key={site.goal.id}>
        <GoalPath site={site} fraction={fraction} />
        <Selectable id={site.goal.id} x={site.x} z={site.z} labelY={LANDMARK_HEIGHT[kind]} ringRadius={LANDMARK_RADIUS[kind] + 3}
          title={site.goal.name} subtitle={`${formatCompact(funded)} of ${formatCompact(site.goal.target)} · ${Math.round(fraction * 100)}%`}
          selected={selectedId === site.goal.id} near={nearId === site.goal.id} onSelect={select}>
          <Landmark site={site} fraction={fraction} />
        </Selectable>
      </group>
    );
  });

  // The Quarry: loans are pits (depth = owed), cards are fenced bramble plots.
  const openHoles: Hole[] = [];
  const debts = portfolio.debts.map((d) => {
    const slot = layout.slots[d.id];
    if (!slot) return null;
    const { x, z } = slot;
    const pt = debtAt(d, t);
    const selected = selectedId === d.id;
    const near = nearId === d.id;
    if (d.kind === 'loan') {
      const R = pitRadius(d.principal ?? 0, scales.height);
      const started = t >= (d.startMonth ?? 0) - 0.5;
      const state = !started ? 'future' : pt.outstanding > 0 ? 'open' : 'paid';
      const left = emisLeft(d, t);
      const M = pitMouth(R);
      if (state === 'open') {
        openHoles.push({ x, z, r: M });
        blockers.push({ x, z, r: M + 0.9 });
      }
      if (state !== 'future') interactables.push({ id: d.id, name: d.name, x, z, reach: M + 6 });
      return (
        <Selectable key={d.id} id={d.id} x={x} z={z} labelY={2} ringRadius={pitMouth(R) + 2.2}
          title={d.name}
          subtitle={state === 'paid' ? 'Paid off' : `${formatCompact(pt.outstanding)} owed · ${d.rate}% · ${left} EMIs left`}
          selected={selected && state !== 'future'} near={near} onSelect={select}>
          <LoanPit radius={R} depth={heightFor(pt.outstanding, scales.height)} terraces={Math.max(1, Math.ceil(left / 12))}
            rate={d.rate} state={state} />
        </Selectable>
      );
    }
    const limit = d.limit ?? 1;
    const side = sideFor(limit, scales.field, MAX_FIELD_SIDE);
    interactables.push({ id: d.id, name: d.name, x, z, reach: side * 0.7 + 3 });
    return (
      <Selectable key={d.id} id={d.id} x={x} z={z} labelY={2} ringRadius={side * 0.75 + 0.6}
        title={d.name}
        subtitle={pt.carried > 0 ? `${formatCompact(pt.carried)} carried · ${d.rate}% interest` : `${formatCompact(pt.outstanding)} bill · paid in full`}
        selected={selected} near={near} onSelect={select}>
        <CardPlot side={side} used={pt.outstanding / limit} carried={pt.carried / limit} rate={d.rate} />
      </Selectable>
    );
  });
  holes.current = openHoles;

  // Scenery that blocks walking.
  blockers.push({ x: layout.plaza.x, z: layout.plaza.z, r: 0.45 });
  for (const p of layout.props) {
    if (p.kind === 'barn') blockers.push({ x: p.x, z: p.z, r: 7 });
    if (p.kind === 'spoil') blockers.push({ x: p.x, z: p.z, r: 3.8 });
    if (p.kind === 'hut') blockers.push({ x: p.x, z: p.z, r: 2.4 });
    if (p.kind === 'stones' || p.kind === 'boulders') blockers.push({ x: p.x, z: p.z, r: 1.5 });
    if (p.kind === 'scarecrow') blockers.push({ x: p.x, z: p.z, r: 0.4 });
  }
  blockers.push(...Object.values(villagerBodies.current.blockers));
  interactables.push(...Object.values(villagerBodies.current.interactables));
  bodies.current = { blockers, interactables };

  return (
    <>
      <Weather storm={storm} focus={focus} shadowExtent={mode === 'walk' ? 60 : 210} fogRange={mode === 'walk' ? [180, 700] : [380, 1300]} />
      <Ground holes={holes} />
      <Scatter />
      <Decor />
      <Signs overview={mode === 'overview'} />
      <HeroIsland {...layout.hero} faceX={layout.plaza.x} faceZ={layout.plaza.z} />
      {holdings}
      {goals}
      {debts}
      <Villagers
        player={player}
        walking={mode === 'walk'}
        talkingTo={talkingTo}
        nearId={nearId}
        bodies={villagerBodies.current}
        onTalk={onInteract}
      />
      <Wildlife player={player} walking={mode === 'walk'} storm={storm} />
      {mode === 'overview' ? (
        <OverviewRig />
      ) : (
        <Player
          state={player}
          bodies={bodies}
          focus={focus}
          enabled={interactive}
          onNear={onNear}
          onInteract={onInteract}
        />
      )}
    </>
  );
}
