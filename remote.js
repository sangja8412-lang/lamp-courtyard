import { createVisitor, VISITOR_METRICS } from './visitor.js?v=b36';
import { ACT } from './live.js?v=b36';

/* ------------------------------------------------------------------ *
 *  Lamp Courtyard — the other visitors
 *
 *  Everyone else in the courtyard is drawn with the same little pilgrim
 *  rig as the local walker, but only from what the presence server says:
 *  where they are, which way they face, whether they are walking, sitting,
 *  climbing or in the middle of a gesture. Everything between two updates
 *  is smoothed here, so a visitor sending seven messages a second still
 *  walks as if they were standing beside you.
 *
 *  Two quiet pilgrims keep the courtyard company when nobody else is in it
 *  (one meditating on a hall mat, one standing at the pool) and step away
 *  as soon as a real visitor arrives, so the space is never bare and never
 *  pretends to hold someone who is not there.
 * ------------------------------------------------------------------ */

const STAND_HIP = VISITOR_METRICS.standHipY;
const PRAY = {
  armR: -0.7323, armZ: 0.2767, elbow: -1.1305, elbowZ: 0.75,
  shoulderIn: 0.035, shoulderFwd: 0.05, reach: 0.024,
};
// the shoulder sockets as the rig lays them out (design units), kept as plain
// numbers so this file never pulls a second copy of three.js into the page
const ARM_BASE = {
  R: { x: 0.198, y: 0.162, z: 0 },
  L: { x: -0.198, y: 0.162, z: 0 },
};

