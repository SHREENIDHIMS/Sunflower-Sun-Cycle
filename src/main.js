import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { V3, V2, sm, TAU, L, SKY } from './core.js';
import { createSunflower, stemTangent } from './plant.js';
import { createSky, createSunDisc, createGround, createMotes, createBees } from './world.js';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 200);
camera.position.set(0.9, 2.65, 6.5);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 2.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2.2;
controls.maxDistance = 15;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minPolarAngle = 0.18;
controls.update();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new V2(innerWidth, innerHeight), 0.14, 0.42, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ------------------------------------------------------------------ simulation state
const S = {
  day: 0.27,          // 0 midnight, 0.25 sunrise, 0.5 noon, 0.75 sunset
  play: true,
  daySpeed: 1,
  grow: 0.02,         // seed -> sprout -> bud -> bloom -> ripe (full cycle < 15s)
  autoGrow: true,
  ripe: 0,
  trackStrength: 1,
  eastLock: false,
  wind: 0.6,
  qIdx: 2,            // High default
  autoQ: false,
  seed: 2026,
  recording: false,
};

// ------------------------------------------------------------------ world
const sky = createSky(); scene.add(sky);
const sunDisc = createSunDisc(); scene.add(sunDisc);
const world = createGround(); scene.add(world.group);
const motes = createMotes(); scene.add(motes.pts);
const bees = createBees(); scene.add(bees.group);

let plant = createSunflower(S.seed);
scene.add(plant.group);

const headN = new V3(0.6, 0.6, 0.5).normalize();
const headVel = new V3();
const bendCur = new V2(0.25, 0.04), bendVel = new V2();
const EAST = new V3(0.75, 0.16, 0.65).normalize();
const NOD = new V3(0.05, -0.35, 0.94).normalize();
const _sun = new V3(), _tan = new V3(), _des = new V3(), _bend = new V2();

function sunAt(day, out = new V3()) {
  const a = (day - 0.25) * TAU;
  // East -> overhead -> West arc, biased slightly toward the viewer so the
  // turning face stays readable throughout the day.
  return out.set(Math.cos(a) * 0.78, Math.sin(a) * 0.86 + 0.04, 0.68).normalize();
}

function setQuality(idx) {
  S.qIdx = idx;
  plant.setQuality([0, 1, 3][idx]);
  world.grass.geometry.instanceCount = [420, 800, world.BLADE_N][idx];
  motes.pts.geometry.setDrawRange(0, [80, 150, motes.N][idx]);
  bloom.strength = [0.07, 0.10, 0.14][idx];
  const dpr = Math.min(devicePixelRatio || 1, [1, 1.4, 1.8][idx]);
  renderer.setPixelRatio(dpr);
  composer.setPixelRatio(dpr);
  motes.mat.uniforms.uPx.value = dpr;
  document.querySelectorAll('.q').forEach(b => b.classList.toggle('on', b.dataset.q === String(idx)));
}
setQuality(2);

// ------------------------------------------------------------------ atmosphere from solar elevation
const C_NIGHT_ZEN = new THREE.Color(0x0a1026), C_DAY_ZEN = new THREE.Color(0x3b7ec3);
const C_NIGHT_HOR = new THREE.Color(0x1c2340), C_DAY_HOR = new THREE.Color(0xbcd7e8);
const C_GOLD = new THREE.Color(0xffa85e), C_SUNGLOW = new THREE.Color(0xffd79b);
const C_MOON = new THREE.Color(0x6c86b8), C_SUN = new THREE.Color(0xfff0cf);
const C_AMB_N = new THREE.Color(0x1b2640), C_AMB_D = new THREE.Color(0x7b93aa);
const C_FOG_N = new THREE.Color(0x192139), C_FOG_D = new THREE.Color(0xc2d8e6);
const C_BOUNCE = new THREE.Color(0x8a6538);
const _c = new THREE.Color();

