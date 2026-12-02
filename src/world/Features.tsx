/**
 * The holdings, as terrain. Each takes *target* visual values and eases toward them every
 * frame, so scrubbing the time slider makes the world grow smoothly rather than jump.
 */
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  BufferGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cropColor, ease, mountainRadius, pileRadius, returnColor, treeWidth } from './mapping';
import { useTerrain } from './terrain';

const SPEED = 4;
const dummy = new Object3D();

function hash3(a: number, b: number, c: number, seed: number) {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719 + seed * 4.123) * 43758.5453;
  return s - Math.floor(s);
}

/** Push vertices around deterministically by position (so seams stay closed). */
function jitter(g: BufferGeometry, seed: number, amount: number, keep: (y: number) => boolean) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (keep(y)) continue;
    const k = hash3(Math.round(x * 1e3), Math.round(y * 1e3), Math.round(z * 1e3), seed);
    const k2 = hash3(Math.round(z * 1e3), Math.round(x * 1e3), Math.round(y * 1e3), seed + 1);
    const s = 1 + (k - 0.5) * amount;
    p.setXYZ(i, x * s, y + (k2 - 0.5) * amount * 0.25, z * s);
  }
  return g;
}

/**
 * The cost-basis ring: a thin gold hoop at the height of what you put in. Gains rise above
 * it; a holding below cost leaves the ring floating over its top.
 */
function CostRing({ y, radius }: { y: number; radius: number }) {
  const ref = useRef<Mesh>(null);
  const cur = useRef({ y: 0, r: 0.001 });
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    cur.current.y = MathUtils.damp(cur.current.y, y, SPEED, dt);
    cur.current.r = MathUtils.damp(cur.current.r, radius, SPEED, dt);
    m.position.y = cur.current.y;
    m.scale.set(Math.max(cur.current.r, 1e-3), Math.max(cur.current.r, 1e-3), 1);
    m.visible = y > 0.05;
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} visible={false}>
      <torusGeometry args={[1, 0.07, 6, 48]} />
      <meshStandardMaterial color="#F0C873" emissive="#A87A2A" emissiveIntensity={0.6} metalness={0.5} roughness={0.35} />
    </mesh>
  );
}

/** Radius of a cone-ish shape of base radius `base` and height `h`, at height `y`; a halo above the top. */
function ringRadius(base: number, h: number, y: number, minR: number) {
  if (h <= 0) return 0;
  const f = y / h;
  return f >= 1 ? minR : Math.max(minR, base * (1 - f) * 1.12);
}

/** A jagged massif: one main peak (whose top is the holding's height) and two shoulders. */
function mountainGeometry(seed: number): BufferGeometry {
  const keep = (y: number) => y < 0.01 || y > 0.985;
  const main = jitter(new ConeGeometry(1, 1, 11, 6, true).translate(0, 0.5, 0), seed, 0.3, keep);
  const a = jitter(new ConeGeometry(0.62, 0.62, 9, 4, true).translate(0.5, 0.31, 0.24), seed + 7, 0.3, (y) => y < 0.01);
  const b = jitter(new ConeGeometry(0.5, 0.46, 9, 3, true).translate(-0.46, 0.23, -0.3), seed + 13, 0.3, (y) => y < 0.01);
  const g = mergeGeometries([main, a, b]);
  g.computeVertexNormals();
  return g;
}

