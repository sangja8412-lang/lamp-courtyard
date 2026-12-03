import * as THREE from './three.module.js';
import { createTextures } from './textures.js';
import { buildWorld } from './world.js';
import { createVisitor, VISITOR_METRICS } from './visitor.js';
import { AudioEngine } from './audio.js';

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

const S = {
  pos: new THREE.Vector3(0, 0, -13.35),
  vel: new THREE.Vector3(),
  yaw: 0,
  camYaw: 0,
  camPitch: 0.2,
  camDist: 4.15,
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
  padEl.setPointerCapture(event.pointerId);
  padMove(event);
});
padEl.addEventListener('pointermove', padMove);
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  padEl.addEventListener(type, (event) => {
    if (joy.id === event.pointerId) resetPad();
  });
}

canvas.addEventListener('pointerdown', (event) => {
  if (input.look) return;
  canvas.setPointerCapture(event.pointerId);
  input.look = { id: event.pointerId, x: event.clientX, y: event.clientY, camYaw: S.camYaw, camPitch: S.camPitch, moved: 0 };
});
canvas.addEventListener('pointermove', (event) => {
  const g = input.look;
  if (!g || g.id !== event.pointerId) return;
  const dx = event.clientX - g.x;
  const dy = event.clientY - g.y;
  g.moved += Math.abs(dx) + Math.abs(dy);
  S.camYaw = g.camYaw - dx * 0.0062;
  S.camPitch = Math.min(0.62, Math.max(-0.06, g.camPitch + dy * 0.0034));
  S.lastDrag = performance.now();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  canvas.addEventListener(type, (event) => {
    const g = input.look;
    if (!g || g.id !== event.pointerId) return;
    input.look = null;
    if (g.moved < 10 && viewReady()) tapGround(event.clientX, event.clientY);
  });
}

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
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { resetPad(); input.look = null; }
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

function updateCamera(dt, snap = false) {
  const headY = 0.98 + S.pos.y + (S.sitting ? -0.18 : 0) + Math.sin(S.pose.crouch) * -0.2;
  camTarget.set(S.pos.x, headY + 0.12, S.pos.z);
  const cosP = Math.cos(S.camPitch);
  camWanted.set(
    camTarget.x - Math.sin(S.camYaw) * S.camDist * cosP,
    camTarget.y + Math.sin(S.camPitch) * S.camDist + 0.5,
    camTarget.z - Math.cos(S.camYaw) * S.camDist * cosP,
  );
  const groundHere = world.heightAt(camWanted.x, camWanted.z);
  const groundThere = world.heightAt(camTarget.x, camTarget.z);
  camWanted.y = Math.max(camWanted.y, Math.max(groundHere, groundThere) + 0.55);

  // pull the camera in if a wall, pillar or rock sits between it and the character
  let allowed = 1;
  const steps = 14;
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const px = camTarget.x + (camWanted.x - camTarget.x) * t;
    const pz = camTarget.z + (camWanted.z - camTarget.z) * t;
    const py = camTarget.y + (camWanted.y - camTarget.y) * t;
    if (world.blocked(px, pz, 0.1) || py < world.heightAt(px, pz) + 0.35) {
      allowed = (i - 1) / steps;
      break;
    }
  }
  if (allowed < 1) {
    const t = Math.max(0.22, allowed);
    camWanted.set(
      camTarget.x + (camWanted.x - camTarget.x) * t,
      camTarget.y + (camWanted.y - camTarget.y) * t,
      camTarget.z + (camWanted.z - camTarget.z) * t,
    );
  }
  const k = snap ? 1 : 1 - Math.exp(-7.5 * dt);
  camera.position.lerp(camWanted, k);
  lookAt.set(
    camTarget.x + Math.sin(S.camYaw) * 1.15,
    camTarget.y + 0.02,
    camTarget.z + Math.cos(S.camYaw) * 1.15,
  );
  camera.lookAt(lookAt);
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
  const crouch = P.crouch;
  const swingL = legSwing;
  const swingR = -legSwing;

  const hipSwingL = swingL * (1 - sit) + sit * 1.38;
  const hipSwingR = swingR * (1 - sit) + sit * 1.38;
  const kneeBendL = Math.max(0, -Math.sin(phase)) * 0.9 * walk * (1 - sit) + sit * 1.5 + crouch * 1.15;
  const kneeBendR = Math.max(0, Math.sin(phase)) * 0.9 * walk * (1 - sit) + sit * 1.5 + crouch * 1.15;

  visitor.legs.L.hip.rotation.x = hipSwingL + crouch * 0.5;
  visitor.legs.R.hip.rotation.x = hipSwingR + crouch * 0.5;
  visitor.legs.L.knee.rotation.x = -kneeBendL;
  visitor.legs.R.knee.rotation.x = -kneeBendR;
  visitor.legs.L.hip.rotation.z = 0.02;
  visitor.legs.R.hip.rotation.z = -0.02;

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
    S.sitting = null;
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
  { id: 'bell', label: 'Ring the bell' },
  { id: 'flowers', label: null },
  { id: 'lamp', label: null },
  { id: 'water', label: 'Touch the water' },
  { id: 'bench', label: 'Sit on the bench' },
  { id: 'terrace', label: 'Pause at the terrace' },
];

