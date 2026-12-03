import { Html, useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef, useState, type ReactNode } from 'react';
import type { Mesh } from 'three';
import { useTerrain } from './terrain';

interface Props {
  id: string;
  x: number;
  z: number;
  /** Where the hover label floats (above the object's top). */
  labelY: number;
  /** Radius of the selection ring on the ground. */
  ringRadius: number;
  title: string;
  subtitle: string;
  selected: boolean;
  /** The walking player is within reach. */
  near?: boolean;
  onSelect: (id: string) => void;
  children: ReactNode;
}

/** Wraps a world object: hover shows a label, click opens its details. */
export function Selectable({ id, x, z, labelY, ringRadius, title, subtitle, selected, near = false, onSelect, children }: Props) {
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const y = useTerrain().height(x, z);
  return (
    <group position={[x, y, z]}>
      <group
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
        }}
        onPointerOut={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return; // that was a drag to look around, not a click
          onSelect(id);
        }}
      >
        {children}
      </group>
      {(hover || selected || near) && (
        <Html position={[0, labelY + 1.5, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="world-label">
            <strong>{title}</strong>
            <span>{subtitle}</span>
          </div>
        </Html>
      )}
      {selected && <SelectionRing radius={ringRadius} />}
    </group>
  );
}

function SelectionRing({ radius }: { radius: number }) {
  const ref = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const s = 1 + 0.025 * Math.sin(clock.elapsedTime * 3);
    ref.current.scale.set(s, s, 1);
  });
  // Fixed-width band so a big mountain doesn't get a ring that reads as a path.
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position-y={0.15}>
      <ringGeometry args={[radius, radius + 0.45, 64]} />
      <meshBasicMaterial color="#F0C873" transparent opacity={0.95} />
    </mesh>
  );
}
