import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { FLY_SECONDS, onTwos, POP_SECONDS, popScale, reducedMotion, RISE_SECONDS, riseScale } from './anim.ts';
import Effects from './Effects.tsx';
import Roads, { type Road } from './Roads.tsx';
import type { Building, District, layoutCity } from './layout.ts';

/** One floor of windows, drawn in code. */
function windowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  [8, 28, 48].forEach((x, i) => {
    g.fillStyle = '#0d0820';
    g.fillRect(x - 2, 14, 14, 36);
    g.fillStyle = i === 1 ? '#fff3b0' : '#3b2d6b';
    g.fillRect(x, 16, 10, 32);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Repeats the window row once per unit of height, so tall buildings are not stretched. */
function tileByHeight(shader: { vertexShader: string }) {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <uv_vertex>',
    '#include <uv_vertex>\nvMapUv.y *= max(1.0, floor(length(instanceMatrix[1].xyz)));',
  );
}

/** A screen-sized text tag drawn in the 3D scene. */
function Label({ text, position, background = '#fff' }: { text: string; position: [number, number, number]; background?: string }) {
  const { texture, width } = useMemo(() => {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d')!;
    const font = '600 28px system-ui, sans-serif';
    g.font = font;
    canvas.width = Math.ceil(g.measureText(text).width) + 28;
    canvas.height = 48;
    g.fillStyle = background;
    g.fillRect(0, 0, canvas.width, 48);
    g.lineWidth = 6;
    g.strokeStyle = '#0d0820';
    g.strokeRect(0, 0, canvas.width, 48);
    g.fillStyle = '#140d2e';
    g.font = font;
    g.textBaseline = 'middle';
    g.fillText(text, 14, 25);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { texture, width: canvas.width };
  }, [text, background]);
  useEffect(() => () => texture.dispose(), [texture]);
  const height = useThree((s) => s.size.height);
  const fov = useThree((s) => (s.camera as THREE.PerspectiveCamera).fov);
  // World units per screen pixel at distance 1, so the tag keeps the same size at any zoom.
  const px = (2 * Math.tan((fov * Math.PI) / 360)) / height;
  return (
    <sprite position={position} scale={[(width / 2) * px, 24 * px, 1]} raycast={() => null} renderOrder={1}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} />
    </sprite>
  );
}

const temp = new THREE.Object3D();
const color = new THREE.Color();

interface Props {
  city: ReturnType<typeof layoutCity>;
  selected: Building | null;
  onSelect: (building: Building) => void;
  roads: Road[];
  showRoads: boolean;
  /** Stops visited so far, or null when no tour is running. */
  route: Building[] | null;
}

function Buildings({ city, selected, onSelect }: Props) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ink = useRef<THREE.InstancedMesh>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const map = useMemo(windowTexture, []);
  useEffect(() => () => map.dispose(), [map]);
  const rise = useRef(0);
  const pop = useRef({ start: 0, building: null as Building | null });

  /** Sizes every building and its outline for this moment. Returns true while anything is moving. */
  const draw = useCallback(() => {
    const now = performance.now();
    const still = reducedMotion();
    const elapsed = still ? Infinity : onTwos((now - rise.current) / 1000);
    const popped = still ? Infinity : onTwos((now - pop.current.start) / 1000);
    const spread = 1 / (city.size || 1);
    city.buildings.forEach((b, i) => {
      const up = Math.max(0.001, riseScale(elapsed, Math.hypot(b.x, b.z) * spread * 1.6));
      const p = b === pop.current.building ? popScale(popped) : 1;
      const h = b.h * up * p;
      const w = 1.1 * (2 - p);
      for (const [ref, edge] of [[mesh, 0], [ink, 0.12]] as const) {
        temp.position.set(b.x, h / 2, b.z);
        temp.scale.set(w + edge, h + edge, w + edge);
        temp.updateMatrix();
        ref.current!.setMatrixAt(i, temp.matrix);
      }
    });
    mesh.current!.instanceMatrix.needsUpdate = ink.current!.instanceMatrix.needsUpdate = true;
    return elapsed < 1.2 + RISE_SECONDS || popped < POP_SECONDS;
  }, [city]);

  const moving = useRef(true);
  useLayoutEffect(() => {
    // Measure the finished city first, so clicks work while it is still rising.
    rise.current = -1e9;
    draw();
    mesh.current!.computeBoundingSphere();
    ink.current!.computeBoundingSphere();
    rise.current = performance.now();
    moving.current = true;
    draw();
    invalidate();
  }, [draw, invalidate]);

  useEffect(() => {
    pop.current = { start: performance.now(), building: selected };
    moving.current = true;
    invalidate();
  }, [selected, invalidate]);

  useFrame(() => {
    if (!moving.current) return;
    moving.current = draw();
    if (moving.current) invalidate();
  });

  useLayoutEffect(() => {
    const m = mesh.current!;
    city.buildings.forEach((b, i) => {
      m.setColorAt(i, color.set(b === selected ? '#ffd23f' : i === hovered ? '#ffffff' : b.color));
    });
    m.instanceColor!.needsUpdate = true;
    invalidate();
  }, [city, selected, hovered, invalidate]);

  const tip = hovered === null ? null : city.buildings[hovered];
  return (
    <>
      {/* A slightly bigger black box seen from inside gives each building its ink outline. */}
      <instancedMesh ref={ink} args={[undefined, undefined, city.buildings.length]} raycast={() => null}>
        <boxGeometry />
        <meshBasicMaterial color="#0d0820" side={THREE.BackSide} />
      </instancedMesh>
      <instancedMesh
        ref={mesh}
        args={[undefined, undefined, city.buildings.length]}
        onPointerMove={(e) => { e.stopPropagation(); setHovered(e.instanceId!); }}
        onPointerOut={() => setHovered(null)}
        onClick={(e) => { e.stopPropagation(); if (e.delta < 5) onSelect(city.buildings[e.instanceId!]); }}
      >
        <boxGeometry />
        {[0, 1, 2, 3, 4, 5].map((face) =>
          face === 2 || face === 3 ? (
            <meshToonMaterial key={face} attach={`material-${face}`} color="#b9b0ff" />
          ) : (
            <meshToonMaterial key={face} attach={`material-${face}`} map={map} onBeforeCompile={tileByHeight} />
          ),
        )}
      </instancedMesh>
      {tip && <Label text={tip.path} position={[tip.x, tip.h + 1, tip.z]} />}
    </>
  );
}

