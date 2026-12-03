/**
 * Goals as landmarks: a stone path runs from the plaza to each landmark, and the paved
 * stretch is how far along the goal is (funded ÷ target). A lantern marks the frontier.
 * When a goal is fully funded its windows light up.
 */
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, ExtrudeGeometry, Group, InstancedMesh, MathUtils, MeshStandardMaterial, Object3D, Shape } from 'three';
import type { GoalSite, Pt } from './layout';
import { useTerrain } from './terrain';

const STEP = 1.9;
const PAVED = new Color('#CFC6B3');
const UNPAVED = new Color('#93A872');
const dummy = new Object3D();

function samplePath(path: Pt[]): { x: number; z: number; a: number }[] {
  const out: { x: number; z: number; a: number }[] = [];
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const len = Math.hypot(bx - ax, bz - az);
    const a = Math.atan2(bx - ax, bz - az);
    for (let d = i === 1 ? 0 : STEP / 2; d < len; d += STEP) {
      const f = d / len;
      out.push({ x: ax + (bx - ax) * f, z: az + (bz - az) * f, a });
    }
  }
  return out;
}

/** The paving: every stone is laid out; those past the progress point are sunk mossy markers. */
export function GoalPath({ site, fraction }: { site: GoalSite; fraction: number }) {
  const terrain = useTerrain();
  const mesh = useRef<InstancedMesh>(null);
  const lantern = useRef<Group>(null);
  const stones = useMemo(() => samplePath(site.path), [site.path]);
  const geo = useMemo(() => new BoxGeometry(1.8, 0.16, 1.2), []);
  const mat = useMemo(() => new MeshStandardMaterial({ flatShading: true, roughness: 0.9 }), []);
  const cur = useRef(-1);
  const shown = useRef(-1);

  useLayoutEffect(() => {
    shown.current = -1; // force a rebuild on mount
  }, [stones]);

  useFrame((_, dt) => {
    cur.current = cur.current < 0 ? fraction : MathUtils.damp(cur.current, fraction, 4, dt);
    const laid = Math.round(cur.current * stones.length);
    const m = mesh.current;
    if (m && laid !== shown.current) {
      stones.forEach((s, i) => {
        const paved = i < laid;
        const y = terrain.height(s.x, s.z);
        dummy.position.set(s.x, y + (paved ? 0.06 : -0.02), s.z);
        dummy.rotation.set(0, s.a + Math.sin(i * 12.9) * 0.12, 0);
        const k = paved ? 1 : 0.55;
        dummy.scale.set(k, 1, k);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        m.setColorAt(i, paved ? PAVED : UNPAVED);
      });
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      shown.current = laid;
    }
    const l = lantern.current;
    if (l) {
      const s = stones[Math.min(stones.length - 1, Math.max(0, laid))];
      l.position.set(s.x + 1.3, terrain.height(s.x + 1.3, s.z), s.z);
      l.visible = cur.current > 0.005 && cur.current < 0.999;
    }
  });

  return (
    <group>
      <instancedMesh ref={mesh} args={[geo, mat, stones.length]} receiveShadow frustumCulled={false} />
      {/* Frontier lantern: "you are here" on the road to this goal */}
      <group ref={lantern}>
        <mesh position-y={1.1} castShadow>
          <cylinderGeometry args={[0.07, 0.09, 2.2, 6]} />
          <meshStandardMaterial color="#5A4636" />
        </mesh>
        <mesh position-y={2.35}>
          <boxGeometry args={[0.38, 0.45, 0.38]} />
          <meshStandardMaterial color="#F0C873" emissive="#F0C873" emissiveIntensity={1.4} />
        </mesh>
      </group>
    </group>
  );
}

const CREAM = '#EFE3C8';
const TRIM = '#1E5A39';
const THATCH = '#A8814E';
const SLATE = '#5B6B78';

function Windows({ lit, spots }: { lit: boolean; spots: [number, number, number, number?][] }) {
  return (
    <>
      {spots.map(([x, y, z, ry = 0], i) => (
        <mesh key={i} position={[x, y, z]} rotation-y={ry}>
          <boxGeometry args={[1.1, 1.1, 0.12]} />
          <meshStandardMaterial
            color={lit ? '#F7DC8A' : '#3D4A52'}
            emissive={lit ? '#F0C873' : '#000000'}
            emissiveIntensity={lit ? 1.2 : 0}
          />
        </mesh>
      ))}
    </>
  );
}

/** Pitched roof: a triangular prism running along x (width w), base depth d, height h. */
function Roof({ w, d, h, color, y }: { w: number; d: number; h: number; color: string; y: number }) {
  const geo = useMemo(() => {
    const s = new Shape();
    s.moveTo(-d / 2, 0);
    s.lineTo(d / 2, 0);
    s.lineTo(0, h);
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
    g.translate(0, 0, -w / 2);
    g.rotateY(Math.PI / 2);
    return g;
  }, [w, d, h]);
  return (
    <mesh geometry={geo} position-y={y} castShadow>
      <meshStandardMaterial color={color} flatShading />
    </mesh>
  );
}

