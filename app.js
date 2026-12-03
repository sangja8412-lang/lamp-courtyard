import * as THREE from './three.module.js?v=b19';
import { createTextures } from './textures.js?v=b19';
import { buildWorld } from './world.js?v=b19';
import { createVisitor, VISITOR_METRICS } from './visitor.js?v=b19';
import { AudioEngine } from './audio.js?v=b19';

/* ------------------------------------------------------------------------- *
 *  Lamp Courtyard — app shell: renderer, third-person camera, touch controls,
 *  the character's walk cycle and its small temple actions.
 * ------------------------------------------------------------------------- */

const canvas = document.querySelector('#scene');
const placeEl = document.querySelector('#place');
const actBtn = document.querySelector('#act');
const actLabel = document.querySelector('#act-label');
const captionEl = document.querySelector('#caption');
const dialog = document.querySelector('#pause');
const dialogTitle = document.querySelector('#pause h2');
const dialogText = document.querySelector('#pause p');
const loadingEl = document.querySelector('#loading');
const muteBtn = document.querySelector('#mute');
const padEl = document.querySelector('#pad');
const knobEl = document.querySelector('#knob');

const QUERY = new URLSearchParams(location.search);
const LOW_FX = QUERY.has('low');
const NO_SHADOW = LOW_FX || QUERY.has('noshadow');
const NO_REFLECT = LOW_FX || QUERY.has('noreflect');

const renderer = new THREE.WebGLRenderer({
  canvas, antialias: !LOW_FX, powerPreference: 'high-performance', alpha: false,
  // kept so an automated check can read the drawing buffer right after a frame
  preserveDrawingBuffer: QUERY.has('capture'),
});
renderer.setPixelRatio(LOW_FX ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = !NO_SHADOW;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.08, 500);
const clock = new THREE.Clock();
const audio = new AudioEngine();

const T = createTextures(renderer);
const world = buildWorld(scene, T, renderer);
if (NO_REFLECT) world.beforeRender = () => {};
if (LOW_FX) scene.traverse((o) => { if (o.isPointLight) o.visible = false; });
const visitor = createVisitor(T, { seed: 3 });
scene.add(visitor.root);

/* -------------------------------- the aura -------------------------------- */

// A quiet gold aura that blooms when the visitor sits to meditate, with motes
// rising out of it. It lives in the world, not in the rig, so it can sit flat on
// the floor or the mat beneath her.
const aura = new THREE.Group();
const auraParts = { ring: null, halo: null, motes: [] };
{
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.63, 48),
    new THREE.MeshBasicMaterial({
      color: 0xffc47a, transparent: true, opacity: 0, side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.02;
  aura.add(ring);
  auraParts.ring = ring;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: T.halo, color: 0xffc070, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.set(1.9, 1.9, 1);
  halo.position.y = 0.62;
  aura.add(halo);
  auraParts.halo = halo;
  for (let i = 0; i < 12; i += 1) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color: 0xffd79a, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    m.scale.setScalar(0.09);
    aura.add(m);
    auraParts.motes.push({ sprite: m, seed: i / 12 });
  }
  aura.visible = false;
  scene.add(aura);
}

let auraLevel = 0;
function updateAura(dt, t) {
  const want = S.sitting
    ? (S.sitting.style === 'floor' ? 1 : 0.5)
    : (S.act && S.act.id === 'namaste' ? 0.45 : 0);
  auraLevel += (want - auraLevel) * Math.min(1, dt * 3.2);
  aura.visible = auraLevel > 0.02;
  if (!aura.visible) return;
  aura.position.set(S.pos.x, world.heightAt(S.pos.x, S.pos.z) + 0.015, S.pos.z);
  const ring = auraParts.ring;
  ring.scale.setScalar(1 + 0.06 * Math.sin(t * 1.6));
  ring.rotation.z = t * 0.22;
  ring.material.opacity = 0.34 * auraLevel * (0.75 + 0.25 * Math.sin(t * 1.9));
  auraParts.halo.material.opacity = 0.14 * auraLevel;
  auraParts.halo.scale.setScalar(1.7 + 0.14 * Math.sin(t * 1.2));
  auraParts.motes.forEach((m) => {
    const p = (t * 0.16 + m.seed) % 1;
    const a = m.seed * 6.28 + t * 0.55;
    const r = 0.33 + 0.1 * Math.sin(t * 0.9 + m.seed * 3);
    m.sprite.position.set(Math.cos(a) * r, 0.05 + p * 1.15, Math.sin(a) * r);
    m.sprite.material.opacity = 0.6 * auraLevel * Math.sin(p * Math.PI);
    m.sprite.scale.setScalar(0.055 + 0.05 * Math.sin(p * Math.PI));
  });
}

const S = {
  pos: new THREE.Vector3(0, 0, -13.35),
  vel: new THREE.Vector3(),
  yaw: 0,
  camYaw: 0,
  camPitch: 0.2,
  camDist: 5.2,
  camDistTarget: 5.2,
  camYawOff: 0,
  stride: 0,
  speed01: 0,
  sitting: null,
  journey: null,
  act: null,
  pose: {
    armR: 0, armL: 0, armRz: 0, armLz: 0, elbowR: 0, elbowL: 0,
    spineX: 0, headX: 0, headY: 0, crouch: 0, legs: 0, sit: 0, lean: 0,
  },
  lastDrag: 0,
  lastStep: 0,
  lit: false,
  offered: false,
  incense: false,
  ribbons: 0,
  lamps: 0,
  started: false,
  captionUntil: 0,
};

/* ------------------------------- controls -------------------------------- */

const joy = { x: 0, y: 0, mag: 0, id: null };
const input = { look: null, keys: new Set() };

