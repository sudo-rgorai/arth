/**
 * The Quarry: debts dig down where assets rise up.
 *
 * Loan → a terraced pit. Depth = what's still owed (same scale as mountain heights);
 * wall colour = interest rate; one terrace per year of EMIs left. Each EMI fills it a
 * little; when it's paid off the pit closes and a "cleared" stone marks the spot.
 *
 * Card → a fenced plot. Fence = credit limit; ground covered = this month's bill
 * (utilisation). Paid in full, it's cut back to stubble; a carried balance grows tall,
 * thorny, red brambles, because that's the part charging interest.
 */
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Float32BufferAttribute,
  MeshStandardMaterial,
  Object3D,
  RingGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ease, pitMouth, rateColor } from './mapping';

const SPEED = 4;
const dummy = new Object3D();

/** Unit pit (radius 1, depth 1) with `n` terraces stepping inward as they go down. */
function pitGeometry(n: number) {
  const step = Math.min(0.08, 0.5 / Math.max(1, n));
  const r = (k: number) => 1 - k * step;
  const walls: BufferGeometry[] = [];
  const ledges: BufferGeometry[] = [];
  for (let k = 0; k < n; k++) {
    walls.push(new CylinderGeometry(r(k), r(k), 1 / n, 40, 1, true).translate(0, -(k + 0.5) / n, 0));
    if (k < n - 1) ledges.push(new RingGeometry(r(k + 1), r(k), 40).rotateX(-Math.PI / 2).translate(0, -(k + 1) / n, 0));
  }
  return {
    walls: mergeGeometries(walls),
    ledges: ledges.length ? mergeGeometries(ledges) : null,
    floor: new CircleGeometry(r(n - 1), 40).rotateX(-Math.PI / 2).translate(0, -1, 0),
    ramp: haulRamp(n, r),
  };
}

