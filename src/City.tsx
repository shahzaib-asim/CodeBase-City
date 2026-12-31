import { OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { FLY_SECONDS, onTwos, POP_SECONDS, popScale, reducedMotion, RISE_SECONDS, riseScale } from './anim.ts';
import Effects from './Effects.tsx';
import Extras from './Extras.tsx';
import Lively from './Lively.tsx';
import { HEADING_FONT, useFontReady } from './useFont.ts';
import { live } from './live.ts';
import Roads, { type Road } from './Roads.tsx';
import Sky from './Sky.tsx';
import Surroundings from './Surroundings.tsx';
import type { Building, District, layoutCity } from './layout.ts';

/** One floor of windows, drawn in code. */
function windowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#d9d4ee';
  g.fillRect(0, 58, 64, 6); // a ledge between floors
  [10, 37].forEach((x, i) => {
    g.fillStyle = i ? '#fff0b8' : '#5a4a94';
    g.fillRect(x, 18, 17, 28);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Repeats the window row once per unit of height, so tall buildings are not stretched. */
function tileByHeight(shader: { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> }) {
  shader.vertexShader = 'varying float vSeed;\n' + shader.vertexShader.replace(
    '#include <uv_vertex>',
    '#include <uv_vertex>\nvMapUv.y *= max(1.0, floor(length(instanceMatrix[1].xyz)));\nvSeed = instanceMatrix[3].x * 12.9 + instanceMatrix[3].z * 78.2;',
  );
  // In the lively style each window switches on and off in its own time.
  shader.uniforms.liveTime = live.time;
  shader.uniforms.liveOn = live.on;
  shader.fragmentShader = 'uniform float liveTime; uniform float liveOn; varying float vSeed;\n' + shader.fragmentShader.replace(
    '#include <map_fragment>',
    `#include <map_fragment>
    vec2 pane = fract(vMapUv);
    float glass = step(0.28, pane.y) * step(pane.y, 0.72) * (step(0.156, pane.x) * step(pane.x, 0.422) + step(0.578, pane.x) * step(pane.x, 0.844));
    float own = fract(sin(vSeed + floor(vMapUv.y) * 41.3 + step(0.5, pane.x) * 7.7) * 4375.5);
    float lit = step(0.55, fract(sin(own * 91.7 + floor(liveTime * (0.25 + own * 0.5) + own * 9.0)) * 4375.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.02, 0.1), vec3(1.0, 0.8, 0.25), lit), glass * liveOn);`,
  );
}

/** A screen-sized text tag drawn in the 3D scene. */
function Label({ text, position, background = '#fff' }: { text: string; position: [number, number, number]; background?: string }) {
  const fontReady = useFontReady();
  const { texture, width } = useMemo(() => {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d')!;
    const font = `32px ${HEADING_FONT}`;
    g.font = font;
    canvas.width = Math.ceil(g.measureText(text).width) + 28;
    canvas.height = 48;
    g.fillStyle = background;
    g.lineWidth = 3;
    g.strokeStyle = '#0d0820';
    g.beginPath();
    g.roundRect(1.5, 1.5, canvas.width - 3, 45, 14);
    g.fill();
    g.stroke();
    g.fillStyle = '#140d2e';
    g.font = font;
    g.textBaseline = 'middle';
    g.fillText(text, 14, 25);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return { texture, width: canvas.width };
  }, [text, background, fontReady]);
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

const TONES = ['#3f6fb5', '#8a55b8', '#2f8f88', '#b05a7e', '#b07a3c', '#4f8a4f'];
const districtColor = (d: District) =>
  d.depth === 0 ? '#1d1442' : `#${new THREE.Color(TONES[d.tone % TONES.length]).multiplyScalar(0.55 + Math.min(d.depth, 4) * 0.2).getHexString()}`;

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
  lively: boolean;
  /** Written on the blimp. */
  name: string;
}

function Buildings({ city, selected, onSelect, onHover }: Props & { onHover: (building: Building | null) => void }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const ink = useRef<THREE.InstancedMesh>(null);
  const roofs = useRef<THREE.InstancedMesh>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const canvas = useThree((s) => s.gl.domElement);
  // A pointing cursor over a building; the move cursor everywhere else.
  useEffect(() => { canvas.style.cursor = hovered === null ? '' : 'var(--cursor-point)'; }, [canvas, hovered]);
  useEffect(() => onHover(hovered === null ? null : (city.buildings[hovered] ?? null)), [city, hovered, onHover]);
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
      const w = 1.15 * (2 - p);
      temp.position.set(b.x, h + 0.09, b.z);
      temp.scale.set(w + 0.14, up < 0.05 ? 0.001 : 0.18, w + 0.14);
      temp.updateMatrix();
      roofs.current!.setMatrixAt(i, temp.matrix);
      for (const [ref, edge] of [[mesh, 0], [ink, 0.12]] as const) {
        temp.position.set(b.x, h / 2, b.z);
        temp.scale.set(w + edge, h + edge, w + edge);
        temp.updateMatrix();
        ref.current!.setMatrixAt(i, temp.matrix);
      }
    });
    mesh.current!.instanceMatrix.needsUpdate = ink.current!.instanceMatrix.needsUpdate = roofs.current!.instanceMatrix.needsUpdate = true;
    return elapsed < 1.2 + RISE_SECONDS || popped < POP_SECONDS;
  }, [city]);

  const moving = useRef(true);
  useLayoutEffect(() => {
    // Measure the finished city first, so clicks work while it is still rising.
    rise.current = -1e9;
    draw();
    mesh.current!.computeBoundingSphere();
    ink.current!.computeBoundingSphere();
    roofs.current!.computeBoundingSphere();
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
      roofs.current!.setColorAt(i, color.multiplyScalar(0.55));
    });
    m.instanceColor!.needsUpdate = roofs.current!.instanceColor!.needsUpdate = true;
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
      <instancedMesh ref={roofs} args={[undefined, undefined, city.buildings.length]} raycast={() => null}>
        <boxGeometry />
        <meshToonMaterial />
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
    () => districts.filter((d) => d.depth === 1).flatMap((d) => {
      const count = Math.max(2, Math.floor(d.w / 2.4));
      return Array.from({ length: count }, (_, i) => [d.x - d.w / 2 + ((i + 0.5) * d.w) / count, d.z + d.d / 2 - 0.3]);
    }),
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

