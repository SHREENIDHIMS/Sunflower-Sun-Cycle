import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const V2 = THREE.Vector2;
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const GOLDEN = Math.PI * (3 - Math.sqrt(5));   // 137.507° golden angle

// Seeded LCG so every plant can be reproduced from its seed number.
let seed = 2026;
export const rng = {
  reset(s) { seed = (s >>> 0) || 2026; },
  next() { return (seed = (seed * 16807) % 2147483647) / 2147483647; },
  get seed() { return seed; },
};

// Shared state for the plant, sun and atmosphere.
export const L = {
  uT: { value: 0 }, uDay: { value: 0.42 },
  uSunDir: { value: new V3(0.3, 0.8, 0.5).normalize() }, uSunCol: { value: new THREE.Color(1, 0.95, 0.8) },
  uAmb: { value: new THREE.Color(0.3, 0.4, 0.55) }, uBounce: { value: new THREE.Color(0.2, 0.16, 0.1) },
  uFog: { value: new THREE.Color(0.5, 0.6, 0.75) },
  uWind: { value: 0.5 }, uGrow: { value: 1 }, uBloom: { value: 1 }, uRipe: { value: 0 },
  uTrack: { value: 1 }, uBend: { value: new V2() }, uHeadN: { value: new V3(0, 0.4, 1).normalize() },
  uTip: { value: new V3(0, 3.2, 0) }, uPollen: { value: 1 }, uClick: { value: new THREE.Vector4(0, 2, 0, -1e6) },
};
export const SKY = {
  uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uSunGlow: { value: new THREE.Color() }, uNight: { value: 0 },
};

// Common organic lighting: soft wrapped diffuse, subsurface backlight, ground bounce, aerial haze.
export const LIGHT = /* glsl */`
  uniform vec3 uSunDir, uSunCol, uAmb, uBounce, uFog;
  uniform float uT, uWind;
  float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
  }
  vec3 lit(vec3 n, vec3 base, float sss){
    vec3 nn = normalize(n);
    float ndl = dot(nn, uSunDir);
    float wrap = max((ndl + 0.4) / 1.4, 0.0);
    vec3 c = base * (uAmb + uSunCol * (max(ndl, 0.0) * 0.78 + wrap * 0.28) + uBounce * (0.45 - 0.45 * nn.y));
    c += base * uSunCol * pow(max(-ndl, 0.0001), 1.6) * sss;
    return c;
  }
  vec3 haze(vec3 c, vec3 wp){
    return mix(c, uFog, smoothstep(11.0, 34.0, length(wp - cameraPosition)));
  }
`;