function Trees({ districts }: { districts: District[] }) {
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  const spots = useMemo(
    () => districts.slice(0, 250).flatMap((d) =>
      [[-1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [d.x + sx * (d.w / 2 - 0.25), d.z + sz * (d.d / 2 - 0.25)])),
    [districts],
  );
  useLayoutEffect(() => {
    spots.forEach(([x, z], i) => {
      for (const [ref, y] of [[trunks, 0.2], [crowns, 0.75]] as const) {
        temp.position.set(x, y, z);
        temp.scale.set(1, 1, 1);
        temp.updateMatrix();
        ref.current!.setMatrixAt(i, temp.matrix);
      }
    });
    trunks.current!.instanceMatrix.needsUpdate = crowns.current!.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.07, 0.09, 0.4, 5]} />
        <meshToonMaterial color="#8a5a2b" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, spots.length]}>
        <coneGeometry args={[0.32, 0.8, 6]} />
        <meshToonMaterial color="#3fae5a" />
      </instancedMesh>
    </>
  );
}

/** Flies the camera to the selected building. Dragging cancels the flight. */
function Focus({ selected }: { selected: Building | null }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const invalidate = useThree((s) => s.invalidate);
  const flight = useRef<{ start: number; from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; lookTo: THREE.Vector3 } | null>(null);

  useEffect(() => {
    if (!selected || !controls) return;
    const lookTo = new THREE.Vector3(selected.x, selected.h / 2, selected.z);
    // Look down from above, so taller neighbours don't block the view.
    const away = camera.position.clone().sub(controls.target).normalize();
    away.y = Math.max(away.y, 0.75);
    const to = away.setLength(Math.max(30, selected.h * 2.5)).add(lookTo);
    flight.current = { start: performance.now(), from: camera.position.clone(), to, lookFrom: controls.target.clone(), lookTo };
    const cancel = () => { flight.current = null; };
    controls.addEventListener('start', cancel);
    invalidate();
    return () => controls.removeEventListener('start', cancel);
  }, [selected, camera, controls, invalidate]);

  useFrame(() => {
    const f = flight.current;
    if (!f || !controls) return;
    const u = reducedMotion() ? 1 : Math.min(1, (performance.now() - f.start) / 1000 / FLY_SECONDS);
    const eased = u * u * (3 - 2 * u);
    camera.position.lerpVectors(f.from, f.to, eased);
    controls.target.lerpVectors(f.lookFrom, f.lookTo, eased);
    controls.update();
    if (u < 1) invalidate();
    else flight.current = null;
  });
  return null;
}

export default function City(props: Props) {
  const { districts, size } = props.city;
  // Stand further back on narrow screens so the whole city fits.
  const panel = window.innerWidth > 640 ? 284 : 0;
  const aspect = (window.innerWidth - panel) / window.innerHeight;
  const far = (size + 14) * Math.max(1, 1.2 / aspect);
  return (
    <Canvas flat frameloop="demand" camera={{ position: [far * 0.6, far * 0.55, far * 0.6], fov: 45, far: far * 10 }}>
      <color attach="background" args={['#2a1b5c']} />
      <hemisphereLight args={['#8fe9ff', '#3a1050', 1.6]} />
      <directionalLight position={[10, 20, 8]} intensity={1.6} color="#ffd0e4" />
      {districts.map((d, i) => (
        <mesh key={i} position={[d.x, -0.15 + d.depth * 0.03, d.z]}>
          <boxGeometry args={[d.w, 0.3, d.d]} />
          <meshToonMaterial color={d.depth === 0 ? '#1b1240' : d.depth % 2 ? '#4a3a8a' : '#6a4aa0'} />
        </mesh>
      ))}
      {districts.filter((d) => d.depth === 1).slice(0, 20).map((d, i) => (
        <Label key={d.name + i} text={d.name} position={[d.x, 0.6, d.z + d.d / 2]} background="#ffd23f" />
      ))}
      <Trees districts={districts} />
      <Buildings {...props} />
      <Roads roads={props.roads} selected={props.selected} showAll={props.showRoads} route={props.route} />
      <OrbitControls makeDefault maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={far * 3} />
      <Focus selected={props.selected} />
      <Effects strong={props.route !== null} />
    </Canvas>
  );
}
