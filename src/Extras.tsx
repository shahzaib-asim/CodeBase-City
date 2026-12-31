import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Building } from './layout.ts';
import { live } from './live.ts';
import { HEADING_FONT, useFontReady } from './useFont.ts';

const INK = '#0d0820';

/** Little boats going round the island, each with a glowing wake. */
function Boats({ width, depth }: { width: number; depth: number }) {
  const boats = useRef<THREE.Group>(null);
  const size = Math.max(width, depth);
  const margin = Math.max(2.5, size * 0.09);
  const scale = Math.max(1, size / 45);
  useFrame(() => {
    boats.current?.children.forEach((boat, i) => {
      const way = i % 2 ? -1 : 1;
      const a = way * live.time.value * 0.06 + (i / boats.current!.children.length) * Math.PI * 2;
      // Outside the shore, and staggered so they pass each other.
      const rx = (width / 2) * 1.19 + margin * (3 + (i % 2));
      const rz = (depth / 2) * 1.19 + margin * (3 + (i % 2));
      const c = Math.cos(a), s = Math.sin(a);
      boat.position.set(Math.sign(c) * Math.sqrt(Math.abs(c)) * rx, -1.6, Math.sign(s) * Math.sqrt(Math.abs(s)) * rz);
      boat.rotation.y = Math.atan2(-Math.cos(a) * way * rz, -Math.sin(a) * way * rx);
    });
  });
  return (
    <group ref={boats}>
      {[0, 1, 2, 3].map((i) => (
        <group key={i} scale={scale}>
          <mesh><boxGeometry args={[2.2, 0.6, 0.9]} /><meshBasicMaterial color={i % 2 ? '#ff3d81' : '#27d3e0'} /></mesh>
          <mesh position={[-0.2, 0.6, 0]}><boxGeometry args={[0.9, 0.6, 0.7]} /><meshBasicMaterial color="#ffffff" /></mesh>
          <mesh position={[-3, -0.2, 0]}><boxGeometry args={[3.6, 0.08, 0.35]} /><meshBasicMaterial color="#a5e8f5" transparent opacity={0.5} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** An airship circling overhead with the project's name on both sides. */
function Blimp({ name, size }: { name: string; size: number }) {
  const ship = useRef<THREE.Group>(null);
  const fontReady = useFontReady();
  const banner = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffd23f';
    g.fillRect(0, 0, 512, 128);
    g.lineWidth = 12;
    g.strokeStyle = INK;
    g.strokeRect(0, 0, 512, 128);
    g.fillStyle = INK;
    g.font = `86px ${HEADING_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, 256, 68, 470);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [name, fontReady]);
  useEffect(() => () => banner.dispose(), [banner]);

  useFrame(() => {
    const a = live.time.value * 0.05 + 2.4;
    const r = size * 0.55;
    ship.current!.position.set(Math.cos(a) * r, 14 + size * 0.12 + Math.sin(live.time.value * 0.7) * 0.4, Math.sin(a) * r);
    ship.current!.rotation.y = -a - Math.PI / 2;
  });
  return (
    <group ref={ship} scale={Math.max(1, size / 40)}>
      <mesh scale={[3.6, 1.35, 1.35]}><sphereGeometry args={[1, 20, 14]} /><meshToonMaterial color="#ff3d81" /></mesh>
      {[1, -1].map((side) => (
        <mesh key={side} position={[0, 0, side * 1.4]} rotation-y={side > 0 ? 0 : Math.PI}>
          <planeGeometry args={[4, 1]} />
          <meshBasicMaterial map={banner} />
        </mesh>
      ))}
      <mesh position={[0, -1.5, 0]}><boxGeometry args={[1.4, 0.45, 0.6]} /><meshBasicMaterial color={INK} /></mesh>
      <mesh position={[-3.5, 0, 0]}><boxGeometry args={[0.9, 2.2, 0.12]} /><meshToonMaterial color="#27d3e0" /></mesh>
      <mesh position={[-3.5, 0, 0]}><boxGeometry args={[0.9, 0.12, 2.2]} /><meshToonMaterial color="#27d3e0" /></mesh>
    </group>
  );
}

const HOVER = 6; // How far above the roof the drone flies.

/** A little drone that hovers over the chosen file and shines a light on it. */
function Spotlight({ file }: { file: Building }) {
  const drone = useRef<THREE.Group>(null);
  const rotors = useRef<THREE.Group>(null);
  const beam = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = live.time.value;
    drone.current!.position.y = file.h + HOVER + Math.sin(t * 2.2) * 0.25;
    drone.current!.rotation.y = Math.sin(t * 0.6) * 0.5 + 0.5;
    rotors.current!.children.forEach((rotor) => { rotor.rotation.y = t * 25; });
    (beam.current!.material as THREE.MeshBasicMaterial).opacity = 0.14 + Math.sin(t * 3) * 0.04;
  });
  const arms = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  return (
    <>
      <mesh ref={beam} position={[file.x, file.h + HOVER / 2 - 0.2, file.z]} raycast={() => null}>
        <cylinderGeometry args={[0.25, 1.6, HOVER - 0.4, 24, 1, true]} />
        <meshBasicMaterial color="#fff3b0" transparent opacity={0.14} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} />
      </mesh>
      <group ref={drone} position={[file.x, file.h + HOVER, file.z]}>
        <mesh scale={[0.9, 0.55, 0.9]}><sphereGeometry args={[1, 20, 14]} /><meshToonMaterial color="#e9e6ff" /></mesh>
        {/* The eye and its lamp. */}
        <mesh position={[0, 0.05, 0.78]}><sphereGeometry args={[0.26, 14, 10]} /><meshBasicMaterial color="#27d3e0" /></mesh>
        <mesh position={[0, -0.55, 0]}><cylinderGeometry args={[0.3, 0.42, 0.25, 14]} /><meshBasicMaterial color="#fff3b0" /></mesh>
        <mesh position={[0, 0.75, 0]}><cylinderGeometry args={[0.04, 0.04, 0.45, 6]} /><meshBasicMaterial color={INK} /></mesh>
        <mesh position={[0, 1.02, 0]}><sphereGeometry args={[0.13, 10, 8]} /><meshBasicMaterial color="#ff3d81" /></mesh>
        {arms.map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x * 0.75, 0.12, z * 0.75]} rotation-y={Math.atan2(x, z)}>
            <boxGeometry args={[0.14, 0.12, 1]} />
            <meshBasicMaterial color={INK} />
          </mesh>
        ))}
        <group ref={rotors}>
          {arms.map(([x, z]) => (
            <mesh key={`${x}${z}`} position={[x * 1.15, 0.32, z * 1.15]}>
              <boxGeometry args={[1.1, 0.05, 0.14]} />
              <meshBasicMaterial color="#ff3d81" />
            </mesh>
          ))}
        </group>
      </group>
    </>
  );
}

export default function Extras({ width, depth, name, selected }: { width: number; depth: number; name: string; selected: Building | null }) {
  return (
    <>
      <Boats width={width} depth={depth} />
      <Blimp name={name} size={Math.max(width, depth)} />
      {selected && <Spotlight key={selected.path} file={selected} />}
    </>
  );
}
