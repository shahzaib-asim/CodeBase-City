import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { GLITCH_SECONDS, onTwos, reducedMotion } from './anim.ts';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// Colour offset towards the edges, halftone dots in the shadows, and sliced "glitch" bands.
const fragmentShader = `
uniform sampler2D map; uniform vec2 size; uniform float glitch; uniform float seed; uniform float boost;
varying vec2 vUv;
void main() {
  vec2 uv = vUv;
  float band = floor(uv.y * 18.0);
  uv.x += glitch * (fract(sin(band * 91.7 + seed) * 4375.5) - 0.5) * 0.12;
  vec2 shift = (vUv - 0.5) * 0.004 * boost + vec2(glitch * 0.025, 0.0);
  vec4 c = vec4(texture2D(map, uv + shift).r, texture2D(map, uv).g, texture2D(map, uv - shift).b, 1.0);
  float light = sqrt(dot(c.rgb, vec3(0.299, 0.587, 0.114)));
  vec2 cell = fract(mat2(0.707, -0.707, 0.707, 0.707) * (vUv * size) / 6.0) - 0.5;
  float dot_ = 1.0 - smoothstep(-0.08, 0.08, length(cell) - 0.42 * (1.0 - light));
  c.rgb *= 1.0 - 0.3 * min(boost, 1.8) * dot_ * step(light, 0.55);
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

/** Draws the scene to a texture, then to the screen through the comic shader. */
export default function Effects({ strong }: { strong: boolean }) {
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const start = useRef(performance.now());
  const pass = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: { map: { value: target.texture }, size: { value: new THREE.Vector2() }, glitch: { value: 0 }, seed: { value: 0 }, boost: { value: 0.6 } },
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    return { target, material, quad, camera: new THREE.Camera() };
  }, []);

  useEffect(() => {
    pass.target.setSize(size.width * dpr, size.height * dpr);
    pass.material.uniforms.size.value.set(size.width, size.height);
  }, [pass, size, dpr]);
  useEffect(() => () => {
    pass.target.dispose();
    pass.material.dispose();
    pass.quad.geometry.dispose();
  }, [pass]);

  // The full comic effect during tours, calmer while exploring.
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    pass.material.uniforms.boost.value = strong ? 2.2 : 0.6;
    invalidate();
  }, [pass, strong, invalidate]);

  // Priority 1 takes over rendering from React Three Fiber.
  useFrame(({ gl, scene, camera, invalidate }) => {
    const t = onTwos((performance.now() - start.current) / 1000);
    const running = !reducedMotion() && t < GLITCH_SECONDS;
    pass.material.uniforms.glitch.value = running ? 1 - t / GLITCH_SECONDS : 0;
    pass.material.uniforms.seed.value = t * 100;
    gl.setRenderTarget(pass.target);
    gl.render(scene, camera);
    gl.setRenderTarget(null);
    gl.render(pass.quad, pass.camera);
    if (running) invalidate();
  }, 1);
  return null;
}