function resetPad() {
  joy.x = 0; joy.y = 0; joy.mag = 0; joy.id = null;
  knobEl.style.transform = 'translate3d(0,0,0)';
}
function padMove(event) {
  if (joy.id === null || event.pointerId !== joy.id) return;
  const rect = padEl.getBoundingClientRect();
  let dx = event.clientX - (rect.left + rect.width / 2);
  let dy = event.clientY - (rect.top + rect.height / 2);
  const radius = rect.width * 0.36;
  const len = Math.hypot(dx, dy);
  if (len > radius) { dx = (dx / len) * radius; dy = (dy / len) * radius; }
  knobEl.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  joy.x = dx / radius;
  joy.y = dy / radius;
  joy.mag = Math.min(1, len / radius / 0.72);
  if (joy.mag > 0.12) cancelJourney();
}
padEl.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (joy.id !== null) return;
  joy.id = event.pointerId;
  try { padEl.setPointerCapture(event.pointerId); } catch { /* synthetic or stale pointer */ }
  padMove(event);
});
padEl.addEventListener('pointermove', padMove);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  padEl.addEventListener(type, (event) => {
    if (joy.id === event.pointerId) resetPad();
  });
}

const pointers = new Map();
let pinch = null;

function pinchSpan() {
  const it = pointers.values();
  const a = it.next().value;
  const b = it.next().value;
  return Math.hypot(a.x - b.x, a.y - b.y);
}

canvas.addEventListener('pointerdown', (event) => {
  try { canvas.setPointerCapture(event.pointerId); } catch { /* synthetic or stale pointer */ }
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) {
    // two fingers: pinch to zoom, no looking or walking
    input.look = null;
    pinch = { span: Math.max(24, pinchSpan()), dist: S.camDistTarget };
    return;
  }
  if (pointers.size > 2 || input.look) return;
  input.look = { id: event.pointerId, x: event.clientX, y: event.clientY, camYaw: S.camYaw, camPitch: S.camPitch, moved: 0 };
});
canvas.addEventListener('pointermove', (event) => {
  if (pointers.has(event.pointerId)) pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pinch && pointers.size >= 2) {
    const span = Math.max(24, pinchSpan());
    setCamDist(pinch.dist * (pinch.span / span));
    return;
  }
  const g = input.look;
  if (!g || g.id !== event.pointerId) return;
  const dx = event.clientX - g.x;
  const dy = event.clientY - g.y;
  g.moved += Math.abs(dx) + Math.abs(dy);
  S.camYaw = g.camYaw - dx * 0.0062;
  S.camPitch = Math.min(0.85, Math.max(-0.12, g.camPitch + dy * 0.0034));
  S.lastDrag = performance.now();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    pointers.delete(event.pointerId);
    if (pinch && pointers.size < 2) pinch = null;
    const g = input.look;
    if (!g || g.id !== event.pointerId) return;
    input.look = null;
    if (g.moved < 10 && viewReady()) tapGround(event.clientX, event.clientY);
  });
}

// mouse wheel / trackpad: zoom without touching the buttons
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  zoomBy(-Math.sign(event.deltaY) * 0.6);
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (dialog.open) return;
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    pressAction();
    return;
  }
  if (/^(Arrow|KeyW|KeyA|KeyS|KeyD)/.test(event.code) || ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
    event.preventDefault();
    const map = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
    const key = map[event.code] || map[event.key];
    if (key) {
      input.keys.add(key);
      syncKeys();
    }
  }
});
window.addEventListener('keyup', (event) => {
  const map = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  const key = map[event.code] || map[event.key];
  if (key) {
    input.keys.delete(key);
    syncKeys();
  }
});
window.addEventListener('blur', () => {
  input.keys.clear();
  resetPad();
  syncKeys();
  input.look = null;
  pointers.clear();
  pinch = null;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { resetPad(); input.look = null; pointers.clear(); pinch = null; }
});

function syncKeys() {
  const k = input.keys;
  const x = Number(k.has('right')) - Number(k.has('left'));
  const y = Number(k.has('down')) - Number(k.has('up'));
  if (x || y) {
    joy.x = x * 0.85;
    joy.y = y * 0.85;
    joy.mag = 1;
    cancelJourney();
  } else if (joy.id === null) {
    joy.x = 0; joy.y = 0; joy.mag = 0;
  }
}

/* -------------------------------- camera --------------------------------- */

const camTarget = new THREE.Vector3();
const camWanted = new THREE.Vector3();
const lookAt = new THREE.Vector3();

const CAM_MIN = 3.2;      // the closest the buttons or a pinch can pull the view
const CAM_MAX = 10.5;     // the widest
const CAM_BODY = 2.7;     // the camera never comes closer than this to the visitor
const CAM_DEFAULT = 5.2;

function setCamDist(value, snap = false) {
  S.camDistTarget = Math.max(CAM_MIN, Math.min(CAM_MAX, value));
  if (snap) S.camDist = S.camDistTarget;
}

function zoomBy(amount) {
  setCamDist(S.camDistTarget + amount);
}

function recenterView() {
  S.camYaw = S.yaw;
  S.camYawOff = 0;
  S.camPitch = 0.2;
  setCamDist(CAM_DEFAULT, true);
  showCaption('The view settles behind you.');
}

// How far along a look direction the camera can sit before it would pass
// through something solid. Height-aware: a knee-high balustrade, a step or a
// kerb costs nothing, so the view never dives into the back of the head over
// a low rail. Thin posts are ignored by world.camBlocked for the same reason.
function clearDistance(yaw, dist) {
  const cosP = Math.cos(S.camPitch);
  const dx = -Math.sin(yaw) * cosP;
  const dz = -Math.cos(yaw) * cosP;
  const totalY = Math.sin(S.camPitch) * dist + 0.45;
  const steps = 12;
  for (let i = 1; i <= steps; i += 1) {
    const f = i / steps;
    const px = camTarget.x + dx * dist * f;
    const pz = camTarget.z + dz * dist * f;
    const py = camTarget.y + totalY * f;
    if (py < world.heightAt(px, pz) + 0.38) return Math.max(0.7, ((i - 1) / steps) * dist - 0.12);
    if (world.camBlocked(px, py, pz, 0.14)) return Math.max(0.7, ((i - 1) / steps) * dist - 0.12);
  }
  return dist;
}

