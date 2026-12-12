import * as THREE from './three.module.js?v=b38';
import { createTextures } from './textures.js?v=b38';
import { buildWorld, ROOF } from './world.js?v=b38';
import { createVisitor, VISITOR_METRICS } from './visitor.js?v=b38';
import { AudioEngine } from './audio.js?v=b38';
import { CourtyardLive, VISITOR_NAMES, nameFromIndex } from './live.js?v=b38';
import { CourtyardCast } from './remote.js?v=b38';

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
const liveRow = document.querySelector('#live-row');
const liveCountEl = document.querySelector('#live-count');
const liveNumEl = document.querySelector('#live-num');
const greetBtn = document.querySelector('#hello');
const lampsEl = document.querySelector('#lamps');
const lampNumEl = document.querySelector('#lamp-num');
const soloBtn = document.querySelector('#solo');

const QUERY = new URLSearchParams(location.search);
const LOW_FX = QUERY.has('low');
const NO_SHADOW = LOW_FX || QUERY.has('noshadow');
const NO_REFLECT = LOW_FX || QUERY.has('noreflect');
// ?live=off keeps a walk entirely local (and is how the offline path is checked)
const LIVE_OFF = QUERY.get('live') === 'off';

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
const CAM_FOV = 58;       // the everyday lens
const camera = new THREE.PerspectiveCamera(CAM_FOV, 1, 0.08, 500);
const clock = new THREE.Clock();
const audio = new AudioEngine();

const T = createTextures(renderer);
const world = buildWorld(scene, T, renderer);
if (NO_REFLECT) world.beforeRender = () => {};
if (LOW_FX) scene.traverse((o) => { if (o.isPointLight) o.visible = false; });
const visitor = createVisitor(T, { seed: 3 });
scene.add(visitor.root);

/* ------------------------------- name tags -------------------------------- */

// A small painted name tag over each visitor's head, the way a guide's party
// keeps its people apart: a translucent dark capsule, a thin gold rim and a
// soft cream name. The local visitor draws one from a temple-flavoured pool and
// keeps it for the whole session (sessionStorage), so a reload does not rename
// her mid-walk. Any other visitor (live presence) can be given one with
// `attachNameTag(object3d, name)` — the same tag, the same look.
// b35: the pool itself lives in `live.js`, because the name now travels as its
// index in that pool and the two files must agree on the order. Only the name
// this tab picked is kept here (an index in sessionStorage), so a reload does
// not rename her mid-walk.
const NAME_KEY = 'lamp-courtyard-name-ix';

