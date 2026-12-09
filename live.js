/* ------------------------------------------------------------------ *
 *  Lamp Courtyard — sharing the courtyard
 *
 *  No sign-up, no nickname box, no chat. A visitor arrives with a quiet
 *  Indian name from the temple's own pool and is only ever seen walking,
 *  sitting, bowing or working one of the courtyard's small rituals.
 *  Presence lives in the same free Firebase Realtime Database that
 *  `작은 성당` (Little Chapel) already runs on the Spark plan ($0), under
 *  its own room, so the two apps never read each other's visitors and
 *  nothing has to be created or paid for.
 *
 *  Only what is needed while a visitor is here is written — name, look,
 *  place, heading, whether they are walking, sitting, climbing or in the
 *  middle of a gesture, and a greeting stamp. A closed tab is cleared by
 *  onDisconnect(), and a stale entry is ignored after a minute.
 * ------------------------------------------------------------------ */

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAGpy_dxNeLMh2tUDCT6-sxjhaz32r1hbQ',
  authDomain: 'little-chapel-live.firebaseapp.com',
  databaseURL: 'https://little-chapel-live-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'little-chapel-live',
  storageBucket: 'little-chapel-live.firebasestorage.app',
  messagingSenderId: '821099455414',
  appId: '1:821099455414:web:52ae39ebdab0827a4e9717',
};

// The chapel's security rules allow any visitor of `chapel/rooms/$room/u` to
// read the room and to write only their own node (name ≤ 24 characters).
// Lamp Courtyard is simply another room in that database.
export const ROOM = 'lamp-courtyard';
export const STALE_MS = 75000;

/* -------------------------------- gestures -------------------------------- */

// The small rituals, as short numbers on the wire. `remote.js` plays each one
// on the far character; the numbers must stay in step with it.
export const ACT = {
  none: 0, bell: 1, bellHall: 2, eave: 3, offer: 4, flowers: 5, incense: 6,
  lamp: 7, lampOut: 8, water: 9, diya: 10, wish: 11, wave: 12, namaste: 13,
};

const ACT_CODE = {
  bell: ACT.bell,
  bellHall: ACT.bellHall,
  eave: ACT.eave,
  altar: ACT.offer,
  offer: ACT.offer,
  flowers: ACT.flowers,
  incense: ACT.incense,
  incenseCourt: ACT.incense,
  lamp: ACT.lamp,
  lampOut: ACT.lampOut,
  water: ACT.water,
  diya: ACT.diya,
  wish: ACT.wish,
  ribbon: ACT.wish,
  wave: ACT.wave,
  namaste: ACT.namaste,
};

/* ------------------------------ identity ------------------------------- */

const ID_KEY = 'lamp-courtyard-visitor';

function randomId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  } catch (error) { /* fall through */ }
  return Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
}

function hashSeed(text) {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  return hash;
}

/** A visitor keeps their id (and so their look) for the life of the tab. */
export function visitorId() {
  try {
    const saved = sessionStorage.getItem(ID_KEY);
    if (saved) return saved;
  } catch (error) { /* private mode */ }
  const id = randomId();
  try { sessionStorage.setItem(ID_KEY, id); } catch (error) { /* private mode */ }
  return id;
}

/* -------------------------------- client ------------------------------- */