function updateCamera(dt, snap = false) {
  const headY = 0.98 + S.pos.y + (S.sitting ? -0.16 : 0) + Math.sin(S.pose.crouch) * -0.2;
  camTarget.set(S.pos.x, headY + 0.12, S.pos.z);
  S.camDist += (S.camDistTarget - S.camDist) * (snap ? 1 : 1 - Math.exp(-7 * dt));
  const dist = S.camDist;

  // If the visitor's back is against a wall or a pillar, look for a little more
  // room around them instead of shoving the view into their head.
  let clear = clearDistance(S.camYaw + S.camYawOff, dist);
  let bestOff = 0;
  if (clear < CAM_BODY) {
    let best = clear;
    for (const off of [0.18, -0.18, 0.36, -0.36, 0.55, -0.55, 0.8, -0.8, 1.05, -1.05]) {
      const c = clearDistance(S.camYaw + off, dist);
      if (c > best + 0.04) { best = c; bestOff = off; }
      if (best >= CAM_BODY + 1.0) break;
    }
    clear = best;
  }
  S.camYawOff += (bestOff - S.camYawOff) * (snap ? 1 : 1 - Math.exp(-4.5 * dt));
  if (Math.abs(S.camYawOff) < 0.002) S.camYawOff = 0;
  const yaw = S.camYaw + S.camYawOff;

  const use = Math.max(Math.min(clear, dist), Math.min(CAM_BODY, dist));
  const cosP = Math.cos(S.camPitch);
  camWanted.set(
    camTarget.x - Math.sin(yaw) * use * cosP,
    camTarget.y + Math.sin(S.camPitch) * use + 0.45,
    camTarget.z - Math.cos(yaw) * use * cosP,
  );
  // a really crowded spot lifts the view rather than clipping it into the wall
  if (use < CAM_BODY - 0.15) camWanted.y += Math.min(1.2, (CAM_BODY - use) * 0.7);
  const groundHere = world.heightAt(camWanted.x, camWanted.z);
  camWanted.y = Math.max(camWanted.y, Math.max(groundHere, camTarget.y - 1.0) + 0.45);

  const k = snap ? 1 : 1 - Math.exp(-9 * dt);
  camera.position.lerp(camWanted, k);
  lookAt.set(
    camTarget.x + Math.sin(yaw) * 1.15,
    camTarget.y + 0.02,
    camTarget.z + Math.cos(yaw) * 1.15,
  );
  camera.lookAt(lookAt);
  S.camUse = use;
}

/* -------------------------------- visitor -------------------------------- */

