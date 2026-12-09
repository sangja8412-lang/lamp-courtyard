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
 *  Only what is needed while a visitor is here is written — which name of
 *  the pool they are, their look, place, heading, whether they are walking,
 *  sitting, climbing or in the middle of a gesture, the lamp they set on the
 *  pool, and a greeting stamp. A closed tab is cleared by onDisconnect(),
 *  and a stale entry is ignored after a minute.
 *
 *  The name goes out as a NUMBER, the index of a name in the pool below, and
 *  never as a written string: the database's own rule still wants `n` to be
 *  a string of at most 24 characters, so it is sent empty, and the far side
 *  draws a name only if the index is one of the pool's. A modified client
 *  can therefore put whatever it likes in `n` and nobody will ever see it
 *  (App Store 1.2 — there is no free text in this app, and none is drawn).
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
// read the room and to write only their own node (name ≤ 24 characters, the
// coordinates numbers, deletion allowed). Lamp Courtyard is simply another room
// in that database.
export const ROOM = 'lamp-courtyard';
export const STALE_MS = 75000;

/* --------------------------------- names --------------------------------- */

// The temple's own pool of quiet names. The index is what travels; a visitor
// keeps one name for the life of the tab. Keep this list in step with nothing
// else — it is the only place a name is written in this app.
export const VISITOR_NAMES = [
  'Diya', 'Asha', 'Aarav', 'Lotus', 'Kiran', 'Maya', 'Rohan', 'Tara',
  'Nila', 'Arjun', 'Meera', 'Veda', 'Isha', 'Devi', 'Kavya', 'Neel',
  'Anaya', 'Surya', 'Lila', 'Priya', 'Ravi', 'Sita', 'Usha', 'Yash',
];

export const FALLBACK_NAME = 'Visitor';

/** The pool index for a name, or 0 for anything the pool does not hold. */
export function nameIndex(name) {
  const i = VISITOR_NAMES.indexOf(String(name || ''));
  return i >= 0 ? i : 0;
}

/** A pool name for an index, or null when the number is not one of ours. */
export function nameFromIndex(index) {
  const i = Math.round(Number(index));
  if (!Number.isFinite(i) || i < 0 || i >= VISITOR_NAMES.length) return null;
  return VISITOR_NAMES[i];
}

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

// The free plan's download allowance is shared with `작은 성당`, so a quiet
// courtyard has to stay quiet: four messages a second at most while someone is
// here, and one every two to four seconds while nobody is.
const SEND_MIN_MS = 260;      // 4 Hz ceiling
const SEND_IDLE_MS = 20000;   // nothing changed, someone here: a slow heartbeat
const SEND_ALONE_MS = 2000;   // nobody here: 2 s …
const SEND_ALONE_SPREAD = 2000; // … plus up to 2 s of the visitor's own offset
const EXCHANGE_WINDOW_MS = 5000;

export class CourtyardLive {
  constructor({ name, nameIndex: index, onPeers, onGreet, onExchange, onStatus, onCount } = {}) {
    this.id = visitorId();
    this.seed = hashSeed(this.id) % 8;
    this.index = Number.isInteger(index) ? index : nameIndex(name);
    this.name = nameFromIndex(this.index) || FALLBACK_NAME;
    this.onPeers = onPeers || (() => {});
    this.onGreet = onGreet || (() => {});
    this.onExchange = onExchange || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onCount = onCount || (() => {});
    this.peers = [];
    this.ready = false;
    this.connected = false;
    this.sig = '';
    this.lastSend = 0;
    this.aloneGap = SEND_ALONE_MS + (hashSeed(this.id) % SEND_ALONE_SPREAD);
    this.lastGreet = 0;
    this.lastGreetStamp = 0;
    this.lastExchange = 0;
    this.writing = false;
    this.seenGreet = new Map();
    this.exchanged = new Map();
    this.actRef = null;
    this.actCode = 0;
    this.actStamp = 0;
    this.actSeq = 0;
    this.pose = {
      x: 0, y: 0, z: -13.35, facing: 0, walking: false, sit: 0, sitStyle: 0,
      climb: 0, started: 0, lamp: null,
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
        this.exchanged.delete(id);
        continue;
      }
      // A name is drawn only from the pool: either the index every build from
      // b35 sends, or — for a tab still open on an older build — the name
      // itself, and only if it is one of the pool's own.
      const name = nameFromIndex(entry.i)
        || (VISITOR_NAMES.includes(String(entry.n || '')) ? String(entry.n) : null)
        || FALLBACK_NAME;
      const greet = Number(entry.g) || 0;
      const known = this.seenGreet.get(id);
      if (known !== undefined && greet > known) this.onGreet({ id, name });
      this.seenGreet.set(id, greet);
      const lamp = entry.l === 1 && Number.isFinite(Number(entry.lx)) && Number.isFinite(Number(entry.lz))
        ? { x: Number(entry.lx), z: Number(entry.lz), t: Number(entry.lt) || 0 }
        : null;
      peers.push({
        id,
        name,
        index: Number(entry.i) || 0,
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
        greet,
        lamp,
        started: entry.b === 1,
        seenAt: now,
      });
    }
    for (const id of [...this.seenGreet.keys()]) {
      if (!(id in value)) this.seenGreet.delete(id);
    }
    for (const id of [...this.exchanged.keys()]) {
      if (!(id in value)) this.exchanged.delete(id);
    }
    this.peers = peers;
    this.onPeers(peers);
    this.onCount(peers.filter((p) => p.started).length + 1);
    this.checkExchanges();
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
      p.lamp ? 1 : 0, p.lamp ? Math.round(p.lamp.x * 10) : 0, p.lamp ? Math.round(p.lamp.z * 10) : 0,
    ].join('|');
    const now = performance.now();
    const changed = sig !== this.sig;
    const gap = this.peers.length
      ? (changed ? SEND_MIN_MS : SEND_IDLE_MS)
      : this.aloneGap;
    if (now - this.lastSend < gap) return;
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
    const lamp = p.lamp;
    this.writing = true;
    this.dbMod.set(this.dbMod.ref(this.db, `${this.path()}/${this.id}`), {
      // the name is an index into the pool; `n` stays an empty string because
      // the database's rule asks for a string of at most 24 characters
      n: '',
      i: this.index,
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
      l: lamp ? 1 : 0,
      lx: lamp ? round2(lamp.x) : 0,
      lz: lamp ? round2(lamp.z) : 0,
      lt: lamp ? Math.round(Number(lamp.t) || 0) : 0,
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
    // the other visitor may already have greeted: if they did within the last
    // five seconds, the two of us have just exchanged a namaste
    this.checkExchanges();
    return true;
  }

  /** Two visitors who bow to each other inside five seconds have met. */
  checkExchanges() {
    if (!this.lastGreetStamp || !this.peers.length) return;
    const now = Date.now();
    if (now - this.lastGreetStamp > EXCHANGE_WINDOW_MS) return;
    if (this.lastExchange && now - this.lastExchange < 6000) return;
    for (const peer of this.peers) {
      if (!peer.greet) continue;
      if (Math.abs(peer.greet - this.lastGreetStamp) > EXCHANGE_WINDOW_MS) continue;
      if ((this.exchanged.get(peer.id) || 0) >= peer.greet) continue;
      this.exchanged.set(peer.id, peer.greet);
      this.lastExchange = now;
      this.onExchange({ id: peer.id, name: peer.name });
      return;
    }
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