// How each gesture reads on a body seen from across the courtyard: how long
// it lasts, and which small shape it makes.
const GESTURE = {
  [ACT.bell]: { dur: 1.9, kind: 'pull' },
  [ACT.bellHall]: { dur: 1.6, kind: 'reach' },
  [ACT.eave]: { dur: 1.9, kind: 'up' },
  [ACT.offer]: { dur: 1.9, kind: 'lift' },
  [ACT.flowers]: { dur: 1.7, kind: 'down' },
  [ACT.incense]: { dur: 2.2, kind: 'lift' },
  [ACT.lamp]: { dur: 1.7, kind: 'reach' },
  [ACT.lampOut]: { dur: 1.4, kind: 'reach' },
  [ACT.water]: { dur: 2.0, kind: 'kneel' },
  [ACT.diya]: { dur: 2.4, kind: 'kneel' },
  [ACT.wish]: { dur: 2.2, kind: 'up' },
  [ACT.wave]: { dur: 2.6, kind: 'wave' },
  [ACT.namaste]: { dur: 3.0, kind: 'namaste' },
};

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const smoother = (p) => {
  const t = clamp01(p);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const angleDelta = (from, to) => ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

function blankPose() {
  return {
    armR: 0, armL: 0, armRz: 0.06, armLz: -0.06, elbowR: 0.05, elbowL: 0.05,
    elbowZ: 0, pray: 0, spineX: 0, headX: 0, headY: 0, crouch: 0, sit: 0, lean: 0,
  };
}

/* ------------------------------ one visitor ------------------------------ */

class RemoteVisitor {
  constructor(scene, T, { seed = 0, name = 'Visitor', tag = null, simple = false } = {}) {
    this.rig = createVisitor(T, { seed, simple, cast: false, light: false });
    this.root = this.rig.root;
    this.root.visible = false;
    this.scene = scene;
    this.scene.add(this.root);
    this.tag = tag;
    if (tag) this.root.add(tag);
    this.pose = blankPose();
    this.stride = 0;
    this.speed = 0;
    this.name = name;
    this.x = 0; this.y = 0; this.z = 0; this.yaw = 0;
    this.lastX = 0; this.lastZ = 0;
    this.sit = 0;
    this.sitStyle = 0;
    this.climb = 0;
    this.walking = false;
    this.gesture = null;
    this.gestureT = 0;
    this.gestureKey = '';
    this.target = null;
    this.anchor = null;
    this.camDist = 6;
    this.breath = Math.random() * 6.28;
    this.pilgrimT = Math.random() * 8;
    this.bowing = false;
  }

  /** A new gesture arriving from the far side, stamped with when it began. */
  noteAct(code, at) {
    if (!code) {
      if (this.gestureKey) { this.gesture = null; this.gestureKey = ''; }
      return;
    }
    const key = `${code}:${Math.round(Number(at) || 0)}`;
    if (key === this.gestureKey) return;
    this.gestureKey = key;
    const shape = GESTURE[code] || { dur: 1.6, kind: 'reach' };
    this.gestureT = Math.max(0, (Date.now() - (Number(at) || 0)) / 1000);
    this.gesture = this.gestureT > shape.dur ? null : shape;
  }

  /** A new presence update for this visitor. */
  aim(peer) {
    this.target = {
      x: peer.x, y: peer.y, z: peer.z, facing: peer.facing,
      walking: !!peer.walking, sit: clamp01(peer.sit), sitStyle: peer.sitStyle ? 1 : 0,
      climb: !!peer.climb,
    };
    this.noteAct(peer.act, peer.actAt);
  }

  /** Step this visitor toward their latest place and pose them. */
  update(dt) {
    const target = this.target;
    if (target) {
      // a jump across the courtyard (the tower, a tab that slept) is taken at
      // once; everything else is eased into place
      const jump = Math.hypot(target.x - this.x, target.z - this.z);
      if (jump > 4.5 || Math.abs(target.y - this.y) > 2.5) {
        this.x = target.x; this.y = target.y; this.z = target.z; this.yaw = target.facing;
        this.lastX = this.x; this.lastZ = this.z;
      } else {
        const k = 1 - Math.exp(-11 * dt);
        this.x += (target.x - this.x) * k;
        this.y += (target.y - this.y) * k;
        this.z += (target.z - this.z) * k;
        this.yaw += angleDelta(this.yaw, target.facing) * (1 - Math.exp(-10 * dt));
      }
      this.sit += (target.sit - this.sit) * (1 - Math.exp(-9 * dt));
      if (target.sit > 0.5) this.sitStyle = target.sitStyle;
      this.climb += ((target.climb ? 1 : 0) - this.climb) * (1 - Math.exp(-8 * dt));
      this.walking = target.walking;
    }
    const stepDist = Math.hypot(this.x - this.lastX, this.z - this.lastZ);
    this.lastX = this.x; this.lastZ = this.z;
    const wantSpeed = this.walking ? Math.min(1, (stepDist / Math.max(dt, 1e-4)) / 2.35) : 0;
    this.speed += (wantSpeed - this.speed) * (1 - Math.exp(-10 * dt));
    this.stride += stepDist * 6.4;
    if (this.gesture) {
      this.gestureT += dt;
      if (this.gestureT >= this.gesture.dur) this.gesture = null;
    }
    this.poseVisitor(dt);
  }

  poseVisitor(dt) {
    const P = this.pose;
    const rig = this.rig;
    const sit = smoother(clamp01(this.sit));
    const walk = clamp01(this.speed);
    const phase = this.stride;
    const armSwing = Math.sin(phase) * 0.62 * walk;
    const legSwing = Math.sin(phase) * 0.72 * walk;
    const breath = Math.sin(performance.now() / 1700 + this.breath) * 0.012;
    const target = blankPose();
    target.spineX += breath;
    target.armR += -armSwing;
    target.armL += armSwing;
    target.elbowR += Math.max(0, armSwing) * 0.5;
    target.elbowL += Math.max(0, -armSwing) * 0.5;

    let prayAmt = 0;
    const pray = (v) => { if (v > 0) prayAmt = Math.max(prayAmt, Math.min(1, v)); };
    const pulse = (t, hold) => Math.min(1, t / 0.5) * (t < hold ? 1 : Math.max(0, 1 - (t - hold) / 0.55));

    const g = this.gesture;
    if (g) {
      const t = this.gestureT;
      if (g.kind === 'namaste') {
        const raise = smoother(Math.min(1, t / 0.7));
        const lower = smoother(Math.max(0, Math.min(1, (t - 2.15) / 0.85)));
        pray(raise * (1 - lower));
        const ink = smoother(Math.max(0, Math.min(1, (t - 0.65) / 0.9)));
        const out = smoother(Math.max(0, Math.min(1, (t - 2.15) / 0.75)));
        const bow = ink * (1 - out);
        target.spineX += bow * 0.45;
        target.headX += bow * 0.36;
        target.crouch += bow * 0.05;
      } else if (g.kind === 'pull') {
        const up = pulse(t, 1.75);
        const tug = Math.max(0, Math.sin(t * 7.2)) * 0.2 * up;
        target.armR -= up * 1.45 - tug;
        target.armL -= up * 1.38 - tug * 0.95;
        target.armRz = 0.06 + up * 0.22;
        target.armLz = -0.06 - up * 0.22;
        target.elbowR += up * 0.35;
        target.elbowL += up * 0.35;
        target.lean += up * 0.08;
      } else if (g.kind === 'up') {
        const up = pulse(t, 1.5);
        target.armR -= up * 2.15;
        target.armL -= up * 2.15;
        target.armRz = 0.06 + up * 0.1;
        target.armLz = -0.06 - up * 0.1;
        target.elbowR += up * 0.42;
        target.elbowL += up * 0.42;
        target.headX += up * 0.26;
      } else if (g.kind === 'lift') {
        const up = pulse(t, 1.35);
        target.armR -= up * 1.5;
        target.armL -= up * 1.5;
        target.armRz = 0.06 + up * 0.24;
        target.armLz = -0.06 - up * 0.24;
        target.elbowR += up * 0.72;
        target.elbowL += up * 0.72;
        const bow = t > 0.85 ? Math.min(1, (t - 0.85) / 0.5) * (t < 1.6 ? 1 : Math.max(0, 1 - (t - 1.6) / 0.4)) : 0;
        target.spineX -= bow * 0.36;
        target.headX -= bow * 0.3;
      } else if (g.kind === 'down') {
        const down = Math.min(1, t / 0.55) * (t < 1.25 ? 1 : Math.max(0, 1 - (t - 1.25) / 0.5));
        target.armR -= down * 0.95;
        target.elbowR += down * 0.55;
        target.spineX += down * 0.34;
        target.crouch += down * 0.5;
        target.headX += down * 0.28;
      } else if (g.kind === 'kneel') {
        const k = pulse(t, 1.5);
        target.crouch += k * 1.0;
        target.armR -= k * 1.3;
        target.elbowR += k * 0.1;
        target.spineX -= k * 0.44;
        target.headX -= k * 0.2;
      } else if (g.kind === 'wave') {
        const up = pulse(t, 2.2);
        target.armR -= up * 2.1;
        target.armRz = 0.06 + up * 0.55;
        target.elbowR += up * (0.3 + 0.28 * Math.sin(t * 7.6));
        target.headX += up * 0.1;
      } else {
        const v = pulse(t, 1.35);
        target.armR -= v * 1.28;
        target.armRz = 0.06 + v * 0.17;
        target.elbowR += v * 0.11;
        target.spineX -= v * 0.1;
        target.headX += v * 0.08;
      }
    }

    // the climbing body: both palms on the stone, one hand higher than the other
    if (this.climb > 0.01) {
      const c = this.climb;
      const sw = Math.sin(this.stride * 0.6 + 1.2);
      target.armR -= c * (1.92 + sw * 0.34);
      target.armL -= c * (1.92 - sw * 0.34);
      target.armRz = 0.06 + c * 0.3;
      target.armLz = -0.06 - c * 0.3;
      target.elbowR += c * 0.62;
      target.elbowL += c * 0.62;
      target.spineX += c * 0.2;
      target.headX -= c * 0.22;
      target.crouch += c * 0.4;
    }

    // quiet hands in the lap while seated
    const lap = clamp01((sit - 0.08) / 0.92);
    if (lap > 0.002) {
      const floorSit = this.sitStyle === 1;
      const l = lap * lap * (3 - 2 * lap);
      const lapZ = 0.06 + (floorSit ? 0.32 : 0.16);
      target.armR = target.armR * (1 - l) - 0.2 * l;
      target.armL = target.armL * (1 - l) - 0.2 * l;
      target.armRz = target.armRz * (1 - l) + lapZ * l;
      target.armLz = target.armLz * (1 - l) - lapZ * l;
      target.elbowR = target.elbowR * (1 - l) + (floorSit ? 0.12 : 0.08) * l;
      target.elbowL = target.elbowL * (1 - l) + (floorSit ? 0.12 : 0.08) * l;
    }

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
    }

    const k = 1 - Math.exp(-14 * dt);
    for (const key of Object.keys(P)) P[key] += (target[key] - P[key]) * k;

    const crouch = P.crouch;
    const sitFloor = this.sitStyle === 1 ? 1 : 0;
    const sitLotus = sit * sitFloor;
    const sitBench = sit * (1 - sitFloor);
    const lotusTwist = sitLotus * 0.64;
    const splay = sitLotus * 1.15 + sitBench * 0.05;
    const legAmt = 1 - sit;
    const swingL = legSwing * legAmt;
    const swingR = -legSwing * legAmt;
    const climbAmt = this.climb;
    const climbSwing = this.climb > 0.01 ? Math.sin(this.stride * 0.6 + Math.PI / 2) : 0;
    const kneeClimbL = climbAmt * (1.3 + climbSwing * 0.52);
    const kneeClimbR = climbAmt * (1.3 - climbSwing * 0.52);

    rig.legs.L.hip.rotation.set(swingL + sitBench * 1.4 + sitLotus * 1.25 + crouch * 0.5 + climbAmt * 0.62, lotusTwist, 0.02 - splay);
    rig.legs.R.hip.rotation.set(swingR + sitBench * 1.4 + sitLotus * 1.25 + crouch * 0.5 + climbAmt * 0.62, -lotusTwist, -0.02 + splay);
    rig.legs.L.knee.rotation.x = -(Math.max(0, -Math.sin(phase)) * 0.9 * walk * legAmt + sitBench * 1.4 + sitLotus * 2.54 + crouch * 1.15 + kneeClimbL);
    rig.legs.R.knee.rotation.x = -(Math.max(0, Math.sin(phase)) * 0.9 * walk * legAmt + sitBench * 1.4 + sitLotus * 2.54 + crouch * 1.15 + kneeClimbR);

    rig.arms.R.shoulder.rotation.x = -P.armR;
    rig.arms.L.shoulder.rotation.x = -P.armL;
    rig.arms.R.shoulder.rotation.z = -P.armRz;
    rig.arms.L.shoulder.rotation.z = -P.armLz;
    rig.arms.R.elbow.rotation.x = -P.elbowR;
    rig.arms.L.elbow.rotation.x = -P.elbowL;
    rig.arms.R.elbow.rotation.z = -P.elbowZ;
    rig.arms.L.elbow.rotation.z = P.elbowZ;

    const pr = P.pray;
    if (pr > 0.001) {
      rig.arms.R.shoulder.position.set(ARM_BASE.R.x - PRAY.shoulderIn * pr, ARM_BASE.R.y, ARM_BASE.R.z - PRAY.shoulderFwd * pr);
      rig.arms.L.shoulder.position.set(ARM_BASE.L.x + PRAY.shoulderIn * pr, ARM_BASE.L.y, ARM_BASE.L.z - PRAY.shoulderFwd * pr);
      rig.arms.R.hand.position.y = -0.1 - PRAY.reach * pr;
      rig.arms.L.hand.position.y = -0.1 - PRAY.reach * pr;
    } else if (rig.arms.R.hand.position.y !== -0.1) {
      rig.arms.R.shoulder.position.set(ARM_BASE.R.x, ARM_BASE.R.y, ARM_BASE.R.z);
      rig.arms.L.shoulder.position.set(ARM_BASE.L.x, ARM_BASE.L.y, ARM_BASE.L.z);
      rig.arms.R.hand.position.y = -0.1;
      rig.arms.L.hand.position.y = -0.1;
    }

    rig.spine.rotation.x = P.spineX;
    rig.headPivot.rotation.x = P.headX;
    rig.headPivot.rotation.y = P.headY;

    const skirtSquash = 1 - sitLotus * 0.12;
    const skirtSpread = 1 + sitLotus * 0.1;
    rig.skirt.scale.set(skirtSpread, skirtSquash, skirtSpread);
    rig.skirt.position.y = -sitLotus * 0.01;

    const rootY = this.y - STAND_HIP * sit - crouch * 0.16 * (1 - climbAmt);
    rig.root.position.set(this.x + (this.offX || 0), rootY, this.z + (this.offZ || 0));
    rig.root.rotation.y = this.yaw + Math.PI;
    rig.shadow.position.y = 0.02;
    rig.shadow.material.opacity = this.climb > 0.5 ? 0 : 0.34;
    if (this.tag) {
      this.tag.position.set(0, VISITOR_METRICS.labelY, 0);
      this.tag.material.opacity = 0.88 * Math.min(1, Math.max(0.3, (this.camDist - 2.2) / 2.6));
    }
  }

  dispose() {
    this.scene.remove(this.root);
    this.root.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) node.material.dispose();
    });
    if (this.tag) {
      if (this.tag.material.map) this.tag.material.map.dispose();
      this.tag.material.dispose();
    }
  }
}

