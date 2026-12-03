/** Scenery set-pieces that give each zone character. None of it is data. */
import { useMemo } from 'react';
import { ExtrudeGeometry, Shape } from 'three';
import type { Prop } from './layout';
import { useTerrain } from './terrain';

function Barn() {
  const roof = useMemo(() => {
    // Gambrel (barn) roof profile, extruded along x.
    const s = new Shape();
    s.moveTo(-5.4, 0);
    s.lineTo(-4.2, 2.6);
    s.lineTo(0, 4.4);
    s.lineTo(4.2, 2.6);
    s.lineTo(5.4, 0);
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: 13, bevelEnabled: false });
    g.translate(0, 0, -6.5);
    g.rotateY(Math.PI / 2);
    return g;
  }, []);
  const stacks: [number, number, number][] = [
    [-9, 6, 0], [-11.5, 3, 1], [-8.5, 9.5, 2], [-12, 8, 0.5], [-10, 0, 1.4], [-13.5, 5.4, 2.2],
  ];
  return (
    <group>
      <mesh position-y={3} castShadow receiveShadow>
        <boxGeometry args={[12, 6, 10]} />
        <meshStandardMaterial color="#8C5A3C" flatShading />
      </mesh>
      <mesh geometry={roof} position-y={6} castShadow>
        <meshStandardMaterial color="#5B6B78" flatShading />
      </mesh>
      {/* Big doors with white cross-bracing */}
      <mesh position={[-6.05, 2.4, 0]}>
        <boxGeometry args={[0.12, 4.8, 4.4]} />
        <meshStandardMaterial color="#6E4430" />
      </mesh>
      {[1, -1].map((d) => (
        <mesh key={d} position={[-6.13, 2.4, 0]} rotation-x={d * 0.83}>
          <boxGeometry args={[0.06, 6.2, 0.3]} />
          <meshStandardMaterial color="#F4F6F1" />
        </mesh>
      ))}
      {stacks.map(([x, z, r], i) => (
        <mesh key={i} position={[x, 0.8, z]} rotation={[Math.PI / 2, 0, r]} castShadow>
          <cylinderGeometry args={[0.9, 0.9, 1.5, 12]} />
          <meshStandardMaterial color="#D8B867" flatShading />
        </mesh>
      ))}
      {/* Water trough */}
      <mesh position={[-8, 0.45, -6]} castShadow>
        <boxGeometry args={[3, 0.9, 1.1]} />
        <meshStandardMaterial color="#7A5536" />
      </mesh>
    </group>
  );
}

function Scarecrow() {
  return (
    <group>
      <mesh position-y={1.4} castShadow>
        <cylinderGeometry args={[0.07, 0.08, 2.8, 5]} />
        <meshStandardMaterial color="#7A5536" />
      </mesh>
      <mesh position-y={2.1} castShadow>
        <boxGeometry args={[2.2, 0.12, 0.12]} />
        <meshStandardMaterial color="#7A5536" />
      </mesh>
      <mesh position-y={1.9} castShadow>
        <boxGeometry args={[0.7, 0.9, 0.4]} />
        <meshStandardMaterial color="#5B7FA3" flatShading />
      </mesh>
      <mesh position-y={2.6}>
        <sphereGeometry args={[0.28, 8, 6]} />
        <meshStandardMaterial color="#D8B867" flatShading />
      </mesh>
      <mesh position-y={2.95}>
        <coneGeometry args={[0.45, 0.45, 8]} />
        <meshStandardMaterial color="#A8814E" flatShading />
      </mesh>
    </group>
  );
}

function SpoilHeap() {
  return (
    <group>
      <mesh position-y={0.2} scale={[4, 2.6, 3.4]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1, 1]} />
        <meshStandardMaterial color="#7D7368" flatShading />
      </mesh>
      <mesh position={[3, 0.1, 2]} scale={[2, 1.3, 1.8]} castShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#6F665C" flatShading />
      </mesh>
    </group>
  );
}

/** A wooden pier from the beach out to sea, with a rowboat tied alongside. */
function Pier() {
  const planks = Array.from({ length: 16 }, (_, i) => i);
  return (
    // Local +x points out to sea.
    <group>
      <mesh position={[11, 0.55, 0]} castShadow receiveShadow>
        <boxGeometry args={[24, 0.18, 2.4]} />
        <meshStandardMaterial color="#9C7B55" flatShading />
      </mesh>
      {planks.map((i) => (
        <mesh key={i} position={[0 + i * 1.5, 0.66, 0]}>
          <boxGeometry args={[0.1, 0.04, 2.42]} />
          <meshStandardMaterial color="#7A5B3C" />
        </mesh>
      ))}
      {[2, 8, 14, 20].flatMap((x) =>
        [-1.1, 1.1].map((z) => (
          <mesh key={`${x}${z}`} position={[x, -0.6, z]}>
            <cylinderGeometry args={[0.14, 0.14, 2.6, 6]} />
            <meshStandardMaterial color="#6E5236" />
          </mesh>
        )),
      )}
      {/* Rowboat */}
      <group position={[17, -0.35, 3]} rotation-y={0.08}>
        <mesh scale={[3.2, 0.7, 1.15]} castShadow>
          <sphereGeometry args={[1, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2]} />
          <meshStandardMaterial color="#1E5A39" flatShading />
        </mesh>
        <mesh position-y={0.05} rotation-x={-Math.PI / 2} scale={[3.1, 1.08, 1]}>
          <circleGeometry args={[1, 16]} />
          <meshStandardMaterial color="#9C7B55" />
        </mesh>
        <mesh position-y={0.3}>
          <boxGeometry args={[0.5, 0.1, 2]} />
          <meshStandardMaterial color="#7A5B3C" />
        </mesh>
      </group>
    </group>
  );
}

