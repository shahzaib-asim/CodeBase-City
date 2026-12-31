import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { live } from './live.ts';
import type { Building } from './layout.ts';
import { IN_COLOR, OUT_COLOR, type Road } from './Roads.tsx';

const FRAME_MS = 33; // About 30 pictures a second is plenty, and easier on the battery.
const MAX_LIGHTS = 24;

/** Keeps the scene redrawing, and sends a light along each road of the selected file. */
export default function Lively({ roads, selected }: { roads: Road[]; selected: Building | null }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    live.on.value = 1;
    const timer = setInterval(() => {
      if (document.hidden) return;
      live.time.value = performance.now() / 1000;
      invalidate();
    }, FRAME_MS);
    return () => {
      clearInterval(timer);
      live.on.value = 0;
      invalidate();
    };
  }, [invalidate]);

  // Only the selected file's roads, so the city is not covered in dots.
  const mine = useMemo(() => roads.filter(([a, b]) => a === selected || b === selected).slice(0, MAX_LIGHTS), [roads, selected]);
  const curves = useMemo(() => {
    return mine.map(([from, to]) => {
      const a = new THREE.Vector3(from.x, from.h + 0.3, from.z);
      const b = new THREE.Vector3(to.x, to.h + 0.3, to.z);
      const middle = a.clone().lerp(b, 0.5);
      // The same arc as the road drawn for a selected file.
      a.y = from.h;
      b.y = to.h;
      middle.y = Math.max(a.y, b.y) + 2 + a.distanceTo(b) * 0.25;
      return new THREE.QuadraticBezierCurve3(a, middle, b);
    });
  }, [mine]);

  const mesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const color = new THREE.Color();
    mine.forEach(([from], i) => mesh.current!.setColorAt(i, color.set(from === selected ? OUT_COLOR : IN_COLOR)));
    if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  }, [mine, selected]);

  const point = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    curves.forEach((curve, i) => {
      // Longer journeys take longer, and each light starts somewhere different.
      const u = (live.time.value / (2 + curve.v0.distanceTo(curve.v2) * 0.12) + i * 0.618) % 1;
      curve.getPoint(u, point.position);
      point.scale.setScalar(Math.sin(Math.PI * u) * 0.8 + 0.4);
      point.updateMatrix();
      mesh.current!.setMatrixAt(i, point.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh key={curves.length} ref={mesh} args={[undefined, undefined, curves.length]} frustumCulled={false} raycast={() => null}>
      <icosahedronGeometry args={[0.3, 1]} />
      <meshBasicMaterial />
    </instancedMesh>
  );
}