function faceToward(x, z, dt, rate = 9) {
  const want = Math.atan2(x - S.pos.x, z - S.pos.z);
  let diff = ((want - S.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  S.yaw += diff * Math.min(1, dt * rate);
}

function applyPose(dt) {
  const P = S.pose;
  const target = {
    armR: 0, armL: 0, armRz: 0.06, armLz: -0.06, elbowR: 0.05, elbowL: 0.05,
    spineX: 0, headX: 0, headY: 0, crouch: 0, sit: S.sitting ? 1 : 0, lean: 0,
  };
  // palms together in front of the chest, the way a temple greeting is made
  const pray = (amount) => {
    if (amount <= 0) return;
    target.armR -= amount * 1.42;
    target.armL -= amount * 1.42;
    target.armRz = 0.06 + amount * 0.64;
    target.armLz = -0.06 - amount * 0.64;
    target.elbowR += amount * 1.16;
    target.elbowL += amount * 1.16;
    target.spineX -= amount * 0.05;
  };
  const walk = S.speed01;
  const phase = S.stride;
  const armSwing = Math.sin(phase) * 0.62 * walk;
  const legSwing = Math.sin(phase) * 0.72 * walk;

  target.armR += -armSwing;
  target.armL += armSwing;
  target.elbowR += Math.max(0, armSwing) * 0.5;
  target.elbowL += Math.max(0, -armSwing) * 0.5;

  // idle breathing
  const breathe = Math.sin(performance.now() / 1700) * 0.012;
  target.spineX += breathe;

  if (S.act) {
    const { id, t } = S.act;
    const reach = (amount) => {
      target.armR -= amount * 1.35;
      target.armRz = 0.06 + amount * 0.18;
      target.elbowR += amount * 0.12;
      target.spineX -= amount * 0.1;
      target.headX += amount * 0.08;
    };
    if (id === 'bell') {
      const grab = Math.min(1, t / 0.45);
      const pullCycle = t < 0.45 ? 0 : (Math.sin((t - 0.45) * 7.2 - Math.PI / 2) + 1) / 2;
      const pulling = t < 1.75 ? pullCycle : 0;
      target.armR -= (1.45 * grab - pulling * 0.75);
      target.armL -= (1.38 * grab - pulling * 0.7);
      target.armRz = 0.06 + grab * 0.22;
      target.armLz = -0.06 - grab * 0.22;
      target.elbowR += grab * 0.35 + pulling * 0.25;
      target.elbowL += grab * 0.35 + pulling * 0.25;
      target.lean += pulling * 0.1;
      target.spineX -= pulling * 0.1;
      target.headX -= grab * 0.16;
    } else if (id === 'flowers') {
      const down = Math.min(1, t / 0.55) * (t < 1.25 ? 1 : Math.max(0, 1 - (t - 1.25) / 0.5));
      target.armR -= down * 0.95;
      target.armRz = 0.06 + down * 0.1;
      target.elbowR += down * 0.55;
      target.spineX += down * 0.34;
      target.crouch += down * 0.5;
      target.headX += down * 0.28;
    } else if (id === 'lamp') {
      const reachT = Math.min(1, t / 0.55) * (t < 1.35 ? 1 : Math.max(0, 1 - (t - 1.35) / 0.5));
      reach(reachT * 0.95);
      target.headX += reachT * 0.1;
    } else if (id === 'water') {
      const kneel = Math.min(1, t / 0.5) * (t < 1.4 ? 1 : Math.max(0, 1 - (t - 1.4) / 0.6));
      target.crouch += kneel * 1.02;
      target.armR -= kneel * 1.44;      // 손을 물 쪽으로 더 뻗어 난간 위로 넘긴다
      target.armRz = 0.06 + kneel * 0.02;
      target.elbowR += kneel * 0.06;
      target.spineX -= kneel * 0.42;    // 물을 향해 상체를 숙인다
      target.headX -= kneel * 0.16;
    } else if (id === 'sit') {
      target.sit = Math.min(1, t / 0.7);
    } else if (id === 'stand') {
      target.sit = Math.max(0, 1 - t / 0.55);
    } else if (id === 'eave') {
      // both hands up to the three cords, a small tug, a happy listen
      const up = Math.min(1, t / 0.5) * (t < 1.5 ? 1 : Math.max(0, 1 - (t - 1.5) / 0.6));
      const tug = Math.max(0, Math.sin(t * 7.4)) * 0.18 * up;
      target.armR -= up * 2.15 + tug;
      target.armL -= up * 2.15 + tug;
      target.armRz = 0.06 + up * 0.1;
      target.armLz = -0.06 - up * 0.1;
      target.elbowR += up * 0.42;
      target.elbowL += up * 0.42;
      target.headX += up * 0.26;
      target.spineX += up * 0.06;
    } else if (id === 'altar') {
      // step to the rail, lift the flowers with both hands, then bow them down
      const lift = Math.min(1, t / 0.45) * (t < 1.35 ? 1 : Math.max(0, 1 - (t - 1.35) / 0.55));
      const bow = t > 0.85 ? Math.min(1, (t - 0.85) / 0.5) * (t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.4)) : 0;
      target.armR -= lift * 1.5;
      target.armL -= lift * 1.5;
      target.armRz = 0.06 + lift * 0.24;
      target.armLz = -0.06 - lift * 0.24;
      target.elbowR += lift * 0.72;
      target.elbowL += lift * 0.72;
      target.spineX -= bow * 0.36;
      target.headX -= bow * 0.3;
    } else if (id === 'incense') {
      // one hand to the sticks against the wall, then palms together
      const reachT = Math.min(1, t / 0.55) * (t < 1.2 ? 1 : Math.max(0, 1 - (t - 1.2) / 0.5));
      target.armR -= reachT * 1.15;
      target.armRz = 0.06 + reachT * 0.3;
      target.elbowR += reachT * 0.55;
      target.spineX -= reachT * 0.16;
      target.headX -= reachT * 0.14;
      const p = t > 1.0 ? Math.min(1, (t - 1.0) / 0.55) * (t < 1.7 ? 1 : Math.max(0, 1 - (t - 1.7) / 0.5)) : 0;
      pray(p * 0.95);
      target.headX -= p * 0.16;
    } else if (id === 'diya') {
      // crouch at the rim, set the little bowl on the water and let go
      const kneel = Math.min(1, t / 0.6) * (t < 1.75 ? 1 : Math.max(0, 1 - (t - 1.75) / 0.6));
      target.crouch += kneel * 1.0;
      target.armR -= kneel * 1.3;
      target.armRz = 0.06 + kneel * 0.06;
      target.elbowR += kneel * 0.1;
      target.spineX -= kneel * 0.44;
      target.headX -= kneel * 0.2;
    } else if (id === 'wish') {
      // reach up, tie the ribbon, give it a pat so it flies
      const up = Math.min(1, t / 0.5) * (t < 1.55 ? 1 : Math.max(0, 1 - (t - 1.55) / 0.6));
      const pat = Math.max(0, Math.sin((t - 0.6) * 9)) * 0.12 * up;
      target.armR -= up * 2.25 + pat;
      target.armRz = 0.06 + up * 0.16;
      target.elbowR += up * 0.45;
      target.armL -= up * 1.2;
      target.armLz = -0.06 - up * 0.2;
      target.elbowL += up * 0.55;
      target.headX += up * 0.16;
      target.spineX += up * 0.05;
    } else if (id === 'wave') {
      // an arm up to the valley lights, waving
      const up = Math.min(1, t / 0.45) * (t < 2.2 ? 1 : Math.max(0, 1 - (t - 2.2) / 0.55));
      target.armR -= up * 2.1;
      target.armRz = 0.06 + up * 0.55;
      target.elbowR += up * (0.3 + 0.28 * Math.sin(t * 7.6));
      target.headX += up * 0.1;
    } else if (id === 'namaste') {
      const p = Math.min(1, t / 0.4) * (t < 1.25 ? 1 : Math.max(0, 1 - (t - 1.25) / 0.5));
      pray(p);
      target.spineX -= p * 0.16;
      target.headX -= p * 0.12;
    }
  }

  if (S.sitting) target.sit = 1;

  const k = 1 - Math.exp(-12 * dt);
  for (const key of Object.keys(P)) {
    if (key === 'legs') continue;
    P[key] += (target[key] - P[key]) * k;
  }

  // ---- legs and arms ----
  const sit = P.sit;
  const sitFloor = (S.sitting?.style === 'floor') ? 1 : 0;
  const sitLotus = sit * sitFloor;
  const sitBench = sit * (1 - sitFloor);
  const crouch = P.crouch;
  const swingL = legSwing;
  const swingR = -legSwing;

  const hipSwingL = swingL * (1 - sit) + sitBench * 1.38 + sitLotus * 1.46;
  const hipSwingR = swingR * (1 - sit) + sitBench * 1.38 + sitLotus * 1.46;
  const kneeBendL = Math.max(0, -Math.sin(phase)) * 0.9 * walk * (1 - sit) + sitBench * 1.5 + sitLotus * 2.15 + crouch * 1.15;
  const kneeBendR = Math.max(0, Math.sin(phase)) * 0.9 * walk * (1 - sit) + sitBench * 1.5 + sitLotus * 2.15 + crouch * 1.15;
  const splay = sitLotus * 1.15;

  visitor.legs.L.hip.rotation.x = hipSwingL + crouch * 0.5;
  visitor.legs.R.hip.rotation.x = hipSwingR + crouch * 0.5;
  visitor.legs.L.knee.rotation.x = -kneeBendL;
  visitor.legs.R.knee.rotation.x = -kneeBendR;
  visitor.legs.L.hip.rotation.z = 0.02 - splay;
  visitor.legs.R.hip.rotation.z = -0.02 + splay;

  visitor.arms.R.shoulder.rotation.x = -P.armR; // stored as a negative swing; the rig faces -z
  visitor.arms.L.shoulder.rotation.x = -P.armL;
  visitor.arms.R.shoulder.rotation.z = -P.armRz;
  visitor.arms.L.shoulder.rotation.z = -P.armLz;
  visitor.arms.R.elbow.rotation.x = -P.elbowR;
  visitor.arms.L.elbow.rotation.x = -P.elbowL;

  visitor.spine.rotation.x = P.spineX;
  visitor.headPivot.rotation.x = P.headX;
  visitor.headPivot.rotation.y = P.headY;

  // hip height: standing, crouching, or sitting on a seat
  const hipDrop = crouch * 0.16;
  const rootY = S.sitting ? S.sitting.seatY - VISITOR_METRICS.standHipY : S.pos.y - hipDrop;
  visitor.root.position.set(S.pos.x, rootY, S.pos.z);
  if (S.sitting) {
    const seat = S.sitting;
    visitor.root.rotation.y = seat.yaw + Math.PI;
  } else {
    visitor.root.rotation.y = S.yaw + Math.PI;
  }
  visitor.shadow.position.y = 0.02;
  visitor.shadow.material.opacity = 0.42;
}

/* ---------------------------------- world -------------------------------- */

function zoneName() {
  const x = S.pos.x, z = S.pos.z;
  if (z > 13.4) return 'Hill Terrace';
  if (x < -8.4) return 'Flower Garden';
  if (x > 6.2 && z > 0.6 && z < 5.2) return 'Lotus Pool';
  if (x > 8.4) return 'Lotus Pool';
  if (Math.abs(x) < 4.9 && z > 0 && z < 9.4) return 'Lamp Hall';
  if (z > 0) return 'Temple Walk';
  if (z > -3) return 'Temple Steps';
  return 'Courtyard';
}

/* ------------------------------- navigation ------------------------------- */

const travel = { path: [], index: 0, goal: null, speed: 2.15 };

function cancelJourney() {
  if (S.journey) {
    S.journey = null;
    travel.path = [];
    if (S.act && S.act.id === 'walk') S.act = null;
  }
}

function startJourney(stand, then) {
  const path = world.findPath({ x: S.pos.x, z: S.pos.z }, stand);
  if (!path || !path.length) {
    then?.();
    return false;
  }
  S.journey = { path, index: 1, then };
  S.sitting = null;
  return true;
}

function stepJourney(dt) {
  const j = S.journey;
  if (!j) return false;
  const point = j.path[j.index] || j.path[j.path.length - 1];
  const dx = point.x - S.pos.x;
  const dz = point.z - S.pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.16) {
    j.index += 1;
    if (j.index >= j.path.length) {
      S.journey = null;
      const then = j.then;
      then?.();
    }
    return true;
  }
  const speed = Math.min(travel.speed, dist / Math.max(dt, 0.001));
  const step = speed * dt;
  S.pos.x += (dx / dist) * step;
  S.pos.z += (dz / dist) * step;
  S.pos.y = world.heightAt(S.pos.x, S.pos.z);
  S.yaw = Math.atan2(dx, dz);
  S.speed01 = Math.min(1, speed / travel.speed);
  S.stride += step * 6.4;
  if (S.stride - S.lastStep > 2.2) {
    S.lastStep = S.stride;
    audio.step(0.8);
  }
  return true;
}

