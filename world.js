import * as THREE from './three.module.js?v=b28';
import { repeat } from './textures.js?v=b28';

/* ------------------------------------------------------------------------- *
 *  Lamp Courtyard — the dusk world
 *  A Hindu-temple-inspired courtyard built from an original design: a pillared
 *  lamp hall, a bell-and-flower garden on the left, a lotus pool on the right,
 *  and a hill terrace behind the hall looking out over layered dusk ridges.
 *
 *  Coordinates: +z is north (toward the temple and the terrace), +x is east.
 *  Ground level is y = 0 except for the hall plinth (0.42) and the terrace.
 * ------------------------------------------------------------------------- */

// b28: the world reaches south into the meadow walk, which used to be a strip of
// grass you could see but not step onto
export const BOUNDS = { minX: -17.4, maxX: 17.4, minZ: -34.0, maxZ: 20.4 };

/* --------------------------- the roof terrace (b24) --------------------------- *
 * The hall roof is now a place you can walk: a paved deck laid flush with the
 * cornice (whose top face is at 4.45), a stone stair climbing its west flank
 * from the courtyard, and a carved balustrade round the rim. Because the world
 * is a height map, the deck is a second storey that overlaps the hall below, so
 * heights are resolved against the visitor's own feet (`heightAt(x, z, yRef)`) —
 * the roof only counts when she is already up there.
 */
export const ROOF = {
  // b25: the deck's top face is 5 cm above the cornice (4.45), so the two
  // upward faces can never share a depth and flicker (the blotchy warm patches
  // over the whole terrace in b24). The walking height follows the deck.
  minX: -6.7, maxX: 6.7, minZ: -0.80, maxZ: 11.00, y: 4.50,
  // the walkable rectangle: the cornice's top face, stopping short of the front
  // parapet band (its crown owns z -0.8 … 0.3) and of the rim balustrade
  runMinX: -6.72, runMaxX: 6.72, runMinZ: 0.30, runMaxZ: 10.55,
};
const STAIR_STEPS = 19;
const STAIR_RISE = ROOF.y / STAIR_STEPS;      // 0.234 m a riser
const STAIR_Z_BOT = -4.60;
// the low dais the two terrace cushions sit on (a standable step, so the sit
// transition and a visitor walking up to it agree on the height)
export const ROOF_DAIS = { minX: -1.52, maxX: 1.52, minZ: 0.36, maxZ: 1.12, y: ROOF.y + 0.45 };
const STAIR_Z_TOP = 2.00;
const STAIR_TREAD = (STAIR_Z_TOP - STAIR_Z_BOT) / STAIR_STEPS;  // 0.39 m a tread
export const STAIR = {
  minX: -8.10, maxX: -6.70, zBot: STAIR_Z_BOT, zTop: STAIR_Z_TOP,
  steps: STAIR_STEPS, rise: STAIR_RISE, tread: STAIR_TREAD,
  // where the flight's inner balustrade stops: above this the top steps open
  // straight onto the cornice and the deck, so the visitor can step off
  innerGuardZ: 1.30,
};

const rand = (() => {
  let s = 1234567;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
})();
const rnd = (a, b) => a + rand() * (b - a);

/* ------------------------------- primitives ------------------------------- */

