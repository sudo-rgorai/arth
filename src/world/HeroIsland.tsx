/**
 * The brand's hero: the Devanagari अ (Rozha One) extruded into a floating island above a
 * giant gold coin — the logo, made walk-around-able. Uses the no-trees variant of the logo,
 * because on this island a tree always means a mutual fund. Scenery, not data.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  ConeGeometry,
  ExtrudeGeometry,
  Group,
  MeshStandardMaterial,
  ShapePath,
  type Shape,
} from 'three';
import glyph from './glyph-a.json';

const UNITS_PER_METRE = 13;

function glyphShapes(): Shape[] {
  const sp = new ShapePath();
  const s = 1 / UNITS_PER_METRE;
  // Font coordinates have y pointing down; flip so the letter stands upright in XY.
  for (const c of glyph.commands as { t: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }[]) {
    const x = (c.x ?? 0) * s;
    const y = -(c.y ?? 0) * s;
    if (c.t === 'M') sp.moveTo(x, y);
    else if (c.t === 'L') sp.lineTo(x, y);
    else if (c.t === 'Q') sp.quadraticCurveTo(c.x1! * s, -c.y1! * s, x, y);
    else if (c.t === 'C') sp.bezierCurveTo(c.x1! * s, -c.y1! * s, c.x2! * s, -c.y2! * s, x, y);
  }
  return sp.toShapes();
}

export function HeroIsland({ x, y, z, faceX, faceZ }: { x: number; y: number; z: number; faceX: number; faceZ: number }) {
  const bob = useRef<Group>(null);
  const parts = useMemo(() => {
    const shapes = glyphShapes();
    // Extrusions run along +z; the group below rotates them so +z becomes up.
    const grass = new ExtrudeGeometry(shapes, { depth: 0.9, bevelEnabled: false, curveSegments: 8 });
    const lip = new ExtrudeGeometry(shapes, { depth: 0.8, bevelEnabled: true, bevelSize: 0.35, bevelThickness: 0.3, bevelSegments: 1, curveSegments: 8 });
    const soil = new ExtrudeGeometry(shapes, { depth: 6, bevelEnabled: false, curveSegments: 8 });
    const rocks = [
      [0, 0, 16, 7],
      [-12, 6, 10, 4.5],
      [10, -8, 12, 5],
      [16, 10, 8, 3.5],
      [-6, -14, 9, 4],
    ].map(([rx, rz, h, r]) => {
      const g = new ConeGeometry(r, h, 7, 2);
      g.rotateX(Math.PI);
      g.translate(rx, -6 - h / 2, rz);
      return g;
    });
    return {
      grass,
      lip,
      soil,
      rocks,
      mats: {
        grassTop: new MeshStandardMaterial({ color: '#6FA36A', flatShading: true }),
        lip: new MeshStandardMaterial({ color: '#3E7A45', flatShading: true }),
        soil: new MeshStandardMaterial({ color: '#7A5536', flatShading: true, roughness: 1 }),
        rock: new MeshStandardMaterial({ color: '#6A4A30', flatShading: true, roughness: 1 }),
        gold: new MeshStandardMaterial({ color: '#D9A441', metalness: 0.6, roughness: 0.3 }),
        goldDark: new MeshStandardMaterial({ color: '#A87A2A', metalness: 0.6, roughness: 0.35 }),
        goldMid: new MeshStandardMaterial({ color: '#C38F35', metalness: 0.6, roughness: 0.35 }),
      },
    };
  }, []);

  useFrame(({ clock }) => {
    if (bob.current) bob.current.position.y = Math.sin(clock.elapsedTime * 0.35) * 1.4;
  });

  const m = parts.mats;
  // Turn so the letter reads upright for someone standing at (faceX, faceZ), tilted toward them.
  const yaw = Math.atan2(faceX - x, faceZ - z);
  return (
    <group position={[x, y, z]} rotation={[0, yaw, 0]}>
      <group rotation-x={0.32}>
        <group ref={bob}>
          {/* Letter slabs: extrusions lie in XY; rotate so the extrusion axis points up. */}
          <group rotation-x={-Math.PI / 2}>
            <mesh geometry={parts.grass} material={[m.grassTop, m.lip]} position-z={0} castShadow receiveShadow />
            <mesh geometry={parts.lip} material={m.lip} position-z={-1.1} castShadow />
            <mesh geometry={parts.soil} material={m.soil} position-z={-7} castShadow />
          </group>
          {parts.rocks.map((g, i) => (
            <mesh key={i} geometry={g} material={m.rock} castShadow />
          ))}
          {/* The coin */}
          <group position-y={-30}>
            <mesh material={m.gold} castShadow receiveShadow>
              <cylinderGeometry args={[34, 34, 3.2, 64]} />
            </mesh>
            <mesh material={m.goldDark} position-y={1.62} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[31.5, 34, 64]} />
            </mesh>
            <mesh material={m.goldMid} position-y={1.63} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[25, 26.2, 64]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}
