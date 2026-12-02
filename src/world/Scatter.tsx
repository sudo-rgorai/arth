/**
 * Ambient scenery. None of it is data: it stays out of holding clearings and paths, never
 * uses the red/green return colours, and is never clickable. There are deliberately no
 * scenery *trees* — on this island a tree always means a mutual fund.
 *
 * Instances are bucketed into chunks so the GPU can skip what's off-screen, and the small
 * stuff (grass, ferns) is only drawn near the camera.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import {
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Euler,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  OctahedronGeometry,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PEAK_ARC } from './layout';
import { mulberry32 } from '../data/random';
import { SEA_LEVEL, type Terrain, useTerrain } from './terrain';

interface Spot {
  x: number;
  z: number;
  y: number;
}

interface ScatterOpts {
  count: number;
  seed: number;
  where?: 'land' | 'beach';
  /** Sample inside this circle instead of the whole island. */
  within?: { x: number; z: number; r: number };
  ok?: (x: number, z: number) => boolean;
}

export function scatter(t: Terrain, { count, seed, where = 'land', within, ok }: ScatterOpts): Spot[] {
  const rng = mulberry32(seed);
  const out: Spot[] = [];
  const R = t.layout.radius;
  let guard = 0;
  while (out.length < count && guard++ < count * 25) {
    const a = rng() * Math.PI * 2;
    const rr = Math.sqrt(rng());
    const x = within ? within.x + Math.cos(a) * rr * within.r : Math.cos(a) * rr * R;
    const z = within ? within.z + Math.sin(a) * rr * within.r : Math.sin(a) * rr * R;
    const y = t.height(x, z);
    const inland = t.inland(x, z);
    if (y < SEA_LEVEL + 0.3) continue;
    if (where === 'land' && inland < 14) continue;
    if (where === 'beach' && (inland > 11 || inland < 3)) continue;
    if (t.inClearing(x, z, 2) || t.distToPath(x, z) < 3.2 || t.distToGoalPath(x, z) < 2.8) continue;
    if (ok && !ok(x, z)) continue;
    out.push({ x, z, y });
  }
  return out;
}

const CHUNK = 60;

interface LayerProps {
  geometry: BufferGeometry;
  spots: Spot[];
  palette: string[];
  scale: (rng: () => number) => [number, number, number];
  seed: number;
  yOffset?: number;
  /** Lie the geometry on its side (logs). */
  lie?: boolean;
  castShadow?: boolean;
  /** Hide chunks farther than this from the camera. */
  cull?: number;
  emissive?: string;
}