function moveBy(dt) {
  if (S.sitting) {
    // the seat holds the visitor: walking away from it stands her up first
    if (joy.mag > 0.08) leaveSeat();
    else { S.speed01 *= Math.max(0, 1 - dt * 6); return false; }
  }
  const wish = new THREE.Vector3();
  const forward = new THREE.Vector3(Math.sin(S.camYaw), 0, Math.cos(S.camYaw));
  const right = new THREE.Vector3(-Math.cos(S.camYaw), 0, Math.sin(S.camYaw));
  if (joy.mag > 0.08) {
    wish.addScaledVector(forward, -joy.y).addScaledVector(right, joy.x);
    if (wish.lengthSq() > 1) wish.normalize();
  }
  const speed = 2.35;
  const wanted = wish.multiplyScalar(speed * Math.min(1, joy.mag));
  const accel = wish.lengthSq() > 0.001 ? 11 : 15;
  S.vel.lerp(wanted, 1 - Math.exp(-accel * dt));
  if (S.vel.length() < 0.02) S.vel.set(0, 0, 0);

  const dx = S.vel.x * dt;
  const dz = S.vel.z * dt;
  if (Math.abs(dx) > 0.00001) {
    const nx = S.pos.x + dx;
    if (!world.blocked(nx, S.pos.z, 0.24)) S.pos.x = nx;
    else S.vel.x *= 0.2;
  }
  if (Math.abs(dz) > 0.00001) {
    const nz = S.pos.z + dz;
    if (!world.blocked(S.pos.x, nz, 0.24)) S.pos.z = nz;
    else S.vel.z *= 0.2;
  }
  S.pos.y = world.heightAt(S.pos.x, S.pos.z);

  const speedNow = Math.hypot(S.vel.x, S.vel.z);
  const wasWalking = S.speed01 > 0.05;
  S.speed01 = Math.min(1, speedNow / speed);
  if (speedNow > 0.15) {
    faceToward(S.pos.x + S.vel.x, S.pos.z + S.vel.z, dt, 8);
    S.stride += speedNow * dt * 6.4;
    if (S.stride - S.lastStep > 2.2) {
      S.lastStep = S.stride;
      audio.step(Math.min(1, speedNow / 2.2));
    }
  } else {
    S.speed01 *= Math.max(0, 1 - dt * 6);
  }
  // while walking, the camera drifts behind the character if the player is not dragging
  if (S.speed01 > 0.35 && performance.now() - S.lastDrag > 1400 && !input.look) {
    let diff = ((S.yaw - S.camYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    S.camYaw += diff * Math.min(1, dt * 1.1);
  }
  return wasWalking;
}

function tapGround(clientX, clientY) {
  if (S.act || S.journey) return;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((clientX - rect.left) / rect.width) * 2 - 1,
    -((clientY - rect.top) / rect.height) * 2 + 1,
  );
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const point = new THREE.Vector3();
  let hit = null;
  // sample the ground plane at the point where the ray reaches each height
  for (const h of [0.42, 1.25, 0]) {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -h);
    if (ray.ray.intersectPlane(plane, point)) {
      if (Math.abs(world.heightAt(point.x, point.z) - h) < 0.25) { hit = point.clone(); break; }
      if (!hit) hit = point.clone();
    }
  }
  if (!hit) return;
  if (Math.hypot(hit.x - S.pos.x, hit.z - S.pos.z) < 0.5) return;
  startJourney({ x: hit.x, z: hit.z }, null);
}

