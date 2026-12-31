import { Line } from '@react-three/drei';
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

const STEPS = 16;

/** Every import as a low arc from roof to roof, so buildings and districts do not hide it. */
function AllRoads({ roads }: { roads: Road[] }) {
  const points = useMemo(
    () => roads.flatMap(([from, to]) => {
      const a = new THREE.Vector3(from.x, from.h + 0.3, from.z);
      const b = new THREE.Vector3(to.x, to.h + 0.3, to.z);
      const middle = a.clone().lerp(b, 0.5);
      middle.y = Math.max(a.y, b.y) + 1 + a.distanceTo(b) * 0.15;
      const curve = new THREE.QuadraticBezierCurve3(a, middle, b).getPoints(STEPS);
      // Line segments come in pairs of ends.
      return curve.slice(1).flatMap((point, i) => [curve[i], point]);
    }),
    [roads],
  );
  return <Line points={points} segments color="#5ff2ff" lineWidth={1.6} transparent opacity={0.75} raycast={() => null} />;
}

/** Arcs for the selected file, plus optional thinner ones for every import. */
export default function Roads({ roads, selected, showAll, route }: { roads: Road[]; selected: Building | null; showAll: boolean; route: Building[] | null }) {
  return (
    <>
      {showAll && roads.length > 0 && <AllRoads roads={roads} />}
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
