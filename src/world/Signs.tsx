/** Wayfinding: a signpost hub on the plaza, a sign at each zone's entrance, titles in overview. */
import fontUrl from '@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff?url';
import { Billboard, Text } from '@react-three/drei';
import { useTerrain } from './terrain';

export { fontUrl };

const WOOD = '#8A6A48';
const BOARD = '#C9A878';
const INK = '#13261B';

export function Board({ label, width = 5.6 }: { label: string; width?: number }) {
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[width, 0.9, 0.14]} />
        <meshStandardMaterial color={BOARD} flatShading />
      </mesh>
      {[0.08, -0.08].map((z) => (
        <Text
          key={z}
          font={fontUrl}
          fontSize={0.46}
          color={INK}
          anchorX="center"
          anchorY="middle"
          position={[0, 0, z]}
          rotation-y={z > 0 ? 0 : Math.PI}
        >
          {label}
        </Text>
      ))}
    </group>
  );
}

/** Central signpost: one arrow-board per destination, pointing the way. */
function Hub() {
  const terrain = useTerrain();
  const { plaza, zones, goals, paths } = terrain.layout;
  const targets = [
    ...Object.values(zones).map((z) => ({ name: z.name, x: z.entrance[0], z: z.entrance[1] })),
    ...goals.map((g) => ({ name: g.goal.name, x: g.x, z: g.z })),
  ];
  const pointTo = targets.map((t) => Math.atan2(t.z - plaza.z, t.x - plaza.x));
  // Gaps in the stone ring follow the actual first stretch of each path.
  const exits = [...paths.map((p) => p.points), ...goals.map((g) => g.path)]
    .filter((pts) => Math.hypot(pts[0][0] - plaza.x, pts[0][1] - plaza.z) < plaza.r + 2)
    .map((pts) => Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]));
  return (
    <group position={[plaza.x, terrain.height(plaza.x, plaza.z), plaza.z]}>
      <mesh position-y={4} castShadow>
        <cylinderGeometry args={[0.18, 0.24, 8.4, 8]} />
        <meshStandardMaterial color={WOOD} flatShading />
      </mesh>
      {targets.map((t, i) => (
        // Board's long axis (local x) points toward the destination.
        <group key={t.name} position-y={7.6 - i * 0.82} rotation-y={-pointTo[i]}>
          <group position-x={3.2}>
            <Board label={t.name} />
          </group>
          <mesh position-x={6.3} rotation-z={-Math.PI / 2} castShadow>
            <coneGeometry args={[0.5, 0.6, 3]} />
            <meshStandardMaterial color={BOARD} flatShading />
          </mesh>
        </group>
      ))}
      {/* Stone ring around the plaza, with gaps where paths leave */}
      {Array.from({ length: 36 }, (_, i) => {
        const a = (i / 36) * Math.PI * 2;
        if (exits.some((e) => Math.abs(Math.atan2(Math.sin(a - e), Math.cos(a - e))) < 0.16)) return null;
        return (
          <mesh key={i} position={[Math.cos(a) * plaza.r, 0.2, Math.sin(a) * plaza.r]} rotation-y={-a} castShadow>
            <boxGeometry args={[0.6, 0.5, 1.5]} />
            <meshStandardMaterial color="#9C9486" flatShading />
          </mesh>
        );
      })}
    </group>
  );
}

function EntranceSign({ name, x, z }: { name: string; x: number; z: number }) {
  const terrain = useTerrain();
  const { plaza } = terrain.layout;
  const face = Math.atan2(plaza.x - x, plaza.z - z);
  return (
    <group position={[x, terrain.height(x, z), z]} rotation-y={face}>
      {[-2.5, 2.5].map((px) => (
        <mesh key={px} position={[px, 1.4, 0]} castShadow>
          <cylinderGeometry args={[0.13, 0.15, 2.8, 6]} />
          <meshStandardMaterial color={WOOD} flatShading />
        </mesh>
      ))}
      <group position-y={2.4}>
        <Board label={name} />
      </group>
    </group>
  );
}

export function Signs({ overview }: { overview: boolean }) {
  const { zones, towns } = useTerrain().layout;
  return (
    <group>
      <Hub />
      {Object.values(zones).map((z) => (
        <EntranceSign key={z.key} name={z.name} x={z.entrance[0]} z={z.entrance[1]} />
      ))}
      {overview &&
        Object.values(zones).map((z) => (
          <Billboard key={z.key} position={[z.x, z.key === 'equity' ? 40 : z.key === 'mutual_fund' ? 28 : 16, z.z]}>
            <Text font={fontUrl} fontSize={8} color="#F4F6F1" outlineWidth={0.5} outlineColor={INK} anchorX="center">
              {z.name}
            </Text>
          </Billboard>
        ))}
      {/* Town names: map-style lettering out toward each town's own stretch of coast. */}
      {overview &&
        towns.map((tw) => {
          const out = tw.key === 'village' ? 1 : 1.45;
          return (
            <Billboard key={tw.key} position={[tw.x * out, 30, tw.z * out]}>
              <Text font={fontUrl} fontSize={6} letterSpacing={0.18} color="#F0C873" outlineWidth={0.45} outlineColor={INK} anchorX="center">
                {tw.name.toUpperCase()}
              </Text>
            </Billboard>
          );
        })}
    </group>
  );
}
