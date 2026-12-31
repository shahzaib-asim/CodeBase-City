import { useMemo } from 'react';
import * as THREE from 'three';
import { live } from './live.ts';

// Drawn around the camera and behind everything, so it is never nearer or farther as you zoom.
const vertexShader = `
varying vec3 ray;
void main() {
  ray = position;
  gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
}`;

// A pink glow on the horizon fading to deep blue, with stars, faint galaxies, planets and a comic moon.
const fragmentShader = `
uniform vec3 low; uniform vec3 high; uniform vec3 moonColor; uniform vec3 pink; uniform vec3 cyan;
uniform float liveTime; uniform float liveOn;
varying vec3 ray;

float disc(vec3 d, vec3 centre, float radius) {
  return smoothstep(radius + 0.002, radius, distance(d, normalize(centre)));
}

// Stars in a grid of small cells, a chance of one in each.
float stars(vec3 d, float scale, float rare, float size) {
  vec3 cell = floor(d * scale);
  float chance = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  return step(rare, chance) * smoothstep(size, 0.05, length(fract(d * scale) - 0.5));
}

// Where a ray falls on a flat picture facing us from the given direction.
vec2 facing(vec3 d, vec3 centre) {
  vec3 c = normalize(centre);
  vec3 right = normalize(cross(c, vec3(0.0, 1.0, 0.0)));
  return dot(d, c) > 0.0 ? vec2(dot(d, right), dot(d, cross(right, c))) : vec2(10.0);
}

// A faint two-armed spiral, seen at a slant.
vec3 galaxy(vec3 colour, vec3 d, vec3 centre, float radius, float tilt, vec3 tint) {
  vec2 p = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * facing(d, centre) * vec2(1.0, 2.2) / radius;
  float r = length(p);
  float arms = 0.5 + 0.5 * cos(2.0 * atan(p.y, p.x) - r * 9.0);
  float glow = exp(-r * r * 2.2) * (0.25 + 0.75 * arms) + exp(-r * r * 30.0);
  return mix(colour, tint, clamp(glow, 0.0, 1.0) * 0.75);
}

// A small planet, lit from one side, with an optional ring passing in front.
vec3 planet(vec3 colour, vec3 d, vec3 centre, float radius, vec3 tint, float ring) {
  vec2 p = facing(d, centre) / radius;
  float body = smoothstep(1.04, 0.96, length(p));
  float shade = smoothstep(0.2, 0.5, length(p - vec2(-0.45, 0.35)) - 0.7);
  float stripe = step(0.55, fract(p.y * 2.2 + p.x * 0.4));
  colour = mix(colour, tint * (1.0 - 0.35 * shade) * (1.0 - 0.12 * stripe), body);
  float loop = length(vec2(p.x + p.y * 0.35, (p.y - p.x * 0.35) * 3.2));
  float band = smoothstep(1.45, 1.55, loop) * smoothstep(2.05, 1.95, loop) * ring;
  float infront = step(p.y - p.x * 0.35, 0.0);
  return mix(colour, cyan, band * max(infront, 1.0 - body));
}

void main() {
  vec3 d = normalize(ray);
  vec3 colour = mix(low, high, smoothstep(0.0, 0.32, d.y));

  float above = smoothstep(0.04, 0.16, d.y);
  colour = galaxy(colour, d, vec3(-0.55, 0.25, -0.83), 0.08, 0.5, vec3(0.45, 0.35, 1.0));
  colour = galaxy(colour, d, vec3(0.95, 0.24, 0.45), 0.11, -0.6, pink);
  colour = galaxy(colour, d, vec3(-0.75, 0.27, 0.66), 0.08, 1.1, cyan);
  float small = stars(d, 110.0, 0.982, 0.3);
  float large = stars(d, 55.0, 0.993, 0.22);
  colour = mix(colour, vec3(1.0), clamp(small * 0.55 + large * 0.9, 0.0, 1.0) * above);

  colour = planet(colour, d, vec3(-0.23, 0.1, -0.97), 0.024, vec3(0.95, 0.35, 0.12), 1.0);
  colour = planet(colour, d, vec3(-0.96, 0.22, -0.1), 0.034, vec3(0.1, 0.55, 0.6), 0.0);
  colour = planet(colour, d, vec3(0.55, 0.18, 0.82), 0.022, vec3(0.45, 0.2, 0.8), 1.0);

  vec3 moon = vec3(-0.34, 0.17, -0.92);
  colour = mix(colour, cyan, disc(d, moon + vec3(-0.008, 0.0, 0.0), 0.043));
  colour = mix(colour, pink, disc(d, moon + vec3(0.008, -0.004, 0.0), 0.043));
  float face = disc(d, moon, 0.043);
  float craters = max(max(disc(d, moon + vec3(0.018, 0.016, 0.0), 0.014), disc(d, moon + vec3(-0.022, -0.012, 0.0), 0.01)), disc(d, moon + vec3(0.006, -0.028, 0.0), 0.007));
  colour = mix(colour, moonColor * (1.0 - 0.2 * craters), face);

  // Lively style: drifting clouds low down, and now and then a shooting star.
  float turn = atan(d.x, d.z) + liveTime * 0.008;
  float puff = sin(turn * 7.0) + sin(turn * 17.0 + d.y * 40.0) * 0.6 + sin(turn * 31.0 - d.y * 90.0) * 0.3;
  float cloud = smoothstep(0.5, 1.6, puff) * smoothstep(0.02, 0.07, d.y) * smoothstep(0.2, 0.09, d.y);
  colour = mix(colour, mix(pink, high, 0.55), cloud * 0.55 * liveOn);

  float shot = floor(liveTime / 2.5);
  float age = fract(liveTime / 2.5) * 2.5;
  float where = fract(sin(shot * 12.9898) * 43758.5453) * 6.2832;
  vec3 start = vec3(sin(where), 0.2 + fract(where * 3.7) * 0.1, cos(where));
  vec2 p = facing(d, start) + vec2(age * 0.22 - 0.1, age * 0.08);
  vec2 along = normalize(vec2(-0.22, -0.08));
  float behind = dot(p, -along);
  float off = abs(p.x * along.y - p.y * along.x);
  float streak = step(0.0, behind) * smoothstep(0.09, 0.0, behind) * smoothstep(0.0022, 0.0004, off) * step(age, 0.9);
  colour = mix(colour, vec3(1.0), streak * liveOn);

  gl_FragColor = vec4(colour, 1.0);
}`;

export default function Sky() {
  const uniforms = useMemo(() => ({
    low: { value: new THREE.Color('#8a2f7d') },
    high: { value: new THREE.Color('#120a30') },
    moonColor: { value: new THREE.Color('#ffe9a8') },
    pink: { value: new THREE.Color('#ff3d81') },
    cyan: { value: new THREE.Color('#27d3e0') },
    liveTime: live.time,
    liveOn: live.on,
  }), []);
  return (
    <mesh renderOrder={-1} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[10, 32, 16]} />
      <shaderMaterial vertexShader={vertexShader} fragmentShader={fragmentShader} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} depthTest={false} />
    </mesh>
  );
}