/* -------------------------------- stations -------------------------------- */

const ACTIONS = [
  { id: 'bell' }, { id: 'eave' }, { id: 'flowers' }, { id: 'altar' },
  { id: 'lamp' }, { id: 'incense' }, { id: 'water' }, { id: 'diya' },
  { id: 'mat' }, { id: 'bench' }, { id: 'pondbench' }, { id: 'hillseat' },
  { id: 'terrace' }, { id: 'wish' }, { id: 'wave' },
];
const SIT_IDS = new Set(['mat', 'bench', 'pondbench', 'hillseat']);
const ACTION_RANGE = 8.5;

const LABELS = {
  bell: () => 'Ring the temple bell',
  eave: () => 'Chime the eave bells',
  flowers: () => (S.offered ? 'Gather the flowers' : 'Offer flowers'),
  altar: () => (S.lamps >= 3 ? 'Stand before the flowers' : 'Lay marigolds at the shrine'),
  lamp: () => (S.lit ? 'Rest by the lamps' : 'Light the lamp'),
  incense: () => (S.incense ? 'Stand in the incense' : 'Light incense'),
  water: () => 'Touch the water',
  diya: () => 'Float a clay lamp',
  mat: () => 'Sit & meditate',
  bench: () => 'Sit on the bench',
  pondbench: () => 'Sit by the pool',
  hillseat: () => 'Sit on the hill seat',
  terrace: () => 'Pause at the terrace',
  wish: () => (S.ribbons >= 12 ? 'Read the ribbons' : 'Tie a wish ribbon'),
  wave: () => 'Wave at the valley',
};

let currentAction = null;

function nearestStation() {
  let best = null;
  for (const action of ACTIONS) {
    const st = world.stations[action.id];
    if (!st) continue;
    const d = Math.hypot(S.pos.x - st.stand.x, S.pos.z - st.stand.z);
    if (!best || d < best.d) best = { action, st, d };
  }
  if (!best || best.d > ACTION_RANGE) return null;
  return best;
}

function actionLabel(id) {
  const f = LABELS[id];
  return f ? f() : 'Explore';
}

function refreshAction() {
  if (S.sitting) {
    actLabel.textContent = 'Stand up';
    actBtn.disabled = false;
    actBtn.dataset.id = 'stand';
    return;
  }
  if (S.journey) {
    actLabel.textContent = 'Stop';
    actBtn.disabled = false;
    actBtn.dataset.id = 'stop';
    return;
  }
  if (S.act) {
    actLabel.textContent = S.act.label || 'One moment';
    actBtn.disabled = true;
    return;
  }
  const near = nearestStation();
  if (!near) {
    if (actLabel.textContent !== 'Look around') actLabel.textContent = 'Look around';
    actBtn.disabled = true;
    return;
  }
  currentAction = near;
  const label = actionLabel(near.action.id);
  if (actBtn.dataset.id !== near.action.id) {
    actBtn.dataset.id = near.action.id;
    actLabel.textContent = label;
  } else if (actLabel.textContent !== label) {
    actLabel.textContent = label;
  }
  actBtn.disabled = false;
}

function pressAction() {
  if (dialog.open) return;
  audio.unlock();
  // the state decides, not whatever the label happened to show a frame ago
  if (S.sitting) { standUp(); return; }
  if (S.act) return;
  if (S.journey) { cancelJourney(); return; }
  const near = nearestStation();
  if (!near) return;
  currentAction = near;
  const id = near.action.id;
  const distance = Math.hypot(S.pos.x - near.st.stand.x, S.pos.z - near.st.stand.z);
  if (distance < 0.55) beginAction(id);
  else {
    startJourney(near.st.stand, () => beginAction(id));
    refreshAction();
  }
}

function beginAction(id) {
  S.journey = null;
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  S.sitting = null;
  const st = world.stations[id];
  if (st) faceFixed(st.look);

  if (SIT_IDS.has(id)) {
    const seat = st.seat;
    sitOn({
      x: seat.x, z: seat.z, seatY: seat.y, yaw: seat.yaw ?? 0, camYaw: seat.camYaw,
      style: seat.style || 'bench', stand: st.stand, spot: id,
    });
    return;
  }
  if (id === 'terrace') {
    openPause('Pause at the terrace', 'Look out over the ridges as the last light drains from the sky. The lamps behind you keep the courtyard warm.');
    return;
  }
  if (id === 'lamp' && S.lit) {
    openPause('Rest by the lamps', 'The flames lean and settle. Breathe with them for a moment before walking on.');
    return;
  }
  if (id === 'wish' && S.ribbons >= 12) {
    showCaption('Twelve ribbons move together on the line.');
    return;
  }
  const durations = {
    bell: 2.1, eave: 2.3, flowers: 1.6, altar: 2.0, lamp: 1.8,
    incense: 2.2, water: 1.9, diya: 2.6, wish: 2.2, wave: 2.8, namaste: 1.8,
  };
  S.act = { id, t: 0, dur: durations[id] || 1.4, label: actionLabel(id), fired: 0 };
}

function faceFixed(look) {
  S.yaw = Math.atan2(look.x - S.pos.x, look.z - S.pos.z);
}

function openPause(title, text) {
  dialogTitle.textContent = title;
  dialogText.textContent = text;
  if (!dialog.open) dialog.showModal();
  S.act = null;
}

