import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V3, V2, sm, TAU, GOLDEN, rng, L, LIGHT } from './core.js';

export const H = 3.15;             // full stem height
export const RAY_N = 34;           // ray florets (cultivated sunflower ~30)
const BRACT_N = 52;                // involucral bracts in two overlapping rows
const DISK_N = 3400;               // disk florets in Vogel/Fibonacci phyllotaxis
const DISK_R = 0.33;               // disk radius
const LEAF_N = 13;                 // alternate true leaves
const POLLEN_N = 420;

// ------------------------------------------------------------------ shared GLSL: stem curve used by both stem and leaves
const DR = DISK_R.toFixed(3);
const CURVE = /* glsl */`
  vec3 stemAt(float h, vec2 bend, float grow, float track, float t, float wind){
    float bw = pow(max(h, 0.0001), 2.1) * track;
    float sway = sin(t * 1.25 + h * 2.6) * 0.028 * wind * pow(max(h, 0.0001), 1.6);
    return vec3(bend.x * bw + sway, ${H.toFixed(3)} * grow * h - length(bend) * bw * bw * 0.26, bend.y * bw + sway * 0.45);
  }
`;

// JS mirror of stemAt() so leaves, head and pollen attach exactly to the deformed stem.
export function stemAt(h, bend, grow, track, t, wind, out = new V3()) {
  const bw = Math.pow(h, 2.1) * track;
  const sway = Math.sin(t * 1.25 + h * 2.6) * 0.028 * wind * Math.pow(h, 1.6);
  return out.set(bend.x * bw + sway, H * grow * h - bend.length() * bw * bw * 0.26, bend.y * bw + sway * 0.45);
}
export function stemTangent(h, bend, grow, track, t, wind, out = new V3()) {
  const e = 0.008, a = stemAt(Math.max(0, h - e), bend, grow, track, t, wind), b = stemAt(Math.min(1, h + e), bend, grow, track, t, wind);
  return out.subVectors(b, a).normalize();
}