/* ------------------------------- the cast -------------------------------- */

export class CourtyardCast {
  /**
   * @param scene   three.js scene
   * @param T       shared textures
   * @param makeTag app's name-tag painter: (name, { dim }) => sprite
   * @param max     how many other visitors are drawn at once
   */
  constructor(scene, T, { makeTag, max = 8 } = {}) {
    this.scene = scene;
    this.T = T;
    this.makeTag = makeTag || (() => null);
    this.max = max;
    this.visitors = new Map();
    this.peers = [];
    this.pilgrims = [];
    this.pilgrimsOn = null;
    this.player = { x: 0, y: 0, z: 0 };
    this.arriveStep = 0;
  }

  /** The latest presence list. Avatars are built and dropped here, never per frame. */
  sync(peers) {
    this.peers = peers.filter((p) => p.started);
    const near = this.player;
    const wanted = this.peers
      .slice()
      .sort((a, b) => Math.hypot(a.x - near.x, a.z - near.z) - Math.hypot(b.x - near.x, b.z - near.z))
      .slice(0, this.max);
    const keep = new Set(wanted.map((p) => p.id));
    for (const [id, v] of [...this.visitors]) {
      if (!keep.has(id)) {
        v.root.visible = false;
        v.misses = (v.misses || 0) + 1;
        if (v.misses > 2) {
          v.dispose();
          this.visitors.delete(id);
        }
      }
    }
    for (const peer of wanted) {
      let v = this.visitors.get(peer.id);
      if (!v) {
        v = new RemoteVisitor(this.scene, this.T, {
          seed: peer.seed, name: peer.name, simple: true,
          tag: this.makeTag(peer.name, { dim: false }),
        });
        v.x = peer.x; v.y = peer.y; v.z = peer.z; v.yaw = peer.facing;
        v.lastX = peer.x; v.lastZ = peer.z;
        v.sit = clamp01(peer.sit);
        v.sitStyle = peer.sitStyle ? 1 : 0;
        this.visitors.set(peer.id, v);
      }
      if (!v.seenOnce) {
        v.seenOnce = true;
        // arriving on the very stone you stand on: step aside at once rather than
        // slide out of you over the next half second
        if (Math.hypot(peer.x - this.player.x, peer.z - this.player.z) < 0.6) {
          const ang = ((peer.seed || 0) % 8) / 8 * Math.PI * 2;
          v.offX = Math.cos(ang) * 0.85;
          v.offZ = Math.sin(ang) * 0.85;
        }
      }
      v.misses = 0;
      v.aim(peer);
      v.root.visible = true;
    }
    // the two local pilgrims step back while real visitors are here
    const wantPilgrims = this.peers.length === 0;
    if (wantPilgrims !== this.pilgrimsOn) {
      this.pilgrimsOn = wantPilgrims;
      for (const p of this.pilgrims) p.root.visible = wantPilgrims;
    }
  }

