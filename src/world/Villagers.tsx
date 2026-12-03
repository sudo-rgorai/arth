/**
 * Villagers: one per zone. They stroll their route and pause to work; when you come close
 * they stop, turn to face you and wave. Press E (or click them) to talk.
 */
import { Html, useCursor } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { Group, MathUtils } from 'three';
import { Character, LOOKS, type Pose } from './Character';
import type { VillagerDef } from './layout';
import { ease } from './mapping';
import type { Collider, Interactable, PlayerState } from './Player';
import { useTerrain } from './terrain';

const WALK_SPEED = 1.7;
const NOTICE = 7;

export interface VillagerBodies {
  interactables: Record<string, Interactable>;
  blockers: Record<string, Collider>;
}

interface Props {
  def: VillagerDef;
  player: PlayerState;
  /** Only notice the player while walking (in overview the explorer isn't on the island). */
  walking: boolean;
  talking: boolean;
  near: boolean;
  bodies: VillagerBodies;
  onTalk: (id: string) => void;
}

function Villager({ def, player, walking, talking, near, bodies, onTalk }: Props) {
  const terrain = useTerrain();
  const root = useRef<Group>(null);
  const pose = useRef<Pose>({ speed: 0, airborne: false, action: def.seat ? def.idle : 'none' });
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const st = useMemo(() => {
    const start = def.seat ?? { x: def.route[0][0], z: def.route[0][1], heading: 0 };
    return { x: start.x, z: start.z, heading: start.heading ?? 0, target: 1 % Math.max(1, def.route.length), pause: 2 + Math.random() * 3, waved: 0 };
  }, [def]);

  // Register a body so the player can collide with, and talk to, this villager.
  const body = useMemo(() => {
    const it: Interactable = { id: def.id, name: def.name, x: st.x, z: st.z, reach: 4.5, priority: 1 };
    const col: Collider = { x: st.x, z: st.z, r: 0.5 };
    bodies.interactables[def.id] = it;
    bodies.blockers[def.id] = col;
    return { it, col };
  }, [def, st, bodies]);

  useFrame(({ camera }, rawDt) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(rawDt, 0.05);
    // Far from the camera: don't bother animating.
    if (Math.hypot(camera.position.x - st.x, camera.position.z - st.z) > 260) return;

    const p = pose.current;
    const dPlayer = Math.hypot(player.pos.x - st.x, player.pos.z - st.z);
    const noticing = walking && (dPlayer < NOTICE || talking);

    if (def.seat) {
      // Seated villagers (the fisher) stay put and keep fishing.
      p.action = def.idle;
    } else if (noticing) {
      p.speed = MathUtils.damp(p.speed, 0, 8, dt);
      const want = Math.atan2(player.pos.x - st.x, player.pos.z - st.z);
      const diff = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
      st.heading += diff * ease(6, dt);
      if (st.waved < 1.6) {
        st.waved += dt;
        p.action = 'wave';
      } else p.action = 'look';
    } else {
      if (dPlayer > NOTICE + 4) st.waved = 0;
      if (st.pause > 0) {
        st.pause -= dt;
        p.speed = MathUtils.damp(p.speed, 0, 8, dt);
        p.action = def.idle;
      } else if (def.route.length > 1) {
        const [tx, tz] = def.route[st.target];
        const dx = tx - st.x;
        const dz = tz - st.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.4) {
          st.target = (st.target + 1) % def.route.length;
          st.pause = 3 + Math.random() * 5;
        } else {
          p.action = 'none';
          p.speed = MathUtils.damp(p.speed, WALK_SPEED, 6, dt);
          st.x += (dx / d) * p.speed * dt;
          st.z += (dz / d) * p.speed * dt;
          const want = Math.atan2(dx, dz);
          const diff = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
          st.heading += diff * ease(8, dt);
        }
      }
    }

    const y = def.seat ? def.seat.y : terrain.height(st.x, st.z);
    g.position.set(st.x, y, st.z);
    g.rotation.y = st.heading;
    body.it.x = body.col.x = st.x;
    body.it.z = body.col.z = st.z;
  });

  return (
    <group
      ref={root}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 6) return;
        onTalk(def.id);
      }}
    >
      <Character look={LOOKS[def.look]} pose={pose} />
      {(hover || near) && !talking && (
        <Html position={[0, 3, 0]} center style={{ pointerEvents: 'none' }} zIndexRange={[10, 0]}>
          <div className="world-label">
            <strong>{def.name}</strong>
            <span>{def.role}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

export function Villagers({
  player,
  walking,
  talkingTo,
  nearId,
  bodies,
  onTalk,
}: {
  player: PlayerState;
  walking: boolean;
  talkingTo: string | null;
  nearId: string | null;
  bodies: VillagerBodies;
  onTalk: (id: string) => void;
}) {
  const { villagers } = useTerrain().layout;
  return (
    <group>
      {villagers.map((v) => (
        <Villager
          key={v.id}
          def={v}
          player={player}
          walking={walking}
          talking={talkingTo === v.id}
          near={nearId === v.id}
          bodies={bodies}
          onTalk={onTalk}
        />
      ))}
    </group>
  );
}