function House({ lit }: { lit: boolean }) {
  return (
    <group>
      <mesh position-y={2.5} castShadow receiveShadow>
        <boxGeometry args={[9, 5, 7]} />
        <meshStandardMaterial color={CREAM} flatShading />
      </mesh>
      <Roof w={10} d={8.6} h={3.6} color={THATCH} y={5} />
      <mesh position={[2.6, 7, -1.2]} castShadow>
        <boxGeometry args={[0.9, 3, 0.9]} />
        <meshStandardMaterial color="#8C7B6A" flatShading />
      </mesh>
      <mesh position={[0, 1.2, 3.55]}>
        <boxGeometry args={[1.4, 2.4, 0.15]} />
        <meshStandardMaterial color={TRIM} />
      </mesh>
      <Windows lit={lit} spots={[[-2.6, 2.8, 3.55], [2.6, 2.8, 3.55], [-4.55, 2.8, 0, Math.PI / 2], [4.55, 2.8, 0, Math.PI / 2]]} />
      {/* Garden fence */}
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} position={[-6.5 + i, 0.5, 6]} castShadow>
          <boxGeometry args={[0.15, 1, 0.15]} />
          <meshStandardMaterial color="#F4F6F1" />
        </mesh>
      ))}
    </group>
  );
}

function School({ lit }: { lit: boolean }) {
  return (
    <group>
      <mesh position-y={2.6} castShadow receiveShadow>
        <boxGeometry args={[15, 5.2, 7]} />
        <meshStandardMaterial color={CREAM} flatShading />
      </mesh>
      <mesh position-y={0.3}>
        <boxGeometry args={[15.3, 0.6, 7.3]} />
        <meshStandardMaterial color={TRIM} />
      </mesh>
      <Roof w={16} d={8.4} h={3} color={SLATE} y={5.2} />
      {/* Bell tower */}
      <mesh position-y={9.2} castShadow>
        <boxGeometry args={[2.2, 2.6, 2.2]} />
        <meshStandardMaterial color={CREAM} flatShading />
      </mesh>
      <mesh position-y={11.4} castShadow>
        <coneGeometry args={[1.8, 2, 4]} />
        <meshStandardMaterial color={SLATE} flatShading />
      </mesh>
      <mesh position-y={9.2}>
        <sphereGeometry args={[0.5, 8, 6]} />
        <meshStandardMaterial color="#D9A441" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 1.3, 3.55]}>
        <boxGeometry args={[1.8, 2.6, 0.15]} />
        <meshStandardMaterial color={TRIM} />
      </mesh>
      <Windows lit={lit} spots={[-5.5, -3, 3, 5.5].map((x) => [x, 3, 3.55] as [number, number, number])} />
      {/* Flagpole */}
      <mesh position={[9.5, 4, 3]}>
        <cylinderGeometry args={[0.07, 0.07, 8, 6]} />
        <meshStandardMaterial color="#C9C9C9" metalness={0.5} />
      </mesh>
      <mesh position={[10.4, 7.4, 3]}>
        <boxGeometry args={[1.7, 1.1, 0.05]} />
        <meshStandardMaterial color="#D9A441" />
      </mesh>
    </group>
  );
}

function Lighthouse({ lit }: { lit: boolean }) {
  const bands = [0, 1, 2, 3];
  return (
    <group>
      {/* Rocky base */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} position={[Math.cos(i) * 3.6, 0.4, Math.sin(i) * 3.6]} scale={[1.6, 1, 1.4]} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial color="#8F887C" flatShading />
        </mesh>
      ))}
      <mesh position-y={11} castShadow receiveShadow>
        <cylinderGeometry args={[2.2, 3.2, 22, 14]} />
        <meshStandardMaterial color="#F4F6F1" flatShading />
      </mesh>
      {bands.map((b) => (
        <mesh key={b} position-y={3 + b * 5}>
          <cylinderGeometry args={[3.08 - b * 0.23 - 0.01, 3.13 - b * 0.23, 1.6, 14]} />
          <meshStandardMaterial color={TRIM} flatShading />
        </mesh>
      ))}
      <mesh position-y={22.2}>
        <cylinderGeometry args={[3.2, 3.2, 0.4, 14]} />
        <meshStandardMaterial color="#3A3A3A" />
      </mesh>
      <mesh position-y={23.8}>
        <cylinderGeometry args={[1.7, 1.7, 2.8, 10]} />
        <meshStandardMaterial
          color={lit ? '#FFF1C2' : '#9FB4BC'}
          emissive={lit ? '#F0C873' : '#000000'}
          emissiveIntensity={lit ? 2 : 0}
          transparent
          opacity={0.85}
        />
      </mesh>
      <mesh position-y={26.2} castShadow>
        <coneGeometry args={[2.1, 2.2, 10]} />
        <meshStandardMaterial color={TRIM} flatShading />
      </mesh>
    </group>
  );
}

export function Landmark({ site, fraction }: { site: GoalSite; fraction: number }) {
  const lit = fraction >= 1;
  const [px, pz] = site.path[site.path.length - 1];
  // Face the end of the path.
  const face = Math.atan2(px - site.x, pz - site.z);
  return (
    <group rotation-y={face}>
      {site.goal.landmark === 'house' && <House lit={lit} />}
      {site.goal.landmark === 'school' && <School lit={lit} />}
      {site.goal.landmark === 'lighthouse' && <Lighthouse lit={lit} />}
    </group>
  );
}

/** Height of each landmark, for label placement. */
export const LANDMARK_HEIGHT: Record<GoalSite['goal']['landmark'], number> = { house: 9, school: 12.5, lighthouse: 27.5 };
/** Footprint radius, for collisions. */
export const LANDMARK_RADIUS: Record<GoalSite['goal']['landmark'], number> = { house: 5.2, school: 7.5, lighthouse: 3.4 };
