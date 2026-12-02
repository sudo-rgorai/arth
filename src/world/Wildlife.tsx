/**
 * Wildlife. Company, not data: every animal lives in open meadow, sea or sky, well away
 * from holdings, so their motion can't be mistaken for volatility (which only holdings show).
 * No ducks on the savings lake for the same reason.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from 'three';
import { mulberry32 } from '../data/random';
import { debug } from '../debug';
import type { Pt } from './layout';
import { coastAlong } from './coast';
import { ease } from './mapping';
import type { PlayerState } from './Player';
import { scatter } from './Scatter';
import { SEA_LEVEL, type Terrain, useTerrain } from './terrain';

interface Ctx {
  player: PlayerState;
  walking: boolean;
  storm: number;
}

/** A spot in open meadow: far from holdings and paths, on dry land. */
function meadowSpot(t: Terrain, candidates: Pt[], clearance: number): Pt {
  for (const [x, z] of candidates) {
    if (!t.inClearing(x, z, clearance) && t.distToPath(x, z) > 8 && t.distToGoalPath(x, z) > 8 && !t.isWater(x, z)) return [x, z];
  }
  return candidates[0];
}

/** A random nearby wander target that stays in open meadow. */
function wanderTarget(t: Terrain, home: Pt, radius: number, rng: () => number, clearance: number): Pt {
  for (let i = 0; i < 12; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius;
    const x = home[0] + Math.cos(a) * r;
    const z = home[1] + Math.sin(a) * r;
    if (!t.inClearing(x, z, clearance) && !t.isWater(x, z)) return [x, z];
  }
  return home;
}

// ---------------------------------------------------------------- butterflies

const BUTTERFLIES = 90;
const BUTTERFLY_COLORS = ['#F4F1E8', '#F3E6A0', '#E9D8F0', '#CFE3F5', '#F0C873'];

function Butterflies({ ctx }: { ctx: Ctx }) {
  const t = useTerrain();
  const left = useRef<InstancedMesh>(null);
  const right = useRef<InstancedMesh>(null);
  const data = useMemo(() => {
    const spots = scatter(t, { count: BUTTERFLIES, seed: 71, ok: (x, z) => !t.inClearing(x, z, 10) });
    const rng = mulberry32(72);
    return spots.map((s) => ({ ...s, a: 0.3 + rng() * 0.4, b: 0.5 + rng() * 0.6, ph: rng() * 10, r: 2 + rng() * 3 }));
  }, [t]);
  const geo = useMemo(() => new PlaneGeometry(0.22, 0.17).rotateX(-Math.PI / 2).translate(0.11, 0, 0), []);
  const mat = useMemo(() => new MeshStandardMaterial({ side: DoubleSide, roughness: 0.8 }), []);
  const tmp = useMemo(() => ({ m: new Matrix4(), w: new Matrix4(), q: new Quaternion(), p: new Vector3(), s: new Vector3(1, 1, 1), up: new Vector3(0, 1, 0), fwd: new Vector3(0, 0, 1) }), []);

  useFrame(({ clock, camera }) => {
    const L = left.current;
    const R = right.current;
    if (!L || !R) return;
    const hidden = ctx.storm > 0.3; // they shelter from the rain
    L.visible = R.visible = !hidden;
    if (hidden) return;
    const tm = clock.elapsedTime;
    data.forEach((b, i) => {
      const far = Math.hypot(camera.position.x - b.x, camera.position.z - b.z) > 160;
      if (far) {
        tmp.m.makeScale(0, 0, 0);
        L.setMatrixAt(i, tmp.m);
        R.setMatrixAt(i, tmp.m);
        return;
      }
      const x = b.x + Math.sin(tm * b.a + b.ph) * b.r;
      const z = b.z + Math.cos(tm * b.a * 0.8 + b.ph * 2) * b.r;
      const y = t.height(x, z) + 0.8 + Math.sin(tm * b.b + b.ph) * 0.45;
      const heading = Math.atan2(Math.cos(tm * b.a + b.ph) * b.a, -Math.sin(tm * b.a * 0.8 + b.ph * 2) * b.a * 0.8);
      const flap = Math.sin(tm * 16 + b.ph) * 1.1;
      tmp.q.setFromAxisAngle(tmp.up, heading);
      tmp.m.compose(tmp.p.set(x, y, z), tmp.q, tmp.s);
      R.setMatrixAt(i, tmp.w.makeRotationZ(flap).premultiply(tmp.m));
      L.setMatrixAt(i, tmp.w.makeRotationZ(Math.PI - flap).premultiply(tmp.m));
    });
    L.instanceMatrix.needsUpdate = true;
    R.instanceMatrix.needsUpdate = true;
  });

  const colored = (m: InstancedMesh | null) => {
    if (!m || m.instanceColor) return;
    const c = new Color();
    data.forEach((_, i) => m.setColorAt(i, c.set(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length])));
  };

  return (
    <group>
      <instancedMesh ref={(m) => { left.current = m; colored(m); }} args={[geo, mat, data.length]} frustumCulled={false} />
      <instancedMesh ref={(m) => { right.current = m; colored(m); }} args={[geo, mat, data.length]} frustumCulled={false} />
    </group>
  );
}

