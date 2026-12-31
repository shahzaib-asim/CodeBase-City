import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

// The same scatter every time, so the sea does not jump between visits.
const random = (i: number, n: number) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

function paint(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Ink-dark water with neon reflections. */
const seaTexture = () =>
  paint(256, 256, (g) => {
    g.fillStyle = '#1a0f3d';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 22; i++) {
      g.fillStyle = ['#ff3d81', '#27d3e0', '#5b3fb8', '#5b3fb8'][i % 4];
      g.fillRect(random(i, 1) * 220, random(i, 2) * 250, 10 + random(i, 3) * 34, 3);
    }
  });

/** Comic printing dots for the ground. */
const dotTexture = () =>
  paint(64, 64, (g) => {
    g.fillStyle = '#2b1760';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#6a2f86';
    for (const [x, y] of [[16, 16], [48, 48]]) {
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.fill();
    }
  });

/** A dark tower wall with lit windows. */
const windowsTexture = () =>
  paint(64, 128, (g) => {
    g.fillStyle = '#140b33';
    g.fillRect(0, 0, 64, 128);
    for (let row = 0; row < 7; row++) {
      for (let column = 0; column < 3; column++) {
        const lit = random(row * 3 + column, 5);
        if (lit < 0.4) continue;
        g.fillStyle = lit > 0.82 ? '#ffd23f' : lit > 0.6 ? '#ff3d81' : '#27d3e0';
        g.fillRect(8 + column * 19, 8 + row * 17, 10, 9);
      }
    }
  });

/** A wobbly coastline that always stays outside the rectangle it surrounds. */
function coast(width: number, depth: number, margin: number, seed: number) {
  const points = Array.from({ length: 96 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const wobble = 1 + Math.sin(a * 5 + seed) * 0.35 + Math.sin(a * 11 + seed * 2) * 0.2;
    const extra = margin * Math.max(0.5, wobble);
    // 1.19 rounds the corners while still clearing the rectangle's own corners.
    return new THREE.Vector2(
      Math.sign(c) * Math.sqrt(Math.abs(c)) * ((width / 2) * 1.19 + extra),
      Math.sign(s) * Math.sqrt(Math.abs(s)) * ((depth / 2) * 1.19 + extra),
    );
  });
  return new THREE.Shape(points);
}

/** A flat slab cut to a coastline: one colour or pattern on top, another down the cliff. */
function Slab({ shape, bottom, top, color, side, map, shift = 0 }: { shape: THREE.Shape; bottom: number; top: number; color: string; side: string; map?: THREE.Texture; shift?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[shift, bottom, -shift / 2]} raycast={() => null}>
      <extrudeGeometry args={[shape, { depth: top - bottom, bevelEnabled: false }]} />
      <meshBasicMaterial attach="material-0" color={map ? '#ffffff' : color} map={map ?? null} />
      <meshBasicMaterial attach="material-1" color={side} />
    </mesh>
  );
}

interface Spot { x: number; y: number; z: number; w: number; h: number; d: number }