function standUp() {
  const seat = S.sitting;
  S.sitting = null;
  if (seat && seat.stand) {
    S.pos.x = seat.stand.x;
    S.pos.z = seat.stand.z;
    S.pos.y = world.heightAt(S.pos.x, S.pos.z);
  }
  S.act = { id: 'stand', t: 0, dur: 0.45, label: 'Standing up' };
}

// getting up by walking away — no standing animation, the walk simply wins
function leaveSeat() {
  const seat = S.sitting;
  if (!seat) return;
  S.sitting = null;
  if (seat.stand) {
    S.pos.x = seat.stand.x;
    S.pos.z = seat.stand.z;
    S.pos.y = world.heightAt(S.pos.x, S.pos.z);
  }
  if (seat.spot === 'mat' || seat.spot === 'hillseat') audio.step(0.7);
}

function sitOn(seat) {
  S.sitting = { ...seat };
  S.pos.x = seat.x;
  S.pos.z = seat.z;
  S.pos.y = seat.seatY;  S.vel.set(0, 0, 0);
  S.camYaw = seat.camYaw ?? seat.yaw;
  S.camYawOff = 0;
  S.act = { id: 'sit', t: 0, dur: 0.8, label: 'Sitting down' };
  audio.bowl(seat.style === 'floor' ? 196 : 220);
  const lines = {
    mat: 'Cross-legged on the mat. The bowl hums once and fades into the rafters.',
    bench: 'You sit on the bench and let the courtyard go quiet.',
    pondbench: 'The pool holds the last of the light. You sit and watch it.',
    hillseat: 'The ridges go violet one after another. You watch them from the stone seat.',
  };
  showCaption(lines[seat.spot] || 'You sit and rest a while.');
}

function updateAct(dt) {
  const act = S.act;
  if (!act) return;
  act.t += dt;
  const { id, t } = act;
  const at = (time, fn) => {
    if (act.fired <= time && t >= time) { act.fired = time + 0.0001; fn(); }
  };
  if (id === 'bell') {
    at(0.52, () => {
      audio.bell();
      world.ringBell();
      pulseRope(1.0);
      showCaption('The bell answers across the courtyard.');
    });
    if (act.fired && t < 1.9) {
      world.bellRope.position.y = -Math.max(0, Math.sin((t - 0.5) * 7.2 - Math.PI / 2)) * 0.14;
    }
  } else if (id === 'eave') {
    at(0.5, () => {
      world.ringEaveBells();
      audio.tinkle(1);
      showCaption('Three small bells answer under the eave.');
    });
    at(1.15, () => { world.ringEaveBells(); audio.tinkle(0.55); });
  } else if (id === 'flowers') {
    at(0.62, () => {
      S.offered = !S.offered;
      world.setOffering(S.offered);
      audio.chime(S.offered ? 587 : 494);
      showCaption(S.offered ? 'Marigolds rest in the offering bowl.' : 'You gather the flowers back up.');
    });
  } else if (id === 'altar') {
    at(0.7, () => {
      if (S.lamps >= 3) {
        audio.chime(523);
        world.petalBurst(0.1, 1.35, 7.5, 16);
        showCaption('The shrine is deep in marigolds.');
        return;
      }
      S.lamps += 1;
      const level = S.lamps;
      world.offerToAltar(level);
      world.petalBurst(0.1, 1.35, 7.5, 26 + level * 6);
      audio.chime(523 + level * 40);
      showCaption(level === 1
        ? 'Marigolds join the flowers already on the altar.'
        : 'Another offering settles among the petals.');
    });
  } else if (id === 'lamp') {
    at(0.6, () => {
      S.lit = true;
      world.lightLamp();
      world.lightDiyas();
      audio.flame();
      audio.chime(523);
      showCaption('The hall wakes one flame at a time.');
    });
  } else if (id === 'incense') {
    at(0.75, () => {
      const first = !S.incense;
      S.incense = true;
      world.lightIncense();
      audio.incense();
      if (first) audio.chime(440);
      showCaption(first
        ? 'Three threads of smoke climb into the rafters.'
        : 'The smoke leans with your breath.');
    });
  } else if (id === 'water') {
    at(0.62, () => {
      // the rings spread where her hand meets the water, just past the tank edge
      world.splash(world.stations.water.stand.x + 1.15, world.stations.water.stand.z);
      audio.splash();
      showCaption('Ripples cross the lotus leaves.');
    });
  } else if (id === 'diya') {
    at(1.15, () => {
      world.floatDiya(9.58, 4.62);
      audio.floatLamp();
      showCaption('A clay lamp drifts out across the pool.');
    });
  } else if (id === 'wish') {
    at(0.85, () => {
      const r = world.tieRibbon();
      S.ribbons += 1;
      audio.rustle(1.1);
      audio.chime(494);
      showCaption(r
        ? (S.ribbons === 1 ? 'A ribbon joins the line. The banyan keeps it.' : 'Another wish stirs on the line.')
        : 'Twelve ribbons move together on the line.');
    });
  } else if (id === 'wave') {
    at(0.55, () => { audio.chime(392); audio.rustle(0.5); });
    at(1.4, () => showCaption('You wave at the lights in the valley. One of them seems to answer.'));
  } else if (id === 'namaste') {
    at(0.35, () => {
      audio.chime(523);
      showCaption(S.sitting
        ? 'Palms together. The evening holds still.'
        : 'Namaste — a small bow, and the courtyard bows back.');
    });
  } else if (id === 'sit' || id === 'stand') {
    if (t >= act.dur) { S.act = null; return; }
  }
  if (t >= act.dur && id !== 'sit' && id !== 'stand') {
    if (id === 'bell') world.bellRope.position.y = 0;
    S.act = null;
    if (id === 'lamp' && !S.sitHintShown) {
      S.sitHintShown = true;
      setTimeout(() => {
        if (!dialog.open && S.started) {
          openPause('Sit with the lamps', 'Warm light climbs the carved pillars. Take a breath before you go on.');
        }
      }, 900);
    }
  }
}

function doNamaste() {
  if (dialog.open) return;
  audio.unlock();
  if (S.journey) cancelJourney();
  if (S.act && S.act.id !== 'namaste') return;
  S.act = { id: 'namaste', t: 0, dur: 1.8, label: 'Namaste', fired: 0 };
}