/** Quarried stone: a few stacks of cut blocks. */
function Stones() {
  const blocks: [number, number, number, number][] = [
    [0, 0.45, 0, 0], [1.25, 0.45, 0.1, 0.1], [0.6, 1.35, 0.05, -0.05], [-1.3, 0.45, 0.4, 0.3], [-1.1, 1.35, 0.3, 0.2],
  ];
  return (
    <group>
      {blocks.map(([x, y, z, r], i) => (
        <mesh key={i} position={[x, y, z]} rotation-y={r} castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.9, 0.9]} />
          <meshStandardMaterial color={i % 2 ? '#B8AE9C' : '#A69C8A'} flatShading />
        </mesh>
      ))}
    </group>
  );
}

/** A tipper cart, bin tilted, a little rubble spilled in front. */
function Tipper() {
  return (
    <group>
      <mesh position-y={0.55} castShadow>
        <boxGeometry args={[1.5, 0.15, 2.4]} />
        <meshStandardMaterial color="#5A4636" />
      </mesh>
      <mesh position={[0, 1.15, -0.2]} rotation-x={-0.45} castShadow>
        <boxGeometry args={[1.5, 0.9, 2]} />
        <meshStandardMaterial color="#C38F35" flatShading metalness={0.2} />
      </mesh>
      {[-0.75, 0.75].flatMap((x) =>
        [-0.8, 0.8].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.35, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.35, 0.35, 0.15, 10]} />
            <meshStandardMaterial color="#3A3A3A" />
          </mesh>
        )),
      )}
      <mesh position={[0, 0.2, 1.9]} scale={[1.2, 0.4, 0.8]}>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#8C8172" flatShading />
      </mesh>
    </group>
  );
}

/** The foreman's site hut: timber walls, corrugated roof, a door facing the pits. */
function Hut() {
  return (
    <group>
      <mesh position-y={1.3} castShadow receiveShadow>
        <boxGeometry args={[4, 2.6, 3]} />
        <meshStandardMaterial color="#8A6A48" flatShading />
      </mesh>
      <mesh position-y={2.75} rotation-x={0.12} castShadow>
        <boxGeometry args={[4.6, 0.12, 3.6]} />
        <meshStandardMaterial color="#8F9AA3" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0, 1, 1.52]}>
        <boxGeometry args={[0.9, 2, 0.06]} />
        <meshStandardMaterial color="#5A4636" />
      </mesh>
      <mesh position={[1.3, 1.5, 1.52]}>
        <boxGeometry args={[0.8, 0.6, 0.06]} />
        <meshStandardMaterial color="#3D4A52" />
      </mesh>
      {/* Hard hats on a peg rail */}
      {[-1.2, -0.8].map((x) => (
        <mesh key={x} position={[x, 1.8, 1.6]}>
          <sphereGeometry args={[0.18, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#F4F6F1" />
        </mesh>
      ))}
    </group>
  );
}

function Boulders() {
  return (
    <group>
      <mesh position-y={0.4} scale={[1.5, 1.1, 1.3]} castShadow receiveShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#8F887C" flatShading />
      </mesh>
      <mesh position={[1.2, 0.2, 0.6]} scale={[0.8, 0.6, 0.7]} castShadow>
        <dodecahedronGeometry args={[1, 0]} />
        <meshStandardMaterial color="#7D776C" flatShading />
      </mesh>
    </group>
  );
}

function PropAt({ prop }: { prop: Prop }) {
  const terrain = useTerrain();
  const y = prop.kind === 'pier' ? 0 : terrain.height(prop.x, prop.z);
  // Pier angle is the outward direction; others face along their angle.
  const rot = prop.kind === 'pier' ? -prop.angle : prop.angle;
  return (
    <group position={[prop.x, y, prop.z]} rotation-y={rot}>
      {prop.kind === 'barn' && <Barn />}
      {prop.kind === 'scarecrow' && <Scarecrow />}
      {prop.kind === 'spoil' && <SpoilHeap />}
      {prop.kind === 'pier' && <Pier />}
      {prop.kind === 'stones' && <Stones />}
      {prop.kind === 'tipper' && <Tipper />}
      {prop.kind === 'hut' && <Hut />}
      {prop.kind === 'boulders' && <Boulders />}
    </group>
  );
}

export function Decor() {
  const { props } = useTerrain().layout;
  return (
    <group>
      {props.map((p, i) => (
        <PropAt key={i} prop={p} />
      ))}
    </group>
  );
}
