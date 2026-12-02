/**
 * One low-poly person rig, used by the explorer and every villager. The owner drives it
 * through a mutable `pose` (speed, airborne, action); the rig animates its own limbs.
 */
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type { Group } from 'three';

export type Action = 'none' | 'hoe' | 'dig' | 'sit' | 'fish' | 'wave' | 'look';

export interface Pose {
  /** Ground speed in m/s (drives the walk cycle). */
  speed: number;
  airborne: boolean;
  action: Action;
}

export interface Look {
  tunic: string;
  sleeves: string;
  trousers: string;
  skin: string;
  hat: 'cone' | 'cap' | 'helmet' | 'scarf' | 'none';
  hatColor: string;
  tool?: 'hoe' | 'pickaxe' | 'staff' | 'rod';
  backpack?: boolean;
  belt?: string;
}

export const LOOKS = {
  explorer: { tunic: '#1E5A39', sleeves: '#2E7443', trousers: '#3B3226', skin: '#D9A47A', hat: 'cone', hatColor: '#D9A441', backpack: true, belt: '#D9A441' },
  farmer: { tunic: '#C9A85C', sleeves: '#B8954A', trousers: '#5B6B78', skin: '#B9835A', hat: 'cone', hatColor: '#E3CB86', tool: 'hoe' },
  miner: { tunic: '#6B6259', sleeves: '#5A524A', trousers: '#3A3A3A', skin: '#C8956A', hat: 'helmet', hatColor: '#D9A441', tool: 'pickaxe' },
  ranger: { tunic: '#4B6B3A', sleeves: '#3E5A30', trousers: '#5A4636', skin: '#A8744E', hat: 'cap', hatColor: '#3E5A30', backpack: true },
  guide: { tunic: '#5B7FA3', sleeves: '#4A6B8C', trousers: '#3B3226', skin: '#C9946C', hat: 'scarf', hatColor: '#E3CB86', tool: 'staff', backpack: true },
  keeper: { tunic: '#3F93B0', sleeves: '#357E98', trousers: '#F4F6F1', skin: '#9C6B48', hat: 'none', hatColor: '#000000' },
  foreman: { tunic: '#A8814E', sleeves: '#8C6A3E', trousers: '#3B3226', skin: '#B07A52', hat: 'helmet', hatColor: '#F4F6F1', belt: '#3A3A3A' },
  fisher: { tunic: '#F4F6F1', sleeves: '#DCD8CC', trousers: '#5B6B78', skin: '#8E5E3E', hat: 'cap', hatColor: '#5B6B78', tool: 'rod' },
} satisfies Record<string, Look>;

export type LookKey = keyof typeof LOOKS;

export function Character({ look, pose }: { look: Look; pose: { current: Pose } }) {
  const body = useRef<Group>(null);
  const legL = useRef<Group>(null);
  const legR = useRef<Group>(null);
  const armL = useRef<Group>(null);
  const armR = useRef<Group>(null);
  const phase = useRef(Math.random() * 10);

  useFrame(({ clock }, dt) => {
    const p = pose.current;
    const tm = clock.elapsedTime;
    phase.current += dt * p.speed * 0.9;
    const walk = Math.min(1, p.speed / 9) * 0.7 * Math.sin(phase.current);
    let lL = walk;
    let lR = -walk;
    let aL = -walk * 0.9;
    let aR = walk * 0.9;
    let bodyY = Math.abs(walk) * 0.08;
    if (p.airborne) {
      lL = -0.5;
      lR = 0.3;
    } else if (p.speed < 0.3) {
      switch (p.action) {
        case 'hoe':
        case 'dig': {
          const s = Math.max(0, Math.sin(tm * (p.action === 'dig' ? 3.2 : 2.4)));
          aL = aR = -2.2 + s * 1.6;
          lL = lR = 0;
          bodyY = 0;
          break;
        }
        case 'sit':
          lL = lR = -Math.PI / 2;
          aL = aR = -0.9 + Math.sin(tm * 0.8) * 0.04;
          bodyY = -0.62;
          break;
        case 'fish':
          lL = lR = -Math.PI / 2;
          aL = aR = -1.1 + Math.sin(tm * 1.3) * 0.06;
          bodyY = -0.62;
          break;
        case 'wave':
          aR = -2.7 + Math.sin(tm * 9) * 0.35;
          break;
        case 'look':
          aL = aR = Math.sin(tm * 0.7) * 0.05;
          break;
      }
    }
    if (legL.current) legL.current.rotation.x = lL;
    if (legR.current) legR.current.rotation.x = lR;
    if (armL.current) armL.current.rotation.x = aL;
    if (armR.current) armR.current.rotation.x = aR;
    if (body.current) body.current.position.y = bodyY;
  });

  return (
    <group ref={body}>
      {(
        [
          [legL, -0.17],
          [legR, 0.17],
        ] as const
      ).map(([ref, x]) => (
        <group key={x} ref={ref} position={[x, 0.85, 0]}>
          <mesh position-y={-0.42} castShadow>
            <boxGeometry args={[0.22, 0.84, 0.24]} />
            <meshStandardMaterial color={look.trousers} />
          </mesh>
        </group>
      ))}
      <mesh position-y={1.25} castShadow>
        <cylinderGeometry args={[0.3, 0.4, 0.85, 8]} />
        <meshStandardMaterial color={look.tunic} flatShading />
      </mesh>
      {look.belt && (
        <mesh position-y={0.98}>
          <cylinderGeometry args={[0.41, 0.41, 0.1, 8]} />
          <meshStandardMaterial color={look.belt} metalness={0.4} roughness={0.4} />
        </mesh>
      )}
      {look.backpack && (
        <mesh position={[0, 1.3, -0.38]} castShadow>
          <boxGeometry args={[0.5, 0.6, 0.25]} />
          <meshStandardMaterial color="#7A5536" flatShading />
        </mesh>
      )}
      {(
        [
          [armL, -0.42],
          [armR, 0.42],
        ] as const
      ).map(([ref, x]) => (
        <group key={x} ref={ref} position={[x, 1.6, 0]}>
          <mesh position-y={-0.35} castShadow>
            <boxGeometry args={[0.16, 0.7, 0.18]} />
            <meshStandardMaterial color={look.sleeves} />
          </mesh>
          <mesh position-y={-0.75}>
            <sphereGeometry args={[0.09, 6, 6]} />
            <meshStandardMaterial color={look.skin} />
          </mesh>
          {/* Tools ride in the right hand */}
          {x > 0 && look.tool && <Tool kind={look.tool} />}
        </group>
      ))}
      <mesh position-y={1.95} castShadow>
        <sphereGeometry args={[0.27, 10, 8]} />
        <meshStandardMaterial color={look.skin} flatShading />
      </mesh>
      <Hat kind={look.hat} color={look.hatColor} />
    </group>
  );
}

