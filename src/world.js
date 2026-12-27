import * as THREE from 'three';
import { V3, sm, TAU, rng, L, SKY } from './core.js';

// ------------------------------------------------------------------ sky dome & moving sun
export function createSky() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...L, ...SKY }, side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform vec3 uSunDir, uZen, uHor, uSunGlow; uniform float uNight, uT;
      varying vec3 vD;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*n2(p); p*=2.03; a*=0.5; } return s; }
      void main(){
        vec3 d = normalize(vD);
        float h = clamp(d.y, -0.25, 1.0);
        vec3 col = mix(uHor, uZen, pow(max(h, 0.0001), 0.55));
        // warm horizon band near the sun
        float sd = max(dot(d, uSunDir), 0.0001);
        col += uSunGlow * pow(sd, 5.0) * 0.65;
        col += uSunGlow * pow(sd, 48.0) * 0.75;
        // soft drifting high clouds
        vec2 cuv = d.xz / (max(d.y, 0.08) + 0.24);
        float cl = fbm(cuv * 1.35 + vec2(uT * 0.012, 0.0));
        float cl2 = fbm(cuv * 2.8 - vec2(uT * 0.018, 0.0));
        float cloud = smoothstep(0.52, 0.82, cl * 0.7 + cl2 * 0.3) * smoothstep(0.0, 0.22, d.y);
        vec3 cloudCol = mix(vec3(0.55, 0.58, 0.68), vec3(1.0, 0.88, 0.72), pow(sd, 2.0) * 0.75 + (1.0 - uNight) * 0.15);
        col = mix(col, cloudCol * (0.35 + 0.65 * (1.0 - uNight)), cloud * 0.45);
        // stars at night
        if (uNight > 0.01 && d.y > 0.02) {
          vec2 sg = floor(d.xz / (d.y + 0.35) * 160.0);
          float st = step(0.9965, h21(sg)) * (0.5 + 0.5 * sin(uT * 2.0 + h21(sg + 3.0) * 30.0));
          col += vec3(0.8, 0.9, 1.0) * st * uNight * smoothstep(0.02, 0.3, d.y);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 40, 24), mat);
  sky.frustumCulled = false;
  return sky;
}

export function createSunDisc() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.SphereGeometry(1.15, 24, 16), new THREE.ShaderMaterial({
    uniforms: { ...L, ...SKY }, transparent: true, depthWrite: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uNight; varying vec3 vN; varying vec3 vV; void main(){ float f=max(dot(vN,vV),0.0001); vec3 c=mix(vec3(1.0,0.62,0.24), vec3(1.0,0.98,0.84), pow(f,0.6)); gl_FragColor=vec4(c*1.7,(1.0-uNight)*smoothstep(0.0,0.35,f)); }`,
  }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.ShaderMaterial({
    uniforms: { ...L, ...SKY }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 uSunGlow; uniform float uNight; varying vec2 vUv; void main(){ float d=length(vUv-0.5)*2.0; float a=pow(max(1.0-d,0.0001),2.6)*0.45 + exp(-d*d*18.0)*0.35; gl_FragColor=vec4(uSunGlow*1.3, a*(1.0-uNight)); }`,
  }));
  halo.name = 'halo';
  g.add(core, halo);
  g.frustumCulled = false;
  return g;
}