function updateAtmosphere(elev, sunDir) {
  const up = sm(-0.12, 0.24, elev);
  const gold = (1 - sm(0.12, 0.55, elev)) * up;
  const night = 1 - up;
  SKY.uNight.value = night;
  SKY.uZen.value.copy(C_NIGHT_ZEN).lerp(C_DAY_ZEN, up);
  SKY.uHor.value.copy(C_NIGHT_HOR).lerp(C_DAY_HOR, up).lerp(C_GOLD, gold * 0.65);
  SKY.uSunGlow.value.copy(C_SUNGLOW).lerp(C_GOLD, gold * 0.85).multiplyScalar(up);
  L.uSunCol.value.copy(C_MOON).lerp(C_SUN, up).lerp(C_GOLD, gold * 0.45).multiplyScalar(0.55 + 0.75 * up);
  L.uAmb.value.copy(C_AMB_N).lerp(C_AMB_D, up).multiplyScalar(0.55 + 0.55 * up);
  L.uFog.value.copy(C_FOG_N).lerp(C_FOG_D, up).lerp(C_GOLD, gold * 0.35);
  L.uBounce.value.copy(C_BOUNCE).multiplyScalar(up * 0.65);
  renderer.toneMappingExposure = 0.88 + 0.12 * up;
  sunDisc.position.copy(sunDir).multiplyScalar(46);
  sunDisc.visible = elev > -0.14;
  const halo = sunDisc.getObjectByName('halo');
  halo.quaternion.copy(camera.quaternion);
  halo.scale.setScalar(0.7 + gold * 0.65);
}

// ------------------------------------------------------------------ clock & UI
const clock = new THREE.Clock();
let simT = 0;
const $ = id => document.getElementById(id);
const dayScrub = $('dayScrub'), growScrub = $('growScrub'), stageEl = $('stage'), playBtn = $('play');

function fmtTime(day) {
  const m = Math.round(((day * 24) % 24) * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function stageName() {
  if (S.grow < 0.12) return 'PLANTED SEED';
  if (S.grow < 0.32) return 'SEEDLING';
  if (S.grow < 0.56) return 'GREEN BUD';
  if (S.grow < 0.78) return 'OPENING';
  if (S.ripe > 0.55) return 'RIPE HEAD';
  return 'FULL BLOOM';
}

function updateUI() {
  dayScrub.value = Math.round(S.day * 1000);
  growScrub.value = Math.round(S.grow * 1000);
  stageEl.textContent = `${stageName()} · ${fmtTime(S.day)}`;
  playBtn.textContent = S.play ? '⏸ Pause sun' : '▶ Play sun';
}

playBtn.onclick = () => { S.play = !S.play; updateUI(); };
dayScrub.oninput = () => { S.day = +dayScrub.value / 1000; updateUI(); };
growScrub.oninput = () => { S.grow = +growScrub.value / 1000; S.autoGrow = false; updateUI(); };
$('replant').onclick = $('replantSide').onclick = () => { S.grow = 0.02; S.ripe = 0; S.autoGrow = true; L.uBloom.value = 0; updateUI(); };
$('track').oninput = e => { S.trackStrength = +e.target.value / 100; };
$('eastLock').onchange = e => { S.eastLock = e.target.checked; };
$('daySpeed').oninput = e => { S.daySpeed = +e.target.value / 100; };
$('wind').oninput = e => { S.wind = +e.target.value / 100; };
$('pollen').onchange = e => { L.uPollen.value = e.target.checked ? 1 : 0; };
$('seed').value = S.seed;
$('newPlant').onclick = () => {
  const s = Math.max(1, Math.min(2147483646, Math.round(+$('seed').value) || 2026));
  S.seed = s; $('seed').value = s;
  scene.remove(plant.group);
  plant.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  plant = createSunflower(S.seed);
  scene.add(plant.group);
  setQuality(S.qIdx);
};
document.querySelectorAll('.q').forEach(b => b.onclick = () => {
  S.autoQ = b.dataset.q === 'auto';
  if (!S.autoQ) setQuality(+b.dataset.q);
  else document.querySelectorAll('.q').forEach(x => x.classList.toggle('on', x.dataset.q === 'auto'));
});

$('menuBtn').onclick = () => document.body.classList.toggle('menu-open');
$('closeMenu').onclick = () => document.body.classList.remove('menu-open');
$('hideUI').onclick = () => document.body.classList.toggle('clean');
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); S.play = !S.play; updateUI(); }
  if (k === 'm') document.body.classList.toggle('menu-open');
  if (k === 'escape') document.body.classList.remove('menu-open');
  if (k === 'h') document.body.classList.toggle('clean');
  if (k === 'r') $('replant').onclick();
});

// Record a WebM clip of the canvas.
let recorder = null, chunks = [];
$('rec').onclick = () => {
  if (S.recording) { recorder.stop(); return; }
  if (!canvas.captureStream || !window.MediaRecorder) return;
  chunks = [];
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
  recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: mime, videoBitsPerSecond: 6e6 });
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    S.recording = false; $('rec').textContent = '● Record'; $('rec').classList.remove('on');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(chunks, { type: mime }));
    a.download = 'sunflower-sun-cycle.webm'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  recorder.start(); S.recording = true; $('rec').textContent = '■ Stop'; $('rec').classList.add('on');
};