  /** Two quiet pilgrims, placed from the courtyard's own seat data. */
  addPilgrims(world) {
    const mat = world.stations && (world.stations.mat2 || world.stations.mat1);
    if (mat && mat.seat) {
      const seat = mat.seat;
      const p = new RemoteVisitor(this.scene, this.T, {
        seed: 5, name: 'Pilgrim', simple: true,
        tag: this.makeTag('Pilgrim', { dim: true }),
      });
      p.x = seat.x; p.z = seat.z; p.y = seat.y; p.yaw = seat.yaw || 0;
      p.lastX = p.x; p.lastZ = p.z;
      p.sit = 1; p.sitStyle = 1;
      p.anchor = { x: seat.x, z: seat.z, y: seat.y, facing: seat.yaw || 0, sit: 1, sitStyle: 1, walking: false, climb: false };
      p.root.visible = false;
      this.pilgrims.push(p);
    }
    const pool = world.stations && world.stations.pondbench;
    if (pool && pool.stand) {
      const look = pool.look || { x: pool.stand.x + 2, z: pool.stand.z };
      const yaw = Math.atan2(look.x - pool.stand.x, look.z - pool.stand.z);
      const y = world.heightAt(pool.stand.x, pool.stand.z, 0);
      const p = new RemoteVisitor(this.scene, this.T, {
        seed: 2, name: 'Pilgrim', simple: true,
        tag: this.makeTag('Pilgrim', { dim: true }),
      });
      p.x = pool.stand.x; p.z = pool.stand.z; p.y = y; p.yaw = yaw;
      p.lastX = p.x; p.lastZ = p.z;
      p.anchor = { x: p.x, z: p.z, y, facing: yaw, sit: 0, sitStyle: 0, walking: false, climb: false };
      p.standingSpot = true;
      p.root.visible = false;
      this.pilgrims.push(p);
    }
  }