const clamp01 = (value) => Math.max(0, Math.min(1, Number(value) || 0));
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export class CourtyardLive {
  constructor({ name, onPeers, onGreet, onStatus, onCount } = {}) {
    this.id = visitorId();
    this.name = String(name || 'Visitor').slice(0, 24);
    this.seed = hashSeed(this.id) % 8;
    this.onPeers = onPeers || (() => {});
    this.onGreet = onGreet || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onCount = onCount || (() => {});
    this.peers = [];
    this.ready = false;
    this.connected = false;
    this.sig = '';
    this.lastSend = 0;
    this.lastGreet = 0;
    this.writing = false;
    this.seenGreet = new Map();
    this.actRef = null;
    this.actCode = 0;
    this.actStamp = 0;
    this.actSeq = 0;
    this.pose = {
      x: 0, y: 0, z: -13.35, facing: 0, walking: false, sit: 0, sitStyle: 0,
      climb: 0, started: 0,
    };
  }

  path() {
    return `chapel/rooms/${ROOM}/u`;
  }

  /** The SDK is loaded only once the courtyard is standing. */
  async start() {
    try {
      const [appMod, dbMod] = await Promise.all([
        import('./vendor/firebase/firebase-app.js'),
        import('./vendor/firebase/firebase-database.js'),
      ]);
      this.dbMod = dbMod;
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      this.db = dbMod.getDatabase(app);
      this.ready = true;
      dbMod.onValue(dbMod.ref(this.db, '.info/connected'), (snap) => {
        this.connected = snap.val() === true;
        if (this.connected) {
          this.arm();
          this.flush(true);
          this.onStatus('online');
        } else {
          this.onStatus('offline');
        }
      });
      this.listen();
      return true;
    } catch (error) {
      this.ready = false;
      this.onStatus('error');
      console.warn('[courtyard] the shared courtyard is unreachable — walking alone.', error);
      return false;
    }
  }

  /** If this tab vanishes without a word, the server clears its place. */
  arm() {
    if (!this.dbMod || !this.db) return;
    const { ref, onDisconnect } = this.dbMod;
    if (this.disconnectHook) {
      try { this.disconnectHook.cancel(); } catch (error) { /* already gone */ }
      this.disconnectHook = null;
    }
    const me = ref(this.db, `${this.path()}/${this.id}`);
    onDisconnect(me).remove().then((hook) => { this.disconnectHook = hook; }).catch(() => {});
  }

  listen() {
    if (!this.dbMod || !this.db) return;
    const { ref, onValue } = this.dbMod;
    if (this.offRoom) this.offRoom();
    this.offRoom = onValue(ref(this.db, this.path()), (snap) => this.handle(snap));
  }

  handle(snap) {
    const value = snap.val() || {};
    const now = Date.now();
    const peers = [];
    for (const [id, entry] of Object.entries(value)) {
      if (id === this.id || !entry || typeof entry !== 'object') continue;
      if (now - (Number(entry.t) || 0) > STALE_MS) {
        this.seenGreet.delete(id);
        continue;
      }
      const name = String(entry.n || 'Visitor').slice(0, 24);
      const greet = Number(entry.g) || 0;
      const known = this.seenGreet.get(id);
      if (known !== undefined && greet > known) this.onGreet({ id, name });
      this.seenGreet.set(id, greet);
      peers.push({
        id,
        name,
        seed: Number(entry.c) || 0,
        x: Number(entry.x) || 0,
        y: Number(entry.y) || 0,
        z: Number(entry.z) || 0,
        facing: Number(entry.f) || 0,
        walking: entry.w === 1,
        sit: clamp01(entry.s),
        sitStyle: Number(entry.k) || 0,
        climb: entry.cl === 1,
        act: Number(entry.a) || 0,
        actAt: Number(entry.at) || 0,
        started: entry.b === 1,
        seenAt: now,
      });
    }
    for (const id of [...this.seenGreet.keys()]) {
      if (!(id in value)) this.seenGreet.delete(id);
    }
    this.peers = peers;
    this.onPeers(peers);
    this.onCount(peers.filter((p) => p.started).length + 1);
  }

  /** Called every frame; only a handful of writes a second reach the network. */
  send(pose) {
    Object.assign(this.pose, pose);
    const act = pose.act || null;
    if (act && act !== this.actRef) {
      // a new gesture: stamp the moment it began so the far side can play it
      this.actRef = act;
      this.actCode = ACT_CODE[act.id] || 0;
      this.actStamp = Date.now() - Math.max(0, Number(act.t) || 0) * 1000;
      this.actSeq = (this.actSeq + 1) % 997;
    } else if (!act && this.actRef) {
      this.actRef = null;
      this.actCode = 0;
    }
    if (!this.ready) return;
    const p = this.pose;
    const sit = clamp01(p.sit);
    const sig = [
      Math.round(p.x * 20), Math.round(p.y * 20), Math.round(p.z * 20), Math.round((p.facing || 0) * 12),
      Math.round(sit * 8), p.sitStyle ? 1 : 0, p.walking ? 1 : 0, p.climb ? 1 : 0,
      p.started ? 1 : 0, this.actCode, this.actSeq,
    ].join('|');
    const now = performance.now();
    const changed = sig !== this.sig;
    if (!changed && now - this.lastSend < 20000) return;
    if (changed && now - this.lastSend < 130) return;
    this.sig = sig;
    this.lastSend = now;
    this.flush();
  }

  flush(force = false) {
    if (!this.ready || !this.dbMod || !this.db) return;
    if (!this.connected && !force) return;
    if (this.writing) {
      // a write is in flight: keep the newest pose and send it the moment that
      // one lands, so a slow link never leaves the far side with an old posture
      this.pending = true;
      return;
    }
    const p = this.pose;
    this.writing = true;
    this.dbMod.set(this.dbMod.ref(this.db, `${this.path()}/${this.id}`), {
      n: this.name,
      c: this.seed,
      x: round2(p.x),
      y: round2(p.y),
      z: round2(p.z),
      f: round2(p.facing),
      w: p.walking ? 1 : 0,
      s: round2(clamp01(p.sit)),
      k: p.sitStyle ? 1 : 0,
      cl: p.climb ? 1 : 0,
      a: this.actCode,
      at: Math.round(this.actStamp),
      b: p.started ? 1 : 0,
      g: this.lastGreetStamp || 0,
      t: Date.now(),
    }).catch(() => {}).then(() => {
      this.writing = false;
      if (this.pending) {
        this.pending = false;
        this.flush();
      }
    });
  }

  /** Palms together toward everyone here: one bow, heard and seen. */
  greet() {
    if (!this.ready || !this.dbMod || !this.db) return false;
    const now = performance.now();
    if (now - this.lastGreet < 5000) return false;
    this.lastGreet = now;
    this.lastGreetStamp = Date.now();
    this.dbMod.update(this.dbMod.ref(this.db, `${this.path()}/${this.id}`), { g: this.lastGreetStamp }).catch(() => {});
    return true;
  }

  count() {
    return this.peers.filter((p) => p.started).length + 1;
  }

  stop() {
    if (this.offRoom) { try { this.offRoom(); } catch (error) { /* gone */ } this.offRoom = null; }
    if (this.dbMod && this.db) {
      this.dbMod.remove(this.dbMod.ref(this.db, `${this.path()}/${this.id}`)).catch(() => {});
    }
  }
}