function Hat({ kind, color }: { kind: Look['hat']; color: string }) {
  if (kind === 'cone')
    return (
      <group>
        <mesh position-y={2.12}>
          <cylinderGeometry args={[0.5, 0.5, 0.05, 12]} />
          <meshStandardMaterial color={color} />
        </mesh>
        <mesh position-y={2.3}>
          <coneGeometry args={[0.28, 0.4, 10]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
      </group>
    );
  if (kind === 'cap')
    return (
      <group>
        <mesh position-y={2.12}>
          <sphereGeometry args={[0.28, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={color} flatShading />
        </mesh>
        <mesh position={[0, 2.1, 0.26]} rotation-x={0.2}>
          <boxGeometry args={[0.36, 0.04, 0.22]} />
          <meshStandardMaterial color={color} />
        </mesh>
      </group>
    );
  if (kind === 'helmet')
    return (
      <group>
        <mesh position-y={2.1}>
          <sphereGeometry args={[0.31, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color={color} metalness={0.3} roughness={0.5} flatShading />
        </mesh>
        <mesh position={[0, 2.2, 0.29]}>
          <cylinderGeometry args={[0.07, 0.07, 0.06, 8]} />
          <meshStandardMaterial color="#FFF1C2" emissive="#F0C873" emissiveIntensity={1.5} />
        </mesh>
      </group>
    );
  if (kind === 'scarf')
    return (
      <mesh position-y={1.72}>
        <torusGeometry args={[0.24, 0.07, 6, 12]} />
        <meshStandardMaterial color={color} flatShading />
      </mesh>
    );
  return null;
}

function Tool({ kind }: { kind: NonNullable<Look['tool']> }) {
  const wood = <meshStandardMaterial color="#7A5536" />;
  if (kind === 'rod')
    return (
      <group position={[0, -0.75, 0]} rotation-x={-0.6}>
        <mesh position-y={1.2}>
          <cylinderGeometry args={[0.02, 0.03, 2.6, 5]} />
          {wood}
        </mesh>
      </group>
    );
  return (
    <group position={[0, -0.75, 0.05]} rotation-x={Math.PI / 2}>
      <mesh position-y={0.2}>
        <cylinderGeometry args={[0.03, 0.03, kind === 'staff' ? 1.9 : 1.3, 5]} />
        {wood}
      </mesh>
      {kind === 'hoe' && (
        <mesh position={[0, 0.85, -0.12]}>
          <boxGeometry args={[0.28, 0.06, 0.26]} />
          <meshStandardMaterial color="#8F8F8F" metalness={0.6} roughness={0.4} />
        </mesh>
      )}
      {kind === 'pickaxe' && (
        <mesh position={[0, 0.85, 0]} rotation-z={Math.PI / 2}>
          <coneGeometry args={[0.06, 0.7, 4]} />
          <meshStandardMaterial color="#8F8F8F" metalness={0.6} roughness={0.4} />
        </mesh>
      )}
    </group>
  );
}