/** A haul road spiralling down the walls, the classic open-pit shape. Unit space. */
function haulRamp(n: number, r: (k: number) => number): BufferGeometry {
  const S = 160;
  const turns = 1.4;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let s = 0; s <= S; s++) {
    const f = s / S;
    const k = Math.min(n - 1, Math.floor(f * n * 0.999));
    const a = f * turns * Math.PI * 2;
    const outer = r(k) - 0.004;
    const inner = outer - 0.11;
    const y = -f + 0.004;
    pos.push(Math.cos(a) * inner, y, Math.sin(a) * inner, Math.cos(a) * outer, y, Math.sin(a) * outer);
    if (s > 0) {
      const b = (s - 1) * 2;
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const RIM_POSTS = 28;

export function LoanPit({
  radius,
  depth,
  terraces,
  rate,
  state,
}: {
  radius: number;
  depth: number;
  terraces: number;
  rate: number;
  state: 'future' | 'open' | 'paid';
}) {
  const pit = useRef<Group>(null);
  const flare = useRef<Group>(null);
  const wallMat = useRef<MeshStandardMaterial>(null);
  const mouth = pitMouth(radius);
  const flareGeo = useMemo(() => new CylinderGeometry(mouth, radius, 1, 48, 1, true).translate(0, -0.5, 0), [mouth, radius]);
  const depthNow = useRef(0.001);
  const posts = useRef<InstancedMesh>(null);
  const geo = useMemo(() => pitGeometry(Math.max(1, terraces)), [terraces]);
  const target = useMemo(() => rateColor(rate), [rate]);
  const [initial] = useState(() => rateColor(rate));
  const ledgeColor = useMemo(() => rateColor(rate).lerp(new Color('#D9C9A0'), 0.45), [rate]);

  useLayoutEffect(() => {
    const m = posts.current;
    if (!m) return;
    for (let i = 0; i < RIM_POSTS; i++) {
      const a = (i / RIM_POSTS) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * (mouth + 0.9), 0.5, Math.sin(a) * (mouth + 0.9));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, [mouth]);

  useFrame((_, dt) => {
    const g = pit.current;
    if (!g) return;
    const d = (depthNow.current = MathUtils.damp(depthNow.current, state === 'open' ? depth : 0, SPEED, dt));
    // The top few metres are the flared slope; the terraced walls start below it.
    const fh = Math.min(2.5, d * 0.5);
    flare.current?.scale.set(1, Math.max(fh, 1e-3), 1);
    g.position.y = -fh;
    g.scale.set(radius, Math.max(d - fh, 1e-3), radius);
    g.visible = state === 'open';
    wallMat.current?.color.lerp(target, ease(SPEED, dt));
  });

  const open = state === 'open';
  return (
    <group>
      <group ref={pit} visible={false}>
        <mesh geometry={geo.walls} receiveShadow>
          <meshStandardMaterial ref={wallMat} color={initial} side={DoubleSide} flatShading roughness={0.95} />
        </mesh>
        {geo.ledges && (
          <mesh geometry={geo.ledges} receiveShadow>
            <meshStandardMaterial color={ledgeColor} side={DoubleSide} roughness={1} />
          </mesh>
        )}
        <mesh geometry={geo.floor} receiveShadow>
          <meshStandardMaterial color="#4A3A2C" roughness={1} />
        </mesh>
        <mesh geometry={geo.ramp} receiveShadow>
          <meshStandardMaterial color="#A88A5E" side={DoubleSide} roughness={1} />
        </mesh>
      </group>
      {open && (
        <group ref={flare}>
          <mesh geometry={flareGeo} receiveShadow>
            <meshStandardMaterial color="#9C8E7A" side={DoubleSide} flatShading roughness={1} />
          </mesh>
        </group>
      )}
      {open && (
        <>
          {/* Worn lip + safety rope around the mouth */}
          <mesh rotation-x={-Math.PI / 2} position-y={0.06}>
            <ringGeometry args={[mouth, mouth + 1.4, 48]} />
            <meshStandardMaterial color="#A88A5E" roughness={1} />
          </mesh>
          <instancedMesh ref={posts} args={[undefined, undefined, RIM_POSTS]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 1, 6]} />
            <meshStandardMaterial color="#7A5536" />
          </instancedMesh>
          <mesh position-y={0.85} rotation-x={-Math.PI / 2}>
            <torusGeometry args={[mouth + 0.9, 0.035, 4, 64]} />
            <meshStandardMaterial color="#C9B98F" />
          </mesh>
          {/* A winch at the rim (scenery) */}
          <group position={[-(mouth + 2.4), 0, 0]}>
            {[-0.8, 0.8].map((z) => (
              <mesh key={z} position={[0, 1.2, z]} rotation-x={z > 0 ? -0.25 : 0.25} castShadow>
                <boxGeometry args={[0.16, 2.6, 0.16]} />
                <meshStandardMaterial color="#6E4B2F" />
              </mesh>
            ))}
            <mesh position={[-0.3, 2.3, 0]} rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.18, 0.18, 1.8, 10]} />
              <meshStandardMaterial color="#8A6A48" />
            </mesh>
          </group>
        </>
      )}
      {state === 'paid' && <ClearedStone />}
    </group>
  );
}

/** Marks where a loan was paid off: the pit is filled and grassed over. */
function ClearedStone() {
  return (
    <group>
      <mesh position-y={0.9} castShadow>
        <boxGeometry args={[1.2, 1.8, 0.5]} />
        <meshStandardMaterial color="#9C9486" flatShading />
      </mesh>
      <mesh position-y={1.3}>
        <boxGeometry args={[1.24, 0.14, 0.54]} />
        <meshStandardMaterial color="#D9A441" metalness={0.5} roughness={0.35} />
      </mesh>
    </group>
  );
}

const GRID = 9;
/** Cells ordered from the centre outward, so cover grows like a spreading patch. */
const CELLS = Array.from({ length: GRID * GRID }, (_, i) => ({
  gx: (i % GRID) + 0.5 - GRID / 2,
  gz: Math.floor(i / GRID) + 0.5 - GRID / 2,
  j: Math.sin(i * 91.7) * 0.5 + 0.5,
})).sort((a, b) => Math.hypot(a.gx, a.gz) + a.j * 0.6 - (Math.hypot(b.gx, b.gz) + b.j * 0.6));

function brambleGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [new IcosahedronGeometry(0.5, 0).scale(1, 0.85, 1).translate(0, 0.45, 0)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    parts.push(
      new ConeGeometry(0.05, 0.3, 3)
        .rotateZ(-Math.PI / 2)
        .rotateY(-a)
        .translate(Math.cos(a) * 0.5, 0.35 + (i % 3) * 0.15, Math.sin(a) * 0.5),
    );
  }
  // Icosahedrons are non-indexed and cones indexed; merging needs them to match.
  const merged = mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
  if (!merged) throw new Error('bramble geometry failed to merge');
  return merged;
}