function pickVisitorName() {
  try {
    const saved = sessionStorage.getItem(NAME_KEY);
    const index = saved === null ? NaN : Number(saved);
    if (Number.isInteger(index) && index >= 0 && index < VISITOR_NAMES.length) return index;
    // a tab from before b35 kept the name itself
    const legacy = VISITOR_NAMES.indexOf(sessionStorage.getItem('lamp-courtyard-name') || '');
    if (legacy >= 0) { sessionStorage.setItem(NAME_KEY, String(legacy)); return legacy; }
  } catch { /* private mode */ }
  const index = Math.floor(Math.random() * VISITOR_NAMES.length);
  try { sessionStorage.setItem(NAME_KEY, String(index)); } catch { /* private mode */ }
  return index;
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A tag sprite: 0.62 m wide, 0.18 m tall in the world, so it reads as a small
// badge over her head and never covers the courtyard behind her.
//
// Two flavours: the warm gold rim of a visitor who is here now, and a cooler,
// dimmer rim for the quiet pilgrims the courtyard keeps for company when
// nobody else is walking it — so a real person is never mistaken for one.
function makeNameTag(name, { dim = false, me = false } = {}) {
  // b36: the badge was 0.60 m wide with a 52% background, so against the dusk
  // it read as a smudge — the visitor asked for their own name to be clear. It
  // is now a little larger, nearly opaque, with a shadow under the letters and
  // a brighter rim; other visitors' tags keep a cooler, quieter tone but are
  // legible too.
  const W = 384;
  const H = 104;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, W, H);
  const pad = 6;
  roundRectPath(g, pad, pad, W - pad * 2, H - pad * 2, (H - pad * 2) / 2);
  g.fillStyle = dim ? 'rgba(16, 16, 26, 0.74)' : 'rgba(20, 14, 26, 0.9)';
  g.fill();
  g.strokeStyle = dim ? 'rgba(198, 208, 228, 0.7)' : 'rgba(255, 208, 148, 0.95)';
  g.lineWidth = 4.5;
  g.stroke();
  g.font = `${dim ? 600 : 700} 44px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0, 0, 0, 0.85)';
  g.shadowBlur = 6;
  g.shadowOffsetY = 1;
  g.fillStyle = dim ? 'rgba(236, 241, 250, 0.95)' : 'rgba(255, 244, 228, 1)';
  g.fillText(me ? `Me · ${name}` : name, W / 2, H / 2 + 2, W - pad * 2 - 16);
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: true, opacity: dim ? 0.9 : 1,
    toneMapped: false,
  }));
  sprite.scale.set(0.72, 0.195, 1);
  sprite.center.set(0.5, 0);          // the capsule sits ON the anchor point
  sprite.renderOrder = 4;
  return sprite;
}

const myNameIndex = pickVisitorName();
const myName = nameFromIndex(myNameIndex) || 'Visitor';
const myTag = makeNameTag(myName, { me: true });
scene.add(myTag);

// attach a tag over any visitor-like object; returns the sprite so a presence
// visitor can be re-positioned from its own root each frame
function attachNameTag(object3d, name, height = VISITOR_METRICS.labelY) {
  const tag = makeNameTag(name);
  object3d.add(tag);
  tag.position.set(0, height, 0);
  return tag;
}

// Where the arms hang from, so the greeting can roll the shoulders forward and
// put them back afterwards.
const ARM_BASE = {
  R: visitor.arms.R.shoulder.position.clone(),
  L: visitor.arms.L.shoulder.position.clone(),
};
// The palms-together pose, solved on this rig (see applyPose): palms meeting at
// the chest just above the sash, elbows hanging down and out, shoulders rolled
// in and forward, and a fingertip-deep stretch of the forearm so the short arms
// can actually reach each other.
const PRAY = {
  armR: -0.7323, armZ: 0.2767, elbow: -1.1305, elbowZ: 0.75,
  shoulderIn: 0.035, shoulderFwd: 0.05, reach: 0.024,
};

/* --------------------------- sharing the courtyard ------------------------ */

// Everyone else here is drawn by `remote.js` from the presence server; the two
// quiet pilgrims live in it too, and step away the moment a real visitor walks
// in. A phone draws fewer visitors than a desk does — the world is already
// carrying 200 draw calls and the far side of a courtyard is a small place.
const cast = new CourtyardCast(scene, T, {
  makeTag: makeNameTag,
  max: (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 6 : 8,
});
cast.addPilgrims(world);

let live = null;
let liveOnline = false;
// The pond's shared lamps: everyone here may set one, and the courtyard counts
// them while their visitor is still connected (`N lamps afloat`).
let peerLamps = new Set();
let lastPeers = [];

// Anyone may ask to be left alone: their own bow and lamp still travel, but no
// other visitor is drawn in the courtyard until they ask for company again.
const SOLO_KEY = 'lamp-courtyard-solo';
let hideOthers = (() => {
  try { return localStorage.getItem(SOLO_KEY) === '1'; } catch (error) { return false; }
})();

function setHideOthers(on) {
  hideOthers = !!on;
  S.hideOthers = hideOthers;
  try { localStorage.setItem(SOLO_KEY, on ? '1' : '0'); } catch (error) { /* private mode */ }
  if (soloBtn) {
    soloBtn.classList.toggle('on', !!on);
    soloBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    soloBtn.title = on ? 'Show everyone else in the courtyard' : 'Hide everyone else in the courtyard';
  }
  cast.sync(on ? [] : lastPeers);
}

if (soloBtn) {
  soloBtn.classList.toggle('on', hideOthers);
  soloBtn.setAttribute('aria-pressed', hideOthers ? 'true' : 'false');
  soloBtn.addEventListener('click', () => setHideOthers(!hideOthers));
}

function setLiveBadge(count, on) {
  if (!liveRow) return;
  liveRow.classList.toggle('on', !!on);
  if (liveNumEl && on) {
    liveNumEl.textContent = count <= 1 ? '1 here' : `${count} together`;
  }
}

// One lamp per visitor: mine is drawn where I set it, and every other visitor's
// lamp is drawn in the water where they set theirs, for as long as they are
// here. The count at the top of the screen is those lamps together.
function syncPondLamps(peers) {
  lastPeers = peers;
  const here = new Set();
  for (const peer of peers) {
    if (!peer.lamp) continue;
    here.add(peer.id);
    world.setPeerDiya(peer.id, peer.lamp.x, peer.lamp.z);
  }
  for (const id of [...peerLamps]) {
    if (!here.has(id)) world.clearPeerDiya(id);
  }
  peerLamps = here;
  const total = here.size + (S.lampAfloat ? 1 : 0);
  setLampBadge(total);
}

function setLampBadge(total) {
  if (!lampsEl) return;
  lampsEl.classList.toggle('on', !!liveOnline && total > 0);
  if (lampNumEl) lampNumEl.textContent = total === 1 ? '1 lamp afloat' : `${total} lamps afloat`;
}

function startSharing() {
  if (LIVE_OFF || live) return;
  live = new CourtyardLive({
    nameIndex: myNameIndex,
    onPeers: (peers) => {
      lastPeers = peers;
      cast.sync(hideOthers ? [] : peers);
      syncPondLamps(peers);
    },
    onCount: (count) => setLiveBadge(count, liveOnline),
    onGreet: ({ name }) => showCaption(`${name} greets you — Namaste 🙏`),
    onExchange: ({ name }) => exchangeNamaste(name),
    onStatus: (status) => {
      liveOnline = status === 'online';
      setLiveBadge(live ? live.count() : 1, liveOnline);
      // without the server nobody else can be shown, and the pilgrims return
      if (!liveOnline) {
        cast.sync([]);
        syncPondLamps([]);
      }
    },
  });
  live.start();
}

// What the courtyard is doing right now, in the shape the presence server keeps:
// place, heading, walking, sitting (and how), the tower climb, any gesture that
// began — stamped, so the far side can play it from its own first breath — and
// the lamp I set on the pool, if I have one afloat.
function presencePose() {
  return {
    x: S.pos.x, y: S.pos.y, z: S.pos.z,
    facing: S.yaw,
    walking: !!(S.speed01 > 0.06 || S.vel.lengthSq() > 0.02 || S.journey),
    sit: S.sitPose,
    sitStyle: (S.sitStyle || S.lastSitStyle) === 'floor' ? 1 : 0,
    climb: !!S.climb,
    started: !!S.started,
    act: S.act,
    lamp: S.lampAfloat,
  };
}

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
  const nam = S.act && S.act.id === 'namaste' ? S.act : null;
  let want = S.sitPose * ((S.sitStyle || S.lastSitStyle) === 'floor' ? 1 : 0.5);
  if (nam) {
    // the greeting gathers a warm light while she is bowed, and lets it go
    const tt = nam.t;
    const bloom = Math.max(0, Math.min(1, (tt - 0.9) / 0.55)) * (tt > 2.1 ? Math.max(0, 1 - (tt - 2.1) / 0.8) : 1);
    want = Math.max(want, 0.18 + 0.55 * bloom);
  }
  // the lamp-lit ring that follows her round the hall, and how far she has come
  const pari = S.pari ? S.pari.glow : 0;
  if (pari > 0.01) want = Math.max(want, pari);
  auraLevel += (want - auraLevel) * Math.min(1, dt * 3.2);
  aura.visible = auraLevel > 0.02;
  if (!aura.visible) return;
  aura.position.set(S.pos.x, world.heightAt(S.pos.x, S.pos.z, S.pos.y) + 0.015, S.pos.z);
  const ring = auraParts.ring;
  ring.scale.setScalar(1 + 0.06 * Math.sin(t * 1.6) + pari * 0.5);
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

/* ------------------------------- parikrama -------------------------------- */

// Walking round the hall the way a temple is walked: keep the shrine on your
// right and go clockwise. Nothing is pressed, nothing is counted and nothing is
// announced — while she keeps turning that way, a quiet gold ring glows at her
// feet and deepens the further round she gets; stop or turn back and it fades.
// The other way round is the way a funeral is walked, so it is simply not lit:
// no warning, no scolding, and pacing back and forth gains nothing (the turn is
// signed, so the glow only grows on the clockwise way).
const PARI = {
  cx: 0,
  cz: 5.0,                  // the hall's own centre
  innerX: 6.3,              // the hall's own walls (6.0) and a body's width
  front: 0.2,               // its front wall …
  back: 10.4,               // … and its rear wall: the plinth itself is walkable
  outerX: 10.4,             // the compound walk
  outerZ: 13.3,             // the kerb of the hill terrace
  south: -16.6,             // the whole forecourt is part of the ring
  full: Math.PI * 2,
  maxStep: 0.35,            // a move this large is no step (a ride, a tab waking up)
  decay: 0.5,               // per second, once she has left the ring
};

function inParikramaRing(x, z) {
  if (S.pos.y > 1.6 || S.climb) return false;
  if (Math.abs(x) > PARI.outerX || z > PARI.outerZ || z < PARI.south) return false;
  // the plinth (walls, altar, mats, steps) is not the corridor round it
  if (Math.abs(x) < PARI.innerX && z > PARI.front && z < PARI.back) return false;
  return true;
}

function updateParikrama(dt) {
  const p = S.pari;
  const x = S.pos.x;
  const z = S.pos.z;
  const inside = inParikramaRing(x, z);
  const theta = Math.atan2(z - PARI.cz, x);
  const step = Math.hypot(x - p.x, z - p.z);
  if (!inside) {
    p.theta = null;
    p.x = x; p.z = z;
    p.prog = Math.max(0, p.prog - PARI.decay * dt);
  } else if (p.theta === null || step > PARI.maxStep) {
    p.theta = theta; p.x = x; p.z = z;
  } else {
    p.x = x; p.z = z;
    if (step >= 0.002) {
      const turn = -angleDelta(p.theta, theta);   // clockwise round the hall is positive
      p.theta = theta;
      // a full turn of the quiet ring is where the light is brightest; going on
      // past it simply starts the next round
      p.prog = Math.max(0, p.prog + turn);
      if (p.prog > PARI.full) p.prog = PARI.full;
    }
  }
  // the light at her feet follows the walk: nothing while she is not walking
  // the way round, a low ring when she begins, deepening as she comes round
  const want = inside && p.prog > 0.25
    ? 0.22 + 0.55 * Math.min(1, p.prog / PARI.full)
    : 0;
  p.glow += (want - p.glow) * Math.min(1, dt * 1.8);
  if (p.glow < 0.002) p.glow = 0;
}

const S = {
  pos: new THREE.Vector3(0, 0, -13.35),
  vel: new THREE.Vector3(),
  yaw: 0,
  camYaw: 0,
  camYawView: 0,
  camPitch: 0.2,
  camDist: 5.2,
  camDistTarget: 5.2,
  camYawOff: 0,
  camUse: 5.2,
  camFocusY: 1.1,
  camLift: 0,
  camShoulder: 0,
  camLeaf: 0,
  camOver: 0,
  poolView: 0,
  poolViewOn: false,
  stride: 0,
  visY: 0,
  speed01: 0,
  sitting: null,
  sitMove: null,
  sitPose: 0,
  sitStyle: 'bench',
  lastSitStyle: 'bench',
  journey: null,
  act: null,
  climb: null,
  summitAmt: 0,
  onSummit: false,
  pose: {
    armR: 0, armL: 0, armRz: 0, armLz: 0, elbowR: 0, elbowL: 0, elbowZ: 0, pray: 0,
    spineX: 0, headX: 0, headY: 0, crouch: 0, legs: 0, sit: 0, lean: 0,
  },
  lastDrag: 0,
  lastStep: 0,
  lampOn: new Set(),
  incenseOn: new Set(),
  offered: new Map(),
  ribbons: new Map(),
  // b35: the lamp this visitor set on the pool (shared while they are here), and
  // the parikrama round being walked round the hall
  lampAfloat: null,
  pari: { prog: 0, theta: null, glow: 0, x: 0, z: 0 },
  hideOthers,
  shankhaHeard: false,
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
const poolCam = new THREE.Vector3();
const poolAim = new THREE.Vector3();
const overSpot = new THREE.Vector3();

const CAM_MIN = 3.2;      // the closest the buttons or a pinch can pull the view
const CAM_MAX = 10.5;     // the widest
const CAM_BODY = 2.7;     // the camera keeps this much room behind the visitor when it can
const CAM_TIGHT = 0.95;   // …but in a lane too narrow for that it comes right in
const CAM_GAP = 1.7;      // b26: and never closer than this to her head, measured in 3D —
                          // when the room behind runs out it rides up over her instead
const CAM_PAD = 0.32;     // how far the camera stays off a wall or a roof edge
const CAM_START_PAD = 0.20; // b27: …and how much it asks for right at her head
const CAM_DEFAULT = 5.2;

// b31: the boom rides off her right shoulder. An r/threejs note made the point
// that the lens sat dead behind her head, so her back and cloak covered the very
// ground she was walking into — the paving, the steps, the path between the beds.
// The boom now stands a little to the right of her aim line and looks along it
// instead of at her, which puts her on the left third of the frame and leaves the
// way ahead open. The step is a fraction of the boom (a constant ~5° of framing)
// so it holds when the view is zoomed, it is capped, and it falls away wherever
// the spot has no room — a wall at her right, the 1.2 m stair slot, the climb over
// her head at the pool.
const SHOULDER_RATIO = 0.088;  // lateral step per metre of boom
const SHOULDER_MIN = 0.12;     // …but never less than this on a short boom
const SHOULDER_MAX = 0.62;     // …and never more than this on a long one
const SHOULDER_AIM = 0.88;     // how much of the step the aim point takes: the look
                               // stays parallel to her path rather than turning back
const SHOULDER_DROP = 0.10;    // and a touch lower, so the ground ahead is in frame

// b29: the lane beside the Lotus Pool. The hall's wall is 0.6 m behind her back and
// the water is open in front, so the lens has nowhere to go but up: it climbs to
// this height over her head and looks down the water she is facing instead of
// swinging a radian and a half aside to find room at her own level.
const CAM_POOL_OVER = 2.55;

// b29: and the lookout that shows the whole pool at once — a fixed boom above the
// pool's south-west shore, wide enough (76°) that the water, the lotus, the reeds
// and the rim all sit inside a 390-wide portrait frame at the same time. It swings
// with her press, not with her feet, and a slow drift keeps it from being a still.
const POOL_LOOK = {
  az: 3.50,        // where the boom stands, measured round the pool from +x
  radius: 7.75,    // out from the middle of the water
  height: 9.2,
  target: [13.2, 0.2, 3.3],
  fov: 78,
};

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
//
// The march is continuous: it samples roughly every 0.16 m along the ray and
// then bisects the last free stretch, so the distance the camera gets back
// changes smoothly as the visitor walks. (The old 12-step version quantised it
// into 0.4 m slices, which is what made the view snap from one slice to the
// next near a wall.)
function clearDistance(yaw, dist) {
  const cosP = Math.cos(S.camPitch);
  const dx = -Math.sin(yaw) * cosP;
  const dz = -Math.cos(yaw) * cosP;
  const totalY = Math.sin(S.camPitch) * dist + 0.45;
  const blockedAt = (t) => {
    const px = camTarget.x + dx * dist * t;
    const pz = camTarget.z + dz * dist * t;
    const py = camTarget.y + totalY * t;
    return py < world.heightAt(px, pz, py) + 0.38
      || world.camBlocked(px, py, pz, camPadAt(dist * t));
  };
  const stepT = 0.16 / Math.max(0.25, dist);
  let lo = 0;
  for (let t = stepT; ; t += stepT) {
    const tc = Math.min(1, t);
    if (blockedAt(tc)) {
      let hi = tc;
      for (let i = 0; i < 6; i += 1) {
        const mid = (lo + hi) / 2;
        if (blockedAt(mid)) hi = mid; else lo = mid;
      }
      return Math.max(0.7, dist * lo - 0.1);
    }
    lo = tc;
    if (tc >= 1) break;
  }
  return dist;
}

// b27: the clearance the lens keeps from stone ramps in with distance instead of
// starting at its full 0.32 m. A visitor can stand 0.24 m from a pillar, a wall or
// the cheek of the stair (that is the walking pad), so demanding 0.32 m right at
// her head made every direction read as "blocked" the moment she came close to
// one — the view then dropped to 0.95 m and climbed over her head beside any wall.
// At her head the pad is her own walking clearance; 0.35 m out it is the lens pad.
function camPadAt(reach) {
  return Math.min(CAM_PAD, CAM_START_PAD + reach * 0.36);
}

// Is the visitor's head actually in view from a camera spot? Used before the
// camera is allowed to climb: rising over her head is only worth anything if
// nothing (a roof slab, a hanging lamp) ends up between the lens and her.
function sightlineClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.2) return true;
  const steps = Math.max(2, Math.round(len / 0.16));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
    if (py < world.heightAt(px, pz, py) + 0.26) return false;
    if (world.camBlocked(px, py, pz, camPadAt(len * t))) return false;
  }
  return true;
}

// Directions the camera looks for room in when the visitor's back is against
// something. Scanned nearest-first on both sides, so it picks the smallest turn
// that clears the view.
const CAM_SCAN = [0.16, -0.16, 0.32, -0.32, 0.5, -0.5, 0.7, -0.7, 0.92, -0.92, 1.15, -1.15];

// b27: the same idea on a finer, wider fan — every 0.15 rad out to 1.95 either
// side. Scored against the turn it costs, so the view settles on a direction with
// real room rather than on the first ray that happens to be a little longer.
const CAM_FAN = (() => {
  const out = [];
  for (let a = 0.15; a <= 1.96; a += 0.15) out.push(+a.toFixed(2), +(-a).toFixed(2));
  return out;
})();

// The smoothed camera can cut a corner the wanted spot never takes: a fast drag
// swings the wanted position to the far side of a wall in one frame, and the
// position lerp walks the camera straight through that wall — half a second of
// the inside of the stone before it comes out the other side. So the real,
// smoothed position is walked back along its own line from the focus point and
// stopped in front of the first solid thing it would have crossed.
function clampCameraToLine() {
  const ax = camTarget.x, ay = camTarget.y, az = camTarget.z;
  const dx = camera.position.x - ax;
  const dy = camera.position.y - ay;
  const dz = camera.position.z - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.2) return;
  const solid = (t) => {
    const px = ax + dx * t, py = ay + dy * t, pz = az + dz * t;
    return py < world.heightAt(px, pz, py) + 0.38 || world.camBlocked(px, py, pz, camPadAt(len * t));
  };
  const stepT = 0.14 / len;
  let free = 0;
  for (let t = stepT; ; t += stepT) {
    const tc = Math.min(1, t);
    if (solid(tc)) {
      let lo = free;
      let hi = tc;
      for (let i = 0; i < 6; i += 1) {
        const mid = (lo + hi) / 2;
        if (solid(mid)) hi = mid; else lo = mid;
      }
      const want = Math.max(0.55, len * lo - 0.08);
      // b27: a graze at the far end of the line (a column's pad clipping the last
      // half metre, where the clearance march and this one sample differently) is
      // not a reason to yank the view in for two frames and let it back out. Only
      // a line that is properly cut across is worth moving the camera for.
      if (want >= len || want > len * 0.55) return;
      // b26: coming in along the line shrinks the *height* too, and that is how
      // the view ended up sitting on the back of her head beside the roof stair
      // and the shikhara. If the free stretch is shorter than the gap we keep
      // from her, come in the same way but stay up: the head is small, so going
      // over it keeps the courtyard and the sky in the frame.
      // b27: …but only where she is really in view from up there. Climbing over
      // her head beside the covered walk's roof put the roof between the lens and
      // her and filled the frame with its top; the climb is now taken only when
      // the line from her head to the raised spot is clear.
      if (want < CAM_GAP) {
        const f = want / len;
        const hx = dx * f;
        const hz = dz * f;
        let hy = dy;
        for (let i = 0; i < 7; i += 1) {
          const px = ax + hx, py = ay + hy, pz = az + hz;
          if (Math.hypot(hx, hy, hz) >= CAM_GAP
            && py > world.heightAt(px, pz, py) + 0.34
            && !world.camBlocked(px, py, pz, CAM_PAD)
            && sightlineClear(ax, ay, az, px, py, pz)) {
            camera.position.set(px, py, pz);
            if (window.__camStats) window.__camStats.rise += 1;
            return;
          }
          hy += 0.4;
        }
      }
      const f = want / len;
      camera.position.set(ax + dx * f, ay + dy * f, az + dz * f);
      if (window.__camStats) window.__camStats.pull += 1;
      return;
    }
    free = tc;
    if (tc >= 1) break;
  }
}

// b31: how much of the shoulder step a spot can carry. The boom's own spot has
// already been found clear, but the lateral step is a new place in the world: a
// wall at her right, a veranda column, the cheek of the stair. Quarters of the
// step are tried from the widest down and the first free one is taken — free at
// the lens's height, off the stone by the lens pad, and still with her head in
// sight from there (a step that hid her behind a corner is no good).
function shoulderRoom(bx, by, bz, yaw, want) {
  if (want <= 0.001) return 0;
  const rx = -Math.cos(yaw);   // the visitor's right, world
  const rz = Math.sin(yaw);
  for (let f = 1; f > 0.3; f -= 0.25) {
    const px = bx + rx * want * f;
    const pz = bz + rz * want * f;
    if (by < world.heightAt(px, pz, by) + 0.3) continue;
    if (world.camBlocked(px, by, pz, CAM_PAD)) continue;
    if (!sightlineClear(camTarget.x, camTarget.y, camTarget.z, px, by, pz)) continue;
    return want * f;
  }
  return 0;
}

// b31: the lens is not allowed to sit inside a crown. The dip under the leaves is
// the first answer (b27) and it is taken before the camera is placed, but it is
// refused where the tree's own trunk or a lamp post stands at that spot — a pad's
// width away from a trunk counted as blocked — and the camera then stayed buried in
// the leaves for as long as the walk went on: the whole frame green, the note that
// came with the Meadow Walk recording. Here, once the camera is placed, a crown it
// is standing in is read and the lens is moved out of it: under the leaves where
// it can (a trunk is thin, so a tighter pad than the wall's is enough), otherwise
// step in along its own line until the leaves are behind it, never closer than the
// head gap. The move is eased in and out, so it cannot flicker frame to frame.
const camLeafSpot = new THREE.Vector3();
function outOfLeaves() {
  const p = camera.position;
  const floor = world.camDuck(p.x, p.y, p.z);
  if (floor >= p.y - 0.02) return false;      // not in a crown
  const ax = camTarget.x, ay = camTarget.y, az = camTarget.z;
  // 1) the dip under the leaves, with a tighter pad — the trunk beside it is what
  //    refused the ordinary dip, and 0.10 m off a trunk is not inside it
  const low = Math.max(floor, world.heightAt(p.x, p.z, floor) + 0.3, ay - 0.35);
  if (low < p.y
    && !world.camBlocked(p.x, low, p.z, 0.1)
    && sightlineClear(ax, ay, az, p.x, low, p.z)) {
    camLeafSpot.set(p.x, low, p.z);
    return true;
  }
  // 2) step in along the line the boom already keeps, until the crown is behind
  const dx = p.x - ax, dy = p.y - ay, dz = p.z - az;
  for (let f = 0.94; f > 0.32; f -= 0.06) {
    const qx = ax + dx * f, qy = ay + dy * f, qz = az + dz * f;
    if (Math.hypot(qx - ax, qy - ay, qz - az) < CAM_GAP) break;
    if (world.camDuck(qx, qy, qz) < qy - 0.02) continue;
    if (qy < world.heightAt(qx, qz, qy) + 0.35) continue;
    if (world.camBlocked(qx, qy, qz, CAM_PAD)) continue;
    if (!sightlineClear(ax, ay, az, qx, qy, qz)) continue;
    camLeafSpot.set(qx, qy, qz);
    return true;
  }
  return false;
}

function updateCamera(dt, snap = false) {
  const headY = 0.98 + S.pos.y + (S.sitPose > 0.001 ? -0.16 * S.sitPose : 0) + Math.sin(S.pose.crouch) * -0.2;
  // The focus point follows the head through a spring: a step onto the plinth, a
  // stair or sitting down no longer kicks the view up or down for a frame.
  S.camFocusY += (headY - S.camFocusY) * (snap ? 1 : 1 - Math.exp(-9 * dt));
  // b27: the drag is smoothed as a *turn*, not as a straight line between two
  // camera positions. Sliding the position from the old spot to the new one let
  // the lens cut across a post or the lip of the covered walk, and the clamp then
  // pinned it there frame after frame — the stuck close-up that shook on the
  // stair. Turning instead keeps the camera on the line the clearance test has
  // already found free, so there is no corner to cut.
  if (snap) S.camYawView = S.camYaw;
  else {
    const dView = ((S.camYaw - S.camYawView + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    S.camYawView += dView * (1 - Math.exp(-10 * dt));
  }
  const viewYaw = S.camYawView;
  camTarget.set(S.pos.x, S.camFocusY + 0.12, S.pos.z);
  // b28: on the crown the view steps back and up on its own, so the visitor is
  // one small figure on top of the world instead of a close-up of her back
  const summit = S.summitAmt * S.summitAmt * (3 - 2 * S.summitAmt);
  const wantDist = S.camDistTarget + 1.5 * summit;
  S.camDist += (wantDist - S.camDist) * (snap ? 1 : 1 - Math.exp(-7 * dt));
  const dist = S.camDist;
  const pitch = S.camPitch + 0.10 * summit;

  // If the visitor's back is against a wall or a pillar, look for a little more
  // room around them instead of shoving the view into their head.
  //
  // The chosen direction is kept with a margin (hysteresis): another direction
  // has to be clearly better before the view swings over, and the view only
  // drifts back to straight-behind once straight-behind is comfortably open.
  // Without that margin the camera used to shuttle between a wall and the open
  // floor beside it every other frame — the "드드드득" shake.
  const clearHere = clearDistance(viewYaw + S.camYawOff, dist);
  let clear = clearHere;
  let best = clearHere;
  let bestOff = S.camYawOff;
  // b27: when the pointed view has no room, look at a fan of directions and score
  // each on how much room it gives minus how far it turns away from where the
  // player pointed. The old rule took the *first* direction that was slightly
  // better, which near the roof stair picked a ray that grazed a veranda post: a
  // few hundredths of a radian either way flipped the camera between the far spot
  // and her head, frame after frame. Scoring the whole fan, with the turn as a
  // cost, keeps it on the direction that is properly clear.
  // b27: the west stair is a 1.2 m slot — stone cheek on one side, the covered
  // walk's roof at shoulder height on the other, veranda columns 0.4 m beyond. No
  // camera direction but along the flight has room, and the general rules spent
  // the climb flipping between a spot over the veranda and the back of her head.
  // On the flight the view keeps to the flight: behind her, within a small margin
  // either side, at the normal distance.
  const flight = world.onFlight(S.pos.x, S.pos.z, S.pos.y);

  // b29: standing beside the Lotus Pool with the water in front of her is the one
  // place the follow camera cannot solve by turning. The hall's wall is 0.6 m
  // behind her back, so b27's fan swings the view up to a radian and a half away
  // to find room — which throws the pool, the very thing she turned to look at,
  // out of the frame, and until the swing arrives the lens rides in on the back of
  // her head. Here the view instead steps *up* over her and keeps her direction,
  // so turning toward the water shows the water.
  let facesWater = false;
  let clearBehind = dist;
  if (world.poolZone && world.poolZone(S.pos.x, S.pos.z)) {
    for (let d = 1.0; d <= 7.0; d += 1.0) {
      if (world.overPool(S.pos.x + Math.sin(viewYaw) * d, S.pos.z + Math.cos(viewYaw) * d)) {
        facesWater = true;
        break;
      }
    }
    // the room straight behind her aim — not behind the view the fan has already
    // swung aside, which would report the water lane as roomy once it had turned
    if (facesWater) clearBehind = clearDistance(viewYaw, dist);
  }
  const wantOver = !flight && facesWater && clearBehind < 2.2 ? 1 : 0;
  S.camOver += (wantOver - S.camOver) * (snap ? 1 : 1 - Math.exp(-5.5 * dt));
  if (S.camOver < 0.002) S.camOver = 0;
  const over = S.camOver * S.camOver * (3 - 2 * S.camOver);
  const overMode = over > 0.4;

  let clearBack = null;
  let backOff = 0;
  if (flight) {
    const dev = ((S.camYaw + S.camYawOff - S.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    let keep = S.yaw + Math.max(-0.36, Math.min(0.36, dev));
    let keepClear = clearDistance(keep, dist);
    // straight down the flight is always the roomiest direction there; take it
    // whenever the allowed lean away from it would cost the view distance
    const axisClear = clearDistance(S.yaw, dist);
    if (axisClear > keepClear + 0.2) { keep = S.yaw; keepClear = axisClear; }
    bestOff = ((keep - viewYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    clear = keepClear;
  } else if (clearHere < CAM_BODY && !overMode) {
    // staying where the view already is carries a small weight, so a direction
    // has to buy something real before the view swings away from the pointed one
    let score = Math.min(clearHere, CAM_BODY + 1) + (Math.abs(S.camYawOff) > 0.002 ? 0.18 : 0.28);
    for (const off of CAM_FAN) {
      const c = clearDistance(viewYaw + off, dist);
      if (c < CAM_TIGHT + 0.2) continue;
      const sc = Math.min(c, CAM_BODY + 1) - 0.45 * Math.abs(off);
      if (sc > score) { score = sc; best = c; bestOff = off; clear = c; }
    }
    backOff = ((S.yaw - viewYaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    if (Math.abs(backOff) > 0.3) {
      const c = clearDistance(viewYaw + backOff, dist);
      clearBack = c;
      const sc = Math.min(c, CAM_BODY + 1) - 0.3 * Math.abs(backOff);
      if (c >= CAM_TIGHT + 0.2 && sc > score) { score = sc; best = c; bestOff = backOff; clear = c; }
    }
  }
  if (overMode) bestOff = 0;   // keep her aim: the climb does the work, not a turn
  const wasJammed = clearHere < CAM_GAP;
  const offRate = flight ? 14 : (wasJammed ? 20 : 3.4);
  if (snap) S.camYawOff = bestOff;
  else {
    // b27: a view with no room at all turns out of the way briskly. At the old
    // 3.4/s the swing took over half a second, and until it got there the lens
    // sat in the tight fallback half a metre behind her — the sudden close-up
    // while the stairs were being climbed. A merely crowded side still eases
    // round, so the ordinary "swing aside by a wall" look is unchanged.
    // and however brisk, the swing may carry the lens no faster than about
    // 12 m/s: with the zoom far out a whole radian in one frame is a teleport.
    const swing = (bestOff - S.camYawOff) * (1 - Math.exp(-offRate * dt));
    const budget = (0.2 / Math.max(1.5, dist)) * Math.min(2.5, dt * 60);
    S.camYawOff += Math.max(-budget, Math.min(budget, swing));
    if (Math.abs(S.camYawOff) < 0.002) S.camYawOff = 0;
  }
  const yaw = viewYaw + S.camYawOff;

  // b27: the distance follows the direction the camera has actually reached, not
  // the one it is on its way to. Taking the clearance of the *target* direction
  // aimed the lens metres down a ray whose free stretch was half a metre, and the
  // clamp then snapped it onto the back of her head while the swing caught up.
  const clearNow = clearDistance(yaw, dist);

  // The distance out is smoothed in both directions — pulled in briskly when a
  // wall arrives, let back out gently when it opens — and the lift over a really
  // crowded spot is smoothed the same way. Nothing here is ever assigned raw.
  //
  // b25: the 2.7 m body distance used to be a hard floor, so in the 1.2 m walk
  // between the hall and the lotus pool the view was pushed *into* the hall
  // wall and the whole screen went brown. When there is less room than that,
  // the camera now comes in close and rides up over the head instead.
  const targetUse = Math.min(dist, Math.max(clear, CAM_TIGHT));
  if (snap) S.camUse = targetUse;
  else {
    const kUse = targetUse < S.camUse ? 12 : 4.5;
    S.camUse += (targetUse - S.camUse) * (1 - Math.exp(-kUse * dt));
  }
  const use = S.camUse;
  const cosP = Math.cos(pitch);
  // b26: as the room behind runs out the camera climbs over her head (up to
  // about two metres) instead of dropping onto it, so no frame is ever a
  // close-up of her hair.
  // b27: the climb stops under the lowest thing overhead. Beside the roof stair
  // the covered walk's roof is at head height, so climbing took the lens over its
  // edge and the slab then hid her; in the lamp hall it climbed into the pierced
  // brass lamps. Keeping 0.42 m clear of the ceiling under the head and under the
  // wanted spot leaves the view level and low instead.
  let wantLift = use < CAM_BODY - 0.15 ? Math.min(2.2, (CAM_BODY - use) * 0.78) : 0;
  if (wantLift > 0) {
    const bx = camTarget.x - Math.sin(yaw) * use * cosP;
    const bz = camTarget.z - Math.cos(yaw) * use * cosP;
    const ceil = Math.min(
      world.ceilingAt(S.pos.x, S.pos.z, headY),
      world.ceilingAt(bx, bz, headY),
    );
    const baseY = camTarget.y + Math.sin(pitch) * use + 0.45;
    if (ceil < 90) wantLift = Math.max(0, Math.min(wantLift, ceil - 0.42 - baseY));
  }
  S.camLift += (wantLift - S.camLift) * (snap ? 1 : 1 - Math.exp(-6 * dt));

  const cosP2 = Math.cos(pitch);
  camWanted.set(
    camTarget.x - Math.sin(yaw) * use * cosP2,
    camTarget.y + Math.sin(pitch) * use + 0.45 + S.camLift,
    camTarget.z - Math.cos(yaw) * use * cosP2,
  );
  const groundHere = world.heightAt(camWanted.x, camWanted.z, camWanted.y);
  camWanted.y = Math.max(camWanted.y, Math.max(groundHere, camTarget.y - 1.0) + 0.45);

  // The view never leaves the grounds: past the boundary there is nothing but
  // unlit ground and the back of the rim rocks, and a camera that walked out
  // there filled the frame with black. b28 keeps a wider frame for the lens than
  // for the feet, so a bench at the far edge can be looked at from behind it.
  const edge = 0.55;
  const cb = world.camBounds || world.bounds;

  // Foliage is soft: a crown hanging over the wanted spot must not swallow the
  // view. Rather than pulling the camera in (the body distance floor refuses to
  // come closer anyway), it dips under the leaves and keeps the visitor in frame.
  // b27: …and only where the dip itself is clear. Over the stair the crown of the
  // garden's banyan hangs just past the flight, and dipping under it dropped the
  // lens to her shoulder height in the 1.2 m slot between the cheek and the
  // covered walk, where the clamp then held it against the stone.
  const duck = world.camDuck(camWanted.x, camWanted.y, camWanted.z);
  if (duck < camWanted.y) {
    const low = Math.max(duck, groundHere + 0.5, camTarget.y - 0.35);
    if (low < camWanted.y
      && !world.camBlocked(camWanted.x, low, camWanted.z, CAM_PAD)
      && sightlineClear(camTarget.x, camTarget.y, camTarget.z, camWanted.x, low, camWanted.z)) {
      camWanted.y = low;
    }
  }

  // b31: the step off her right shoulder, taken after the spot itself is settled
  // so it is the lens's own place in the world that is tested. It eases in gently
  // and out briskly — a wall arriving at her right should not leave the lens
  // inside it for a fifth of a second.
  const wantShoulderMax = Math.min(SHOULDER_MAX, Math.max(SHOULDER_MIN, use * SHOULDER_RATIO));
  let wantShoulder = wantShoulderMax * (1 - over) * (1 - S.poolView);
  if (flight) wantShoulder *= 0.35;   // the stair slot turns its own view aside
  const shoulder = shoulderRoom(camWanted.x, camWanted.y, camWanted.z, yaw, wantShoulder);
  S.camShoulder += (shoulder - S.camShoulder)
    * (snap ? 1 : 1 - Math.exp(-(shoulder < S.camShoulder ? 12 : 4.5) * dt));
  if (S.camShoulder < 0.002) S.camShoulder = 0;
  const shX = -Math.cos(yaw);
  const shZ = Math.sin(yaw);
  camWanted.x += shX * S.camShoulder;
  camWanted.z += shZ * S.camShoulder;

  camWanted.x = Math.min(Math.max(camWanted.x, cb.minX + edge), cb.maxX - edge);
  camWanted.z = Math.min(Math.max(camWanted.z, cb.minZ + edge), cb.maxZ - edge);

  if (window.__camDebugOn) {
    window.__camDbg = { wanted: camWanted.toArray(), duck, groundHere, yaw, use, lift: S.camLift,
      shoulder: S.camShoulder, off: S.camYawOff, view: S.camYawView, raw: S.camYaw, target: camTarget.toArray(),
      bestOff, clear, clearHere, clearNow, flight, syaw: S.yaw, backOff, back: clearBack };
  }
  // b27: the smoothing lives in the turn, the distance and the lift above, so the
  // camera is placed on the wanted spot itself every frame (no straight line
  // between two spots that a post can trap it behind).
  camera.position.copy(camWanted);
  if (!flight) clampCameraToLine();
  // b31: and not inside a crown (see outOfLeaves above)
  const leafRoom = outOfLeaves();
  S.camLeaf += ((leafRoom ? 1 : 0) - S.camLeaf) * (snap ? 1 : 1 - Math.exp(-14 * dt));
  if (S.camLeaf < 0.002) S.camLeaf = 0;
  if (S.camLeaf > 0 && leafRoom) camera.position.lerp(camLeafSpot, S.camLeaf);
  // b29: the water-side spot, blended over the follow spot. The lens sits above her
  // head and half a metre out over the pool — the only clear place in a lane 1.3 m
  // wide with the hall's wall at her back — and aims down the water she turned to.
  // Any eave in the way of that spot lifts it rather than pulling it back in.
  if (over > 0) {
    let ox = camTarget.x + Math.sin(yaw) * 0.58;
    let oz = camTarget.z + Math.cos(yaw) * 0.58;
    let oy = camTarget.y + 0.45 + CAM_POOL_OVER;
    for (let i = 0; i < 8; i += 1) {
      if (!world.camBlocked(ox, oy, oz, CAM_PAD) && oy > world.heightAt(ox, oz, oy) + 0.5) break;
      oy += 0.32;
    }
    overSpot.set(ox, oy, oz);
    camera.position.lerp(overSpot, over);
    // the blend itself may still pass through a roof edge it started beside: lift
    // the blended point until it is out of the stone rather than showing its inside
    for (let i = 0; i < 6 && world.camBlocked(camera.position.x, camera.position.y, camera.position.z, 0.1); i += 1) {
      camera.position.y += 0.3;
    }
  }
  // b26: when the camera has had to climb over her, aiming at the back of her head
  // turns the frame into floor tiles. The aim rises with the lift, so the view
  // keeps the courtyard and the sky and she sits in the lower part of it.
  // b29: over the water the aim goes out over the pool and down — the climb exists
  // to look at the water she turned to, so the frame centres on it, not on her head.
  const aimFwd = 1.15 + 1.35 * summit + 2.40 * over;
  const aimDrop = 0.30 + 1.04 * over;
  lookAt.set(
    camTarget.x + Math.sin(yaw) * aimFwd,
    camTarget.y + 0.02 + S.camLift * 0.38 + 0.42 * summit - aimDrop,
    camTarget.z + Math.cos(yaw) * aimFwd,
  );
  // b31: the aim takes the shoulder step with it, so the view looks down the path
  // beside her rather than turning back onto her; and it drops by a hand's width
  // so the paving and the steps she is walking into are inside the frame.
  if (S.camShoulder > 0.001) {
    lookAt.x += shX * S.camShoulder * SHOULDER_AIM;
    lookAt.z += shZ * S.camShoulder * SHOULDER_AIM;
    lookAt.y -= SHOULDER_DROP * Math.min(1, S.camShoulder / SHOULDER_MAX);
  }
  camera.lookAt(lookAt);

  // b29: the pool lookout. Press the eye beside the zoom controls while standing
  // anywhere round the Lotus Pool and the view draws back to a boom over its
  // south-west shore, wide lens, the whole tank in one portrait frame. It stays
  // while she stands — walking, zooming or pressing it again hands the view back.
  if (S.poolViewOn && !(world.poolZone && world.poolZone(S.pos.x, S.pos.z))) S.poolViewOn = false;
  const wantLookout = S.poolViewOn ? 1 : 0;
  S.poolView += (wantLookout - S.poolView) * (snap ? 1 : 1 - Math.exp(-3.4 * dt));
  if (S.poolView < 0.0008) S.poolView = 0;
  if (S.poolView > 0) {
    S.poolClock = (S.poolClock || 0) + dt;
    const tview = S.poolClock;
    const info = world.poolInfo;
    const az = POOL_LOOK.az + Math.sin(tview * 0.42) * 0.03;
    const boomY = POOL_LOOK.height + Math.sin(tview * 0.29 + 1.2) * 0.12;
    poolCam.set(
      info.cx + Math.cos(az) * POOL_LOOK.radius,
      boomY,
      info.cz + Math.sin(az) * POOL_LOOK.radius,
    );
    poolAim.set(POOL_LOOK.target[0], POOL_LOOK.target[1], POOL_LOOK.target[2]);
    const pv = S.poolView;
    camera.position.lerp(poolCam, pv);
    lookAt.lerp(poolAim, pv);
    camera.lookAt(lookAt);
    const fov = CAM_FOV + (POOL_LOOK.fov - CAM_FOV) * pv;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  } else if (camera.fov !== CAM_FOV) {
    camera.fov = CAM_FOV;
    camera.updateProjectionMatrix();
  }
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
    elbowZ: 0, pray: 0,
    spineX: 0, headX: 0, headY: 0, crouch: 0, sit: S.sitPose, lean: 0,
  };
  // Palms together in front of the chest, the way a temple greeting is made.
  //
  // The arms are short for this body (0.20 m from shoulder to palm against a
  // chest 0.17 m deep), so the old greeting folded the elbows right through the
  // belly and the hands vanished inside the robe. These angles are solved on the
  // real rig instead: the shoulders roll forward a little as the palms meet
  // (as real shoulders do), the elbows hang down and out, and the hands touch at
  // the chest just above the sash with the fingers up. `amount` blends the whole
  // thing in and out, so the greeting can start and end mid-breath.
  let prayAmt = 0;
  const pray = (amount) => {
    if (amount <= 0) return;
    prayAmt = Math.max(prayAmt, Math.min(1, amount));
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
      // The small bow, in four breaths: the palms gather in front of the chest,
      // the head and trunk sink into the greeting and stay there a moment while
      // a warm light gathers, then everything rises and the hands come down.
      const raise = smoother(Math.min(1, t / 0.7));
      const lower = smoother(Math.max(0, Math.min(1, (t - 2.15) / 0.85)));
      pray(raise * (1 - lower));
      const ink = smoother(Math.max(0, Math.min(1, (t - 0.65) / 0.9)));
      const out = smoother(Math.max(0, Math.min(1, (t - 2.15) / 0.75)));
      const bow = ink * (1 - out);
      target.spineX += bow * 0.45;
      target.headX += bow * 0.36;
      target.crouch += bow * 0.05;
    }
  }

  if (S.sitMove) {
    // On the way down and on the way up the torso leans forward a little while
    // the hips travel, then settles again — the small thing that makes the move
    // read as weight shifting instead of a pose being switched on.
    const p = S.sitMove.kind === 'sit' ? S.sitMove.poseP : 1 - S.sitMove.poseP;
    const amt = Math.sin(Math.PI * Math.max(0, Math.min(1, p)));
    target.spineX += amt * 0.15;
    target.headX += amt * 0.05;
    target.armR += amt * 0.2;
    target.armL += amt * 0.2;
  }

  // Climbing the tower: both palms on stone above her head, one hand always a
  // shelf higher than the other, the chest held close to the face and one knee
  // drawn up under the body while the other foot pushes. The hands swap with
  // every shelf (S.climb.lead) and the whole body rocks with the pull, so the
  // climb reads as a scramble and not as a lift ride.
  if (S.climb) {
    const c = S.climb;
    const sw = Math.sin(c.armPhase);
    const lead = c.lead || 1;
    const grab = c.moving ? 1 : 0.82;
    target.armR -= grab * (1.92 + lead * sw * 0.34);
    target.armL -= grab * (1.92 - lead * sw * 0.34);
    target.armRz = 0.06 + 0.30;
    target.armLz = -0.06 - 0.30;
    target.elbowR += 0.62 - lead * sw * 0.24;
    target.elbowL += 0.62 + lead * sw * 0.24;
    target.spineX += 0.20;
    target.headX -= 0.22;
    target.headY += sw * 0.12;
    target.crouch += 0.40;
  }

  // Sitting hands: quiet in the lap on the floor (both palms low in front of the
  // belly, the meditation mudra), resting on the thighs on a bench. They settle in
  // as the hips drop rather than switching on, and the seat style is held for the
  // whole rise, so a floor sit never flickers into a bench sit halfway up. The
  // arms are short, so the hands stay low rather than reaching for the knees.
  const lap = Math.max(0, Math.min(1, (S.sitPose - 0.08) / 0.92));
  if (lap > 0.002) {
    const floorSit = (S.sitStyle || S.lastSitStyle) === 'floor';
    const l = lap * lap * (3 - 2 * lap);
    const lapZ = 0.06 + (floorSit ? 0.32 : 0.16);
    target.armR = target.armR * (1 - l) - 0.20 * l;
    target.armL = target.armL * (1 - l) - 0.20 * l;
    target.armRz = target.armRz * (1 - l) + lapZ * l;
    target.armLz = target.armLz * (1 - l) - lapZ * l;
    target.elbowR = target.elbowR * (1 - l) + (floorSit ? 0.12 : 0.08) * l;
    target.elbowL = target.elbowL * (1 - l) + (floorSit ? 0.12 : 0.08) * l;
    target.spineX -= (floorSit ? 0.02 : 0.01) * l;
  }

  // the greeting folds the arms over whatever else they were doing — including
  // the quiet hands of a seated meditation
  if (prayAmt > 0.001) {
    const a = prayAmt * prayAmt * (3 - 2 * prayAmt);
    target.armR += (PRAY.armR - target.armR) * a;
    target.armL += (PRAY.armR - target.armL) * a;
    target.armRz += (PRAY.armZ - target.armRz) * a;
    target.armLz += (-PRAY.armZ - target.armLz) * a;
    target.elbowR += (PRAY.elbow - target.elbowR) * a;
    target.elbowL += (PRAY.elbow - target.elbowL) * a;
    target.elbowZ += (PRAY.elbowZ - target.elbowZ) * a;
    target.pray += a;
    target.headX -= a * 0.02;
  }

  const k = 1 - Math.exp(-12 * dt);
  for (const key of Object.keys(P)) {
    if (key === 'legs' || key === 'sit') continue;
    P[key] += (target[key] - P[key]) * k;
  }
  // the sit angle is driven straight by the eased transition, so the legs follow
  // the body down instead of snapping to a pose a frame after it starts
  P.sit = S.sitPose;

  // ---- legs and arms ----
  const sit = P.sit;
  const sitFloor = ((S.sitStyle || S.lastSitStyle) === 'floor') ? 1 : 0;
  const sitLotus = sit * sitFloor;
  const sitBench = sit * (1 - sitFloor);
  const crouch = P.crouch;
  const swingL = legSwing;
  const swingR = -legSwing;

  // Cross-legged sitting on the floor / a mat: the thigh turns OUT to the side
  // (a little twist at the hip on top of the splay) and only slightly forward,
  // then the knee folds so the shin tucks back in across the floor in front of
  // the body. The old pose threw the thigh forward and straight out at once,
  // which spread the knees wide and pointed the shins outward like a crouching
  // frog. On a bench the thigh lies forward along the seat and the shin hangs.
  const lotusTwist = sitLotus * 0.64;
  const hipSwingL = swingL * (1 - sit) + sitBench * 1.40 + sitLotus * 1.25;
  const hipSwingR = swingR * (1 - sit) + sitBench * 1.40 + sitLotus * 1.25;
  const kneeBendL = Math.max(0, -Math.sin(phase)) * 0.9 * walk * (1 - sit) + sitBench * 1.40 + sitLotus * 2.54 + crouch * 1.15;
  const kneeBendR = Math.max(0, Math.sin(phase)) * 0.9 * walk * (1 - sit) + sitBench * 1.40 + sitLotus * 2.54 + crouch * 1.15;
  const splay = sitLotus * 1.15 + sitBench * 0.05;

  // on the tower the legs are under her: one knee drawn up high, the other
  // pushing off the shelf below, swapping with the same rhythm as the hands
  const climbAmt = S.climb ? 1 : 0;
  const climbSwing = S.climb ? Math.sin(S.climb.armPhase + Math.PI / 2) : 0;
  const kneeClimbL = climbAmt * (1.30 + climbSwing * 0.52);
  const kneeClimbR = climbAmt * (1.30 - climbSwing * 0.52);
  const hipClimbL = climbAmt * (0.62 + climbSwing * 0.22);
  const hipClimbR = climbAmt * (0.62 - climbSwing * 0.22);

  visitor.legs.L.hip.rotation.set(hipSwingL + crouch * 0.5 + hipClimbL, lotusTwist, 0.02 - splay);
  visitor.legs.R.hip.rotation.set(hipSwingR + crouch * 0.5 + hipClimbR, -lotusTwist, -0.02 + splay);
  visitor.legs.L.knee.rotation.x = -(kneeBendL + kneeClimbL);
  visitor.legs.R.knee.rotation.x = -(kneeBendR + kneeClimbR);
  visitor.legs.L.knee.rotation.y = 0;
  visitor.legs.R.knee.rotation.y = 0;

  visitor.arms.R.shoulder.rotation.x = -P.armR; // stored as a negative swing; the rig faces -z
  visitor.arms.L.shoulder.rotation.x = -P.armL;
  visitor.arms.R.shoulder.rotation.z = -P.armRz;
  visitor.arms.L.shoulder.rotation.z = -P.armLz;
  visitor.arms.R.elbow.rotation.x = -P.elbowR;
  visitor.arms.L.elbow.rotation.x = -P.elbowL;
  visitor.arms.R.elbow.rotation.z = -P.elbowZ;
  visitor.arms.L.elbow.rotation.z = P.elbowZ;

  // Bring the shoulders and hands a touch forward and in for the greeting: a real
  // namaste rolls the shoulders forward, and on this rig it is also the only way
  // the two palms can meet in front of the chest without the elbows going through
  // the robe.
  const pr = P.pray;
  if (pr > 0.001) {
    visitor.arms.R.shoulder.position.set(ARM_BASE.R.x - PRAY.shoulderIn * pr, ARM_BASE.R.y, ARM_BASE.R.z - PRAY.shoulderFwd * pr);
    visitor.arms.L.shoulder.position.set(ARM_BASE.L.x + PRAY.shoulderIn * pr, ARM_BASE.L.y, ARM_BASE.L.z - PRAY.shoulderFwd * pr);
    visitor.arms.R.hand.position.y = -0.1 - PRAY.reach * pr;
    visitor.arms.L.hand.position.y = -0.1 - PRAY.reach * pr;
  } else if (visitor.arms.R.hand.position.y !== -0.1) {
    visitor.arms.R.shoulder.position.copy(ARM_BASE.R);
    visitor.arms.L.shoulder.position.copy(ARM_BASE.L);
    visitor.arms.R.hand.position.y = -0.1;
    visitor.arms.L.hand.position.y = -0.1;
  }

  visitor.spine.rotation.x = P.spineX;
  visitor.headPivot.rotation.x = P.headX;
  visitor.headPivot.rotation.y = P.headY;

  // The tunic spreads a little wider and settles lower over the crossed legs on
  // the floor; on a seat it hangs as it does when she stands, over the seat's
  // front edge.
  const skirtSquash = 1 - sitLotus * 0.12;
  const skirtSpread = 1 + sitLotus * 0.10;
  visitor.skirt.scale.set(skirtSpread, skirtSquash, skirtSpread);
  visitor.skirt.position.y = -sitLotus * 0.01;

  // hip height: standing, crouching, sitting on a seat, or travelling between
  // the two — the transition hands over the exact height of the hips each frame.
  // Walking up the roof stair lifts the feet one 23 cm tread at a time; a short,
  // quick spring on the way up (and a softer one down) keeps the body on the
  // stone instead of popping the whole figure a step at a time.
  if (S.sitMove || S.sitting) S.visY = S.pos.y;
  else if (S.climb) S.visY = S.pos.y;   // the tower holds her feet exactly
  else {
    const k = S.pos.y > S.visY ? 26 : 12;
    S.visY += (S.pos.y - S.visY) * (1 - Math.exp(-k * Math.max(dt, 0.001)));
    if (Math.abs(S.pos.y - S.visY) < 0.002) S.visY = S.pos.y;
  }
  const hipDrop = crouch * 0.16 * (S.climb ? 0 : 1);
  const rootY = S.sitMove ? S.sitMove.hipY
    : S.sitting ? S.sitting.seatY - VISITOR_METRICS.standHipY
    : S.visY - hipDrop;
  visitor.root.position.set(S.pos.x, rootY, S.pos.z);
  if (S.sitMove) {
    // during a sit or a stand the heading is set by the transition itself
    visitor.root.rotation.y = S.yaw + Math.PI;
  } else if (S.sitting) {
    const seat = S.sitting;
    // turn onto the seat smoothly instead of flicking round to face away from it
    const want = seat.yaw + Math.PI;
    const diff = ((want - visitor.root.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    visitor.root.rotation.y += diff * (1 - Math.exp(-9 * dt));
  } else {
    visitor.root.rotation.y = S.yaw + Math.PI;
  }
  visitor.shadow.position.y = 0.02;
  visitor.shadow.material.opacity = S.climb ? 0 : 0.42;

  // the name tag follows the body, a hand above the crown
  if (myTag) {
    myTag.position.set(S.pos.x, rootY + VISITOR_METRICS.labelY, S.pos.z);
    // fade a little when the camera is right on top of her, so it never sits on
    // her face in a close-up
    const d = camera.position.distanceTo(visitor.root.position);
    myTag.material.opacity = Math.max(0.4, Math.min(1, (d - 2.0) / 1.6));
  }
}

/* ---------------------------------- world -------------------------------- */

/* --------------------------------- zones --------------------------------- */

// Crossing into a place is worth a sound of its own now and then. The first
// step into the lamp hall is answered by a conch from the doorway — the sound
// an aarti opens with — and only once a visit, so it stays an arrival.
function onZoneEnter(name) {
  if (name === 'Lamp Hall' && !S.shankhaHeard) {
    S.shankhaHeard = true;
    audio.shankha(0.5);
  }
}

// b36 — what is under her feet. Stone rings, the garden's moss and the meadow's
// earth swallow the top of a step, and the tower's timber ledges knock hollow.
function groundSurface() {
  if (S.climb) return 'wood';
  const x = S.pos.x, z = S.pos.z, y = S.pos.y;
  if (y > 3.6) return 'stone';                 // roof deck, terraces, tower crown
  if (z < -17.8) {
    const F = world.field;
    if (F) {
      if (Math.hypot(x - F.plaza.x, z - F.plaza.z) < 3.0) return 'stone';
      if (Math.hypot(x - F.shrine.x, z - F.shrine.z) < 2.2) return 'stone';
    }
    return 'earth';
  }
  if (x < -8.4) return 'grass';                // the bell garden's moss
  return 'stone';
}

function zoneName() {
  const x = S.pos.x, z = S.pos.z;
  if (S.pos.y > 8.2) return 'Sunset Tower';
  if (S.pos.y > 3.4 && S.pos.z > 0.2 && Math.abs(S.pos.x) < 6.85) return 'Roof Terrace';
  if (z < -17.8) {
    const F = world.field;
    if (Math.hypot(x - F.plaza.x, z - F.plaza.z) < 3.2) return 'Pipal Rest';
    if (Math.hypot(x - F.shrine.x, z - F.shrine.z) < 3.0) return 'Field Shrine';
    if (Math.abs(z - F.brook.z(x)) < 2.4) return 'Brook Crossing';
    if (z < -30.4) return 'Far Field';
    return 'Meadow Walk';
  }
  if (z > 13.4) return 'Hill Terrace';
  if (x < -8.4) return 'Flower Garden';
  if (Math.abs(x) < 6.9 && z > 0.2 && z < 11.2) return 'Lamp Hall';
  if (x > 6.2 && z > 0.6 && z < 5.2) return 'Lotus Pool';
  if (x > 8.4) return 'Lotus Pool';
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
  if (S.sitMove) return false;
  if (S.sitting) { standUp(); return false; }
  const path = world.findPath({ x: S.pos.x, z: S.pos.z }, stand, S.pos.y);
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
  S.pos.y = world.heightAt(S.pos.x, S.pos.z, S.pos.y);
  S.yaw = Math.atan2(dx, dz);
  S.speed01 = Math.min(1, speed / travel.speed);
  S.stride += step * 6.4;
  if (S.stride - S.lastStep > 2.2) {
    S.lastStep = S.stride;
    audio.step(0.8, groundSurface());
  }
  return true;
}

function moveBy(dt) {
  if (S.climb) {
    // the tower holds her: on a shelf the world below is not walkable at all
    S.speed01 *= Math.max(0, 1 - dt * 6);
    return false;
  }
  if (S.sitting) {
    // the seat holds the visitor: walking away from it stands her up first
    if (joy.mag > 0.08) leaveSeat();
    S.speed01 *= Math.max(0, 1 - dt * 6);
    return false;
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
  // b31: never freeze. If she is already standing inside something, a step that
  // takes her further out of it is allowed whatever the blocker says — her body
  // inside stone is only ever going to be walked out, and a refusal on both axes
  // is what left her rooted to the ground under the pipal.
  const stuckNow = world.blocked(S.pos.x, S.pos.z, 0.24, S.pos.y);
  const clearNow = stuckNow ? world.clarity(S.pos.x, S.pos.z, S.pos.y) : 0;
  const mayStep = (x, z) => !world.blocked(x, z, 0.24, S.pos.y)
    || (stuckNow && world.clarity(x, z, S.pos.y) > clearNow + 1e-4);
  if (Math.abs(dx) > 0.00001) {
    const nx = S.pos.x + dx;
    if (mayStep(nx, S.pos.z)) S.pos.x = nx;
    else S.vel.x *= 0.2;
  }
  if (Math.abs(dz) > 0.00001) {
    const nz = S.pos.z + dz;
    if (mayStep(S.pos.x, nz)) S.pos.z = nz;
    else S.vel.z *= 0.2;
  }
  S.pos.y = world.heightAt(S.pos.x, S.pos.z, S.pos.y);

  const speedNow = Math.hypot(S.vel.x, S.vel.z);
  const wasWalking = S.speed01 > 0.05;
  S.speed01 = Math.min(1, speedNow / speed);
  if (speedNow > 0.15) {
    faceToward(S.pos.x + S.vel.x, S.pos.z + S.vel.z, dt, 8);
    S.stride += speedNow * dt * 6.4;
    if (S.stride - S.lastStep > 2.2) {
      S.lastStep = S.stride;
      audio.step(Math.min(1, speedNow / 2.2), groundSurface());
    }
  } else {
    S.speed01 *= Math.max(0, 1 - dt * 6);
  }
  // b37: the walk no longer turns the view.
  //
  // Until b36 the camera eased in behind her whenever she was walking and the
  // player had not dragged for 1.4 s. The stick moves her *relative to the
  // camera*, so any turn of the camera also turns the meaning of the stick: push
  // it sideways and she sets off at ninety degrees, the camera follows her back,
  // the same sideways push now points somewhere new, and she curves — a 1.5 m
  // circle round the rangoli that never left the medallion, however long the
  // stick was held (measured: 4 s at three o'clock swung the view 5.6 rad and
  // came back to where it started). On a phone this read as "the middle of the
  // courtyard is a trap".
  //
  // The view now only turns where the visitor turns it — a drag on the scene, a
  // pinch, or the compass button behind her back — and a walk in any direction
  // is a straight line in the world she started it in.
  return wasWalking;
}

function tapGround(clientX, clientY) {
  if (S.act || S.journey || S.sitMove || S.climb) return;
  if (S.sitting) { standUp(); return; }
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
  // (the roof terrace first: tapping the deck up there must walk on the deck)
  for (const h of [ROOF.y, 1.25, 0.42, 0]) {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -h);
    if (ray.ray.intersectPlane(plane, point)) {
      if (Math.abs(world.heightAt(point.x, point.z, S.pos.y) - h) < 0.25) { hit = point.clone(); break; }
      if (!hit) hit = point.clone();
    }
  }
  if (!hit) return;
  if (Math.hypot(hit.x - S.pos.x, hit.z - S.pos.z) < 0.5) return;
  startJourney({ x: hit.x, z: hit.z }, null);
}

/* -------------------------------- climbing -------------------------------- */

// The tower's south face is a scramble, not a stair: seven carved corbels, each
// at the lip of a tier and alternating left and right up the wall. She reaches
// for a shelf, hangs from it a moment, pulls her knees up over the lip and
// stands on it — one tier at a time — and the camera comes up with her. The way
// down is the same route backwards, hands first, feet onto the shelf below.
//
// The route is the world's, not this file's: world.climb carries the deck in
// front of the tower, one standing spot per corbel, the crown and the summit.

const CLIMB = world.climb;
const climbRoute = [CLIMB.base, ...CLIMB.ledges, CLIMB.crown, CLIMB.summit];
const CLIMB_TOP = climbRoute.length - 1;
// the shelf she is on, said the way a climber would count them
const LEDGE_WORDS = ['the first', 'the second', 'the third', 'the fourth', 'the fifth', 'the sixth', 'the seventh'];

function climbDur(a, b) {
  const dy = Math.abs(b.y - a.y);
  const flat = Math.hypot(b.x - a.x, b.z - a.z);
  return Math.max(0.32, 0.36 + dy * 0.66 + flat * 0.30);
}

function nextClimbMove() {
  const c = S.climb;
  const next = c.index + c.dir;
  if (next < 0 || next > CLIMB_TOP) { endClimb(); return; }
  c.from = c.index;
  c.next = next;
  c.seg = { a: climbRoute[c.index], b: climbRoute[next] };
  c.seg.dur = climbDur(c.seg.a, c.seg.b);
  c.t = 0;
  c.moving = true;
  c.hold = 0;
  c.stepped = false;
  // the leading hand swaps with every shelf: left, right, left …
  c.lead = next % 2 ? -1 : 1;
}

function startClimb(dir) {
  if (S.sitMove || S.act) return false;
  if (S.sitting) { standUp(); return false; }
  S.journey = null;
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  S.summitAmt = 0;
  if (!S.climb) {
    // step onto the route where the climb begins (the deck) or ends (the crown)
    const at = dir > 0 ? 0 : CLIMB_TOP;
    const p = climbRoute[at];
    S.pos.set(p.x, p.y, p.z);
    S.climb = { index: at, dir, t: 0, moving: false, hold: 0, lead: 1, armPhase: 0, index0: at };
    S.yaw = 0;
    // a three-quarter view from below: from straight behind, her own head hides
    // both hands, and the scramble has to be seen from the side to read
    S.camYaw = 0.88;
    S.camPitch = 0.02;
    setCamDist(5.0);
    S.camPitch = Math.max(S.camPitch, 0.12);
    if (dir > 0) {
      showCaption('Seven ledges of stone and timber. Hand over hand, to the top of the old watchtower.');
      audio.rustle(0.5);
    }
  }
  nextClimbMove();
  refreshAction();
  return true;
}

function pauseClimb() {
  const c = S.climb;
  if (!c) return;
  c.moving = false;
  c.hold = 0;
  c.t = 0;
  if (c.index > 0 && c.index < CLIMB_TOP) {
    const n = Math.min(LEDGE_WORDS.length, c.index);
    showCaption(`Holding ${LEDGE_WORDS[n - 1]} ledge — the courtyard lies small below.`);
    audio.rustle(0.2);
  }
}

function endClimb() {
  const c = S.climb;
  S.climb = null;
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  if (!c) return;
  if (c.dir > 0) {
    // the crown: she turns to the valley, and the view pulls back for it
    S.pos.set(CLIMB.summit.x, CLIMB.summit.y, CLIMB.summit.z);
    S.yaw = 0;
    S.camYaw = 0.26;
    S.camPitch = Math.max(S.camPitch, 0.24);
    setCamDist(6.2);
    S.summitAmt = Math.min(S.summitAmt, 0.15);
    audio.chime(523);
    setTimeout(() => { if (S.started) { audio.bowl(196, 0.75); } }, 620);
    setTimeout(() => { if (S.started) { audio.chime(784); } }, 1500);
    showCaption('The top of the watchtower. The whole valley is yours — the river, the lamps on both banks, the last of the sun.');
  } else {
    S.pos.set(CLIMB.base.x, CLIMB.base.y, CLIMB.base.z);
    S.yaw = Math.PI;
    S.camYaw = Math.PI;
    audio.step(1, 'stone');
    showCaption('Both feet back on the roof terrace.');
  }
  refreshAction();
}

function stepClimb(dt) {
  const c = S.climb;
  if (!c) return;
  if (!c.moving) {
    // stopped by the player on a shelf: she hangs there and breathes
    if (c.hold > 0) {
      c.hold -= dt;
      if (c.hold <= 0) nextClimbMove();
    } else {
      c.armPhase += dt * 0.9;
    }
    return;
  }
  c.t += dt;
  c.armPhase += dt * 7.6;
  const p = Math.min(1, c.t / c.seg.dur);
  const { a, b } = c.seg;
  // the hips come up first, hand over hand, then the body tips in over the lip
  const up = 1 - Math.pow(1 - Math.min(1, p / 0.72), 1.7);
  const over = smoother(Math.max(0, (p - 0.24) / 0.76));
  S.pos.y = a.y + (b.y - a.y) * up;
  S.pos.x = a.x + (b.x - a.x) * over;
  S.pos.z = a.z + (b.z - a.z) * over;
  S.yaw = 0;
  if (!c.stepped && p > 0.14) {
    c.stepped = true;
    audio.step(0.5, 'wood');
    audio.rustle(0.16);
  }
  if (p >= 1) {
    S.pos.set(b.x, b.y, b.z);
    c.index = c.next;
    c.moving = false;
    c.stepped = false;
    c.t = 0;
    // the crown on the way up and the deck on the way down end the climb
    if (c.index === CLIMB_TOP || c.index === 0) { endClimb(); return; }
    // a beat on every shelf, so the climb reads as climbing and not as a lift
    c.hold = 0.20;
  }
}

/* -------------------------------- stations -------------------------------- */

// Every station the world defines is a thing the visitor can walk up to. Several
// share an action — six mats, four lamps, three burners, three stretches of pond
// — so each visitor finds a free object wherever they are, and nothing is used up
// by the first person to reach it.
const STATIONS = Object.values(world.stations);
const ACTION_RANGE = 8.5;

function isLampOn(st) {
  return st.id === 'lamp' ? world.isLampLit('lamp') : S.lampOn.has(st.id);
}
function isIncenseOn(st) {
  return S.incenseOn.has(st.id);
}
function offerLevel(st) {
  return S.offered.get(st.id) || 0;
}

function actionLabel(st) {
  switch (st.action) {
    case 'bell': return 'Ring the temple bell';
    case 'bellHall': return 'Ring the hall bells';
    case 'eave': return 'Chime the eave bells';
    case 'flowers': return S.offered.get('flowers') ? 'Gather the flowers' : 'Offer flowers';
    case 'altar': return offerLevel(st) >= 3 ? 'Stand before the flowers' : 'Lay marigolds at the shrine';
    case 'offer': return offerLevel(st) >= 3 ? 'Stand before the flowers' : 'Offer marigolds';
    case 'lamp': return isLampOn(st) ? (st.toggle ? 'Put out the lamp' : 'Rest by the lamps') : 'Light the lamp';
    case 'incense': return isIncenseOn(st) ? 'Stand in the incense' : 'Light incense';
    case 'water': return 'Touch the water';
    case 'diya': return 'Float a clay lamp';
    case 'sit': return st.label || 'Sit down';
    case 'terrace': return 'Pause at the terrace';
    case 'climb': return S.climb ? 'Keep climbing' : 'Climb the watchtower';
    case 'climbDown': return 'Climb down';
    case 'pause': return st.label || 'Rest here';
    case 'ribbon': return (S.ribbons.get(st.line) || 0) >= 12 ? 'Read the ribbons' : 'Tie a wish ribbon';
    case 'wave': return 'Wave at the valley';
    default: return 'Explore';
  }
}

let currentAction = null;

function nearestStation() {
  let best = null;
  for (const st of STATIONS) {
    // a cushion four metres overhead is not "nearby": every station knows which
    // floor it lives on, so the roof and the hall never offer each other's actions
    const level = st.level ?? 0;
    if (Math.abs(level - S.pos.y) > 1.2) continue;
    const d = Math.hypot(S.pos.x - st.stand.x, S.pos.z - st.stand.z);
    if (!best || d < best.d) best = { st, d };
  }
  if (!best || best.d > ACTION_RANGE) return null;
  return best;
}

function refreshAction() {
  if (S.sitMove) {
    // one movement at a time: the button stays put until the body has arrived
    actLabel.textContent = S.sitMove.kind === 'sit' ? 'Sitting down' : 'Standing up';
    actBtn.disabled = true;
    actBtn.dataset.id = S.sitMove.kind;
    return;
  }
  if (S.climb) {
    // on the tower the button is the climb itself: press it to stop on a shelf,
    // press it again to carry on up (or down, if that is the way she is going)
    const c = S.climb;
    actBtn.disabled = false;
    actBtn.dataset.id = 'climb';
    const label = c.moving ? 'Stop on this shelf'
      : (c.dir > 0 ? 'Keep climbing' : 'Keep climbing down');
    if (actLabel.textContent !== label) actLabel.textContent = label;
    return;
  }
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
  const label = actionLabel(near.st);
  if (actBtn.dataset.id !== near.st.action) {
    actBtn.dataset.id = near.st.action;
    actLabel.textContent = label;
  } else if (actLabel.textContent !== label) {
    actLabel.textContent = label;
  }
  actBtn.disabled = false;
}

function pressAction() {
  if (dialog.open) return;
  audio.unlock();
  // a body in motion ignores a second press rather than tangling two movements
  if (S.sitMove) return;
  // on the tower: stop on this shelf, or carry on from it
  if (S.climb) {
    const c = S.climb;
    if (c.moving) pauseClimb();
    else nextClimbMove();
    refreshAction();
    return;
  }
  // the state decides, not whatever the label happened to show a frame ago
  if (S.sitting) { standUp(); return; }
  if (S.act) return;
  if (S.journey) { cancelJourney(); return; }
  const near = nearestStation();
  if (!near) return;
  currentAction = near;
  const st = near.st;
  const distance = Math.hypot(S.pos.x - st.stand.x, S.pos.z - st.stand.z);
  if (distance < 0.6) beginAction(st);
  else {
    startJourney(st.stand, () => beginAction(st));
    refreshAction();
  }
}

function beginAction(target) {
  const st = typeof target === 'string' ? world.stations[target] : target;
  if (!st) return;
  if (S.sitMove) return;
  S.journey = null;
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  S.sitting = null;
  // a seat is walked to and turned onto by the sit transition itself, so the
  // visitor is not snapped round to face it before she has even set off
  if (st.look && !st.seat) faceFixed(st.look);

  if (st.seat) {
    const seat = st.seat;
    sitOn({
      ...seat,
      x: seat.x, z: seat.z, seatY: seat.y, yaw: seat.yaw ?? 0, camYaw: seat.camYaw,
      style: seat.style || 'bench', stand: st.stand, spot: seat.spot || 'bench',
    });
    return;
  }
  if (st.action === 'climb') { startClimb(1); return; }
  if (st.action === 'climbDown') { startClimb(-1); return; }
  if (st.action === 'pause') {
    openPause(st.title || 'Rest here', st.text || 'Take a breath before walking on.');
    return;
  }
  if (st.action === 'terrace') {
    openPause('Pause at the terrace', 'Look out over the ridges as the last light drains from the sky. The lamps behind you keep the courtyard warm.');
    return;
  }
  if (st.action === 'lamp' && isLampOn(st)) {
    if (st.toggle) {
      // the terrace lamp is the one light a visitor can put out again
      S.act = { id: 'lampOut', st, t: 0, dur: 1.6, label: 'Putting out the lamp', fired: 0 };
      return;
    }
    openPause('Rest by the lamps', 'The flames lean and settle. Breathe with them for a moment before walking on.');
    return;
  }
  if (st.action === 'ribbon' && (S.ribbons.get(st.line) || 0) >= 12) {
    showCaption('Twelve ribbons move together on the line.');
    return;
  }
  const durations = {
    bell: 2.1, bellHall: 1.9, eave: 2.3, flowers: 1.6, altar: 2.0, offer: 1.8,
    lamp: 1.8, lampOut: 1.6, incense: 2.2, water: 1.9, diya: 2.6, ribbon: 2.2, wave: 2.8, namaste: 3.0,
  };
  // b36: a rite steps the courtyard's beds back for a moment, so the bell, the
  // lamp and the offering sit in front instead of inside the ambience.
  if (['altar', 'offer', 'diya', 'incense', 'lamp', 'lampOut', 'flowers', 'ribbon', 'water'].includes(st.action)) {
    audio.duck(1.9, 0.68);
  }
  S.act = { id: st.action, st, t: 0, dur: durations[st.action] || 1.4, label: actionLabel(st), fired: 0 };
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
  if (S.sitMove) return;
  const seat = S.sitting;
  if (!seat) return;
  startStand(seat, { walkOut: false });
}

// getting up by walking away — she still rises and steps out of the seat first,
// then the held stick carries her off; the old jump to the stand spot is gone
function leaveSeat() {
  const seat = S.sitting;
  if (!seat || S.sitMove) return;
  startStand(seat, { walkOut: true });
}

function startStand(seat, opt = {}) {
  const stand = seat.stand || { x: S.pos.x, z: S.pos.z };
  const dx = stand.x - S.pos.x;
  const dz = stand.z - S.pos.z;
  const dist = Math.hypot(dx, dz);
  const outYaw = dist > 0.02 ? Math.atan2(dx, dz) : (seat.yaw ?? S.yaw);
  // A tall stool is left the other way round: one clear step forward out of it
  // first, still at seat height, and only then the knees unbend and she sinks
  // down beside it. A low bench keeps the old handspan.
  const tall = seat.seatY - world.heightAt(S.pos.x, S.pos.z, S.pos.y) > 0.45;
  const settle = Math.min(dist, seat.style === 'floor' ? 0.06 : (tall ? 1.1 : SIT.settle));
  const stepFromX = S.pos.x;
  const stepFromZ = S.pos.z;
  const stepToX = dist > 1e-4 ? stepFromX + (dx / dist) * settle : stepFromX;
  const stepToZ = dist > 1e-4 ? stepFromZ + (dz / dist) * settle : stepFromZ;
  const stepDist = Math.max(0, dist - settle);
  const stepDur = stepDist > 0.02 ? Math.max(0.16, stepDist / SIT.walkSpeed) : 0;
  const dYaw = Math.abs(angleDelta(seat.yaw ?? S.yaw, outYaw));
  const turnDur = dist > 0.05 && dYaw > 0.02 ? SIT.turnMin + SIT.turnPerRad * dYaw : 0;
  const riseDur = SIT.riseDur + (tall ? 0.38 : 0);
  const stepStart = riseDur + turnDur * 0.5;
  S.sitMove = {
    kind: 'stand', t: 0,
    x: stepFromX, z: stepFromZ,
    toX: stand.x, toZ: stand.z,
    stepFromX, stepFromZ, stepToX, stepToZ,
    riseDur, turnDur, stepDur, stepStart, tall,
    walkYaw: outYaw,
    yaw: seat.yaw ?? S.yaw,
    seatY: seat.seatY,
    poseP: 1, heightP: 1,
    hipY: seat.seatY - VISITOR_METRICS.standHipY,
    total: Math.max(riseDur + turnDur, stepStart + stepDur) + 0.0001,
    walkOut: !!opt.walkOut,
    style: S.lastSitStyle,
  };
  S.sitStyle = S.lastSitStyle;
  S.sitPose = 1;
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  if (!opt.walkOut) audio.rustle(0.35);
}

function sitCaption(spot) {
  const lines = {
    mat: 'Cross-legged on the mat. The bowl hums once and fades into the rafters.',
    bench: 'You sit down and let the courtyard go quiet.',
    pondbench: 'The pool holds the last of the light. You sit and watch it.',
    hillseat: 'The ridges go violet one after another. You watch them from the stone seat.',
    roof: 'High on the roof, the garden and the pool lie small below. The lamps come on in the courtyard.',
    pipal: 'Under the pipal, the field goes still. The brook runs past below, and the temple keeps its lights on.',
    summit: 'Alone with the sky at the top of the watchtower. The river turns over the sunset, and every lamp on both banks is lit.',
    floor: 'You settle down where you stand. The evening gathers around you.',
  };
  return lines[spot] || 'You sit and rest a while.';
}

function sitOn(seat) {
  if (S.sitMove) return;
  const isFloor = seat.style === 'floor';
  // Where a body actually rests: the hips sit ON the seat surface (a thigh's
  // thickness above the top face), and a little forward of the seat's centre so
  // the knees come out past the front edge and the shins hang outside it. With
  // the pelvis exactly at the top face and at its centre, the thighs lived
  // inside the slab and only the shoes poked out below.
  const front = seat.front ?? (isFloor ? 0 : 0.12);
  const lift = seat.lift ?? (isFloor ? 0 : 0.075);
  const yaw = seat.yaw ?? 0;
  const seated = {
    ...seat,
    yaw,
    seatY: seat.seatY + lift,
    x: seat.x + Math.sin(yaw) * front,
    z: seat.z + Math.cos(yaw) * front,
    seatX: seat.x,
    seatZ: seat.z,
  };
  const fromX = S.pos.x;
  const fromZ = S.pos.z;
  const fromYaw = S.yaw;
  const dx = seated.x - fromX;
  const dz = seated.z - fromZ;
  const dist = Math.hypot(dx, dz);
  const walkYaw = dist > 0.02 ? Math.atan2(dx, dz) : fromYaw;
  // A low bench is walked to and settled back onto in one motion. A tall stool
  // is different: she stops clear of its outer rim, rises to the seat's height
  // first and only then slides back over it, so her body never passes through
  // the drum itself. The same order, reversed, gets her off again.
  const groundY = world.heightAt(fromX, fromZ, S.pos.y);
  const tall = !isFloor && (seated.seatY - groundY) > 0.45;
  const settleWant = seat.settle ?? (isFloor ? 0.06 : (tall ? 1.1 : SIT.settle));
  const settle = Math.min(dist, settleWant);
  const walkEndX = dist > 1e-4 ? seated.x - (dx / dist) * settle : seated.x;
  const walkEndZ = dist > 1e-4 ? seated.z - (dz / dist) * settle : seated.z;
  const walkDist = Math.max(0, dist - settle);
  const walkDur = walkDist > 0.02 ? Math.max(0.18, walkDist / SIT.walkSpeed) : 0;
  const dYaw = Math.abs(angleDelta(walkYaw, yaw));
  const turnDur = dYaw > 0.02 ? SIT.turnMin + SIT.turnPerRad * dYaw : 0;
  const lowStart = walkDur + turnDur * 0.5;
  const lowDur = SIT.lowDur + (tall ? 0.42 : 0);
  S.sitting = seated;
  S.sitStyle = isFloor ? 'floor' : 'bench';
  S.lastSitStyle = S.sitStyle;
  S.sitPose = 0;
  S.sitMove = {
    kind: 'sit', t: 0,
    fromX, fromZ, fromYaw, walkYaw,
    walkDur, walkEndX, walkEndZ,
    turnDur, lowStart, lowDur, tall,
    total: Math.max(walkDur + turnDur, lowStart + lowDur) + 0.0001,
    x: seated.x, z: seated.z, yaw, seatY: seated.seatY,
    poseP: 0, heightP: 0, hipY: groundY, landed: false,
    spot: seat.spot || 'bench', style: S.sitStyle,
  };
  S.vel.set(0, 0, 0);
  S.speed01 = 0;
  S.journey = null;
  S.act = null;
  // the view stays where the player left it — sitting must not swing the camera
  // round behind the seat (that snap was the "휙" on every sit)
  S.camYawOff = 0;
  if (seat.dist) setCamDist(seat.dist, true);
}

// sitting down anywhere: no mat, no bench, just the floor of the hall, the grass
// or the stone of the walk under the visitor
function sitHere() {
  if (dialog.open) return;
  audio.unlock();
  if (S.sitMove) return;
  if (S.sitting) { standUp(); return; }
  if (S.act || S.journey) return;
  const ground = world.heightAt(S.pos.x, S.pos.z, S.pos.y);
  S.pos.y = ground;
  const spot = S.pos.y > 8.2 ? 'summit' : (S.pos.z < -17.8 ? 'pipal' : 'floor');
  sitOn({
    x: S.pos.x, z: S.pos.z, seatY: ground + 0.23, yaw: S.yaw, camYaw: S.camYaw,
    style: 'floor', stand: { x: S.pos.x, z: S.pos.z }, spot,
  });
}

function updateAct(dt) {
  // the walk round the hall is counted whether or not anything is being done
  updateParikrama(dt);
  const act = S.act;
  if (!act) return;
  act.t += dt;
  const { id, t } = act;
  const st = act.st || world.stations[id] || null;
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
  } else if (id === 'bellHall') {
    at(0.5, () => {
      world.ringHallBells();
      audio.tinkle(0.9);
      showCaption('The pair of bells answers over the doorway.');
    });
  } else if (id === 'eave') {
    at(0.5, () => {
      world.ringEaveBells();
      audio.tinkle(1);
      showCaption('Three small bells answer under the eave.');
    });
    at(1.15, () => { world.ringEaveBells(); audio.tinkle(0.55); });
  } else if (id === 'flowers') {
    at(0.62, () => {
      const on = !S.offered.get('flowers');
      if (on) S.offered.set('flowers', 1); else S.offered.delete('flowers');
      world.setOffering(on);
      audio.chime(on ? 587 : 494);
      showCaption(on ? 'Marigolds rest in the offering bowl.' : 'You gather the flowers back up.');
    });
  } else if (id === 'altar' || id === 'offer') {
    at(0.7, () => {
      const sid = st ? st.id : 'altar';
      const level = offerLevel(st) + 1;
      if (level > 3) {
        audio.chime(523);
        showCaption('The offering bowl is deep in marigolds.');
        return;
      }
      S.offered.set(sid, level);
      const at3 = st && st.look ? { x: st.look.x, y: st.look.y + 0.15, z: st.look.z } : null;
      world.offerAt(sid, level, at3);
      audio.chime(523 + level * 40);
      showCaption(level === 1
        ? (sid === 'altar' ? 'Marigolds join the flowers already on the altar.' : 'Marigolds settle in the brass bowl.')
        : 'Another offering settles among the petals.');
    });
  } else if (id === 'lamp') {
    at(0.6, () => {
      const stId = st ? st.id : 'lamp';
      S.lampOn.add(stId);
      world.setLamp(stId, true);
      audio.flame();
      audio.chime(stId === 'lamp' ? 523 : 494);
      showCaption(stId === 'roofLamp'
        ? 'The terrace lamp wakes and lays a warm pool over the paving.'
        : (stId === 'lamp'
          ? 'The shrine wakes one flame at a time.'
          : 'Flames climb the brass stand.'));
      roundLit();
    });
  } else if (id === 'lampOut') {
    at(0.5, () => {
      const stId = st ? st.id : 'roofLamp';
      S.lampOn.delete(stId);
      world.setLamp(stId, false);
      audio.rustle(0.3);
      showCaption('You pinch the wick out. The roof settles into the dusk.');
    });
  } else if (id === 'incense') {
    at(0.75, () => {
      const sid = st ? st.id : 'incense';
      const first = !S.incenseOn.has(sid);
      S.incenseOn.add(sid);
      world.setIncense(sid, true);
      audio.incense();
      if (first) audio.chime(440);
      showCaption(first
        ? (sid === 'incenseCourt' ? 'Three threads of smoke climb into the dark.' : 'Three threads of smoke climb into the rafters.')
        : 'The smoke leans with your breath.');
    });
  } else if (id === 'water') {
    at(0.62, () => {
      // the rings spread where her hand meets the water, just past the tank edge
      const p = (st && st.splash) || { x: 8.9, z: 3.0 };
      world.splash(p.x, p.z);
      audio.splash();
      showCaption('Ripples cross the lotus leaves.');
    });
  } else if (id === 'diya') {
    at(1.15, () => {
      const p = (st && st.float) || { x: 9.58, z: 4.62 };
      world.floatDiya(p.x, p.z);
      // b35: the lamp is mine and it stays afloat while I am here — everyone
      // else sees it on their own pool, and the courtyard counts them all
      S.lampAfloat = { x: p.x, z: p.z, t: Date.now() };
      syncPondLamps(lastPeers);
      audio.floatLamp();
      showCaption('A clay lamp drifts out across the pool.');
      roundLit();
    });
  } else if (id === 'ribbon') {
    at(0.85, () => {
      const line = (st && st.line) || 'garden';
      const r = world.tieRibbon(line);
      const n = (S.ribbons.get(line) || 0) + (r ? 1 : 0);
      S.ribbons.set(line, n);
      audio.rustle(1.1);
      audio.chime(494);
      showCaption(r
        ? (n === 1 ? 'A ribbon joins the line. The tree keeps it.' : 'Another wish stirs on the line.')
        : 'Twelve ribbons move together on the line.');
    });
  } else if (id === 'wave') {
    at(0.55, () => { audio.chime(392); audio.rustle(0.5); });
    at(1.4, () => showCaption('You wave at the lights in the valley. One of them seems to answer.'));
  } else if (id === 'namaste') {
    at(0.66, () => {
      audio.chime(523);
      showCaption(S.sitting
        ? 'Palms together. The evening holds still.'
        : 'Namaste — a small bow, and the courtyard bows back.');
    });
    at(1.52, () => audio.chime(392));
    at(2.55, () => audio.tinkle(0.4));
  }
  if (t >= act.dur) {
    if (id === 'bell') world.bellRope.position.y = 0;
    S.act = null;
    if (id === 'lamp' && st && st.id === 'lamp' && !S.sitHintShown) {
      S.sitHintShown = true;
      // b38: a modal here was exactly the “one dialog after another” the quiet
      // round set out to avoid; during the round the HUD line already invites the
      // sitting, and outside it one caption says the same thing without a lid.
      setTimeout(() => {
        if (!dialog.open && S.started && !round.step) {
          showCaption('Sit with the lamps — a mat, the floor underfoot, or the small sit button.');
        }
      }, 900);
    }
  }
}

function doNamaste() {
  if (dialog.open) return;
  audio.unlock();
  if (S.sitMove) return;
  if (S.journey) cancelJourney();
  if (S.act && S.act.id !== 'namaste') return;
  S.act = { id: 'namaste', t: 0, dur: 3.0, label: 'Small bow', fired: 0 };
  // the bow travels: whoever else is here sees the palms and hears about it
  if (live && live.greet()) {
    setLiveBadge(live.count(), liveOnline);
  }
}

// Two visitors who bow to each other inside five seconds have met. The courtyard
// says so once, quietly, and drops a handful of petals over them; the presence
// client keeps the five-second window and a short cooldown, so a pair cannot
// rattle the message back and forth.
function exchangeNamaste(name) {
  showCaption(`You and ${name} exchanged Namaste 🙏`);
  petalBurst();
  audio.tinkle(0.75);
}

// A few petals let go above the two of them and settle on the paving.
function petalBurst() {
  const petals = new THREE.Group();
  const colors = [0xf0a0b4, 0xf6c469, 0xffd9a8, 0xe8899a, 0xf3b8c8];
  for (let i = 0; i < 16; i += 1) {
    const petal = new THREE.Mesh(
      new THREE.PlaneGeometry(0.055, 0.075),
      new THREE.MeshBasicMaterial({
        color: colors[i % colors.length], transparent: true, opacity: 0.9,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    const a = (i / 16) * Math.PI * 2 + Math.random() * 0.4;
    const r = 0.25 + Math.random() * 0.62;
    petal.position.set(Math.cos(a) * r, 1.65 + Math.random() * 0.65, Math.sin(a) * r);
    petal.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    petal.userData = {
      fall: 0.24 + Math.random() * 0.22,
      spin: (Math.random() - 0.5) * 3,
      phase: Math.random() * 6.28,
    };
    petals.add(petal);
  }
  petals.position.set(S.pos.x, world.heightAt(S.pos.x, S.pos.z, S.pos.y), S.pos.z);
  scene.add(petals);
  let age = 0;
  const step = (dt, t) => {
    age += dt;
    petals.children.forEach((m) => {
      const u = m.userData;
      m.position.y -= u.fall * dt;
      m.position.x += Math.sin(t * 1.7 + u.phase) * 0.12 * dt;
      m.position.z += Math.cos(t * 1.3 + u.phase) * 0.12 * dt;
      m.rotation.x += u.spin * dt;
      m.rotation.y += u.spin * 0.7 * dt;
      m.material.opacity = 0.9 * Math.max(0, 1 - age / 2.8);
    });
    if (age > 2.8) {
      scene.remove(petals);
      petals.traverse((n) => {
        if (n.geometry) n.geometry.dispose();
        if (n.material) n.material.dispose();
      });
      const i = world.updates.indexOf(step);
      if (i >= 0) world.updates.splice(i, 1);
    }
  };
  world.updates.push(step);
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

/* ------------------------------ a quiet round ----------------------------- */

// b38 — "A quiet round": light a lamp, sit and listen, stroll the courtyard.
// Two or three minutes, and none of it required.
//
// Two values only are kept — the step and when it began — so leaving in the
// middle is a pause, not a failure: within half an hour the round carries on
// quietly where it stood, and after that the courtyard lets go of it without a
// word. Nothing is scored, counted or badged; the numbers `1·2·3` are printed
// only in the start card and in the guide under `?`, never in this HUD line.
const ROUND_KEY = 'lamp-courtyard-quiet-round';
const ROUND_HOLD_MS = 30 * 60 * 1000;   // left longer than this, the round lets go
const ROUND_LISTEN_MS = 20 * 1000;      // three slow breaths, sitting still
const ROUND_WALK_MS = 20;               // seconds of strolling that close it
const ROUND_SIT_WAIT_MS = 2 * 60 * 1000;  // a step two never held longer than this
const ROUND_STROLL_HOLD_MS = 3 * 60 * 1000;
const ROUND_STEPS = {
  light: { label: 'Light a lamp', hint: 'The shrine up the steps, a brass stand, or a clay lamp on the pool.' },
  sit: { label: 'Sit and listen', hint: 'Any bench, mat or the floor underfoot. Sit as long as you like.' },
  stroll: { label: 'Stroll the courtyard', hint: 'Walk anywhere — the water, the garden, the terrace.' },
};
const round = { step: null, at: 0, stepAt: 0, sitFrom: 0, listenDone: false, walked: 0, seated: false };

const roundEl = document.querySelector('#round');
const roundStepEl = document.querySelector('#round-step');
const roundHintEl = document.querySelector('#round-hint');
const roundEndBtn = document.querySelector('#round-end');

function roundStore() {
  try {
    localStorage.setItem(ROUND_KEY, JSON.stringify({ step: round.step, at: round.at }));
  } catch { /* private mode */ }
}

function roundForget() {
  round.step = null;
  round.at = 0;
  round.stepAt = 0;
  round.sitFrom = 0;
  round.listenDone = false;
  round.walked = 0;
  if (roundEl) roundEl.classList.remove('on');
  try { localStorage.removeItem(ROUND_KEY); } catch { /* private mode */ }
}

function roundHint() {
  if (!round.step) return '';
  if (round.step === 'sit' && round.seated) {
    return round.listenDone
      ? 'Stay as long as you like. The courtyard keeps its own sound.'
      : 'Three slow breaths — in … and out. Your footsteps have stopped.';
  }
  return ROUND_STEPS[round.step].hint;
}

function roundPaint() {
  if (!round.step || !roundEl) return;
  const def = ROUND_STEPS[round.step];
  if (roundStepEl && roundStepEl.textContent !== def.label) roundStepEl.textContent = def.label;
  const hint = roundHint();
  if (roundHintEl && roundHintEl.textContent !== hint) roundHintEl.textContent = hint;
  roundEl.classList.add('on');
}

function roundTo(step) {
  if (!round.step || round.step === step) return;
  round.step = step;
  round.stepAt = Date.now();
  round.sitFrom = 0;
  round.listenDone = false;
  round.walked = 0;
  roundStore();
  roundPaint();
}

// entering the grounds: a round kept from the last visit is taken up quietly,
// one left longer than half an hour is let go without a notice
function roundBegin() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(ROUND_KEY) || 'null'); } catch { /* private mode */ }
  const kept = saved && ROUND_STEPS[saved.step] && Number.isFinite(saved.at)
    && Date.now() - saved.at <= ROUND_HOLD_MS;
  round.sitFrom = 0;
  round.listenDone = false;
  round.walked = 0;
  round.seated = !!(S.sitting && !S.sitMove);
  if (kept) {
    round.step = saved.step;
    round.at = saved.at;
  } else {
    round.step = 'light';
    round.at = Date.now();
  }
  round.stepAt = Date.now();
  roundStore();
  roundPaint();
}

// a lamp lit carries the round from the first step to the sitting — the pool's
// clay lamp counts the same as the shrine's brass ones
function roundLit() {
  if (round.step === 'light') roundTo('sit');
}

function roundSat() {
  if (!round.step) return;
  round.seated = true;
  if (round.step === 'light') roundTo('sit');
  round.sitFrom = Date.now();
  round.listenDone = false;
  roundPaint();
}

function roundStood() {
  if (!round.step) return;
  round.seated = false;
  if (round.step === 'sit') {
    // the listening is done when it has actually been sat through; rising early
    // simply leaves the sit waiting, with nothing counted against it
    if (round.sitFrom && Date.now() - round.sitFrom >= ROUND_LISTEN_MS) {
      roundTo('stroll');
      showCaption('Stroll the courtyard — the water and the lamps are yours to touch.');
    } else {
      round.sitFrom = 0;
    }
  }
  roundPaint();
}

// the one line the round leaves behind — no score, no percentage, no badge
function roundFinish() {
  if (!round.step) return;
  roundForget();
  showCaption('Now wander freely.');
}

function updateRound(dt) {
  if (!round.step) return;
  const now = Date.now();
  if (now - round.at > ROUND_HOLD_MS) { roundForget(); return; }

  const seated = !!S.sitting && !S.sitMove;
  if (seated !== round.seated) {
    if (seated) roundSat(); else roundStood();
    if (!round.step) return;
  }

  if (round.step === 'sit') {
    if (seated && round.sitFrom && !round.listenDone && now - round.sitFrom >= ROUND_LISTEN_MS) {
      round.listenDone = true;
      roundPaint();
    }
    if (!seated && now - round.stepAt > ROUND_SIT_WAIT_MS) roundTo('stroll');
    return;
  }
  if (round.step === 'light') {
    // a lamp never lit and no seat taken: the offer steps back rather than wait
    // under the place name for half an hour
    if (now - round.stepAt > ROUND_SIT_WAIT_MS) roundForget();
    return;
  }
  if (round.step === 'stroll') {
    if (!seated && S.speed01 > 0.1) round.walked += dt;
    if (round.walked >= ROUND_WALK_MS || now - round.stepAt > ROUND_STROLL_HOLD_MS) roundFinish();
  }
}

if (roundEndBtn) {
  roundEndBtn.addEventListener('click', () => {
    if (!round.step) return;
    roundForget();
    showCaption('The round is set aside. The evening is yours.');
  });
}

/* --------------------------------- sitting -------------------------------- */

// Sitting down and standing up are one continuous movement, never a jump.
//
// A sit is: turn and step up to the seat (or nowhere at all, for a mat or the
// ground underfoot), turn round to face away from it, then bend the knees and
// lower the hips over the seat while the torso leans forward and settles. A
// stand plays it back: lean forward, push the hips up and off, turn, step out.
// Every stage is eased with zero speed at both ends, so nothing starts or stops
// with a jolt, and the seat style is held for the whole rise.
const SIT = {
  walkSpeed: 1.95,   // m/s while stepping up to a seat
  settle: 0.40,      // how far short of the seat the walk stops; the hips cover it
  turnMin: 0.18,     // turning round to sit
  turnPerRad: 0.10,
  lowDur: 0.66,      // hips down onto the seat
  riseDur: 0.62,     // hips up off the seat
};

const smoother = (p) => {
  const t = Math.max(0, Math.min(1, p));
  return t * t * t * (t * (t * 6 - 15) + 10);
};
// walking up to a seat or away from it: a short ramp in, a steady pace, a short
// ramp out — the way a person crosses the last metre, not a leap
const walkRamp = (p) => {
  const a = 0.18;
  if (p <= 0) return 0;
  if (p >= 1) return 1;
  const v = 1 / (1 - a);
  if (p < a) return (v * p * p) / (2 * a);
  if (p > 1 - a) return 1 - (v * (1 - p) * (1 - p)) / (2 * a);
  return v * (a / 2 + (p - a));
};
const angleDelta = (from, to) => ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const angleMix = (from, to, p) => from + angleDelta(from, to) * p;

function updateSitMove(dt) {
  const m = S.sitMove;
  if (!m) {
    S.sitPose = S.sitting ? 1 : 0;
    return;
  }
  m.t += dt;
  const t = m.t;
  const walkStep = (px, pz, ground) => {
    const stepDist = Math.hypot(px - S.pos.x, pz - S.pos.z);
    S.pos.x = px;
    S.pos.z = pz;
    if (stepDist > 1e-5) {
      S.stride += stepDist * 6.4;
      if (S.stride - S.lastStep > 2.2) {
        S.lastStep = S.stride;
        audio.step(0.45, groundSurface());
      }
      S.speed01 += (Math.min(1, (stepDist / Math.max(dt, 1e-4)) / 2.35) - S.speed01) * 0.5;
    } else {
      S.speed01 *= Math.max(0, 1 - dt * 10);
    }
    return ground + (m.seatY - ground) * (m.heightP ?? m.poseP);
  };

  if (m.kind === 'sit') {
    const walkE = m.walkDur > 0 ? Math.min(1, t / m.walkDur) : 1;
    const turnE = m.turnDur > 0 ? Math.min(1, Math.max(0, (t - m.walkDur) / m.turnDur)) : 1;
    const lowE = Math.min(1, Math.max(0, (t - m.lowStart) / m.lowDur));
    // a low seat: the hips go down as she slides back onto it. A tall one: the
    // hips reach the seat's height while she is still clear of it, and only
    // then does she settle back over it (and stands back up the same way).
    m.heightP = m.tall ? smoother(Math.min(1, lowE / 0.55)) : smoother(lowE);
    m.poseP = smoother(lowE);
    const w = walkRamp(walkE);
    const settleBack = m.tall ? smoother(Math.max(0, Math.min(1, (lowE - 0.4) / 0.6))) : smoother(lowE);
    const px = m.fromX + (m.walkEndX - m.fromX) * w + (m.x - m.walkEndX) * settleBack;
    const pz = m.fromZ + (m.walkEndZ - m.fromZ) * w + (m.z - m.walkEndZ) * settleBack;
    S.pos.y = walkStep(px, pz, world.heightAt(px, pz, S.pos.y));
    // heading: face the seat while walking, then turn away from it to sit
    S.yaw = (m.walkDur > 0 && t < m.walkDur)
      ? angleMix(m.fromYaw, m.walkYaw, smoother(Math.min(1, t / 0.22)))
      : angleMix(m.walkYaw, m.yaw, smoother(turnE));
    const standing = world.heightAt(S.pos.x, S.pos.z, S.pos.y);
    m.hipY = standing + (m.seatY - VISITOR_METRICS.standHipY - standing) * (m.heightP ?? m.poseP);
    if (!m.landed && m.poseP > 0.9) {
      m.landed = true;
      audio.bowl(m.style === 'floor' ? 196 : 220);
      showCaption(sitCaption(m.spot));
    }
  } else {
    const riseE = Math.min(1, t / m.riseDur);
    const turnE = m.turnDur > 0 ? Math.min(1, Math.max(0, (t - m.riseDur) / m.turnDur)) : 1;
    const stepE = m.stepDur > 0 ? Math.min(1, Math.max(0, (t - m.stepStart) / m.stepDur)) : 1;
    m.heightP = m.tall ? 1 - smoother(Math.max(0, Math.min(1, (riseE - 0.42) / 0.58))) : 1 - smoother(riseE);
    m.poseP = 1 - smoother(riseE);
    // position: slip forward out of the seat with the hips, then walk off
    const out = m.tall ? smoother(Math.min(1, riseE / 0.55)) : smoother(riseE);
    const s = walkRamp(stepE);
    const px = m.stepFromX + (m.stepToX - m.stepFromX) * out + (m.toX - m.stepToX) * s;
    const pz = m.stepFromZ + (m.stepToZ - m.stepFromZ) * out + (m.toZ - m.stepToZ) * s;
    S.pos.y = walkStep(px, pz, world.heightAt(px, pz, S.pos.y));
    S.yaw = m.turnDur > 0
      ? angleMix(m.yaw, m.walkYaw, smoother(turnE))
      : m.yaw;
    const standing = world.heightAt(S.pos.x, S.pos.z, S.pos.y);
    m.hipY = standing + (m.seatY - VISITOR_METRICS.standHipY - standing) * (m.heightP ?? m.poseP);
  }

  S.sitPose = m.poseP;
  if (t < m.total) return;

  if (m.kind === 'sit') {
    S.pos.set(m.x, m.seatY, m.z);
    S.yaw = m.yaw;
    S.sitPose = 1;
    S.sitMove = null;
  } else {
    S.pos.set(m.toX, world.heightAt(m.toX, m.toZ, S.pos.y), m.toZ);
    S.yaw = m.turnDur > 0 ? m.walkYaw : m.yaw;
    S.sitting = null;
    S.sitPose = 0;
    S.sitMove = null;
  }
  S.speed01 = 0;
  S.vel.set(0, 0, 0);
}

/* -------------------------------- start UI -------------------------------- */

function viewReady() {
  return S.started;
}

const startCard = document.querySelector('#start');
document.querySelector('#begin').addEventListener('click', () => {
  audio.unlock();
  S.started = true;
  roundBegin();
  startCard.classList.add('gone');
  setTimeout(() => { startCard.style.display = 'none'; }, 700);
  updateCamera(0.016, true);
});

document.querySelector('#open-help').addEventListener('click', () => {
  setHelp(!helpPanel.classList.contains('open'));
});
const helpPanel = document.querySelector('#help');
const helpScrim = document.querySelector('#help-scrim');
const helpToggle = document.querySelector('#open-help');
// b36: the guide closes the ways a panel on a phone is expected to close — its
// own ×, a tap on the dimmed courtyard behind it, or Escape on a keyboard. It
// also scrolls inside (`max-height` on the panel), so the `?` that opened it is
// never buried under the guide.
function setHelp(open) {
  helpPanel.classList.toggle('open', open);
  helpScrim.classList.toggle('open', open);
  helpToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const body = document.querySelector('#help-body');
    if (body) body.scrollTop = 0;
  }
}
const helpClose = document.querySelector('#help-close');
if (helpClose) helpClose.addEventListener('click', () => setHelp(false));
if (helpScrim) helpScrim.addEventListener('pointerdown', (e) => { e.stopPropagation(); setHelp(false); });
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && helpPanel.classList.contains('open')) { e.preventDefault(); setHelp(false); }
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
// the shared courtyard's greeting: the same small bow, sent to everyone here
if (greetBtn) greetBtn.addEventListener('click', doNamaste);
const sitBtn = document.querySelector('#sitany');
if (sitBtn) sitBtn.addEventListener('click', () => sitHere());
document.querySelector('#zoom-in').addEventListener('click', () => zoomBy(-0.9));
document.querySelector('#zoom-out').addEventListener('click', () => zoomBy(0.9));
document.querySelector('#recenter').addEventListener('click', () => { audio.unlock(); recenterView(); });
// b29: the eye beside the zoom buttons — the whole Lotus Pool, from a boom above it.
// It only appears while she is down at the water; pressing it again (or walking off)
// hands the view back to her own eyes.
const poolBtn = document.querySelector('#pool-view');
const camTools = document.querySelector('#cam-tools');
if (poolBtn) {
  poolBtn.addEventListener('click', () => {
    audio.unlock();
    S.poolViewOn = !S.poolViewOn;
    poolBtn.classList.toggle('on', S.poolViewOn);
    poolBtn.setAttribute('aria-pressed', S.poolViewOn ? 'true' : 'false');
    if (S.poolViewOn) {
      showCaption('The Lotus Pool, whole — the water, the lotus and the carved rim in one view.');
    } else {
      showCaption('Back at your own eyes.');
    }
  });
}
let poolNearShown = null;
function syncPoolButton() {
  if (!poolBtn || !camTools) return;
  const near = !!(world.poolZone && world.poolZone(S.pos.x, S.pos.z));
  // walking out of the water hands the view back before the button disappears
  if (!near && S.poolViewOn) { S.poolViewOn = false; poolBtn.classList.remove('on'); }
  if (near !== poolNearShown) {
    poolNearShown = near;
    camTools.classList.toggle('pool', near);
  }
  // …and walking at all gives it back, so the lens never films a back she has left
  if (S.poolViewOn && (joy.mag > 0.25 || S.speed01 > 0.06 || S.journey || input.keys.size)) {
    S.poolViewOn = false;
    poolBtn.classList.remove('on');
  }
}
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
  updateSitMove(dt);
  stepClimb(dt);
  if (!S.journey && !S.act && !S.sitMove && !S.climb) moveBy(dt);
  else if (S.act) {
    S.speed01 *= Math.max(0, 1 - dt * 8);
    S.vel.set(0, 0, 0);
  }
  // the crown pulls the view back and up while she stands on it
  S.onSummit = !S.climb && S.pos.y > 8.2 && !S.sitMove;
  S.summitAmt += ((S.onSummit ? 1 : 0) - S.summitAmt) * (1 - Math.exp(-1.6 * dt));
  updateAct(dt);
  applyPose(dt);
  updateAura(dt, t);
  // whoever else is here, from the last presence update
  cast.update(dt, camera, S.pos);
  if (live) live.send(presencePose());

  world.update(dt, t, camera);
  if (!S.freeCam) updateCamera(dt);

  if (placeEl) {
    const name = zoneName();
    if (placeEl.dataset.zone !== name) {
      placeEl.dataset.zone = name;
      placeEl.textContent = name;
      audio.setPlace(name);
      onZoneEnter(name);
    }
  }
  // the pool's water is heard by where she is, not by a zone label alone
  if (audio.ready && world.poolInfo) {
    const { cx, cz, rx, rz } = world.poolInfo;
    const dx = (S.pos.x - cx) / (rx + 0.45);
    const dz = (S.pos.z - cz) / (rz + 0.45);
    audio.updatePool(Math.hypot(dx, dz));
  }
  refreshAction();
  refreshCaption(now);
  updateRound(dt);
  syncPoolButton();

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
  S.pos.y = world.heightAt(S.pos.x, S.pos.z, 0);
  updateCamera(0.016, true);
  visitor.root.position.set(S.pos.x, 0, S.pos.z);
  startSharing();
  loadingEl.classList.add('gone');
  setTimeout(() => { loadingEl.style.display = 'none'; }, 600);
  requestAnimationFrame(tick);
}

// a small handle for automated checks (route screenshots, console checks)
window.__build = 'b38';
window.__courtyard = {
  build: 'b38', THREE, S, world, camera, visitor, renderer, scene, beginAction, pressAction, audio,
  setCamDist, recenterView, doNamaste, sitHere, aura, refreshAction, nearestStation, STATIONS, zoneName, setHelp,
  makeNameTag, attachNameTag, myName, myNameIndex, myTag, startClimb, pauseClimb, endClimb, stepClimb, climbRoute,
  cast, presencePose, startSharing, setLiveBadge, liveOnline: () => liveOnline,
  updateParikrama, exchangeNamaste, petalBurst, syncPondLamps, setLampBadge, startJourney, setHideOthers,
  round, roundBegin, roundTo, roundFinish, roundForget, roundPaint, roundHint, updateRound,
  get live() { return live; },
};

// Render one frame and hand back the pixels. Headless Chromium on a software
// GPU can take seconds to present a canvas frame, so screenshots taken through
// the page compositor go stale; this reads the drawing buffer directly instead.
window.__sync = () => { applyPose(0.016); updateCamera(0.016, true); };
// deterministic step for automated route checks (frame-rate independent).
// `snap` false steps the camera the way a rendered frame does (springs and all),
// which is what a shake or a sudden pull-in shows up in.
window.__advance = (seconds, dt = 0.05, snap = true) => {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i += 1) {
    const t = performance.now() / 1000 + i * dt;
    stepJourney(dt);
    updateSitMove(dt);
    stepClimb(dt);
    if (!S.journey && !S.act && !S.sitMove && !S.climb) moveBy(dt);
    else if (S.act) { S.speed01 *= Math.max(0, 1 - dt * 8); S.vel.set(0, 0, 0); }
    S.onSummit = !S.climb && S.pos.y > 8.2 && !S.sitMove;
    S.summitAmt += ((S.onSummit ? 1 : 0) - S.summitAmt) * (1 - Math.exp(-1.6 * dt));
    updateAct(dt);
    applyPose(dt);
    updateAura(dt, t);
    world.update(dt, t, camera);
    cast.update(dt, camera, S.pos);
  }
  if (!S.freeCam) updateCamera(dt, snap);
  // a stepped body is a body the far side should see at its new place
  if (live) live.send(presencePose());
  return { pos: [S.pos.x, S.pos.z], act: S.act ? S.act.id : null, journey: !!S.journey };
};

// the camera's own state, for the b27 stair/hall checks
window.__clearAt = (yaw, dist) => clearDistance(yaw, dist);// b29: camera-only stepping for sweeps — the body stays where it is put and only
// the follow camera is advanced, so a hundred spots can be checked in one go.
window.__camOnly = (dt = 1 / 60, snap = false) => updateCamera(dt, snap);
// b32: step only the other visitors — their smoothing and poses — so a check can
// watch a far avatar settle in a moment instead of waiting on a software GPU.
window.__castStep = (seconds = 1, dt = 1 / 60) => {
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < steps; i += 1) cast.update(dt, camera, S.pos);
  return cast.countVisible();
};
// b31: the stick, set from a test instead of from a finger — the sit/stand/walk
// checks need the same walk the joystick drives, in four directions, without a
// pointer round trip per step.
window.__joySet = (x = 0, y = 0, mag = 0) => { joy.x = x; joy.y = y; joy.mag = mag; };
window.__camState = () => ({
  use: +S.camUse.toFixed(3), lift: +S.camLift.toFixed(3), off: +S.camYawOff.toFixed(3),
  shoulder: +S.camShoulder.toFixed(3),
  dist: +S.camDist.toFixed(3), focus: +S.camFocusY.toFixed(3),
  cam: [+camera.position.x.toFixed(3), +camera.position.y.toFixed(3), +camera.position.z.toFixed(3)],
});

// An automated camera check: walk a straight line while turning the view and
// return every simulated frame's camera position, so a shake shows up as a
// spike in the per-frame distance instead of by eye.
window.__camProbe = (opt = {}) => {
  const {
    x0 = 0, z0 = 0, x1 = x0, z1 = z0, yaw0 = 0, yaw1 = yaw0,
    seconds = 4, dt = 1 / 60,
  } = opt;
  S.pos.set(x0, world.heightAt(x0, z0, 0), z0);
  S.yaw = yaw0;
  S.camYaw = yaw0;
  S.camYawOff = 0;
  S.camUse = S.camDistTarget;
  S.camFocusY = 0.98 + S.pos.y;
  S.camLift = 0;
  updateCamera(dt, true);
  const out = [];
  const steps = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    S.pos.x = x0 + (x1 - x0) * t;
    S.pos.z = z0 + (z1 - z0) * t;
    S.pos.y = world.heightAt(S.pos.x, S.pos.z, S.pos.y);
    S.camYaw = yaw0 + (yaw1 - yaw0) * t;
    updateCamera(dt);
    out.push([
      +camera.position.x.toFixed(4),
      +camera.position.y.toFixed(4),
      +camera.position.z.toFixed(4),
    ]);
  }
  return out;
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
