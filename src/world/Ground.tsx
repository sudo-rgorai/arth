import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { BufferAttribute, Color, MeshStandardMaterial, PlaneGeometry, Vector3 } from 'three';
import { fbm, SEA_LEVEL, smoothstep, useTerrain } from './terrain';

const GRASS_LUSH = new Color('#5F9A58');
const GRASS = new Color('#6FA36A');
const GRASS_DRY = new Color('#A2B26C');
const ROCK = new Color('#8C8578');
const DIRT = new Color('#A88A5E');
const TRAIL = new Color('#A9B77C');
const PLAZA_STONE = new Color('#BDB4A2');
const SAND = new Color('#DCCDA3');
const WET_SAND = new Color('#BFAF86');
const SEABED = new Color('#7FAFA2');
const GRAVEL = new Color('#A99D8A');
const GRAVEL_DARK = new Color('#8C8172');

export const MAX_HOLES = 8;

export interface Hole {
  x: number;
  z: number;
  /** 0 = closed (loan not started, or paid off). */
  r: number;
}

type HoleUniforms = { uHoles: { value: Vector3[] } };

/** Patch a material's shaders to discard fragments inside open pits. */
function addHoles(shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }, u: HoleUniforms) {
  shader.uniforms.uHoles = u.uHoles;
  shader.vertexShader = 'varying vec3 vArthWorld;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>',
    '#include <begin_vertex>\n  vArthWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
  );
  shader.fragmentShader =
    `uniform vec3 uHoles[${MAX_HOLES}];\nvarying vec3 vArthWorld;\n` +
    shader.fragmentShader.replace(
      'void main() {',
      `void main() {
  for (int i = 0; i < ${MAX_HOLES}; i++) {
    if (uHoles[i].z > 0.0 && distance(vArthWorld.xz, uHoles[i].xy) < uHoles[i].z) discard;
  }`,
    );
}

function useHoleUniforms(holes: { current: Hole[] }): HoleUniforms {
  const uniforms = useMemo<HoleUniforms>(() => ({ uHoles: { value: Array.from({ length: MAX_HOLES }, () => new Vector3()) } }), []);
  useFrame(() => {
    const u = uniforms.uHoles.value;
    for (let i = 0; i < MAX_HOLES; i++) {
      const h = holes.current[i];
      if (h) u[i].set(h.x, h.z, h.r);
      else u[i].set(0, 0, 0);
    }
  });
  return uniforms;
}

/** Terrain material with pit holes cut out. */
function useHoledMaterial(u: HoleUniforms) {
  return useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true });
    m.onBeforeCompile = (shader) => addHoles(shader, u);
    return m;
  }, [u]);
}

export function Ground({ holes }: { holes: { current: Hole[] } }) {
  const terrain = useTerrain();
  const holeUniforms = useHoleUniforms(holes);
  const material = useHoledMaterial(holeUniforms);
  const geometry = useMemo(() => {
    const { size, segments, layout } = terrain;
    const g = new PlaneGeometry(size, size, segments, segments);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const n = segments + 1;
    // PlaneGeometry rows run from -z to +z after rotation, matching the grid's j order.
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.setY(j * n + i, terrain.vertex(i, j));
    g.computeVertexNormals();
    const normals = g.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const c = new Color();
    const { plaza } = layout;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const h = pos.getY(k);
      const inland = terrain.inland(x, z);
      const steep = 1 - normals.getY(k);
      if (h < SEA_LEVEL - 0.2) c.copy(SEABED);
      else if (h < SEA_LEVEL + 0.25) c.copy(WET_SAND);
      else if (inland < 12) c.copy(SAND);
      else {
        // Grass: lusher in hollows, drier on hilltops, mottled by noise; rock on steep slopes.
        c.copy(GRASS_LUSH).lerp(GRASS_DRY, smoothstep(0.5, 7, h));
        c.lerp(GRASS, 0.4 * fbm(x * 0.09 + 9, z * 0.09 + 9, 2));
        if (steep > 0.1) c.lerp(ROCK, smoothstep(0.1, 0.28, steep));
        const pd = terrain.distToPath(x, z);
        if (pd < 3) c.lerp(DIRT, smoothstep(3, 1.6, pd) * (0.85 + 0.15 * fbm(x, z, 1)));
        const gd = terrain.distToGoalPath(x, z);
        if (gd < 2.4) c.lerp(TRAIL, smoothstep(2.4, 1, gd) * 0.7);
        // Quarry apron: worked gravel fading out into the grass.
        const qn = terrain.quarryness(x, z);
        if (qn > 0) c.lerp(GRAVEL.clone().lerp(GRAVEL_DARK, fbm(x * 0.3 + 7, z * 0.3 + 7, 2)), qn * (0.75 + 0.25 * fbm(x * 0.15, z * 0.15, 2)));
        const pl = Math.hypot(x - plaza.x, z - plaza.z);
        if (pl < plaza.r) c.lerp(PLAZA_STONE, smoothstep(plaza.r, plaza.r - 1.2, pl));
      }
      colors.set([c.r, c.g, c.b], k * 3);
    }
    g.setAttribute('color', new BufferAttribute(colors, 3));
    return g;
  }, [terrain]);

  return (
    <group>
      <mesh geometry={geometry} material={material} receiveShadow />
      <Sea holes={holeUniforms} />
    </group>
  );
}

/**
 * Low-poly sea: a big plane whose vertices bob in the vertex shader. Pits are cut out of it
 * too, otherwise a pit dug below sea level would look flooded (and water means savings).
 */
function Sea({ holes }: { holes: HoleUniforms }) {
  const { material, uniforms } = useMemo(() => {
    const uniforms = { uTime: { value: 0 } };
    const m = new MeshStandardMaterial({
      color: '#4E9CB7',
      roughness: 0.25,
      metalness: 0.08,
      flatShading: true,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        transformed.z += sin(position.x * 0.07 + uTime * 0.9) * 0.28
                       + cos(position.y * 0.09 + uTime * 0.7) * 0.22
                       + sin((position.x + position.y) * 0.19 + uTime * 1.6) * 0.08;`,
      );
      addHoles(shader, holes);
    };
    return { material: m, uniforms };
  }, [holes]);
  useFrame(({ clock }) => {
    uniforms.uTime.value = clock.elapsedTime;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={SEA_LEVEL} material={material}>
      <planeGeometry args={[1400, 1400, 220, 220]} />
    </mesh>
  );
}