function Layer({ geometry, spots, palette, scale, seed, yOffset = 0, lie, castShadow, cull, emissive }: LayerProps) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        flatShading: true,
        roughness: 0.9,
        emissive: emissive ?? '#000000',
        emissiveIntensity: emissive ? 0.35 : 0,
      }),
    [emissive],
  );

  const chunks = useMemo(() => {
    const map = new Map<string, Spot[]>();
    for (const s of spots) {
      const key = `${Math.floor(s.x / CHUNK)},${Math.floor(s.z / CHUNK)}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    const rng = mulberry32(seed);
    const colors = palette.map((p) => new Color(p));
    const m = new Matrix4();
    const q = new Quaternion();
    const e = new Euler();
    const c = new Color();
    const pos = new Vector3();
    const scl = new Vector3();
    return [...map.entries()].map(([key, list]) => {
      const mesh = new InstancedMesh(geometry, material, list.length);
      list.forEach((s, i) => {
        const [sx, sy, sz] = scale(rng);
        if (lie) e.set(Math.PI / 2, rng() * Math.PI * 2, 0, 'YXZ');
        else e.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25, 'XYZ');
        q.setFromEuler(e);
        m.compose(pos.set(s.x, s.y + yOffset * (lie ? sx : sy), s.z), q, scl.set(sx, sy, sz));
        mesh.setMatrixAt(i, m);
        c.copy(colors[Math.floor(rng() * colors.length)]).offsetHSL(0, 0, (rng() - 0.5) * 0.06);
        mesh.setColorAt(i, c);
      });
      mesh.castShadow = !!castShadow;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      const [cx, cz] = key.split(',').map((v) => (Number(v) + 0.5) * CHUNK);
      return { key, mesh, cx, cz };
    });
  }, [geometry, material, spots, palette, scale, seed, yOffset, lie, castShadow]);

  useFrame(({ camera }) => {
    if (!cull) return;
    for (const ch of chunks) {
      ch.mesh.visible = Math.hypot(camera.position.x - ch.cx, camera.position.z - ch.cz) < cull + CHUNK * 0.7;
    }
  });

  return (
    <group>
      {chunks.map((ch) => (
        <primitive key={ch.key} object={ch.mesh} />
      ))}
    </group>
  );
}

function grassGeometry(): BufferGeometry {
  return mergeGeometries(
    [0, 1, 2, 3].map((i) =>
      new ConeGeometry(0.07, 0.75 - i * 0.08, 3)
        .rotateZ((i - 1.5) * 0.25)
        .rotateY(i * 1.9)
        .translate((i - 1.5) * 0.08, 0.35, (i % 2) * 0.08),
    ),
  );
}

function fernGeometry(): BufferGeometry {
  // A fan of flattened fronds.
  return mergeGeometries(
    [0, 1, 2, 3, 4].map((i) =>
      new ConeGeometry(0.16, 0.9, 3).scale(1, 1, 0.25).translate(0, 0.45, 0).rotateX(0.7).rotateY((i / 5) * Math.PI * 2),
    ),
  );
}

function mushroomGeometry(): BufferGeometry {
  return mergeGeometries([
    new CylinderGeometry(0.05, 0.06, 0.22, 5).translate(0, 0.11, 0),
    new SphereGeometry(0.14, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1).translate(0, 0.21, 0),
  ]);
}

const s3 = (lo: number, hi: number, squash = 1) => (r: () => number): [number, number, number] => {
  const s = lo + r() * (hi - lo);
  return [s, s * squash, s];
};
const rockScale = (r: () => number): [number, number, number] => {
  const s = 0.3 + r() ** 2 * 2.2;
  return [s * (0.8 + r() * 0.6), s * (0.5 + r() * 0.5), s * (0.8 + r() * 0.6)];
};
const logScale = (r: () => number): [number, number, number] => {
  const s = 0.8 + r() * 0.6;
  return [s, s * (2 + r() * 3), s];
};
const driftScale = (r: () => number): [number, number, number] => {
  const s = 0.4 + r() * 0.4;
  return [s, s * (3 + r() * 4), s];
};

const P = {
  grass: ['#5C9452', '#6EA55F', '#7FB067', '#58894B'],
  flowers: ['#F4F1E8', '#E9D8F0', '#F3E6A0', '#CFE3F5'],
  alpine: ['#FFFFFF', '#CFE0F7', '#E6E0F5'],
  rocks: ['#8F887C', '#9C968A', '#7D776C'],
  scree: ['#A39D92', '#8B857A', '#B2ACA0'],
  bushes: ['#3F7A45', '#4B8A4F', '#376B3E'],
  ferns: ['#4F8F45', '#5DA052', '#447C3C'],
  mushrooms: ['#EFE6D2', '#C9A27A', '#B98A5E'],
  wood: ['#8A6A48', '#7A5B3C', '#9C7B55'],
  drift: ['#C7B79A', '#B5A285', '#D2C4A8'],
  crystals: ['#9C7FD1', '#7FB3D1', '#B49BE0'],
};

const scales = {
  grass: s3(0.8, 1.7),
  flower: s3(0.7, 1.3),
  alpine: s3(0.6, 1.1),
  scree: s3(0.15, 0.7, 0.6),
  bush: s3(0.6, 1.6, 0.7),
  fern: s3(0.8, 1.6),
  mushroom: s3(0.7, 1.6),
  crystal: s3(0.5, 1.4),
};

export function Scatter() {
  const t = useTerrain();
  const data = useMemo(() => {
    const L = t.layout;
    const eq = L.zones.equity;
    const forest = L.zones.mutual_fund;
    const mine = L.zones.gold;
    const inPeaks = (x: number, z: number) => {
      const a = (Math.atan2(z, x) * 180) / Math.PI;
      const d = Math.hypot(x, z);
      return a > PEAK_ARC.from - 6 && a < PEAK_ARC.to + 6 && d > PEAK_ARC.inner - 22 && d < PEAK_ARC.outer + 26;
    };
    const inForest = (x: number, z: number) => Math.hypot(x - forest.x, z - forest.z) < forest.r + 6;
    const peaks = { x: eq.x, z: eq.z, r: 95 };
    const woods = { x: forest.x, z: forest.z, r: forest.r + 6 };
    // Worked quarry ground: no grass, flowers or bushes; rubble instead.
    const worked = (x: number, z: number) => t.quarryness(x, z) > 0.35;
    const q = L.zones.debts;
    return {
      grass: scatter(t, { count: 26000, seed: 11, ok: (x, z) => !worked(x, z) }),
      flowers: scatter(t, { count: 5000, seed: 12, ok: (x, z) => Math.sin(x * 0.05) + Math.cos(z * 0.06) > 0.5 && !inPeaks(x, z) && !worked(x, z) }),
      rocks: scatter(t, { count: 650, seed: 13 }),
      bushes: scatter(t, { count: 950, seed: 14, ok: (x, z) => !inForest(x, z) && !worked(x, z) && Math.sin(x * 0.035 + 1) * Math.cos(z * 0.04) > -0.15 }),
      rubble: scatter(t, { count: 320, seed: 22, within: { x: q.x, z: q.z, r: q.r + 8 }, ok: (x, z) => t.quarryness(x, z) > 0.2 }),
      scree: scatter(t, { count: 1100, seed: 15, within: peaks, ok: inPeaks }),
      alpine: scatter(t, { count: 1400, seed: 16, within: peaks, ok: inPeaks }),
      ferns: scatter(t, { count: 2200, seed: 17, within: woods }),
      mushrooms: scatter(t, { count: 380, seed: 18, within: woods }),
      logs: scatter(t, { count: 34, seed: 19, within: woods }),
      driftwood: scatter(t, { count: 90, seed: 20, where: 'beach' }),
      crystals: scatter(t, { count: 70, seed: 21, within: { x: mine.x, z: mine.z, r: 34 } }),
      geos: {
        grass: grassGeometry(),
        flower: new IcosahedronGeometry(0.13, 0),
        rock: new DodecahedronGeometry(1, 0),
        bush: new IcosahedronGeometry(1, 1),
        fern: fernGeometry(),
        mushroom: mushroomGeometry(),
        log: new CylinderGeometry(0.28, 0.32, 1, 7),
        crystal: new OctahedronGeometry(0.5, 0).scale(0.6, 1.6, 0.6),
      },
    };
  }, [t]);
  const g = data.geos;

  return (
    <group>
      <Layer geometry={g.grass} spots={data.grass} palette={P.grass} scale={scales.grass} seed={31} cull={170} />
      <Layer geometry={g.flower} spots={data.flowers} palette={P.flowers} scale={scales.flower} yOffset={0.35} seed={32} cull={260} />
      <Layer geometry={g.flower} spots={data.alpine} palette={P.alpine} scale={scales.alpine} yOffset={0.25} seed={33} cull={260} />
      <Layer geometry={g.rock} spots={data.rocks} palette={P.rocks} scale={rockScale} yOffset={0.2} seed={34} castShadow />
      <Layer geometry={g.rock} spots={data.scree} palette={P.scree} scale={scales.scree} yOffset={0.1} seed={35} cull={260} />
      <Layer geometry={g.bush} spots={data.bushes} palette={P.bushes} scale={scales.bush} yOffset={0.5} seed={36} castShadow />
      <Layer geometry={g.fern} spots={data.ferns} palette={P.ferns} scale={scales.fern} seed={37} cull={170} />
      <Layer geometry={g.mushroom} spots={data.mushrooms} palette={P.mushrooms} scale={scales.mushroom} seed={38} cull={120} />
      <Layer geometry={g.log} spots={data.logs} palette={P.wood} scale={logScale} yOffset={0.25} lie seed={39} castShadow />
      <Layer geometry={g.log} spots={data.driftwood} palette={P.drift} scale={driftScale} yOffset={0.12} lie seed={40} />
      <Layer geometry={g.rock} spots={data.rubble} palette={P.scree} scale={scales.scree} yOffset={0.1} seed={42} cull={260} />
      <Layer geometry={g.crystal} spots={data.crystals} palette={P.crystals} scale={scales.crystal} yOffset={0.4} seed={41} castShadow emissive="#6B4FA8" />
    </group>
  );
}