/** Stocks: a mountain. Height = value, colour = return, shimmering snowcap = volatility. */
export function Mountain({ height, investedHeight, ret, vol, seed }: { height: number; investedHeight: number; ret: number; vol: number; seed: number }) {
  const group = useRef<Group>(null);
  const body = useRef<MeshStandardMaterial>(null);
  const cap = useRef<MeshStandardMaterial>(null);
  const target = useMemo(() => returnColor(ret), [ret]);
  const [initial] = useState(() => returnColor(ret));
  const geometry = useMemo(() => mountainGeometry(seed), [seed]);

  useFrame(({ clock }, dt) => {
    const g = group.current;
    if (!g || !body.current || !cap.current) return;
    const h = MathUtils.damp(g.scale.y, height, SPEED, dt);
    const r = Math.max(mountainRadius(h), 1e-3);
    g.scale.set(r, Math.max(h, 1e-3), r);
    g.visible = h > 0.05;
    body.current.color.lerp(target, ease(SPEED, dt));
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * (1.5 + vol * 18) + seed);
    cap.current.emissiveIntensity = 0.05 + Math.min(vol, 0.4) * 2.2 * pulse;
  });

  return (
    <group>
    <CostRing y={investedHeight} radius={ringRadius(mountainRadius(height), height, investedHeight, 1.6)} />
    <group ref={group} rotation-y={seed} scale={0.001}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial ref={body} color={initial} flatShading roughness={0.9} />
      </mesh>
      <mesh position-y={0.875}>
        <coneGeometry args={[0.25, 0.25, 11, 1, true]} />
        <meshStandardMaterial ref={cap} color="#F4F6F1" emissive="#F0C873" flatShading roughness={0.5} side={DoubleSide} />
      </mesh>
    </group>
    </group>
  );
}

const MAX_SAPLINGS = 60;
const saplingSpots = Array.from({ length: MAX_SAPLINGS }, (_, i) => {
  const a = i * 2.39996 + 0.7;
  const r = 3.6 + Math.sqrt(i) * 0.82;
  return { dx: Math.cos(a) * r, dz: Math.sin(a) * r, s: 0.8 + hash3(i, 3, 7, 1) * 0.45 };
});

const saplingGeometry = mergeGeometries([
  new CylinderGeometry(0.06, 0.08, 0.5, 5).translate(0, 0.25, 0),
  new ConeGeometry(0.42, 0.8, 6).translate(0, 0.8, 0),
  new ConeGeometry(0.3, 0.6, 6).translate(0, 1.15, 0),
]);

/**
 * Mutual funds: a grove. The big tree is the fund (height = value, canopy colour = return,
 * sway = volatility); every small tree around it is one SIP instalment or purchase, so a
 * steady investor grows a dense grove.
 */
