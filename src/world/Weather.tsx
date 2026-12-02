/** Weather = market mood. Storms roll in during months when the broad market fell sharply. */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  MeshStandardMaterial,
  LineBasicMaterial,
  ShaderMaterial,
  Vector3,
} from 'three';
import { mulberry32 } from '../data/random';
import { ease } from './mapping';

const CLEAR_TOP = new Color('#5FA8D8');
const CLEAR_HORIZON = new Color('#CFE6EF');
const STORM_TOP = new Color('#3C454D');
const STORM_HORIZON = new Color('#6B7680');
const CLOUD_WHITE = new Color('#FFFFFF');
const CLOUD_DARK = new Color('#646D75');

/** 0 = fine weather, 1 = full storm. */
export function stormFor(marketReturn: number): number {
  return Math.min(1, Math.max(0, (-marketReturn - 0.02) / 0.04));
}

interface Props {
  storm: number;
  /** World point the sun's shadow frustum should centre on (player or overview target). */
  focus: { current: Vector3 };
  /** Half-size of the shadow frustum: tight while walking, wide in overview. */
  shadowExtent: number;
  /** Fog near/far: closer while walking, farther in overview so the whole island shows. */
  fogRange: [number, number];
}

export function Weather({ storm, focus, shadowExtent, fogRange }: Props) {
  const { scene } = useThree();
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const current = useRef(storm);
  const flash = useRef(0);

  const { skyMat, fog } = useMemo(() => {
    const skyMat = new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: CLEAR_TOP.clone() }, horizon: { value: CLEAR_HORIZON.clone() } },
      vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; varying vec3 vDir;
        void main() { float t = smoothstep(-0.05, 0.55, vDir.y); gl_FragColor = vec4(mix(horizon, top, t), 1.0); }`,
    });
    const fog = new Fog(CLEAR_HORIZON.clone(), 140, 520);
    return { skyMat, fog };
  }, []);

  // Attach fog/background as an effect (not in useMemo): memos can run twice in dev.
  useEffect(() => {
    scene.fog = fog;
    scene.background = CLEAR_HORIZON.clone();
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useFrame(({ camera }, dt) => {
    const s = (current.current += (storm - current.current) * ease(2.5, dt));
    skyMat.uniforms.top.value.copy(CLEAR_TOP).lerp(STORM_TOP, s);
    skyMat.uniforms.horizon.value.copy(CLEAR_HORIZON).lerp(STORM_HORIZON, s);
    fog.color.copy(skyMat.uniforms.horizon.value);
    fog.near = fogRange[0];
    fog.far = fogRange[1];
    // Occasional lightning in a proper storm.
    if (s > 0.6 && Math.random() < dt * 0.35) flash.current = 1;
    flash.current = Math.max(0, flash.current - dt * 5);
    const l = sun.current;
    if (l) {
      l.intensity = 2.6 - 1.7 * s + flash.current * 3;
      const f = focus.current;
      l.position.set(f.x + 70, f.y + 110, f.z + 45);
      l.target.position.copy(f);
      l.target.updateMatrixWorld();
      const cam = l.shadow.camera;
      if (cam.right !== shadowExtent) {
        cam.left = cam.bottom = -shadowExtent;
        cam.right = cam.top = shadowExtent;
        cam.updateProjectionMatrix();
      }
    }
    if (hemi.current) hemi.current.intensity = 1.05 - 0.45 * s + flash.current;
    sky.current?.position.copy(camera.position);
  });

  const sky = useRef<Group>(null);

  return (
    <>
      <group ref={sky}>
        <mesh material={skyMat} renderOrder={-1}>
          <sphereGeometry args={[1800, 32, 16]} />
        </mesh>
      </group>
      <hemisphereLight ref={hemi} args={['#DDEEFF', '#5B7A4A', 1]} />
      <directionalLight
        ref={sun}
        intensity={2.6}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={420}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <Clouds storm={current} />
      <Rain storm={current} />
    </>
  );
}

const CLOUD_COUNT = 30;

function Clouds({ storm }: { storm: { current: number } }) {
  const group = useRef<Group>(null);
  const mat = useMemo(
    () => new MeshStandardMaterial({ color: '#fff', flatShading: true, transparent: true, opacity: 0.92, roughness: 1 }),
    [],
  );
  const clouds = useMemo(() => {
    const rng = mulberry32(5);
    // A ring of clouds over the sea, so they frame the island without hiding it from above.
    return Array.from({ length: CLOUD_COUNT }, (_, i) => {
      const a = (i / CLOUD_COUNT) * Math.PI * 2 + rng() * 0.25;
      const r = 240 + rng() * 120;
      return {
      x: Math.cos(a) * r,
      y: 48 + rng() * 30,
      z: Math.sin(a) * r,
      s: 3 + rng() * 3.5,
      puffs: Array.from({ length: 3 + Math.floor(rng() * 3) }, (_, i) => ({
        x: (i - 1.5) * 1.7 + (rng() - 0.5),
        y: (rng() - 0.5) * 0.6,
        z: (rng() - 0.5) * 1.4,
        s: 0.9 + rng() * 0.8,
      })),
      };
    });
  }, []);

  useFrame((_, dt) => {
    mat.color.copy(CLOUD_WHITE).lerp(CLOUD_DARK, storm.current);
    if (group.current) group.current.rotation.y += dt * (0.004 + storm.current * 0.02);
  });

  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <group key={i} position={[c.x, c.y, c.z]} scale={c.s}>
          {c.puffs.map((p, j) => (
            <mesh key={j} material={mat} position={[p.x, p.y, p.z]} scale={[p.s * 1.5, p.s, p.s * 1.2]}>
              <icosahedronGeometry args={[1, 0]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

const DROPS = 3000;
const RAIN_BOX = 70;
const RAIN_HEIGHT = 30;
const STREAK = 0.7;

/** Rain streaks in a box that follows the camera, so it's always falling where you look. */
function Rain({ storm }: { storm: { current: number } }) {
  const group = useRef<Group>(null);
  const { geometry, material } = useMemo(() => {
    const g = new BufferGeometry();
    const p = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) {
      const x = (Math.random() - 0.5) * RAIN_BOX;
      const y = Math.random() * RAIN_HEIGHT;
      const z = (Math.random() - 0.5) * RAIN_BOX;
      p.set([x, y, z, x + 0.08, y + STREAK, z], i * 6);
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    const m = new LineBasicMaterial({ color: '#D5E6F2', transparent: true, opacity: 0, depthWrite: false });
    return { geometry: g, material: m };
  }, []);

  useFrame(({ camera }, dt) => {
    const s = storm.current;
    material.opacity = Math.max(0, s - 0.1) * 0.7;
    if (group.current) {
      group.current.visible = s > 0.1;
      group.current.position.set(camera.position.x, Math.max(0, camera.position.y - RAIN_HEIGHT * 0.6), camera.position.z);
    }
    if (s < 0.1) return;
    const pos = geometry.attributes.position as BufferAttribute;
    const arr = pos.array as Float32Array;
    const fall = dt * 32;
    for (let i = 0; i < DROPS; i++) {
      const o = i * 6;
      let y = arr[o + 1] - fall;
      if (y < 0) y += RAIN_HEIGHT;
      arr[o + 1] = y;
      arr[o + 4] = y + STREAK;
    }
    pos.needsUpdate = true;
  });

  return (
    <group ref={group}>
      <lineSegments geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}