function pulseRope(amount) {
  world.bellRope.position.y = -0.14 * amount;
}

function showCaption(text) {
  captionEl.textContent = text;
  captionEl.classList.add('show');
  S.captionUntil = performance.now() + 4200;
}

function refreshCaption(now) {
  if (S.captionUntil && now > S.captionUntil) {
    captionEl.classList.remove('show');
    S.captionUntil = 0;
  }
}

/* --------------------------------- sitting -------------------------------- */

function sittingAtBench() {
  const st = world.stations.bench;
  return { ...st.seat, stand: st.stand, yaw: Math.PI / 2 };
}

/* -------------------------------- start UI -------------------------------- */

function viewReady() {
  return S.started;
}

const startCard = document.querySelector('#start');
document.querySelector('#begin').addEventListener('click', () => {
  audio.unlock();
  S.started = true;
  startCard.classList.add('gone');
  setTimeout(() => { startCard.style.display = 'none'; }, 700);
  updateCamera(0.016, true);
});

document.querySelector('#open-help').addEventListener('click', () => {
  document.querySelector('#help').classList.toggle('open');
});
muteBtn.addEventListener('click', () => {
  audio.unlock();
  const next = !audio.muted;
  audio.setMuted(next);
  muteBtn.classList.toggle('muted', next);
  muteBtn.setAttribute('aria-label', next ? 'Turn sound on' : 'Turn sound off');
});
actBtn.addEventListener('click', pressAction);
const namasteBtn = document.querySelector('#namaste');
if (namasteBtn) namasteBtn.addEventListener('click', doNamaste);
document.querySelector('#zoom-in').addEventListener('click', () => zoomBy(-0.9));
document.querySelector('#zoom-out').addEventListener('click', () => zoomBy(0.9));
document.querySelector('#recenter').addEventListener('click', () => { audio.unlock(); recenterView(); });
dialog.querySelector('button').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { S.act = null; });

/* ---------------------------------- loop ---------------------------------- */

function resize() {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

let last = performance.now();
let frames = 0;
let slowTime = 0;
let quality = 2;

function tick(now) {
  const __t0 = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  const t = now / 1000;

  stepJourney(dt);
  if (!S.journey && !S.act) moveBy(dt);
  else if (S.act) {
    S.speed01 *= Math.max(0, 1 - dt * 8);
    S.vel.set(0, 0, 0);
  }
  updateAct(dt);
  applyPose(dt);
  updateAura(dt, t);

  world.update(dt, t, camera);
  if (!S.freeCam) updateCamera(dt);

  if (placeEl) {
    const name = zoneName();
    if (placeEl.dataset.zone !== name) {
      placeEl.dataset.zone = name;
      placeEl.textContent = name;
    }
  }
  refreshAction();
  refreshCaption(now);

  if (S.started) {
    const t0 = performance.now();
    world.beforeRender(renderer, scene, camera);
    const t1 = performance.now();
    renderer.render(scene, camera);
    if (QUERY.has('probe')) renderer.getContext().finish();
    const t2 = performance.now();
    window.__tReflect = t1 - t0;
    window.__tRender = t2 - t1;
  }

  window.__frames = (window.__frames || 0) + 1;
  window.__frameMs = dt * 1000;
  window.__info = renderer.info.render;
  frames += 1;
  if (frames > 90 && quality > 1) {
    frames = 0;
    if (dt > 0.028) slowTime += 1; else slowTime = Math.max(0, slowTime - 1);
    if (slowTime > 6) {
      quality -= 1;
      slowTime = 0;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality));
    }
  }
  window.__tickMs = performance.now() - __t0;
  requestAnimationFrame(tick);
}

function boot() {
  resize();
  S.pos.y = world.heightAt(S.pos.x, S.pos.z);
  updateCamera(0.016, true);
  visitor.root.position.set(S.pos.x, 0, S.pos.z);
  loadingEl.classList.add('gone');
  setTimeout(() => { loadingEl.style.display = 'none'; }, 600);
  requestAnimationFrame(tick);
}

// a small handle for automated checks (route screenshots, console checks)
window.__build = 'b19';
window.__courtyard = {
  build: 'b19', S, world, camera, visitor, renderer, scene, beginAction, pressAction, audio,
  setCamDist, recenterView, doNamaste, aura, refreshAction, nearestStation,
};

// Render one frame and hand back the pixels. Headless Chromium on a software
// GPU can take seconds to present a canvas frame, so screenshots taken through
// the page compositor go stale; this reads the drawing buffer directly instead.
window.__sync = () => { applyPose(0.016); updateCamera(0.016, true); };
// deterministic step for automated route checks (frame-rate independent)
window.__advance = (seconds, dt = 0.05) => {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i += 1) {
    const t = performance.now() / 1000 + i * dt;
    stepJourney(dt);
    if (!S.journey && !S.act) moveBy(dt);
    else if (S.act) { S.speed01 *= Math.max(0, 1 - dt * 8); S.vel.set(0, 0, 0); }
    updateAct(dt);
    applyPose(dt);
    updateAura(dt, t);
    world.update(dt, t, camera);
  }
  if (!S.freeCam) updateCamera(dt, true);
  return { pos: [S.pos.x, S.pos.z], act: S.act ? S.act.id : null, journey: !!S.journey };
};

// free camera for review shots: __look([px,py,pz], [tx,ty,tz])
window.__look = (pos, target) => {
  S.freeCam = true;
  camera.position.set(pos[0], pos[1], pos[2]);
  camera.lookAt(target[0], target[1], target[2]);
  camera.updateMatrixWorld();
};
window.__capture = (scale = 2) => {
  const prevRatio = renderer.getPixelRatio();
  renderer.setPixelRatio(scale);
  resize();
  world.beforeRender(renderer, scene, camera);
  renderer.render(scene, camera);
  const url = canvas.toDataURL('image/jpeg', 0.94);
  renderer.setPixelRatio(prevRatio);
  resize();
  updateCamera(0.016, true);
  return url;
};

// give the browser one frame to paint the loading text before heavy geometry work
requestAnimationFrame(() => setTimeout(boot, 60));