export function Grove({
  x,
  z,
  height,
  ret,
  vol,
  seed,
  instalments,
  investedHeight,
}: {
  x: number;
  z: number;
  height: number;
  investedHeight: number;
  ret: number;
  vol: number;
  seed: number;
  instalments: number;
}) {
  const tree = useRef<Group>(null);
  const canopyR = treeWidth(height) * 0.5;
  const saplings = useRef<InstancedMesh>(null);
  // Initial colour only; eased toward `target` each frame.
  const canopy = useMemo(() => new MeshStandardMaterial({ color: returnColor(ret), flatShading: true, roughness: 0.8 }), []);
  const target = useMemo(() => returnColor(ret), [ret]);
  const terrain = useTerrain();
  const baseY = terrain.height(x, z);

  useLayoutEffect(() => {
    const mesh = saplings.current;
    if (!mesh) return;
    saplingSpots.forEach((p, i) => {
      dummy.position.set(p.dx, terrain.height(x + p.dx, z + p.dz) - baseY, p.dz);
      dummy.rotation.set(0, i, 0);
      dummy.scale.setScalar(p.s * 1.6);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [x, z, baseY, terrain]);

  useFrame(({ clock }, dt) => {
    const g = tree.current;
    if (!g) return;
    const h = MathUtils.damp(g.scale.y, height, SPEED, dt);
    const w = Math.max(treeWidth(h), 1e-3);
    g.scale.set(w, Math.max(h, 1e-3), w);
    g.visible = h > 0.05;
    canopy.color.lerp(target, ease(SPEED, dt));
    const amp = Math.min(vol, 0.4) * 0.3;
    g.rotation.z = Math.sin(clock.elapsedTime * 1.4 + seed) * amp;
    g.rotation.x = Math.cos(clock.elapsedTime * 1.1 + seed * 2) * amp * 0.6;
    if (saplings.current) saplings.current.count = Math.min(MAX_SAPLINGS, instalments);
  });

  return (
    <group>
      {height > 0 && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.06} receiveShadow>
          <circleGeometry args={[9.5, 40]} />
          <meshStandardMaterial color="#557F47" roughness={1} />
        </mesh>
      )}
      <CostRing y={investedHeight} radius={ringRadius(canopyR * 1.15, height, investedHeight, 0.9)} />
      <group ref={tree} scale={0.001}>
        <mesh position-y={0.17} castShadow>
          <cylinderGeometry args={[0.05, 0.09, 0.34, 7]} />
          <meshStandardMaterial color="#6E4B2F" flatShading />
        </mesh>
        <mesh position-y={0.36} material={canopy} castShadow>
          <coneGeometry args={[0.5, 0.36, 8]} />
        </mesh>
        <mesh position-y={0.52} material={canopy} castShadow>
          <coneGeometry args={[0.43, 0.34, 8]} />
        </mesh>
        <mesh position-y={0.68} material={canopy} castShadow>
          <coneGeometry args={[0.34, 0.3, 8]} />
        </mesh>
        <mesh position-y={0.85} material={canopy} castShadow>
          <coneGeometry args={[0.22, 0.3, 8]} />
        </mesh>
      </group>
      <instancedMesh ref={saplings} args={[saplingGeometry, undefined, MAX_SAPLINGS]} castShadow frustumCulled={false}>
        <meshStandardMaterial color="#4E8A4C" flatShading roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

const CROP_GRID = 10;
const HEDGE_PER_ROW = 12;
const MAX_POSTS = 64;

/**
 * Fixed deposits: a fenced crop field. Area = value; crops ripen toward maturity and bob
 * when ready to harvest. Bonds get hedgerows instead, coloured by return.
 */
export function Field({
  side,
  progress,
  ready,
  kind,
  ret,
}: {
  side: number;
  progress: number;
  ready: boolean;
  kind: 'fd' | 'bond';
  ret: number;
}) {
  const root = useRef<Group>(null);
  const soil = useRef<Mesh>(null);
  const crops = useRef<InstancedMesh>(null);
  const posts = useRef<InstancedMesh>(null);
  const rails = useRef<Group>(null);
  const current = useRef(0.001);
  const built = useRef(-1);
  const mat = useMemo(() => new MeshStandardMaterial({ flatShading: true, roughness: 0.7 }), []);
  const target = useMemo(() => (kind === 'fd' ? cropColor(progress) : returnColor(ret)), [kind, progress, ret]);
  const cropGeo = useMemo(
    () => (kind === 'fd' ? new ConeGeometry(0.22, 1, 5).translate(0, 0.5, 0) : new IcosahedronGeometry(0.5, 0).translate(0, 0.45, 0)),
    [kind],
  );
  const cropCount = kind === 'fd' ? CROP_GRID * CROP_GRID : 3 * HEDGE_PER_ROW;

  const rebuild = (s: number) => {
    soil.current?.scale.set(s, 1, s);
    const c = crops.current;
    if (c) {
      for (let i = 0; i < cropCount; i++) {
        if (kind === 'fd') {
          const sp = (s * 0.88) / CROP_GRID;
          const k = Math.min(1, sp / 1.2) * 1.6;
          dummy.position.set(((i % CROP_GRID) + 0.5) * sp - s * 0.44, 0.1, (Math.floor(i / CROP_GRID) + 0.5) * sp - s * 0.44);
          dummy.scale.set(k, 0.9 + hash3(i, 1, 2, 3) * 0.3, k);
        } else {
          // Three hedgerows, each a run of round bushes.
          const row = Math.floor(i / HEDGE_PER_ROW);
          const j = i % HEDGE_PER_ROW;
          const k = Math.min(1.6, (s * 0.86) / HEDGE_PER_ROW / 0.7);
          dummy.position.set(((j + 0.5) / HEDGE_PER_ROW - 0.5) * s * 0.86, 0.1, (row - 1) * s * 0.28);
          dummy.scale.set(k, 1 + hash3(i, 4, 5, 6) * 0.3, k);
        }
        dummy.rotation.set(0, i, 0);
        dummy.updateMatrix();
        c.setMatrixAt(i, dummy.matrix);
      }
      c.instanceMatrix.needsUpdate = true;
    }
    const half = s / 2 + 0.4;
    const p = posts.current;
    if (p) {
      const perSide = Math.max(2, Math.ceil(s / 2.2));
      let n = 0;
      for (let e = 0; e < 4; e++) {
        for (let k = 0; k < perSide && n < MAX_POSTS; k++) {
          const tt = (k / perSide) * (2 * half) - half;
          const [px, pz] = e === 0 ? [tt, -half] : e === 1 ? [half, tt] : e === 2 ? [-tt, half] : [-half, -tt];
          dummy.position.set(px, 0.55, pz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          p.setMatrixAt(n++, dummy.matrix);
        }
      }
      p.count = n;
      p.instanceMatrix.needsUpdate = true;
    }
    rails.current?.children.forEach((r, e) => {
      r.position.set(e === 1 ? half : e === 3 ? -half : 0, 0.8, e === 0 ? -half : e === 2 ? half : 0);
      r.scale.set(e % 2 === 0 ? 2 * half : 1, 1, e % 2 === 1 ? 2 * half : 1);
    });
  };

  useFrame(({ clock }, dt) => {
    const s = (current.current = MathUtils.damp(current.current, side, SPEED, dt));
    if (root.current) root.current.visible = s > 0.1;
    if (Math.abs(s - built.current) > 0.01) {
      rebuild(Math.max(s, 0.01));
      built.current = s;
    }
    mat.color.lerp(target, ease(SPEED, dt));
    if (crops.current) crops.current.position.y = ready ? Math.abs(Math.sin(clock.elapsedTime * 3)) * 0.3 : 0;
  });

  return (
    <group ref={root} visible={false}>
      <mesh ref={soil} position-y={0.08} receiveShadow>
        <boxGeometry args={[1, 0.16, 1]} />
        <meshStandardMaterial color={kind === 'fd' ? '#7A5536' : '#8C7350'} roughness={1} />
      </mesh>
      <instancedMesh ref={crops} args={[cropGeo, mat, cropCount]} castShadow frustumCulled={false} />
      <instancedMesh ref={posts} args={[undefined, undefined, MAX_POSTS]} castShadow frustumCulled={false}>
        <boxGeometry args={[0.18, 1.1, 0.18]} />
        <meshStandardMaterial color="#8A6A48" />
      </instancedMesh>
      <group ref={rails}>
        {[0, 1, 2, 3].map((e) => (
          <mesh key={e}>
            <boxGeometry args={[0.1, 0.1, 0.1]} />
            <meshStandardMaterial color="#9C7B55" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

const REEDS = 90;
const LILIES = Array.from({ length: 22 }, (_, i) => {
  const a = i * 2.39996 + 0.4;
  const r = 0.45 + ((i * 0.618) % 1) * 0.42;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.028 + hash3(i, 8, 8, 2) * 0.02, rot: i, flower: i % 3 === 0 };
});

/** Bank savings: a lake. Area = balance. Calm because savings don't fluctuate. */
export function Lake({ radius, dockAngle }: { radius: number; dockAngle: number }) {
  const water = useRef<Group>(null);
  const reeds = useRef<InstancedMesh>(null);
  const dock = useRef<Group>(null);
  const current = useRef(0.001);
  const built = useRef(-1);
  const reedGeo = useMemo(() => new ConeGeometry(0.06, 1.4, 3).translate(0, 0.7, 0), []);

  useFrame((_, dt) => {
    const r = (current.current = MathUtils.damp(current.current, radius, SPEED, dt));
    water.current?.scale.set(Math.max(r, 1e-3), 1, Math.max(r, 1e-3));
    if (Math.abs(r - built.current) < 0.02) return;
    built.current = r;
    const m = reeds.current;
    if (m) {
      for (let i = 0; i < REEDS; i++) {
        const a = (i / REEDS) * Math.PI * 2 + hash3(i, 1, 1, 9) * 0.3;
        // Leave a gap for the jetty.
        const gap = Math.abs(Math.atan2(Math.sin(a - dockAngle), Math.cos(a - dockAngle))) < 0.25;
        const rr = r * (0.98 + hash3(i, 2, 2, 9) * 0.08);
        dummy.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
        dummy.rotation.set((hash3(i, 3, 3, 9) - 0.5) * 0.4, a, (hash3(i, 4, 4, 9) - 0.5) * 0.4);
        dummy.scale.setScalar(gap || r < 2 ? 0.0001 : 0.7 + hash3(i, 5, 5, 9) * 0.7);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
      }
      m.instanceMatrix.needsUpdate = true;
    }
    if (dock.current) {
      dock.current.position.set(Math.cos(dockAngle) * (r + 1), 0, Math.sin(dockAngle) * (r + 1));
      dock.current.visible = r > 4;
    }
  });

  return (
    <group>
      <group ref={water} scale={[0.001, 1, 0.001]}>
        <mesh rotation-x={-Math.PI / 2} position-y={0.05} receiveShadow>
          <circleGeometry args={[1.12, 64]} />
          <meshStandardMaterial color="#D9C9A0" roughness={1} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={0.1} receiveShadow>
          <circleGeometry args={[1, 64]} />
          <meshStandardMaterial color="#3F93B0" roughness={0.1} metalness={0.2} />
        </mesh>
        {/* Lily pads and lotus flowers (scenery; they ride the lake's scale) */}
        {LILIES.map((l, i) => (
          <group key={i} position={[l.x, 0.13, l.z]} rotation-y={l.rot}>
            <mesh rotation-x={-Math.PI / 2}>
              <circleGeometry args={[l.s, 10, 0.3, Math.PI * 1.8]} />
              <meshStandardMaterial color="#7BA05B" side={DoubleSide} />
            </mesh>
            {l.flower && (
              <mesh position-y={0.12}>
                <coneGeometry args={[l.s * 0.45, 0.3, 6]} />
                <meshStandardMaterial color="#F2B8C6" flatShading />
              </mesh>
            )}
          </group>
        ))}
      </group>
      <instancedMesh ref={reeds} args={[reedGeo, undefined, REEDS]} frustumCulled={false}>
        <meshStandardMaterial color="#7F9A4E" flatShading />
      </instancedMesh>
      {/* A little jetty pointing into the water */}
      <group ref={dock} rotation-y={-dockAngle - Math.PI / 2}>
        <mesh position={[0, 0.45, 3]} castShadow receiveShadow>
          <boxGeometry args={[1.8, 0.15, 7]} />
          <meshStandardMaterial color="#9C7B55" />
        </mesh>
        {[0.4, 3.2, 6].flatMap((zz) =>
          [-0.8, 0.8].map((xx) => (
            <mesh key={`${zz}${xx}`} position={[xx, 0.3, zz]}>
              <cylinderGeometry args={[0.1, 0.1, 0.9, 6]} />
              <meshStandardMaterial color="#6E5236" />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/** Where the gold pile sits relative to the mine (local, before the mine's rotation). */
export const PILE_OFFSET: [number, number] = [10, 11];
export const MOUND_RADIUS = 9;

/**
 * Gold: a mine. The mound, rails and cart are scenery; the gold pile is the holding
 * (height = value), and the pennant on top shows return (colour) and volatility (flutter).
 */
export function Mine({ height, investedHeight, ret, vol, facing }: { height: number; investedHeight: number; ret: number; vol: number; facing: number }) {
  const pile = useRef<Group>(null);
  const flag = useRef<Group>(null);
  const flagMat = useRef<MeshStandardMaterial>(null);
  const goldMat = useRef<MeshStandardMaterial>(null);
  const target = useMemo(() => returnColor(ret), [ret]);
  const [initial] = useState(() => returnColor(ret));
  const mound = useMemo(() => {
    const g = jitter(new IcosahedronGeometry(1, 2), 77, 0.22, (y) => y < -0.95);
    g.computeVertexNormals();
    return g;
  }, []);

  useFrame(({ clock }, dt) => {
    const p = pile.current;
    if (!p) return;
    const h = MathUtils.damp(p.scale.y, height, SPEED, dt);
    const r = Math.max(pileRadius(h), 1e-3);
    p.scale.set(r, Math.max(h, 1e-3), r);
    p.visible = h > 0.05;
    flagMat.current?.color.lerp(target, ease(SPEED, dt));
    if (flag.current) flag.current.rotation.y = Math.sin(clock.elapsedTime * (2 + vol * 25)) * (0.15 + vol * 2);
    if (goldMat.current) goldMat.current.emissiveIntensity = 0.15 + 0.15 * Math.sin(clock.elapsedTime * 2.2);
  });

  const sleepers = Array.from({ length: 9 }, (_, i) => 8.6 + i * 1.3);
  return (
    <group rotation-y={facing}>
      <mesh geometry={mound} position-y={-0.6} scale={[MOUND_RADIUS, 6.8, MOUND_RADIUS * 0.85]} castShadow receiveShadow>
        <meshStandardMaterial color="#8A7F72" flatShading roughness={0.95} />
      </mesh>
      {/* Entrance */}
      <mesh position={[0, 0.3, 7.25]}>
        <circleGeometry args={[2.1, 16, 0, Math.PI]} />
        <meshBasicMaterial color="#1A130C" side={DoubleSide} />
      </mesh>
      {[-2.1, 2.1].map((x) => (
        <mesh key={x} position={[x, 1.6, 7.4]} castShadow>
          <boxGeometry args={[0.35, 3.2, 0.35]} />
          <meshStandardMaterial color="#6E4B2F" />
        </mesh>
      ))}
      <mesh position={[0, 3.25, 7.45]} castShadow>
        <boxGeometry args={[4.9, 0.4, 0.45]} />
        <meshStandardMaterial color="#6E4B2F" />
      </mesh>
      {/* Lanterns */}
      {[-2.6, 2.6].map((x) => (
        <mesh key={x} position={[x, 2.6, 7.7]}>
          <boxGeometry args={[0.3, 0.4, 0.3]} />
          <meshStandardMaterial color="#F0C873" emissive="#F0C873" emissiveIntensity={1.2} />
        </mesh>
      ))}
      {/* Rails + an empty cart */}
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.55, 13.6]}>
          <boxGeometry args={[0.1, 0.1, 12]} />
          <meshStandardMaterial color="#5B5B5B" metalness={0.6} roughness={0.4} />
        </mesh>
      ))}
      {sleepers.map((z) => (
        <mesh key={z} position={[0, 0.45, z]} receiveShadow>
          <boxGeometry args={[1.8, 0.12, 0.35]} />
          <meshStandardMaterial color="#7A5536" />
        </mesh>
      ))}
      <group position={[0, 0.6, 15]}>
        <mesh position-y={0.75} castShadow>
          <boxGeometry args={[1.6, 1, 2.2]} />
          <meshStandardMaterial color="#6B6259" flatShading />
        </mesh>
        {[-0.8, 0.8].flatMap((x) =>
          [-0.7, 0.7].map((z) => (
            <mesh key={`${x}${z}`} position={[x, 0.25, z]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.28, 0.28, 0.12, 10]} />
              <meshStandardMaterial color="#3A3A3A" />
            </mesh>
          )),
        )}
      </group>
      {/* Pennant on top: colour = return, flutter = volatility */}
      <mesh position={[0, 7.4, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 3.2, 6]} />
        <meshStandardMaterial color="#5A4636" />
      </mesh>
      <group ref={flag} position={[0, 8.5, 0]}>
        <mesh position-z={0.8}>
          <boxGeometry args={[0.05, 0.9, 1.6]} />
          <meshStandardMaterial ref={flagMat} color={initial} side={DoubleSide} />
        </mesh>
      </group>
      {/* The gold itself, with its cost-basis ring */}
      <group position={[PILE_OFFSET[0], 0, PILE_OFFSET[1]]}>
        <CostRing y={investedHeight} radius={ringRadius(pileRadius(height), height, investedHeight, 0.9)} />
      </group>
      <group ref={pile} position={[PILE_OFFSET[0], 0, PILE_OFFSET[1]]} scale={0.001}>
        <mesh position-y={0.5} castShadow>
          <coneGeometry args={[1, 1, 9, 1]} />
          <meshStandardMaterial ref={goldMat} color="#D9A441" emissive="#A87A2A" metalness={0.65} roughness={0.32} flatShading />
        </mesh>
      </group>
    </group>
  );
}
