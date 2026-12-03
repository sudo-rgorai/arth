/**
 * Walk mode: a small explorer you steer with WASD / arrows, a third-person camera you drag
 * to look around, and collisions with holdings and the sea. Walk up to a holding and
 * press E to inspect it.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Group, MathUtils, Vector3 } from 'three';
import { Character, LOOKS, type Pose } from './Character';
import { ease } from './mapping';
import { type Terrain, useTerrain } from './terrain';

export interface PlayerState {
  pos: Vector3;
  /** Set to jump the player somewhere (fast travel); the camera snaps instead of gliding. */
  teleport: { x: number; z: number; heading: number } | null;
  heading: number;
  /** Camera orbit around the player. */
  yaw: number;
  pitch: number;
  dist: number;
}

export function createPlayerState(terrain: Terrain): PlayerState {
  const { x, z } = terrain.layout.spawn;
  return { pos: new Vector3(x, terrain.height(x, z), z), teleport: null, heading: Math.PI, yaw: 0, pitch: 0.38, dist: 11 };
}

export interface Collider {
  x: number;
  z: number;
  r: number;
}

export interface Interactable {
  id: string;
  name: string;
  x: number;
  z: number;
  /** How close you need to be to get the inspect prompt. */
  reach: number;
  /** Higher wins when several things are in reach (villagers beat the place they stand in). */
  priority?: number;
}

export interface WorldBodies {
  blockers: Collider[];
  interactables: Interactable[];
}

const WALK = 9;
const RUN = 20;
const BODY_RADIUS = 0.6;
const GRAVITY = 28;
const JUMP = 10;

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);

interface Props {
  state: PlayerState;
  bodies: { current: WorldBodies };
  focus: { current: Vector3 };
  /** Keyboard + mouse look only while true (e.g. off while the Numbers view is open). */
  enabled: boolean;
  onNear: (id: string | null) => void;
  onInteract: (id: string) => void;
}