// ------------------------------------------------------------------ planted garden bed
export function createGround() {
  const g = new THREE.Group();

  // Broad soil/meadow disc with a darker, damp planting mound at the centre.
  const soil = new THREE.Mesh(new THREE.CircleGeometry(26, 72), new THREE.ShaderMaterial({
    uniforms: { ...L },
    vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `
      uniform vec3 uSunCol, uAmb, uFog; uniform float uNight;
      varying vec3 vW;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<4;i++){ s+=a*n2(p); p*=2.1; a*=0.5; } return s; }
      void main(){
        vec2 p = vW.xz; float r = length(p);
        float grain = fbm(p * 7.0), grit = n2(p * 65.0);
        float bed = 1.0 - smoothstep(0.55, 1.25, r);
        float mound = 1.0 - smoothstep(0.25, 0.85, r);
        vec3 earth = mix(vec3(0.085,0.055,0.035), vec3(0.145,0.095,0.055), grain);
        earth *= 0.82 + 0.30 * grit;
        earth = mix(earth, vec3(0.052,0.034,0.022), mound * 0.5);   // damp soil at roots
        // Muted, softly defocused distant meadow so the vivid plant silhouette stands out.
        vec3 meadow = mix(vec3(0.048,0.072,0.038), vec3(0.095,0.125,0.058), fbm(p * 0.55));
        meadow = mix(meadow, vec3(0.075,0.105,0.075), smoothstep(6.0, 22.0, r) * 0.55);
        vec3 base = mix(meadow, earth, bed);
        // soft contact shadow under the plant
        float sh = exp(-dot(p*vec2(1.0,1.15), p*vec2(1.0,1.15)) * 1.7);
        base *= 1.0 - sh * 0.5;
        vec3 col = base * (uAmb * 1.1 + uSunCol * 0.72 * (1.0 - uNight));
        col = mix(col, uFog, smoothstep(10.0, 25.0, r));
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = -0.02;
  g.add(soil);

  // Small raised soil mound right at the base of the stem.
  const moundGeo = new THREE.SphereGeometry(0.62, 24, 12, 0, TAU, 0, Math.PI / 2);
  moundGeo.scale(1, 0.19, 1);
  const mound = new THREE.Mesh(moundGeo, new THREE.ShaderMaterial({
    uniforms: { ...L },
    vertexShader: `varying vec3 vW; varying vec3 vN; varying vec2 vUv; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform vec3 uSunCol,uAmb; uniform float uNight; varying vec3 vW,vN; varying vec2 vUv;
      float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
      void main(){ float g=n2(vW.xz*28.0)*0.6 + n2(vW.xz*90.0)*0.4; vec3 base=mix(vec3(0.06,0.039,0.023),vec3(0.13,0.086,0.049),g); base*=0.85+0.25*n2(vUv*40.0); vec3 c=base*(uAmb+uSunCol*max(dot(normalize(vN),normalize(vec3(0.3,0.9,0.4))),0.0)*0.8*(1.0-uNight)); gl_FragColor=vec4(c,1.0); }`,
  }));
  mound.position.y = -0.015;
  g.add(mound);

  // Pebbles scattered around the planting bed.
  rng.reset(771);
  const pebGeo = new THREE.IcosahedronGeometry(1, 1);
  const pebMat = new THREE.MeshStandardMaterial({ color: 0x6f6658, roughness: 0.95, metalness: 0 });
  const pebbles = new THREE.InstancedMesh(pebGeo, pebMat, 90);
  const dm = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < 90; i++) {
    const a = rng.next() * TAU, r = 0.45 + Math.pow(rng.next(), 0.7) * 2.6;
    const s = 0.018 + rng.next() * 0.045;
    dm.position.set(Math.cos(a) * r, 0.005, Math.sin(a) * r);
    dm.rotation.set(rng.next() * 3, rng.next() * 3, rng.next() * 3);
    dm.scale.set(s * (1 + rng.next() * 0.5), s * 0.55, s * (1 + rng.next() * 0.5));
    dm.updateMatrix(); pebbles.setMatrixAt(i, dm.matrix);
    col.setHSL(0.07 + rng.next() * 0.05, 0.08 + rng.next() * 0.1, 0.22 + rng.next() * 0.22);
    pebbles.setColorAt(i, col);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  g.add(pebbles);

  // Grass blades tufted around the bed and meadow, swaying with the wind.
  const blade = new THREE.PlaneGeometry(0.028, 0.34, 1, 4);
  blade.translate(0, 0.17, 0);
  const BLADE_N = 1200;
  const bGeo = new THREE.InstancedBufferGeometry();
  bGeo.index = blade.index; bGeo.attributes.position = blade.attributes.position; bGeo.attributes.uv = blade.attributes.uv;
  const inst = new Float32Array(BLADE_N * 4);
  for (let i = 0; i < BLADE_N; i++) {
    const a = rng.next() * TAU, r = 0.62 + Math.pow(rng.next(), 0.62) * 7.5;
    inst.set([Math.cos(a) * r, Math.sin(a) * r, 0.55 + rng.next() * 0.9, rng.next()], i * 4);
  }
  bGeo.setAttribute('aB', new THREE.InstancedBufferAttribute(inst, 4));
  bGeo.instanceCount = BLADE_N;
  const grassMat = new THREE.ShaderMaterial({ uniforms: { ...L }, side: THREE.DoubleSide,
    vertexShader: `uniform float uT,uWind; attribute vec4 aB; varying vec2 vUv; varying float vS; varying vec3 vW;
      void main(){
        vec3 p = position;
        p.y *= aB.z; p.x *= 0.6 + aB.z * 0.5;
        float sw = sin(uT * 1.6 + aB.x * 1.7 + aB.y * 2.3 + aB.w * 6.0) * 0.16 * uWind * p.y * p.y;
        p.x += sw; p.z += sw * 0.4;
        float ang = aB.w * 6.28318;
        vec3 w = vec3(aB.x + p.x * cos(ang) - p.z * sin(ang), p.y * (1.0 - 0.25 * aB.z), aB.y + p.x * sin(ang) + p.z * cos(ang));
        vUv = uv; vS = aB.w; vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform vec3 uSunCol,uAmb,uFog; uniform float uNight; varying vec2 vUv; varying float vS; varying vec3 vW;
      void main(){ vec3 base = mix(vec3(0.055,0.115,0.035), vec3(0.16,0.235,0.07), vS * 0.6 + vUv.y * 0.45);
        vec3 c = base * (uAmb + uSunCol * (0.5 + 0.4 * vUv.y) * (1.0 - uNight));
        c = mix(c, uFog, smoothstep(8.0, 22.0, length(vW.xz)));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const grass = new THREE.Mesh(bGeo, grassMat);
  grass.frustumCulled = false;
  g.add(grass);

  // Small wooden garden label stake — marks it as deliberately planted.
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 160;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c8a56a'; ctx.fillRect(0, 0, 512, 160);
  for (let y = 0; y < 160; y += 3) {
    ctx.fillStyle = `rgba(90,62,30,${0.03 + (y % 9) * 0.008})`;
    ctx.fillRect(0, y, 512, 1.5);
  }
  ctx.strokeStyle = '#8b6b3d'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = '#3b2b18'; ctx.textAlign = 'center';
  ctx.font = 'bold 40px Georgia, serif'; ctx.fillText('HELIANTHUS ANNUUS', 256, 68);
  ctx.font = 'italic 26px Georgia, serif'; ctx.fillText('planted by Shreenidhi', 256, 118);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const stake = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.62, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x8e6b3f, roughness: 0.9 }));
  stick.position.y = 0.31;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.175),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
  sign.position.set(0, 0.55, 0.014);
  stake.add(stick, sign);
  stake.position.set(0.92, 0, 0.35);
  stake.rotation.y = -0.55;
  g.add(stake);

  return { group: g, grass, grassMat, BLADE_N, stake };
}

// ------------------------------------------------------------------ floating airborne dust
export function createMotes() {
  const N = 260;
  rng.reset(909);
  const pos = new Float32Array(N * 3), seed = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos.set([(rng.next() - 0.5) * 12, 0.3 + rng.next() * 6, (rng.next() - 0.5) * 10], i * 3);
    seed.set([rng.next(), rng.next(), rng.next()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aM', new THREE.BufferAttribute(seed, 3));
  const mat = new THREE.ShaderMaterial({ uniforms: { ...L, uPx: { value: 1 } }, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT,uWind,uPx,uNight; attribute vec3 aM; varying float vA;
      void main(){ vec3 p=position;
        p.x += sin(uT*(0.22+aM.x*0.3)+aM.y*20.0)*0.45*uWind;
        p.y += sin(uT*(0.15+aM.y*0.2)+aM.z*20.0)*0.28;
        p.z += cos(uT*(0.2+aM.z*0.3)+aM.x*20.0)*0.35*uWind;
        vec4 mv=viewMatrix*modelMatrix*vec4(p,1.0);
        gl_PointSize=(1.2+aM.z*2.0)*uPx*7.0/-mv.z;
        vA=(0.18+0.5*aM.x)*(1.0-uNight*0.65)*smoothstep(14.0,3.0,-mv.z);
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying float vA; void main(){ float d=length(gl_PointCoord-0.5); float m=smoothstep(0.5,0.05,d); if(vA*m<0.005)discard; gl_FragColor=vec4(1.0,0.93,0.72,vA*m); }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return { pts, mat, N };
}

// ------------------------------------------------------------------ bees visiting the bloom
export function createBees() {
  const g = new THREE.Group();
  const bees = [];
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a1d0c, roughness: 0.7 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xe8b52a, roughness: 0.6 });
  const wingMat = new THREE.MeshBasicMaterial({ color: 0xdfe8f0, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), bodyMat);
    body.scale.set(1, 0.8, 1.55);
    b.add(body);
    for (const y of [-0.012, 0.015]) {
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.007, 6, 12), stripeMat);
      stripe.position.z = y; stripe.scale.set(1.0, 0.82, 1.0);
      b.add(stripe);
    }
    const wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.CircleGeometry(0.045, 8), wingMat);
      w.scale.set(1, 0.55, 1);
      w.position.set(s * 0.032, 0.028, -0.005);
      w.rotation.set(-0.4, s * 0.6, 0);
      b.add(w); wings.push(w);
    }
    b.userData = { phase: i * 2.1, wings, speed: 0.55 + i * 0.13, rad: 0.42 + i * 0.14, yOff: (i - 1) * 0.12 };
    g.add(b); bees.push(b);
  }
  const _p = new V3(), _q = new V3();
  function update(t, center, normal, bloom, night) {
    const vis = bloom > 0.45 && night < 0.6;
    g.visible = vis;
    if (!vis) return;
    for (const b of bees) {
      const d = b.userData;
      const a = t * d.speed + d.phase;
      // orbit in the flower's local face plane, gently approaching the disk
      const r = d.rad + Math.sin(t * 0.4 + d.phase) * 0.12;
      _p.set(Math.cos(a) * r, Math.sin(a) * r, 0.12 + Math.sin(t * 1.7 + d.phase) * 0.08);
      // project into world using head's basis (head +Z = face normal)
      const up = new V3(0, 1, 0), x = new V3().crossVectors(up, normal).normalize();
      if (x.lengthSq() < 0.01) x.set(1, 0, 0);
      const y = new V3().crossVectors(normal, x).normalize();
      b.position.copy(center).addScaledVector(x, _p.x).addScaledVector(y, _p.y + d.yOff).addScaledVector(normal, _p.z);
      _q.set(-Math.sin(a), Math.cos(a), 0.25).normalize();
      _q.applyQuaternion(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, normal)));
      b.lookAt(b.position.clone().add(_q));
      for (let k = 0; k < 2; k++) d.wings[k].rotation.z = (k ? 1 : -1) * (0.3 + Math.sin(t * 62 + d.phase) * 0.55);
    }
  }
  return { group: g, update };
}