function stubbleGeometry(): BufferGeometry {
  return mergeGeometries(
    [0, 1, 2, 3, 4].map((i) =>
      new CylinderGeometry(0.035, 0.04, 0.22, 4).translate(Math.cos(i * 1.3) * 0.18, 0.11, Math.sin(i * 1.9) * 0.18),
    ),
  );
}

const STUBBLE = new Color('#C9B98F');
const MAX_POSTS = 40;

export function CardPlot({ side, used, carried, rate }: { side: number; used: number; carried: number; rate: number }) {
  const brambles = useRef<InstancedMesh>(null);
  const stubble = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);
  const geos = useMemo(() => ({ bramble: brambleGeometry(), stubble: stubbleGeometry() }), []);
  const thorn = useMemo(() => rateColor(rate).lerp(new Color('#4A1F22'), 0.35), [rate]);
  const usedCells = Math.min(CELLS.length, Math.round(used * CELLS.length));
  const carriedCells = Math.min(usedCells, Math.round(carried * CELLS.length));
  const cell = (side * 0.9) / GRID;

  useLayoutEffect(() => {
    const b = brambles.current;
    const s = stubble.current;
    if (!b || !s) return;
    CELLS.forEach((c, i) => {
      dummy.position.set(c.gx * cell, 0.12, c.gz * cell);
      dummy.rotation.set(0, i * 2.1, 0);
      const k = cell / 1.1;
      dummy.scale.setScalar(i < carriedCells ? k * (1.1 + c.j * 0.5) : 0.0001);
      dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix);
      dummy.scale.setScalar(i >= carriedCells && i < usedCells ? k * 1.2 : 0.0001);
      dummy.updateMatrix();
      s.setMatrixAt(i, dummy.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
    s.instanceMatrix.needsUpdate = true;

    const p = posts.current;
    if (p) {
      const half = side / 2 + 0.4;
      const per = Math.min(MAX_POSTS / 4, Math.max(2, Math.ceil(side / 2.2)));
      let n = 0;
      for (let e = 0; e < 4; e++) {
        for (let k = 0; k < per; k++) {
          const tt = (k / per) * 2 * half - half;
          const [px, pz] = e === 0 ? [tt, -half] : e === 1 ? [half, tt] : e === 2 ? [-tt, half] : [-half, -tt];
          dummy.position.set(px, 0.6, pz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          p.setMatrixAt(n++, dummy.matrix);
        }
      }
      p.count = n;
      p.instanceMatrix.needsUpdate = true;
    }
  }, [usedCells, carriedCells, cell, side]);

  const half = side / 2 + 0.4;
  return (
    <group>
      <mesh position-y={0.06} receiveShadow>
        <boxGeometry args={[side, 0.12, side]} />
        <meshStandardMaterial color="#6E5A44" roughness={1} />
      </mesh>
      <instancedMesh ref={brambles} args={[geos.bramble, undefined, CELLS.length]} castShadow frustumCulled={false}>
        <meshStandardMaterial color={thorn} flatShading roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={stubble} args={[geos.stubble, undefined, CELLS.length]} frustumCulled={false}>
        <meshStandardMaterial color={STUBBLE} flatShading />
      </instancedMesh>
      {/* The fence is the credit limit */}
      <instancedMesh ref={posts} args={[undefined, undefined, MAX_POSTS]} castShadow frustumCulled={false}>
        <boxGeometry args={[0.18, 1.2, 0.18]} />
        <meshStandardMaterial color="#5A4636" />
      </instancedMesh>
      {[0, 1, 2, 3].map((e) => (
        <mesh
          key={e}
          position={[e === 1 ? half : e === 3 ? -half : 0, 0.95, e === 0 ? -half : e === 2 ? half : 0]}
          scale={[e % 2 === 0 ? 2 * half : 1, 1, e % 2 === 1 ? 2 * half : 1]}
        >
          <boxGeometry args={[0.1, 0.1, 0.1]} />
          <meshStandardMaterial color="#6E4B2F" />
        </mesh>
      ))}
    </group>
  );
}