export function Player({ state, bodies, focus, enabled, onNear, onInteract }: Props) {
  const { camera, gl } = useThree();
  const terrain = useTerrain();
  const root = useRef<Group>(null);
  const keys = useRef(new Set<string>());
  const vel = useRef(new Vector3());
  const vy = useRef(0);
  const pose = useRef<Pose>({ speed: 0, airborne: false, action: 'none' });
  const grounded = useRef(true);
  const near = useRef<string | null>(null);
  const snapped = useRef(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const cb = useRef({ onNear, onInteract });
  cb.current = { onNear, onInteract };

  // Keyboard
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (!enabledRef.current || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range'))) return;
      if (MOVE_KEYS.has(e.code)) {
        // Don't let a focused slider/button eat movement keys.
        if (el && (el.tagName === 'INPUT' || el.tagName === 'BUTTON')) el.blur();
        e.preventDefault();
        keys.current.add(e.code);
      }
      if (e.code === 'KeyE' && near.current) cb.current.onInteract(near.current);
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const clear = () => keys.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
    };
  }, []);

  useEffect(() => {
    if (!enabled) keys.current.clear();
  }, [enabled]);

  // Drag to look, wheel to zoom
  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    const downP = () => {
      if (enabledRef.current) dragging = true;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      state.yaw -= e.movementX * 0.0055;
      state.pitch = MathUtils.clamp(state.pitch + e.movementY * 0.004, 0.05, 1.25);
    };
    const upP = () => (dragging = false);
    const wheel = (e: WheelEvent) => {
      if (!enabledRef.current) return;
      e.preventDefault();
      state.dist = MathUtils.clamp(state.dist * (1 + e.deltaY * 0.001), 4, 32);
    };
    el.addEventListener('pointerdown', downP);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', upP);
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', downP);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', upP);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl, state]);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const k = keys.current;
    const p = state.pos;
    if (state.teleport) {
      const tp = state.teleport;
      p.set(tp.x, terrain.standHeight(tp.x, tp.z), tp.z);
      state.heading = tp.heading;
      state.yaw = tp.heading + Math.PI;
      vel.current.set(0, 0, 0);
      state.teleport = null;
      snapped.current = false;
    }

    // --- Input → desired velocity, relative to where the camera looks
    const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    const s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    let mx = -Math.sin(state.yaw) * f + Math.cos(state.yaw) * s;
    let mz = -Math.cos(state.yaw) * f - Math.sin(state.yaw) * s;
    const len = Math.hypot(mx, mz);
    if (len > 0) {
      mx /= len;
      mz /= len;
    }
    const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK;
    const v = vel.current;
    v.x = MathUtils.damp(v.x, mx * speed, 10, dt);
    v.z = MathUtils.damp(v.z, mz * speed, 10, dt);

    // --- Move with collisions
    let nx = p.x + v.x * dt;
    let nz = p.z + v.z * dt;
    for (const c of bodies.current.blockers) {
      const dx = nx - c.x;
      const dz = nz - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.r + BODY_RADIUS;
      if (d < min && d > 1e-4) {
        const ux = dx / d;
        const uz = dz / d;
        nx = c.x + ux * min;
        nz = c.z + uz * min;
        // Slide: drop the velocity pointing into the obstacle, keep the rest. Head-on
        // pushes get a little sideways nudge so you never stall against a pole.
        const into = v.x * ux + v.z * uz;
        if (into < 0) {
          v.x -= into * ux;
          v.z -= into * uz;
          if (Math.hypot(v.x, v.z) < 0.2 * Math.abs(into)) {
            v.x += -uz * Math.abs(into) * 0.6;
            v.z += ux * Math.abs(into) * 0.6;
          }
        }
      }
    }
    if (!terrain.walkable(nx, nz)) {
      if (terrain.walkable(nx, p.z)) nz = p.z;
      else if (terrain.walkable(p.x, nz)) nx = p.x;
      else {
        nx = p.x;
        nz = p.z;
      }
    }
    p.x = nx;
    p.z = nz;

    // --- Jump + gravity
    const ground = terrain.standHeight(p.x, p.z);
    if (k.has('Space') && grounded.current) {
      vy.current = JUMP;
      grounded.current = false;
    }
    if (grounded.current) p.y = ground;
    else {
      vy.current -= GRAVITY * dt;
      p.y += vy.current * dt;
      if (p.y <= ground) {
        p.y = ground;
        vy.current = 0;
        grounded.current = true;
      }
    }

    // --- Character pose
    const planar = Math.hypot(v.x, v.z);
    if (planar > 0.3) {
      const want = Math.atan2(v.x, v.z);
      const diff = Math.atan2(Math.sin(want - state.heading), Math.cos(want - state.heading));
      state.heading += diff * ease(12, dt);
    }
    pose.current.speed = planar;
    pose.current.airborne = !grounded.current;
    if (root.current) {
      root.current.position.set(p.x, p.y, p.z);
      root.current.rotation.y = state.heading;
    }

    // --- Camera follows
    const target = new Vector3(p.x, p.y + 1.8, p.z);
    const cp = Math.cos(state.pitch);
    const desired = new Vector3(
      target.x + Math.sin(state.yaw) * cp * state.dist,
      target.y + Math.sin(state.pitch) * state.dist,
      target.z + Math.cos(state.yaw) * cp * state.dist,
    );
    desired.y = Math.max(desired.y, terrain.height(desired.x, desired.z) + 0.8);
    if (!snapped.current) {
      camera.position.copy(desired);
      snapped.current = true;
    } else camera.position.lerp(desired, ease(14, dt));
    camera.lookAt(target);
    focus.current.set(p.x, p.y, p.z);

    // --- What's in reach?
    let best: string | null = null;
    let bestGap = Infinity;
    let bestPri = -Infinity;
    for (const it of bodies.current.interactables) {
      const gap = Math.hypot(p.x - it.x, p.z - it.z) - it.reach;
      const pri = it.priority ?? 0;
      if (gap < 0 && (pri > bestPri || (pri === bestPri && gap < bestGap))) {
        best = it.id;
        bestGap = gap;
        bestPri = pri;
      }
    }
    if (best !== near.current) {
      near.current = best;
      cb.current.onNear(best);
    }
  });

  return (
    <group ref={root}>
      <Character look={LOOKS.explorer} pose={pose} />
    </group>
  );
}
