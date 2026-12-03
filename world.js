import * as THREE from './three.module.js?v=b19';
import { repeat } from './textures.js?v=b19';

/* ------------------------------------------------------------------------- *
 *  Lamp Courtyard — the dusk world
 *  A Hindu-temple-inspired courtyard built from an original design: a pillared
 *  lamp hall, a bell-and-flower garden on the left, a lotus pool on the right,
 *  and a hill terrace behind the hall looking out over layered dusk ridges.
 *
 *  Coordinates: +z is north (toward the temple and the terrace), +x is east.
 *  Ground level is y = 0 except for the hall plinth (0.42) and the terrace.
 * ------------------------------------------------------------------------- */

export const BOUNDS = { minX: -17.4, maxX: 17.4, minZ: -17.6, maxZ: 20.4 };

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

/* --------------------------------- world ---------------------------------- */

export function buildWorld(scene, T, renderer) {
  const world = {
    colliders: { circles: [], rects: [] },
    stations: {},
    lamps: [],
    glowSprites: [],
    updates: [],
    beforeRender: () => {},
  };

  // Colliders carry the height of the thing that blocks, so the camera can tell
  // a knee-high balustrade from a full wall. `top` is the absolute world height
  // the obstacle reaches; nav walking ignores it (as before), the camera reads it.
  const circle = (x, z, r, top = 99) => world.colliders.circles.push({ x, z, r, top });
  const rect = (minX, maxX, minZ, maxZ, top = 99) => world.colliders.rects.push({ minX, maxX, minZ, maxZ, top });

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

  /* --------------------------------- sky ---------------------------------- */

  const SUN_DIR = new THREE.Vector3(-0.36, 0.115, 0.93).normalize();

  const skyGeo = new THREE.SphereGeometry(420, 40, 26);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(0x131532) },
      uMid: { value: new THREE.Color(0x58406f) },
      uHorizon: { value: new THREE.Color(0xeb9b64) },
      uHaze: { value: new THREE.Color(0xf3b184) },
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
      uniform vec3 uZenith, uMid, uHorizon, uHaze, uSunDir, uSunColor;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.30, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.92, h));
        float sun = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sun, 500.0) * 2.6;
        col += uSunColor * pow(sun, 16.0) * 0.22;
        col += vec3(1.0, 0.55, 0.3) * pow(sun, 3.0) * 0.035;
        float belt = exp(-pow((h - 0.015) * 16.0, 2.0));
        col += uHaze * belt * 0.28;
        // the colours above are authored in sRGB (and stored linear by THREE.Color):
        // encode once for the display so the sky keeps its painted look
        col = pow(clamp(col, 0.0, 1.0), vec3(0.4545));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.frustumCulled = false;
  scene.add(sky);

  // stars — a soft dust of them, brightest overhead
  {
    const count = 420;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    for (let i = 0; i < count; i += 1) {
      const a = rand() * Math.PI * 2;
      const el = Math.asin(0.08 + rand() * 0.92);
      const r = 380;
      pos[i * 3] = Math.cos(a) * Math.cos(el) * r;
      pos[i * 3 + 1] = Math.sin(el) * r;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(el) * r;
      size[i] = 0.6 + rand() * 1.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uTex: { value: T.dust }, uOpacity: { value: 0.85 } },
      vertexShader: /* glsl */`
        attribute float aSize;
        varying float vFade;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vFade = smoothstep(-0.05, 0.6, normalize(position).y);
          gl_PointSize = aSize * 2.2;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex; uniform float uOpacity;
        varying float vFade;
        void main() {
          vec4 c = texture2D(uTex, gl_PointCoord);
          gl_FragColor = vec4(vec3(1.0, 0.94, 0.86), c.a * vFade * uOpacity);
        }`,
    });
    const stars = new THREE.Points(geo, mat);
    stars.frustumCulled = false;
    scene.add(stars);
  }

  // a band of thin dusk cloud low on the horizon
  {
    const W = 1024;
    const H = 256;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < 46; i += 1) {
      const y = H * (0.28 + Math.pow(rand(), 1.6) * 0.62);
      const x = rand() * W;
      const w = 80 + rand() * 320;
      const h = 3 + rand() * 12;
      const g = ctx.createLinearGradient(0, y - h, 0, y + h);
      const warm = rand() < 0.55;
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.5, warm ? 'rgba(255,186,140,0.20)' : 'rgba(120,96,150,0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, h, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(360, 360, 120, 48, 1, true),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false, opacity: 0.85 }),
    );
    band.position.y = 34;
    scene.add(band);
  }

  /* -------------------------------- ridges -------------------------------- */

  scene.fog = new THREE.FogExp2(0x6f5870, 0.0125);

  function ridgeRing(radius, height, color, seed, segments = 220) {
    let s = seed;
    const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const heights = [];
    for (let i = 0; i < segments; i += 1) {
      const t = i / segments;
      const h = 0.30 * Math.sin(t * Math.PI * 2 * 2 + seed) + 0.16 * Math.sin(t * Math.PI * 2 * 5 + seed * 2)
        + 0.07 * Math.sin(t * Math.PI * 2 * 9 + seed * 3) + 0.02 * (r() - 0.5);
      heights.push(Math.max(0.22, 0.62 + h * 0.5));
    }
    const geo = new THREE.BufferGeometry();
    const verts = [];
    const colors = [];
    const base = new THREE.Color(color);
    const shade = base.clone().multiplyScalar(0.86);
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const h0 = heights[i] * height;
      const h1 = heights[(i + 1) % segments] * height;
      const x0 = Math.sin(a0) * radius, z0 = Math.cos(a0) * radius;
      const x1 = Math.sin(a1) * radius, z1 = Math.cos(a1) * radius;
      // a thin quad strip from the ground to the crest
      verts.push(x0, -2, z0, x1, -2, z1, x1, h1, z1);
      verts.push(x0, -2, z0, x1, h1, z1, x0, h0, z0);
      colors.push(shade.r, shade.g, shade.b, shade.r, shade.g, shade.b, base.r, base.g, base.b);
      colors.push(shade.r, shade.g, shade.b, base.r, base.g, base.b, base.r, base.g, base.b);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
    mesh.renderOrder = -5;
    return mesh;
  }

  // farther ridges are hazier and lighter — the layered look from the terrace
  scene.add(ridgeRing(230, 30, 0xa4798a, 2));
  scene.add(ridgeRing(175, 24, 0x7f5a6e, 9));
  scene.add(ridgeRing(132, 17, 0x5c4460, 17));
  scene.add(ridgeRing(98, 11, 0x42334e, 23));
  scene.add(ridgeRing(70, 6.5, 0x31283c, 31));

  // the valley beyond the terrace: a dark floor and a band of low haze
  {
    const valley = new THREE.Mesh(new THREE.PlaneGeometry(320, 160), new THREE.MeshBasicMaterial({ color: 0x262738, fog: true }));
    valley.rotation.x = -Math.PI / 2;
    valley.position.set(0, 0.01, 102);
    valley.receiveShadow = false;
    scene.add(valley);
    const haze = new THREE.Mesh(new THREE.PlaneGeometry(320, 16), new THREE.MeshBasicMaterial({ color: 0x9c7a92, transparent: true, opacity: 0.12, depthWrite: false, fog: false }));
    haze.position.set(0, 7, 66);
    scene.add(haze);
  }

  // sun glow low over the ridges
  {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: T.poolWarm, color: 0xffb070, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.position.copy(SUN_DIR).multiplyScalar(340);
    glow.scale.set(240, 180, 1);
    scene.add(glow);
  }

  /* --------------------------------- land --------------------------------- */

  {
    const land = new THREE.Mesh(new THREE.CircleGeometry(200, 64), M.grass);
    land.rotation.x = -Math.PI / 2;
    land.position.y = -0.02;
    land.receiveShadow = true;
    scene.add(land);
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
    rect(x - 1.1, x + 1.1, z - 0.45, z + 0.45, 1.05);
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
    lanternPost(-6.9, z);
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
      rect(sx * (COL_X + 1.9), sx * (COL_X + 2.2), -17.0, -1.1, 1.1);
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
    // a row of potted marigolds along the foot of the temple
    for (let i = 0; i < 8; i += 1) {
      const x = -3.5 + i * 1.0;
      const z = -0.72;
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.28, 10), M.terra);
      pot.position.set(x, 0.14, z);
      pot.castShadow = true;
      courtyard.add(pot);
      const bloom = new THREE.Mesh(blobGeometry(0.19, 120 + i), std({ color: 0xef9a35, roughness: 0.7, emissive: 0x552000, emissiveIntensity: 0.35 }));
      bloom.position.set(x, 0.42, z);
      bloom.scale.y = 0.8;
      courtyard.add(bloom);
    }
  }

  /* -------------------------------- temple -------------------------------- */

  const temple = new THREE.Group();
  scene.add(temple);
  const hall = { lamps: [], diyas: [], flameLights: [] };

  {
    const P = 0.42; // plinth top
    // plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(11.6, P, 10.9), M.carved);
    plinth.position.set(0, P / 2, 4.35);
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    temple.add(plinth);
    // plinth moulding
    const mouldTop = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.09, 11.2), M.carved);
    mouldTop.position.set(0, P - 0.04, 4.35);
    temple.add(mouldTop);
    const mouldBase = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.12, 11.2), M.carvedDeep);
    mouldBase.position.set(0, 0.06, 4.35);
    temple.add(mouldBase);

    // three front steps, each a carved slab
    for (let i = 0; i < 3; i += 1) {
      const w = 3.9 + i * 0.34;
      const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.15, 0.52), M.marble);
      step.position.set(0, 0.07 + i * 0.13, -2.28 + i * 0.42);
      step.castShadow = true;
      step.receiveShadow = true;
      temple.add(step);
    }
    // the plinth edge either side of the steps is a low carved wall
    for (const sx of [-1, 1]) {
      const w = 4.3;
      const edge = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, 0.4), M.stoneWarm);
      edge.position.set(sx * (2.2 + w / 2), 0.15, -1.02);
      edge.castShadow = true;
      edge.receiveShadow = true;
      temple.add(edge);
      rect(sx > 0 ? 2.2 : -6.5, sx > 0 ? 6.5 : -2.2, -1.25, -0.85, 0.62);
    }

    const WALL_X = 4.95;
    const HALL_BACK = 9.2;
    const HALL_FRONT = 0.35;

    // side walls with carved niches between pilasters
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.9, HALL_BACK - HALL_FRONT), M.plasterWall);
      wall.position.set(sx * WALL_X, P + 1.45, (HALL_FRONT + HALL_BACK) / 2);
      wall.castShadow = true;
      wall.receiveShadow = true;
      temple.add(wall);
      rect(sx * WALL_X - 0.24, sx * WALL_X + 0.24, HALL_FRONT, HALL_BACK, 4.4);
      // pilasters + carved panel niches on the outside face
      let i = 0;
      for (let z = HALL_FRONT + 0.8; z < HALL_BACK - 0.4; z += 1.5) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.5, 0.5), M.carved);
        pil.position.set(sx * (WALL_X + 0.28), P + 1.25, z);
        pil.castShadow = true;
        temple.add(pil);
        // niche plaque
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.25, 0.86), M.carvedDeep);
        panel.position.set(sx * (WALL_X + 0.24), P + 1.35, z + 0.72);
        temple.add(panel);
        const inner = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 0.68), M.carved);
        inner.position.set(sx * (WALL_X + 0.28), P + 1.35, z + 0.72);
        temple.add(inner);
        // a small carved figure in the niche: a seated guardian silhouette
        const fig = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, 0.5, 8), M.carvedDeep);
        body.position.y = 0.25;
        fig.add(body);
        const headf = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), M.carvedDeep);
        headf.position.y = 0.56;
        fig.add(headf);
        const arms = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.07, 0.07), M.carvedDeep);
        arms.position.y = 0.42;
        fig.add(arms);
        fig.position.set(sx * (WALL_X + 0.31), P + 1.0, z + 0.72);
        fig.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
        temple.add(fig);
        i += 1;
      }
    }

    // rear wall behind the sanctum
    const rear = new THREE.Mesh(new THREE.BoxGeometry(10.3, 3.3, 0.5), M.plasterWall);
    rear.position.set(0, P + 1.65, HALL_BACK + 0.1);
    rear.castShadow = true;
    rear.receiveShadow = true;
    temple.add(rear);
    rect(-5.2, 5.2, HALL_BACK - 0.2, HALL_BACK + 0.4, 4.6);

    // front facade: two heavy pillars, a carved lintel and a stepped pediment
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
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.62, 0.8), M.carved);
    lintel.position.set(0, P + 3.92, 0.05);
    lintel.castShadow = true;
    temple.add(lintel);
    // carved dentils under the lintel
    {
      const items = [];
      for (let x = -2.9; x <= 2.9; x += 0.28) items.push({ x, y: P + 3.56, z: -0.3, sx: 1, sy: 1, sz: 1 });
      temple.add(instanced(new THREE.BoxGeometry(0.16, 0.16, 0.16), M.carvedDeep, items));
    }
    // stepped pediment above the lintel (a small vimana face)
    for (let i = 0; i < 3; i += 1) {
      const w = 5.2 - i * 1.0;
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, 0.56), i % 2 ? M.stoneWarm : M.carved);
      tier.position.set(0, P + 4.22 + i * 0.26, 0.02);
      tier.castShadow = true;
      temple.add(tier);
    }
    // a small medallion at the centre of the pediment
    {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.1, 16), M.carvedDeep);
      disc.rotation.x = Math.PI / 2;
      disc.position.set(0, P + 4.32, -0.26);
      temple.add(disc);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), M.gold);
      boss.position.set(0, P + 4.32, -0.32);
      temple.add(boss);
    }
    // garland swag across the entrance lintel
    {
      const swag = [];
      for (let i = 0; i < 14; i += 1) {
        const t = i / 21;
        swag.push({ x: -3.0 + t * 6.0, y: P + 3.62 - Math.sin(t * Math.PI) * 0.22, z: -0.45, s: 0.85 });
      }
      temple.add(instanced(new THREE.SphereGeometry(0.08, 6, 5), M.marigold, swag, { cast: false }));
    }
    // pilasters framing the wall either side of the doorway
    for (const px of [-4.55, -3.15, 3.15, 4.55]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.6, 0.2), M.carved);
      pil.position.set(px, P + 1.95, -0.32);
      pil.castShadow = true;
      temple.add(pil);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.26), M.carvedDeep);
      cap.position.set(px, P + 3.3, -0.32);
      temple.add(cap);
    }

    // three shallow niches on the wall above the entrance
    for (const nx of [-3.4, 0, 3.4]) {
      const recess = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.0, 0.12), M.carved);
      recess.position.set(nx, P + 4.55, -0.28);
      temple.add(recess);
      const inner = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.8, 0.08), std({ color: 0xa9755a, roughness: 0.85 }));
      inner.position.set(nx, P + 4.55, -0.34);
      temple.add(inner);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.06, 0.14), M.brass);
      frame.position.set(nx, P + 5.08, -0.24);
      temple.add(frame);
      const figure = new THREE.Group();
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.42, 8), M.marble);
      torso.position.y = 0.21;
      figure.add(torso);
      const headf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.marble);
      headf.position.y = 0.5;
      figure.add(headf);
      figure.position.set(nx, P + 4.2, -0.38);
      temple.add(figure);
    }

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

    // interior colonnade
    for (const sx of [-1, 1]) {
      for (const z of [1.1, 3.3, 5.5]) {
        const x = sx * 3.35;
        const baseP = lathe([[0.34, 0], [0.36, 0.1], [0.26, 0.2], [0.22, 0.3]], 12, M.carved, { x, y: P, z });
        temple.add(baseP);
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.23, 2.35, 12), M.carved);
        shaft.position.set(x, P + 1.5, z);
        shaft.castShadow = true;
        shaft.receiveShadow = true;
        temple.add(shaft);
        // carved bands and lotus medallions on the shaft
        for (const y of [0.28, 1.25, 2.2]) {
          const band = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.035, 6, 14), M.carved);
          band.rotation.x = Math.PI / 2;
          band.position.set(x, P + y, z);
          temple.add(band);
        }
        const capital = lathe([[0.24, 0], [0.34, 0.12], [0.4, 0.3], [0.16, 0.38]], 10, M.carved, { x, y: P + 2.68, z });
        temple.add(capital);
        for (const [bx, bz] of [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]]) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.16), M.carvedDeep);
          bracket.position.set(x + bx, P + 3.0, z + bz);
          bracket.rotation.z = bx * 0.2;
          bracket.rotation.x = -bz * 0.2;
          temple.add(bracket);
        }
        circle(x, z, 0.3, 3.7);
      }
    }

    // ceiling beams and carved roof slab over the mandapa
    for (const z of [1.1, 3.3, 5.5]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.24, 0.3), M.woodDark);
      beam.position.set(0, P + 3.22, z);
      temple.add(beam);
      // hanging brass lamp from the central beam
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.4, 9.6), M.stoneWarm);
    roof.position.set(0, P + 3.62, 4.75);
    roof.castShadow = true;
    roof.receiveShadow = true;
    temple.add(roof);
    // deep cornice
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(11.9, 0.3, 10.3), M.carved);
    cornice.position.set(0, P + 3.86, 4.75);
    temple.add(cornice);
    {
      const items = [];
      for (let x = -5.7; x <= 5.7; x += 0.34) {
        items.push({ x, y: P + 3.66, z: 10.02, sx: 1, sy: 1, sz: 1 });
        items.push({ x, y: P + 3.66, z: -1.02, sx: 1, sy: 1, sz: 1 });
      }
      temple.add(instanced(new THREE.BoxGeometry(0.14, 0.2, 0.14), M.carvedDeep, items));
    }

    // shikhara over the sanctum: a tall, tapering tower with ribs and corner spires
    {
      const baseY = P + 4.05;
      let w = 4.9;
      let y = baseY;
      for (let i = 0; i < 7; i += 1) {
        const h = 0.78 - i * 0.055;
        const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.9), i % 2 ? M.stoneWarm : M.carved);
        tier.position.set(0, y + h / 2, 7.3);
        tier.castShadow = true;
        tier.receiveShadow = true;
        temple.add(tier);
        // carved band at the foot of each tier
        const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, w * 0.9 + 0.14), M.carvedDeep);
        band.position.set(0, y + 0.05, 7.3);
        temple.add(band);
        // vertical ribs on the front and back faces
        const ribs = [];
        for (let k = -2; k <= 2; k += 1) {
          ribs.push({ x: k * (w / 5.4), y: y + h / 2, z: 7.3 - w * 0.452 - 0.02, sx: 1, sy: h / 0.5, sz: 1 });
          ribs.push({ x: k * (w / 5.4), y: y + h / 2, z: 7.3 + w * 0.452 + 0.02, sx: 1, sy: h / 0.5, sz: 1 });
        }
        temple.add(instanced(new THREE.BoxGeometry(0.1, 0.5, 0.06), M.carvedDeep, ribs, { cast: false }));
        // corner mini-spires
        for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const spire = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 6), M.carved);
          spire.position.set((cx * w) / 2, y + h + 0.08, 7.3 + (cz * w * 0.9) / 2);
          temple.add(spire);
        }
        y += h;
        w *= 0.83;
      }
      const kalasha = lathe([[0.34, 0], [0.4, 0.12], [0.2, 0.36], [0.3, 0.55], [0.12, 0.72], [0.03, 0.84]], 14, M.gold, { x: 0, y, z: 7.3 });
      temple.add(kalasha);
      const finialGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffc06a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
      finialGlow.position.set(0, y + 0.6, 7.3);
      finialGlow.scale.setScalar(2.4);
      temple.add(finialGlow);
    }

    // sanctum: raised altar, railing, lamp stand
    {
      const altar = new THREE.Mesh(new THREE.BoxGeometry(7.0, 0.62, 2.4), M.carved);
      altar.position.set(0, P + 0.31, 8.0);
      altar.castShadow = true;
      temple.add(altar);
      // carved front of the altar
      const relief = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.36, 0.08), M.carvedDeep);
      relief.position.set(0, P + 0.34, 6.76);
      temple.add(relief);
      const items = [];
      for (let x = -3.1; x <= 3.1; x += 0.36) items.push({ x, y: P + 0.34, z: 6.7, rx: Math.PI / 2 });
      temple.add(instanced(new THREE.TorusGeometry(0.11, 0.022, 6, 12), M.carved, items));

      // low carved railing in front of the sanctum (character stops here)
      for (let x = -3.6; x <= 3.6; x += 0.9) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), M.carved);
        post.position.set(x, P + 0.31, 6.35);
        post.castShadow = true;
        temple.add(post);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M.brass);
        knob.position.set(x, P + 0.66, 6.35);
        temple.add(knob);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.1, 0.16), M.carved);
      rail.position.set(0, P + 0.55, 6.35);
      temple.add(rail);
      rect(-3.8, 3.8, 6.2, 6.5, 1.15);

      // tiered brass lamp stand beside the sanctum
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
      stand.position.set(3.05, P + 0.62, 7.0);
      temple.add(stand);
      circle(3.05, 7.0, 0.4, 2.7);

      // five diyas on the threshold of the sanctum
      const diyaSpots = [];
      for (let i = 0; i < 5; i += 1) {
        const x = -1.4 + i * 0.7;
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.07, 0.07, 10), M.brass);
        bowl.position.set(x, P + 0.65, 6.62);
        temple.add(bowl);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.13, 6), new THREE.MeshBasicMaterial({ color: 0xffcf8a, transparent: true, opacity: 0 }));
        flame.position.set(x, P + 0.75, 6.62);
        temple.add(flame);
        const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        glow.position.set(x, P + 0.78, 6.62);
        glow.scale.setScalar(0.9);
        temple.add(glow);
        diyaSpots.push({ flame, glow, x, y: P + 0.7, z: 6.62 });
      }
      hall.diyas = diyaSpots;

      // hanging brass lamps in the hall (a chain and a pierced shade)
      for (const [lx, lz] of [[-1.7, 2.2], [1.7, 4.6]]) {
        const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.55, 5), M.bronze);
        chain.position.set(lx, P + 3.05, lz);
        temple.add(chain);
        const shade = lathe([[0.02, 0], [0.05, 0.06], [0.2, 0.24], [0.26, 0.4], [0.2, 0.42]], 12, M.brass);
        shade.position.set(lx, P + 2.5, lz);
        temple.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
        bulb.position.set(lx, P + 2.55, lz);
        temple.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.set(lx, P + 2.55, lz);
        halo.scale.setScalar(1.4);
        temple.add(halo);
        const light = new THREE.PointLight(0xffb066, 7, 9, 2);
        light.position.set(lx, P + 2.45, lz);
        temple.add(light);
        hall.lamps.push(light);
        world.lamps.push({ x: lx, y: P + 2.55, z: lz, color: 0xffb066, size: 1 });
      }

      // incense: a brass burner on a little stone console against the west wall.
      // The sticks are unlit until the visitor lights them; then the smoke rises.
      {
        const IX = -4.32, IZ = 2.4;
        const console = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.52), M.carved);
        console.position.set(IX, P + 0.45, IZ);
        console.castShadow = true;
        console.receiveShadow = true;
        temple.add(console);
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.62), M.carvedDeep);
        shelf.position.set(IX, P + 0.9, IZ);
        temple.add(shelf);
        const burner = lathe([[0.15, 0], [0.18, 0.05], [0.12, 0.14], [0.05, 0.2]], 12, M.brass, { x: IX, y: P + 0.94, z: IZ });
        temple.add(burner);
        const ash = new THREE.Mesh(new THREE.CircleGeometry(0.14, 14), std({ color: 0x6e6660, roughness: 1 }));
        ash.rotation.x = -Math.PI / 2;
        ash.position.set(IX, P + 1.1, IZ);
        temple.add(ash);
        const sticks = [];
        for (let i = 0; i < 3; i += 1) {
          const a = (i / 3) * Math.PI * 2 + 0.4;
          const sx = IX + Math.cos(a) * 0.045;
          const sz = IZ + Math.sin(a) * 0.045;
          const stick = new THREE.Mesh(
            new THREE.CylinderGeometry(0.006, 0.007, 0.3, 5),
            std({ color: 0x6b4a34, roughness: 0.95 }),
          );
          stick.position.set(sx, P + 1.25, sz);
          temple.add(stick);
          const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0 }));
          ember.position.set(sx, P + 1.4, sz);
          temple.add(ember);
          const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xff9a4a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
          halo.position.copy(ember.position);
          halo.scale.setScalar(0.28);
          temple.add(halo);
          sticks.push({ ember, halo, seed: i * 1.7 });
        }
        const smoke = [];
        for (let i = 0; i < 9; i += 1) {
          const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.dust, color: 0xd8c8b8, transparent: true, opacity: 0, depthWrite: false }));
          s.position.set(IX, P + 1.4, IZ);
          s.scale.setScalar(0.25);
          temple.add(s);
          smoke.push(s);
        }
        world.incenseSticks = sticks;
        world.updates.push((dt, t) => {
          const lit = devices.incense;
          sticks.forEach((s) => {
            s.ember.material.opacity += ((lit ? 0.95 : 0) - s.ember.material.opacity) * Math.min(1, dt * 2.2);
            s.halo.material.opacity += ((lit ? 0.55 : 0) - s.halo.material.opacity) * Math.min(1, dt * 2.2);
            const flick = 0.85 + 0.15 * Math.sin(t * 5.5 + s.seed) * Math.sin(t * 2.1 + s.seed);
            s.halo.scale.setScalar(0.26 * flick);
          });
          smoke.forEach((s, i) => {
            const p = ((t * 0.055 + i / smoke.length) % 1);
            s.position.y = P + 1.4 + p * 2.0;
            s.position.x = IX + Math.sin(p * 4.4 + i) * (0.1 + p * 0.5) + p * 0.25;
            s.position.z = IZ + Math.cos(p * 3.2 + i * 0.7) * (0.08 + p * 0.35);
            s.scale.setScalar((0.16 + p * 0.62) * (0.6 + lit * 0.4));
            s.material.opacity = lit * 0.15 * (1 - p) * Math.min(1, p * 5);
          });
        });
      }
    }

    // ---- shrine niche at the back of the sanctum ----
    {
      const z0 = 9.02;
      const darkStone = std({ map: repeat(T.marble, 2, 2), color: 0x6d4436, roughness: 0.8 });
      const back = new THREE.Mesh(new THREE.BoxGeometry(3.9, 2.7, 0.14), darkStone);
      back.position.set(0, P + 1.35, z0);
      back.receiveShadow = true;
      temple.add(back);
      // niche side pilasters, lintel and a stepped crown
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.7, 0.34), M.carved);
        pil.position.set(sx * 2.0, P + 1.35, z0 - 0.16);
        pil.castShadow = true;
        temple.add(pil);
        for (const y of [0.55, 1.7, 2.5]) {
          const band = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.42), M.carvedDeep);
          band.position.set(sx * 2.0, P + y, z0 - 0.16);
          temple.add(band);
        }
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.3, 0.4), M.carved);
      lintel.position.set(0, P + 2.82, z0 - 0.16);
      lintel.castShadow = true;
      temple.add(lintel);
      for (let i = 0; i < 3; i += 1) {
        const tier = new THREE.Mesh(new THREE.BoxGeometry(4.9 - i * 0.7, 0.22, 0.34), i % 2 ? M.stoneWarm : M.carved);
        tier.position.set(0, P + 3.0 + i * 0.2, z0 - 0.18);
        temple.add(tier);
      }
      // a garland of marigold swags across the niche
      const garlandItems = [];
      for (let i = 0; i < 26; i += 1) {
        const t = i / 25;
        const x = -1.9 + t * 3.8;
        const sag = Math.sin(t * Math.PI) * 0.42;
        garlandItems.push({ x, y: P + 2.62 - sag, z: z0 - 0.3, s: 0.8 + (i % 3) * 0.1 });
      }
      temple.add(instanced(new THREE.SphereGeometry(0.075, 6, 5), M.marigold, garlandItems, { cast: false }));

      // the shrine lamp: a five-tier brass stand, the warmest light in the hall
      const shrine = new THREE.Group();
      shrine.position.set(0, P + 0.62, 8.55);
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

      const shrineLight = new THREE.PointLight(0xffa860, 9, 10, 2);
      shrineLight.position.set(0, P + 2.5, 8.3);
      temple.add(shrineLight);
      hall.lamps.push(shrineLight);
      const shrineGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.glow, color: 0xffb066, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      shrineGlow.position.set(0, P + 2.2, 8.4);
      shrineGlow.scale.setScalar(3.4);
      temple.add(shrineGlow);

      // a marble platform and a pair of brass offering bowls in front of the shrine
      const plat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 1.0), M.marble);
      plat.position.set(0, P + 0.71, 7.55);
      plat.receiveShadow = true;
      temple.add(plat);
      for (const sx of [-1, 1]) {
        const bowlSmall = lathe([[0.16, 0], [0.17, 0.05], [0.09, 0.1]], 10, M.brass);
        bowlSmall.position.set(sx * 0.9, P + 0.8, 7.5);
        temple.add(bowlSmall);
      }
    }

    // ---- ceiling: a carved coffer grid under the roof, on a warm frieze ----
    {
      const ceil = new THREE.Mesh(new THREE.PlaneGeometry(9.7, 8.9), std({ map: repeat(T.woodDark, 3, 3), color: 0x9c6a49, roughness: 0.86 }));
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(0, P + 3.3, 4.75);
      ceil.receiveShadow = true;
      temple.add(ceil);
      const coffers = [];
      for (let x = -4.2; x <= 4.2; x += 0.9) {
        for (let z = 0.9; z <= 8.6; z += 0.9) {
          coffers.push({ x, y: P + 3.26, z, sx: 1, sy: 1, sz: 1 });
        }
      }
      temple.add(instanced(new THREE.BoxGeometry(0.62, 0.06, 0.62), M.carvedDeep, coffers, { cast: false }));
      for (let z = 0.9; z <= 8.8; z += 1.9) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(9.9, 0.2, 0.22), M.woodDark);
        beam.position.set(0, P + 3.34, z);
        temple.add(beam);
      }
      // frieze band along the top of both walls
      for (const sx of [-1, 1]) {
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, HALL_BACK - HALL_FRONT), M.carvedDeep);
        frieze.position.set(sx * (WALL_X - 0.2), P + 3.1, (HALL_FRONT + HALL_BACK) / 2);
        temple.add(frieze);
        const motifs = [];
        for (let z = HALL_FRONT + 0.6; z < HALL_BACK - 0.3; z += 0.62) {
          motifs.push({ x: sx * (WALL_X - 0.29), y: P + 3.1, z, rx: Math.PI / 2 });
        }
        temple.add(instanced(new THREE.TorusGeometry(0.12, 0.022, 5, 10), M.carved, motifs, { cast: false }));
      }
    }

    // interior floor: polished marble aisle with a warm runner of stone
    const aisle = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 8.4), M.marble);
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0, P + 0.008, 4.6);
    aisle.receiveShadow = true;
    temple.add(aisle);
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 7.6), std({ color: 0x8e4536, roughness: 0.82 }));
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, P + 0.014, 3.4);
    runner.receiveShadow = true;
    temple.add(runner);

    // warm interior light
    const hallLight = new THREE.PointLight(0xffb070, 6, 12, 2);
    hallLight.position.set(0, P + 2.6, 4.4);
    temple.add(hallLight);
    hall.lamps.push(hallLight);

    // a black marble step at the threshold, and a bell rope? no — keep the plan clean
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
      [-14.6, -0.2, 2.6], [-10.2, -1.4, 1.9], [-15.2, 5.4, 2.2], [-8.6, 3.4, 1.7],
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
        const crown = new THREE.Mesh(blobGeometry(1.5 + rand() * 0.9, 40 + i), i % 2 ? M.leaf : M.leafDark);
        crown.position.set(tx + rnd(-1.6, 1.6), 3.6 + rnd(-0.3, 0.8), tz + rnd(-1.6, 1.6));
        crown.scale.y = 0.72;
        crown.castShadow = true;
        garden.add(crown);
      }
      circle(tx, tz, 0.9);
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
    }
  }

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
    rect(-8.5, 8.5, 20.2, 20.7, 2.35);
    rect(-8.5, -8.0, 14.4, 20.5, 2.35);
    rect(8.0, 8.5, 14.4, 20.5, 2.35);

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
      circle(x, z, 0.4, 4.4);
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
      m.position.y = 0.017;
      m.receiveShadow = true;
      return m;
    }
    const leftCurve = [[-2.2, -1.4], [-4.0, -1.0], [-5.6, 0.2], [-6.4, 2.2], [-6.6, 5.0], [-6.6, 9.0], [-5.6, 11.6], [-3.4, 12.3], [-1.5, 12.5]];
    const rightCurve = [[2.2, -1.4], [4.0, -1.0], [5.6, 0.2], [6.4, 2.2], [6.6, 5.0], [6.6, 9.0], [5.6, 11.6], [3.4, 12.3], [1.5, 12.5]];
    scene.add(pathQuad(leftCurve, 2.2, M.path));
    scene.add(pathQuad(rightCurve, 2.2, M.path));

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
    for (const [px, pz] of [[-6.9, 3.2], [-6.9, 7.2], [6.9, 3.2], [6.9, 7.2], [-4.6, 12.0], [4.6, 12.0]]) {
      dots.push({ x: px, y: 0.022, z: pz, rx: -Math.PI / 2 });
    }
    scene.add(instanced(dotGeo, dotMat, dots, { cast: false }));
  }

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
        const crown = new THREE.Mesh(blobGeometry((1.15 + rand() * 0.85) * s, Math.floor(x * 31 + z * 17 + i)), i % 3 === 0 ? M.leafLight : i % 2 ? M.leaf : M.leafDark);
        crown.position.set(x + rnd(-1.2, 1.2) * s, (3.0 + rnd(0, 1.1)) * s, z + rnd(-1.2, 1.2) * s);
        crown.scale.y = 0.78;
        crown.castShadow = true;
        crown.receiveShadow = true;
        scene.add(crown);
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
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * sc, 0.28 * sc, 2.6 * sc, 7), std({ map: repeat(T.wood, 1, 2), color: 0x7d5f48, roughness: 0.95 }));
      trunk.position.set(x, 1.3 * sc, z);
      trunk.castShadow = true;
      scene.add(trunk);
      for (let b = 0; b < 3; b += 1) {
        const crown = new THREE.Mesh(blobGeometry((1.0 + rand() * 0.7) * sc, 500 + i * 5 + b), b === 0 ? M.leafDark : M.leaf);
        crown.position.set(x + rnd(-0.8, 0.8), (2.7 + rand() * 0.9) * sc, z + rnd(-0.8, 0.8));
        crown.scale.y = 0.9;
        crown.castShadow = true;
        scene.add(crown);
      }
      circle(x, z, 0.4 * sc);
    }

    // rocks and shrubs at the edges of the courtyard
    for (let i = 0; i < 26; i += 1) {
      const a = rand() * Math.PI * 2;
      const r = 17 + rand() * 5;
      const x = Math.cos(a) * r, z = Math.sin(a) * r + 2;
      if (Math.abs(x) < 9 && z < -14) continue;
      const s = 0.5 + rand() * 1.3;
      const rock = new THREE.Mesh(rockGeometry(s, 1, 70 + i), M.rock);
      rock.position.set(x, s * 0.28, z);
      rock.scale.y = 0.6;
      rock.rotation.y = rand() * 6;
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }

    // fireflies drifting over the garden and the water
    const flyCount = 90;
    const flyPos = new Float32Array(flyCount * 3);
    const flySeed = [];
    for (let i = 0; i < flyCount; i += 1) {
      const zone = i % 3;
      let cx = -12, cz = 3;
      if (zone === 1) { cx = 12.6; cz = 3.0; }
      if (zone === 2) { cx = 0; cz = -9; }
      flyPos[i * 3] = cx + rnd(-5, 5);
      flyPos[i * 3 + 1] = rnd(0.3, 2.4);
      flyPos[i * 3 + 2] = cz + rnd(-4, 4);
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
    // tiny village lights in the valley far below the terrace
    const lightCount = 52;
    const pos = new Float32Array(lightCount * 3);
    for (let i = 0; i < lightCount; i += 1) {
      pos[i * 3] = rnd(-56, 56);
      pos[i * 3 + 1] = rnd(0.4, 2.6);
      pos[i * 3 + 2] = rnd(42, 86);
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
  sun.shadow.camera.far = 90;
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.03;
  sun.target.position.set(0, 0, -3);
  scene.add(sun);
  scene.add(sun.target);

  // a cool fill from the opposite side of the sky, no shadow: keeps the shaded
  // stone blue-violet instead of muddy brown
  const fill = new THREE.DirectionalLight(0x93a6dd, 0.55);
  fill.position.set(26, 12, -30);
  scene.add(fill);

  /* ------------------------------ height + nav ----------------------------- */

  const PLINTH = { minX: -5.7, maxX: 5.7, minZ: -0.9, maxZ: 9.5, y: 0.42 };
  const TERRACE = { minX: -8.4, maxX: 8.4, minZ: 13.55, maxZ: 20.35, y: 1.25 };

  function heightAt(x, z) {
    if (x > -2.0 && x < 2.0 && z >= -2.35 && z <= PLINTH.minZ) {
      const t = (z + 2.35) / (PLINTH.minZ + 2.35);
      return PLINTH.y * Math.min(1, Math.max(0, t));
    }
    if (x > PLINTH.minX && x < PLINTH.maxX && z > PLINTH.minZ && z < PLINTH.maxZ) return PLINTH.y;
    if (z >= 12.3 && z <= 13.55 && Math.abs(x) < 2.7) {
      const t = (z - 12.3) / 1.25;
      return TERRACE.y * Math.min(1, Math.max(0, t));
    }
    if (x > TERRACE.minX && x < TERRACE.maxX && z > TERRACE.minZ && z < TERRACE.maxZ) return TERRACE.y;
    return 0;
  }

  function blocked(x, z, pad = 0.26) {
    if (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ) return true;
    for (const r of world.colliders.rects) {
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
    }
    for (const c of world.colliders.circles) {
      const dx = x - c.x, dz = z - c.z;
      const rr = c.r + pad;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }
  world.heightAt = heightAt;
  world.blocked = blocked;

  // Height-aware occlusion for the follow camera. A knee-high balustrade, a step
  // or a kerb must never drag the camera in on the visitor's head: the camera is
  // only stopped by something it would actually pass through at that height.
  // Thin posts are ignored too — sliding past a lamp post reads far better than
  // snapping the view forward.
  function camBlocked(x, y, z, pad = 0.1) {
    for (const r of world.colliders.rects) {
      if (y > (r.top ?? 99)) continue;
      if (x > r.minX - pad && x < r.maxX + pad && z > r.minZ - pad && z < r.maxZ + pad) return true;
    }
    for (const c of world.colliders.circles) {
      if (y > (c.top ?? 99)) continue;
      if (c.r < 0.34) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const rr = c.r + pad;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    return false;
  }
  world.camBlocked = camBlocked;

  // rectangles that should not be entered but are not physical meshes
  // (the stair cheeks and rails are already added above)

  // grid A* over the courtyard
  const CELL = 0.45;
  const nx = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL) + 1;
  const nz = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL) + 1;
  const navWalkable = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j += 1) {
    for (let i = 0; i < nx; i += 1) {
      const x = BOUNDS.minX + i * CELL;
      const z = BOUNDS.minZ + j * CELL;
      navWalkable[j * nx + i] = blocked(x, z) ? 0 : 1;
    }
  }
  const idx = (i, j) => j * nx + i;
  const toCell = (x, z) => [
    Math.min(nx - 1, Math.max(0, Math.round((x - BOUNDS.minX) / CELL))),
    Math.min(nz - 1, Math.max(0, Math.round((z - BOUNDS.minZ) / CELL))),
  ];
  const cellPos = (i, j) => [BOUNDS.minX + i * CELL, BOUNDS.minZ + j * CELL];

  function nearestOpenCell(i, j) {
    for (let r = 1; r < 12; r += 1) {
      for (let dj = -r; dj <= r; dj += 1) {
        for (let di = -r; di <= r; di += 1) {
          const ii = i + di, jj = j + dj;
          if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
          if (navWalkable[idx(ii, jj)]) return [ii, jj];
        }
      }
    }
    return null;
  }

  world.findPath = (from, to) => {
    let [si, sj] = toCell(from.x, from.z);
    let [ti, tj] = toCell(to.x, to.z);
    if (!navWalkable[idx(si, sj)]) { const n = nearestOpenCell(si, sj); if (n) [si, sj] = n; }
    if (!navWalkable[idx(ti, tj)]) { const n = nearestOpenCell(ti, tj); if (n) [ti, tj] = n; }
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
        return smoothPath(path);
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

  function smoothPath(path) {
    if (path.length < 3) return path;
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = path.length - 1;
      for (; j > i + 1; j -= 1) {
        if (clearLine(path[i], path[j])) break;
      }
      out.push(path[j]);
      i = j;
    }
    return out;
  }
  function clearLine(a, b) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(d / 0.25);
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      if (blocked(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, 0.3)) return false;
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
    diyas: [],
    offers: 0,
    incense: 0,
    ribbons: [],
    ribbonSlots: 0,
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

  /* ---- clay lamps: a basket by the pool and a diya that drifts away ---- */
  {
    const bx = 7.3, bz = 5.62;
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

  function buildDiya() {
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

  world.floatDiya = (x, z) => {
    if (!pondInfo) return null;
    const { group, wick, glow } = buildDiya();
    const { cx, cz, rx, rz, level } = pondInfo;
    const startA = Math.atan2((z - cz) / rz, (x - cx) / rx);
    const startR = Math.hypot((x - cx) / rx, (z - cz) / rz);
    const state = {
      group, wick, glow, age: 0,
      a0: startA, r0: Math.min(0.94, Math.max(0.55, startR)), speed: 0.055 + Math.random() * 0.02, phase: Math.random() * 6.28,
      cx, cz, rx, rz, level,
    };
    group.position.set(x, level + 0.02, z);
    group.rotation.y = Math.random() * 6.28;
    scene.add(group);
    devices.diyas.push(state);
    if (world.pond) world.pond.material.uniforms.uTouch.value.set(x, 0, world.time || 0);
    return state;
  };

  /* ---- marigolds for the shrine: a pile that grows ring by ring ---- */
  const altarPile = new THREE.Group();
  altarPile.position.set(0.1, 1.22, 7.5);
  scene.add(altarPile);
  devices.altarPile = altarPile;
  world.offerToAltar = (level = 1) => {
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
    altarPile.add(ring);
    devices.offers = level;
    return ring;
  };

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

  /* ---- a meditation mat before the sanctum ---- */
  {
    const mx = -2.35, mz = 5.45;
    const mat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.44, 0.07, 20),
      std({ map: repeat(T.fabric, 3, 3), color: 0xc98a4e, roughness: 0.96 }),
    );
    mat.position.set(mx, 0.42 + 0.035, mz);
    mat.castShadow = true;
    mat.receiveShadow = true;
    scene.add(mat);
    const edge = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 6, 24), std({ color: 0xe0b26a, roughness: 0.7 }));
    edge.rotation.x = Math.PI / 2;
    edge.position.set(mx, 0.456, mz);
    scene.add(edge);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), std({ color: 0xe0b26a, roughness: 0.7 }));
    knot.position.set(mx + 0.42, 0.47, mz);
    scene.add(knot);
  }

  /* ---- seats: a stone drum on the hill terrace, a bench above the pool ---- */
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
    // small brass bells at either end, so the line answers when ribbons go on
    for (const px of [-15.85, -13.75]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), M.brass);
      b.position.set(px, 1.7, 4.0);
      garden.add(b);
    }
  }
  world.tieRibbon = () => {
    const n = devices.ribbonSlots;
    if (n >= 12) return null;
    devices.ribbonSlots = n + 1;
    const t = 0.12 + (n % 11) / 11 * 0.76;
    const p = devices.wishCurve.getPoint(t);
    const colors = [0xd8542e, 0xe0a02a, 0xf2e2c2, 0xb5462f, 0x67a06a, 0xd06f9a];
    const mat = new THREE.MeshStandardMaterial({
      color: colors[n % colors.length], roughness: 0.86, side: THREE.DoubleSide,
    });
    const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.42, 1, 4), mat);
    ribbon.position.set(p.x, p.y - 0.21, p.z + 0.01);
    ribbon.castShadow = false;
    garden.add(ribbon);
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.012), std({ color: 0xe8d6b4, roughness: 0.85 }));
    tag.position.set(p.x, p.y - 0.44, p.z + 0.02);
    garden.add(tag);
    const state = { mesh: ribbon, tag, phase: Math.random() * 6.28, t };
    devices.ribbons.push(state);
    return state;
  };

  /* -------------------------------- stations ------------------------------- */

  world.stations = {
    bell: { stand: { x: -12.4, z: 1.05 }, look: { x: -12.4, z: 1.9, y: 1.15 }, reach: { x: -12.4, y: 1.05, z: 0.75 }, radius: 2.1 },
    flowers: { stand: { x: -10.2, z: 3.25 }, look: { x: -10.2, z: 4.4, y: 0.9 }, radius: 1.7 },
    lamp: { stand: { x: 0, z: 5.35 }, look: { x: 0, z: 6.5, y: 0.95 }, radius: 1.9 },
    water: { stand: { x: 7.7, z: 3.0 }, look: { x: 10.4, z: 3.0, y: 0.15 }, radius: 2.2 },
    bench: { stand: { x: -3.55, z: -10.6 }, look: { x: -5.1, z: -10.6, y: 0.6 }, radius: 1.5, seat: { x: -5.1, z: -10.6, y: 0.54, rotY: Math.PI / 2, yaw: Math.PI / 2, camYaw: Math.PI / 2 - 2.1 } },
    terrace: { stand: { x: 0, z: 18.2 }, look: { x: 0, z: 26, y: 2.0 }, radius: 2.0 },
    terraceSit: { stand: { x: 0, z: 18.3 }, look: { x: 0, z: 22, y: 1.6 }, radius: 1.3, seat: { x: 0, z: 19.0, y: 1.25 + 0.54, rotY: 0, yaw: 0 } },

    // --- the new rituals ---
    eave: { stand: { x: 2.95, z: -5.6 }, look: { x: 2.95, z: -4.7, y: 2.0 }, radius: 1.8 },
    altar: { stand: { x: 1.7, z: 5.5 }, look: { x: 0.1, z: 7.5, y: 1.35 }, radius: 1.7 },
    incense: { stand: { x: -3.8, z: 2.45 }, look: { x: -4.35, z: 2.4, y: 1.1 }, radius: 1.5 },
    diya: { stand: { x: 7.55, z: 5.55 }, look: { x: 10.6, z: 4.5, y: 0.2 }, radius: 1.9 },
    mat: {
      stand: { x: -2.35, z: 4.55 }, look: { x: 0, z: 8.6, y: 1.2 }, radius: 1.6,
      seat: { x: -2.35, z: 5.45, y: 0.68, yaw: 0, style: 'floor' },
    },
    pondbench: {
      stand: { x: 9.4, z: 7.4 }, look: { x: 12.6, z: 3.0, y: 0.25 }, radius: 1.7,
      seat: { x: 9.4, z: 8.4, y: 0.54, yaw: Math.PI },
    },
    hillseat: {
      stand: { x: -5.2, z: 15.45 }, look: { x: -5.2, z: 23, y: 2.7 }, radius: 1.8,
      seat: { x: -5.2, z: 16.35, y: 1.86, yaw: 0, style: 'bench' },
    },
    wish: { stand: { x: -14.8, z: 4.75 }, look: { x: -14.8, z: 4.0, y: 1.6 }, radius: 1.7 },
    wave: { stand: { x: 2.4, z: 18.5 }, look: { x: 2.4, z: 30, y: 3.2 }, radius: 1.9 },
  };

  /* ------------------------------ animations ------------------------------- */

  let bellSwing = 0;
  let bellSwingVel = 0;
  let lampLit = 0;
  let diyaLit = 0;

  world.ringBell = () => {
    bellSwingVel += 1.35;
  };
  world.setOffering = (on) => { world.offering.visible = !!on; };
  world.lightLamp = () => { lampLit = 1; };
  world.lightDiyas = () => { diyaLit = 1; };
  world.isLit = () => lampLit > 0.5;
  world.lightIncense = () => { devices.incense = 1; };

  world.update = (dt, t, camera) => {
    world.time = t;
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
    // clay lamps drifting on the lotus pool
    devices.diyas.forEach((d, i) => {
      d.age += dt;
      const a = d.a0 + d.age * d.speed;
      const r = d.r0 + 0.06 * Math.sin(d.age * 0.21 + d.phase);
      d.group.position.x = d.cx + Math.cos(a) * d.rx * r;
      d.group.position.z = d.cz + Math.sin(a) * d.rz * r;
      d.group.position.y = d.level + 0.02 + Math.sin(t * 1.3 + i * 2.1) * 0.008;
      d.group.rotation.y += dt * 0.06;
      d.group.rotation.z = Math.sin(t * 1.1 + i) * 0.05;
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
