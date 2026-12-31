import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Building } from './layout.ts';

export type Road = [from: Building, to: Building];

function Arc({ from, to, color }: { from: Building; to: Building; color: string }) {
  const geometry = useMemo(() => {
    const a = new THREE.Vector3(from.x, from.h, from.z);
    const b = new THREE.Vector3(to.x, to.h, to.z);
    const middle = a.clone().lerp(b, 0.5);
    middle.y = Math.max(a.y, b.y) + 2 + a.distanceTo(b) * 0.25;
    return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, middle, b), 32, 0.09, 6);
  }, [from, to]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

export const OUT_COLOR = '#ffd23f';
export const IN_COLOR = '#ff3d81';

/** Arcs for the selected file, plus optional faint lines on the ground for every import. */
export default function Roads({ roads, selected, showAll, route }: { roads: Road[]; selected: Building | null; showAll: boolean; route: Building[] | null }) {
  const ground = useMemo(() => {
    const points = roads.flatMap(([a, b]) => [a.x, 0.2, a.z, b.x, 0.2, b.z]);
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  }, [roads]);
  useEffect(() => () => ground.dispose(), [ground]);

  return (
    <>
      {showAll && (
        <lineSegments geometry={ground} raycast={() => null}>
          <lineBasicMaterial color="#27d3e0" transparent opacity={0.45} />
        </lineSegments>
      )}
      {route?.slice(1).map((to, i) => <Arc key={to.path} from={route[i]} to={to} color="#ffffff" />)}
      {!route &&
        selected &&
        roads
          .filter(([a, b]) => a === selected || b === selected)
          .slice(0, 60)
          .map(([a, b]) => <Arc key={`${a.path}>${b.path}`} from={a} to={b} color={a === selected ? OUT_COLOR : IN_COLOR} />)}
    </>
  );
}