function stemGeometry() {
  const SEG = 30, RAD = 14;
  const pos = [], uv = [], hArr = [], idx = [];
  for (let j = 0; j <= SEG; j++) {
    const h = j / SEG;
    const r = (0.095 * (1 - h) + 0.052 * h) * (1 + 0.045 * Math.sin(h * 46));
    for (let i = 0; i <= RAD; i++) {
      const a = i / RAD * TAU;
      pos.push(Math.cos(a) * r, H * h, Math.sin(a) * r);
      uv.push(i / RAD, h);
      hArr.push(h);
    }
  }
  for (let j = 0; j < SEG; j++) for (let i = 0; i < RAD; i++) {
    const a = j * (RAD + 1) + i, b = a + RAD + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hArr, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function leafGeometry() {
  const NU = 14, NV = 28;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    // Cordate (heart-shaped) blade with basal lobes and fine serration.
    const base = Math.sin(Math.pow(v, 0.72) * Math.PI) * (0.31 + 0.13 * Math.exp(-v * 7));
    const serr = 1 + 0.045 * Math.sin(v * 52) * sm(0.06, 0.2, v) * (1 - sm(0.9, 1, v));
    const w = base * serr;
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, s = u * 2 - 1;
      const notch = (1 - sm(0, 0.14, v)) * Math.exp(-s * s * 26) * 0.11;
      const y = 0.17 + v * 0.92 - notch;
      const cup = -0.085 * s * s + 0.055 * Math.sin(v * Math.PI);
      const vein = 0.011 * Math.exp(-Math.abs(s) * 16) * Math.sin(v * Math.PI);
      pos.push(s * w, y, cup + vein);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Petiole (stalk) from origin to blade base, merged so each leaf is one mesh.
  const pet = new THREE.CylinderGeometry(0.011, 0.017, 0.19, 6, 1);
  pet.translate(0, 0.09, 0);
  return mergeGeometries([g, pet], false) || g;
}

function bractGeometry() {
  const NU = 6, NV = 12, len = 0.30;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    const w = 0.058 * Math.sin(Math.pow(v, 0.65) * Math.PI) * (1 - 0.18 * v);
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, s = u * 2 - 1;
      pos.push(s * w, v * len, 0.055 * Math.sin(v * Math.PI) - 0.03 * v * v + 0.012 * (1 - s * s));
      uv.push(u, v);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function petalGeometry() {
  const NU = 12, NV = 22, len = 0.46;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= NV; j++) {
    const v = j / NV;
    const notch = Math.exp(-Math.pow((v - 0.97) / 0.04, 2)) * 0.028;
    // Slender ligule, widest around mid-length, gently tapered to a 3-toothed tip.
    const w = 0.048 * Math.sin(Math.pow(v, 0.58) * Math.PI * 0.995) * (0.68 + 0.42 * v);
    for (let i = 0; i <= NU; i++) {
      const u = i / NU, s = u * 2 - 1;
      const lobes = sm(0.84, 1.0, v) * (Math.exp(-Math.pow((u - 0.30) / 0.055, 2)) + Math.exp(-Math.pow((u - 0.70) / 0.055, 2)));
      const y = v * len - notch * lobes * 1.4;
      const cup = 0.012 * (1 - s * s) * Math.sin(v * Math.PI) + 0.004 * Math.cos(s * Math.PI * 3) * Math.sin(v * Math.PI);
      pos.push(s * w * (1 - 0.22 * lobes), y, cup);
      uv.push(u, v);
    }
  }
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function floretGeometry() {
  // Each disk floret is a slim tubular corolla capped by a small 5-point star;
  // sized to the Vogel spiral spacing so individual florets read clearly.
  const tube = new THREE.CylinderGeometry(0.0052, 0.0072, 0.042, 5, 1, true);
  tube.translate(0, 0.021, 0);
  const star = new THREE.CircleGeometry(0.0105, 5, 0, TAU);
  star.rotateX(-Math.PI / 2); star.translate(0, 0.042, 0);
  tube.setAttribute('aCap', new THREE.BufferAttribute(new Float32Array(tube.attributes.position.count), 1));
  star.setAttribute('aCap', new THREE.BufferAttribute(new Float32Array(star.attributes.position.count).fill(1), 1));
  return mergeGeometries([tube, star], false) || tube;
}

function receptacleGeometry() {
  const RING = 14, RAD = 36;
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= RING; j++) {
    const r = j / RING;
    const rad = r * DISK_R * 1.08;
    const z = 0.085 * Math.cos(r * Math.PI * 0.5) - 0.045;
    for (let i = 0; i <= RAD; i++) {
      const a = i / RAD * TAU;
      pos.push(Math.cos(a) * rad, Math.sin(a) * rad, z);
      uv.push(i / RAD, r);
    }
  }
  for (let j = 0; j < RING; j++) for (let i = 0; i < RAD; i++) {
    const a = j * (RAD + 1) + i, b = a + RAD + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ build the whole plant
export function createSunflower(seed = 2026) {
  rng.reset(seed);
  const group = new THREE.Group();
  const shared = { ...L };

  // ---------------- stem
  const stemMat = new THREE.ShaderMaterial({
    uniforms: { ...shared, uSeed: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind, uGrow, uTrack; uniform vec2 uBend; attribute float aH;
      varying vec2 vUv; varying vec3 vW, vN; varying float vH;
      ${CURVE}
      void main(){
        float h = aH; vec3 p = position;
        p.xz *= mix(0.42, 1.0, smoothstep(0.0, 0.35, uGrow));
        vec3 c0 = stemAt(h, uBend, uGrow, uTrack, uT, uWind);
        vec3 c1 = stemAt(min(1.0, h + 0.01), uBend, uGrow, uTrack, uT, uWind);
        vec3 tang = normalize(c1 - c0 + vec3(0.0001));
        vec3 side = normalize(cross(tang, vec3(0.0, 0.0, 1.0)) + vec3(0.0001, 0.0, 0.0));
        vec3 fwd = normalize(cross(side, tang));
        vec3 radial = side * p.x + fwd * p.z;
        vec3 w = c0 + radial;
        vN = normalize(side * normal.x + fwd * normal.z + tang * normal.y);
        vUv = uv; vH = h; vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `${LIGHT} uniform float uBloom; varying vec2 vUv; varying vec3 vW, vN; varying float vH;
      void main(){
        float fib = n2(vec2(vUv.x * 38.0, vUv.y * 140.0));
        float ridge = sin(vUv.x * 6.28318 * 12.0 + fib * 1.2) * 0.5 + 0.5;
        vec3 base = mix(vec3(0.14, 0.31, 0.075), vec3(0.24, 0.45, 0.115), vH);
        base *= 0.74 + 0.36 * ridge + 0.14 * fib;
        base = mix(base, vec3(0.28, 0.26, 0.13), smoothstep(0.72, 1.0, vH) * (0.35 + 0.35 * uBloom));
        float fine = pow(max(n2(vec2(vUv.x * 110.0, vUv.y * 260.0)), 0.0001), 3.0);
        base += vec3(0.38, 0.44, 0.20) * fine * 0.24;   // fine bristly hairs catching the sun
        vec3 c = lit(normalize(vN), base, 0.28);
        gl_FragColor = vec4(haze(c, vW), 1.0);
      }`,
  });
  const stem = new THREE.Mesh(stemGeometry(), stemMat);
  stem.frustumCulled = false;
  group.add(stem);

  // ---------------- cotyledons (seed leaves, early sprout)
  const cotGeo = new THREE.SphereGeometry(0.11, 12, 8);
  cotGeo.scale(1.0, 0.22, 0.62);
  const cotMat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(normalMatrix * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${LIGHT} varying vec3 vN; varying vec3 vW; void main(){ vec3 c = lit(normalize(vN), vec3(0.36, 0.62, 0.18), 0.6); gl_FragColor = vec4(haze(c, vW), 1.0); }` });
  const cots = [];
  for (let s = -1; s <= 1; s += 2) {
    const m = new THREE.Mesh(cotGeo, cotMat); m.userData.side = s; group.add(m); cots.push(m);
  }

  // ---------------- seed husk at the soil
  const seedMat = new THREE.ShaderMaterial({ uniforms: shared,
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ vN=normalize(normalMatrix*normal); vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${LIGHT} varying vec3 vN; varying vec3 vW; varying vec2 vUv; void main(){ float st = sin(vUv.y*90.0 + n2(vUv*14.0)*4.0); vec3 base=mix(vec3(0.10,0.07,0.05), vec3(0.26,0.20,0.13), smoothstep(-0.4,0.6,st)); gl_FragColor=vec4(haze(lit(normalize(vN),base,0.05),vW),1.0); }` });
  const seedHusk = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), seedMat);
  seedHusk.scale.set(1, 0.55, 1.45); seedHusk.position.set(0.05, -0.015, 0.06);
  group.add(seedHusk);

  // ---------------- alternate true leaves
  const leafGeo = leafGeometry();
  const leafMat = new THREE.ShaderMaterial({ uniforms: { ...shared, uLeafSeed: { value: 0 } }, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind, uLeafSeed; varying vec2 vUv; varying vec3 vW, vN;
      void main(){
        vec3 p = position;
        float flutter = sin(uT * (1.7 + uLeafSeed) + uv.y * 3.2 + uLeafSeed * 9.0) * 0.045 * uWind * smoothstep(0.15, 1.0, uv.y);
        p.z += flutter; p.y += flutter * 0.25;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vN = normalize(mat3(modelMatrix) * normal); vUv = uv; vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `${LIGHT} uniform float uLeafSeed; varying vec2 vUv; varying vec3 vW, vN;
      void main(){
        float u = vUv.x, v = vUv.y, s = u * 2.0 - 1.0;
        // midrib + branching lateral veins + fine reticulation
        float mid = exp(-abs(s) * 26.0) * (1.0 - smoothstep(0.88, 1.0, v));
        float vl = abs(fract((v * 7.5 - abs(s) * 2.4 + uLeafSeed) * 1.0) - 0.5);
        float lateral = smoothstep(0.08, 0.0, vl) * smoothstep(0.10, 0.30, v) * (1.0 - smoothstep(0.65, 0.98, abs(s)));
        float vein = clamp(mid * 1.1 + lateral * 0.55, 0.0, 1.0);
        float hair = n2(vec2(u * 90.0, v * 120.0));
        float mottle = n2(vec2(u * 7.0 + uLeafSeed * 5.0, v * 9.0));
        vec3 green = mix(vec3(0.13, 0.30, 0.07), vec3(0.26, 0.46, 0.12), mottle);
        green = mix(green, vec3(0.38, 0.55, 0.20), vein * 0.5);
        green += vec3(0.06, 0.08, 0.02) * hair;
        float margin = smoothstep(0.82, 1.0, abs(s));
        green *= 1.0 - margin * 0.18;
        vec3 c = lit(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), green, 0.65);
        gl_FragColor = vec4(haze(c, vW), 1.0);
      }`,
  });
  const leaves = [];
  for (let i = 0; i < LEAF_N; i++) {
    const h = 0.13 + i * 0.061;
    const mat = leafMat.clone();
    mat.uniforms = { ...shared, uLeafSeed: { value: rng.next() } };
    const mesh = new THREE.Mesh(leafGeo, mat);
    mesh.userData = { h, az: i * GOLDEN, size: 0.55 + rng.next() * 0.22, roll: (rng.next() - 0.5) * 0.55, seed: rng.next() };
    mesh.frustumCulled = false;
    group.add(mesh); leaves.push(mesh);
  }

  // ---------------- head assembly (local +Z is the face of the flower)
  const head = new THREE.Group(); head.frustumCulled = false; group.add(head);

  const recMat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vW, vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vN=normalize(mat3(modelMatrix)*normal); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${LIGHT} uniform float uBloom, uRipe; varying vec2 vUv; varying vec3 vW, vN;
      void main(){
        float n = n2(vUv * vec2(28.0, 18.0));
        vec3 green = vec3(0.16, 0.28, 0.08) * (0.85 + 0.3 * n);
        vec3 brown = mix(vec3(0.075, 0.045, 0.022), vec3(0.04, 0.028, 0.018), uRipe) * (0.8 + 0.4 * n);
        vec3 base = mix(green, brown, smoothstep(0.15, 0.75, uBloom));
        gl_FragColor = vec4(haze(lit(normalize(vN), base, 0.05), vW), 1.0);
      }` });
  head.add(new THREE.Mesh(receptacleGeometry(), recMat));

  // involucral bracts (green phyllaries wrapping the bud, spreading open at anthesis)
  const brGeo = bractGeometry();
  const brAttr = new Float32Array(BRACT_N * 4);
  for (let i = 0; i < BRACT_N; i++) {
    const row = i < 28 ? 0 : 1;
    const j = row === 0 ? i : i - 28;
    const n = row === 0 ? 28 : 24;
    brAttr.set([j / n * TAU + row * 0.11 + (rng.next() - 0.5) * 0.05, row, rng.next(), 0], i * 4);
  }
  brGeo.setAttribute('aBr', new THREE.InstancedBufferAttribute(brAttr, 4));
  const brMat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind, uGrow, uBloom, uRipe; attribute vec4 aBr;
      varying vec2 vUv; varying vec3 vW, vN; varying float vSeed, vRow;
      void main(){
        float ang = aBr.x, row = aBr.y, seed = aBr.z;
        float open = smoothstep(0.04, 0.62, uBloom - row * 0.12 - seed * 0.08);
        float phi = mix(-0.62, 1.72 + seed * 0.12, open);    // closed dome over bud -> modest collar behind rays
        float len = mix(0.80, 0.55 + row * 0.08, smoothstep(0.18, 0.7, uGrow));
        vec3 rad = vec3(cos(ang), sin(ang), 0.0), tang = vec3(-sin(ang), cos(ang), 0.0), z = vec3(0.0, 0.0, 1.0);
        vec3 base = rad * (${DR} * (0.92 + row * 0.10)) + z * (-0.030 - row * 0.040);
        vec3 dir = normalize(rad * sin(phi) + z * cos(phi) - rad * 0.22 * (1.0 - open) * uv.y);
        vec3 nrm = rad * cos(phi) - z * sin(phi);
        vec3 p = position * len;
        p.y *= mix(1.05, 1.0, open);
        float w = sin(uT * 1.9 + seed * 19.0) * 0.012 * uWind * uv.y;
        vec3 wpos = base + dir * p.y + tang * p.x + nrm * (p.z + w);
        vec3 nloc = normalize(nrm * normal.z + tang * normal.x + dir * normal.y);
        vec4 wp = modelMatrix * vec4(wpos, 1.0);
        vN = normalize(mat3(modelMatrix) * nloc);
        vUv = uv; vSeed = seed; vRow = row; vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${LIGHT} uniform float uRipe; varying vec2 vUv; varying vec3 vW, vN; varying float vSeed, vRow;
      void main(){
        float ridge = exp(-abs(vUv.x - 0.5) * 14.0);
        float fuzz = n2(vUv * vec2(45.0, 70.0) + vSeed * 7.0);
        vec3 base = mix(vec3(0.15, 0.30, 0.08), vec3(0.27, 0.44, 0.13), fuzz + vRow * 0.15);
        base = mix(base, vec3(0.30, 0.33, 0.12), ridge * 0.35);
        base = mix(base, vec3(0.30, 0.24, 0.13), smoothstep(0.65, 1.0, vUv.y) * 0.35);
        base = mix(base, base * vec3(0.75, 0.62, 0.45), uRipe * 0.7);
        gl_FragColor = vec4(haze(lit(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), base, 0.35), vW), 1.0);
      }`,
  });
  const bracts = new THREE.InstancedMesh(brGeo, brMat, BRACT_N);
  bracts.frustumCulled = false; head.add(bracts);

  // ray florets (showy yellow ligules with 3-lobed notched tips)
  const rayGeo = petalGeometry();
  const rayAttr = new Float32Array(RAY_N * 4);
  for (let i = 0; i < RAY_N; i++) {
    const row = i % 2;
    const ang = Math.floor(i / 2) / (RAY_N / 2) * TAU + row * (TAU / RAY_N) + (rng.next() - 0.5) * 0.035;
    rayAttr.set([ang, row, rng.next(), 0], i * 4);
  }
  rayGeo.setAttribute('aRay', new THREE.InstancedBufferAttribute(rayAttr, 4));
  const rayMat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind, uGrow, uBloom, uRipe; attribute vec4 aRay;
      varying vec2 vUv; varying vec3 vW, vN; varying float vSeed, vOpen;
      void main(){
        float ang = aRay.x, row = aRay.y, seed = aRay.z;
        float open = clamp((uBloom - 0.12 - seed * 0.22 - row * 0.06) / 0.62, 0.0, 1.0);
        open = open * open * (3.0 - 2.0 * open);
        float phi = mix(-0.42, 1.36 + (seed - 0.5) * 0.22 + uRipe * 0.26, open);
        float size = mix(0.18, 0.85 + seed * 0.26 + row * 0.06, smoothstep(0.32, 0.85, uGrow));
        vec3 rad = vec3(cos(ang), sin(ang), 0.0), tang = vec3(-sin(ang), cos(ang), 0.0), z = vec3(0.0, 0.0, 1.0);
        vec3 base = rad * (${DR} * 0.93 - row * 0.03) + z * (0.018 - row * 0.012);
        vec3 dir = rad * sin(phi) + z * cos(phi);
        vec3 nrm = rad * cos(phi) - z * sin(phi);
        vec3 p = position; p.y *= size; p.x *= mix(0.35, 1.0, open);
        float flutter = sin(uT * 2.1 + ang * 3.0 + seed * 12.0) * 0.022 * uWind * p.y;
        vec3 wpos = base + dir * p.y + tang * (p.x + flutter) + nrm * p.z;
        vec3 nloc = normalize(nrm * normal.z + tang * normal.x + dir * normal.y);
        vec4 wp = modelMatrix * vec4(wpos, 1.0);
        vN = normalize(mat3(modelMatrix) * nloc);
        vUv = uv; vSeed = seed; vOpen = open; vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${LIGHT} uniform float uRipe; varying vec2 vUv; varying vec3 vW, vN; varying float vSeed, vOpen;
      void main(){
        float u = vUv.x, v = vUv.y, s = u * 2.0 - 1.0;
        float striation = sin(u * 46.0 + sin(v * 6.0) * 1.5 + vSeed * 10.0) * 0.5 + 0.5;
        float micro = n2(vec2(u * 65.0, v * 100.0) + vSeed * 9.0);
        vec3 amber = vec3(0.52, 0.19, 0.002), gold = vec3(0.68, 0.34, 0.006), tip = vec3(0.80, 0.46, 0.016);
        vec3 base = mix(amber, gold, smoothstep(0.0, 0.48, v));
        base = mix(base, tip, smoothstep(0.62, 1.0, v) * 0.55);
        base *= 0.86 + 0.16 * striation + 0.08 * micro;
        base += vec3(0.08, 0.05, 0.0) * exp(-abs(s) * 6.0) * (1.0 - v * 0.5);
        base = mix(base, base * vec3(0.72, 0.52, 0.30), uRipe * (0.45 + 0.35 * v));
        vec3 c = lit(normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), base, 0.42);
        c += vec3(0.42, 0.22, 0.01) * pow(max(dot(normalize(vN), uSunDir), 0.0001), 3.0) * 0.10 * vOpen;
        gl_FragColor = vec4(haze(c, vW), 1.0);
      }`,
  });
  const rays = new THREE.InstancedMesh(rayGeo, rayMat, RAY_N);
  rays.frustumCulled = false; head.add(rays);

  // disk florets (Vogel spiral / Fibonacci parastichies, anthesis wave from rim inward)
  const flGeo = floretGeometry();
  const flAttr = new Float32Array(DISK_N * 4);
  for (let i = 0; i < DISK_N; i++) {
    const rn = Math.sqrt((i + 0.5) / DISK_N);
    const th = i * GOLDEN + (rng.next() - 0.5) * 0.018;
    flAttr.set([rn, th, rng.next(), 0], i * 4);
  }
  flGeo.setAttribute('aFl', new THREE.InstancedBufferAttribute(flAttr, 4));
  const flMat = new THREE.ShaderMaterial({ uniforms: shared, side: THREE.DoubleSide,
    vertexShader: `uniform float uT, uWind, uGrow, uBloom, uRipe; attribute vec4 aFl; attribute float aCap;
      varying vec2 vUv; varying vec3 vW, vN; varying float vRn, vSeed, vOpen, vCap;
      void main(){
        float rn = aFl.x, th = aFl.y, seed = aFl.z;
        float r = rn * ${DR} * 0.96;
        float open = clamp((uBloom * 1.45 - (1.0 - rn) * 0.95 - 0.05 + (seed - 0.5) * 0.07) / 0.32, 0.0, 1.0);
        float whorl = sin(rn * 34.0) * 0.07;    // circadian pseudowhorl banding
        open = clamp(open + whorl, 0.0, 1.0);
        open = open * open * (3.0 - 2.0 * open);
        vec3 base = vec3(cos(th) * r, sin(th) * r, 0.085 * cos(rn * 1.570796) - 0.026);
        vec3 nrm = normalize(vec3(cos(th) * rn * 0.35, sin(th) * rn * 0.35, 1.0));
        vec3 tang = vec3(-sin(th), cos(th), 0.0);
        float sc = mix(0.35, 1.0, smoothstep(0.35, 0.8, uGrow)) * mix(0.62, 1.06, open) * (0.9 + seed * 0.2);
        float sway = sin(uT * 2.7 + th * 4.0 + seed * 11.0) * 0.005 * uWind * open;
        vec3 p = position * sc;
        vec3 wpos = base + nrm * p.y + tang * (p.x + sway) + cross(nrm, tang) * p.z;
        vec3 nloc = normalize(nrm * normal.y + tang * normal.x + cross(nrm, tang) * normal.z);
        vec4 wp = modelMatrix * vec4(wpos, 1.0);
        vN = normalize(mat3(modelMatrix) * nloc);
        vUv = uv; vRn = rn; vSeed = seed; vOpen = open; vCap = aCap; vW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${LIGHT} uniform float uRipe; varying vec2 vUv; varying vec3 vW, vN; varying float vRn, vSeed, vOpen, vCap;
      void main(){
        vec2 c = vUv - 0.5;
        float ang = atan(c.y, c.x);
        float star = 0.5 + 0.5 * cos(ang * 5.0);
        float grain = n2(vec2(vRn * 80.0, vSeed * 50.0));
        // ripening advances from the rim inward, turning open florets into dark striped achenes
        float ripe = clamp((uRipe * 1.4 - (1.0 - vRn) * 0.55) / 0.5, 0.0, 1.0);
        vec3 tube = mix(vec3(0.085, 0.095, 0.028), vec3(0.24, 0.11, 0.018), vOpen);
        vec3 capCol = mix(vec3(0.11, 0.09, 0.028), mix(vec3(0.42, 0.17, 0.012), vec3(0.82, 0.45, 0.025), 0.45 + 0.55 * star), vOpen);
        capCol += vec3(0.22, 0.15, 0.01) * vOpen * grain * 0.45;   // pollen dust
        vec3 achene = mix(vec3(0.13, 0.075, 0.035), vec3(0.04, 0.028, 0.018), star) * (0.75 + 0.5 * grain);
        vec3 base = mix(tube, capCol, vCap);
        base = mix(base, achene, ripe * (0.5 + 0.5 * vCap));
        gl_FragColor = vec4(haze(lit(normalize(vN), base, 0.12), vW), 1.0);
      }`,
  });
  const disk = new THREE.InstancedMesh(flGeo, flMat, DISK_N);
  disk.frustumCulled = false; head.add(disk);

  // ---------------- pollen motes drifting around the bloom
  const pp = new Float32Array(POLLEN_N * 3), pr = new Float32Array(POLLEN_N * 3);
  for (let i = 0; i < POLLEN_N; i++) {
    const a = rng.next() * TAU, r = 0.08 + rng.next() * 0.62;
    pp.set([Math.cos(a) * r, Math.sin(a) * r, 0.05 + rng.next() * 0.3], i * 3);
    pr.set([rng.next(), rng.next(), rng.next()], i * 3);
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  pGeo.setAttribute('aP', new THREE.BufferAttribute(pr, 3));
  const pMat = new THREE.ShaderMaterial({ uniforms: { ...shared, uPx: { value: 1 } }, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT, uPx, uWind, uBloom, uPollen, uRipe; uniform vec4 uClick; attribute vec3 aP;
      varying float vA; varying vec3 vC;
      void main(){
        vec3 p = position;
        p += vec3(sin(uT * (0.5 + aP.x) + aP.y * 20.0), cos(uT * (0.4 + aP.y) + aP.z * 20.0), sin(uT * 0.6 + aP.x * 15.0)) * 0.12;
        p.z += fract(uT * (0.04 + aP.z * 0.05) + aP.x) * 0.45;
        float age = uT - uClick.w;
        if (age >= 0.0 && age < 1.4) {
          vec3 d = p - uClick.xyz;
          p += normalize(d + vec3(0.001)) * exp(-age * 1.8) * age * 1.2;
        }
        vA = uPollen * smoothstep(0.25, 0.85, uBloom) * (1.0 - uRipe * 0.8) * (0.25 + 0.75 * aP.y);
        vC = mix(vec3(1.0, 0.78, 0.18), vec3(1.0, 0.96, 0.62), aP.x);
        vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.0);
        gl_PointSize = (1.4 + aP.z * 1.8) * uPx * 6.0 / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5); float m = smoothstep(0.5, 0.0, d); if (vA * m < 0.01) discard; gl_FragColor = vec4(vC, vA * m * 0.75); }` });
  const pollen = new THREE.Points(pGeo, pMat);
  pollen.frustumCulled = false; head.add(pollen);

  // ---------------- per-frame CPU placement of leaves, cotyledons and head
  const _p = new V3(), _t = new V3(), _bx = new V3(), _bz = new V3(), _rad = new V3(), _sunP = new V3();
  const _rx = new V3(), _ry = new V3(), _mat = new THREE.Matrix4();
  const up = new V3(0, 1, 0), camRight = new V3(1, 0, 0);
  const tmpN = new V3(), tmpQ = new THREE.Quaternion(), spin = new THREE.Quaternion();

  function update() {
    const t = L.uT.value, grow = L.uGrow.value, bend = L.uBend.value, track = L.uTrack.value, wind = L.uWind.value;
    // head sits exactly at deformed stem tip and faces the tracked normal with a stable upright basis
    stemAt(1, bend, grow, track, t, wind, L.uTip.value);
    head.position.copy(L.uTip.value);
    const n = L.uHeadN.value;
    _rx.crossVectors(up, n);
    if (_rx.lengthSq() < 0.01) _rx.copy(camRight);
    _rx.normalize();
    _ry.crossVectors(n, _rx).normalize();
    _mat.makeBasis(_rx, _ry, n);
    head.quaternion.setFromRotationMatrix(_mat);
    const headScale = sm(0.30, 0.62, grow) * 0.88;
    head.scale.setScalar(Math.max(0.001, headScale));
    head.visible = grow > 0.30;

    // cotyledons: unfold early, shrivel as true leaves take over
    const cotGrow = sm(0.02, 0.14, grow) * (1 - sm(0.38, 0.62, grow));
    for (const m of cots) {
      m.visible = cotGrow > 0.02;
      stemAt(0.06, bend, grow, track, t, wind, _p);
      m.position.copy(_p).addScaledVector(camRight, m.userData.side * 0.11 * cotGrow);
      m.position.y += 0.03;
      m.rotation.set(0.25, 0, m.userData.side * -0.35);
      m.scale.setScalar(Math.max(0.001, cotGrow));
    }
    seedHusk.visible = grow < 0.16;

    // leaves emerge along the stem and tilt toward the sun (diaheliotropism)
    for (const m of leaves) {
      const d = m.userData;
      const g = sm(d.h - 0.04, d.h + 0.14, grow);
      m.visible = g > 0.02;
      if (!m.visible) continue;
      stemAt(d.h, bend, grow, track, t, wind, _p);
      stemTangent(d.h, bend, grow, track, t, wind, _t);
      // golden-angle phyllotaxis around the stem, each blade angled up and slightly sunward
      _bx.crossVectors(_t, up);
      if (_bx.lengthSq() < 0.01) _bx.copy(camRight);
      _bx.normalize();
      _bz.crossVectors(_bx, _t).normalize();
      _rad.copy(_bx).multiplyScalar(Math.cos(d.az)).addScaledVector(_bz, Math.sin(d.az)).normalize();
      _sunP.copy(L.uSunDir.value).addScaledVector(_t, -L.uSunDir.value.dot(_t));
      if (_sunP.lengthSq() > 0.001) _sunP.normalize(); else _sunP.copy(_rad);
      tmpN.copy(_rad).multiplyScalar(0.84).addScaledVector(_t, 0.52).addScaledVector(_sunP, 0.12).normalize();
      tmpQ.setFromUnitVectors(up, tmpN);
      spin.setFromAxisAngle(up, d.roll);
      tmpQ.multiply(spin);
      m.quaternion.copy(tmpQ);
      m.position.copy(_p);
      m.scale.setScalar(Math.max(0.001, g * d.size));
    }
  }

  function setQuality(i) {
    disk.count = [900, 1600, 2500, DISK_N][i];
    pollen.geometry.setDrawRange(0, [120, 220, 320, POLLEN_N][i]);
    pMat.uniforms.uPx.value = Math.min(window.devicePixelRatio || 1, 1.5);
  }

  return { group, head, stem, leaves, update, setQuality, radius: DISK_R };
}