let currentAction = null;

function nearestStation() {
  let best = null;
  for (const action of ACTIONS) {
    const st = world.stations[action.id];
    if (!st) continue;
    const d = Math.hypot(S.pos.x - st.stand.x, S.pos.z - st.stand.z);
    if (!best || d < best.d) best = { action, st, d };
  }
  return best;
}

function actionLabel(id) {
  if (id === 'flowers') return S.offered ? 'Gather the flowers' : 'Offer flowers';
  if (id === 'lamp') return S.lit ? 'Rest by the lamps' : 'Light the lamp';
  return ACTIONS.find((a) => a.id === id)?.label || 'Explore';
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
  const id = actBtn.dataset.id;
  if (id === 'stop') { cancelJourney(); return; }
  if (id === 'stand') { standUp(); return; }
  if (!currentAction || S.act) return;
  const { st } = currentAction;
  const distance = Math.hypot(S.pos.x - st.stand.x, S.pos.z - st.stand.z);
  if (distance < 0.55) beginAction(id);
  else {
    startJourney(st.stand, () => beginAction(id));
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
  if (id === 'bench') {
    sitOn({ x: st.seat.x, z: st.seat.z, seatY: st.seat.y, yaw: Math.PI / 2, stand: st.stand });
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
  const durations = { bell: 2.1, flowers: 1.6, lamp: 1.8, water: 1.9 };
  S.act = { id, t: 0, dur: durations[id] || 1.4, label: actionLabel(id), fired: false };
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
  S.act = { id: 'stand', t: 0, dur: 0.45 };
}

function sitOn(seat) {
  S.sitting = { ...seat };
  S.pos.x = seat.x;
  S.pos.z = seat.z;
  S.pos.y = seat.y ?? world.heightAt(seat.x, seat.z);
  S.vel.set(0, 0, 0);
  S.camYaw = seat.yaw;
  S.act = { id: 'sit', t: 0, dur: 0.8 };
}

function updateAct(dt) {
  const act = S.act;
  if (!act) return;
  act.t += dt;
  const { id, t } = act;
  const at = (time, fn) => {
    if (!act.fired && t >= time) { act.fired = true; fn(); }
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
  } else if (id === 'flowers') {
    at(0.62, () => {
      S.offered = !S.offered;
      world.setOffering(S.offered);
      audio.chime(S.offered ? 587 : 494);
      showCaption(S.offered ? 'Marigolds rest in the offering bowl.' : 'You gather the flowers back up.');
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
  } else if (id === 'water') {
    at(0.62, () => {
      // the rings spread where her hand meets the water, just past the tank edge
      world.splash(world.stations.water.stand.x + 1.15, world.stations.water.stand.z);
      audio.splash();
      showCaption('Ripples cross the lotus leaves.');
    });
  } else if (id === 'sit') {
    if (t >= act.dur) {
      S.act = null;
      return;
    }
  } else if (id === 'stand') {
    if (t >= act.dur) {
      S.act = null;
      return;
    }
  }
  if (t >= act.dur && id !== 'sit' && id !== 'stand') {
    if (id === 'bell') world.bellRope.position.y = 0;
    S.act = null;
    if (id === 'lamp') {
      // offer the pause once the lamps are lit
      setTimeout(() => {
        if (!dialog.open && S.started) {
          openPause('Sit with the lamps', 'Warm light climbs the carved pillars. Take a breath before you go on.');
        }
      }, 900);
    }
  }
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
window.__build = 'b18';
window.__courtyard = { build: 'b18', S, world, camera, visitor, renderer, scene, beginAction, pressAction, audio };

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