/** Starts each city with the whole of it in view, whatever the shape of the window. */
function Frame({ size }: { size: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as OrbitControlsImpl | null;
  const viewport = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const framed = useRef(0);
  useEffect(() => {
    if (!controls || framed.current === size) return;
    framed.current = size;
    // The narrower of the two view angles decides how far back to stand.
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.min(1, viewport.width / viewport.height));
    camera.position.set(0.3, 0.72, 0.72).setLength((size * 0.55) / Math.sin(half));
    controls.target.set(0, 0, 0);
    controls.update();
    invalidate();
  }, [size, camera, controls, viewport, invalidate]);
  return null;
}

export default function City(props: Props) {
  const { districts, size } = props.city;
  const far = size * 2 + 30;
  const [hovered, setHovered] = useState<Building | null>(null);
  return (
    <Canvas flat frameloop="demand" camera={{ fov: 45, far: far * 10 }}>
      <color attach="background" args={['#1a0f3d']} />
      <hemisphereLight args={['#f0f6ff', '#4a3a70', 1.7]} />
      <directionalLight position={[10, 20, 8]} intensity={1.5} color="#fff4f8" />
      {districts.map((d, i) => (
        <mesh key={i} position={[d.x, -0.2 + d.depth * 0.12, d.z]}>
          <boxGeometry args={[d.w, 0.3, d.d]} />
          <meshToonMaterial color={districtColor(d)} />
        </mesh>
      ))}
      {districts.filter((d) => d.depth === 1).slice(0, 20).map((d, i) => (
        <Label key={d.name + i} text={d.name} position={[d.x, 0.9, d.z + d.d / 2]} background="#ffd23f" />
      ))}
      <Sky />
      {props.lively && !reducedMotion() && (
        <>
          <Lively roads={props.roads} selected={props.selected} />
          <Extras width={districts[0].w} depth={districts[0].d} name={props.name} selected={props.selected} />
        </>
      )}
      <Surroundings width={districts[0].w} depth={districts[0].d} />
      <Trees districts={districts} />
      <Buildings {...props} onHover={setHovered} />
      <Roads roads={props.roads} selected={props.selected} hovered={hovered} showAll={props.showRoads} route={props.route} />
      <OrbitControls
        makeDefault
        // Dragging slides across the city; the right button turns it.
        screenSpacePanning={false}
        mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
        touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }}
        maxPolarAngle={Math.PI / 2.15} minDistance={4} maxDistance={far * 4} />
      <Frame size={size} />
      <Focus selected={props.selected} />
      <Effects strong={props.route !== null} />
    </Canvas>
  );
}