/** Many copies of one shape, all in one colour unless the children bring their own materials. */
function Many({ spots, color, children }: { spots: Spot[]; color?: string; children: React.ReactNode }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const temp = new THREE.Object3D();
    spots.forEach((s, i) => {
      temp.position.set(s.x, s.y, s.z);
      temp.scale.set(s.w, s.h, s.d);
      temp.updateMatrix();
      mesh.current!.setMatrixAt(i, temp.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh key={spots.length} ref={mesh} args={[undefined, undefined, spots.length]} raycast={() => null}>
      {children}
      {color && <meshBasicMaterial color={color} />}
    </instancedMesh>
  );
}

const SEA = -2;

/** Puts the project on a neon island, in a dark sea dotted with little skylines. */
export default function Surroundings({ width, depth }: { width: number; depth: number }) {
  const size = Math.max(width, depth);
  const margin = Math.max(2.5, size * 0.09);
  // Wider than the camera can ever see, so the sea has no edge when zoomed right out.
  const reach = (size * 2 + 30) * 9;

  const [sea, dots, windows] = useMemo(() => [seaTexture(), dotTexture(), windowsTexture()], []);
  useEffect(() => () => { sea.dispose(); dots.dispose(); windows.dispose(); }, [sea, dots, windows]);
  sea.repeat.set(reach / 9, reach / 9);
  dots.repeat.set(0.6, 0.6);

  const shapes = useMemo(() => ({
    glow: coast(width, depth, margin * 1.9, 1),
    ink: coast(width, depth, margin * 1.45, 1),
    ground: coast(width, depth, margin, 1),
  }), [width, depth, margin]);

  const scenery = useMemo(() => {
    const towers: Spot[] = [], roofs: Spot[] = [], pink: Spot[] = [], cyan: Spot[] = [], ink: Spot[] = [], lamps: Spot[] = [], posts: Spot[] = [];
    const tower = (x: number, ground: number, z: number, w: number, h: number) => {
      towers.push({ x, y: ground + h / 2, z, w, h, d: w });
      roofs.push({ x, y: ground + h + w * 0.06, z, w: w * 1.12, h: w * 0.12, d: w * 1.12 });
    };

    // Street lamps on the strip between the project and the shore.
    for (let i = 0; i < 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const out = margin * 0.35;
      const x = Math.sign(c) * Math.sqrt(Math.abs(c)) * ((width / 2) * 1.19 + out);
      const z = Math.sign(s) * Math.sqrt(Math.abs(s)) * ((depth / 2) * 1.19 + out);
      posts.push({ x, y: 0.3, z, w: 1, h: 1, d: 1 });
      lamps.push({ x, y: 0.85, z, w: 1, h: 1, d: 1 });
    }

    // Skyline islets: close ones are frequent, far ones larger so they still show when zoomed out.
    const inner = Math.hypot(width, depth) / 2 + margin * 4;
    for (let i = 0; i < 170; i++) {
      const a = i * 2.399963;
      const far = inner + (reach * 0.6 - inner) * (i / 170) ** 1.7;
      const x = Math.cos(a) * far;
      const z = Math.sin(a) * far;
      const r = (2 + random(i, 6) * 4) * (1 + (far - inner) / (size + 30) / 2);
      (i % 2 ? pink : cyan).push({ x: x + (i % 2 ? r * 0.08 : -r * 0.08), y: SEA + 0.05, z, w: r * 1.25, h: 0.1, d: r * 1.1 });
      ink.push({ x, y: SEA + 0.25, z, w: r * 1.1, h: 0.5, d: r * 0.95 });
      const count = 3 + Math.floor(random(i, 8) * 3);
      for (let n = 0; n < count; n++) {
        const turn = (n / count) * Math.PI * 2;
        const h = r * (0.35 + random(i, n + 9) * (n === 0 ? 1.3 : 0.6));
        tower(x + Math.cos(turn) * r * 0.45, SEA + 0.5, z + Math.sin(turn) * r * 0.4, r * 0.3, h);
      }
    }
    return { towers, roofs, pink, cyan, ink, lamps, posts };
  }, [width, depth, margin, size, reach]);

  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={SEA} raycast={() => null}>
        <circleGeometry args={[reach, 64]} />
        <meshBasicMaterial map={sea} />
      </mesh>
      {/* Pink and cyan printed slightly out of line, like a comic page. */}
      <Slab shape={shapes.glow} shift={-margin * 0.22} bottom={SEA} top={SEA + 0.1} color="#27d3e0" side="#27d3e0" />
      <Slab shape={shapes.glow} shift={margin * 0.22} bottom={SEA} top={SEA + 0.14} color="#ff3d81" side="#ff3d81" />
      <Slab shape={shapes.ink} bottom={SEA} top={-1.1} color="#0d0820" side="#0d0820" />
      <Slab shape={shapes.ground} bottom={-1.1} top={-0.15} color="#2b1760" side="#ff3d81" map={dots} />

      <Many spots={scenery.pink} color="#ff3d81"><cylinderGeometry args={[1, 1, 1, 6]} /></Many>
      <Many spots={scenery.cyan} color="#27d3e0"><cylinderGeometry args={[1, 1, 1, 6]} /></Many>
      <Many spots={scenery.ink} color="#0d0820"><cylinderGeometry args={[0.9, 1, 1, 6]} /></Many>
      <Many spots={scenery.towers}>
        <boxGeometry />
        {[0, 1, 2, 3, 4, 5].map((face) =>
          face === 2 || face === 3 ? (
            <meshBasicMaterial key={face} attach={`material-${face}`} color="#3a2a78" />
          ) : (
            <meshBasicMaterial key={face} attach={`material-${face}`} map={windows} />
          ),
        )}
      </Many>
      <Many spots={scenery.roofs} color="#5b3fb8"><boxGeometry /></Many>
      <Many spots={scenery.posts} color="#0d0820"><cylinderGeometry args={[0.06, 0.08, 1, 5]} /></Many>
      <Many spots={scenery.lamps} color="#ffd23f"><octahedronGeometry args={[0.2]} /></Many>
    </>
  );
}