// ---------------------------------------------------------------- gulls

function Gull({ center, radius, height, speed, phase }: { center: Pt; radius: number; height: number; speed: number; phase: number }) {
  const g = useRef<Group>(null);
  const wl = useRef<Group>(null);
  const wr = useRef<Group>(null);
  useFrame(({ clock }) => {
    const tm = clock.elapsedTime;
    const th = tm * speed + phase;
    if (g.current) {
      g.current.position.set(center[0] + Math.cos(th) * radius, height + Math.sin(th * 2) * 1.5, center[1] + Math.sin(th) * radius);
      // Face along the circle's tangent (direction of travel), banking into the turn.
      const s = Math.sign(speed);
      g.current.rotation.set(0, Math.atan2(-Math.sin(th) * s, Math.cos(th) * s), -0.25 * s);
    }
    // Flap for a while, then glide.
    const flapping = Math.sin(tm * 0.6 + phase) > 0;
    const a = flapping ? Math.sin(tm * 9 + phase) * 0.6 : 0.12;
    if (wl.current) wl.current.rotation.z = a;
    if (wr.current) wr.current.rotation.z = -a;
  });
  return (
    <group ref={g}>
      <mesh scale={[0.18, 0.18, 0.6]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#F4F6F1" flatShading />
      </mesh>
      <mesh position={[0, 0.05, 0.55]} rotation-x={Math.PI / 2}>
        <coneGeometry args={[0.05, 0.16, 5]} />
        <meshStandardMaterial color="#E3B04B" />
      </mesh>
      {[
        [wl, -1],
        [wr, 1],
      ].map(([ref, side]) => (
        <group key={side as number} ref={ref as React.RefObject<Group>}>
          <mesh position={[(side as number) * 0.55, 0, 0]}>
            <boxGeometry args={[1, 0.03, 0.3]} />
            <meshStandardMaterial color="#DCE3E6" flatShading />
          </mesh>
          <mesh position={[(side as number) * 1.0, 0, -0.02]}>
            <boxGeometry args={[0.15, 0.035, 0.24]} />
            <meshStandardMaterial color="#3A3A3A" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Gulls({ terrain }: { terrain: Terrain }) {
  const flocks = useMemo(() => {
    const rng = mulberry32(81);
    return [200, 75, 310, 140].flatMap((deg, f) => {
      const center = coastAlong(terrain.layout.coast, [0, 0], (deg * Math.PI) / 180, -12).at;
      return Array.from({ length: 4 }, (_, i) => ({
        key: `${f}-${i}`,
        center,
        radius: 14 + rng() * 22,
        height: 18 + rng() * 16,
        speed: (0.18 + rng() * 0.12) * (f % 2 ? -1 : 1),
        phase: rng() * Math.PI * 2,
      }));
    });
  }, [terrain]);
  return (
    <group>
      {flocks.map(({ key, ...g }) => (
        <Gull key={key} {...g} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- jumping fish

function Fish({ spot, seed }: { spot: Pt; seed: number }) {
  const fish = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const st = useMemo(() => {
    const rng = mulberry32(seed);
    return { rng, next: 1 + rng() * 6, t: -1, dir: rng() * Math.PI * 2, x: spot[0], z: spot[1], splash: -1, sx: 0, sz: 0 };
  }, [spot, seed]);
  const ringMat = useMemo(() => new MeshBasicMaterial({ color: '#E8F4F8', transparent: true, opacity: 0, depthWrite: false }), []);

  useFrame((_, dt) => {
    const f = fish.current;
    if (!f) return;
    if (st.t < 0) {
      st.next -= dt;
      f.visible = false;
      if (st.next <= 0) {
        st.t = 0;
        st.dir = st.rng() * Math.PI * 2;
        st.x = spot[0] + (st.rng() - 0.5) * 20;
        st.z = spot[1] + (st.rng() - 0.5) * 20;
        st.splash = 0;
        st.sx = st.x;
        st.sz = st.z;
      }
    } else {
      st.t += dt / 1.1;
      const k = st.t;
      f.visible = true;
      const dist = k * 3.2;
      f.position.set(st.x + Math.sin(st.dir) * dist, SEA_LEVEL + 4 * 1.5 * k * (1 - k) - 0.1, st.z + Math.cos(st.dir) * dist);
      f.rotation.set(-Math.atan(1.5 * 4 * (1 - 2 * k) / 3.2), st.dir, 0);
      if (k >= 1) {
        st.t = -1;
        st.next = 4 + st.rng() * 7;
        st.splash = 0;
        st.sx = f.position.x;
        st.sz = f.position.z;
      }
    }
    if (ring.current && st.splash >= 0) {
      st.splash += dt;
      const s = 0.3 + st.splash * 2.2;
      ring.current.position.set(st.sx, SEA_LEVEL + 0.32, st.sz);
      ring.current.scale.set(s, s, 1);
      ringMat.opacity = Math.max(0, 0.8 - st.splash * 0.9);
      if (st.splash > 1) st.splash = -1;
    }
  });

  return (
    <group>
      <group ref={fish} visible={false}>
        <mesh scale={[0.14, 0.2, 0.45]}>
          <sphereGeometry args={[1, 8, 6]} />
          <meshStandardMaterial color="#9FB8C8" metalness={0.5} roughness={0.3} flatShading />
        </mesh>
        <mesh position-z={-0.5} rotation-x={-Math.PI / 2} scale={[0.4, 1, 1]}>
          <coneGeometry args={[0.2, 0.25, 4]} />
          <meshStandardMaterial color="#7F9AAC" flatShading />
        </mesh>
      </group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} material={ringMat}>
        <ringGeometry args={[0.8, 1, 24]} />
      </mesh>
    </group>
  );
}

function FishSchool({ terrain }: { terrain: Terrain }) {
  const spots = useMemo(() => {
    const rng = mulberry32(91);
    return Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * Math.PI * 2 + rng() * 0.4;
      return coastAlong(terrain.layout.coast, [0, 0], a, -(14 + rng() * 26)).at;
    });
  }, [terrain]);
  return (
    <group>
      {spots.map((s, i) => (
        <Fish key={i} spot={s} seed={100 + i} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- four-legged animals

interface QuadLook {
  body: string;
  accent: string;
  length: number;
  height: number;
  width: number;
  legLen: number;
  neck: number;
  hump?: boolean;
  antlers?: boolean;
  horns?: boolean;
}

interface QuadPose {
  speed: number;
  graze: number;
}

const DOE: QuadLook = { body: '#A0704A', accent: '#EFE3C8', length: 1.3, height: 0.55, width: 0.4, legLen: 0.85, neck: 0.6 };
const STAG: QuadLook = { ...DOE, body: '#8E6040', length: 1.45, height: 0.6, antlers: true };
const ZEBU: QuadLook = { body: '#E6E1D6', accent: '#8F887C', length: 1.9, height: 0.85, width: 0.7, legLen: 0.8, neck: 0.42, hump: true, horns: true };

function Quadruped({ look, pose }: { look: QuadLook; pose: { current: QuadPose } }) {
  const body = useRef<Group>(null);
  const neck = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const phase = useRef(Math.random() * 10);
  const { length: L, height: H, width: W, legLen: LL } = look;

  useFrame((_, dt) => {
    const p = pose.current;
    phase.current += dt * (2 + p.speed * 1.6);
    const amp = Math.min(0.9, p.speed * 0.18);
    legs.current.forEach((g, i) => {
      if (!g) return;
      // Diagonal pairs move together.
      const pair = i === 0 || i === 3 ? 0 : Math.PI;
      g.rotation.x = Math.sin(phase.current + pair) * amp;
    });
    if (body.current) body.current.position.y = p.speed > 5 ? Math.abs(Math.sin(phase.current)) * 0.15 : 0;
    if (neck.current) neck.current.rotation.x = MathUtils.lerp(-0.7, 0.9, p.graze);
  });

  const legSpots: [number, number][] = [
    [-W * 0.35, L * 0.38],
    [W * 0.35, L * 0.38],
    [-W * 0.35, -L * 0.38],
    [W * 0.35, -L * 0.38],
  ];
  const mat = <meshStandardMaterial color={look.body} flatShading />;
  return (
    <group ref={body}>
      <mesh position-y={LL + H / 2} castShadow>
        <boxGeometry args={[W, H, L]} />
        {mat}
      </mesh>
      {look.hump && (
        <mesh position={[0, LL + H, L * 0.25]} scale={[W * 0.4, H * 0.45, L * 0.18]} castShadow>
          <sphereGeometry args={[1, 8, 6]} />
          {mat}
        </mesh>
      )}
      {legSpots.map(([x, z], i) => (
        <group key={i} ref={(g) => { legs.current[i] = g; }} position={[x, LL, z]}>
          <mesh position-y={-LL / 2} castShadow>
            <boxGeometry args={[W * 0.22, LL, W * 0.22]} />
            {mat}
          </mesh>
          <mesh position-y={-LL + 0.04}>
            <boxGeometry args={[W * 0.24, 0.08, W * 0.26]} />
            <meshStandardMaterial color="#3A3226" />
          </mesh>
        </group>
      ))}
      {/* Tail */}
      <mesh position={[0, LL + H * 0.75, -L / 2 - 0.05]} rotation-x={0.5}>
        <boxGeometry args={[0.08, 0.3, 0.08]} />
        <meshStandardMaterial color={look.accent} />
      </mesh>
      {/* Neck + head (rotates down to graze) */}
      <group ref={neck} position={[0, LL + H * 0.8, L / 2 - 0.05]}>
        <mesh position={[0, 0, look.neck / 2]} rotation-x={Math.PI / 2} castShadow>
          <boxGeometry args={[W * 0.4, look.neck, W * 0.45]} />
          {mat}
        </mesh>
        <group position={[0, 0, look.neck]}>
          <mesh position={[0, 0, 0.14]} castShadow>
            <boxGeometry args={[W * 0.5, W * 0.5, 0.42]} />
            {mat}
          </mesh>
          <mesh position={[0, -0.04, 0.37]}>
            <boxGeometry args={[W * 0.36, W * 0.3, 0.1]} />
            <meshStandardMaterial color="#3A3226" />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * W * 0.32, W * 0.22, 0]} rotation-z={s * 0.6}>
              <boxGeometry args={[0.06, 0.2, 0.1]} />
              <meshStandardMaterial color={look.accent} />
            </mesh>
          ))}
          {look.antlers &&
            [-1, 1].map((s) => (
              <group key={s} position={[s * 0.1, W * 0.3, -0.02]} rotation-z={-s * 0.4}>
                <mesh position-y={0.25}>
                  <cylinderGeometry args={[0.025, 0.035, 0.5, 4]} />
                  <meshStandardMaterial color="#D8C9A8" />
                </mesh>
                <mesh position={[s * 0.1, 0.38, 0.06]} rotation-z={-s * 0.8}>
                  <cylinderGeometry args={[0.02, 0.025, 0.25, 4]} />
                  <meshStandardMaterial color="#D8C9A8" />
                </mesh>
              </group>
            ))}
          {look.horns &&
            [-1, 1].map((s) => (
              <mesh key={s} position={[s * 0.18, W * 0.32, -0.02]} rotation-z={-s * 0.5}>
                <coneGeometry args={[0.04, 0.3, 5]} />
                <meshStandardMaterial color="#D8C9A8" />
              </mesh>
            ))}
        </group>
      </group>
    </group>
  );
}

interface WanderOpts {
  home: Pt;
  radius: number;
  walk: number;
  run: number;
  /** Flee when the explorer comes this close (0 = never). */
  flee: number;
  clearance: number;
  seed: number;
}

/** Shared wander / graze / flee behaviour for four-legged animals. */
function useWander(opts: WanderOpts, ctx: Ctx, root: { current: Group | null }, pose: { current: QuadPose }) {
  const t = useTerrain();
  const st = useMemo(() => {
    const rng = mulberry32(opts.seed);
    const start = wanderTarget(t, opts.home, opts.radius * 0.6, rng, opts.clearance);
    return { rng, x: start[0], z: start[1], heading: rng() * 6, target: start, pause: rng() * 4, scared: 0 };
  }, [t, opts.home, opts.radius, opts.seed, opts.clearance]);

  useFrame(({ camera }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    if (Math.hypot(camera.position.x - st.x, camera.position.z - st.z) > 240) return;
    const p = pose.current;
    const dp = Math.hypot(ctx.player.pos.x - st.x, ctx.player.pos.z - st.z);
    if (opts.flee > 0 && ctx.walking && dp < opts.flee && st.scared <= 0) {
      // Bolt away from the explorer, staying within the home range.
      const ax = (st.x - ctx.player.pos.x) / (dp || 1);
      const az = (st.z - ctx.player.pos.z) / (dp || 1);
      let tx = st.x + ax * 18;
      let tz = st.z + az * 18;
      const hd = Math.hypot(tx - opts.home[0], tz - opts.home[1]);
      if (hd > opts.radius * 1.6 || t.isWater(tx, tz) || t.inClearing(tx, tz, opts.clearance * 0.5)) {
        [tx, tz] = wanderTarget(t, opts.home, opts.radius, st.rng, opts.clearance);
      }
      st.target = [tx, tz];
      st.scared = 5;
      st.pause = 0;
    }
    st.scared -= dt;
    const [tx, tz] = st.target;
    const dx = tx - st.x;
    const dz = tz - st.z;
    const d = Math.hypot(dx, dz);
    const running = st.scared > 0;
    if (st.pause > 0) {
      st.pause -= dt;
      p.speed = MathUtils.damp(p.speed, 0, 6, dt);
      p.graze = MathUtils.damp(p.graze, Math.sin(st.pause * 0.7) > -0.3 ? 1 : 0, 3, dt);
    } else if (d < 0.5) {
      st.pause = 3 + st.rng() * 7;
      st.target = wanderTarget(t, opts.home, opts.radius, st.rng, opts.clearance);
    } else {
      p.graze = MathUtils.damp(p.graze, 0, 6, dt);
      p.speed = MathUtils.damp(p.speed, running ? opts.run : opts.walk, 4, dt);
      const step = Math.min(d, p.speed * dt);
      st.x += (dx / d) * step;
      st.z += (dz / d) * step;
      const want = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
      st.heading += diff * ease(running ? 10 : 4, dt);
    }
    g.position.set(st.x, t.height(st.x, st.z), st.z);
    g.rotation.y = st.heading;
  });
}

function Wanderer({ look, opts, ctx }: { look: QuadLook; opts: WanderOpts; ctx: Ctx }) {
  const root = useRef<Group>(null);
  const pose = useRef<QuadPose>({ speed: 0, graze: 0 });
  useWander(opts, ctx, root, pose);
  return (
    <group ref={root}>
      <Quadruped look={look} pose={pose} />
    </group>
  );
}

// ---------------------------------------------------------------- rabbits

function Rabbit({ home, seed, ctx }: { home: Pt; seed: number; ctx: Ctx }) {
  const t = useTerrain();
  const root = useRef<Group>(null);
  const st = useMemo(() => {
    const rng = mulberry32(seed);
    return { rng, x: home[0], z: home[1], heading: rng() * 6, hop: -1, from: home, to: home, next: rng() * 3 };
  }, [home, seed]);

  useFrame(({ camera }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    if (Math.hypot(camera.position.x - st.x, camera.position.z - st.z) > 160) return;
    const dp = Math.hypot(ctx.player.pos.x - st.x, ctx.player.pos.z - st.z);
    const scared = ctx.walking && dp < 7;
    if (st.hop < 0) {
      st.next -= dt * (scared ? 6 : 1);
      if (st.next <= 0) {
        let tx: number;
        let tz: number;
        if (scared) {
          tx = st.x + ((st.x - ctx.player.pos.x) / (dp || 1)) * 1.4;
          tz = st.z + ((st.z - ctx.player.pos.z) / (dp || 1)) * 1.4;
        } else {
          const a = st.rng() * Math.PI * 2;
          tx = st.x + Math.cos(a) * 0.7;
          tz = st.z + Math.sin(a) * 0.7;
          // Drift back toward home.
          if (Math.hypot(tx - home[0], tz - home[1]) > 7) [tx, tz] = [st.x + (home[0] - st.x) * 0.15, st.z + (home[1] - st.z) * 0.15];
        }
        if (t.isWater(tx, tz) || t.inClearing(tx, tz, 4)) [tx, tz] = [st.x, st.z];
        st.from = [st.x, st.z];
        st.to = [tx, tz];
        st.heading = Math.atan2(tx - st.x, tz - st.z);
        st.hop = 0;
        st.next = scared ? 0.05 : 0.6 + st.rng() * 2.5;
      }
    }
    let lift = 0;
    if (st.hop >= 0) {
      st.hop += dt / 0.32;
      const k = Math.min(1, st.hop);
      st.x = MathUtils.lerp(st.from[0], st.to[0], k);
      st.z = MathUtils.lerp(st.from[1], st.to[1], k);
      lift = Math.sin(k * Math.PI) * 0.3;
      if (st.hop >= 1) st.hop = -1;
    }
    g.position.set(st.x, t.height(st.x, st.z) + lift, st.z);
    g.rotation.y = st.heading;
  });

  const fur = <meshStandardMaterial color="#9C8E7E" flatShading />;
  return (
    <group ref={root}>
      <mesh position-y={0.18} scale={[0.17, 0.16, 0.24]} castShadow>
        <sphereGeometry args={[1, 7, 5]} />
        {fur}
      </mesh>
      <mesh position={[0, 0.3, 0.2]} scale={0.1}>
        <sphereGeometry args={[1, 7, 5]} />
        {fur}
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.04, 0.45, 0.18]} rotation-x={-0.2}>
          <boxGeometry args={[0.035, 0.2, 0.05]} />
          {fur}
        </mesh>
      ))}
      <mesh position={[0, 0.2, -0.24]} scale={0.06}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshStandardMaterial color="#F4F6F1" />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- all together

export function Wildlife({ player, walking, storm }: Ctx) {
  const t = useTerrain();
  const L = t.layout;
  // One mutable context object: frame loops read the latest values without re-mounting animals.
  const live = useRef<Ctx>({ player, walking, storm });
  live.current.player = player;
  live.current.walking = walking;
  live.current.storm = storm;

  const herds = useMemo(() => {
    // Deer graze the open meadow between the plaza and the forest/peaks.
    const ring = (r: number, from: number, to: number) =>
      Array.from({ length: 24 }, (_, i) => {
        const a = ((from + ((to - from) * i) / 23) * Math.PI) / 180;
        return [Math.cos(a) * r, Math.sin(a) * r] as Pt;
      });
    const deerHome = meadowSpot(t, [...ring(48, 200, 250), ...ring(60, 180, 270), ...ring(40, 90, 180)], 24);
    const barn = L.props.find((p) => p.kind === 'barn');
    const cowHome: Pt = barn ? meadowSpot(t, [[barn.x - 8, barn.z - 16], [barn.x + 2, barn.z - 18], [barn.x - 14, barn.z - 8]], 3) : [60, -20];
    const rabbitHomes = scatter(t, { count: 9, seed: 61, ok: (x, z) => !t.inClearing(x, z, 14) && t.distToPath(x, z) > 6 }).map((s) => [s.x, s.z] as Pt);
    return { deerHome, cowHome, rabbitHomes };
  }, [t, L]);
  debug.herds = herds;

  return (
    <group>
      <Butterflies ctx={live.current} />
      <Gulls terrain={t} />
      <FishSchool terrain={t} />
      {[STAG, DOE, DOE, DOE].map((look, i) => (
        <Wanderer
          key={`deer${i}`}
          look={look}
          ctx={live.current}
          opts={{ home: herds.deerHome, radius: 16, walk: 1.3, run: 9, flee: 14, clearance: 6, seed: 200 + i }}
        />
      ))}
      {[0, 1].map((i) => (
        <Wanderer
          key={`cow${i}`}
          look={ZEBU}
          ctx={live.current}
          opts={{ home: herds.cowHome, radius: 6, walk: 0.7, run: 0.7, flee: 0, clearance: 2, seed: 300 + i }}
        />
      ))}
      {herds.rabbitHomes.map((h, i) => (
        <Rabbit key={`rabbit${i}`} home={h} seed={400 + i} ctx={live.current} />
      ))}
    </group>
  );
}