// Click the bloom for a pollen burst.
const ray = new THREE.Raycaster(), ptr = new V2();
canvas.addEventListener('pointerdown', e => {
  ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObject(plant.head, true)[0];
  if (hit) {
    const local = plant.head.worldToLocal(hit.point.clone());
    L.uClick.value.set(local.x, local.y, local.z, simT);
  }
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});
renderer.setSize(innerWidth, innerHeight);
composer.setSize(innerWidth, innerHeight);

// ------------------------------------------------------------------ frame loop
let avgDt = 1 / 60;
function frame() {
  requestAnimationFrame(frame);
  const raw = clock.getDelta();
  if (document.hidden) return;
  // Wall-clock time drives the life cycle and sun so the whole show stays
  // under 15 seconds even on slower GPUs; spring physics uses stable substeps.
  const wallDt = Math.min(raw, 0.25);
  simT += wallDt;
  avgDt = avgDt * 0.92 + raw * 0.08;

  // Auto quality responds to sustained heavy frames.
  if (S.autoQ && simT > 3) {
    if (avgDt > 0.030 && S.qIdx > 0) setQuality(S.qIdx - 1);
    else if (avgDt < 0.017 && S.qIdx < 2) setQuality(S.qIdx + 1);
  }

  // Short life cycle: ~8.5s seed -> full bloom, ~3.5s ripening (12s total);
  // the sun crosses the sky every 12s so heliotropism is clear and quick.
  if (S.autoGrow && S.grow < 1) {
    S.grow = Math.min(1, S.grow + wallDt / 8.5);
    if (S.grow >= 1) S.autoGrow = false;
  } else if (S.grow >= 0.99) {
    S.ripe = Math.min(0.75, S.ripe + wallDt * (0.75 / 3.5));
  }
  if (S.play) { S.day = (S.day + wallDt / 12 * S.daySpeed) % 1; }
  updateUI();

  sunAt(S.day, _sun);
  const elev = _sun.y;
  updateAtmosphere(elev, _sun);

  L.uT.value = simT;
  L.uDay.value = S.day;
  L.uSunDir.value.copy(_sun);
  L.uGrow.value = S.grow;
  L.uBloom.value = sm(0.54, 0.99, S.grow);
  L.uRipe.value = S.ripe;
  L.uWind.value = S.wind;
  L.uTrack.value = S.trackStrength;

  const night = 1 - sm(-0.12, 0.20, elev);
  // Young stems bend toward the sun; mature blooms hold a little steadier.
  const bent = S.trackStrength * (1 - S.ripe * 0.28) * (1 - night * 0.65);
  _bend.set(_sun.x * 0.52 * bent, _sun.z * 0.14 * bent);

  // Heliotropism: head turns to the sun with spring inertia; at night it slowly
  // resets to face east; mature plants can be locked east like real sunflowers.
  stemTangent(1, L.uBend.value, S.grow, S.trackStrength, simT, S.wind, _tan);
  _des.copy(_sun).lerp(_tan, 0.18).normalize();
  _des.lerp(EAST, night * 0.85);
  if (S.eastLock) _des.lerp(EAST, sm(0.65, 1.0, L.uBloom.value) * 0.9);
  _des.lerp(NOD, S.ripe * 0.35).normalize();
  if (S.trackStrength < 1) _des.lerp(_tan, 1 - S.trackStrength).normalize();

  const steps = Math.max(1, Math.ceil(wallDt / 0.033));
  const sdt = wallDt / steps;
  for (let k = 0; k < steps; k++) {
    bendVel.x += (_bend.x - bendCur.x) * 16 * sdt;
    bendVel.y += (_bend.y - bendCur.y) * 16 * sdt;
    bendVel.multiplyScalar(Math.exp(-5.5 * sdt));
    bendCur.addScaledVector(bendVel, sdt);
    headVel.addScaledVector(_des.clone().sub(headN), 28 * sdt);
    headVel.multiplyScalar(Math.exp(-7.0 * sdt));
    headN.addScaledVector(headVel, sdt).normalize();
  }
  L.uBend.value.copy(bendCur);
  L.uHeadN.value.copy(headN);
  plant.update();

  bees.update(simT, plant.head.position, headN, L.uBloom.value, night);
  controls.update();
  composer.render();
}
updateUI();
frame();