  update(dt, camera, playerPos) {
    if (playerPos) { this.player.x = playerPos.x; this.player.y = playerPos.y; this.player.z = playerPos.z; }
    this.arriveStep += dt;
    for (const v of this.visitors.values()) {
      if (!v.root.visible) continue;
      if (camera) v.camDist = camera.position.distanceTo(v.root.position);
      // Two people opening the courtyard at the same moment arrive on the same
      // paving stone. Rather than stand one inside the other, the other visitor
      // is drawn a step to the side (never moved on the server, so walking away
      // immediately puts them back where they really are).
      const dx = v.x - this.player.x;
      const dz = v.z - this.player.z;
      const tooClose = Math.hypot(dx, dz) < 0.6;
      const ang = ((v.seed || 0) % 8) / 8 * Math.PI * 2;
      const wantX = tooClose ? Math.cos(ang) * 0.85 : 0;
      const wantZ = tooClose ? Math.sin(ang) * 0.85 : 0;
      const k = 1 - Math.exp(-10 * dt);
      v.offX = (v.offX || 0) + (wantX - (v.offX || 0)) * k;
      v.offZ = (v.offZ || 0) + (wantZ - (v.offZ || 0)) * k;
      v.update(dt);
    }
    for (const p of this.pilgrims) {
      if (!p.root.visible) continue;
      if (camera) p.camDist = camera.position.distanceTo(p.root.position);
      p.pilgrimT += dt;
      // the standing pilgrim bows toward the pool every so often
      if (p.standingSpot) {
        const cycle = p.pilgrimT % 26;
        if (!p.bowing && cycle > 19) {
          p.bowing = true;
          p.noteAct(ACT.namaste, Date.now());
        } else if (p.bowing && cycle < 1) {
          p.bowing = false;
        }
      }
      p.target = p.anchor;
      p.update(dt);
    }
  }

  countVisible() {
    let n = 0;
    for (const v of this.visitors.values()) if (v.root.visible) n += 1;
    return n;
  }
}