function instanced(geometry, material, items, { cast = true, receive = true } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((it, i) => {
    dummy.position.set(it.x || 0, it.y || 0, it.z || 0);
    dummy.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    const s = it.s || 1;
    dummy.scale.set(
      it.sx != null ? it.sx : s,
      it.sy != null ? it.sy : s,
      it.sz != null ? it.sz : s,
    );
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

function lathe(profile, segments, material, { x = 0, y = 0, z = 0, shadow = true } = {}) {
  const geo = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), segments);
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

/* ----------------------------- carved reliefs ----------------------------- *
 *  b36 — the sandstone walls carry their ornament as pictures now. Each kind is
 *  drawn once into a 256² canvas in the same warm stone as the wall, raised
 *  with a shadow (and the same canvas is used as a bump map), so a niche reads
 *  as a carving at a fraction of the draw calls a mesh figure would cost.
 * ------------------------------------------------------------------------- */
function reliefCanvas(kind) {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d');

  // the slab the carving is cut from
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, '#dcb18a');
  grad.addColorStop(0.5, '#d0a178');
  grad.addColorStop(1, '#bf8d66');
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1100; i += 1) {
    const x = Math.random() * S;
    const y = Math.random() * S;
    g.fillStyle = Math.random() < 0.5
      ? `rgba(255,238,214,${0.03 + Math.random() * 0.05})`
      : `rgba(92,58,36,${0.03 + Math.random() * 0.06})`;
    g.fillRect(x, y, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }

  const RAISED = '#ecc9a4';
  const DEEP = '#a9774f';
  const cx = S / 2;

  // A raised shape is drawn twice: first nudged down-right in a dark stone, so
  // the slab reads as cut away around it, then in the lit stone on top.
  const raised = (draw, { dy = 3, color = RAISED, shadow = 'rgba(86,52,32,0.42)' } = {}) => {
    g.save();
    g.translate(dy * 0.8, dy);
    g.fillStyle = shadow;
    draw();
    g.restore();
    g.save();
    g.fillStyle = color;
    draw();
    g.restore();
  };
  const grooveRing = (r, w = 3) => {
    g.save();
    g.strokeStyle = DEEP;
    g.lineWidth = w;
    g.beginPath();
    g.arc(cx, S / 2, r, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  };

  if (kind === 'lotus') {
    grooveRing(104, 4);
    grooveRing(86, 2);
    for (let ring = 0; ring < 2; ring += 1) {
      const n = ring ? 8 : 6;
      for (let i = 0; i < n; i += 1) {
        const a = (i / n) * Math.PI * 2 + ring * 0.4;
        const rr = 44 + ring * 26;
        g.save();
        g.translate(cx + Math.cos(a) * rr, S / 2 + Math.sin(a) * rr);
        g.rotate(a + Math.PI / 2);
        raised(() => {
          g.beginPath();
          g.ellipse(0, 0, 15, 30, 0, 0, Math.PI * 2);
          g.fill();
        }, { dy: 2 });
        g.restore();
      }
    }
    raised(() => { g.beginPath(); g.arc(cx, S / 2, 28, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = DEEP;
    g.beginPath();
    g.arc(cx, S / 2, 13, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'diya') {
    // a standing clay lamp with a flame, on a lotus foot
    raised(() => {
      g.beginPath();
      g.ellipse(cx, 186, 54, 16, 0, 0, Math.PI * 2);
      g.fill();
    });
    raised(() => {
      g.beginPath();
      g.moveTo(cx - 54, 132);
      g.quadraticCurveTo(cx, 192, cx + 54, 132);
      g.quadraticCurveTo(cx + 30, 124, cx, 124);
      g.quadraticCurveTo(cx - 30, 124, cx - 54, 132);
      g.closePath();
      g.fill();
    });
    raised(() => {
      g.beginPath();
      g.moveTo(cx, 46);
      g.bezierCurveTo(cx + 30, 84, cx + 26, 112, cx, 120);
      g.bezierCurveTo(cx - 26, 112, cx - 30, 84, cx, 46);
      g.fill();
    }, { dy: 2, color: '#f7d7a2' });
    g.save();
    g.strokeStyle = DEEP;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(cx, 74);
    g.bezierCurveTo(cx + 12, 92, cx + 10, 108, cx, 112);
    g.stroke();
    g.restore();
  } else if (kind === 'mandala') {
    grooveRing(108, 4);
    grooveRing(84, 3);
    grooveRing(54, 2);
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 96 : 70;
      g.save();
      g.translate(cx + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
      g.rotate(a);
      raised(() => {
        g.beginPath();
        g.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2);
        g.fill();
      }, { dy: 2 });
      g.restore();
    }
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      g.save();
      g.translate(cx, S / 2);
      g.rotate(a);
      raised(() => {
        g.beginPath();
        g.rect(-3, -52, 6, 30);
        g.fill();
      }, { dy: 1 });
      g.restore();
    }
    raised(() => { g.beginPath(); g.arc(cx, S / 2, 22, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = DEEP;
    g.beginPath();
    g.arc(cx, S / 2, 9, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'meditator') {
    // a seated figure: lotus pedestal, crossed legs, joined palms, halo
    raised(() => {
      g.beginPath();
      g.ellipse(cx, 194, 70, 15, 0, 0, Math.PI * 2);
      g.fill();
    });
    raised(() => {
      g.beginPath();
      g.ellipse(cx, 164, 56, 24, 0, 0, Math.PI * 2);
      g.fill();
    });
    raised(() => {
      g.beginPath();
      g.moveTo(cx - 34, 156);
      g.quadraticCurveTo(cx - 30, 94, cx - 16, 88);
      g.quadraticCurveTo(cx, 82, cx + 16, 88);
      g.quadraticCurveTo(cx + 30, 94, cx + 34, 156);
      g.closePath();
      g.fill();
    });
    raised(() => { g.beginPath(); g.arc(cx, 64, 22, 0, Math.PI * 2); g.fill(); });
    g.save();
    g.strokeStyle = DEEP;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, 64, 36, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(255,226,170,0.65)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, 64, 37, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    g.save();
    g.strokeStyle = RAISED;
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, 102);
    g.lineTo(cx, 128);
    g.stroke();
    g.restore();
  } else if (kind === 'kalash') {
    raised(() => {
      g.beginPath();
      g.moveTo(cx, 198);
      g.bezierCurveTo(cx - 62, 192, cx - 66, 122, cx - 28, 110);
      g.bezierCurveTo(cx - 12, 106, cx + 12, 106, cx + 28, 110);
      g.bezierCurveTo(cx + 66, 122, cx + 62, 192, cx, 198);
      g.closePath();
      g.fill();
    });
    raised(() => {
      g.beginPath();
      g.ellipse(cx, 106, 30, 9, 0, 0, Math.PI * 2);
      g.fill();
    });
    for (let i = 0; i < 5; i += 1) {
      const a = -Math.PI / 2 + (i - 2) * 0.46;
      g.save();
      g.translate(cx, 104);
      g.rotate(a + Math.PI / 2);
      raised(() => {
        g.beginPath();
        g.ellipse(0, -26, 10, 30, 0, 0, Math.PI * 2);
        g.fill();
      }, { dy: 2 });
      g.restore();
    }
    raised(() => { g.beginPath(); g.arc(cx, 66, 20, 0, Math.PI * 2); g.fill(); });
  } else {
    // a shallow trefoil arch for the larger wall panels
    raised(() => {
      g.beginPath();
      g.moveTo(cx - 76, 208);
      g.lineTo(cx - 76, 122);
      g.quadraticCurveTo(cx - 76, 66, cx - 28, 54);
      g.quadraticCurveTo(cx, 48, cx + 28, 54);
      g.quadraticCurveTo(cx + 76, 66, cx + 76, 122);
      g.lineTo(cx + 76, 208);
      g.closePath();
      g.fill();
    }, { dy: 4 });
    g.fillStyle = 'rgba(120,80,52,0.55)';
    g.fillRect(cx - 58, 96, 116, 118);
  }

  // a darker edge, so the panel reads as a cut block of stone
  g.strokeStyle = 'rgba(80,48,28,0.5)';
  g.lineWidth = 6;
  g.strokeRect(3, 3, S - 6, S - 6);
  g.strokeStyle = 'rgba(255,236,208,0.18)';
  g.lineWidth = 2;
  g.strokeRect(9, 9, S - 18, S - 18);
  return c;
}


/** A slightly irregular rock: an icosahedron pushed around by noise. */
function rockGeometry(radius = 1, detail = 1, seed = 3) {
  const geo = new THREE.IcosahedronGeometry(radius, detail);
  const pos = geo.attributes.position;
  // Displace by a hash of the vertex position, not by vertex index: the
  // geometry is non-indexed, so per-vertex randomness would tear the surface
  // into shards. Same position ⇒ same offset keeps the rock closed.
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 3.1 + y * 2.3 + z * 4.7 + seed) * 0.5
      + Math.sin(x * 7.3 - y * 5.1 + z * 2.9 + seed * 1.7) * 0.5;
    const k = 1 + n * 0.16;
    pos.setXYZ(i, x * k, y * k * 0.82, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A soft foliage blob: a sphere nudged a little so the silhouette is not a ball. */
function blobGeometry(radius = 1, seed = 5, detail = 14) {
  const geo = new THREE.SphereGeometry(radius, detail, Math.max(8, Math.floor(detail * 0.7)));
  const pos = geo.attributes.position;
  let st = seed;
  const r = () => { st = (Math.imul(st, 1664525) + 1013904223) >>> 0; return st / 4294967296; };
  for (let i = 0; i < pos.count; i += 1) {
    const k = 0.93 + r() * 0.14;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k * 0.94, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A tileable ripple normal map drawn once and reused by the water shader. */
function rippleNormalCanvas() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  const waves = [
    [3, 1, 0.55], [1, 4, 0.35], [5, 3, 0.22], [2, 7, 0.14], [7, 5, 0.1],
  ];
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const u = (x / S) * Math.PI * 2;
      const v = (y / S) * Math.PI * 2;
      let dx = 0;
      let dy = 0;
      for (const [a, b, amp] of waves) {
        dx += Math.sin(u * a + v * b * 0.3 + a) * amp * a;
        dy += Math.cos(v * b - u * a * 0.2 + b) * amp * b;
      }
      const n = new THREE.Vector3(-dx * 0.045, -dy * 0.045, 1).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// A crescent moon, drawn rather than textured: the lit limb of a disc with a
// second disc taken out of it, the two arcs meeting on the disc's own edge.
// b27 cut it to a 0.2 r sliver inside a bloom that the same cut then punched
// through, so on a phone it read as a thin white ring rather than a moon — the
// b31 note that came with a screenshot said as much. b31 draws the crescent as
// one closed path (outer arc, then the cut disc's arc back), with a real
// thickness at its waist, a warm ivory face that goes a shade amber toward the
// horns, and a soft bloom that follows the shape instead of a disc round it.
function srcMoon(canvas, size) {
  const ctx = canvas.getContext('2d');
  const cx = size / 2, cy = size / 2;
  const R = size * 0.19;        // the moon's own disc; the rest of the canvas is
                                // its bloom, which needs room to fade out
  const d = R * 0.56;           // the cut disc's centre, off toward the dark limb
  const R2 = R * 0.92;          // and its radius — the waist of the crescent is
                                // about a third of the disc across
  // where the two circles cross: the horns
  const x = (d * d + R * R - R2 * R2) / (-2 * d);
  const y = Math.sqrt(Math.max(0, R * R - x * x));
  const a = Math.atan2(y, x);        // horn angle on the lit disc
  const b = Math.atan2(y, x + d);    // …and on the cut disc
  const crescent = () => {
    ctx.beginPath();
    ctx.arc(cx, cy, R, -a, a, false);        // round the lit limb
    ctx.arc(cx - d, cy, R2, b, -b, true);    // and back along the cut
    ctx.closePath();
  };
  ctx.clearRect(0, 0, size, size);
  // the face: brightest along the lit limb, going amber where the horns thin
  const face = ctx.createLinearGradient(cx + R * 0.8, cy - R * 0.3, cx + R * 0.1, cy + R * 0.4);
  face.addColorStop(0, 'rgba(255, 251, 238, 1)');
  face.addColorStop(0.55, 'rgba(255, 243, 216, 1)');
  face.addColorStop(1, 'rgba(246, 224, 184, 1)');
  // two passes of bloom, wide and faint then close and warm, then the face
  ctx.save();
  ctx.shadowColor = 'rgba(255, 219, 158, 0.55)';
  ctx.shadowBlur = R * 1.55;
  ctx.fillStyle = face;
  crescent();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = 'rgba(255, 234, 194, 0.85)';
  ctx.shadowBlur = R * 0.5;
  ctx.fillStyle = face;
  crescent();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = face;
  crescent();
  ctx.fill();
}

/* --------------------------------- world ---------------------------------- */

export function buildWorld(scene, T, renderer) {
  const world = {
    colliders: { circles: [], rects: [] },
    canopy: [],
    stations: {},
    lamps: [],
    glowSprites: [],
    updates: [],
    beforeRender: () => {},
  };

  // Colliders carry the height of the thing that blocks, so the camera can tell
  // a knee-high balustrade from a full wall. `top` is the absolute world height
  // the obstacle reaches; `base` is where it starts (a roof balustrade lives at
  // 4.45 … 5.45 and must not fence off the lane underneath). Nav walking reads
  // both against the visitor's feet, the camera reads both against its lens.
  // `cam: false` marks something the visitor is stopped by but the camera should
  // simply see over: a waist-high balustrade or a raking stair cheek. b25 let
  // every walkway collider drag the camera in, so standing beside the roof rail
  // or on the stair pulled the view into the back of her head.
  const circle = (x, z, r, top = 99, base = 0, opts) => world.colliders.circles.push({ x, z, r, top, base, ...opts });
  // b36: a rect written as `sx * a, sx * b` inverts on the negative side of the
  // axis (minX > maxX), and an inverted rect blocks nothing at all — the west
  // walk's low parapet was the one wall in the courtyard a visitor could walk
  // straight through. Normalising here means no call site can build a rect that
  // quietly stops working when its side flips; a genuinely empty rect (zero
  // width or depth) is still a line nobody can stand on, not an obstacle.
  const rect = (ax, bx, az, bz, top = 99, base = 0, opts) => world.colliders.rects.push({
    minX: Math.min(ax, bx), maxX: Math.max(ax, bx),
    minZ: Math.min(az, bz), maxZ: Math.max(az, bz),
    top, base, ...opts,
  });

  // A footprint for something that stands turned on the spot. The nav only knows
  // axis-aligned rects, so a bench turned a quarter turn must swap its sides —
  // the old hand-written rects around the courtyard benches were still the
  // upright 2.2 × 0.9 box, which left the bench's long sides open to walk through
  // and fenced off an empty metre beside it.
  const rectAt = (x, z, len, depth, rotY = 0, top = 99) => {
    const c = Math.abs(Math.cos(rotY));
    const s = Math.abs(Math.sin(rotY));
    const hx = (len * c + depth * s) / 2;
    const hz = (len * s + depth * c) / 2;
    rect(x - hx, x + hx, z - hz, z + hz, top);
  };

  // Solid masses that are only solid to the camera, collected as the world is
  // built (the shikhara's tapering tiers). They join CAM_ROOFS below.
  const CAM_BLOCKS = [];

  // A rock or a boulder is a rounded solid: one circle round its footprint is
  // enough, and its height lets the camera pass over the top of it. A rock that
  // already stands inside a wall, a bench or the pond tank is decoration there,
  // not a new obstacle — it keeps the footprint that is already fenced off.
  const rockCollider = (mesh, shrink = 0.94) => {
    mesh.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(mesh);
    const cx = (bb.min.x + bb.max.x) / 2;
    const cz = (bb.min.z + bb.max.z) / 2;
    const fenced = world.colliders.rects.some((r) => cx > r.minX && cx < r.maxX && cz > r.minZ && cz < r.maxZ)
      || world.colliders.circles.some((c) => (cx - c.x) ** 2 + (cz - c.z) ** 2 < c.r * c.r);
    if (fenced) return;
    const hx = (bb.max.x - bb.min.x) / 2;
    const hz = (bb.max.z - bb.min.z) / 2;
    circle(cx, cz, Math.max(0.34, (hx + hz) / 2 * shrink), bb.max.y);
  };

  // A tree crown is not a wall — it is soft, and the visitor may walk under it —
  // but the follow camera must never sit inside the leaves, so each crown also
  // leaves a volume behind for the camera to duck under.
  const crownVolume = (x, y, z, r, squash) => {
    world.canopy.push({ x, y, z, r: r * 1.03, ry: r * squash * 1.03 });
  };

  /* ------------------------------ materials ------------------------------- */

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const M = {
    stone: std({
      map: repeat(T.stone, 5, 2.4), bumpMap: repeat(T.stoneBump, 5, 2.4), bumpScale: 0.035,
      color: 0xffe6cd, roughness: 0.93,
    }),
    stoneWarm: std({
      map: repeat(T.stone, 4, 2), bumpMap: repeat(T.stoneBump, 4, 2), bumpScale: 0.03,
      color: 0xffdcbb, roughness: 0.9,
    }),
    carved: std({
      map: repeat(T.sandstone, 2.2, 2.2), color: 0xffe4c8, roughness: 0.82, metalness: 0.02,
    }),
    carvedDeep: std({ color: 0xb57a4f, roughness: 0.86 }),
    plasterWall: std({ map: repeat(T.plaster, 3, 2), color: 0xf0cda8, roughness: 0.92 }),
    marble: std({ map: repeat(T.marbleWhite, 2, 2), color: 0xfff6ea, roughness: 0.4 }),
    floor: std({ map: repeat(T.paving, 5, 5), color: 0xf6ddc0, roughness: 0.84 }),
    path: std({ map: repeat(T.paving, 2, 6), color: 0xf0d3b2, roughness: 0.88 }),
    grass: std({ map: repeat(T.grass, 150, 150), color: 0x92a878, roughness: 1 }),
    moss: std({ map: repeat(T.moss, 40, 40), color: 0x93a37b, roughness: 1 }),
    wood: std({ map: repeat(T.wood, 2, 1), color: 0xa8764f, roughness: 0.72 }),
    woodDark: std({ map: repeat(T.woodDark, 2, 1), color: 0x8c5f3d, roughness: 0.75 }),
    brass: std({ color: 0xd9a24f, roughness: 0.32, metalness: 0.75 }),
    bronze: std({ color: 0xa5763f, roughness: 0.38, metalness: 0.7 }),
    gold: std({ color: 0xf0c070, roughness: 0.28, metalness: 0.8, emissive: 0x422400, emissiveIntensity: 0.5 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.92 }),
    ember: new THREE.MeshBasicMaterial({ color: 0xffb055 }),
    leaf: std({ color: 0x2f5a44, roughness: 0.92 }),
    leafDark: std({ color: 0x24483a, roughness: 0.94 }),
    leafLight: std({ color: 0x4d7350, roughness: 0.9 }),
    waterDeep: std({ color: 0x14232c, roughness: 0.3, metalness: 0.4 }),
    petalPink: std({ color: 0xf2a7bb, roughness: 0.75 }),
    petalWhite: std({ color: 0xf3e9dd, roughness: 0.78 }),
    marigold: std({ color: 0xe4842a, roughness: 0.8 }),
    hibiscus: std({ color: 0xc23a3a, roughness: 0.8 }),
    hyacinth: std({ color: 0x7a5ba8, roughness: 0.8 }),
    rock: std({ map: repeat(T.rock, 2, 2), color: 0xb9a394, roughness: 1 }),
    terra: std({ color: 0xa9603f, roughness: 0.95 }),
  };

  // b36 — the carved pictures. One canvas per motif, used as both the colour of
  // a panel and its bump map, so a niche reads as sandstone carved in relief
  // without a single extra draw call per blossom.
  const reliefMat = {};
  const reliefMaterial = (kind) => {
    if (!reliefMat[kind]) {
      const canvas = reliefCanvas(kind);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      reliefMat[kind] = std({
        map: tex, bumpMap: tex, bumpScale: 0.07, color: 0xeccdac, roughness: 0.9, metalness: 0.01,
      });
    }
    return reliefMat[kind];
  };

  /* --------------------------------- sky ---------------------------------- */

  // Where the sun sits: low, a little west of north, so it looks down the valley
  // from the roof terrace and the hill terrace and sets behind the far peaks.
  const SUN_DIR = new THREE.Vector3(-0.36, 0.115, 0.93).normalize();
  const SUN_AZ = Math.atan2(SUN_DIR.x, SUN_DIR.z);

  const skyGeo = new THREE.SphereGeometry(420, 40, 26);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x0c0f2c) },
      uHigh: { value: new THREE.Color(0x33255c) },
      uMid: { value: new THREE.Color(0x7c4a78) },
      uHorizon: { value: new THREE.Color(0xf2a06a) },
      uRose: { value: new THREE.Color(0xff8f8a) },
      uHaze: { value: new THREE.Color(0xffd0a0) },
      uSunDir: { value: SUN_DIR },
      uSunColor: { value: new THREE.Color(0xffd6a0) },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 uZenith, uHigh, uMid, uHorizon, uRose, uHaze, uSunDir, uSunColor;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        // b26: five stops instead of three — a rose-gold belt on the horizon,
        // plum in the middle, and a deep indigo crown so the stars have somewhere
        // dark to sit.
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
        col = mix(col, uHigh, smoothstep(0.18, 0.60, h));
        col = mix(col, uZenith, smoothstep(0.52, 0.98, h));
        float belt = exp(-pow((h - 0.035) * 10.0, 2.0));
        col = mix(col, uRose, belt * 0.42);
        float low = exp(-pow((h - 0.004) * 26.0, 2.0));
        col = mix(col, uHaze, low * 0.35);
        float sun = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sun, 500.0) * 2.6;
        col += uSunColor * pow(sun, 16.0) * 0.26;
        col += vec3(1.0, 0.52, 0.30) * pow(sun, 3.0) * 0.05;
        // the colours above are authored in sRGB (and stored linear by THREE.Color):
        // encode once for the display so the sky keeps its painted look
        col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  // stars — a pale dust of them, brightest overhead and slowly breathing
  let starField = null;
  {
    const count = 900;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const a = rand() * Math.PI * 2;
      const el = Math.asin(0.10 + rand() * 0.90);
      const r = 380;
      pos[i * 3] = Math.cos(a) * Math.cos(el) * r;
      pos[i * 3 + 1] = Math.sin(el) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
      size[i] = 0.6 + Math.pow(rand(), 3) * 3.2;
      phase[i] = rand() * 6.283;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTex: { value: T.dust }, uOpacity: { value: 0.9 }, uTime: { value: 0 } },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        varying float vFade;
        varying float vTwinkle;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFade = smoothstep(0.02, 0.55, normalize(position).y);
          vTwinkle = 0.62 + 0.38 * sin(uTime * 0.9 + aPhase * 3.1) * sin(uTime * 0.37 + aPhase);
          gl_PointSize = aSize * 2.4;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex; uniform float uOpacity;
        varying float vFade;
        varying float vTwinkle;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.95, 0.90), c.a * vFade * uOpacity * vTwinkle);
        }`,
    });
    const stars = new THREE.Points(geo, mat);
    stars.frustumCulled = false;
    scene.add(stars);
    starField = mat;
  }

  // the crescent moon, high over the north-east, with a soft bloom round it
  {
    const W = 512;
    const c = document.createElement('canvas');
    c.width = W; c.height = W;
    srcMoon(c, W);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // b27: kept clear of the top-centre place badge — it sits about 25° up and a
    // little east of due north, where the roof terrace's own view (over the
    // railing to the valley) has open sky beside the badge.
    // b31: …and big enough to read as a moon from a phone: the disc is 2.0° of
    // sky (about 28 px of a 390-wide portrait frame, where b27's was 17) and the
    // bloom fades out inside the sprite.
    const dir = new THREE.Vector3(0.55, 0.34, 0.76).normalize();
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.97,
    }));
    moon.name = 'crescentMoon';
    moon.position.copy(dir).multiplyScalar(360);
    moon.scale.setScalar(34.0);
    scene.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.halo, color: 0xffe9c4, transparent: true, opacity: 0.15,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.position.copy(dir).multiplyScalar(363);
    halo.scale.setScalar(62);
    scene.add(halo);
  }

  // a band of thin dusk cloud low on the horizon, and a second, higher veil
  {
    const makeCloudBand = (opacity, warmAmount, height, radius, y) => {
      const W = 1024;
      const H = 256;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, W, H);
      for (let i = 0; i < 46; i += 1) {
        const yy = H * (0.24 + Math.pow(rand(), 1.6) * 0.66);
        const x = rand() * W;
        const w = 90 + rand() * 340;
        const h = 3 + rand() * 13;
        const g = ctx.createLinearGradient(0, yy - h, 0, yy + h);
        const warm = rand() < 0.55 + warmAmount;
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.5, warm ? 'rgba(255,178,140,0.22)' : 'rgba(132,102,164,0.18)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, yy, w / 2, h, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, height, 48, 1, true),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, opacity }),
      );
      band.position.y = y;
      scene.add(band);
    };
    makeCloudBand(0.62, 0.0, 96, 360, 40);
    makeCloudBand(0.3, -0.25, 170, 340, 104);
  }

  /* ------------------------------- far scenery ----------------------------- *
   * b26: the horizon was five smooth purple humps. It is now the sacred valley
   * the terrace was always meant to look out over: three ranges of jagged peaks
   * with snow on the far ones, bands of warm haze between them, a river with the
   * sunset on it, lamps along its banks, and gopurams standing on the far shore.
   * Everything out here is unlit MeshBasicMaterial with a handful of draw calls,
   * so the phone pays almost nothing for it.
   */

  scene.fog = new THREE.FogExp2(0x6f5870, 0.0125);

  // Every point light out here is drawn at a real size in metres, so it has to
  // know how many pixels a metre covers: `pointScale` is filled in each frame
  // from the canvas height and the camera's field of view.
  const pointScale = { value: 700 };

  const SUN_HORIZON = new THREE.Color(0xffc287);
  const ROSE = new THREE.Color(0xff9d8e);

  // One range of peaks: a ring of triangles with a jagged crest. Each summit is
  // a triangular shoulder, so the outline breaks like rock instead of rolling
  // like a hill; the crest catches the sunset on the side the sun is on, and the
  // highest ranges carry a little snow.
  //
  // b30 — aerial perspective. The ranges used to be one dark plum each, the
  // nearest almost black, so the near range carried the same weight as the
  // temple's own roof and the two silhouettes fought. Now each range is painted
  // on a ladder: a foot, a body and a crest of its own, and every range further
  // out starts higher up that ladder than the one before it — lighter, dustier
  // and warmer, until the fifth range is nearly the colour of the sunset it
  // stands in. The temple's warm roof is left as the darkest, crispest shape in
  // the frame.
  function sacredRidge({ radius, height, seed, peaks = 9, foot, body, crest, warm = 0.55, snow = 0, facet = 0, aerial = 0 }) {
    let s = seed >>> 0;
    const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const segs = 420;
    const summits = [];
    // Summits all the way round, unevenly spaced and unevenly tall: a range has
    // to be jagged wherever the eye happens to land on it, not one peak and a
    // mile of flat shoulder either side.
    let at = 0;
    for (let i = 0; i < peaks; i += 1) {
      at += (Math.PI * 2 / peaks) * (0.52 + r() * 0.96);
      const a = at % (Math.PI * 2);
      const h = 0.24 + Math.pow(r(), 1.2) * 0.62;
      summits.push({ a, w: 0.018 + r() * 0.030, h });
      // a lower shoulder beside every summit, so the range reads as folded rock
      // with saddles instead of a row of witch hats
      summits.push({ a: a + (0.03 + r() * 0.05) * (r() < 0.5 ? -1 : 1), w: 0.034 + r() * 0.045, h: h * (0.46 + r() * 0.26) });
    }
    // Concave flanks that meet in a sharp summit, with a broad shoulder under
    // each: that is what makes a range of rock rather than a row of dunes.
    // `ang` is the ring angle in radians (the summits are stored the same way —
    // the first pass mixed radians with a 0..1 parameter and every summit came
    // out 40 degrees wide, which is why the ranges looked like sheet metal).
    const profile = (ang) => {
      let m = 0;
      for (const p of summits) {
        let d = Math.abs(ang - p.a);
        if (d > Math.PI) d = Math.PI * 2 - d;
        const k = 1 - d / (p.w * Math.PI * 2);
        if (k <= 0) continue;
        const peak = p.h * Math.pow(k, 1.5);
        if (peak > m) m = peak;
        const shoulder = p.h * 0.40 * Math.pow(k, 0.95);
        if (shoulder > m) m = shoulder;
      }
      // a low, rolling base so no sky shows between the summits
      const soft = 0.16 + 0.06 * Math.sin(ang * 3 + seed)
        + 0.035 * Math.sin(ang * 7 + seed * 2);
      return Math.max(soft * 0.40, m + soft * 0.22);
    };
    const verts = [];
    const cols = [];
    // The ranges are silhouettes: the rock is darker than the sky at every
    // height, and only the very crown takes the sunset. (b26 first pass let the
    // warm mix run to nearly full sun colour, and the far range read as a pale
    // wall instead of a mountain.)
    const cFoot = new THREE.Color(foot);
    const cBody = new THREE.Color(body);
    const cCrest = new THREE.Color(crest);
    // b35 — aerial perspective, the other half of what u/plus2link described:
    // a range is not only darker near and paler far, it also loses its own colour
    // to the air in front of it. Each range is pushed a little way toward the
    // dusk haze it stands in and its saturation is brought down, so the fifth
    // range belongs to the sky instead of standing in front of it. The ladder of
    // value stays exactly as b30 laid it out.
    if (aerial > 0) {
      const haze = new THREE.Color(0xa17f8c);
      const air = new THREE.Color();
      for (const c of [cFoot, cBody, cCrest]) {
        air.setRGB(c.r, c.g, c.b);
        const luma = air.r * 0.3 + air.g * 0.59 + air.b * 0.11;
        c.lerp(air.setRGB(luma, luma, luma), aerial * 0.45);
        c.lerp(haze, aerial * 0.5);
      }
    }
    const cWarm = new THREE.Color(0xc08068);
    const cSnow = new THREE.Color(0xd9b8b0);
    const top = new THREE.Color();
    const bodyC = new THREE.Color();
    const footC = new THREE.Color();
    // the crest of the range at one angle — the crown takes the light, and only
    // on the side the sun is on
    const crestAt = (face, lift) => {
      // b30: the warm rim is capped — the far ranges were mixing most of the way
      // to the sunset colour and their crowns washed out to the same value as the
      // sky behind them, which lost the silhouette the range is made of
      top.copy(cCrest).lerp(cWarm, Math.min(0.55, warm * face * lift * lift * 1.15));
      if (snow > 0) top.lerp(cSnow, snow * Math.max(0, lift - 0.58) * 1.6);
      return top;
    };
    // b30: the range is not one flat cut-out. A flank that climbs toward the
    // sunset takes the light and the flank that falls away from it keeps the
    // shadow, so every summit is lit on one side and dark on the other, and the
    // range reads as folded rock. (A curtain of vertical triangles has no real
    // normal to light, so this is written into the vertex colours; the far ranges
    // lose the relief to the haze, which is what distance does to it anyway.)
    const shadeAt = (ang) => {
      const rise = profile(ang + 0.012) - profile(ang - 0.012);
      const sunSide = Math.sin(SUN_AZ - ang) >= 0 ? 1 : -1;
      const relief = Math.max(-1, Math.min(1, rise * 2.6)) * sunSide;
      const grain = 0.62 * Math.sin(ang * 26.7 + seed * 1.7) + 0.38 * Math.sin(ang * 59.3 - seed);
      return 1 + facet * (0.72 * relief + 0.28 * grain);
    };
    for (let i = 0; i < segs; i += 1) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const h0 = profile(a0) * height;
      const h1 = profile(a1) * height;
      const x0 = Math.sin(a0) * radius, z0 = Math.cos(a0) * radius;
      const x1 = Math.sin(a1) * radius, z1 = Math.cos(a1) * radius;
      const face0 = 0.5 + 0.5 * Math.cos(a0 - SUN_AZ);
      const face1 = 0.5 + 0.5 * Math.cos(a1 - SUN_AZ);
      const lift0 = Math.min(1, h0 / height);
      const lift1 = Math.min(1, h1 / height);
      const sh0 = shadeAt(a0);
      const sh1 = shadeAt(a1);
      // the body of the range stands at four tenths of its own height, so a low
      // shoulder and a tall summit each get their own gradient instead of the
      // whole range wearing one flat tone
      const m0 = -3 + (h0 + 3) * 0.42;
      const m1 = -3 + (h1 + 3) * 0.42;
      const f0 = footC.copy(cFoot).multiplyScalar(1 + (sh0 - 1) * 0.5);
      const b0 = bodyC.copy(cBody).multiplyScalar(sh0).lerp(cWarm, 0.06 * warm * face0);
      const fr = f0.r, fg = f0.g, fb = f0.b;
      const br = b0.r, bg = b0.g, bb = b0.b;
      // foot to body
      verts.push(x0, -3, z0, x1, -3, z1, x1, m1, z1);
      cols.push(fr, fg, fb, fr, fg, fb, br, bg, bb);
      verts.push(x0, -3, z0, x1, m1, z1, x0, m0, z0);
      cols.push(fr, fg, fb, br, bg, bb, br, bg, bb);
      // body to crest
      crestAt(face0, lift0);
      const c0r = top.r * sh0, c0g = top.g * sh0, c0b = top.b * sh0;
      verts.push(x0, m0, z0, x1, m1, z1, x1, h1, z1);
      cols.push(br, bg, bb, br, bg, bb, c0r, c0g, c0b);
      crestAt(face1, lift1);
      verts.push(x0, m0, z0, x1, h1, z1, x0, h0, z0);
      cols.push(br, bg, bb, top.r * sh1, top.g * sh1, top.b * sh1, c0r, c0g, c0b);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    mesh.renderOrder = -5;
    return mesh;
  }

  // The five ranges, nearest first, on one ladder of value and warmth: the foot
  // 0x3a3050 is the valley's own shadow and the fifth crest 0xa88da1 is almost
  // the sunset it stands in, so each range steps visibly back from the one in
  // front of it. They stand tall on purpose: a range 130 m off that only rises
  // 20 m reads as a stripe, while 45 m of rock against this vestibule of sky
  // reads as a mountain.
  scene.add(sacredRidge({
    radius: 96, height: 19, seed: 31, peaks: 12, warm: 0.30, facet: 0.18, aerial: 0.05,
    foot: 0x1e1929, body: 0x332a45, crest: 0x4d3f5f,
  }));
  scene.add(sacredRidge({
    radius: 130, height: 32, seed: 23, peaks: 13, warm: 0.40, facet: 0.12, aerial: 0.12,
    foot: 0x272034, body: 0x3f3452, crest: 0x5d4c70,
  }));
  scene.add(sacredRidge({
    radius: 178, height: 48, seed: 17, peaks: 14, warm: 0.48, snow: 0.12, facet: 0.07, aerial: 0.21,
    foot: 0x322745, body: 0x4d3f62, crest: 0x705e7f,
  }));
  scene.add(sacredRidge({
    radius: 236, height: 64, seed: 9, peaks: 15, warm: 0.56, snow: 0.22, facet: 0.04, aerial: 0.31,
    foot: 0x3f3053, body: 0x5c4a72, crest: 0x846f8c,
  }));
  scene.add(sacredRidge({
    radius: 306, height: 82, seed: 2, peaks: 16, warm: 0.62, snow: 0.30, facet: 0.02, aerial: 0.42,
    foot: 0x4e3b64, body: 0x6f5c80, crest: 0x9e8496,
  }));

  // Bands of warm haze caught between the ranges: a cylinder of soft light stood
  // just in front of each range, so the crest of the one behind rises out of it.
  function hazeBand(radius, bottom, height, color, opacity) {
    const H = 64;
    const c = document.createElement('canvas');
    c.width = 8; c.height = H;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.22)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, H);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, height, 40, 1, true),
      new THREE.MeshBasicMaterial({
        map: tex, color, transparent: true, opacity, depthWrite: false,
        side: THREE.BackSide, fog: false, blending: THREE.AdditiveBlending,
      }),
    );
    mesh.position.y = bottom + height / 2;
    mesh.renderOrder = -4;
    return mesh;
  }
  scene.add(hazeBand(88, 0.3, 8, 0xffb98a, 0.15));
  scene.add(hazeBand(126, 1.0, 12, 0xffa88a, 0.13));
  scene.add(hazeBand(176, 2.0, 17, 0xff9f96, 0.11));
  scene.add(hazeBand(236, 4.4, 23, 0xffb2a2, 0.09));
  scene.add(hazeBand(306, 8.0, 30, 0xffc0a6, 0.07));

  // the valley floor: the near bank, then the broad river, then the far bank
  const VALLEY_Y = 0.0;
  {
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(400, 22), new THREE.MeshBasicMaterial({ color: 0x2c2540, fog: true }));
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(0, VALLEY_Y + 0.01, 28);
    scene.add(bank);
    const farBank = new THREE.Mesh(new THREE.PlaneGeometry(400, 26), new THREE.MeshBasicMaterial({ color: 0x2f2744, fog: true }));
    farBank.rotation.x = -Math.PI / 2;
    farBank.position.set(0, VALLEY_Y + 0.01, 84);
    scene.add(farBank);
  }

  // ---- the sacred river: a wide band of water with the sunset broken on it ----
  let riverMat = null;
  const riverBank = (x) => 53.0 + Math.sin(x * 0.021) * 3.6 + Math.sin(x * 0.0074 + 1.2) * 5.0;
  {
    const segs = 64;
    const span = 180;
    const halfNear = 19.0;
    const halfFar = 19.0;
    const verts = [];
    const uvs = [];
    for (let i = 0; i < segs; i += 1) {
      const x0 = -span + (i / segs) * span * 2;
      const x1 = -span + ((i + 1) / segs) * span * 2;
      const c0 = riverBank(x0);
      const c1 = riverBank(x1);
      const w0 = halfNear + Math.sin(x0 * 0.018 + 0.7) * 1.5;
      const w1 = halfNear + Math.sin(x1 * 0.018 + 0.7) * 1.5;
      const d0 = halfFar + Math.sin(x0 * 0.013 + 2.1) * 2.2;
      const d1 = halfFar + Math.sin(x1 * 0.013 + 2.1) * 2.2;
      // near edge (z smaller) to far edge, as two triangles a quad
      verts.push(x0, VALLEY_Y + 0.06, c0 - w0, x1, VALLEY_Y + 0.06, c1 - w1, x1, VALLEY_Y + 0.06, c1 + d1);
      verts.push(x0, VALLEY_Y + 0.06, c0 - w0, x1, VALLEY_Y + 0.06, c1 + d1, x0, VALLEY_Y + 0.06, c0 + d0);
      uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    riverMat = new THREE.ShaderMaterial({
      fog: false,
      side: THREE.DoubleSide,   // the strip is wound along +x/+z; seen from above it
                                // would otherwise be culled and the river vanished
      uniforms: {
        uTime: { value: 0 },
        uSunAz: { value: SUN_AZ },
        uDeep: { value: new THREE.Color(0x6b4a68) },
        uSky: { value: new THREE.Color(0xf2a894) },
        uGlint: { value: new THREE.Color(0xffdda8) },
        uFog: { value: new THREE.Color(0x9c7488) },
      },
      vertexShader: /* glsl */`
        varying vec3 vWorld;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uSunAz;
        uniform vec3 uDeep, uSky, uGlint, uFog;
        varying vec3 vWorld;
        void main() {
          vec3 view = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 2.4);
          // the far water takes the whole of the sunset; the near water stays deep
          float far = smoothstep(44.0, 70.0, vWorld.z);
          vec3 col = mix(uDeep, uSky, 0.30 + 0.45 * fres + 0.30 * far);
          // the glitter lane that runs from the sun down to the near shore
          float az = atan(vWorld.x, max(vWorld.z, 0.001));
          float lane = exp(-pow((az - uSunAz) * 2.2, 2.0));
          // fine, slow chop: two crossing sine seas, sharpened into sparks
          float a = sin(vWorld.x * 0.75 + uTime * 0.55 + sin(vWorld.z * 1.7) * 1.2);
          float b = sin(vWorld.x * 1.93 - uTime * 0.42 + vWorld.z * 2.3);
          float chop = a * b + 0.55 * sin(vWorld.x * 4.1 + uTime * 0.9) * sin(vWorld.z * 5.3 - uTime * 0.6);
          float spark = smoothstep(0.62, 1.0, chop * 0.5 + 0.5);
          col += uGlint * lane * spark * (0.55 + 0.45 * far) * 1.9;
          // a broad warm wash where the sunset lies flat on the water, and a
          // faint sheen over the rest of it so the band always reads as water
          col += uGlint * lane * 0.22 * (0.4 + 0.6 * far);
          col += uGlint * 0.05 * (0.3 + 0.7 * far);
          // the haze that gathers over a river in the evening
          float mist = smoothstep(64.0, 70.0, vWorld.z) * (1.0 - smoothstep(72.0, 80.0, vWorld.z));
          col = mix(col, uFog, mist * 0.35);
          col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const river = new THREE.Mesh(geo, riverMat);
    river.frustumCulled = false;
    scene.add(river);
  }

  // ---- lamps along both banks, and a few floating out on the water ----
  {
    const N = 96;
    const pos = new Float32Array(N * 3);
    const seedA = new Float32Array(N);
    const scale = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      const x = -132 + rand() * 264;
      const floating = i % 7 === 0;
      const z = floating
        ? riverBank(x) + (rand() - 0.5) * 32
        : riverBank(x) + (i % 2 ? 1 : -1) * (19.5 + rand() * 3.6);
      pos[i * 3] = x;
      pos[i * 3 + 1] = 0.30 + rand() * 0.12;
      pos[i * 3 + 2] = z;
      seedA[i] = rand() * 6.283;
      scale[i] = 0.75 + rand() * 0.65;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: T.glow }, uTime: { value: 0 }, uScale: pointScale },
      vertexShader: /* glsl */`
        attribute float aSeed;
        attribute float aScale;
        uniform float uTime;
        uniform float uScale;
        varying float vGlow;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float flick = 0.72 + 0.28 * sin(uTime * 2.1 + aSeed * 5.0) * sin(uTime * 0.7 + aSeed);
          vGlow = flick;
          gl_PointSize = aScale * (0.55 * uScale * flick) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying float vGlow;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.80, 0.48), c.a * vGlow * 0.9);
        }`,
    });
    const lamps = new THREE.Points(geo, mat);
    lamps.frustumCulled = false;
    scene.add(lamps);
    world.updates.push((dt, t) => { mat.uniforms.uTime.value = t; });
  }

  // a long, low scarf of mist over the far shore
  {
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 16),
      new THREE.MeshBasicMaterial({ color: 0xd7a08c, transparent: true, opacity: 0.16, depthWrite: false, fog: false }),
    );
    mist.position.set(0, 5.4, 84);
    mist.renderOrder = 2;
    scene.add(mist);
  }

  // ---- gopurams on the far shore: tiered silhouettes with a lit crown ----
  function gopuram(x, z, height, tint) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: tint, fog: true });
    let y = 0;
    // a south-Indian temple tower is a broad, stepping pyramid, not a spire: a
    // wide plinth, seven shallow tiers that barely narrow, then a barrel crown
    // and a small gold pot. At this distance it is a silhouette, so the steps
    // are what has to read.
    let w = height * 0.62;
    const body = height * 0.60;
    const tiers = 7;
    for (let i = 0; i < tiers; i += 1) {
      const h = body / tiers;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.72), mat);
      tier.position.set(0, y + h / 2, 0);
      g.add(tier);
      // the ledge between tiers, a touch wider than the body: the stepping edge
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w * 1.10, h * 0.20, w * 0.80), mat);
      lip.position.set(0, y + h * 0.98, 0);
      g.add(lip);
      y += h;
      w *= 0.945;
    }
    // the crown: a rounded cap over the last tier, then the pot
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, height * 0.07, w * 0.78), mat);
    cap.position.set(0, y + height * 0.035, 0);
    g.add(cap);
    y += height * 0.07;
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.30, w * 0.52, height * 0.10, 12), mat);
    dome.position.set(0, y + height * 0.05, 0);
    g.add(dome);
    y += height * 0.10;
    const pot = new THREE.Mesh(new THREE.SphereGeometry(w * 0.14, 10, 8), mat);
    pot.position.set(0, y + w * 0.12, 0);
    g.add(pot);
    g.position.set(x, VALLEY_Y, z);
    g.rotation.y = (rand() - 0.5) * 0.35;
    scene.add(g);
    // the lamp that burns on top of it, and the halo it throws
    const lampY = VALLEY_Y + y + w * 0.26;
    const dot = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color: 0xffcf8a, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    dot.position.set(x, lampY, z);
    dot.scale.setScalar(height * 0.22);
    scene.add(dot);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.halo, color: 0xffc07a, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    halo.position.set(x, lampY + height * 0.02, z);
    halo.scale.setScalar(height * 0.9);
    scene.add(halo);
    return { halo };
  }
  const gopurams = [
    gopuram(-46, 88.0, 9.0, 0x33284e),
    gopuram(14, 94.0, 12.5, 0x2c2346),
    gopuram(48, 84.0, 7.5, 0x382c52),
    gopuram(-14, 110.0, 15.5, 0x3d3158),
  ];
  // a low line of lit walls and shrines along the far bank, so the shore reads
  // as a place people live rather than an empty strip of ground
  {
    const N = 26;
    const pos = new Float32Array(N * 3);
    const seedA = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      const x = -120 + rand() * 240;
      pos[i * 3] = x;
      pos[i * 3 + 1] = 0.4 + rand() * 0.9;
      pos[i * 3 + 2] = riverBank(x) + 17 + rand() * 16;
      seedA[i] = rand() * 6.28;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: T.dust }, uTime: { value: 0 }, uScale: pointScale },
      vertexShader: /* glsl */`
        attribute float aSeed; uniform float uTime; uniform float uScale; varying float vF;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vF = 0.55 + 0.45 * sin(uTime * 1.3 + aSeed * 4.0);
          gl_PointSize = (0.5 * uScale) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex; varying float vF;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.78, 0.50), c.a * vF * 0.75);
        }`,
    });
    const townLights = new THREE.Points(geo, mat);
    townLights.frustumCulled = false;
    scene.add(townLights);
    world.updates.push((dt, t) => { mat.uniforms.uTime.value = t; });
  }

  // fireflies over the grounds: warm grains that rise, wander and fade
  {
    const N = 150;
    const pos = new Float32Array(N * 3);
    const seedA = new Float32Array(N);
    const scale = new Float32Array(N);
    for (let i = 0; i < N; i += 1) {
      pos[i * 3] = (rand() - 0.5) * 44;
      pos[i * 3 + 1] = 0.4 + rand() * 6.2;
      pos[i * 3 + 2] = -18 + rand() * 46;
      seedA[i] = rand() * 6.283;
      scale[i] = 0.5 + rand() * 0.9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: T.glow }, uTime: { value: 0 }, uScale: pointScale },
      vertexShader: /* glsl */`
        attribute float aSeed;
        attribute float aScale;
        uniform float uTime;
        uniform float uScale;
        varying float vA;
        void main() {
          vec3 p = position;
          float ph = aSeed;
          p.x += sin(uTime * 0.23 + ph) * 1.8 + sin(uTime * 0.07 + ph * 3.0) * 2.4;
          p.z += cos(uTime * 0.19 + ph * 1.7) * 1.8 + cos(uTime * 0.05 + ph * 2.0) * 2.2;
          float rise = mod(uTime * 0.10 + ph * 0.37, 1.0);
          p.y += rise * 2.6;
          vA = sin(rise * 3.14159) * (0.55 + 0.45 * sin(uTime * 1.7 + ph * 6.0));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aScale * (0.22 * uScale) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying float vA;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.83, 0.52), c.a * clamp(vA, 0.0, 1.0) * 0.85);
        }`,
    });
    const motes = new THREE.Points(geo, mat);
    motes.frustumCulled = false;
    scene.add(motes);
    world.updates.push((dt, t) => { mat.uniforms.uTime.value = t; });
  }

  // sun glow low over the ridges
  {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.poolWarm, color: 0xffb070, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.position.copy(SUN_DIR).multiplyScalar(340);
    glow.scale.set(180, 140, 1);
    scene.add(glow);
  }

  // the far scene breathes: the stars turn over, the water runs, the crowns glow
  const farScene = { starField, riverMat, gopurams };
  world.updates.push((dt, t) => {
    if (farScene.starField) farScene.starField.uniforms.uTime.value = t;
    if (farScene.riverMat) farScene.riverMat.uniforms.uTime.value = t;
    farScene.gopurams.forEach((g, i) => {
      g.halo.material.opacity = 0.44 + 0.10 * Math.sin(t * 0.7 + i * 2.1);
    });
  });

  /* --------------------------------- land --------------------------------- */

  {
    const land = new THREE.Mesh(new THREE.CircleGeometry(200, 64), M.grass);
    land.rotation.x = -Math.PI / 2;
    land.position.y = -0.02;
    land.receiveShadow = true;
    scene.add(land);
  }

  // b28: the meadow lies south of the temple, and the sun sits low in the north:
  // the whole field is in the temple's shadow at this hour. A second skin of
  // grass over it, with a little of the afterglow in it, keeps the walk readable
  // as a lit evening meadow instead of a black yard behind the house.
  {
    const meadow = new THREE.Mesh(new THREE.PlaneGeometry(34.6, 16.4), std({
      map: repeat(T.grass, 34, 16), color: 0xa9bb87, roughness: 1,
      emissive: new THREE.Color(0x5d6a44), emissiveIntensity: 0.62,
    }));
    meadow.rotation.x = -Math.PI / 2;
    meadow.position.set(0, 0.004, -25.7);
    meadow.receiveShadow = true;
    scene.add(meadow);
  }

  /* ------------------------------- courtyard ------------------------------- */

  const courtyard = new THREE.Group();
  scene.add(courtyard);

  {
    // the paved forecourt: one warm sandstone slab field with a carved border
    const pav = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 17.6), M.floor);
    pav.rotation.x = -Math.PI / 2;
    pav.position.set(0, 0.012, -8.6);
    pav.receiveShadow = true;
    courtyard.add(pav);

    // border inlay lines
    const borderMat = std({ color: 0x8e6144, roughness: 0.8 });
    for (const [w, h, x, z] of [[17.6, 0.16, 0, -0.28], [17.6, 0.16, 0, -17.0], [0.16, 16.9, -8.8, -8.6], [0.16, 16.9, 8.8, -8.6]]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(w, h), borderMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(x, 0.02, z);
      courtyard.add(strip);
    }

    // rangoli medallion in the middle of the forecourt — rings of coloured stone
    const rangoli = new THREE.Group();
    const rings = [
      [2.35, 0.07, 0x9a7259], [2.08, 0.1, 0xe6cdb0], [1.72, 0.06, 0x8d5f4a],
      [1.44, 0.07, 0xd8b795], [1.05, 0.06, 0x9c7255],
    ];
    for (const [r, w, color] of rings) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 64), std({ color, roughness: 0.7 }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.018;
      rangoli.add(ring);
    }
    // eight lotus petals around the medallion
    const petalGeo = new THREE.CircleGeometry(0.46, 12);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const petal = new THREE.Mesh(petalGeo, std({ color: i % 2 ? 0xc9a887 : 0xa87a63, roughness: 0.8 }));
      petal.rotation.x = -Math.PI / 2;
      petal.rotation.z = -a;
      petal.position.set(Math.sin(a) * 2.9, 0.019, Math.cos(a) * 2.9);
      petal.scale.set(0.55, 1.25, 1);
      rangoli.add(petal);
    }
    rangoli.position.set(0, 0, -8.8);
    courtyard.add(rangoli);
  }

  // stone benches flanking the axis
  const benches = [];
  function bench(x, z, rotY) {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.16, 0.62), M.carved);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.receiveShadow = true;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.12), M.carved);
    back.position.set(0, 0.72, 0.26);
    back.rotation.x = -0.1;
    back.castShadow = true;
    g.add(back);
    for (const sx of [-0.78, 0.78]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.5), M.stoneWarm);
      leg.position.set(sx, 0.23, 0);
      leg.castShadow = true;
      g.add(leg);
    }
    // carved lotus on the backrest
    for (const sx of [-0.55, 0, 0.55]) {
      const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 14), M.carvedDeep);
      rosette.position.set(sx, 0.74, 0.19);
      g.add(rosette);
    }
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    courtyard.add(g);
    benches.push({ x, z, rotY });
    // seat slab 2.0 × 0.62 with the backrest standing 0.32 behind its middle
    rectAt(x, z, 2.0, 0.72, rotY, 1.0);
  }
  bench(-5.1, -10.6, -Math.PI / 2);
  bench(5.1, -10.6, Math.PI / 2);

  // rows of small lanterns framing the forecourt
  const lanterns = [];
  function lanternPost(x, z, height = 2.0, cluster = 1) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const baseP = lathe([[0.26, 0], [0.28, 0.08], [0.2, 0.16], [0.1, 0.2], [0.075, 0.24]], 10, M.carvedDeep);
    g.add(baseP);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, height, 8), M.stoneWarm);
    shaft.position.y = height / 2 + 0.2;
    shaft.castShadow = true;
    g.add(shaft);
    for (let i = 1; i <= 3; i += 1) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.014, 6, 12), M.carved);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22 + (height * i) / 4;
      g.add(ring);
    }
    // brass cap and hanging lamp box
    const cap = lathe([[0.19, 0], [0.22, 0.05], [0.13, 0.16], [0.03, 0.2]], 8, M.brass);
    cap.position.y = height + 0.2;
    g.add(cap);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.26), new THREE.MeshBasicMaterial({ color: 0xffc581, transparent: true, opacity: 0.92 }));
    glass.position.y = height + 0.02;
    g.add(glass);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb266, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = height + 0.02;
    halo.scale.setScalar(1.5);
    g.add(halo);
    courtyard.add(g);
    lanterns.push({ x, z, y: height + 0.02 });
    world.lamps.push({ x, y: height + 0.02, z, color: 0xffb266, size: 1.2 });
    circle(x, z, 0.24, height + 0.35);
    if (cluster > 1) { /* reserved */ }
    return g;
  }
  for (const z of [-4.2, -8.4, -12.6]) {
    // the west row starts further back: the roof stair stands where the first
    // post used to be, so the corner is marked by the flight itself
    if (z !== -4.2) lanternPost(-6.9, z);
    lanternPost(6.9, z);
  }

  /* ------------------------------- colonnade ------------------------------- */

  // Covered walks down both sides of the forecourt: rows of carved pillars under
  // a shallow stone roof, with small brass lamps hanging between them.
  {
    const COL_X = 8.5;
    const rows = [-16.0, -13.2, -10.4, -7.6, -4.8, -2.0];
    const bases = [];
    const shafts = [];
    const capitals = [];
    const brackets = [];
    const bands = [];
    for (const sx of [-1, 1]) {
      for (const z of rows) {
        const x = sx * COL_X;
        bases.push({ x, y: 0.12, z, sx: 1, sy: 1, sz: 1 });
        shafts.push({ x, y: 1.42, z });
        capitals.push({ x, y: 2.62, z });
        for (const [bx, bz] of [[0.26, 0], [-0.26, 0], [0, 0.26], [0, -0.26]]) {
          brackets.push({ x: x + bx, y: 2.86, z: z + bz, rz: bx * 0.2, rx: -bz * 0.2 });
        }
        bands.push({ x, y: 0.62, z, sx: 1.06, sy: 1, sz: 1.06 });
        bands.push({ x, y: 2.3, z, sx: 1.04, sy: 1, sz: 1.04 });
        circle(x, z, 0.42, 3.4);
      }
      // continuous lintel + roof
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 15.0), M.carved);
      beam.position.set(sx * COL_X, 3.06, -9.0);
      beam.castShadow = true;
      beam.receiveShadow = true;
      courtyard.add(beam);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.26, 15.8), M.carved);
      roof.position.set(sx * (COL_X + 0.75), 3.36, -9.0);
      roof.castShadow = true;
      roof.receiveShadow = true;
      courtyard.add(roof);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 15.8), M.carvedDeep);
      lip.position.set(sx * (COL_X - 0.55), 3.24, -9.0);
      courtyard.add(lip);
      // low parapet behind the walk, so the courtyard reads as a closed compound
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.05, 15.8), M.carved);
      wall.position.set(sx * (COL_X + 2.05), 0.52, -9.0);
      wall.castShadow = true;
      wall.receiveShadow = true;
      courtyard.add(wall);
      // b36: the parapet stands on the drawn wall's own footprint (x ± (COL_X +
      // 1.88 … 2.22)), so the body is stopped where the stone is and not 0.3 m
      // short of it. The rect is handed over un-ordered; `rect` sorts it.
      const wallX0 = sx * (COL_X + 1.88), wallX1 = sx * (COL_X + 2.22);
      rect(wallX0, wallX1, -17.0, -1.1, 1.1);
      for (let i = 0; i < 5; i += 1) {
        const z = -15.0 + i * 3.1;
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.42, 5), M.bronze);
        chain.position.set(sx * (COL_X - 0.02), 2.72, z);
        courtyard.add(chain);
        const shade = lathe([[0.02, 0], [0.1, 0.05], [0.16, 0.18], [0.1, 0.2]], 10, M.brass);
        shade.position.set(sx * (COL_X - 0.02), 2.4, z);
        courtyard.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcf94 }));
        bulb.position.set(sx * (COL_X - 0.02), 2.46, z);
        courtyard.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(sx * (COL_X - 0.02), 2.46, z);
        halo.scale.setScalar(1.05);
        courtyard.add(halo);
      }
    }
    courtyard.add(instanced(new THREE.BoxGeometry(0.74, 0.24, 0.74), M.carved, bases));
    courtyard.add(instanced(new THREE.BoxGeometry(0.46, 2.5, 0.46), M.carved, shafts));
    courtyard.add(instanced(new THREE.BoxGeometry(0.8, 0.16, 0.8), M.carved, capitals));
    courtyard.add(instanced(new THREE.BoxGeometry(0.2, 0.3, 0.2), M.carvedDeep, brackets));
    courtyard.add(instanced(new THREE.BoxGeometry(0.58, 0.08, 0.58), M.carved, bands));
  }

  // terracotta planters with small palms beside the temple steps
  {
    const leafMat = std({ color: 0x37624a, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      const x = sx * 4.6, z = -2.4;
      const pot = lathe([[0.5, 0], [0.58, 0.12], [0.52, 0.62], [0.6, 0.72], [0.58, 0.78]], 14, M.terra, { x, y: 0, z });
      pot.castShadow = true;
      courtyard.add(pot);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.5, 5), leafMat);
        frond.position.set(x + Math.cos(a) * 0.16, 1.35, z + Math.sin(a) * 0.16);
        frond.rotation.z = Math.cos(a) * 0.5;
        frond.rotation.x = Math.sin(a) * 0.5;
        frond.castShadow = true;
        courtyard.add(frond);
      }
      const crown = new THREE.Mesh(blobGeometry(0.42, 90 + sx), leafMat);
      crown.position.set(x, 1.0, z);
      crown.scale.y = 0.7;
      courtyard.add(crown);
      circle(x, z, 0.6, 1.1);
    }
    // a row of potted marigolds along the foot of the temple, either side of the
    // steps and standing on the plinth edge
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 5; i += 1) {
        const x = sx * (3.55 + i * 0.62);
        const z = -0.6;
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.28, 10), M.terra);
        pot.position.set(x, 0.56, z);
        pot.castShadow = true;
        courtyard.add(pot);
        const bloom = new THREE.Mesh(blobGeometry(0.19, 120 + i), std({ color: 0xef9a35, roughness: 0.7, emissive: 0x552000, emissiveIntensity: 0.35 }));
        bloom.position.set(x, 0.84, z);
        bloom.scale.y = 0.8;
        courtyard.add(bloom);
      }
    }
  }

  /* -------------------------------- temple -------------------------------- */

  const temple = new THREE.Group();
  scene.add(temple);
  const hall = { lamps: [], diyas: [], flameLights: [], mats: [], lampClusters: {}, niches: [] };
  // b28: the tower's tiers and its crown are read again by the height map (the
  // crown is a standing surface) and by the climb route, so they live out here
  const TIERS = [];
  let CAP = null;

  // The hall is the widest room on the grounds: 11.6 m across and 9.6 m deep on
  // the plinth. Six meditation mats, four lamp stands, two incense tables and two
  // offering tables all have their own floor space, with a clear central aisle
  // down the runner and room to walk around every mat.
  const P = 0.42;                        // plinth top
  const WALL_X = 6.0;                    // side-wall centre line
  const HALL_FRONT = 0.35;
  const HALL_BACK = 10.2;                // rear-wall centre line
  const HALF_IN = WALL_X - 0.21;         // interior half width (5.79)
  const INNER_BACK = HALL_BACK - 0.25;   // interior face of the rear wall
  const HALL_MID = (HALL_FRONT + HALL_BACK) / 2;
  const PLINTH_W = WALL_X * 2 + 1.8;     // 13.8
  const PLINTH_D = HALL_BACK + 2.0;      // 12.2   (front edge -1.1, back 11.1)
  const PLINTH_Z = -1.1 + PLINTH_D / 2;  // 5.0

  {
    // plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W, P, PLINTH_D), M.carved);
    plinth.position.set(0, P / 2, PLINTH_Z);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    temple.add(plinth);
    // plinth moulding
    const mouldTop = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W + 0.3, 0.09, PLINTH_D + 0.3), M.carved);
    mouldTop.position.set(0, P - 0.04, PLINTH_Z);
    temple.add(mouldTop);
    const mouldBase = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W + 0.3, 0.12, PLINTH_D + 0.3), M.carvedDeep);
    mouldBase.position.set(0, 0.06, PLINTH_Z);
    temple.add(mouldBase);

    // three front steps, each a carved slab
    for (let i = 0; i < 3; i += 1) {
      const w = 5.7 + i * 0.34;
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, 0.52), M.carved);
      step.position.set(0, 0.07 + i * 0.13, -2.28 + i * 0.42);
      step.castShadow = true;
      step.receiveShadow = true;
      temple.add(step);
    }
    // the plinth edge either side of the steps is a low carved wall
    for (const sx of [-1, 1]) {
      const w = PLINTH_W / 2 - 3.2;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 0.4), M.stoneWarm);
      edge.position.set(sx * (3.2 + w / 2), 0.15, -1.02);
      edge.castShadow = true;
      edge.receiveShadow = true;
      temple.add(edge);
      rect(sx > 0 ? 3.2 : -6.9, sx > 0 ? 6.9 : -3.2, -1.25, -0.85, 0.62);
    }

    // ---- side walls: carved inside and out ----
    const WALL_RELIEFS = ['lotus', 'diya', 'mandala', 'meditator', 'kalash'];
    const sills = [];
    const bosses = [];
    const arches = [];
    let nicheNo = 0;
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.9, HALL_BACK - HALL_FRONT), M.plasterWall);
      wall.position.set(sx * WALL_X, P + 1.45, HALL_MID);
      wall.castShadow = true;
      wall.receiveShadow = true;
      temple.add(wall);
      rect(sx * WALL_X - 0.24, sx * WALL_X + 0.24, HALL_FRONT, HALL_BACK, 4.4);
      // pilasters and carved niches on the outside face, facing the side walk
      // b36: eight niches a side, each with its own carved picture — a lotus
      // medallion, a standing diya, a mandala, a seated figure with a halo and
      // a kalash — cycling so no two neighbours match and the two walls differ.
      // A carved sill and a gold boss are shared instanced meshes (two draw
      // calls for the whole colonnade).
      for (let z = HALL_FRONT + 0.95; z < HALL_BACK - 0.4; z += 2.35) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.5), M.carved);
        pil.position.set(sx * (WALL_X + 0.28), P + 1.25, z);
        pil.castShadow = true;
        temple.add(pil);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.92), M.carved);
        panel.position.set(sx * (WALL_X + 0.24), P + 1.35, z + 1.05);
        temple.add(panel);
        const kind = WALL_RELIEFS[(nicheNo + (sx > 0 ? 2 : 0)) % WALL_RELIEFS.length];
        nicheNo += 1;
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 0.74), reliefMaterial(kind));
        inner.position.set(sx * (WALL_X + 0.28), P + 1.35, z + 1.05);
        temple.add(inner);
        // a carved sill under the panel, a brass boss over it and a small
        // kudu arch crowning the niche
        sills.push({ x: sx * (WALL_X + 0.3), y: P + 0.72, z: z + 1.05 });
        bosses.push({ x: sx * (WALL_X + 0.32), y: P + 2.02, z: z + 1.05 });
        arches.push({ x: sx * (WALL_X + 0.32), y: P + 1.99, z: z + 1.05, ry: sx > 0 ? -Math.PI / 2 : Math.PI / 2 });
      }
    }
    temple.add(instanced(new THREE.BoxGeometry(0.12, 0.07, 0.86), M.carved, sills, { cast: false }));
    temple.add(instanced(new THREE.SphereGeometry(0.055, 8, 6), M.gold, bosses, { cast: false }));
    temple.add(instanced(new THREE.TorusGeometry(0.46, 0.05, 6, 16, Math.PI), M.carved, arches, { cast: false }));

    // ---- front wall either side of the entry, with a stepped parapet ----
    for (const sx of [-1, 1]) {
      const fw = WALL_X - 3.05;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(fw, 2.9, 0.42), M.plasterWall);
      panel.position.set(sx * (3.05 + fw / 2), P + 1.45, HALL_FRONT);
      panel.castShadow = true;
      panel.receiveShadow = true;
      temple.add(panel);
      rect(sx > 0 ? 3.05 : -WALL_X - 0.24, sx > 0 ? WALL_X + 0.24 : -3.05, HALL_FRONT - 0.24, HALL_FRONT + 0.24, 4.4);
      // corner pier where the front meets the side wall
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.56, 3.05, 0.56), M.carved);
      pier.position.set(sx * (WALL_X - 0.12), P + 1.52, HALL_FRONT);
      pier.castShadow = true;
      temple.add(pier);
      // frieze band above the wall, carrying the parapet
      const frieze = new THREE.Mesh(new THREE.BoxGeometry(fw + 0.4, 0.62, 0.4), M.carved);
      frieze.position.set(sx * (3.05 + fw / 2), P + 3.2, HALL_FRONT - 0.02);
      temple.add(frieze);
    }
    // rear wall behind the sanctum
    const rear = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W - 1.0, 3.3, 0.5), M.plasterWall);
    rear.position.set(0, P + 1.65, HALL_BACK + 0.1);
    rear.castShadow = true;
    rear.receiveShadow = true;
    temple.add(rear);
    rect(-WALL_X - 0.4, WALL_X + 0.4, HALL_BACK - 0.2, HALL_BACK + 0.4, 4.6);

    // b36 — the rear wall faces the hill terrace, and from the bench it was a
    // wide blank of plaster. It now has a bottom and a top (a carved plinth and
    // a cornice with dentils), corner pilasters, and three niches of its own,
    // each with a relief picture and a brass lamp on a shelf beneath it — the
    // light the terrace looks back at. A vine has found the west corner.
    {
      const wallFace = HALL_BACK + 0.35;      // the plaster's outward face
      const backW = PLINTH_W - 1.0;

      const base = new THREE.Mesh(new THREE.BoxGeometry(backW + 0.4, 0.3, 0.2), M.carved);
      base.position.set(0, P + 0.15, wallFace - 0.06);
      base.receiveShadow = true;
      temple.add(base);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(backW + 0.4, 0.16, 0.24), M.carved);
      cornice.position.set(0, P + 2.78, wallFace - 0.06);
      cornice.castShadow = true;
      cornice.receiveShadow = true;
      temple.add(cornice);

      // dentils under the cornice
      const dentils = [];
      for (let x = -5.9; x <= 5.91; x += 0.46) dentils.push({ x, y: P + 2.64, z: wallFace + 0.02 });
      temple.add(instanced(new THREE.BoxGeometry(0.14, 0.14, 0.12), M.carvedDeep, dentils, { cast: false }));

      // corner pilasters
      const piers = [];
      const pierCaps = [];
      for (const sx of [-1, 1]) {
        piers.push({ x: sx * (backW / 2 - 0.05), y: P + 1.4, z: wallFace - 0.02 });
        pierCaps.push({ x: sx * (backW / 2 - 0.05), y: P + 2.62, z: wallFace - 0.02 });
      }
      temple.add(instanced(new THREE.BoxGeometry(0.3, 2.5, 0.16), M.carved, piers));
      temple.add(instanced(new THREE.BoxGeometry(0.42, 0.12, 0.2), M.carvedDeep, pierCaps));

      // three niches: a carved frame, a relief panel, a shelf and its lamp
      const NICHE_Y = P + 1.72;
      const frames = [];
      const shelves = [];
      const lamps = [];
      const flames = [];
      const lintels = [];
      const kinds = ['lotus', 'meditator', 'diya'];
      [-3.9, 0, 3.9].forEach((nx, i) => {
        frames.push({ x: nx, y: NICHE_Y, z: wallFace + 0.05 });
        lintels.push({ x: nx, y: NICHE_Y + 0.71, z: wallFace + 0.03 });
        const inner = new THREE.Mesh(new THREE.BoxGeometry(1.46, 1.14, 0.05), reliefMaterial(kinds[i]));
        inner.position.set(nx, NICHE_Y, wallFace + 0.09);
        temple.add(inner);
        shelves.push({ x: nx, y: NICHE_Y - 0.68, z: wallFace + 0.12 });
        lamps.push({ x: nx, y: NICHE_Y - 0.58, z: wallFace + 0.14 });
        flames.push({ x: nx, y: NICHE_Y - 0.4, z: wallFace + 0.14 });
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({
          map: T.glow, color: 0xffb066, transparent: true, opacity: 0.55,
          blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        halo.position.set(nx, NICHE_Y - 0.36, wallFace + 0.2);
        halo.scale.setScalar(0.85);
        temple.add(halo);
        world.lamps.push({ x: nx, y: NICHE_Y - 0.36, z: wallFace + 0.2, color: 0xffb266, size: 0.8 });
      });
      temple.add(instanced(new THREE.BoxGeometry(1.66, 1.34, 0.1), M.carved, frames));
      temple.add(instanced(new THREE.BoxGeometry(1.86, 0.09, 0.16), M.carvedDeep, lintels, { cast: false }));
      temple.add(instanced(new THREE.BoxGeometry(0.92, 0.07, 0.3), M.carved, shelves, { cast: false }));
      temple.add(instanced(new THREE.CylinderGeometry(0.11, 0.16, 0.12, 12), M.terra, lamps, { cast: false }));
      temple.add(instanced(new THREE.ConeGeometry(0.05, 0.14, 7), M.flame, flames, { cast: false }));

      // a vine on the west corner: a stem and a scatter of leaves
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 2.3, 6), M.leafDark);
      stem.position.set(-backW / 2 + 0.24, P + 1.5, wallFace + 0.04);
      stem.rotation.z = 0.06;
      temple.add(stem);
      const leaves = [];
      for (let i = 0; i < 26; i += 1) {
        const t = i / 26;
        leaves.push({
          x: -backW / 2 + 0.24 + Math.sin(t * 7.2) * 0.26 + (Math.random() - 0.5) * 0.18,
          y: P + 0.5 + t * 2.2,
          z: wallFace + 0.06 + Math.sin(t * 5.1) * 0.03,
          s: 0.5 + Math.random() * 0.5,
          ry: Math.random() * 6.28,
          rz: (Math.random() - 0.5) * 1.2,
        });
      }
      temple.add(instanced(blobGeometry(0.085, 77), M.leafLight, leaves, { cast: false }));
    }

    // ---- front facade: two heavy pillars, a carved lintel, a stepped parapet ----
    for (const sx of [-1, 1]) {
      const x = sx * 2.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.34, 0.82), M.carved);
      base.position.set(x, P + 0.17, 0.05);
      base.castShadow = true;
      temple.add(base);
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.9, 0.56), M.carved);
      shaft.position.set(x, P + 1.78, 0.05);
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      temple.add(shaft);
      // fluting and bands
      for (let k = 0; k < 5; k += 1) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.09, 0.64), M.carved);
        band.position.set(x, P + 0.5 + k * 0.62, 0.05);
        temple.add(band);
      }
      // bracket capital
      for (const [bx, bz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.22), M.carved);
        bracket.position.set(x + bx, P + 3.34, 0.05 + bz);
        bracket.rotation.z = bx * 0.18;
        bracket.rotation.x = -bz * 0.18;
        temple.add(bracket);
      }
      const abacus = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.95), M.carved);
      abacus.position.set(x, P + 3.55, 0.05);
      temple.add(abacus);
      circle(x, 0.05, 0.62, 4.2);
    }
    // lintel over the entry
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.62, 0.8), M.carved);
    lintel.position.set(0, P + 3.92, 0.05);
    lintel.castShadow = true;
    temple.add(lintel);
    // carved dentils under the lintel
    {
      const items = [];
      for (let x = -2.9; x <= 2.9; x += 0.28) items.push({ x, y: P + 3.56, z: -0.3, sx: 1, sy: 1, sz: 1 });
      temple.add(instanced(new THREE.BoxGeometry(0.16, 0.16, 0.16), M.carvedDeep, items));
    }
    // stepped parapet across the whole front (a small vimana face)
    for (let i = 0; i < 3; i += 1) {
      const w = PLINTH_W - 1.4 - i * 1.5;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 0.56), i % 2 ? M.stoneWarm : M.carved);
      tier.position.set(0, P + 4.18 + i * 0.3, 0.02);
      tier.castShadow = true;
      temple.add(tier);
    }
    // a row of small kudu niches along the parapet, each with a gold boss
    {
      const boxes = [];
      const bosses = [];
      for (let x = -3.6; x <= 3.61; x += 1.2) {
        boxes.push({ x, y: P + 4.62, z: -0.26, sx: 1, sy: 1, sz: 1 });
        bosses.push({ x, y: P + 4.62, z: -0.34, sx: 1, sy: 1, sz: 1 });
      }
      temple.add(instanced(new THREE.BoxGeometry(0.72, 0.52, 0.1), M.carvedDeep, boxes, { cast: false }));
      temple.add(instanced(new THREE.SphereGeometry(0.075, 8, 6), M.gold, bosses, { cast: false }));
    }
    // a small medallion at the centre of the parapet
    {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18), M.carvedDeep);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, P + 5.28, -0.26);
      temple.add(disc);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), M.gold);
      boss.position.set(0, P + 5.28, -0.34);
      temple.add(boss);
    }
    // garland swag across the entrance lintel
    {
      const swag = [];
      for (let i = 0; i < 16; i += 1) {
        const t = i / 21;
        swag.push({ x: -3.0 + t * 6.0, y: P + 3.62 - Math.sin(t * Math.PI) * 0.22, z: -0.45, s: 0.85 });
      }
      temple.add(instanced(new THREE.SphereGeometry(0.08, 6, 5), M.marigold, swag, { cast: false }));
    }
    // pilasters framing the wall either side of the doorway
    for (const px of [-5.4, -3.3, 3.3, 5.4]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.6, 0.2), M.carved);
      pil.position.set(px, P + 1.95, -0.32);
      pil.castShadow = true;
      temple.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.26), M.carvedDeep);
      cap.position.set(px, P + 3.3, -0.32);
      temple.add(cap);
    }

    // three shallow niches on the front wall above the entrance
    for (const nx of [-4.4, 0, 4.4]) {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.12), M.carved);
      recess.position.set(nx, P + 4.62, -0.28);
      temple.add(recess);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.8, 0.08), std({ color: 0xa9755a, roughness: 0.85 }));
      inner.position.set(nx, P + 4.62, -0.34);
      temple.add(inner);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 0.14), M.brass);
      frame.position.set(nx, P + 5.15, -0.24);
      temple.add(frame);

      // A carved figure for each niche. The old one was a cylinder and a ball,
      // which read as a chess pawn from the courtyard: this one has the parts a
      // temple image actually has — a double lotus pedestal, crossed legs, a
      // body with shoulders and arms joined at the chest, a face, a crown and a
      // gold halo behind the head. The group faces -z, out into the courtyard.
      const statue = new THREE.Group();
      {
        // double lotus pedestal
        statue.add(lathe([[0.19, 0], [0.2, 0.016], [0.165, 0.04], [0.14, 0.065], [0.152, 0.086], [0.142, 0.1]], 16, M.carved));
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 5), M.carvedDeep);
          petal.scale.set(0.85, 0.55, 1.35);
          petal.position.set(Math.cos(a) * 0.145, 0.05, Math.sin(a) * 0.145);
          petal.rotation.y = -a;
          statue.add(petal);
        }
        // the folded lap and the two knees of the cross-legged seat
        const lap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 9), M.marble);
        lap.scale.set(1.3, 0.52, 0.92);
        lap.position.y = 0.155;
        lap.castShadow = true;
        statue.add(lap);
        for (const sx of [-1, 1]) {
          const knee = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), M.marble);
          knee.scale.set(1.2, 0.72, 1.0);
          knee.position.set(sx * 0.14, 0.17, -0.05);
          knee.castShadow = true;
          statue.add(knee);
          // a foot tucked across, so the legs read as folded and not as a block
          const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.025, 0.1, 4, 8), M.marble);
          foot.position.set(sx * 0.045, 0.155, -0.122);
          foot.rotation.set(0, 0, Math.PI / 2 - sx * 0.28);
          statue.add(foot);
        }
        // body: waist, chest and the fall of the shoulders
        statue.add(lathe([[0.1, 0.185], [0.114, 0.248], [0.12, 0.305], [0.112, 0.355], [0.088, 0.392], [0.048, 0.412]], 14, M.marble));
        // the necklace and the sash across the chest
        const necklace = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 16), M.gold);
        necklace.position.set(0, 0.392, -0.032);
        necklace.rotation.x = 1.25;
        statue.add(necklace);
        const sash = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.009, 6, 18), M.gold);
        sash.position.set(0, 0.3, 0);
        sash.rotation.set(Math.PI / 2, 0, 0.5);
        sash.scale.set(1.0, 1.0, 0.75);
        statue.add(sash);
        // shoulders and arms meeting in a namaste at the chest
        for (const sx of [-1, 1]) {
          const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.027, 0.055, 4, 8), M.marble);
          upper.position.set(sx * 0.088, 0.325, -0.04);
          upper.rotation.set(0.32, 0, sx * 0.42);
          upper.castShadow = true;
          statue.add(upper);
          const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.05, 4, 8), M.marble);
          fore.position.set(sx * 0.043, 0.312, -0.082);
          fore.rotation.set(0.08, 0, sx * -0.5);
          statue.add(fore);
          // armband at the elbow
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 5, 10), M.gold);
          band.position.set(sx * 0.072, 0.293, -0.058);
          band.rotation.set(0.35, 0, sx * 0.3);
          statue.add(band);
        }
        // the joined palms
        const palms = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.062, 0.022), M.marble);
        palms.position.set(0, 0.312, -0.102);
        palms.rotation.x = 0.12;
        statue.add(palms);
        // neck and head
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.04, 10), M.carved);
        neck.position.y = 0.432;
        statue.add(neck);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 16, 12), M.carved);
        head.scale.set(0.94, 1.02, 0.92);
        head.position.set(0, 0.515, -0.014);
        head.castShadow = true;
        statue.add(head);
        // a face at this size: two eyes, brows, a nose and a small smile
        for (const sx of [-1, 1]) {
          const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 5), M.carvedDeep);
          eye.position.set(sx * 0.03, 0.524, -0.078);
          eye.scale.set(1, 0.8, 0.7);
          statue.add(eye);
          const brow = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.007, 0.008), M.carvedDeep);
          brow.position.set(sx * 0.03, 0.548, -0.077);
          brow.rotation.z = sx * -0.16;
          statue.add(brow);
          // long earrings hanging from the ear lobes
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 7, 6), M.gold);
          ear.position.set(sx * 0.082, 0.487, -0.014);
          ear.scale.set(0.75, 1.35, 0.75);
          statue.add(ear);
        }
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 6), M.carved);
        nose.position.set(0, 0.508, -0.084);
        nose.rotation.x = Math.PI;
        statue.add(nose);
        const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0045, 4, 10, Math.PI), M.carvedDeep);
        mouth.position.set(0, 0.478, -0.078);
        mouth.rotation.set(0, 0, Math.PI);
        statue.add(mouth);
        // the mukuta: a band, a tapering crown and a finial
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.074, 0.014, 14), M.gold);
        band.position.y = 0.572;
        statue.add(band);
        const crown = lathe([[0.062, 0], [0.058, 0.016], [0.05, 0.04], [0.036, 0.062], [0.014, 0.082]], 12, M.gold, { y: 0.58 });
        crown.scale.z = 0.9;
        statue.add(crown);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), M.gold);
        finial.position.y = 0.668;
        statue.add(finial);
        // the halo (prabhavali) standing behind the head, ringed with small rays
        const halo = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.013, 6, 24), M.gold);
        halo.position.set(0, 0.545, 0.085);
        statue.add(halo);
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2;
          const ray = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 4), M.gold);
          ray.position.set(Math.cos(a) * 0.168, 0.545 + Math.sin(a) * 0.168, 0.085);
          ray.rotation.z = a - Math.PI / 2;
          statue.add(ray);
        }
        statue.scale.setScalar(0.9);
      }
      statue.position.set(nx, P + 4.2, -0.47);
      temple.add(statue);
      // a small lamp beside the figure, so the facade shows three warm windows
      const lx = nx + 0.46;
      const dish = lathe([[0.1, 0], [0.11, 0.03], [0.05, 0.07]], 10, M.brass, { x: lx, y: P + 4.16, z: -0.36 });
      temple.add(dish);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6), new THREE.MeshBasicMaterial({ color: 0xffcf8a }));
      flame.position.set(lx, P + 4.27, -0.36);
      temple.add(flame);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb266, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.set(lx, P + 4.29, -0.42);
      glow.scale.setScalar(0.85);
      temple.add(glow);
    }

    // two brass sconces at the entrance, and one soft light that grazes the
    // facade so the front wall is not a black slab at dusk
    for (const sx of [-1, 1]) {
      const x = sx * 2.5;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.22), M.brass);
      arm.position.set(x, P + 2.62, -0.3);
      temple.add(arm);
      const cup = lathe([[0.11, 0], [0.12, 0.04], [0.07, 0.1], [0.04, 0.14]], 12, M.brass, { x, y: P + 2.6, z: -0.38 });
      temple.add(cup);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 6), new THREE.MeshBasicMaterial({ color: 0xffcf8a }));
      flame.position.set(x, P + 2.78, -0.38);
      temple.add(flame);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb266, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.position.set(x, P + 2.78, -0.44);
      glow.scale.setScalar(1.2);
      temple.add(glow);
      // a hanging brass lamp on the front wall panel, lighting the facade
      const hx = sx * 4.55;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), M.bronze);
      chain.position.set(hx, P + 2.72, -0.3);
      temple.add(chain);
      const shade = lathe([[0.02, 0], [0.05, 0.06], [0.18, 0.22], [0.23, 0.36], [0.18, 0.38]], 12, M.brass);
      shade.position.set(hx, P + 2.28, -0.3);
      temple.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
      bulb.position.set(hx, P + 2.33, -0.3);
      temple.add(bulb);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(hx, P + 2.33, -0.42);
      halo.scale.setScalar(1.5);
      temple.add(halo);
      // a marigold swag under it
      const beads = [];
      for (let i = 0; i <= 14; i += 1) {
        const t = i / 14;
        beads.push({
          x: sx * (6.0 - t * 2.9),
          y: P + 2.05 - Math.sin(t * Math.PI) * 0.26,
          z: -0.16,
          s: 0.8 + (i % 3) * 0.12,
        });
      }
      temple.add(instanced(new THREE.SphereGeometry(0.075, 6, 5), M.marigold, beads, { cast: false }));
    }
    const facadeLight = new THREE.PointLight(0xffb070, 8, 9, 2);
    facadeLight.position.set(0, P + 2.9, -1.1);
    temple.add(facadeLight);

    // small guardian figures flanking the doorway
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.2, 0.72, 9), M.carved);
      body.position.y = 0.36;
      body.castShadow = true;
      g.add(body);
      const headf = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), M.carved);
      headf.position.y = 0.82;
      g.add(headf);
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.22, 8), M.carvedDeep);
      crown.position.y = 1.0;
      g.add(crown);
      g.position.set(sx * 1.9, P, -0.12);
      temple.add(g);
      circle(sx * 1.9, -0.12, 0.3, 1.4);
    }

    // ---- interior colonnade: three carved pillars down each side ----
    for (const sx of [-1, 1]) {
      for (const z of [1.6, 4.1, 6.6]) {
        const x = sx * 4.55;
        const baseP = lathe([[0.36, 0], [0.38, 0.1], [0.28, 0.2], [0.24, 0.3]], 12, M.carved, { x, y: P, z });
        temple.add(baseP);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 2.4, 12), M.carved);
        shaft.position.set(x, P + 1.55, z);
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        temple.add(shaft);
        // carved bands and lotus medallions on the shaft
        for (const y of [0.3, 1.3, 2.25]) {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.036, 6, 14), M.carved);
          band.rotation.x = Math.PI / 2;
          band.position.set(x, P + y, z);
          temple.add(band);
        }
        const capital = lathe([[0.25, 0], [0.36, 0.12], [0.42, 0.3], [0.17, 0.38]], 10, M.carved, { x, y: P + 2.75, z });
        temple.add(capital);
        for (const [bx, bz] of [[0.32, 0], [-0.32, 0], [0, 0.32], [0, -0.32]]) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), M.carvedDeep);
          bracket.position.set(x + bx, P + 3.05, z + bz);
          bracket.rotation.z = bx * 0.2;
          bracket.rotation.x = -bz * 0.2;
          temple.add(bracket);
        }
        circle(x, z, 0.32, 3.7);
      }
    }

    // ceiling beams over the mandapa
    for (const z of [1.6, 4.1, 6.6, 9.1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.24, 0.3), M.woodDark);
      beam.position.set(0, P + 3.24, z);
      temple.add(beam);
    }
    // longitudinal beams along the two rows of pillars
    for (const sx of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 5.6), M.woodDark);
      beam.position.set(sx * 4.55, P + 3.32, 4.1);
      temple.add(beam);
    }
    // roof slab and deep cornice
    const roof = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W - 1.2, 0.4, PLINTH_D - 0.9), M.stoneWarm);
    roof.position.set(0, P + 3.62, PLINTH_Z + 0.1);
    roof.castShadow = true;
    roof.receiveShadow = true;
    temple.add(roof);
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(PLINTH_W - 0.4, 0.3, PLINTH_D - 0.4), M.carved);
    cornice.position.set(0, P + 3.88, PLINTH_Z + 0.1);
    temple.add(cornice);
    {
      const items = [];
      for (let x = -6.6; x <= 6.6; x += 0.34) {
        items.push({ x, y: P + 3.7, z: PLINTH_Z + 0.1 + (PLINTH_D - 0.6) / 2 });
        items.push({ x, y: P + 3.7, z: PLINTH_Z + 0.1 - (PLINTH_D - 0.6) / 2 });
      }
      temple.add(instanced(new THREE.BoxGeometry(0.14, 0.2, 0.14), M.carvedDeep, items, { cast: false }));
    }

    /* ------------------------- the roof terrace (b25) ------------------------- *
     * The cornice's top is at 4.45; the roof slab's at 4.24. The deck now sits
     * at 4.50 — 5 cm proud of the cornice — and is thick enough (0.09) that its
     * underside (4.41) is buried inside the cornice, so no two upward faces
     * share a plane: the b24 deck top and the cornice top were both at 4.45 and
     * that Z-fight is what mottled the whole floor with warm patches. The deck
     * also laps 2 cm over the cornice rim all round, so its own edge covers the
     * cornice's top edge instead of leaving a slot. A carved balustrade runs
     * round the rim, the west stair arrives at the front-left corner, and two
     * cushions face the courtyard from the front parapet.
     */
    const ROOF_Y = ROOF.y;
    {
      // Its own material: warmer and a little finer than the courtyard's paving,
      // because this slab is only 13 m across and the big squares read as a chess
      // board up here in the dusk light.
      const roofPave = std({
        map: repeat(T.paving, 11, 10), bumpMap: repeat(T.stoneBump, 11, 10), bumpScale: 0.02,
        color: 0xffe0bd, roughness: 0.86,
      });
      // WEST_EDGE: the stair's top step ends at x -6.70 and the deck starts
      // exactly there — one shared edge, no overlapping coplanar top faces.
      const paving = new THREE.Mesh(new THREE.BoxGeometry(13.42, 0.09, 11.84), roofPave);
      paving.position.set(0.01, ROOF_Y - 0.045, 5.10);
      paving.receiveShadow = true;
      temple.add(paving);
      // shallow border inlay, so the deck does not read as a plain slab. Its
      // underside sits inside the deck and only ~6 mm of it stands proud.
      for (const [w, d, x, z] of [
        [11.4, 0.14, 0, 0.95], [11.4, 0.14, 0, 10.0],
        [0.14, 9.0, -5.85, 5.45], [0.14, 9.0, 5.85, 5.45],
      ]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.012, d), M.carvedDeep);
        strip.position.set(x, ROOF_Y, z);
        temple.add(strip);
      }

      // ---- balustrade / parapet round the rim (posts, rail, low panels) ----
      // Kept low on purpose: the visitor is small, and a chest-high rail on this
      // roof would be a wall at her eye line — she could not look down over the
      // garden or the pool. 0.64 m still reads as a proper parapet.
      const B_T = ROOF_Y + 0.64;              // top of the carved rail
      const posts = [];
      const addPost = (x, z) => posts.push({ x, y: ROOF_Y + 0.33, z });
      const rail = (w, d, x, z) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(w, 0.11, d), M.carved);
        beam.position.set(x, B_T - 0.055, z);
        beam.castShadow = true;
        temple.add(beam);
      };
      const panel = (w, d, x, z) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), M.stoneWarm);
        p.position.set(x, ROOF_Y + 0.30, z);
        p.receiveShadow = true;
        temple.add(p);
      };
      // west rim: the front length (down to the stair gap) and the back length
      for (const [z0, z1] of [[0.30, 1.28], [2.06, 10.70]]) {
        const zc = (z0 + z1) / 2;
        for (let z = z0 + 0.2; z < z1; z += 1.32) addPost(-6.50, Math.min(z, z1 - 0.12));
        addPost(-6.50, z1 - 0.12);
        rail(0.16, z1 - z0, -6.50, zc);
        panel(0.12, z1 - z0 - 0.16, -6.50, zc);
      }
      // east rim
      {
        for (let z = 0.5; z < 10.7; z += 1.32) addPost(6.50, z);
        addPost(6.50, 10.58);
        rail(0.16, 10.40, 6.50, 5.50);
        panel(0.12, 10.24, 6.50, 5.50);
      }
      // back rim, either side of the tower
      for (const [x0, x1] of [[-6.50, -2.58], [2.58, 6.50]]) {
        const xc = (x0 + x1) / 2;
        for (let x = x0 + 0.25; x < x1; x += 1.3) addPost(x, 10.58);
        rail(x1 - x0, 0.16, xc, 10.58);
        panel(x1 - x0 - 0.16, 0.12, xc, 10.58);
      }
      // the corner posts, brass-capped like the hill terrace
      addPost(-6.50, 0.42); addPost(6.50, 0.42);
      temple.add(instanced(new THREE.BoxGeometry(0.2, 0.66, 0.2), M.carved, posts));
      temple.add(instanced(new THREE.SphereGeometry(0.1, 8, 6), M.brass, posts.map((p) => ({ x: p.x, y: ROOF_Y + 0.70, z: p.z }))));

      // colliders: the front parapet band and the three new rails.
      // (the shikhara's own footprint is fenced further down with the tower)
      // b26: these are waist-high rails — the visitor is stopped by them, but a
      // camera that treated them as walls dived onto her head at the rim.
      rect(-6.58, 6.58, -0.85, 0.32, B_T + 0.1, ROOF_Y, { cam: false });
      rect(-6.60, -6.40, 0.30, 1.30, B_T + 0.1, ROOF_Y, { cam: false });
      rect(-6.60, -6.40, 2.04, 10.70, B_T + 0.1, ROOF_Y, { cam: false });
      rect(6.40, 6.60, 0.30, 10.70, B_T + 0.1, ROOF_Y, { cam: false });
      rect(-6.60, -2.55, 10.48, 10.70, B_T + 0.1, ROOF_Y, { cam: false });
      rect(2.55, 6.60, 10.48, 10.70, B_T + 0.1, ROOF_Y, { cam: false });

      // ---- the viewing seat: a low carved dais against the front parapet ----
      // Set right against the rail, not out in the middle of the deck: the
      // visitor is small, and from here she can look straight down over the
      // carved crown at the courtyard, the garden and the pool.
      {
        const dais = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.45, 0.72), M.carved);
        dais.position.set(0, ROOF_Y + 0.225, 0.74);
        dais.castShadow = true;
        dais.receiveShadow = true;
        temple.add(dais);
        const step = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.08, 0.84), M.stoneWarm);
        step.position.set(0, ROOF_Y + 0.04, 0.74);
        temple.add(step);
        // petals carved along the face that looks out over the courtyard
        const petals = [];
        for (let i = 0; i < 9; i += 1) {
          petals.push({ x: -1.28 + i * 0.32, y: ROOF_Y + 0.30, z: 1.11, rx: Math.PI / 2, s: 0.85 });
        }
        temple.add(instanced(new THREE.TorusGeometry(0.085, 0.016, 5, 12), M.carvedDeep, petals, { cast: false }));
        // the two floor cushions on top: their tops are what she sits on
        for (const sx of [-0.78, 0.78]) {
          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 20), M.carvedDeep);
          base.position.set(sx, ROOF_Y + 0.48, 0.74);
          temple.add(base);
          const cushion = new THREE.Mesh(
            new THREE.CylinderGeometry(0.44, 0.46, 0.14, 20),
            std({ map: repeat(T.fabric, 2, 2), color: 0xb8643c, roughness: 0.95 }),
          );
          cushion.position.set(sx, ROOF_Y + 0.58, 0.74);
          cushion.castShadow = true;
          temple.add(cushion);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.022, 6, 24), std({ color: 0xe0b26a, roughness: 0.7 }));
          rim.rotation.x = Math.PI / 2;
          rim.position.set(sx, ROOF_Y + 0.62, 0.74);
          temple.add(rim);
        }
      }

      // ---- a standing brass lamp on the terrace, lit from the app ----
      {
        const lx = -3.7, lz = 1.45;
        temple.add(lathe([[0.3, 0], [0.32, 0.06], [0.2, 0.16], [0.11, 0.42]], 12, M.brass, { x: lx, y: ROOF_Y, z: lz }));
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.25, 8), M.brass);
        pole.position.set(lx, ROOF_Y + 1.0, lz);
        pole.castShadow = true;
        temple.add(pole);
        for (let i = 0; i < 3; i += 1) {
          const ringT = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 5, 12), M.brass);
          ringT.rotation.x = Math.PI / 2;
          ringT.position.set(lx, ROOF_Y + 0.5 + i * 0.32, lz);
          temple.add(ringT);
        }
        // a pierced shade and a crown, mirroring the hall's hanging lamps
        const shade = lathe([[0.02, 0], [0.06, 0.06], [0.24, 0.26], [0.3, 0.44], [0.22, 0.47]], 14, M.brass, { x: lx, y: ROOF_Y + 1.55, z: lz });
        shade.castShadow = true;
        temple.add(shade);
        const petals = [];
        for (let i = 0; i < 8; i += 1) {
          petals.push({ x: lx + Math.cos((i / 8) * 6.283) * 0.26, y: ROOF_Y + 1.60, z: lz + Math.sin((i / 8) * 6.283) * 0.26 });
        }
        temple.add(instanced(new THREE.BoxGeometry(0.06, 0.22, 0.02), M.carvedDeep, petals, { cast: false }));
        // the flame stands out of the bowl, so lighting it reads from across the
        // roof even when the shade hides the wick
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.2, 8),
          new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0 }),
        );
        flame.position.set(lx, ROOF_Y + 2.07, lz);
        temple.add(flame);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.position.set(lx, ROOF_Y + 2.09, lz);
        glow.scale.setScalar(1.5);
        temple.add(glow);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.halo, color: 0xffb066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(lx, ROOF_Y + 2.11, lz);
        halo.scale.setScalar(2.6);
        temple.add(halo);
        const light = new THREE.PointLight(0xffb066, 0, 11, 2);
        light.position.set(lx, ROOF_Y + 2.05, lz);
        temple.add(light);
        hall.lampClusters.roofLamp = {
          level: 0, flames: [{ mesh: flame, glow }], halo, light, x: lx, y: ROOF_Y + 2.07, z: lz,
        };
        circle(lx, lz, 0.34, ROOF_Y + 0.9, ROOF_Y, { cam: false });
      }

      // ---- marigolds in terracotta pots along the parapet ----
      {
        for (const px of [-5.35, 4.15, 5.25]) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.32, 12), M.terra);
          pot.position.set(px, ROOF_Y + 0.16, 0.62);
          pot.castShadow = true;
          temple.add(pot);
          const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), M.leafDark);
          leaves.position.set(px, ROOF_Y + 0.4, 0.62);
          leaves.scale.set(1, 0.7, 1);
          temple.add(leaves);
          const blooms = [];
          for (let i = 0; i < 5; i += 1) {
            const a = (i / 5) * 6.283;
            blooms.push({ x: px + Math.cos(a) * 0.13, y: ROOF_Y + 0.5 + (i % 2) * 0.05, z: 0.62 + Math.sin(a) * 0.13, s: 0.85 });
          }
          temple.add(instanced(new THREE.SphereGeometry(0.075, 7, 5), M.marigold, blooms, { cast: false }));
          circle(px, 0.62, 0.22, ROOF_Y + 0.55, ROOF_Y);
        }
      }

      // ---- a small brass censer by the lamp (decorative; the smoke is quiet) ----
      {
        const cx = -2.55, cz = 1.4;
        temple.add(lathe([[0.26, 0], [0.28, 0.05], [0.18, 0.12], [0.2, 0.2], [0.22, 0.24]], 12, M.brass, { x: cx, y: ROOF_Y, z: cz }));
        const bowl = lathe([[0.05, 0], [0.24, 0.06], [0.26, 0.16], [0.2, 0.18]], 14, M.brass, { x: cx, y: ROOF_Y + 0.26, z: cz });
        temple.add(bowl);
        for (let i = 0; i < 3; i += 1) {
          const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), M.woodDark);
          stick.position.set(cx + (i - 1) * 0.05, ROOF_Y + 0.45, cz + (i % 2 ? 0.04 : -0.04));
          stick.rotation.z = (i - 1) * 0.12;
          temple.add(stick);
        }
        circle(cx, cz, 0.28, ROOF_Y + 0.5, ROOF_Y, { cam: false });
      }

      // ---- the stone stair up the west flank ----
      {
        const W = STAIR.maxX - STAIR.minX;          // 1.20 m of flight
        const bodyMat = M.carved;
        const stepMat = M.stoneWarm;
        for (let i = 0; i < STAIR_STEPS; i += 1) {
          const top = (i + 1) * STAIR_RISE;
          const zc = STAIR.zBot + (i + 0.5) * STAIR_TREAD;
          const step = new THREE.Mesh(new THREE.BoxGeometry(W, top, STAIR_TREAD + 0.012), i % 2 ? stepMat : bodyMat);
          step.position.set((STAIR.minX + STAIR.maxX) / 2, top / 2, zc);
          step.castShadow = true;
          step.receiveShadow = true;
          temple.add(step);
          // a low dressed kerb across each nosing, so the treads read at a glance
          const nosing = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.035, 0.07), M.carvedDeep);
          nosing.position.set((STAIR.minX + STAIR.maxX) / 2, top - 0.017, zc - STAIR_TREAD / 2 + 0.045);
          temple.add(nosing);
        }
        // the raking parapets: one long stone cheek either side, tilted to run
        // with the flight, so the silhouette is a clean slope and not a second
        // staircase of stacked blocks
        const rake = (wx, z0, y0, z1, y1, width = 0.17) => {
          const len = Math.hypot(z1 - z0, y1 - y0) + 0.3;
          const ang = Math.atan2(y1 - y0, z1 - z0);
          const midZ = (z0 + z1) / 2, midY = (y0 + y1) / 2;
          const place = (mesh, h, lift) => {
            mesh.rotation.x = -ang;
            mesh.position.set(wx, midY + lift - (h / 2) * Math.cos(ang), midZ + (h / 2) * Math.sin(ang));
          };
          const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 1.6, len), M.carved);
          place(wall, 1.6, 0.80);
          wall.castShadow = true;
          wall.receiveShadow = true;
          temple.add(wall);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.07, 0.09, len + 0.04), M.carvedDeep);
          place(cap, 0.09, 0.845);
          temple.add(cap);
        };
        const treadAt = (z) => (z - STAIR.zBot) * (ROOF_Y / (STAIR.zTop - STAIR.zBot));
        rake(STAIR.minX + 0.085, STAIR.zBot - 0.35, 0, STAIR.zTop + 0.05, ROOF_Y);
        rake(STAIR.maxX - 0.085, STAIR.zBot - 0.35, 0, STAIR.innerGuardZ, treadAt(STAIR.innerGuardZ));
        // the curved newel at the foot of the flight
        for (const side of [-1, 1]) {
          const wx = side < 0 ? STAIR.minX + 0.09 : STAIR.maxX - 0.09;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.12, 0.26), M.carved);
          post.position.set(wx, 0.56, STAIR.zBot + 0.16);
          post.castShadow = true;
          temple.add(post);
          const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M.brass);
          cap.position.set(wx, 1.18, STAIR.zBot + 0.16);
          temple.add(cap);
        }
        // the landing stone at the top is the cornice itself; a small carved
        // nosing marks where the flight meets it
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 1.2), M.carvedDeep);
        lip.position.set(-6.74, ROOF_Y + 0.025, 1.72);
        temple.add(lip);
        // a guard at the top end, so the flight does not end in a drop
        const guard = new THREE.Mesh(new THREE.BoxGeometry(W, 0.9, 0.16), M.carved);
        guard.position.set((STAIR.minX + STAIR.maxX) / 2, ROOF_Y + 0.45, STAIR.zTop + 0.06);
        guard.castShadow = true;
        temple.add(guard);
        const guardCap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 9, 7), M.brass);
        guardCap.position.set(STAIR.minX + 0.2, ROOF_Y + 0.97, STAIR.zTop + 0.06);
        temple.add(guardCap);
        // colliders: the two flanks of the flight and the guard at its head.
        // b26: the cheeks are a raking parapet at hip height, and their flat
        // `top` made them walls to the camera halfway up the flight.
        rect(STAIR.minX - 0.02, STAIR.minX + 0.2, STAIR.zBot - 0.1, STAIR.zTop + 0.1, ROOF_Y + 0.9, 0, { cam: false });
        rect(STAIR.maxX - 0.2, STAIR.maxX + 0.02, STAIR.zBot - 0.1, STAIR.innerGuardZ + 0.12, ROOF_Y + 0.9, 0, { cam: false });
        rect(STAIR.minX, STAIR.maxX, STAIR.zTop - 0.02, STAIR.zTop + 0.16, ROOF_Y + 0.95, ROOF_Y, { cam: false });
        // the plinth's own face guards the right flank above the ledge; the
        // ledge itself is fenced (see the plinth kerb) so nobody steps off it
      }

      // ---- plinth kerb: the ledge round the hall floor is not a walkway ----
      {
        const kerbMat = M.stoneWarm;
        for (const sx of [-1, 1]) {
          const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 11.9), kerbMat);
          kerb.position.set(sx * 6.80, P + 0.12, 5.05);
          kerb.castShadow = true;
          kerb.receiveShadow = true;
          temple.add(kerb);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 11.9), M.carved);
          cap.position.set(sx * 6.80, P + 0.27, 5.05);
          temple.add(cap);
          // the ledge behind the kerb is closed: no walking off a 0.42 drop and
          // no wedging in the 0.7 m slot beside the wall
          rect(sx > 0 ? 6.21 : -6.90, sx > 0 ? 6.90 : -6.21, -1.10, 11.10, P + 0.34, P);
        }
        const backKerb = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.24, 0.16), kerbMat);
        backKerb.position.set(0, P + 0.12, 10.72);
        backKerb.castShadow = true;
        temple.add(backKerb);
        const backCap = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.06, 0.22), M.carved);
        backCap.position.set(0, P + 0.27, 10.72);
        temple.add(backCap);
        rect(-6.90, 6.90, 10.40, 11.10, P + 0.34, P);
      }
    }

    // The watchtower on the roof: a square stone tower with timber courses, built
    // to see the valley from, not a temple spire. b35 took the shikhara cues out
    // of it — the steep taper, the corner mini-spires and the gold kalasha — so it
    // reads as the old lookout it is called, while the seven ledges and the crown
    // (and the climb up them) stay exactly where they were.
    {
      const SZ = 8.9;
      const baseY = P + 4.05;
      let w = 5.1;
      let y = baseY;
      const watchWood = std({ map: repeat(T.wood, 1, 2), color: 0x6b4a34, roughness: 0.9 });
      for (let i = 0; i < 7; i += 1) {
        const h = 0.78 - i * 0.055;
        TIERS.push({ i, w, y0: y, y1: y + h, h, face: SZ - w * 0.45 });
        const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.9), i % 2 ? M.stoneWarm : M.carved);
        tier.position.set(0, y + h / 2, SZ);
        // b26: each tier is what the camera actually meets at that height — the
        // tower leans in as it rises, so a single full-height box round its base
        // fenced off a whole metre of open air at eye level and crushed the view.
        CAM_BLOCKS.push({ minX: -w / 2, maxX: w / 2, minZ: SZ - w * 0.45, maxZ: SZ + w * 0.45, base: y, top: y + h });
        tier.castShadow = true;
        tier.receiveShadow = true;
        temple.add(tier);
        // a timber course at the foot of each storey, the way a watchtower is
        // floored, instead of the carved temple band
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, w * 0.9 + 0.14), watchWood);
        band.position.set(0, y + 0.05, SZ);
        band.castShadow = true;
        temple.add(band);
        // vertical ribs on the front and back faces
        const ribs = [];
        for (let k = -2; k <= 2; k += 1) {
          ribs.push({ x: k * (w / 5.4), y: y + h / 2, z: SZ - w * 0.452 - 0.02, sx: 1, sy: h / 0.5, sz: 1 });
          ribs.push({ x: k * (w / 5.4), y: y + h / 2, z: SZ + w * 0.452 + 0.02, sx: 1, sy: h / 0.5, sz: 1 });
        }
        temple.add(instanced(new THREE.BoxGeometry(0.1, 0.5, 0.06), M.carvedDeep, ribs, { cast: false }));
        // a short timber post at each corner of the storey (the shikhara's little
        // corner spires are gone), so the frame of the tower shows from below
        for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.09), watchWood);
          post.position.set((cx * w) / 2, y + h + 0.14, SZ + (cz * w * 0.9) / 2);
          post.castShadow = true;
          temple.add(post);
        }
        y += h;
        w *= 0.915;
      }

      // b28: the climb. Each tier's south lip carries a carved corbel — a shelf
      // of stone that juts 0.36 m out, alternating left and right up the face, so
      // the way to the top is a real scramble of hand-holds instead of a walk up
      // a stepped wall. The corbel's top face is level with the tier it serves,
      // so a visitor who reaches it can stand on it.
      const holds = [];
      for (const t of TIERS) {
        const side = t.i % 2 ? 1 : -1;
        const hx = side * Math.max(0.30, Math.min(0.62, t.w * 0.18));
        const cz = t.face - 0.15;
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.34), M.carved);
        shelf.position.set(hx, t.y1 - 0.055, cz);
        shelf.castShadow = true;
        shelf.receiveShadow = true;
        temple.add(shelf);
        // a corbel tapering into the wall under it, the way a carved shelf is held
        const bracket = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.36, 4), M.carvedDeep);
        bracket.position.set(hx, t.y1 - 0.30, t.face - 0.11);
        bracket.rotation.y = Math.PI / 4;
        bracket.scale.z = 0.62;
        bracket.castShadow = true;
        temple.add(bracket);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.035, 0.05), M.stoneWarm);
        lip.position.set(hx, t.y1 + 0.005, cz - 0.145);
        temple.add(lip);
        holds.push({ x: hx, y: t.y1, z: t.face - 0.28 });
      }

      // b35: the lookout deck. With the gentler taper the last storey is wide
      // enough for a deck that is a step proud of it — a place to stand at the
      // rail, not a capstone balanced on a spire.
      const CAPW = 2.98;
      const CAPD = 2.58;
      CAP = { minX: -CAPW / 2, maxX: CAPW / 2, minZ: SZ - CAPD / 2, maxZ: SZ + CAPD / 2, y: y + 0.20 };
      // a drip moulding first, then the deck itself, then a proud rim round its
      // lip: three carved courses instead of one slab laid on top
      const dripM = new THREE.Mesh(new THREE.BoxGeometry(CAPW + 0.16, 0.07, CAPD + 0.16), M.carvedDeep);
      dripM.position.set(0, y + 0.035, SZ);
      dripM.castShadow = true;
      temple.add(dripM);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(CAPW, 0.13, CAPD), M.carved);
      cap.position.set(0, y + 0.135, SZ);
      cap.castShadow = true;
      cap.receiveShadow = true;
      temple.add(cap);
      const rimGeo = new THREE.BoxGeometry(CAPW + 0.06, 0.06, CAPD + 0.06);
      const rim = new THREE.Mesh(rimGeo, M.stoneWarm);
      rim.position.set(0, y + 0.17, SZ);
      temple.add(rim);
      // a low parapet round the deck — the top is a place to stand and look out,
      // not a lid — with a gap at the south where the climb comes up, and a timber
      // post at each corner of it
      {
        const railMat = M.carvedDeep;
        const add = (w, d, px, pz) => {
          const r = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, d), railMat);
          r.position.set(px, y + 0.30, pz);
          r.castShadow = true;
          temple.add(r);
          const capTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.05, d + 0.04), M.stoneWarm);
          capTop.position.set(px, y + 0.445, pz);
          temple.add(capTop);
        };
        add(0.75, 0.09, -CAPW / 2 + 0.38, CAP.minZ + 0.045);
        add(0.75, 0.09, CAPW / 2 - 0.38, CAP.minZ + 0.045);
        add(CAPW + 0.06, 0.09, 0, CAP.maxZ - 0.045);
        add(0.09, CAPD + 0.06, CAP.minX + 0.045, SZ);
        add(0.09, CAPD + 0.06, CAP.maxX - 0.045, SZ);
        for (const [kx, kz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.56, 0.08), watchWood);
          post.position.set(kx * (CAPW / 2 - 0.07), y + 0.52, SZ + kz * (CAPD / 2 - 0.07));
          post.castShadow = true;
          temple.add(post);
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), M.brass);
          knob.position.set(kx * (CAPW / 2 - 0.07), y + 0.83, SZ + kz * (CAPD / 2 - 0.07));
          temple.add(knob);
        }
      }
      CAM_BLOCKS.push({
        minX: CAP.minX, maxX: CAP.maxX, minZ: CAP.minZ, maxZ: CAP.maxZ,
        base: y, top: CAP.y,
      });
      // the climb route, in the order a visitor meets it: the deck in front of
      // the tower, then one standing spot per corbel, then the crown
      const climbLedges = holds.map((h) => ({ x: h.x, y: h.y, z: h.z }));
      const summit = { x: -0.72, y: CAP.y, z: SZ + 0.30 };
      const crownIn = { x: -0.20, y: CAP.y, z: CAP.minZ + 0.34 };
      world.climb = {
        base: { x: 0.0, y: ROOF.y, z: 6.22 },
        ledges: climbLedges,
        crown: crownIn,
        summit,
        top: CAP.y,
        tiers: TIERS.map((t) => ({ y: t.y1, w: t.w })),
      };

      // b35: the lookout lamp. The gold kalasha of the temple spire is gone; the
      // top of a watchtower carries a brass lantern on a stone pad, and that is
      // the warm point the valley sees after dark.
      {
        const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, 0.22, 8), M.stoneWarm);
        pad.position.set(0, CAP.y + 0.11, SZ);
        pad.castShadow = true;
        temple.add(pad);
        const cage = new THREE.Group();
        for (let k = 0; k < 4; k += 1) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.44, 0.026), M.brass);
          bar.position.set(Math.cos(a) * 0.115, 0.22, Math.sin(a) * 0.115);
          cage.add(bar);
        }
        const glass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.13, 0.34, 8, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xffcf94, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }),
        );
        glass.position.y = 0.21;
        cage.add(glass);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.16, 4), M.bronze);
        roof.position.y = 0.52;
        roof.rotation.y = Math.PI / 4;
        cage.add(roof);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.brass);
        tip.position.y = 0.62;
        cage.add(tip);
        cage.position.set(0, CAP.y + 0.22, SZ);
        temple.add(cage);
      }
      // the tower owns the middle of the terrace: nobody walks through it up there
      // (the camera reads the tapered tiers above instead of this full-height fence)
      rect(-2.62, 2.62, SZ - 2.36, SZ + 2.36, 99, ROOF.y, { cam: false });
      const finialGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffc06a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      finialGlow.position.set(0, CAP.y + 0.48, SZ);
      finialGlow.scale.setScalar(1.8);
      temple.add(finialGlow);
    }

    // ---- sanctum: a wide altar, a railing, the shrine and its niche ----
    {
      const ALTAR_Z = 9.15;                 // 7.95 … 10.35
      const altar = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.62, 2.4), M.carved);
      altar.position.set(0, P + 0.31, ALTAR_Z);
      altar.castShadow = true;
      altar.receiveShadow = true;
      temple.add(altar);
      // carved front of the altar
      const relief = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.36, 0.08), M.carvedDeep);
      relief.position.set(0, P + 0.34, ALTAR_Z - 1.24);
      temple.add(relief);
      const items = [];
      for (let x = -3.9; x <= 3.9; x += 0.38) items.push({ x, y: P + 0.34, z: ALTAR_Z - 1.27, rx: Math.PI / 2 });
      temple.add(instanced(new THREE.TorusGeometry(0.11, 0.022, 6, 12), M.carved, items));

      // low carved railing in front of the sanctum (the visitor stops here)
      for (let x = -4.2; x <= 4.21; x += 0.84) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), M.carved);
        post.position.set(x, P + 0.31, 7.7);
        post.castShadow = true;
        temple.add(post);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M.brass);
        knob.position.set(x, P + 0.66, 7.7);
        temple.add(knob);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.1, 0.16), M.carved);
      rail.position.set(0, P + 0.55, 7.7);
      temple.add(rail);
      rect(-4.5, 4.5, 7.55, 7.85, 1.2);

      // tiered brass lamp stand on the left corner of the altar
      {
        const stand = new THREE.Group();
        const foot = lathe([[0.3, 0], [0.32, 0.06], [0.16, 0.16], [0.08, 0.4]], 10, M.brass);
        stand.add(foot);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 8), M.brass);
        pole.position.y = 0.9;
        stand.add(pole);
        for (let i = 0; i < 3; i += 1) {
          const dish = lathe([[0.26 - i * 0.05, 0], [0.27 - i * 0.05, 0.05], [0.06, 0.09]], 12, M.brass);
          dish.position.y = 1.15 + i * 0.24;
          stand.add(dish);
          const wick = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 6), M.flame);
          wick.position.y = 1.28 + i * 0.24;
          stand.add(wick);
        }
        stand.position.set(-3.5, P + 0.62, 8.9);
        temple.add(stand);
        circle(-3.5, 8.9, 0.4, 2.9);
      }

      // five diyas on the threshold of the sanctum, lit one by one
      const diyaSpots = [];
      for (let i = 0; i < 5; i += 1) {
        const x = -1.4 + i * 0.7;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.07, 10), M.brass);
        bowl.position.set(x, P + 0.65, 8.16);
        temple.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 6), new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0 }));
        flame.position.set(x, P + 0.75, 8.16);
        temple.add(flame);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.position.set(x, P + 0.78, 8.16);
        glow.scale.setScalar(0.9);
        temple.add(glow);
        diyaSpots.push({ flame, glow, x, y: P + 0.7, z: 8.16 });
      }
      hall.diyas = diyaSpots;

      // four hanging brass lamps in the hall (a chain and a pierced shade)
      for (const [lx, lz] of [[-2.1, 2.5], [2.1, 2.5], [-2.1, 5.7], [2.1, 5.7]]) {
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), M.bronze);
        chain.position.set(lx, P + 3.0, lz);
        temple.add(chain);
        const shade = lathe([[0.02, 0], [0.05, 0.06], [0.2, 0.24], [0.26, 0.4], [0.2, 0.42]], 12, M.brass);
        shade.position.set(lx, P + 2.45, lz);
        temple.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
        bulb.position.set(lx, P + 2.5, lz);
        temple.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(lx, P + 2.5, lz);
        halo.scale.setScalar(1.4);
        temple.add(halo);
        const light = new THREE.PointLight(0xffb066, 6.5, 9, 2);
        light.position.set(lx, P + 2.4, lz);
        temple.add(light);
        hall.lamps.push(light);
        world.lamps.push({ x: lx, y: P + 2.5, z: lz, color: 0xffb066, size: 1 });
      }

      // ---- shrine niche at the back of the sanctum, with a gold mandala ----
      const z0 = INNER_BACK - 0.05;
      const darkStone = std({ map: repeat(T.marble, 2, 2), color: 0x6d4436, roughness: 0.8 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(4.9, 3.06, 0.14), darkStone);
      back.position.set(0, P + 1.5, z0);
      back.receiveShadow = true;
      temple.add(back);
      // niche side pilasters, lintel and a stepped crown
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.0, 0.36), M.carved);
        pil.position.set(sx * 2.45, P + 1.5, z0 - 0.16);
        pil.castShadow = true;
        temple.add(pil);
        for (const y of [0.55, 1.8, 2.75]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.44), M.carvedDeep);
          band.position.set(sx * 2.45, P + y, z0 - 0.16);
          temple.add(band);
        }
      }
      const nicheLintel = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.3, 0.4), M.carved);
      nicheLintel.position.set(0, P + 3.06, z0 - 0.16);
      nicheLintel.castShadow = true;
      temple.add(nicheLintel);
      for (let i = 0; i < 3; i += 1) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(5.8 - i * 0.8, 0.22, 0.34), i % 2 ? M.stoneWarm : M.carved);
        tier.position.set(0, P + 3.22 + i * 0.2, z0 - 0.18);
        temple.add(tier);
      }
      // a garland of marigold swags across the niche
      const garlandItems = [];
      for (let i = 0; i < 32; i += 1) {
        const t = i / 31;
        const x = -2.35 + t * 4.7;
        const sag = Math.sin(t * Math.PI) * 0.46;
        garlandItems.push({ x, y: P + 2.82 - sag, z: z0 - 0.3, s: 0.8 + (i % 3) * 0.1 });
      }
      temple.add(instanced(new THREE.SphereGeometry(0.075, 6, 5), M.marigold, garlandItems, { cast: false }));

      // a stone arch framing the niche
      {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.17, 8, 28, Math.PI), M.carved);
        arch.position.set(0, P + 0.62, z0 - 0.12);
        arch.castShadow = true;
        temple.add(arch);
        for (const sx of [-1, 1]) {
          const springer = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.9, 0.34), M.carved);
          springer.position.set(sx * 2.55, P + 0.18, z0 - 0.12);
          temple.add(springer);
        }
        // gold keystone
        const key = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), M.gold);
        key.position.set(0, P + 3.24, z0 - 0.24);
        temple.add(key);
      }

      // the gold mandala: rings, petals and a boss, glowing behind the shrine lamp
      {
        const mandala = new THREE.Group();
        mandala.position.set(0, P + 2.12, z0 - 0.14);
        const discMat = std({ color: 0xd8a552, roughness: 0.42, metalness: 0.55, emissive: 0x4a2a06, emissiveIntensity: 0.3, side: THREE.DoubleSide });
        const rings = [[1.16, 0.05], [1.0, 0.03], [0.62, 0.035], [0.4, 0.03], [0.2, 0.05]];
        for (const [r, w] of rings) {
          const ring = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 48), discMat);
          mandala.add(ring);
        }
        const petals = [];
        for (let i = 0; i < 24; i += 1) {
          const a = (i / 24) * Math.PI * 2;
          petals.push({
            x: Math.cos(a) * 0.82, y: Math.sin(a) * 0.82, z: 0.01,
            sx: 0.09, sy: 0.28, sz: 1, rz: a - Math.PI / 2,
          });
        }
        for (let i = 0; i < 12; i += 1) {
          const a = (i / 12) * Math.PI * 2 + 0.26;
          petals.push({
            x: Math.cos(a) * 0.3, y: Math.sin(a) * 0.3, z: 0.012,
            sx: 0.06, sy: 0.16, sz: 1, rz: a - Math.PI / 2,
          });
        }
        mandala.add(instanced(new THREE.CircleGeometry(1, 8), discMat, petals, { cast: false }));
        const boss = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), M.gold);
        boss.position.z = 0.05;
        mandala.add(boss);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.halo, color: 0xffc070, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.scale.setScalar(3.1);
        halo.position.z = 0.1;
        mandala.add(halo);
        temple.add(mandala);
      }

      // the shrine lamp: a five-tier brass stand, the warmest light in the hall
      const shrine = new THREE.Group();
      shrine.position.set(0, P + 0.62, 9.7);
      const baseP = lathe([[0.52, 0], [0.54, 0.1], [0.34, 0.24], [0.18, 0.34], [0.1, 0.5]], 14, M.brass);
      shrine.add(baseP);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.5, 10), M.brass);
      pole.position.y = 1.2;
      shrine.add(pole);
      for (let i = 0; i < 5; i += 1) {
        const y = 0.95 + i * 0.26;
        const r = 0.44 - i * 0.055;
        const dish = lathe([[r, 0], [r + 0.02, 0.04], [r * 0.55, 0.1], [0.06, 0.13]], 14, M.brass);
        dish.position.y = y;
        shrine.add(dish);
        for (let k = -1; k <= 1; k += 1) {
          const angle = k * 0.9;
          const wick = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 6), new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0.95 }));
          wick.position.set(Math.sin(angle) * r * 0.7, y + 0.14, Math.cos(angle) * r * 0.7);
          shrine.add(wick);
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb060, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
          halo.position.copy(wick.position);
          halo.scale.setScalar(0.55);
          shrine.add(halo);
        }
      }
      const finial = lathe([[0.1, 0], [0.14, 0.08], [0.07, 0.2], [0.02, 0.28]], 10, M.gold);
      finial.position.y = 2.4;
      shrine.add(finial);
      temple.add(shrine);

      const shrineLight = new THREE.PointLight(0xffa860, 11, 12, 2);
      shrineLight.position.set(0, P + 2.5, 9.4);
      temple.add(shrineLight);
      hall.lamps.push(shrineLight);
      const shrineGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      shrineGlow.position.set(0, P + 2.2, 9.5);
      shrineGlow.scale.setScalar(3.4);
      temple.add(shrineGlow);

      // a marble platform and the pair of brass offering bowls before the shrine
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 1.15), std({ map: repeat(T.marbleWhite, 2, 2), color: 0xe4c8a8, roughness: 0.5 }));
      plat.position.set(0, P + 0.71, 8.95);
      plat.receiveShadow = true;
      temple.add(plat);
      for (const sx of [-1, 1]) {
        const bowlSmall = lathe([[0.16, 0], [0.17, 0.05], [0.09, 0.1]], 10, M.brass);
        bowlSmall.position.set(sx * 1.15, P + 0.8, 8.9);
        temple.add(bowlSmall);
      }

      // ---- the altar dressing: brass vases of marigolds, an offering tray,
      //      small lotus lamps and carved stone pillars either side ----
      {
        const brassVase = (x) => {
          const vase = lathe([[0.13, 0], [0.17, 0.05], [0.12, 0.16], [0.07, 0.24], [0.10, 0.34], [0.14, 0.4], [0.12, 0.44]], 14, M.brass);
          vase.position.set(x, P + 0.62, 9.5);
          temple.add(vase);
          const bouquet = [];
          for (let i = 0; i < 26; i += 1) {
            const a = rand() * Math.PI * 2;
            const r = Math.sqrt(rand()) * 0.22;
            const h = 0.5 + rand() * 0.3;
            bouquet.push({
              x: x + Math.cos(a) * r,
              y: P + 0.62 + h - r * 0.5,
              z: 9.5 + Math.sin(a) * r * 0.8,
              sx: 0.05 + rand() * 0.035, sy: 0.045 + rand() * 0.03, sz: 0.05 + rand() * 0.035,
            });
          }
          temple.add(instanced(new THREE.SphereGeometry(1, 7, 5), M.marigold, bouquet, { cast: false }));
          // green stalks under the blooms
          const stalks = [];
          for (let i = 0; i < 9; i += 1) {
            const a = (i / 9) * Math.PI * 2;
            stalks.push({ x: x + Math.cos(a) * 0.09, y: P + 0.62 + 0.24, z: 9.5 + Math.sin(a) * 0.07, sx: 1, sy: 0.3, sz: 1 });
          }
          temple.add(instanced(new THREE.CylinderGeometry(0.008, 0.01, 1, 4), M.leaf, stalks, { cast: false }));
        };
        brassVase(-2.35);
        brassVase(2.35);

        // offering tray with coconuts and fruit
        {
          const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.06, 20), M.brass);
          tray.position.set(2.95, P + 0.66, 8.62);
          tray.castShadow = true;
          temple.add(tray);
          const nuts = [[-0.16, 0.05], [0.14, 0.1], [0.02, -0.18]];
          for (const [dx, dz] of nuts) {
            const nut = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), std({ color: 0x6f4a2c, roughness: 0.85 }));
            nut.position.set(2.95 + dx, P + 0.78, 8.62 + dz);
            nut.scale.set(1, 0.9, 1);
            temple.add(nut);
          }
          for (const [dx, dz, c] of [[0.2, -0.12, 0xd9a03a], [-0.2, -0.16, 0xbe3f2a], [0.14, 0.22, 0xd9a03a]]) {
            const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.075, 9, 7), std({ color: c, roughness: 0.7 }));
            fruit.position.set(2.95 + dx, P + 0.74, 8.62 + dz);
            temple.add(fruit);
          }
        }

        // small lotus lamps on the altar
        for (const lx of [-3.3, 3.55]) {
          const g = new THREE.Group();
          for (let ring = 0; ring < 2; ring += 1) {
            const n = 7 - ring;
            for (let i = 0; i < n; i += 1) {
              const a = (i / n) * Math.PI * 2 + ring * 0.6;
              const petal = new THREE.Mesh(new THREE.SphereGeometry(0.06, 7, 6), M.petalPink);
              petal.scale.set(0.5, 0.4, 1.5);
              petal.position.set(Math.cos(a) * (0.08 + ring * 0.05), 0.04 + ring * 0.05, Math.sin(a) * (0.08 + ring * 0.05));
              petal.rotation.y = -a;
              petal.rotation.z = -0.5;
              g.add(petal);
            }
          }
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 0.05, 10), M.brass);
          cup.position.y = 0.06;
          g.add(cup);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.1, 6), M.flame);
          flame.position.y = 0.14;
          g.add(flame);
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
          glow.position.y = 0.12;
          glow.scale.setScalar(0.4);
          g.add(glow);
          g.position.set(lx, P + 0.62, 8.35);
          temple.add(g);
        }

        // two carved stone pillars framing the shrine
        for (const sx of [-1, 1]) {
          const px = sx * 3.75;
          const pz = 9.75;
          const foot = lathe([[0.3, 0], [0.32, 0.08], [0.24, 0.2], [0.2, 0.3]], 12, M.carved, { x: px, y: P + 0.62, z: pz });
          temple.add(foot);
          const shaftP = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 2.3, 12), M.carved);
          shaftP.position.set(px, P + 1.9, pz);
          shaftP.castShadow = true;
          temple.add(shaftP);
          for (const y of [0.9, 1.9, 2.85]) {
            const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 14), M.gold);
            band.rotation.x = Math.PI / 2;
            band.position.set(px, P + y, pz);
            temple.add(band);
          }
          const capP = lathe([[0.2, 0], [0.3, 0.1], [0.34, 0.24], [0.14, 0.32]], 10, M.carved, { x: px, y: P + 3.02, z: pz });
          temple.add(capP);
          circle(px, pz, 0.26, 3.7);
        }
      }
    }

    // ---- arched candle niches along both side walls ----
    {
      const dark = std({ color: 0x3d2418, roughness: 0.92 });
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd08a });
      for (const sx of [-1, 1]) {
        for (const z of [2.55, 4.9, 7.25]) {
          const x = sx * (HALF_IN - 0.05);
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.04, 0.8), M.carved);
          frame.position.set(x, P + 1.52, z);
          frame.castShadow = true;
          temple.add(frame);
          const recess = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.86, 0.6), dark);
          recess.position.set(x - sx * 0.06, P + 1.55, z);
          temple.add(recess);
          const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.72), M.carved);
          shelf.position.set(x - sx * 0.08, P + 1.13, z);
          shelf.castShadow = true;
          temple.add(shelf);
          const cap = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.05, 6, 14, Math.PI), M.carvedDeep);
          cap.rotation.y = Math.PI / 2;
          cap.position.set(x - sx * 0.02, P + 1.96, z);
          temple.add(cap);
          // a brass candle holder and its flame
          const holder = lathe([[0.09, 0], [0.1, 0.03], [0.05, 0.07], [0.045, 0.12]], 10, M.brass, { x: x - sx * 0.1, y: P + 1.175, z });
          temple.add(holder);
          const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.16, 10), std({ color: 0xf0e2c8, roughness: 0.85 }));
          candle.position.set(x - sx * 0.1, P + 1.26, z);
          temple.add(candle);
          const flame = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.1, 6), flameMat);
          flame.position.set(x - sx * 0.1, P + 1.38, z);
          temple.add(flame);
          const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb266, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
          glow.position.set(x - sx * 0.16, P + 1.38, z);
          glow.scale.setScalar(0.72);
          temple.add(glow);
          hall.niches.push({ flame, glow });
        }
      }
    }

    // ---- marigold garlands between the pillars and under the beams ----
    {
      const beads = [];
      const swag = (x0, y0, z0, x1, y1, z1, sag = 0.34, n = 20) => {
        for (let i = 0; i <= n; i += 1) {
          const t = i / n;
          beads.push({
            x: x0 + (x1 - x0) * t,
            y: y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * sag,
            z: z0 + (z1 - z0) * t,
            s: 0.8 + (i % 3) * 0.12,
          });
        }
      };
      for (const sx of [-1, 1]) {
        const x = sx * 4.55;
        swag(x, P + 3.02, 1.6, x, P + 3.02, 4.1, 0.3, 16);
        swag(x, P + 3.02, 4.1, x, P + 3.02, 6.6, 0.3, 16);
      }
      swag(-4.55, P + 3.06, 2.75, 4.55, P + 3.06, 2.75, 0.46, 22);
      swag(-4.55, P + 3.06, 5.35, 4.55, P + 3.06, 5.35, 0.46, 22);
      swag(-2.5, P + 3.4, 0.55, 2.5, P + 3.4, 0.55, 0.3, 16);
      temple.add(instanced(new THREE.SphereGeometry(0.075, 6, 5), M.marigold, beads, { cast: false }));
    }

    // ---- ceiling: a carved coffer grid under the roof, on a warm frieze ----
    {
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 10.4), std({ map: repeat(T.woodDark, 3, 3), color: 0x9c6a49, roughness: 0.86 }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(0, P + 3.3, PLINTH_Z + 0.1);
      ceil.receiveShadow = true;
      temple.add(ceil);
      const coffers = [];
      for (let x = -5.3; x <= 5.3; x += 0.92) {
        for (let z = 0.9; z <= 10.0; z += 0.92) {
          coffers.push({ x, y: P + 3.26, z, sx: 1, sy: 1, sz: 1 });
        }
      }
      temple.add(instanced(new THREE.BoxGeometry(0.64, 0.06, 0.64), M.carvedDeep, coffers, { cast: false }));
      // frieze band along the top of both walls
      for (const sx of [-1, 1]) {
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, HALL_BACK - HALL_FRONT), M.carvedDeep);
        frieze.position.set(sx * (HALF_IN - 0.02), P + 3.05, HALL_MID);
        temple.add(frieze);
        const motifs = [];
        for (let z = HALL_FRONT + 0.6; z < HALL_BACK - 0.3; z += 0.64) {
          motifs.push({ x: sx * (HALF_IN - 0.12), y: P + 3.05, z, rx: Math.PI / 2 });
        }
        temple.add(instanced(new THREE.TorusGeometry(0.12, 0.022, 5, 10), M.carved, motifs, { cast: false }));
      }
    }

    // ---- interior floor: polished marble with a red runner and a gold border ----
    const aisle = new THREE.Mesh(new THREE.PlaneGeometry(11.4, 10.1), M.marble);
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0, P + 0.008, PLINTH_Z + 0.15);
    aisle.receiveShadow = true;
    temple.add(aisle);
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 7.35), std({ color: 0x8e4536, roughness: 0.82 }));
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, P + 0.014, 4.05);
    runner.receiveShadow = true;
    temple.add(runner);
    for (const sx of [-1, 1]) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 7.35), std({ color: 0xd8a55c, roughness: 0.5, metalness: 0.4 }));
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(sx * 1.16, P + 0.016, 4.05);
      temple.add(strip);
    }

    // ---- petals scattered down both sides of the runner ----
    {
      const geo = new THREE.CircleGeometry(1, 6);
      geo.rotateX(-Math.PI / 2);
      const petals = [];
      for (let i = 0; i < 120; i += 1) {
        const side = i % 2 ? 1 : -1;
        const s = 0.035 + rand() * 0.035;
        petals.push({
          x: side * (1.3 + rand() * 2.6),
          y: P + 0.022,
          z: 0.75 + rand() * 6.5,
          sx: s, sy: s * 0.4, sz: s * 1.3,
          ry: rand() * 6.28,
        });
      }
      // and a drift of petals across the altar step
      for (let i = 0; i < 40; i += 1) {
        const s = 0.035 + rand() * 0.03;
        petals.push({
          x: (rand() - 0.5) * 8.0,
          y: P + 0.022,
          z: 7.35 + rand() * 0.6,
          sx: s, sy: s * 0.4, sz: s * 1.3,
          ry: rand() * 6.28,
        });
      }
      temple.add(instanced(geo, M.marigold, petals, { cast: false }));
      temple.add(instanced(geo, M.petalWhite, petals.filter((_, i) => i % 9 === 0), { cast: false }));
    }

    // ---- six meditation mats, three down each side of the aisle ----
    {
      const spots = [
        [-2.95, 2.9], [-2.95, 4.7], [-2.95, 6.5],
        [2.95, 2.9], [2.95, 4.7], [2.95, 6.5],
      ];
      const bodies = [];
      const cushions = [];
      const rims = [];
      const knots = [];
      for (const [mx, mz] of spots) {
        bodies.push({ x: mx, y: P + 0.03, z: mz, sx: 1, sy: 1, sz: 1 });
        cushions.push({ x: mx, y: P + 0.085, z: mz, sx: 1, sy: 1, sz: 1 });
        rims.push({ x: mx, y: P + 0.06, z: mz, sx: 1, sy: 1, sz: 1 });
        knots.push({ x: mx + 0.5, y: P + 0.09, z: mz, sx: 1, sy: 1, sz: 1 });
        hall.mats.push({ x: mx, z: mz });
      }
      const matMat = std({ map: repeat(T.fabric, 3, 3), color: 0xc98a4e, roughness: 0.96 });
      temple.add(instanced(new THREE.CylinderGeometry(0.5, 0.52, 0.06, 22), matMat, bodies));
      // a soft stuffed cushion on each mat, so it reads as somewhere to sit. It
      // is kept low and flat: a tall dome swallowed the visitor's folded legs
      // and skirt right up to the sash when she sat down.
      temple.add(instanced(new THREE.SphereGeometry(0.48, 18, 10), matMat, cushions.map((c) => ({ ...c, sy: 0.1 }))));
      temple.add(instanced(new THREE.TorusGeometry(0.51, 0.024, 6, 26), std({ color: 0xe0b26a, roughness: 0.7 }), rims.map((r) => ({ ...r, rx: Math.PI / 2 })), { cast: false }));
      temple.add(instanced(new THREE.SphereGeometry(0.05, 8, 6), std({ color: 0xe0b26a, roughness: 0.7 }), knots, { cast: false }));
    }

    // ---- the lamps the visitor lights: a pair at the entry and a stand
    //      against each side wall, each with its own flames and halo ----
    {
      const flame = (x, y, z, s = 0.85) => {
        const mesh = new THREE.Mesh(
          new THREE.ConeGeometry(0.042, 0.13, 6),
          new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0 }),
        );
        mesh.position.set(x, y, z);
        temple.add(mesh);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.position.set(x, y + 0.02, z);
        glow.scale.setScalar(s);
        temple.add(glow);
        return { mesh, glow };
      };
      const cluster = (id, flames, x, y, z) => {
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.halo, color: 0xffb066, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(x, y, z);
        halo.scale.setScalar(2.6);
        temple.add(halo);
        hall.lampClusters[id] = { level: 0, flames, halo };
      };

      // the entry pair: small brass pedestal lamps, one each side of the aisle
      for (const sx of [-1, 1]) {
        const x = sx * 1.95, z = 1.15;
        temple.add(lathe([[0.22, 0], [0.24, 0.05], [0.12, 0.14], [0.07, 0.4]], 10, M.brass, { x, y: P, z }));
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 8), M.brass);
        pole.position.set(x, P + 0.72, z);
        temple.add(pole);
        temple.add(lathe([[0.2, 0], [0.21, 0.05], [0.08, 0.1]], 12, M.brass, { x, y: P + 1.16, z }));
        const flames = [flame(x, P + 1.34, z, 0.8)];
        cluster(sx < 0 ? 'lampGateW' : 'lampGateE', flames, x, P + 1.42, z);
        circle(x, z, 0.36, 1.6);
      }

      // the wall stands: three tiers of brass, taller than a person
      for (const sx of [-1, 1]) {
        const x = sx * 5.2, z = 3.0;
        temple.add(lathe([[0.3, 0], [0.32, 0.06], [0.18, 0.18], [0.1, 0.44]], 12, M.brass, { x, y: P, z }));
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 8), M.brass);
        pole.position.set(x, P + 0.95, z);
        temple.add(pole);
        const flames = [];
        for (let i = 0; i < 3; i += 1) {
          const y = P + 1.18 + i * 0.22;
          const r = 0.26 - i * 0.045;
          temple.add(lathe([[r, 0], [r + 0.02, 0.04], [r * 0.5, 0.08], [0.05, 0.1]], 12, M.brass, { x, y, z }));
          flames.push(flame(x + (i % 2 ? 0.09 : -0.09), y + 0.12, z + (i === 1 ? 0.09 : -0.04), 0.72));
        }
        cluster(sx < 0 ? 'lampWallW' : 'lampWallE', flames, x, P + 1.55, z);
        circle(x, z, 0.36, 2.4);
      }
    }

    // warm interior light
    const hallLight = new THREE.PointLight(0xffb070, 10, 15, 2);
    hallLight.position.set(0, P + 2.7, 4.6);
    temple.add(hallLight);
    hall.lamps.push(hallLight);
  }

  /* ------------------------------ bell garden ------------------------------ */

  const garden = new THREE.Group();
  scene.add(garden);
  const bellRig = { group: null, rope: null, swinging: 0 };

  {
    // ground bed with grass and moss
    const bed = new THREE.Mesh(new THREE.CircleGeometry(6.4, 24), M.moss);
    bed.rotation.x = -Math.PI / 2;
    bed.position.set(-12.4, 0.02, 2.4);
    bed.receiveShadow = true;
    garden.add(bed);

    // low stone edging around the bed
    for (let i = 0; i < 30; i += 1) {
      const a = (i / 30) * Math.PI * 2;
      if (a > 0.6 && a < 1.4) continue; // the path enters here
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.3), M.stoneWarm);
      block.position.set(-12.4 + Math.cos(a) * 6.35, 0.09, 2.4 + Math.sin(a) * 6.35);
      block.rotation.y = -a;
      block.castShadow = true;
      garden.add(block);
    }

    // stepping stones: a curve from the main path into the garden
    const stoneSpots = [];
    const curve = [
      [-8.3, 0.2], [-9.2, 0.9], [-10.1, 1.4], [-10.9, 1.9], [-11.2, 2.6],
      [-10.9, 3.4], [-10.2, 4.1], [-9.4, 4.6], [-8.6, 4.9],
    ];
    for (const [sx, sz] of curve) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 0.09, 9), M.carved);
      stone.position.set(sx, 0.055, sz);
      stone.rotation.y = rnd(0, 1);
      stone.scale.set(1, 1, 0.82);
      stone.receiveShadow = true;
      stone.castShadow = true;
      garden.add(stone);
      stoneSpots.push([sx, sz]);
    }

    // the bell pavilion
    const bx = -12.4, bz = 1.9;
    for (const [dx, dz] of [[-1.45, -1.15], [1.45, -1.15], [-1.45, 1.15], [1.45, 1.15]]) {
      const px = bx + dx, pz = bz + dz;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.44), M.carved);
      base.position.set(px, 0.12, pz);
      base.castShadow = true;
      garden.add(base);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.7, 0.28), M.carved);
      post.position.set(px, 1.5, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      garden.add(post);
      for (const y of [0.45, 1.4, 2.4]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.34), M.carved);
        band.position.set(px, y, pz);
        garden.add(band);
      }
      circle(px, pz, 0.3, 3.4);
    }
    // beams and a small hipped roof
    for (const dz of [-1.15, 1.15]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.22, 0.24), M.woodDark);
      beam.position.set(bx, 2.86, bz + dz);
      beam.castShadow = true;
      garden.add(beam);
    }
    for (const dx of [-1.45, 1.45]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 2.6), M.woodDark);
      beam.position.set(bx + dx, 2.98, bz);
      garden.add(beam);
    }
    {
      // tiled roof: two sloped planes plus a ridge beam
      const roofMat = std({ map: repeat(T.stone, 3, 2), color: 0x9c6a4c, roughness: 0.88 });
      for (const sx of [-1, 1]) {
        const slope = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 3.2), roofMat);
        slope.position.set(bx + sx * 0.95, 3.36, bz);
        slope.rotation.z = sx * 0.42;
        slope.castShadow = true;
        garden.add(slope);
      }
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 3.3), M.carvedDeep);
      ridge.position.set(bx, 3.78, bz);
      garden.add(ridge);
      // little corner finials
      for (const dz of [-1.6, 1.6]) {
        const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 6), M.carved);
        fin.position.set(bx, 3.98, bz + dz);
        garden.add(fin);
      }
    }

    // a small brass lamp hanging under the pavilion roof
    {
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.34, 5), M.bronze);
      chain.position.set(bx + 1.1, 2.9, bz - 1.0);
      garden.add(chain);
      const shade = lathe([[0.02, 0], [0.09, 0.04], [0.14, 0.16], [0.09, 0.18]], 10, M.brass);
      shade.position.set(bx + 1.1, 2.62, bz - 1.0);
      garden.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd29a }));
      bulb.position.set(bx + 1.1, 2.68, bz - 1.0);
      garden.add(bulb);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(bx + 1.1, 2.68, bz - 1.0);
      halo.scale.setScalar(1.2);
      garden.add(halo);
      const light = new THREE.PointLight(0xffb066, 4, 6, 2);
      light.position.set(bx + 1.1, 2.6, bz - 1.0);
      garden.add(light);
    }

    // the bronze bell, hung from a carved cross beam — this is the thing you ring
    const bellGroup = new THREE.Group();
    bellGroup.position.set(bx, 2.85, bz);
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6), M.bronze);
    hang.position.y = -0.2;
    bellGroup.add(hang);
    const bellShape = [];
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10;
      const r = 0.18 + Math.pow(t, 1.7) * 0.44;
      bellShape.push([r, -0.4 - t * 0.62]);
    }
    const bellBody = new THREE.Mesh(
      new THREE.LatheGeometry(bellShape.map(([r, y]) => new THREE.Vector2(r, y)), 26),
      M.bronze,
    );
    bellBody.castShadow = true;
    bellGroup.add(bellBody);
    // lip and decorative bands
    for (const [r, y, t] of [[0.62, -1.02, 0.02], [0.5, -0.78, 0.012], [0.35, -0.55, 0.01]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 26), M.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      bellGroup.add(ring);
    }
    // clapper
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), M.brass);
    clapper.position.y = -0.82;
    bellGroup.add(clapper);
    const clapperRod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), M.bronze);
    clapperRod.position.y = -0.6;
    bellGroup.add(clapperRod);
    garden.add(bellGroup);
    bellRig.group = bellGroup;

    // the rope: hangs from the clapper to hand height, with a tassel
    const ropeGroup = new THREE.Group();
    ropeGroup.position.set(bx, 0, bz + 0.02);
    const ropeLen = 1.95;
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, ropeLen, 6), std({ color: 0xa8825a, roughness: 0.95 }));
    rope.position.set(0, 2.72 - ropeLen / 2, 0.12);
    rope.castShadow = true;
    ropeGroup.add(rope);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 8), std({ color: 0x8d3f31, roughness: 0.9 }));
    tassel.position.set(0, 2.72 - ropeLen - 0.1, 0.12);
    ropeGroup.add(tassel);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), std({ color: 0x8d3f31, roughness: 0.9 }));
    knot.position.set(0, 2.72 - ropeLen, 0.12);
    ropeGroup.add(knot);
    garden.add(ropeGroup);
    bellRig.rope = ropeGroup;
    world.bellRope = ropeGroup;
    bellRig.ropeRestY = 0;
    circle(bx, bz + 0.3, 0.34, 2.9);

    // flower pedestal where the offering is laid
    const fx = -10.2, fz = 4.4;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.72, 0.9), M.carved);
    ped.position.set(fx, 0.36, fz);
    ped.castShadow = true;
    ped.receiveShadow = true;
    garden.add(ped);
    const bowl = lathe([[0.42, 0], [0.44, 0.06], [0.3, 0.14], [0.14, 0.18]], 16, M.brass, { x: fx, y: 0.72, z: fz });
    garden.add(bowl);
    for (const [dx, dz] of [[-0.4, -0.28], [0.4, -0.28], [-0.4, 0.28], [0.4, 0.28]]) {
      const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 6, 12), M.carvedDeep);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(fx + dx, 0.73, fz + dz);
      garden.add(rosette);
    }
    rect(fx - 0.65, fx + 0.65, fz - 0.55, fz + 0.55, 1.0);

    // the offering flowers that appear when placed
    const offering = new THREE.Group();
    offering.position.set(fx, 0.86, fz);
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const r = 0.16 + (i % 3) * 0.05;
      const flower = new THREE.Group();
      for (let p = 0; p < 5; p += 1) {
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), i % 3 === 0 ? M.petalWhite : M.marigold);
        const pa = (p / 5) * Math.PI * 2;
        petal.position.set(Math.cos(pa) * 0.05, 0, Math.sin(pa) * 0.05);
        petal.scale.set(1.1, 0.45, 1.1);
        flower.add(petal);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), M.gold);
      flower.add(core);
      flower.position.set(Math.cos(a) * r, 0.03 + (i % 2) * 0.04, Math.sin(a) * r);
      flower.rotation.y = a;
      offering.add(flower);
    }
    offering.visible = false;
    garden.add(offering);
    world.offering = offering;

    // flowering beds and shrubs
    const flowers = [];
    const stems = [];
    const leaves = [];
    const flowerColors = [M.marigold, M.hibiscus, M.petalWhite, M.hyacinth, M.petalPink];
    const beds = [
      [-14.6, -0.2, 2.6], [-10.2, -1.4, 1.9], [-15.2, 5.4, 2.2], [-10.1, 3.1, 1.45],
      [-13.4, 6.2, 1.5], [-9.4, 6.6, 1.2], [-11.4, -2.2, 1.4], [-15.6, 2.6, 1.3],
    ];
    for (const [cx, cz, radius] of beds) {
      const mound = new THREE.Mesh(blobGeometry(radius * 0.62, Math.floor(cx * 7)), M.leafDark);
      mound.position.set(cx, 0.12, cz);
      mound.scale.set(1.4, 0.42, 1.2);
      mound.receiveShadow = true;
      mound.castShadow = true;
      garden.add(mound);
      const count = Math.round(radius * 10);
      for (let i = 0; i < count; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * radius;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r * 0.9;
        const h = 0.22 + rand() * 0.5;
        stems.push({ x, y: h / 2 + 0.12, z, sx: 1, sy: h / 0.3, sz: 1, rx: rnd(-0.12, 0.12) });
        // a leaf tuft at the foot of each plant
        leaves.push({ x, y: 0.16, z, sx: 0.26, sy: 0.12, sz: 0.26, ry: rand() * 6 });
        const mat = flowerColors[Math.floor(rand() * flowerColors.length)];
        const blooms = 2 + (rand() < 0.5 ? 1 : 2);
        for (let b = 0; b < blooms; b += 1) {
          const ang = rand() * Math.PI * 2;
          const rad = blooms === 1 ? 0 : 0.09 + rand() * 0.1;
          flowers.push({
            mesh: mat,
            x: x + Math.cos(ang) * rad,
            y: h + 0.13 + rand() * 0.06,
            z: z + Math.sin(ang) * rad,
            s: 0.42 + rand() * 0.5,
            ry: rand() * 6.28,
          });
        }
      }
    }
    garden.add(instanced(new THREE.CylinderGeometry(0.012, 0.018, 0.3, 4), M.leafLight, stems, { cast: false }));
    // flowers by material, in batches
    const byMat = new Map();
    for (const f of flowers) {
      if (!byMat.has(f.mesh)) byMat.set(f.mesh, []);
      byMat.get(f.mesh).push({ x: f.x, y: f.y, z: f.z, sx: f.s, sy: f.s * 0.75, sz: f.s, ry: f.ry });
    }
    for (const [mat, items] of byMat) {
      garden.add(instanced(new THREE.SphereGeometry(0.1, 7, 5), mat, items, { cast: false }));
    }
    garden.add(instanced(new THREE.SphereGeometry(1, 6, 4), M.leaf, leaves, { cast: false }));

    // a temple tree (banyan-ish) at the corner of the garden
    {
      const tx = -16.2, tz = 3.4;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.62, 3.4, 9), std({ map: repeat(T.wood, 1, 2), color: 0x8a6b52, roughness: 0.95 }));
      trunk.position.set(tx, 1.7, tz);
      trunk.castShadow = true;
      garden.add(trunk);
      // aerial roots
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2 + 0.3;
        const rr = 0.6 + rand() * 1.1;
        const root = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.2, 5), M.woodDark);
        root.position.set(tx + Math.cos(a) * rr, 1.1, tz + Math.sin(a) * rr);
        root.rotation.z = rnd(-0.1, 0.1);
        garden.add(root);
      }
      for (let i = 0; i < 7; i += 1) {
        const cr = 1.5 + rand() * 0.9;
        const crown = new THREE.Mesh(blobGeometry(cr, 40 + i), i % 2 ? M.leaf : M.leafDark);
        const cx = tx + rnd(-1.6, 1.6);
        const cy = 3.6 + rnd(-0.3, 0.8);
        const cz = tz + rnd(-1.6, 1.6);
        crown.position.set(cx, cy, cz);
        crown.scale.y = 0.72;
        crown.castShadow = true;
        garden.add(crown);
        crownVolume(cx, cy, cz, cr, 0.72);
      }
      circle(tx, tz, 1.05);
    }
  }

  /* ------------------------------ lotus pond ------------------------------- */

  const pond = new THREE.Group();
  scene.add(pond);
  const pondInfo = { cx: 12.6, cz: 3.0, rx: 4.1, rz: 3.2, level: 0.17 };

  {
    const { cx, cz, rx, rz, level } = pondInfo;
    // sunken stone basin
    // a raised stone tank: the courtyard is flat, so the pool sits in a carved
    // kerb above it rather than being dug below the ground plane
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.42, 40, 1, true), M.stoneWarm);
    basin.position.set(cx, 0.21, cz);
    basin.scale.set(rx + 0.45, 1, rz + 0.45);
    basin.receiveShadow = true;
    pond.add(basin);
    // the carved lip runs right round the tank except at the west, where the
    // rim opens for the visitor to step up and reach the water; a closed ring
    // there cut straight across her legs and body
    const WEST_GAP = 0.29;
    const cap = new THREE.Mesh(
      new THREE.RingGeometry(1, 1.13, 48, 1, Math.PI + WEST_GAP, Math.PI * 2 - WEST_GAP * 2),
      M.carved,
    );
    cap.rotation.x = -Math.PI / 2;
    cap.position.set(cx, 0.43, cz);
    cap.scale.set(rx + 0.42, rz + 0.42, 1);
    cap.receiveShadow = true;
    pond.add(cap);
    const innerWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.34, 40, 1, true), std({ color: 0x7d5f4a, roughness: 0.9, side: THREE.BackSide }));
    innerWall.position.set(cx, 0.26, cz);
    innerWall.scale.set(rx + 0.02, 1, rz + 0.02);
    pond.add(innerWall);
    const pondFloor = new THREE.Mesh(new THREE.CircleGeometry(1, 32), std({ color: 0x22302b, roughness: 0.9 }));
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.set(cx, 0.03, cz);
    pondFloor.scale.set(rx + 0.1, rz + 0.1, 1);
    pond.add(pondFloor);

    // the water plane (custom reflective shader)
    const waterGeo = new THREE.CircleGeometry(1, 56);
    waterGeo.rotateX(-Math.PI / 2);
    const rippleTex = new THREE.CanvasTexture(rippleNormalCanvas());
    rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping;
    rippleTex.repeat.set(3.2, 2.6);
    rippleTex.colorSpace = THREE.NoColorSpace;

    const rtSize = { w: 1, h: 1 };
    const rt = new THREE.WebGLRenderTarget(256, 256, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const textureMatrix = new THREE.Matrix4();
    const mirrorCam = new THREE.PerspectiveCamera();
    mirrorCam.matrixWorldAutoUpdate = false;

    const waterMat = new THREE.ShaderMaterial({
      transparent: false,
      fog: false,
      uniforms: {
        uReflection: { value: rt.texture },
        uTextureMatrix: { value: textureMatrix },
        uTime: { value: 0 },
        uRippleTex: { value: rippleTex },
        uDeep: { value: new THREE.Color(0x2b464a) },
        uShallow: { value: new THREE.Color(0x6d8a7e) },
        uSunDir: { value: SUN_DIR },
        uSunColor: { value: new THREE.Color(0xffc089) },
        uSky: { value: new THREE.Color(0x8a6a84) },
        uFogColor: { value: new THREE.Color(0x6c5468) },
        uFogDensity: { value: 0.0165 },
        uTouch: { value: new THREE.Vector3(0, 0, -10) },
      },
      vertexShader: /* glsl */`
        uniform mat4 uTextureMatrix;
        varying vec4 vReflect;
        varying vec3 vWorld;
        varying vec2 vUv;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          vUv = uv;
          vReflect = uTextureMatrix * world;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uReflection;
        uniform sampler2D uRippleTex;
        uniform float uTime;
        uniform vec3 uDeep, uShallow, uSunDir, uSunColor, uSky, uFogColor;
        uniform float uFogDensity;
        uniform vec3 uTouch;
        varying vec4 vReflect;
        varying vec3 vWorld;
        varying vec2 vUv;

        void main() {
          vec2 flow = vec2(uTime * 0.012, uTime * 0.008);
          vec2 nUv = vWorld.xz * 0.16 + flow;
          vec3 n1 = texture2D(uRippleTex, nUv).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uRippleTex, nUv * 2.3 - flow * 1.7).xyz * 2.0 - 1.0;
          vec3 n = normalize(vec3((n1.x + n2.x * 0.6) * 0.22, 1.0, (n1.y + n2.y * 0.6) * 0.22));

          // a slow ring of ripples from the place last touched
          vec2 d = vWorld.xz - uTouch.xz;
          float dist = length(d);
          float touchAge = uTime - uTouch.z;
          float ring = sin(dist * 14.0 - touchAge * 7.0) * exp(-dist * 0.55) * exp(-touchAge * 1.1);
          n.x += normalize(d + 0.001).x * ring * 0.5;
          n.z += normalize(d + 0.001).y * ring * 0.5;

          vec3 viewDir = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 2.2);
          fres = mix(0.38, 0.95, fres);

          vec2 offs = n.xz * 0.06;
          vec3 refl = texture2DProj(uReflection, vReflect + vec4(offs * vReflect.w, 0.0, 0.0)).rgb;
          vec3 base = mix(uDeep, uShallow, 0.35 + 0.25 * n.x);
          vec3 col = mix(base, refl, clamp(fres + 0.26, 0.0, 1.0));

          // sun glint on the ripples
          vec3 halfV = normalize(normalize(uSunDir) + viewDir);
          float spec = pow(max(dot(n, halfV), 0.0), 180.0);
          col += uSunColor * spec * 1.6;

          // a faint warm sheen where the sky sits on the water
          col += uSky * 0.05;

          float fogF = 1.0 - exp(-uFogDensity * uFogDensity * length(cameraPosition - vWorld) * length(cameraPosition - vWorld));
          col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
          col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.set(cx, level, cz);
    water.scale.set(rx, 1, rz);
    pond.add(water);

    // A real planar reflection: the whole world is flipped through the water
    // plane and drawn once from the same camera, clipped so nothing below the
    // surface leaks in. The water then samples that image at its own screen
    // position, distorted by the ripple normals.
    const texBias = new THREE.Matrix4().set(
      0.5, 0, 0, 0.5,
      0, 0.5, 0, 0.5,
      0, 0, 0.5, 0.5,
      0, 0, 0, 1,
    );
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), level);
    world.beforeRender = (rendererRef, sceneRef, camera) => {
      const size = rendererRef.getDrawingBufferSize(new THREE.Vector2());
      const w = Math.max(96, Math.floor(size.x * 0.5));
      const h = Math.max(96, Math.floor(size.y * 0.5));
      if (rtSize.w !== w || rtSize.h !== h) {
        rt.setSize(w, h);
        rtSize.w = w;
        rtSize.h = h;
      }
      camera.updateMatrixWorld();
      const prevClip = rendererRef.clippingPlanes;
      const prevShadow = rendererRef.shadowMap.enabled;
      const currentTarget = rendererRef.getRenderTarget();

      // flip the world through the water plane
      sceneRef.scale.y = -1;
      sceneRef.position.y = 2 * level;
      sceneRef.updateMatrixWorld(true);
      water.visible = false;
      rendererRef.clippingPlanes = [clipPlane];
      rendererRef.shadowMap.enabled = false;

      rendererRef.setRenderTarget(rt);
      rendererRef.clear();
      rendererRef.render(sceneRef, camera);

      // restore
      sceneRef.scale.y = 1;
      sceneRef.position.y = 0;
      sceneRef.updateMatrixWorld(true);
      water.visible = true;
      rendererRef.clippingPlanes = prevClip;
      rendererRef.shadowMap.enabled = prevShadow;
      rendererRef.setRenderTarget(currentTarget);

      textureMatrix.copy(texBias).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    };

    world.pond = { water, material: waterMat, level, rt, sample: () => { const buf = new Uint8Array(4); renderer ? renderer.readRenderTargetPixels(rt, Math.floor(rt.width/2), Math.floor(rt.height/2), 1, 1, buf) : null; return Array.from(buf); } };

    // stone rim: carved blocks around the pool, open at the west
    for (let i = 0; i < 34; i += 1) {
      const a = (i / 34) * Math.PI * 2;
      if (Math.abs(a - Math.PI) < WEST_GAP) continue;
      const x = cx + Math.cos(a) * (rx + 0.42);
      const z = cz + Math.sin(a) * (rz + 0.42);
      const block = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.2, 0.44), M.carved);
      block.position.set(x, 0.53, z);
      block.rotation.y = -a + Math.PI / 2;
      block.castShadow = true;
      block.receiveShadow = true;
      pond.add(block);
    }
    // stone apron at the west: a low paving that hugs the tank wall, so the
    // visitor stands on stone where the path meets the pool and no grass shows
    // through between the path, the tank and the old raised landing
    {
      const apron = new THREE.Mesh(
        new THREE.RingGeometry(1, 1.35, 26, 1, Math.PI - 0.62, 1.24),
        M.floor,
      );
      apron.rotation.x = -Math.PI / 2;
      apron.position.set(cx, 0.03, cz);
      apron.scale.set(rx + 0.45, rz + 0.45, 1);
      apron.receiveShadow = true;
      pond.add(apron);
    }

    // lotus leaves
    const leaves = [];
    const leafFlowers = [];
    for (let i = 0; i < 46; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = Math.sqrt(rand());
      const x = cx + Math.cos(a) * r * (rx - 0.6);
      const z = cz + Math.sin(a) * r * (rz - 0.6);
      leaves.push({ x, y: level + 0.012, z, s: 0.4 + rand() * 0.45, ry: rand() * 6.28 });
    }
    const leafGeo = new THREE.CircleGeometry(1, 14, 0.28, Math.PI * 2 - 0.56);
    leafGeo.rotateX(-Math.PI / 2);
    pond.add(instanced(leafGeo, std({ color: 0x2f6144, roughness: 0.72, side: THREE.DoubleSide }), leaves, { cast: false }));
    // lily pads floating clear of the surface so they read from a distance
    {
      const pads = [];
      for (let i = 0; i < 14; i += 1) {
        const a = rand() * Math.PI * 2;
        const r = 0.25 + Math.sqrt(rand()) * 0.62;
        pads.push({
          x: cx + Math.cos(a) * r * (rx - 0.5),
          y: level + 0.04,
          z: cz + Math.sin(a) * r * (rz - 0.5),
          sx: 0.18 + rand() * 0.16, sy: 1, sz: 0.18 + rand() * 0.16, ry: rand() * 6.28,
        });
      }
      pond.add(instanced(new THREE.CircleGeometry(1, 12, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), std({ color: 0x4d8a62, roughness: 0.55, side: THREE.DoubleSide }), pads, { cast: false }));
    }

    // a few leaves raised just above the water, tinged lighter
    pond.add(instanced(leafGeo, std({ color: 0x4c7d51, roughness: 0.7, side: THREE.DoubleSide }), leaves.filter((_, i) => i % 4 === 0).map((l) => ({ ...l, y: level + 0.09, s: l.s * 0.6 })), { cast: false }));

    // lotus flowers: three rings of petals + a golden heart
    function lotus(x, z, s = 1, color = M.petalPink) {
      const g = new THREE.Group();
      for (let ring = 0; ring < 3; ring += 1) {
        const n = 7 - ring;
        for (let i = 0; i < n; i += 1) {
          const a = (i / n) * Math.PI * 2 + ring * 0.6;
          const petal = new THREE.Mesh(new THREE.SphereGeometry(0.062, 7, 6), color);
          petal.scale.set(0.42, 0.5 + ring * 0.1, 1.75);
          petal.position.set(Math.cos(a) * (0.09 + ring * 0.05), 0.12 + ring * 0.075, Math.sin(a) * (0.09 + ring * 0.05));
          petal.rotation.y = -a;
          petal.rotation.z = -0.6 - ring * 0.1;
          g.add(petal);
        }
      }
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), M.gold);
      heart.position.y = 0.15;
      g.add(heart);
      g.position.set(x, level + 0.02, z);
      g.scale.setScalar(s);
      return g;
    }
    for (let i = 0; i < 11; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 0.35 + rand() * 0.5;
      pond.add(lotus(cx + Math.cos(a) * r * rx, cz + Math.sin(a) * r * rz, 0.85 + rand() * 0.6, i % 4 === 0 ? M.petalWhite : M.petalPink));
    }
    // buds
    for (let i = 0; i < 6; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 0.3 + rand() * 0.6;
      const bud = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 7), M.petalPink);
      bud.position.set(cx + Math.cos(a) * r * rx, level + 0.16, cz + Math.sin(a) * r * rz);
      bud.rotation.z = rnd(-0.12, 0.12);
      pond.add(bud);
    }
    // reeds at the far shore
    const reedItems = [];
    for (let i = 0; i < 60; i += 1) {
      const a = rnd(-0.6, 0.9) + (rand() < 0.5 ? 0 : Math.PI);
      const rr = 0.92;
      const x = cx + Math.cos(a) * rr * rx, z = cz + Math.sin(a) * rr * rz;
      const h = 0.5 + rand() * 0.8;
      reedItems.push({ x, y: h / 2, z, sx: 1, sy: h, sz: 1, rz: rnd(-0.06, 0.06) });
    }
    pond.add(instanced(new THREE.CylinderGeometry(0.014, 0.022, 1, 4), std({ color: 0x6f7a4a, roughness: 0.95 }), reedItems, { cast: false }));

    // keep the character out of the water (the west opening stays walkable up
    // to the tank wall, so she can stop at the rim instead of stepping into it)
    rect(cx - rx - 0.45, cx + rx + 1, cz - rz - 0.4, cz + rz + 0.4, 0.6);
    circle(cx, cz, 0.1);

    // a couple of flat rocks with moss at the south shore
    for (const [x, z, s] of [[9.4, 6.2, 0.7], [14.6, 5.9, 0.9], [15.4, 0.4, 0.6]]) {
      const r = new THREE.Mesh(rockGeometry(s, 1, Math.floor(x * 13)), M.rock);
      r.position.set(x, s * 0.3, z);
      r.scale.y = 0.55;
      r.castShadow = true;
      r.receiveShadow = true;
      pond.add(r);
      rockCollider(r, 0.9);
    }
  }

  // b29: the pool and the ground round it, for the camera. From the west lane the
  // hall's wall is right behind the visitor's back while the water lies open in
  // front, so the follow camera needs to know both where the pool is and which
  // way the visitor is looking before it decides to step round her or over her.
  world.poolInfo = pondInfo;
  world.poolZone = (x, z) => x > 6.15 && x < 17.9 && z > -2.6 && z < 9.4;
  // 1 at the rim, 0 at the middle of the water: a cheap ellipse test
  world.overPool = (x, z) => {
    const { cx, cz, rx, rz } = pondInfo;
    const dx = (x - cx) / (rx - 0.35);
    const dz = (z - cz) / (rz - 0.35);
    return dx * dx + dz * dz < 1;
  };

  /* ------------------------------- overlook -------------------------------- */

  const overlook = new THREE.Group();
  scene.add(overlook);
  {
    const TOP = 1.25;
    // terrace platform
    const platform = new THREE.Mesh(new THREE.BoxGeometry(17.0, TOP, 7.4), M.stoneWarm);
    platform.position.set(0, TOP / 2, 17.2);
    platform.castShadow = true;
    platform.receiveShadow = true;
    overlook.add(platform);
    const deck = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 6.8), M.floor);
    deck.rotation.x = -Math.PI / 2;
    deck.position.set(0, TOP + 0.01, 17.2);
    deck.receiveShadow = true;
    overlook.add(deck);

    // the stair up from the temple court
    const steps = 6;
    for (let i = 0; i < steps; i += 1) {
      const h = (TOP * (i + 1)) / steps;
      const step = new THREE.Mesh(new THREE.BoxGeometry(5.2, h, 0.34), M.carved);
      step.position.set(0, h / 2, 12.35 + i * 0.3);
      step.castShadow = true;
      step.receiveShadow = true;
      overlook.add(step);
    }
    // cheek walls beside the stair
    for (const sx of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 2.1), M.stoneWarm);
      cheek.position.set(sx * 2.85, 0.45, 13.1);
      cheek.castShadow = true;
      overlook.add(cheek);
      rect(sx > 0 ? 2.55 : -3.15, sx > 0 ? 3.15 : -2.55, 12.0, 14.2, 1.0);
      // the front lip of the terrace either side of the stair is not climbable
      rect(sx > 0 ? 2.6 : -8.55, sx > 0 ? 8.55 : -2.6, 13.3, 13.75, 1.45);
      // and the two sides of the terrace drop away
      rect(sx * 8.5 - 0.12, sx * 8.5 + 0.12, 13.5, 20.5, 1.45);
    }

    // balustrade along the front edge and the two sides, with carved posts
    const railMat = M.carved;
    const posts = [];
    for (let x = -8.2; x <= 8.2; x += 1.35) posts.push({ x, y: TOP + 0.42, z: 20.4 });
    for (let z = 14.6; z <= 20.2; z += 1.35) {
      posts.push({ x: -8.2, y: TOP + 0.42, z });
      posts.push({ x: 8.2, y: TOP + 0.42, z });
    }
    overlook.add(instanced(new THREE.BoxGeometry(0.2, 0.84, 0.2), M.carved, posts));
    // posts caps
    overlook.add(instanced(new THREE.SphereGeometry(0.11, 8, 6), M.brass, posts.map((p) => ({ x: p.x, y: TOP + 0.9, z: p.z }))));
    // top rails
    for (const [w, d, x, z] of [[16.9, 0.14, 0, 20.4], [0.14, 6.0, -8.2, 17.4], [0.14, 6.0, 8.2, 17.4]]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), M.carved);
      rail.position.set(x, TOP + 0.78, z);
      rail.castShadow = true;
      overlook.add(rail);
    }
    // low parapet panels under the rails
    for (const [w, d, x, z] of [[16.6, 0.16, 0, 20.4], [0.16, 5.8, -8.2, 17.5], [0.16, 5.8, 8.2, 17.5]]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.62, d), M.stoneWarm);
      p.position.set(x, TOP + 0.24, z);
      p.receiveShadow = true;
      overlook.add(p);
    }
    rect(-8.5, 8.5, 20.2, 20.7, 2.35, 0, { cam: false });
    rect(-8.5, -8.0, 14.4, 20.5, 2.35, 0, { cam: false });
    rect(8.0, 8.5, 14.4, 20.5, 2.35, 0, { cam: false });

    // two lamp pillars framing the view
    for (const sx of [-1, 1]) {
      const x = sx * 6.6, z = 17.6;
      const base = lathe([[0.42, 0], [0.44, 0.1], [0.3, 0.24], [0.16, 0.3]], 10, M.carvedDeep, { x, y: TOP, z });
      overlook.add(base);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 2.4, 8), M.stoneWarm);
      post.position.set(x, TOP + 1.5, z);
      post.castShadow = true;
      overlook.add(post);
      const lanternHead = lathe([[0.06, 0], [0.4, 0.08], [0.34, 0.42], [0.1, 0.55], [0.03, 0.6]], 8, M.brass);
      lanternHead.position.set(x, TOP + 2.7, z);
      lanternHead.castShadow = true;
      overlook.add(lanternHead);
      const glowBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd29a }));
      glowBall.position.set(x, TOP + 3.05, z);
      overlook.add(glowBall);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb266, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(x, TOP + 3.05, z);
      halo.scale.setScalar(2.0);
      overlook.add(halo);
      const light = new THREE.PointLight(0xffb877, 11, 11, 2);
      light.position.set(x, TOP + 2.9, z);
      overlook.add(light);
      world.lamps.push({ x, y: TOP + 3.05, z, color: 0xffb266, size: 1.4 });
      circle(x, z, 0.4, 4.4, 0, { cam: false });
    }

    // a bench turned toward the ridges
    {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.6), M.carved);
      seat.position.y = 0.46;
      seat.castShadow = true;
      g.add(seat);
      for (const sx of [-0.85, 0.85]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.46, 0.5), M.stoneWarm);
        leg.position.set(sx, 0.23, 0);
        leg.castShadow = true;
        g.add(leg);
      }
      g.position.set(0, TOP, 19.0);
      g.rotation.y = Math.PI;
      overlook.add(g);
      rect(-1.2, 1.2, 18.6, 19.4, 2.25);
      world.terraceBench = { x: 0, z: 19.0, y: TOP, seatY: TOP + 0.54 };
    }

    // hanging bells at the terrace corners (chime in the breeze)
    for (const sx of [-1, 1]) {
      const x = sx * 3.4, z = 16.2;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), M.woodDark);
      frame.position.set(x, TOP + 0.7, z);
      overlook.add(frame);
    }

    // stone cliff face below the front edge, so the terrace reads as a hill
    const cliff = new THREE.Mesh(new THREE.BoxGeometry(17.2, 4.4, 2.4), M.rock);
    cliff.position.set(0, -1.2, 21.0);
    cliff.receiveShadow = true;
    overlook.add(cliff);
  }

  /* --------------------------------- paths --------------------------------- */

  {
    // main axis walk from the forecourt gate to the temple steps
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 14.4), M.path);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.016, -9.2);
    strip.receiveShadow = true;
    scene.add(strip);

    // side walks around the hall to the terrace stairs
    function pathQuad(points, width, material) {
      const verts = [];
      for (let i = 0; i < points.length - 1; i += 1) {
        const [x0, z0] = points[i];
        const [x1, z1] = points[i + 1];
        const dx = x1 - x0, dz = z1 - z0;
        const len = Math.hypot(dx, dz) || 1;
        const nx = (-dz / len) * (width / 2), nz = (dx / len) * (width / 2);
        verts.push(
          x0 + nx, 0, z0 + nz, x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz,
          x0 + nx, 0, z0 + nz, x1 - nx, 0, z1 - nz, x0 - nx, 0, z0 - nz,
        );
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, material);
      m.position.y = 0.026;
      m.receiveShadow = true;
      return m;
    }
    const leftCurve = [[-2.2, -1.4], [-4.2, -0.9], [-6.0, 0.4], [-7.1, 2.4], [-7.4, 5.2], [-7.3, 9.0], [-6.6, 11.2], [-4.4, 12.1], [-1.8, 12.4]];
    const rightCurve = [[2.2, -1.4], [4.2, -0.9], [6.0, 0.4], [7.1, 2.4], [7.4, 5.2], [7.3, 9.0], [6.6, 11.2], [4.4, 12.1], [1.8, 12.4]];
    scene.add(pathQuad(leftCurve, 1.7, M.path));
    scene.add(pathQuad(rightCurve, 1.7, M.path));

    // garden branch and pond branch
    scene.add(pathQuad([[-6.3, 0.6], [-8.0, 0.4], [-9.0, 0.5], [-9.8, 1.0]], 1.6, M.path));
    scene.add(pathQuad([[6.3, 0.6], [8.0, 0.6], [8.6, 1.4], [8.6, 2.6]], 1.6, M.path));

    // small warm guide lights set into the path edges
    const dotGeo = new THREE.CircleGeometry(0.075, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffb877, transparent: true, opacity: 0.5 });
    const dots = [];
    for (let z = -16; z <= 11; z += 2.4) {
      dots.push({ x: -1.9, y: 0.022, z, rx: -Math.PI / 2 });
      dots.push({ x: 1.9, y: 0.022, z, rx: -Math.PI / 2 });
    }
    for (const [px, pz] of [[-7.4, 3.2], [-7.4, 7.2], [7.4, 3.2], [7.4, 7.2], [-4.6, 12.0], [4.6, 12.0]]) {
      dots.push({ x: px, y: 0.022, z: pz, rx: -Math.PI / 2 });
    }
    scene.add(instanced(dotGeo, dotMat, dots, { cast: false }));
  }

  /* ------------------------- the field walk (b28) --------------------------- */
  // Past the courtyard kerb the grass used to run to the rock rim with nothing to
  // walk to: the visitor's photo of the sandstone edge ended in the dark.
  // b28 opens the meadow in front of the temple — a stone-set path out of both
  // south corners of the courtyard, a ring round a field with a brook and
  // stepping stones, a pipal rest, a small field shrine, and a bench at the far
  // edge looking back up at the tower and its crown.

  // The path is laid out first, without a single call to the shared `rand()`, so
  // every tree, rock and boulder above keeps the place it has always had.
  let fseed = 20261205;
  const frand = () => {
    fseed = (Math.imul(fseed, 1664525) + 1013904223) >>> 0;
    return fseed / 4294967296;
  };
  const frnd = (a, b) => a + frand() * (b - a);

  const BROOK = {
    z: (x) => -27.4 + Math.sin(x * 0.17) * 1.05 + Math.sin(x * 0.061 + 0.8) * 0.55,
    w: (x) => 1.62 + Math.sin(x * 0.21 + 1.3) * 0.34,
    minX: -17.6,
    maxX: 17.6,
    spots: [-13.2, 7.4],     // where the path crosses on stepping stones
  };

  const RING = [
    [-5.20, -17.05], [-6.30, -19.40], [-7.10, -21.10], [-8.40, -22.80],
    [-11.20, -23.60], [-13.00, -25.20], [-13.20, -27.40], [-12.60, -29.20],
    [-10.20, -30.60], [-6.20, -31.00], [-2.40, -31.20], [2.20, -31.05],
    [5.40, -29.40], [7.40, -27.40], [7.60, -23.60], [6.40, -20.40], [5.20, -17.05],
  ];
  const SPUR = [[7.60, -23.60], [4.60, -23.10], [2.20, -23.30], [0.60, -23.60]];
  const ringCurve = new THREE.CatmullRomCurve3(
    RING.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.35,
  );
  const spurCurve = new THREE.CatmullRomCurve3(
    SPUR.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.35,
  );
  const pathPts = [];
  for (let i = 0; i < 210; i += 1) pathPts.push(ringCurve.getPoint(i / 210));
  for (let i = 0; i < 34; i += 1) pathPts.push(spurCurve.getPoint(i / 34));
  const nearestPath = (x, z) => {
    let best = 99;
    for (const p of pathPts) {
      const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const PLAZA = { x: -10.30, z: -30.40, r: 2.35 };
  const shrineAt = { x: 0.55, z: -23.55 };

  // -- the stone-set path: one ribbon of paving along the ring and the spur,
  //    so the way through the meadow reads as a path and not as scattered tiles.
  //    It stops at the brook: the way across is five stones, not pavement.
  {
    const buildStrip = (pts, width, vScale) => {
      if (pts.length < 2) return null;
      const verts = [];
      const uvs = [];
      const idx = [];
      let v = 0;
      for (let i = 0; i < pts.length; i += 1) {
        const p = pts[i];
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(pts.length - 1, i + 1)];
        let nx = -(b.z - a.z), nz = (b.x - a.x);
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const hw = (width / 2) * (1 + Math.sin(i * 1.7) * 0.045);
        verts.push(p.x + nx * hw, 0.018, p.z + nz * hw);
        verts.push(p.x - nx * hw, 0.018, p.z - nz * hw);
        if (i > 0) v += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const vv = v / vScale;
        uvs.push(0, vv, 1, vv);
        if (i > 0) {
          const q = (i - 1) * 2;
          idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, std({
        map: repeat(T.paving, 1, 1), color: 0xe8c9a2, roughness: 0.95,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
      mesh.receiveShadow = true;
      return mesh;
    };
    const atCrossing = (p) => BROOK.spots.some((sx) => Math.abs(p.x - sx) < 1.15
      && Math.abs(p.z - BROOK.z(p.x)) < BROOK.w(p.x) * 0.5 + 0.95);

    const ringPts = [];
    const N = Math.max(60, Math.round(ringCurve.getLength() / 0.5));
    for (let i = 0; i <= N; i += 1) ringPts.push(ringCurve.getPoint((i % N) / N));
    const runs = [];
    let cur = [];
    for (const p of ringPts) {
      if (atCrossing(p)) { if (cur.length > 2) runs.push(cur); cur = []; } else cur.push(p);
    }
    if (cur.length > 2) runs.push(cur);
    for (const run of runs) {
      const m = buildStrip(run, 1.75, 1.55);
      if (m) scene.add(m);
    }
    const spurPts = [];
    for (let i = 0; i <= 40; i += 1) spurPts.push(spurCurve.getPoint(i / 40));
    const spurMesh = buildStrip(spurPts, 1.45, 1.55);
    if (spurMesh) scene.add(spurMesh);

    // the plaza under the pipal: a worn round floor of the same stone
    const centre = new THREE.Mesh(new THREE.CylinderGeometry(PLAZA.r, PLAZA.r * 1.02, 0.05, 30), std({
      map: repeat(T.paving, 2, 2), color: 0xe6c7a0, roughness: 0.95,
    }));
    centre.position.set(PLAZA.x, 0.02, PLAZA.z);
    centre.receiveShadow = true;
    scene.add(centre);
    // a ring of set stone round its edge, so the plaza has a built rim
    const rim = new THREE.Mesh(new THREE.RingGeometry(PLAZA.r - 0.02, PLAZA.r + 0.26, 40), std({ color: 0xd6b291, roughness: 0.96 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(PLAZA.x, 0.027, PLAZA.z);
    rim.receiveShadow = true;
    scene.add(rim);
  }

  // -- the brook: a shallow stream across the meadow, with a stone bed --
  {
    const segs = 60;
    const verts = [];
    const uvs = [];
    for (let i = 0; i < segs; i += 1) {
      const x0 = BROOK.minX + (i / segs) * (BROOK.maxX - BROOK.minX);
      const x1 = BROOK.minX + ((i + 1) / segs) * (BROOK.maxX - BROOK.minX);
      const a0 = BROOK.z(x0), a1 = BROOK.z(x1);
      const w0 = BROOK.w(x0), w1 = BROOK.w(x1);
      verts.push(x0, 0.012, a0 - w0, x1, 0.012, a1 - w1, x1, 0.012, a1 + w1);
      verts.push(x0, 0.012, a0 - w0, x1, 0.012, a1 + w1, x0, 0.012, a0 + w0);
      uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */`
        varying vec3 vW;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec3 vW;
        void main() {
          vec3 view = normalize(cameraPosition - vW);
          float fres = pow(1.0 - clamp(view.y, 0.0, 1.0), 2.0);
          float a = sin(vW.x * 2.4 + uTime * 1.1) * sin(vW.z * 3.4 - uTime * 1.6);
          float b = sin(vW.x * 6.1 - uTime * 2.2 + vW.z * 4.0);
          vec3 col = mix(vec3(0.10, 0.115, 0.155), vec3(0.96, 0.63, 0.55), 0.40 + 0.46 * fres);
          col += vec3(1.0, 0.84, 0.58) * smoothstep(0.55, 1.0, a * 0.55 + b * 0.45) * 0.34;
          col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
          gl_FragColor = vec4(col, 0.95);
        }`,
    });
    const brook = new THREE.Mesh(geo, mat);
    brook.frustumCulled = false;
    scene.add(brook);
    world.updates.push((dt, t) => { mat.uniforms.uTime.value = t; });
    world.brook = mat;

    // its bed: dark wet pebbles along both banks, set in a line rather than
    // thrown about; and two courses of flat stones holding the water in
    const pebbles = [];
    for (let i = 0; i < 150; i += 1) {
      const x = frnd(BROOK.minX, BROOK.maxX);
      const side = frand() < 0.5 ? -1 : 1;
      const z = BROOK.z(x) + side * (BROOK.w(x) * 0.5 + frnd(-0.02, 0.30));
      pebbles.push({ x, y: frnd(0.005, 0.02), z, ry: frnd(0, 6.2), s: frnd(0.45, 0.95) });
    }
    scene.add(instanced(new THREE.IcosahedronGeometry(0.11, 0), M.rock, pebbles, { cast: false }));

    const banks = [];
    for (let i = 0; i < 2; i += 1) {
      for (let x = BROOK.minX + 0.5; x < BROOK.maxX; x += 0.55) {
        const side = i ? 1 : -1;
        const tan = (BROOK.z(x + 0.2) - BROOK.z(x - 0.2)) / 0.4;
        banks.push({
          x: x + frnd(-0.04, 0.04), y: 0.035,
          z: BROOK.z(x) + side * (BROOK.w(x) * 0.5 + 0.14),
          ry: Math.atan(tan) + frnd(-0.06, 0.06), s: frnd(0.86, 1.02),
        });
      }
    }
    scene.add(instanced(new THREE.BoxGeometry(0.44, 0.13, 0.30), std({ color: 0xb99c7f, roughness: 0.98 }), banks, { cast: false }));

    const steps = [];
    for (const sx of BROOK.spots) {
      for (let k = -2; k <= 2; k += 1) {
        const z = BROOK.z(sx) + k * 0.68;
        steps.push({ x: sx + frnd(-0.14, 0.14), y: 0.04, z, ry: frnd(-0.28, 0.28), s: frnd(0.90, 1.04) });
      }
    }
    scene.add(instanced(new THREE.CylinderGeometry(0.44, 0.48, 0.10, 9), M.carved, steps, { cast: false }));

    // the brook is not for wading: it is fenced off either side of the crossings
    // (the camera looks straight over it — `cam: false`)
    const band = [BROOK.minX - 1, BROOK.spots[0] - 1.25, BROOK.spots[0] + 1.25, BROOK.spots[1] - 1.3, BROOK.spots[1] + 1.3, BROOK.maxX + 1];
    for (let i = 0; i < band.length; i += 2) {
      rect(band[i], band[i + 1], BROOK.z(0) - 2.6, BROOK.z(0) + 2.6, 0.42, 0, { cam: false });
    }
  }

  // -- grass and reeds: the meadow's own weather --
  {
    // Low shrubs along the walls, the tree feet and the brook banks. A field of
    // pale grass blades read as a yard of little tents in this light, so the
    // meadow keeps soft dark clumps instead — and the light pools under the
    // lamps (below) do the rest.
    const bushes = [];
    const put = (x, z, s) => {
      if (nearestPath(x, z) < 1.25) return;
      if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 0.5) return;
      if (Math.abs(z - BROOK.z(x)) < BROOK.w(x) * 0.5 + 0.45) return;
      bushes.push({ x, y: 0.10 * s, z, ry: frnd(0, 6.2), rx: frnd(-0.2, 0.2), s });
    };
    for (let i = 0; i < 70; i += 1) put(frnd(-16.6, 16.6), frnd(-33.0, -32.0), frnd(0.7, 1.3));
    for (let i = 0; i < 34; i += 1) put(frnd(-16.8, -15.4), frnd(-32.5, -19.4), frnd(0.8, 1.4));
    for (let i = 0; i < 34; i += 1) put(frnd(15.2, 16.8), frnd(-32.5, -19.4), frnd(0.8, 1.4));
    for (let i = 0; i < 46; i += 1) {
      const x = frnd(-16.0, 16.0);
      const side = frand() < 0.5 ? -1 : 1;
      put(x, BROOK.z(x) + side * (BROOK.w(x) * 0.5 + frnd(0.55, 1.5)), frnd(0.55, 1.0));
    }
    for (let i = 0; i < 40; i += 1) put(frnd(-16.4, 16.4), frnd(-32.8, -29.4), frnd(0.5, 1.1));
    const bushGeo = new THREE.IcosahedronGeometry(0.42, 0);
    bushGeo.scale(1, 0.62, 1);
    scene.add(instanced(bushGeo, std({ color: 0x4f6342, roughness: 1 }), bushes, { cast: false }));

    const reeds = [];
    for (let i = 0; i < 190; i += 1) {
      const x = frnd(-16.5, 16.5);
      const side = frand() < 0.5 ? -1 : 1;
      const z = BROOK.z(x) + side * (BROOK.w(x) * 0.5 + frnd(0.02, 0.62));
      reeds.push({ x, y: 0.42, z, ry: frnd(-0.1, 0.1), rz: frnd(-0.16, 0.16), s: frnd(0.7, 1.35) });
    }
    scene.add(instanced(new THREE.CylinderGeometry(0.012, 0.026, 0.92, 3), std({ color: 0x6f7350, roughness: 1 }), reeds, { cast: false }));
  }

  // -- the field's edge: a dry-stone wall along the rim, so the meadow ends on
  //    purpose instead of stopping at an invisible line --
  {
    const wall = [];
    const lay = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.ceil(len / 0.46);
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const rows = 2 + (i % 3 === 0 ? 1 : 0);
        for (let r = 0; r < rows; r += 1) {
          wall.push({
            x: x0 + (x1 - x0) * t + frnd(-0.05, 0.05),
            y: 0.14 + r * 0.26,
            z: z0 + (z1 - z0) * t + frnd(-0.05, 0.05),
            ry: Math.atan2(x1 - x0, z1 - z0) + frnd(-0.12, 0.12),
            rz: frnd(-0.06, 0.06), s: frnd(0.82, 1.18),
          });
        }
      }
    };
    lay(-17.0, -33.1, 16.9, -33.1);
    lay(-17.0, -33.1, -17.0, -22.6);
    lay(-17.0, -22.6, -17.0, -18.2);
    lay(16.9, -33.1, 16.9, -22.4);
    lay(16.9, -22.4, 16.9, -18.2);
    scene.add(instanced(new THREE.BoxGeometry(0.48, 0.26, 0.34), std({ map: repeat(T.stone, 1, 1), color: 0xd9b48f, roughness: 0.97 }), wall, { cast: false }));

    // b31: the wall is what the meadow ends on, so it has to be more than a
    // picture. The boundary sat 0.4 m inside the walking bounds with nothing
    // solid under it, and the visitor walked straight in and stood buried to the
    // chest in its stones before coming out the far side — the note that came
    // with the recording. One band along each run, three stones high, and
    // `cam: false` so the lens still sees over it (the bench at the far edge is
    // looked at from behind the wall).
    const WALL_TOP = 0.82;
    const WALL_HALF = 0.24;
    rect(-17.0 - WALL_HALF, 16.9 + WALL_HALF, -33.1 - WALL_HALF, -33.1 + WALL_HALF, WALL_TOP, 0, { cam: false });
    rect(-17.0 - WALL_HALF, -17.0 + WALL_HALF, -33.1 - WALL_HALF, -18.2 + WALL_HALF, WALL_TOP, 0, { cam: false });
    rect(16.9 - WALL_HALF, 16.9 + WALL_HALF, -33.1 - WALL_HALF, -18.2 + WALL_HALF, WALL_TOP, 0, { cam: false });
  }

  // -- the pipal: the rest at the far corner of the field --
  const pipal = { x: -11.90, z: -31.50, r: 1.95 };
  {
    const bark = std({ map: repeat(T.wood, 1, 2), color: 0x7b5b45, roughness: 0.95 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 3.9, 9), bark);
    trunk.position.set(pipal.x, 1.95, pipal.z);
    trunk.castShadow = true;
    scene.add(trunk);
    circle(pipal.x, pipal.z, 0.58);
    // the crown sits high and wide: it shades the rest without hanging into the
    // view of anyone sitting on the plaza under it
    for (let i = 0; i < 4; i += 1) {
      const cr = 1.6 + frand() * 0.7;
      const cx = pipal.x + frnd(-0.9, 0.9);
      const cy = 4.1 + frnd(0, 0.8);
      const cz = pipal.z + frnd(-0.9, 0.9);
      const crown = new THREE.Mesh(blobGeometry(cr, 930 + i), i % 2 ? M.leaf : M.leafDark);
      crown.position.set(cx, cy, cz);
      crown.scale.y = 0.74;
      crown.castShadow = true;
      crown.receiveShadow = true;
      scene.add(crown);
      crownVolume(cx, cy, cz, cr, 0.74);
    }
    // a stone ring of diyas round the plaza, and a seat at its south side
    const ringLamps = [];
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + 0.4;
      ringLamps.push({ x: PLAZA.x + Math.cos(a) * (PLAZA.r - 0.16), y: 0.16, z: PLAZA.z + Math.sin(a) * (PLAZA.r - 0.16) });
    }
    scene.add(instanced(new THREE.BoxGeometry(0.18, 0.30, 0.18), M.stoneWarm, ringLamps, { cast: false }));
  }

  // -- the field shrine: a small carved pillar with a lamp, and a low wall --
  {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.24, 1.2), M.carved);
    base.position.set(shrineAt.x, 0.12, shrineAt.z);
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.9), M.stoneWarm);
    step.position.set(shrineAt.x, 0.30, shrineAt.z);
    g.add(step);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.15, 0.44), M.carved);
    pillar.position.set(shrineAt.x, 0.95, shrineAt.z);
    pillar.castShadow = true;
    g.add(pillar);
    // a niche with a flame inside, and a brass cap
    const niche = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.40, 0.06), std({ color: 0x5d3a2a, roughness: 0.9 }));
    niche.position.set(shrineAt.x, 1.06, shrineAt.z - 0.23);
    g.add(niche);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.34, 4), M.carved);
    cap.position.set(shrineAt.x, 1.70, shrineAt.z);
    cap.rotation.y = Math.PI / 4;
    cap.castShadow = true;
    g.add(cap);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.10, 8, 6), M.brass);
    finial.position.set(shrineAt.x, 1.94, shrineAt.z);
    g.add(finial);
    scene.add(g);
    circle(shrineAt.x, shrineAt.z, 0.72, 2.0);

    // the offering bowl at its feet, and a low stone bench beside it
    const bowl = lathe([[0.30, 0], [0.32, 0.05], [0.24, 0.18], [0.30, 0.30], [0.26, 0.34]], 14, M.brass, { x: shrineAt.x + 0.95, y: 0.02, z: shrineAt.z + 0.30 });
    scene.add(bowl);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.46), M.carved);
    seat.position.set(shrineAt.x - 1.5, 0.42, shrineAt.z + 0.10);
    seat.castShadow = true;
    scene.add(seat);
    for (const sx of [-0.66, 0.66]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.40, 0.34), M.stoneWarm);
      leg.position.set(shrineAt.x - 1.5 + sx, 0.20, shrineAt.z + 0.10);
      scene.add(leg);
    }
    rectAt(shrineAt.x - 1.5, shrineAt.z + 0.10, 1.7, 0.46, 0, 0.5);
  }

  // -- the bench at the far edge, facing back up at the temple --
  const fieldBench = { x: 2.35, z: -32.10 };
  {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 0.56), M.carved);
    seat.position.set(fieldBench.x, 0.46, fieldBench.z);
    seat.castShadow = true;
    seat.receiveShadow = true;
    scene.add(seat);
    // backless, like the pool benches: the view from behind it is the point
    for (const sx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.44), M.stoneWarm);
      leg.position.set(fieldBench.x + sx, 0.22, fieldBench.z);
      leg.castShadow = true;
      scene.add(leg);
    }
    rectAt(fieldBench.x, fieldBench.z, 2.4, 0.62, 0, 0.9);
  }

  // -- diya posts along the path: a small stone shaft with a clay lamp on top.
  //    Every one is lit by the time the visitor walks out here; their flames are
  //    one Points cloud, so the whole meadow of light costs a single draw.
  const fieldLamps = [];
  {
    const spots = [
      [-6.86, -18.9], [-8.62, -21.3], [-11.9, -23.2], [-13.6, -26.2],
      [-13.0, -29.6], [-8.3, -31.5], [-3.6, -32.0], [1.0, -32.1],
      [4.2, -30.6], [7.1, -28.6], [8.5, -25.4], [8.0, -21.4], [6.2, -18.8],
      [2.4, -22.2], [0.0, -22.9], [-1.6, -21.0], [-3.4, -19.4],
    ];
    const posts = [];
    for (const [x, z] of spots) {
      const y = 0;
      posts.push({ x, y: 0.34, z, s: 1 });
      fieldLamps.push({ x, y: 0.86, z, seed: frand() * 6.28, base: 0.86 });
      circle(x, z, 0.16, 0.9, 0, { cam: false });
    }
    scene.add(instanced(new THREE.CylinderGeometry(0.075, 0.10, 0.68, 6), M.stoneWarm, posts, { cast: false }));
    const cups = posts.map((p) => ({ x: p.x, y: 0.74, z: p.z, s: 1 }));
    const cupGeo = new THREE.LatheGeometry([[0.17, 0], [0.19, 0.05], [0.10, 0.13], [0.13, 0.16]].map(([r, h]) => new THREE.Vector2(r, h)), 10);
    scene.add(instanced(cupGeo, M.terra, cups, { cast: false }));

    const N = fieldLamps.length;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    fieldLamps.forEach((l, i) => { pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.z; seed[i] = l.seed; });
    const fgeo = new THREE.BufferGeometry();
    fgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    fgeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const fmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTex: { value: T.glow }, uTime: { value: 0 }, uScale: { value: 800 } },
      vertexShader: /* glsl */`
        attribute float aSeed;
        uniform float uTime, uScale;
        varying float vG;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float flick = 0.74 + 0.26 * sin(uTime * 3.1 + aSeed * 4.0) * sin(uTime * 1.3 + aSeed);
          vG = flick;
          gl_PointSize = (0.5 * uScale * flick) / max(1.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying float vG;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.78, 0.46), c.a * vG * 0.95);
        }`,
    });
    const pts = new THREE.Points(fgeo, fmat);
    pts.frustumCulled = false;
    scene.add(pts);
    world.fieldFlames = fmat;

    // warm pools of light on the grass under every lamp: one instanced quad,
    // additive, so eighteen lamps cost a single draw and never sort wrong
    const poolGeo = new THREE.PlaneGeometry(3.6, 3.6);
    poolGeo.rotateX(-Math.PI / 2);
    const pools = posts.map((p) => ({ x: p.x, y: 0.035, z: p.z, s: frnd(0.85, 1.15) }));
    pools.push({ x: shrineAt.x, y: 0.035, z: shrineAt.z + 0.2, s: 1.9 });
    pools.push({ x: PLAZA.x, y: 0.04, z: PLAZA.z, s: 1.7 });
    const poolMat = new THREE.MeshBasicMaterial({
      map: T.glow, color: 0xffa058, transparent: true, opacity: 0.40,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const poolMesh = instanced(poolGeo, poolMat, pools, { cast: false, receive: false });
    poolMesh.renderOrder = 2;
    scene.add(poolMesh);
    world.updates.push((dt, t, camera) => {
      fmat.uniforms.uTime.value = t;
      if (camera) fmat.uniforms.uScale.value = (renderer.domElement.height * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
    });
  }

  // -- a few more trees round the meadow, so the far side is not bare grass --
  for (const [x, z, s] of [[-15.2, -24.0, 1.05], [13.4, -24.6, 0.95], [-6.6, -32.4, 0.9], [10.6, -32.0, 0.85], [15.0, -19.6, 0.9]]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.20 * s, 0.30 * s, 2.9 * s, 7), std({ map: repeat(T.wood, 1, 2), color: 0x7f6049, roughness: 0.95 }));
    trunk.position.set(x, 1.45 * s, z);
    trunk.castShadow = true;
    scene.add(trunk);
    for (let b = 0; b < 3; b += 1) {
      const cr = (1.05 + frand() * 0.75) * s;
      const cx = x + frnd(-0.8, 0.8);
      const cy = (2.8 + frnd(0, 0.9)) * s;
      const cz = z + frnd(-0.8, 0.8);
      const crown = new THREE.Mesh(blobGeometry(cr, 1200 + b), b === 0 ? M.leafDark : M.leaf);
      crown.position.set(cx, cy, cz);
      crown.scale.y = 0.86;
      crown.castShadow = true;
      scene.add(crown);
      crownVolume(cx, cy, cz, cr, 0.86);
    }
    circle(x, z, 0.42 * s);
  }

  world.field = { ring: RING, plaza: PLAZA, shrine: shrineAt, bench: fieldBench, pipal, brook: BROOK, nearestPath };

  /* ------------------------- trees, rocks, fireflies ------------------------ */

  {
    const trees = [
      [-15.8, -6.4, 1.15], [-13.2, -9.8, 0.9], [15.6, -7.2, 1.05], [13.4, -11.6, 0.85],
      [-16.4, 9.6, 1.0], [16.2, 9.0, 0.95], [-11.8, -13.4, 0.8], [11.6, -14.2, 0.85],
      [-15.6, 13.4, 0.9], [15.8, 13.6, 0.85], [-6.4, -15.8, 0.7], [6.2, -16.0, 0.72],
    ];
    for (const [x, z, s] of trees) {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * s, 0.34 * s, 3.0 * s, 8), std({ map: repeat(T.wood, 1, 2), color: 0x87654c, roughness: 0.95 }));
      trunk.position.set(x, 1.5 * s, z);
      trunk.castShadow = true;
      scene.add(trunk);
      const blobs = 3 + Math.floor(rand() * 3);
      for (let i = 0; i < blobs; i += 1) {
        const cr = (1.15 + rand() * 0.85) * s;
        const crown = new THREE.Mesh(blobGeometry(cr, Math.floor(x * 31 + z * 17 + i)), i % 3 === 0 ? M.leafLight : i % 2 ? M.leaf : M.leafDark);
        const cx = x + rnd(-1.2, 1.2) * s;
        const cy = (3.0 + rnd(0, 1.1)) * s;
        const cz = z + rnd(-1.2, 1.2) * s;
        crown.position.set(cx, cy, cz);
        crown.scale.y = 0.78;
        crown.castShadow = true;
        crown.receiveShadow = true;
        scene.add(crown);
        crownVolume(cx, cy, cz, cr, 0.78);
      }
      circle(x, z, 0.45 * s);
    }

    // a looser ring of trees further out, so the horizon never reads as empty grass
    for (let i = 0; i < 26; i += 1) {
      const a = (i / 26) * Math.PI * 2 + rnd(-0.08, 0.08);
      const r = 21 + rand() * 9;
      const x = Math.cos(a) * r, z = Math.sin(a) * r + 2;
      if (Math.abs(x) < 9 && z < 1 && z > -18) continue;
      if (x > 8 && x < 18 && z > -3 && z < 9) continue;
      if (z > 14) continue; // keep the view north of the terrace open
      const sc = 0.9 + rand() * 0.8;
      const trunkX = x, trunkZ = z;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 2.6 * sc, 7), std({ map: repeat(T.wood, 1, 2), color: 0x7d5f48, roughness: 0.95 }));
      trunk.position.set(trunkX, 1.3 * sc, trunkZ);
      trunk.castShadow = true;
      scene.add(trunk);
      for (let b = 0; b < 3; b += 1) {
        const cr = (1.0 + rand() * 0.7) * sc;
        const crown = new THREE.Mesh(blobGeometry(cr, 500 + i * 5 + b), b === 0 ? M.leafDark : M.leaf);
        const cx = trunkX + rnd(-0.8, 0.8);
        const cy = (2.7 + rand() * 0.9) * sc;
        const cz = trunkZ + rnd(-0.8, 0.8);
        crown.position.set(cx, cy, cz);
        crown.scale.y = 0.9;
        crown.castShadow = true;
        scene.add(crown);
        crownVolume(cx, cy, cz, cr, 0.9);
      }
      circle(trunkX, trunkZ, 0.4 * sc);
    }

    // rocks and shrubs at the edges of the courtyard
    for (let i = 0; i < 26; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 17 + rand() * 5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r + 2;
      if (Math.abs(x) < 9 && z < -14) continue;
      // b28: a boulder in the middle of the new path would wall the walk off
      if (nearestPath(x, z) < 1.7) continue;
      const s = 0.5 + rand() * 1.3;
      const rock = new THREE.Mesh(rockGeometry(s, 1, 70 + i), M.rock);
      rock.position.set(x, s * 0.28, z);
      rock.scale.y = 0.6;
      rock.rotation.y = rand() * 6;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
      // a boulder at the rim still reaches into the walkable grass, and the
      // visitor used to walk right into it and vanish up to the chest
      rockCollider(rock);
    }

    // fireflies drifting over the garden, the water and the meadow
    const flyCount = 126;
    const flyPos = new Float32Array(flyCount * 3);
    const flySeed = [];
    for (let i = 0; i < flyCount; i += 1) {
      const zone = i % 4;
      let cx = -12, cz = 3;
      if (zone === 1) { cx = 12.6; cz = 3.0; }
      if (zone === 2) { cx = 0; cz = -9; }
      if (zone === 3) { cx = 0; cz = -25.5; }
      flyPos[i * 3] = cx + rnd(zone === 3 ? -9 : -5, zone === 3 ? 9 : 5);
      flyPos[i * 3 + 1] = rnd(0.3, zone === 3 ? 3.0 : 2.4);
      flyPos[i * 3 + 2] = cz + rnd(zone === 3 ? -6.5 : -4, zone === 3 ? 6.5 : 4);
      flySeed.push(rnd(0, Math.PI * 2));
    }
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
    const flyMat = new THREE.PointsMaterial({
      map: T.glow, color: 0xffd28a, size: 0.24, transparent: true, opacity: 0.9,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
    });
    const flies = new THREE.Points(flyGeo, flyMat);
    scene.add(flies);
    world.updates.push((dt, t) => {
      const arr = flyGeo.attributes.position.array;
      for (let i = 0; i < flyCount; i += 1) {
        const seed = flySeed[i];
        arr[i * 3] += Math.sin(t * 0.4 + seed) * 0.004;
        arr[i * 3 + 1] += Math.sin(t * 0.7 + seed * 2) * 0.0025;
        arr[i * 3 + 2] += Math.cos(t * 0.35 + seed) * 0.004;
      }
      flyGeo.attributes.position.needsUpdate = true;
      flyMat.opacity = 0.55 + 0.35 * Math.sin(t * 1.4);
    });

    // low mist over the pond and at the base of the hills
    for (let i = 0; i < 7; i += 1) {
      const mist = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.dust, color: 0xbfa9c4, transparent: true, opacity: 0.075, depthWrite: false }));
      const x = i < 4 ? 6 + rnd(0, 10) : rnd(-16, 16);
      const z = i < 4 ? rnd(0, 8) : 24 + rnd(0, 12);
      mist.position.set(x, 0.45 + rand() * 0.5, z);
      mist.scale.set(7 + rand() * 7, 2.2, 1);
      scene.add(mist);
    }
  }

  /* ---------------------------- beyond the terrace -------------------------- */

  {
    // tiny village lights on the far bank, beyond the river
    const lightCount = 34;
    const pos = new Float32Array(lightCount * 3);
    for (let i = 0; i < lightCount; i += 1) {
      pos[i * 3] = rnd(-70, 70);
      pos[i * 3 + 1] = rnd(0.4, 2.4);
      pos[i * 3 + 2] = rnd(78, 108);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: T.glow, color: 0xffc887, size: 1.4, transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true, fog: false,
    });
    scene.add(new THREE.Points(geo, mat));
  }

  /* -------------------------------- lighting ------------------------------- */

  const hemi = new THREE.HemisphereLight(0x9a94cc, 0x3b3038, 1.05);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x6f678f, 0.42);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(0xffc79c, 1.75);
  sun.position.copy(SUN_DIR).multiplyScalar(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 100;
  // b28: the meadow walk lies south of the old box, so the shadow frustum was
  // widened and shifted back to keep the whole grounds inside it
  sun.shadow.camera.left = -31;
  sun.shadow.camera.right = 31;
  sun.shadow.camera.top = 31;
  sun.shadow.camera.bottom = -31;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.03;
  sun.target.position.set(0, 0, -6);
  scene.add(sun);
  scene.add(sun.target);
  world.sunLight = sun;
  world.hemiLight = hemi;

  // a cool fill from the opposite side of the sky, no shadow: keeps the shaded
  // stone blue-violet instead of muddy brown
  const fill = new THREE.DirectionalLight(0x93a6dd, 0.55);
  fill.position.set(26, 12, -30);
  scene.add(fill);

  /* ------------------------------ height + nav ----------------------------- */

  const PLINTH = { minX: -6.9, maxX: 6.9, minZ: -1.1, maxZ: 11.1, y: 0.42 };
  const TERRACE = { minX: -8.4, maxX: 8.4, minZ: 13.55, maxZ: 20.35, y: 1.25 };

  // the ground storey: courtyard, plinth, the front and back stairs, the hill
  function baseHeightAt(x, z) {
    // the three carved entry steps, at the height of their real top faces. The
    // old linear ramp sat ~13 cm under each nosing, which buried her ankles in
    // the stone as she walked up.
    if (x > -2.86 && x < 2.86 && z >= -2.54 && z <= PLINTH.minZ) {
      if (z < -2.12) return 0.145;
      if (z < -1.70) return 0.275;
      return 0.405;
    }
    if (x > PLINTH.minX && x < PLINTH.maxX && z > PLINTH.minZ && z < PLINTH.maxZ) return PLINTH.y;
    if (z >= 12.3 && z <= 13.55 && Math.abs(x) < 2.7) {
      const t = (z - 12.3) / 1.25;
      return TERRACE.y * Math.min(1, Math.max(0, t));
    }
    if (x > TERRACE.minX && x < TERRACE.maxX && z > TERRACE.minZ && z < TERRACE.maxZ) return TERRACE.y;
    return 0;
  }

  // the tread under a point on the west stair, or null off its footprint
  function stairTopAt(x, z) {
    if (x < STAIR.minX - 0.03 || x > STAIR.maxX + 0.03) return null;
    if (z < STAIR.zBot || z > STAIR.zTop + 0.03) return null;
    const i = Math.ceil((z - STAIR.zBot) / STAIR_TREAD) - 1;
    return (Math.min(STAIR_STEPS - 1, Math.max(0, i)) + 1) * STAIR_RISE;
  }

  // b27: is the visitor on the west flight? Used by the follow camera, which keeps
  // to the flight there (see app.js): the 1.2 m slot has no room for any other
  // direction, and the stair is short enough that the view staying behind her is
  // what a player expects while climbing.
  function onFlight(x, z, y = 0) {
    if (x < STAIR.minX - 0.45 || x > STAIR.maxX + 0.45) return false;
    if (z < STAIR.zBot - 0.6 || z > STAIR.zTop + 0.25) return false;
    return y > 0.12 && y < ROOF.y - 0.15;
  }
  world.onFlight = onFlight;

  function onRoofDeck(x, z) {
    return x > ROOF.runMinX && x < ROOF.runMaxX && z > ROOF.runMinZ && z < ROOF.runMaxZ;
  }

  // Every standable surface at a point, tallest last. `yRef` is where the body
  // currently is: a surface more than a step above the feet is a ceiling, not a
  // floor, so the hall floor and the roof terrace can share the same x/z.
  function surfaceList(x, z) {
    const out = [baseHeightAt(x, z)];
    const s = stairTopAt(x, z);
    if (s != null) out.push(s);
    if (onRoofDeck(x, z)) out.push(ROOF.y);
    if (!CAP) return out;
    // b28: the crown of the tower is a real standing surface, so the visitor who
    // scrambles up can stay there; everything lower on the tower is a hand-hold,
    // not a floor, and is only ever reached by the climb itself
    if (x > CAP.minX && x < CAP.maxX && z > CAP.minZ && z < CAP.maxZ) out.push(CAP.y);
    if (x > ROOF_DAIS.minX && x < ROOF_DAIS.maxX && z > ROOF_DAIS.minZ && z < ROOF_DAIS.maxZ) out.push(ROOF_DAIS.y);
    return out;
  }

  function heightAt(x, z, yRef) {
    const list = surfaceList(x, z);
    if (yRef == null) return Math.max(...list);
    const stepUp = 0.50;
    let best = -Infinity;
    for (const h of list) if (h <= yRef + stepUp && h > best) best = h;
    return best === -Infinity ? Math.min(...list) : best;
  }
  world.surfaceList = surfaceList;

  // Overhead masses that are solid to the camera (see camBlocked). Kept in one
  // place so a new roof only has to be declared here.
  //  - the hall: roof slab (3.84), cornice (4.15) and the terrace deck (4.41–4.50)
  //  - the covered walks down both sides of the forecourt (roof 3.23–3.49 + its lip)
  const CAM_ROOFS = [
    { minX: -6.75, maxX: 6.75, minZ: -0.85, maxZ: 11.05, base: 3.80, top: ROOF.y + 0.02 },
    { minX: 7.82, maxX: 10.68, minZ: -17.0, maxZ: -1.05, base: 3.02, top: 3.56 },
    { minX: -10.68, maxX: -7.82, minZ: -17.0, maxZ: -1.05, base: 3.02, top: 3.56 },
  ].concat([]);

  // Things that hang over a walkway on a chain: the four pierced brass lamps of
  // the hall and the pair of bells just inside its door. They are thin enough
  // that nobody is stopped by them, so they were never colliders — but b26's
  // "climb over her head" could put the lens *inside* one, and then a lamp a
  // third of a metre across filled the top of the frame. b27 keeps the camera
  // below them (ceilingAt) and treats them as solid to it (camBlocked).
  const CAM_HANGS = [
    { minX: -2.42, maxX: -1.78, minZ: 2.18, maxZ: 2.82, base: P + 2.33, top: P + 2.92 },
    { minX: 1.78, maxX: 2.42, minZ: 2.18, maxZ: 2.82, base: P + 2.33, top: P + 2.92 },
    { minX: -2.42, maxX: -1.78, minZ: 5.38, maxZ: 6.02, base: P + 2.33, top: P + 2.92 },
    { minX: 1.78, maxX: 2.42, minZ: 5.38, maxZ: 6.02, base: P + 2.33, top: P + 2.92 },
    { minX: -2.62, maxX: -2.28, minZ: 0.45, maxZ: 0.79, base: 2.30, top: 3.36 },
    { minX: 2.28, maxX: 2.62, minZ: 0.45, maxZ: 0.79, base: 2.30, top: 3.36 },
  ];

  // Colliders know the slice of air they occupy (`base` … `top`), so a roof
  // balustrade never fences off the lane below it and a knee-high plinth kerb
  // never blocks a visitor who is already climbing the stair above it.
  function blocked(x, z, pad = 0.26, y = 0) {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    for (const r of world.colliders.rects) {
      if ((r.base ?? 0) > y + 1.1) continue;
      if ((r.top ?? 99) <= y + 0.05) continue;
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
    }
    for (const c of world.colliders.circles) {
      if ((c.base ?? 0) > y + 1.1) continue;
      if ((c.top ?? 99) <= y + 0.05) continue;
      const dx = x - c.x, dz = z - c.z;
      const rr = c.r + pad;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }
  // b31: how far a point is from the nearest thing that stops a walking body —
  // negative when the point is already inside one, and more negative the deeper
  // it goes. Only the recovery in the walking code reads this: when the visitor
  // is standing inside something (a seat that lands her in the brook's fence, a
  // collider added under her feet) a step that takes her further out is allowed,
  // because a body inside stone can only be walked out of — refusing every step
  // is exactly how the pipal rest held her fast after standing up.
  function clarity(x, z, y, pad = 0.24) {
    let best = Math.min(x - BOUNDS.minX, BOUNDS.maxX - x, z - BOUNDS.minZ, BOUNDS.maxZ - z) - pad;
    for (const r of world.colliders.rects) {
      if ((r.base ?? 0) > y + 1.1) continue;
      if ((r.top ?? 99) <= y + 0.05) continue;
      const ox = Math.max(r.minX - x, x - r.maxX);
      const oz = Math.max(r.minZ - z, z - r.maxZ);
      let d;
      if (ox > 0 || oz > 0) d = Math.hypot(Math.max(0, ox), Math.max(0, oz)) - pad;
      else d = -Math.min(x - r.minX, r.maxX - x, z - r.minZ, r.maxZ - z);
      if (d < best) best = d;
    }
    for (const c of world.colliders.circles) {
      if ((c.base ?? 0) > y + 1.1) continue;
      if ((c.top ?? 99) <= y + 0.05) continue;
      const dist = Math.hypot(x - c.x, z - c.z);
      const d = dist > c.r ? dist - c.r - pad : dist - c.r;
      if (d < best) best = d;
    }
    return best;
  }
  world.heightAt = heightAt;
  world.blocked = blocked;
  world.clarity = clarity;
  world.bounds = BOUNDS;
  // b28: the view may stand a little outside the wall — a bench at the far edge
  // of the meadow is looked at from behind the dry-stone wall, and clamping the
  // lens to the walking boundary pushed it onto the back of her head
  world.camBounds = { minX: BOUNDS.minX - 2.2, maxX: BOUNDS.maxX + 2.2, minZ: BOUNDS.minZ - 4.4, maxZ: BOUNDS.maxZ + 2.2 };

  // Height-aware occlusion for the follow camera. A knee-high balustrade, a step
  // or a kerb must never drag the camera in on the visitor's head: the camera is
  // only stopped by something it would actually pass through at that height.
  // Thin posts are ignored too — sliding past a lamp post reads far better than
  // snapping the view forward.
  function camBlocked(x, y, z, pad = 0.1) {
    for (const r of world.colliders.rects) {
      if (r.cam === false) continue;
      if (y > (r.top ?? 99)) continue;
      if (y < (r.base ?? 0) - 0.05) continue;
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
    }
    for (const c of world.colliders.circles) {
      if (c.cam === false) continue;
      if (y > (c.top ?? 99)) continue;
      if (y < (c.base ?? 0) - 0.05) continue;
      if (c.r < 0.34) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      // b27: a column or a trunk is round and thin. Keeping a full wall's 0.32 m
      // off every one of them made the whole 1.2 m stair read as walled in — the
      // posts down its west side sit 0.6 m from the centre line, so every direction
      // was "blocked" and the view collapsed. Round stone is worth a smaller pad;
      // the near plane is 0.08, so 0.14 still never clips it.
      const rr = c.r + Math.min(pad, 0.14);
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    for (const r of CAM_BLOCKS) {
      // carved stone rises in steps; the camera may tuck into a tier's notch a
      // little closer than a flat wall (near plane is 0.08, so 0.16 is clear)
      const p = Math.min(pad, 0.16);
      if (y > r.top || y < r.base) continue;
      if (x > r.minX - p && x < r.maxX + p && z > r.minZ - p && z < r.maxZ + p) return true;
    }
    // overhead masses (b25): nothing walks through a roof slab, so they were
    // never walkway colliders — but a camera that swung behind the visitor near
    // the hall or under a covered walk used to sit *inside* the stone and fill
    // the frame with its underside. They are solid to the camera only.
    for (const r of CAM_ROOFS) {
      if (y > r.top || y < r.base) continue;
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
    }
    for (const r of CAM_HANGS) {
      const p = Math.min(pad, 0.30);
      if (y > r.top || y < r.base) continue;
      if (x > r.minX - p && x < r.maxX + p && z > r.minZ - p && z < r.maxZ + p) return true;
    }
    return false;
  }
  world.camBlocked = camBlocked;

  // The lowest mass over a point that the camera must stay under: a roof slab, a
  // covered walk or a hanging lamp. 99 where the sky is open. The follow camera
  // caps its climb by this, so it never rises into a roof or a lamp and films the
  // underside of it while the visitor is hidden below.
  function ceilingAt(x, z, y = 0) {
    let low = 99;
    for (const r of CAM_ROOFS) {
      if (r.base <= y + 0.35) continue;
      if (x > r.minX - 0.1 && x < r.maxX + 0.1 && z > r.minZ - 0.1 && z < r.maxZ + 0.1) low = Math.min(low, r.base);
    }
    for (const r of CAM_HANGS) {
      if (r.base <= y + 0.35) continue;
      if (x > r.minX - 0.06 && x < r.maxX + 0.06 && z > r.minZ - 0.06 && z < r.maxZ + 0.06) low = Math.min(low, r.base);
    }
    return low;
  }
  world.ceilingAt = ceilingAt;
  world.camRoofs = CAM_ROOFS;

  // Where a crown hangs over the wanted camera spot, the camera dips to the
  // underside of the leaves instead of sitting inside them. Walking into the
  // garden used to end with the whole frame filled with dark green.
  function crownFloorAt(c, x, z) {
    const q = ((x - c.x) * (x - c.x)) / (c.r * c.r) + ((z - c.z) * (z - c.z)) / (c.r * c.r);
    if (q >= 1) return Infinity;
    return c.y - c.ry * Math.sqrt(1 - q);
  }
  world.camDuck = (x, y, z) => {
    let bottom = Infinity;
    for (const c of world.canopy) {
      const b = crownFloorAt(c, x, z);
      if (y > b - 0.05 && y < c.y + c.ry) bottom = Math.min(bottom, b);
    }
    return bottom === Infinity ? y : bottom - 0.16;
  };

  // rectangles that should not be entered but are not physical meshes
  // (the stair cheeks and rails are already added above)

  // grid A* over the courtyard — one grid for the ground, one for the roof deck,
  // picked by the height the walk starts at
  const CELL = 0.45;
  const nx = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL) + 1;
  const nz = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL) + 1;
  function buildNav(level) {
    const grid = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const x = BOUNDS.minX + i * CELL;
        const z = BOUNDS.minZ + j * CELL;
        grid[j * nx + i] = blocked(x, z, 0.26, level) ? 0 : 1;
      }
    }
    return grid;
  }
  const navGround = buildNav(0);
  const navRoof = buildNav(ROOF.y);
  const idx = (i, j) => j * nx + i;
  const toCell = (x, z) => [
    Math.min(nx - 1, Math.max(0, Math.round((x - BOUNDS.minX) / CELL))),
    Math.min(nz - 1, Math.max(0, Math.round((z - BOUNDS.minZ) / CELL))),
  ];
  const cellPos = (i, j) => [BOUNDS.minX + i * CELL, BOUNDS.minZ + j * CELL];

  function nearestOpenCell(nav, i, j) {
    for (let r = 1; r < 12; r += 1) {
      for (let dj = -r; dj <= r; dj += 1) {
        for (let di = -r; di <= r; di += 1) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          if (nav[idx(ii, jj)]) return [ii, jj];
        }
      }
    }
    return null;
  }

  world.findPath = (from, to, yRef = 0) => {
    const navWalkable = yRef > 3.0 ? navRoof : navGround;
    let [si, sj] = toCell(from.x, from.z);
    let [ti, tj] = toCell(to.x, to.z);
    if (!navWalkable[idx(si, sj)]) { const n = nearestOpenCell(navWalkable, si, sj); if (n) [si, sj] = n; }
    if (!navWalkable[idx(ti, tj)]) { const n = nearestOpenCell(navWalkable, ti, tj); if (n) [ti, tj] = n; }
    const start = idx(si, sj), goal = idx(ti, tj);
    if (start === goal) return [{ x: to.x, z: to.z }];
    const open = [start];
    const came = new Map();
    const gScore = new Map([[start, 0]]);
    const fScore = new Map([[start, Math.hypot(ti - si, tj - sj)]]);
    const closed = new Set();
    const H = (i, j) => Math.hypot(i - ti, j - tj);
    let guard = 0;
    while (open.length && guard < 60000) {
      guard += 1;
      let bi = 0;
      for (let k = 1; k < open.length; k += 1) {
        if ((fScore.get(open[k]) ?? Infinity) < (fScore.get(open[bi]) ?? Infinity)) bi = k;
      }
      const current = open.splice(bi, 1)[0];
      if (current === goal) {
        const path = [];
        let c = current;
        while (c !== undefined) {
          const j = Math.floor(c / nx), i = c % nx;
          const [x, z] = cellPos(i, j);
          path.unshift({ x, z });
          c = came.get(c);
        }
        path[path.length - 1] = { x: to.x, z: to.z };
        return smoothPath(path, yRef);
      }
      closed.add(current);
      const ci = current % nx, cj = Math.floor(current / nx);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ii = ci + di, jj = cj + dj;
        if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const n = idx(ii, jj);
        if (!navWalkable[n] || closed.has(n)) continue;
        // no cutting corners diagonally
        if (di && dj && (!navWalkable[idx(ci + di, cj)] || !navWalkable[idx(ci, cj + dj)])) continue;
        const step = di && dj ? 1.414 : 1;
        const tentative = (gScore.get(current) ?? Infinity) + step;
        if (tentative < (gScore.get(n) ?? Infinity)) {
          came.set(n, current);
          gScore.set(n, tentative);
          fScore.set(n, tentative + H(ii, jj));
          if (!open.includes(n)) open.push(n);
        }
      }
    }
    return null;
  };

  function smoothPath(path, yRef) {
    if (path.length < 3) return path;
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      for (; j > i + 1; j -= 1) {
        if (clearLine(path[i], path[j], yRef)) break;
      }
      out.push(path[j]);
      i = j;
    }
    return out;
  }
  function clearLine(a, b, yRef = 0) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(d / 0.25);
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.3, yRef)) return false;
    }
    return true;
  }

  /* ------------------------ the things you can touch ------------------------ */

  // A second layer of small temple rituals, each one a real object in the world:
  // a bell frame on the forecourt, clay lamps for the pool, flowers and incense
  // for the shrine, a meditation mat, seats on the hill and by the water, and a
  // wish line in the garden. The app drives them; the state lives here.

  const devices = {
    bells: [],
    hallBells: [],
    diyas: [],
    offers: 0,
    incense: {},
    piles: {},
    ribbons: [],
    ribbonSlots: 0,
    ribbonLines: {},
  };
  world.devices = devices;

  /* ---- a small bell frame on the forecourt: three brass bells on cords ---- */
  {
    const bx = 2.95, bz = -4.7;
    const wood = std({ map: repeat(T.woodDark, 1, 2), color: 0x6d4a33, roughness: 0.88 });
    for (const dx of [-0.82, 0.82]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.5, 0.16), wood);
      post.position.set(bx + dx, 1.25, bz);
      post.castShadow = true;
      post.receiveShadow = true;
      scene.add(post);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.32), M.carvedDeep);
      foot.position.set(bx + dx, 0.08, bz);
      foot.castShadow = true;
      scene.add(foot);
      circle(bx + dx, bz, 0.18, 2.75);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.15, 0.2), wood);
    beam.position.set(bx, 2.5, bz);
    beam.castShadow = true;
    scene.add(beam);
    // a pair of carved brackets and a shallow tile cap
    for (const sx of [-1, 1]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.16), M.carved);
      br.position.set(bx + sx * 0.62, 2.4, bz);
      br.rotation.z = sx * 0.5;
      scene.add(br);
    }
    const capMat = std({ map: repeat(T.stone, 2, 1), color: 0x9a6a4a, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.09, 0.64), capMat);
      slope.position.set(bx + sx * 0.52, 2.68, bz);
      slope.rotation.z = sx * 0.32;
      slope.castShadow = true;
      scene.add(slope);
    }
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.7), M.carvedDeep);
    ridge.position.set(bx, 2.84, bz);
    scene.add(ridge);

    const brass = M.brass;
    const cordMat = std({ color: 0xb08252, roughness: 0.96 });
    for (let i = 0; i < 3; i += 1) {
      const x = bx + (i - 1) * 0.6;
      const root = new THREE.Group();
      root.position.set(x, 2.44, bz);
      const swing = new THREE.Group();
      root.add(swing);
      const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 5), M.bronze);
      hang.position.y = -0.1;
      swing.add(hang);
      const profile = [[0.045, 0], [0.085, -0.05], [0.115, -0.12], [0.132, -0.2], [0.126, -0.228]];
      const body = new THREE.Mesh(
        new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 18),
        brass,
      );
      body.castShadow = true;
      swing.add(body);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.008, 5, 18), M.gold);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = -0.226;
      swing.add(lip);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), M.bronze);
      clapper.position.y = -0.2;
      swing.add(clapper);
      // the cord that hangs within reach
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.78, 4), cordMat);
      cord.position.y = -0.62;
      swing.add(cord);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.17, 6), M.hibiscus);
      tassel.position.y = -1.04;
      tassel.rotation.x = Math.PI;
      swing.add(tassel);
      scene.add(root);
      devices.bells.push({ root, swing, body, sway: 0, swayVel: 0, index: i });
    }
  }
  world.ringEaveBells = () => {
    devices.bells.forEach((b, i) => { b.swayVel += 2.4 - i * 0.35; });
  };

  /* ---- the hall bells: a pair hanging just inside the entrance ---- */
  {
    const cordMat = std({ color: 0xb08252, roughness: 0.96 });
    for (const sx of [-1, 1]) {
      const x = sx * 2.45, z = 0.62;
      const root = new THREE.Group();
      root.position.set(x, 3.34, z);
      const swing = new THREE.Group();
      root.add(swing);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.62, 4), cordMat);
      cord.position.y = -0.31;
      swing.add(cord);
      const profile = [[0.05, 0], [0.09, -0.05], [0.12, -0.12], [0.14, -0.21], [0.132, -0.24]];
      const body = new THREE.Mesh(
        new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 18),
        M.brass,
      );
      body.position.y = -0.62;
      body.castShadow = true;
      swing.add(body);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.009, 5, 18), M.gold);
      lip.rotation.x = Math.PI / 2;
      lip.position.y = -0.86;
      swing.add(lip);
      const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), M.bronze);
      clapper.position.y = -0.83;
      swing.add(clapper);
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 6), M.hibiscus);
      tassel.position.y = -0.99;
      tassel.rotation.x = Math.PI;
      swing.add(tassel);
      scene.add(root);
      devices.hallBells.push({ root, swing, body, sway: 0, swayVel: 0 });
    }
  }
  world.ringHallBells = () => {
    devices.hallBells.forEach((b, i) => { b.swayVel += 2.6 - i * 0.4; });
  };

  /* ---- incense: brass burners on stone consoles, one either side of the
     hall and one in the forecourt. Each smokes on its own, so two visitors
     can light incense at the same time in different corners. ---- */
  function buildIncense(id, x, z, floorY) {
    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.52), M.carved);
    consoleMesh.position.set(x, floorY + 0.45, z);
    consoleMesh.castShadow = true;
    consoleMesh.receiveShadow = true;
    scene.add(consoleMesh);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.64), M.carvedDeep);
    shelf.position.set(x, floorY + 0.9, z);
    scene.add(shelf);
    circle(x, z, 0.52, floorY + 1.1);
    const burner = lathe([[0.15, 0], [0.18, 0.05], [0.12, 0.14], [0.05, 0.2]], 12, M.brass, { x, y: floorY + 0.94, z });
    scene.add(burner);
    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), std({ color: 0x6e6660, roughness: 1 }));
    ash.rotation.x = -Math.PI / 2;
    ash.position.set(x, floorY + 1.1, z);
    scene.add(ash);
    const sticks = [];
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const sx = x + Math.cos(a) * 0.045;
      const sz = z + Math.sin(a) * 0.045;
      const stick = new THREE.Mesh(
        new THREE.CylinderGeometry(0.006, 0.007, 0.3, 5),
        std({ color: 0x6b4a34, roughness: 0.95 }),
      );
      stick.position.set(sx, floorY + 1.25, sz);
      scene.add(stick);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0 }));
      ember.position.set(sx, floorY + 1.4, sz);
      scene.add(ember);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff9a4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.copy(ember.position);
      halo.scale.setScalar(0.28);
      scene.add(halo);
      sticks.push({ ember, halo, seed: i * 1.7 });
    }
    const smoke = [];
    for (let i = 0; i < 9; i += 1) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.dust, color: 0xd8c8b8, transparent: true, opacity: 0, depthWrite: false }));
      s.position.set(x, floorY + 1.4, z);
      s.scale.setScalar(0.25);
      scene.add(s);
      smoke.push(s);
    }
    const state = { level: 0, sticks, smoke, x, z, y: floorY + 1.4 };
    devices.incense[id] = state;
    return state;
  }
  buildIncense('incenseW', -5.42, 4.9, 0.42);
  buildIncense('incenseE', 5.42, 4.9, 0.42);
  buildIncense('incenseCourt', -3.0, -5.2, 0);

  /* ---- brass offering bowls on low stone tables either side of the sanctum ---- */
  function buildOfferTable(id, x, z) {
    const FLOOR = 0.42;
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.52, 0.66), M.carved);
    table.position.set(x, FLOOR + 0.26, z);
    table.castShadow = true;
    table.receiveShadow = true;
    scene.add(table);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.07, 0.74), M.carvedDeep);
    top.position.set(x, FLOOR + 0.55, z);
    scene.add(top);
    const bowl = lathe([[0.26, 0], [0.28, 0.06], [0.2, 0.14], [0.1, 0.18]], 16, M.brass, { x, y: FLOOR + 0.58, z });
    scene.add(bowl);
    for (const [dx, dz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) {
      const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 5, 12), M.carvedDeep);
      rosette.rotation.x = Math.PI / 2;
      rosette.position.set(x + dx, FLOOR + 0.56, z + dz);
      scene.add(rosette);
    }
    const pile = new THREE.Group();
    pile.position.set(x, FLOOR + 0.74, z);
    pile.visible = false;
    scene.add(pile);
    devices.piles[id] = pile;
    circle(x, z, 0.52, FLOOR + 0.7);
  }
  buildOfferTable('offerW', -4.85, 6.7);
  buildOfferTable('offerE', 4.85, 6.7);

  /* ---- clay lamps: a basket by the pool and a diya that drifts away ---- */
  {
    // b25: the basket stood at (7.3, 5.62) — dead centre of the 1.15 m walk
    // between the hall plinth and the pond. With its collider that shut the
    // walk completely (the only way round to the hill terrace), so the user
    // could not get past it. It moved to the foot of the plinth just north of
    // the pool's west shore — where b35 found it still squeezing that walk down
    // to 0.26 m, so it now stands clear of the lane altogether, in the open
    // corner between the hall's east wall and the pool's north shore.
    const bx = 8.3, bz = 7.5;
    const clay = std({ color: 0xa9603f, roughness: 0.95, side: THREE.DoubleSide });
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.17, 16, 1, true), clay);
    basket.position.set(bx, 0.09, bz);
    basket.castShadow = true;
    scene.add(basket);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.022, 6, 20), std({ color: 0xb96c45, roughness: 0.9 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(bx, 0.175, bz);
    scene.add(rim);
    const tray = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), std({ color: 0x8d4f34, roughness: 0.95 }));
    tray.rotation.x = -Math.PI / 2;
    tray.position.set(bx, 0.03, bz);
    scene.add(tray);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const cup = lathe([[0.055, 0], [0.072, 0.02], [0.068, 0.055]], 10, M.terra, { x: bx + Math.cos(a) * 0.11, y: 0.03, z: bz + Math.sin(a) * 0.11 });
      scene.add(cup);
      const wick = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 5), std({ color: 0xf1dcae, roughness: 0.9 }));
      wick.position.set(bx + Math.cos(a) * 0.11, 0.1, bz + Math.sin(a) * 0.11);
      scene.add(wick);
    }
    circle(bx, bz, 0.28, 0.3);
  }

  function buildDiya(kind = 0) {
    // b35: two kinds of lamp go on the water — the clay pot as before, and the
    // dona, the little leaf boat a lamp is set on at the river: two leaves folded
    // under a clay cup, which is the shape the Ganges aarti is remembered by.
    if (kind === 1) return buildDona();
    const g = new THREE.Group();
    const bowl = lathe(
      [[0.035, 0], [0.085, 0.012], [0.115, 0.045], [0.108, 0.07], [0.075, 0.055]],
      14,
      std({ color: 0xa85c39, roughness: 0.9 }),
    );
    g.add(bowl);
    const petal = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.012, 5, 14), std({ color: 0xe4a442, roughness: 0.8 }));
    petal.rotation.x = Math.PI / 2;
    petal.position.y = 0.058;
    g.add(petal);
    const wick = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.085, 6), M.flame);
    wick.position.y = 0.105;
    g.add(wick);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.y = 0.11;
    glow.scale.setScalar(0.85);
    g.add(glow);
    return { group: g, wick, glow };
  }

  // The dona: two leaves folded into a shallow boat, a clay cup of oil in the
  // middle and one flame. It sits a little lower than the pot and rides the water
  // the same way.
  function buildDona() {
    const g = new THREE.Group();
    const leafA = std({ color: 0x3f6b46, roughness: 0.86, side: THREE.DoubleSide });
    const leafB = std({ color: 0x5c8a52, roughness: 0.86, side: THREE.DoubleSide });
    for (const [rot, mat, sx] of [[0, leafA, 1], [Math.PI / 2.3, leafB, 0.86]]) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 7), mat);
      leaf.scale.set(0.17 * sx, 0.028, 0.105 * sx);
      leaf.rotation.y = rot;
      leaf.position.y = 0.028;
      g.add(leaf);
    }
    // a marigold tucked at the rim, the way a lamp is sent off
    const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), M.marigold);
    bloom.scale.y = 0.7;
    bloom.position.set(0.12, 0.045, 0.03);
    g.add(bloom);
    const cup = lathe(
      [[0.042, 0], [0.056, 0.012], [0.05, 0.036]],
      10,
      std({ color: 0xa85c39, roughness: 0.9 }),
      { y: 0.045 },
    );
    g.add(cup);
    const wick = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.07, 6), M.flame);
    wick.position.y = 0.1;
    g.add(wick);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.glow, color: 0xffb066, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.position.y = 0.105;
    glow.scale.setScalar(0.78);
    g.add(glow);
    return { group: g, wick, glow };
  }

  // Put a lamp on the water: `fixed` keeps it where it was set (a visitor's lamp,
  // seen from another visitor's screen), otherwise it drifts round the pool as
  // the clay lamps always have.
  const spawnDiya = (x, z, { fixed = false, kind = null } = {}) => {
    if (!pondInfo) return null;
    const { group, wick, glow } = buildDiya(kind === null ? (Math.random() < 0.5 ? 1 : 0) : kind);
    const { cx, cz, rx, rz, level } = pondInfo;
    const startA = Math.atan2((z - cz) / rz, (x - cx) / rx);
    const startR = Math.hypot((x - cx) / rx, (z - cz) / rz);
    const state = {
      group, wick, glow, age: 0, fixed, fx: x, fz: z,
      a0: startA, r0: Math.min(0.94, Math.max(0.55, startR)),
      speed: 0.055 + Math.random() * 0.02, phase: Math.random() * 6.28,
      cx, cz, rx, rz, level,
    };
    group.position.set(x, level + 0.02, z);
    group.rotation.y = Math.random() * 6.28;
    scene.add(group);
    devices.diyas.push(state);
    if (world.pond) world.pond.material.uniforms.uTouch.value.set(x, 0, world.time || 0);
    return state;
  };

  world.floatDiya = (x, z) => spawnDiya(x, z, { fixed: false });

  /* ---- the lamps afloat while their visitors are here ---- */
  // Each visitor may leave one lamp on the pool; every other visitor's lamp is
  // drawn where they set it, and goes when they do. They are fixed in place (a
  // breath of drift, no voyage round the pond), because the person who set it is
  // still standing at the edge.
  const peerDiyas = new Map();
  const removeDiya = (state) => {
    scene.remove(state.group);
    state.group.traverse((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material && node.material.dispose) node.material.dispose();
    });
    const i = devices.diyas.indexOf(state);
    if (i >= 0) devices.diyas.splice(i, 1);
  };
  world.setPeerDiya = (id, x, z) => {
    const cur = peerDiyas.get(id);
    if (cur && Math.hypot(cur.fx - x, cur.fz - z) < 0.4) return cur;
    if (cur) { removeDiya(cur); peerDiyas.delete(id); }
    const state = spawnDiya(x, z, { fixed: true });
    if (state) peerDiyas.set(id, state);
    return state;
  };
  world.clearPeerDiya = (id) => {
    const cur = peerDiyas.get(id);
    if (!cur) return;
    removeDiya(cur);
    peerDiyas.delete(id);
  };
  world.clearPeerDiyas = () => {
    for (const id of [...peerDiyas.keys()]) world.clearPeerDiya(id);
  };

  /* ---- marigolds for the shrine: piles that grow ring by ring ---- */
  function growPile(group, level) {
    const ring = new THREE.Group();
    const n = 9;
    const radius = 0.1 + level * 0.09;
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + level * 0.7;
      const petals = new THREE.Group();
      for (let p = 0; p < 6; p += 1) {
        const pa = (p / 6) * Math.PI * 2;
        const petal = new THREE.Mesh(
          new THREE.SphereGeometry(0.028, 7, 5),
          i % 4 === 3 ? M.petalWhite : M.marigold,
        );
        petal.position.set(Math.cos(pa) * 0.024, 0, Math.sin(pa) * 0.024);
        petal.scale.set(1.2, 0.55, 1.2);
        petals.add(petal);
      }
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), M.gold);
      core.position.y = 0.012;
      petals.add(core);
      petals.position.set(Math.cos(a) * radius, 0.02 + level * 0.012, Math.sin(a) * radius);
      petals.rotation.y = a;
      ring.add(petals);
    }
    group.add(ring);
    return ring;
  }
  const altarPile = new THREE.Group();
  altarPile.position.set(0, 0.42 + 0.82, 8.95);
  scene.add(altarPile);
  devices.piles.altar = altarPile;
  world.offerAt = (id = 'altar', level = 1, at = null) => {
    const pile = devices.piles[id];
    if (!pile) return null;
    pile.visible = true;
    const ring = growPile(pile, level);
    if (id === 'altar') {
      devices.altarPile = altarPile;
      devices.offers = level;
    }
    if (at) world.petalBurst(at.x, at.y, at.z, 14 + level * 3);
    return ring;
  };
  world.offerToAltar = (level = 1) => world.offerAt('altar', level, { x: 0, y: 1.3, z: 8.95 });

  /* ---- a petal burst: papery marigold petals that flutter and settle ---- */
  function petalBurst(x, y, z, count = 26) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i += 1) {
      pos[i * 3] = x + (Math.random() - 0.5) * 0.3;
      pos[i * 3 + 1] = y + Math.random() * 0.2;
      pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.3;
      vel.push(new THREE.Vector3(
        (Math.random() - 0.5) * 0.6,
        0.35 + Math.random() * 0.75,
        (Math.random() - 0.5) * 0.6,
      ));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      map: T.dust, color: 0xf0a63a, size: 0.11, transparent: true, opacity: 0.95,
      depthWrite: false, sizeAttenuation: true, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);
    let age = 0;
    const step = (dt) => {
      age += dt;
      const arr = geo.attributes.position.array;
      for (let i = 0; i < count; i += 1) {
        const v = vel[i];
        v.y -= 0.55 * dt;
        v.x += Math.sin(age * 3 + i) * 0.14 * dt;
        v.z += Math.cos(age * 2.4 + i) * 0.14 * dt;
        arr[i * 3] += v.x * dt;
        arr[i * 3 + 1] += v.y * dt;
        arr[i * 3 + 2] += v.z * dt;
        if (arr[i * 3 + 1] < 1.24) { arr[i * 3 + 1] = 1.24; v.set(0, 0, 0); }
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = Math.max(0, 0.95 * (1 - age / 3.2));
      if (age > 3.2) {
        scene.remove(points);
        geo.dispose();
        mat.dispose();
        const i = world.updates.indexOf(step);
        if (i >= 0) world.updates.splice(i, 1);
      }
    };
    world.updates.push(step);
  }
  world.petalBurst = petalBurst;

  /* ---- seats: a stone drum on the hill terrace, benches above and below the
     pool, a bench in each covered side walk and a stone seat in the garden ---- */
  {
    const sx = -5.2, sz = 16.35, TOP = 1.25;
    const drum = lathe(
      [[0.5, 0], [0.54, 0.05], [0.46, 0.12], [0.44, 0.34], [0.5, 0.42], [0.52, 0.46]],
      18,
      M.carved,
      { x: sx, y: TOP, z: sz },
    );
    drum.castShadow = true;
    drum.receiveShadow = true;
    overlook.add(drum);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.44, 0.46, 0.1, 18),
      std({ map: repeat(T.fabric, 2, 2), color: 0xb8643c, roughness: 0.95 }),
    );
    cushion.position.set(sx, TOP + 0.51, sz);
    cushion.castShadow = true;
    overlook.add(cushion);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), M.brass);
      stud.position.set(sx + Math.cos(a) * 0.47, TOP + 0.2, sz + Math.sin(a) * 0.47);
      overlook.add(stud);
    }
    circle(sx, sz, 0.5, TOP + 0.6);
  }
  {
    // a low backless bench on the north shore of the lotus pool, facing the
    // water: with nothing behind the sitter the camera can sit behind her and
    // look straight out over the pool
    const bx = 9.4, bz = 8.4;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.62), M.carved);
    seat.position.set(bx, 0.46, bz);
    seat.castShadow = true;
    seat.receiveShadow = true;
    scene.add(seat);
    for (const sx of [-0.82, 0.82]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.5), M.stoneWarm);
      leg.position.set(bx + sx, 0.23, bz);
      leg.castShadow = true;
      scene.add(leg);
    }
    for (const sx of [-0.6, 0, 0.6]) {
      const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 12), M.carvedDeep);
      rosette.position.set(bx + sx, 0.39, bz - 0.31);
      scene.add(rosette);
    }
    rect(bx - 1.05, bx + 1.05, bz - 0.31, bz + 0.31, 0.55);
  }
  {
    // a second backless bench on the open ground south of the pool, facing north
    // across the water
    const bx = 13.8, bz = -1.3;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.62), M.carved);
    seat.position.set(bx, 0.46, bz);
    seat.castShadow = true;
    seat.receiveShadow = true;
    scene.add(seat);
    for (const sx of [-0.82, 0.82]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.5), M.stoneWarm);
      leg.position.set(bx + sx, 0.23, bz);
      leg.castShadow = true;
      scene.add(leg);
    }
    for (const sx of [-0.6, 0, 0.6]) {
      const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 12), M.carvedDeep);
      rosette.position.set(bx + sx, 0.39, bz + 0.31);
      scene.add(rosette);
    }
    rect(bx - 1.05, bx + 1.05, bz - 0.31, bz + 0.31, 0.55);
  }
  {
    // a bench in each covered side walk, against the outer parapet
    for (const sx of [-1, 1]) {
      const bx = sx * 8.15, bz = -6.2;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 1.9), M.carved);
      seat.position.set(bx, 0.46, bz);
      seat.castShadow = true;
      seat.receiveShadow = true;
      scene.add(seat);
      for (const dz of [-0.74, 0.74]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.26), M.stoneWarm);
        leg.position.set(bx, 0.23, bz + dz);
        leg.castShadow = true;
        scene.add(leg);
      }
      for (const dz of [-0.55, 0, 0.55]) {
        const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 5, 12), M.carvedDeep);
        rosette.position.set(bx + sx * 0.31, 0.39, bz + dz);
        rosette.rotation.y = Math.PI / 2;
        scene.add(rosette);
      }
      rect(bx - 0.31, bx + 0.31, bz - 0.95, bz + 0.95, 0.55);
    }
  }
  {
    // a stone drum between the flower beds, looking back at the bell pavilion
    const sx = -11.2, sz = 6.05;
    const drum = lathe(
      [[0.46, 0], [0.5, 0.05], [0.42, 0.12], [0.4, 0.32], [0.46, 0.4], [0.48, 0.44]],
      18,
      M.carved,
      { x: sx, y: 0, z: sz },
    );
    drum.castShadow = true;
    drum.receiveShadow = true;
    scene.add(drum);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.42, 0.1, 18),
      std({ map: repeat(T.fabric, 2, 2), color: 0xb8643c, roughness: 0.95 }),
    );
    cushion.position.set(sx, 0.49, sz);
    cushion.castShadow = true;
    scene.add(cushion);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), M.brass);
      stud.position.set(sx + Math.cos(a) * 0.43, 0.19, sz + Math.sin(a) * 0.43);
      scene.add(stud);
    }
    circle(sx, sz, 0.46, 0.6);
  }

  /* ---- the wish line under the garden banyan ---- */
  {
    const rope = new THREE.Group();
    const postMat = std({ map: repeat(T.wood, 1, 2), color: 0x8a6446, roughness: 0.92 });
    for (const [px, pz] of [[-15.85, 4.0], [-13.75, 4.0]]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.82, 7), postMat);
      post.position.set(px, 0.91, pz);
      post.castShadow = true;
      garden.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M.brass);
      cap.position.set(px, 1.84, pz);
      garden.add(cap);
      circle(px, pz, 0.1, 1.9);
    }
    // a rope that sags between the posts
    const pts = [];
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      pts.push(new THREE.Vector3(-15.85 + t * 2.1, 1.78 - Math.sin(t * Math.PI) * 0.12, 4.0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.014, 5, false), std({ color: 0xc2a373, roughness: 0.95 }));
    garden.add(cord);
    devices.wishCurve = curve;
    devices.ribbonLines.garden = { curve, group: garden, slots: 0, ry: 0 };
    // small brass bells at either end, so the line answers when ribbons go on
    for (const px of [-15.85, -13.75]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.brass);
      b.position.set(px, 1.7, 4.0);
      garden.add(b);
    }
  }
  /* ---- a second wish line strung between two pillars of the east walk ---- */
  {
    const x = 8.12;
    const pts = [];
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      pts.push(new THREE.Vector3(x, 2.42 - Math.sin(t * Math.PI) * 0.14, -7.5 + t * 2.6));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.014, 5, false), std({ color: 0xc2a373, roughness: 0.95 }));
    scene.add(cord);
    for (const pz of [-7.51, -4.89]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 5, 10), M.brass);
      hook.position.set(x, 2.46, pz);
      scene.add(hook);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.brass);
      knob.position.set(x, 2.4, pz);
      scene.add(knob);
    }
    devices.ribbonLines.walk = { curve, group: scene, slots: 0, ry: Math.PI / 2 };
  }
  world.tieRibbon = (line = 'garden') => {
    const L = devices.ribbonLines[line] || devices.ribbonLines.garden;
    if (!L || L.slots >= 12) return null;
    const n = L.slots;
    L.slots += 1;
    if (line === 'garden') devices.ribbonSlots = L.slots;
    const t = 0.12 + (n % 11) / 11 * 0.76;
    const p = L.curve.getPoint(t);
    const colors = [0xd8542e, 0xe0a02a, 0xf2e2c2, 0xb5462f, 0x67a06a, 0xd06f9a];
    const mat = new THREE.MeshStandardMaterial({
      color: colors[n % colors.length], roughness: 0.86, side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.42, 1, 4), mat);
    ribbon.position.set(p.x + (L.ry ? 0.012 : 0), p.y - 0.21, p.z + (L.ry ? 0 : 0.012));
    ribbon.rotation.y = L.ry;
    ribbon.castShadow = false;
    L.group.add(ribbon);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.012), std({ color: 0xe8d6b4, roughness: 0.85 }));
    tag.position.set(p.x + (L.ry ? 0.02 : 0), p.y - 0.44, p.z + (L.ry ? 0 : 0.02));
    tag.rotation.y = L.ry;
    L.group.add(tag);
    const state = { mesh: ribbon, tag, phase: Math.random() * 6.28, t };
    devices.ribbons.push(state);
    return state;
  };

  /* -------------------------------- stations ------------------------------- */

  // One entry per thing a visitor can walk up to. `action` names what happens,
  // and several stations can share an action: six meditation mats, four lamp
  // stands, three burners, three places to touch the pond. The app picks the
  // nearest station to the visitor, so every corner of the grounds has its own
  // spot to sit, light, offer or ring — two visitors at once never have to wait
  // for the same object.

  world.stations = {
    /* ---- courtyard ---- */
    bell: {
      action: 'bell',
      stand: { x: -12.4, z: 1.05 }, look: { x: -12.4, z: 1.9, y: 1.15 },
      reach: { x: -12.4, y: 1.05, z: 0.75 }, radius: 2.1,
    },
    eave: { action: 'eave', stand: { x: 2.95, z: -5.6 }, look: { x: 2.95, z: -4.7, y: 2.0 }, radius: 1.8 },
    bellHall: { action: 'bellHall', stand: { x: 0, z: 1.55 }, look: { x: 0, z: 0.4, y: 2.6 }, radius: 1.9 },
    incenseCourt: { action: 'incense', stand: { x: -3.0, z: -4.25 }, look: { x: -3.0, z: -5.2, y: 1.05 }, radius: 1.6 },
    benchW: {
      action: 'sit', label: 'Sit on the bench',
      stand: { x: -3.55, z: -10.6 }, look: { x: -5.1, z: -10.6, y: 0.6 }, radius: 1.5,
      seat: { x: -5.1, z: -10.6, y: 0.54, rotY: Math.PI / 2, yaw: Math.PI / 2, camYaw: Math.PI / 2 - 2.1, spot: 'bench' },
    },
    benchE: {
      action: 'sit', label: 'Sit on the bench',
      stand: { x: 3.55, z: -10.6 }, look: { x: 5.1, z: -10.6, y: 0.6 }, radius: 1.5,
      seat: { x: 5.1, z: -10.6, y: 0.54, rotY: -Math.PI / 2, yaw: -Math.PI / 2, camYaw: -(Math.PI / 2 - 2.1), spot: 'bench' },
    },
    walkseatW: {
      action: 'sit', label: 'Sit in the side walk',
      stand: { x: -7.05, z: -6.2 }, look: { x: -8.15, z: -6.2, y: 0.6 }, radius: 1.5,
      seat: { x: -8.15, z: -6.2, y: 0.54, yaw: Math.PI / 2, camYaw: Math.PI / 2 + 0.5, spot: 'bench' },
    },
    walkseatE: {
      action: 'sit', label: 'Sit in the side walk',
      stand: { x: 7.05, z: -6.2 }, look: { x: 8.15, z: -6.2, y: 0.6 }, radius: 1.5,
      seat: { x: 8.15, z: -6.2, y: 0.54, yaw: -Math.PI / 2, camYaw: -Math.PI / 2 - 0.5, spot: 'bench' },
    },

    /* ---- flower garden ---- */
    flowers: { action: 'flowers', stand: { x: -10.2, z: 3.25 }, look: { x: -10.2, z: 4.4, y: 0.9 }, radius: 1.7 },
    wish: { action: 'ribbon', line: 'garden', stand: { x: -14.8, z: 4.75 }, look: { x: -14.8, z: 4.0, y: 1.6 }, radius: 1.7 },
    gardenSeat: {
      action: 'sit', label: 'Sit among the flowers',
      stand: { x: -11.2, z: 7.1 }, look: { x: -11.2, z: 6.05, y: 0.6 }, radius: 1.5,
      seat: { x: -11.2, z: 6.05, y: 0.59, yaw: Math.PI, camYaw: Math.PI, front: 0.26, spot: 'bench' },
    },

    /* ---- the prayer walk ---- */
    wishWalk: { action: 'ribbon', line: 'walk', stand: { x: 7.35, z: -6.2 }, look: { x: 8.12, z: -6.2, y: 2.2 }, radius: 1.6 },

    /* ---- lamp hall: the shrine ---- */
    altar: { action: 'altar', stand: { x: 1.55, z: 7.15 }, look: { x: 0.2, z: 8.9, y: 1.2 }, radius: 1.8 },
    lamp: { action: 'lamp', id: 'lamp', stand: { x: -1.55, z: 7.15 }, look: { x: 0, z: 9.7, y: 1.4 }, radius: 1.8 },

    /* ---- lamp hall: lamps, incense and offerings, two of each ---- */
    lampGateW: { action: 'lamp', id: 'lampGateW', stand: { x: -1.95, z: 2.05 }, look: { x: -1.95, z: 1.15, y: 1.1 }, radius: 1.4 },
    lampGateE: { action: 'lamp', id: 'lampGateE', stand: { x: 1.95, z: 2.05 }, look: { x: 1.95, z: 1.15, y: 1.1 }, radius: 1.4 },
    lampWallW: { action: 'lamp', id: 'lampWallW', stand: { x: -4.35, z: 3.0 }, look: { x: -5.2, z: 3.0, y: 1.4 }, radius: 1.5 },
    lampWallE: { action: 'lamp', id: 'lampWallE', stand: { x: 4.35, z: 3.0 }, look: { x: 5.2, z: 3.0, y: 1.4 }, radius: 1.5 },
    incenseW: { action: 'incense', id: 'incenseW', stand: { x: -4.4, z: 4.9 }, look: { x: -5.42, z: 4.9, y: 1.15 }, radius: 1.4 },
    incenseE: { action: 'incense', id: 'incenseE', stand: { x: 4.4, z: 4.9 }, look: { x: 5.42, z: 4.9, y: 1.15 }, radius: 1.4 },
    offerW: { action: 'offer', id: 'offerW', stand: { x: -3.95, z: 6.7 }, look: { x: -4.85, z: 6.7, y: 0.95 }, radius: 1.4 },
    offerE: { action: 'offer', id: 'offerE', stand: { x: 3.95, z: 6.7 }, look: { x: 4.85, z: 6.7, y: 0.95 }, radius: 1.4 },

    /* ---- lotus pool: water, lamps and seats all round it ---- */
    water: { action: 'water', stand: { x: 7.7, z: 3.0 }, look: { x: 10.4, z: 3.0, y: 0.15 }, radius: 2.2, splash: { x: 8.9, z: 3.0 } },
    waterN: { action: 'water', stand: { x: 12.2, z: 7.3 }, look: { x: 12.2, z: 6.4, y: 0.2 }, radius: 1.8, splash: { x: 12.2, z: 6.75 } },
    waterS: { action: 'water', stand: { x: 12.4, z: -1.75 }, look: { x: 12.4, z: -0.5, y: 0.2 }, radius: 1.8, splash: { x: 12.4, z: -0.4 } },
    diya: { action: 'diya', stand: { x: 7.65, z: 4.6 }, look: { x: 10.6, z: 4.5, y: 0.2 }, radius: 1.9, float: { x: 9.3, z: 3.2 } },
    diyaN: { action: 'diya', stand: { x: 10.3, z: 7.45 }, look: { x: 11.6, z: 6.0, y: 0.2 }, radius: 1.7, float: { x: 11.6, z: 6.0 } },
    diyaS: { action: 'diya', stand: { x: 12.4, z: -1.75 }, look: { x: 12.4, z: -0.3, y: 0.2 }, radius: 1.7, float: { x: 12.4, z: -0.3 } },
    pondbench: {
      action: 'sit', label: 'Sit by the pool',
      stand: { x: 9.4, z: 7.4 }, look: { x: 12.6, z: 3.0, y: 0.25 }, radius: 1.7,
      seat: { x: 9.4, z: 8.4, y: 0.54, yaw: Math.PI, camYaw: Math.PI, spot: 'pondbench' },
    },
    pondbenchS: {
      action: 'sit', label: 'Sit by the pool',
      stand: { x: 13.8, z: -2.25 }, look: { x: 13.8, z: -1.3, y: 0.6 }, radius: 1.6,
      seat: { x: 13.8, z: -1.3, y: 0.54, yaw: 0, camYaw: 0, spot: 'pondbench' },
    },

    /* ---- hill terrace ---- */
    // b36: the pause used to stand at (0, 18.2) — dead in front of the terrace
    // bench — so standing at the bench offered `Pause at the terrace` first and
    // the seat was never reached. The pause now stands a little west of the
    // bench, at the rail, and the bench keeps its own front step.
    terrace: { action: 'terrace', stand: { x: -3.4, z: 19.3 }, look: { x: -3.4, z: 26, y: 2.0 }, radius: 2.0 },
    hillseat: {
      action: 'sit', label: 'Sit on the hill seat',
      stand: { x: -5.2, z: 15.45 }, look: { x: -5.2, z: 23, y: 2.7 }, radius: 1.8,
      seat: { x: -5.2, z: 16.35, y: 1.86, yaw: 0, style: 'bench', front: 0.26, spot: 'hillseat' },
    },
    seatTerr: {
      action: 'sit', label: 'Sit on the terrace bench',
      stand: { x: 0, z: 18.2 }, look: { x: 0, z: 19.0, y: 0.9 }, radius: 1.6,
      seat: { x: 0, z: 19.0, y: 1.79, yaw: 0, camYaw: 0, spot: 'bench' },
    },
    wave: { action: 'wave', stand: { x: 2.4, z: 18.5 }, look: { x: 2.4, z: 30, y: 3.2 }, radius: 1.9 },

    /* ---- roof terrace: the two cushions at the front rail, and its lamp ---- */
    roofSeatW: {
      action: 'sit', label: 'Sit & watch the sunset',
      stand: { x: -1.7, z: 2.15 }, look: { x: -1.1, z: -6, y: 3.6 }, radius: 1.7, level: ROOF.y,
      seat: { x: -0.78, z: 0.74, y: 5.15, yaw: Math.PI, camYaw: Math.PI, style: 'floor', dist: 4.6, spot: 'roof' },
    },
    roofSeatE: {
      action: 'sit', label: 'Sit & watch the sunset',
      stand: { x: 1.7, z: 2.15 }, look: { x: 1.1, z: -6, y: 3.6 }, radius: 1.7, level: ROOF.y,
      seat: { x: 0.78, z: 0.74, y: 5.15, yaw: Math.PI, camYaw: Math.PI, style: 'floor', dist: 4.6, spot: 'roof' },
    },
    roofLamp: {
      action: 'lamp', id: 'roofLamp', toggle: true,
      stand: { x: -3.7, z: 2.55 }, look: { x: -3.7, z: 1.45, y: 6.05 }, radius: 1.6, level: ROOF.y,
    },

    /* ---- the tower: the scramble up its south face, and the crown ---- */
    towerBase: {
      action: 'climb', label: 'Climb the tower',
      stand: { x: 0.0, z: 6.16 }, look: { x: 0, z: 8.0, y: 6.0 }, radius: 2.5, level: ROOF.y,
    },
    towerTop: {
      action: 'climbDown', label: 'Climb down',
      stand: { x: -0.72, z: 9.20 }, look: { x: -1.2, z: 26, y: 10.6 }, radius: 1.9, level: world.climb.top,
    },

    /* ---- the meadow walk ---- */
    pipalSeat: {
      action: 'sit', label: 'Sit under the pipal',
      // b31: the stand spot used to be 1.95 m north of the plaza, inside the
      // brook's no-wading band that runs under the plaza's north rim — standing up
      // from the seat landed her in it, and every step was refused, so she could
      // not walk away at all (the screenshot with this note). The spot is now on
      // the plaza's south-east side, on the ring path and clear of both the trunk
      // and the fence.
      stand: { x: PLAZA.x + 0.45, z: PLAZA.z - 0.55 }, look: { x: PLAZA.x, z: PLAZA.z, y: 0.55 }, radius: 1.9,
      seat: { x: PLAZA.x - 0.10, z: PLAZA.z + 0.30, y: 0.27, yaw: 0.45, camYaw: 0.45, style: 'floor', dist: 5.0, spot: 'pipal' },
    },
    fieldBench: {
      action: 'sit', label: 'Sit and look back at the temple',
      stand: { x: fieldBench.x, z: fieldBench.z + 1.05 }, look: { x: fieldBench.x, z: fieldBench.z, y: 0.6 }, radius: 1.8,
      seat: { x: fieldBench.x, z: fieldBench.z, y: 0.54, yaw: 0, camYaw: 0, spot: 'bench' },
    },
    shrine: {
      action: 'pause', label: 'Rest at the field shrine',
      stand: { x: shrineAt.x + 1.55, z: shrineAt.z + 0.55 }, look: { x: shrineAt.x, z: shrineAt.z, y: 1.1 }, radius: 1.7,
      title: 'The field shrine',
      text: 'A small lamp in a carved niche, and marigolds someone left this morning. The tower has kept its eye on this corner of the field all evening.',
    },
  };

  // six mats, three down each side of the runner
  hall.mats.forEach((m, i) => {
    const side = m.x < 0 ? -1 : 1;
    world.stations[`mat${i + 1}`] = {
      action: 'sit', label: 'Sit & meditate',
      stand: { x: side * 1.85, z: m.z },
      look: { x: 0, z: 9.2, y: 1.2 },
      radius: 1.5,
      seat: { x: m.x, z: m.z, y: 0.76, yaw: 0, camYaw: 0, dist: 4.6, style: 'floor', spot: 'mat' },
    };
  });
  // every station knows its own key, so the actions can carry per-object state,
  // and the floor it stands on — the roof offer nothing to a visitor in the hall
  for (const key of Object.keys(world.stations)) {
    const st = world.stations[key];
    st.id = key;
    if (st.level == null) st.level = heightAt(st.stand.x, st.stand.z, 0.3);
  }

  /* ------------------------------ animations ------------------------------- */

  let bellSwing = 0;
  let bellSwingVel = 0;
  let lampLit = 0;
  let diyaLit = 0;

  world.ringBell = () => {
    bellSwingVel += 1.35;
  };
  world.setOffering = (on) => { world.offering.visible = !!on; };

  // Every lamp, burner and offering bowl has its own state, so two visitors can
  // light two different lamps at the same moment and both stay lit.
  world.setLamp = (id, on) => {
    const c = hall.lampClusters[id];
    if (c) c.target = on ? 1 : 0;
    if (id === 'lamp') {
      lampLit = on ? 1 : 0;
      diyaLit = on ? 1 : 0;
    }
    return !!c || id === 'lamp';
  };
  world.isLampLit = (id) => {
    if (id === 'lamp') return lampLit > 0.5;
    const c = hall.lampClusters[id];
    return !!c && c.level > 0.5;
  };
  world.setIncense = (id, on) => {
    const b = devices.incense[id];
    if (b) b.target = on ? 1 : 0;
    return !!b;
  };
  world.isIncenseLit = (id) => {
    const b = devices.incense[id];
    return !!b && b.level > 0.5;
  };
  // kept for older callers
  world.lightLamp = () => world.setLamp('lamp', true);
  world.lightDiyas = () => { diyaLit = 1; };
  world.isLit = () => lampLit > 0.5;
  world.lightIncense = () => Object.keys(devices.incense).forEach((id) => world.setIncense(id, true));

  world.update = (dt, t, camera) => {
    world.time = t;
    if (camera) {
      pointScale.value = (renderer.domElement.height * 0.5) / Math.tan((camera.fov * Math.PI) / 360);
    }
    // bell swings back and forth and slowly settles
    bellSwingVel += (-bellSwing * 9.0 - bellSwingVel * 1.5) * dt;
    bellSwing += bellSwingVel * dt;
    if (bellRig.group) {
      bellRig.group.rotation.z = bellSwing * 0.1;
      bellRig.group.rotation.x = bellSwing * 0.16;
    }
    if (bellRig.rope) {
      // the rope follows the clapper, and dips while it is pulled
      bellRig.rope.rotation.z = bellSwing * 0.07;
    }

    // flames: a slow flicker on every lit wick
    const flick = 0.86 + 0.14 * Math.sin(t * 9.1) * Math.sin(t * 3.3 + 1);
    hall.diyas.forEach((d, i) => {
      const on = diyaLit > 0 && (i / hall.diyas.length) < diyaLit;
      d.flame.material.opacity += ((on ? 0.95 : 0) - d.flame.material.opacity) * Math.min(1, dt * 4);
      d.flame.scale.y = 0.8 + flick * 0.35;
      d.glow.material.opacity += ((on ? 0.75 : 0) - d.glow.material.opacity) * Math.min(1, dt * 4);
      d.glow.scale.setScalar((0.7 + flick * 0.3) * (on ? 1 : 0.4));
    });
    if (world.pond) {
      world.pond.material.uniforms.uTime.value = t;
    }
    // lantern haloes breathe a little
    world.updates.forEach((u) => u(dt, t));

    // --- the small rituals ---
    // three brass bells swinging on their cords, settling like pendulums
    devices.bells.forEach((b) => {
      b.swayVel += (-b.sway * 11 - b.swayVel * 1.5) * dt;
      b.sway += b.swayVel * dt;
      b.swing.rotation.z = b.sway * 0.26;
      b.swing.rotation.x = b.sway * 0.08;
    });
    // the pair of bells just inside the hall door
    devices.hallBells.forEach((b) => {
      b.swayVel += (-b.sway * 10 - b.swayVel * 1.4) * dt;
      b.sway += b.swayVel * dt;
      b.swing.rotation.z = b.sway * 0.3;
      b.swing.rotation.x = b.sway * 0.09;
    });
    // every lamp the visitor has lit, easing on flame by flame
    Object.values(hall.lampClusters).forEach((c) => {
      c.level += ((c.target || 0) - c.level) * Math.min(1, dt * 2.6);
      c.flames.forEach((f, i) => {
        const on = Math.min(1, Math.max(0, c.level * 1.6 - i * 0.22));
        f.mesh.material.opacity = on * 0.95;
        f.mesh.scale.y = 0.7 + on * (0.5 + flick * 0.3);
        f.glow.material.opacity = on * 0.8;
        f.glow.scale.setScalar(0.5 + on * (0.45 + flick * 0.2));
      });
      c.halo.material.opacity = c.level * (0.24 + flick * 0.08);
      c.halo.scale.setScalar(2.2 + c.level * (0.9 + flick * 0.25));
      if (c.light) c.light.intensity = c.level * 7.5;
    });
    // the candle niches along the side walls
    hall.niches.forEach((n, i) => {
      const f = 0.82 + 0.18 * Math.sin(t * 7.3 + i * 1.9) * Math.sin(t * 2.7 + i);
      n.flame.scale.y = 0.75 + f * 0.4;
      n.glow.material.opacity = 0.42 + f * 0.25;
      n.glow.scale.setScalar(0.6 + f * 0.2);
    });
    // incense: each burner lights, embers and smokes on its own
    Object.values(devices.incense).forEach((b) => {
      b.level += ((b.target || 0) - b.level) * Math.min(1, dt * 2.0);
      const lit = b.level;
      b.sticks.forEach((s) => {
        s.ember.material.opacity += ((lit ? 0.95 : 0) - s.ember.material.opacity) * Math.min(1, dt * 2.2);
        s.halo.material.opacity += ((lit ? 0.55 : 0) - s.halo.material.opacity) * Math.min(1, dt * 2.2);
        const f = 0.85 + 0.15 * Math.sin(t * 5.5 + s.seed) * Math.sin(t * 2.1 + s.seed);
        s.halo.scale.setScalar(0.26 * f);
      });
      b.smoke.forEach((s, i) => {
        const p = ((t * 0.055 + i / b.smoke.length) % 1);
        s.position.y = b.y + p * 2.0;
        s.position.x = b.x + Math.sin(p * 4.4 + i) * (0.1 + p * 0.5) + p * 0.25;
        s.position.z = b.z + Math.cos(p * 3.2 + i * 0.7) * (0.08 + p * 0.35);
        s.scale.setScalar((0.16 + p * 0.62) * (0.6 + lit * 0.4));
        s.material.opacity = lit * 0.15 * (1 - p) * Math.min(1, p * 5);
      });
    });
    // clay lamps drifting on the lotus pool
    devices.diyas.forEach((d, i) => {
      d.age += dt;
      if (d.fixed) {
        // a visitor's lamp, drawn where they set it: a breath of drift at the rim
        d.group.position.x = d.fx + Math.sin(d.age * 0.35 + d.phase) * 0.06;
        d.group.position.z = d.fz + Math.cos(d.age * 0.29 + d.phase) * 0.05;
        d.group.position.y = d.level + 0.02 + Math.sin(t * 1.3 + i * 2.1) * 0.008;
        d.group.rotation.y += dt * 0.05;
        d.group.rotation.z = Math.sin(t * 1.1 + i) * 0.06;
      } else {
        const a = d.a0 + d.age * d.speed;
        const r = d.r0 + 0.06 * Math.sin(d.age * 0.21 + d.phase);
        d.group.position.x = d.cx + Math.cos(a) * d.rx * r;
        d.group.position.z = d.cz + Math.sin(a) * d.rz * r;
        d.group.position.y = d.level + 0.02 + Math.sin(t * 1.3 + i * 2.1) * 0.008;
        d.group.rotation.y += dt * 0.06;
        d.group.rotation.z = Math.sin(t * 1.1 + i) * 0.05;
      }
      const flick = 0.82 + 0.18 * Math.sin(t * 8 + i * 3.1) * Math.sin(t * 3.3 + i);
      d.wick.scale.y = 0.85 + flick * 0.3;
      d.glow.scale.setScalar(0.8 + flick * 0.25);
      d.glow.material.opacity = 0.5 + flick * 0.25;
    });
    // ribbons on the wish line breathing in the evening air
    devices.ribbons.forEach((r) => {
      r.mesh.rotation.z = Math.sin(t * 1.5 + r.phase) * 0.16 + Math.sin(t * 3.1 + r.phase) * 0.05;
      r.mesh.rotation.x = Math.sin(t * 0.9 + r.phase * 2) * 0.12;
      r.tag.rotation.z = r.mesh.rotation.z * 0.7;
      r.tag.position.x = r.mesh.position.x + Math.sin(t * 1.5 + r.phase) * 0.05;
    });
    // the marigold pile on the altar keeps a faint glow
    if (devices.altarPile) devices.altarPile.rotation.y = Math.sin(t * 0.12) * 0.05;
  };

  world.splash = (x, z) => {
    if (!world.pond) return;
    world.pond.material.uniforms.uTouch.value.set(x, 0, world.time || 0);
    // expanding rings on the surface, fading out
    const rings = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.1, 0.14, 40),
        new THREE.MeshBasicMaterial({ color: 0xffe0b8, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(x, world.pond.level + 0.012, z);
      ring.userData.delay = i * 0.35;
      rings.add(ring);
    }
    scene.add(rings);
    let age = 0;
    const step = (dt) => {
      age += dt;
      let done = true;
      rings.children.forEach((r) => {
        const a = age - r.userData.delay;
        if (a < 0) { r.visible = false; done = false; return; }
        r.visible = true;
        const k = a / 2.2;
        r.scale.setScalar(1 + k * 12);
        r.material.opacity = Math.max(0, 0.5 * (1 - k));
        if (k < 1) done = false;
      });
      if (done) {
        scene.remove(rings);
        const i = world.updates.indexOf(step);
        if (i >= 0) world.updates.splice(i, 1);
      }
    };
    world.updates.push(step);
  };

  return world;
}
