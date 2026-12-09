import * as THREE from './three.module.js?v=b28';

/* ------------------------------------------------------------------ *
 *  Lamp Courtyard — a small chibi pilgrim (temple visitor)
 *
 *  동물의 숲처럼 큰 동그란 머리 · 짧은 팔다리 · 토실한 몸통의 치비 비율에
 *  따뜻한 아이보리 쿠르타, 주황빛 어깨 천, 마리골드 화환, 발목 고리를 얹은
 *  사원을 거니는 작은 순례자를 만든다.
 *
 *  바깥에서는 `createVisitor(T, seedOrOptions)` 하나만 부르면 되고,
 *  돌려주는 리그는 기존 애니메이션(pray·sit·walk·rosary·reach·wave)이 쓰는
 *  이름을 그대로 유지한다:
 *    root, rig, hips, spine, torso, headPivot,
 *    arms.L/R = { shoulder, elbow, hand }, legs.L/R = { hip, knee, shoe },
 *    shadow, mats
 * ------------------------------------------------------------------ */

/*
 *  전체 키는 설계 단위(리그를 만들 때 쓰는 숫자)에 배율 SCALE을 곱해 정한다.
 *  동물의 숲처럼 큰 머리·통통한 몸 비율은 그대로 두고 몸집만 키워, 성당 창문과
 *  제대가 시야에 시원하게 들어오도록 했다. 다리는 무릎이 치마 밖으로 보이도록
 *  설계 단위에서 조금 길게 잡았다(STAND_HIP = 골반 높이, 발바닥이 바닥에 닿는 값).
 */
const SCALE = 1.26;
const STAND_HIP = 0.40;
const HEAD_TOP = 0.597; // 골반에서 정수리까지(설계 단위)

/** 카메라·이름표가 참고하는 캐릭터의 실제 크기(미터). */
export const VISITOR_METRICS = Object.freeze({
  scale: SCALE,
  height: (STAND_HIP + HEAD_TOP) * SCALE, // ≈ 1.26m
  standHipY: STAND_HIP * SCALE, // ≈ 0.504
  sitHipY: 0.53, // 장의자·벤치 좌판(0.495)에 살짝 얹히는 높이
  eyeY: 0.96,
  // 이름표는 머리 꼭대기(≈1.26m) 바로 위에 붙는다. 예전 1.56m는 머리와
  // 30cm나 떨어져 이름표만 허공에 떠 보였다.
  labelY: 1.33,
  radius: 0.3,
});

const HAIR_TONES = [0x35241c, 0x412c20, 0x513728, 0x2a1c16, 0x5c4029];
const SKIN_TONES = [0xd69a6a, 0xc98a5b, 0xe0aa7d, 0xb87a4d];
const ACCENT_TONES = [0xd9622a, 0xe0a02a, 0x5f7d4c, 0xb5462f, 0xc9752f];
// 아이보리 예배복 세 가지: [옷, 망토(조금 진한 크림), 금빛 테두리]
const ROBE_TONES = [
  [0xf2e6cc, 0xe7d6b4, 0xc08a45],
  [0xf6ecd7, 0xecdcbc, 0xca9550],
  [0xeee0c2, 0xdfcaa4, 0xb27f3d],
];

/** 작은 씨앗 하나로 늘 같은 모습이 나오는 난수기. */
function mulberry32(a) {
  let t = a >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

/* ------------------------------ lace texture ------------------------------ */

let laceTexture = null;

/** 미사포 가장자리에 쓰는 작은 레이스 무늬 — 한 번만 그려 모두가 함께 쓴다. */
function laceMap() {
  if (laceTexture) return laceTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(203, 184, 150, 0.32)';
  ctx.lineWidth = 1.6;
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      ctx.beginPath();
      ctx.arc(x + ((y / 16) % 2 ? 8 : 0), y, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + ((y / 16) % 2 ? 8 : 0), y, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(203, 184, 150, 0.26)';
      ctx.fill();
    }
  }
  laceTexture = new THREE.CanvasTexture(canvas);
  laceTexture.wrapS = THREE.RepeatWrapping;
  laceTexture.wrapT = THREE.RepeatWrapping;
  laceTexture.repeat.set(4, 3);
  laceTexture.colorSpace = THREE.SRGBColorSpace;
  return laceTexture;
}

/* -------------------------------- palettes -------------------------------- */

/**
 * 씨앗으로 정해지는 한 사람의 모습. 멀리 있는 다른 사람(visitor)도 이 팔레트로
 * 같은 옷을 입되 머리색·미사포·리본 포인트만 살짝 달라진다.
 */
export function avatarLook(seed = 0) {
  const s = Math.abs(Math.floor(Number(seed) || 0));
  const rand = mulberry32((s + 1) * 2654435761);
  return {
    seed: s,
    hair: pick(rand, HAIR_TONES),
    skin: pick(rand, SKIN_TONES),
    accent: pick(rand, ACCENT_TONES),
    robe: pick(rand, ROBE_TONES),
    bun: rand() < 0.28,
    pins: rand() < 0.35,
    trims: rand() < 0.7,
  };
}

/* --------------------------------- builder -------------------------------- */

/**
 * @param {object} T        텍스처 모음 (그림자 텍스처)
 * @param {number|object} seedOrOptions  씨앗 숫자 또는 { seed, simple, light, cast, ... }
 */
export function createVisitor(T, seedOrOptions = {}) {
  const options = typeof seedOrOptions === 'number' ? { seed: seedOrOptions } : (seedOrOptions || {});
  const look = avatarLook(options.seed || 0);
  if (options.hair !== undefined) look.hair = options.hair;
  if (options.skin !== undefined) look.skin = options.skin;
  if (options.accent !== undefined) look.accent = options.accent;
  const [robeColor, mantleColor, trimColor] = look.robe;
  const simple = !!options.simple;
  const cast = options.cast !== false;

  const std = (params) => new THREE.MeshStandardMaterial(params);
  const mats = {
    robe: std({ color: robeColor, roughness: 0.93 }),
    mantle: std({ color: mantleColor, roughness: 0.9 }),
    trim: std({ color: trimColor, roughness: 0.45, metalness: 0.22 }),
    gold: std({ color: 0xefc779, roughness: 0.3, metalness: 0.45, emissive: 0x6a4708, emissiveIntensity: 0.55 }),
    skin: std({ color: look.skin, roughness: 0.76 }),
    hair: std({ color: look.hair, roughness: 0.86 }),
    eye: std({ color: 0x2a1d19, roughness: 0.22 }),
    glint: new THREE.MeshBasicMaterial({ color: 0xfffaf0 }),
    blush: std({ color: 0xef9d8e, roughness: 0.95, transparent: true, opacity: 0.55 }),
    mouth: std({ color: 0x8c5348, roughness: 0.6 }),
    // 마리골드 화환·발목 고리에 쓰는 주황빛 천
    marigold: std({ color: 0xe08a2a, roughness: 0.72, emissive: 0x3d1a00, emissiveIntensity: 0.35 }),
    accent: std({ color: look.accent, roughness: 0.82 }),
    leg: std({ color: 0xe9ddc7, roughness: 0.9 }),
    shoe: std({ color: 0x8a6a4e, roughness: 0.78 }),
  };

  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.78),
    new THREE.MeshBasicMaterial({ map: T && T.shadow, transparent: true, opacity: 0.4, depthWrite: false, color: 0x000000 }),
  );
  shadow.rotation.x = -Math.PI / 2;   // 몸집에 맞춰 그림자도 조금 키운다
  shadow.position.y = 0.015;
  shadow.renderOrder = 1;
  root.add(shadow);

  /* ------------------------------- body ---------------------------------- */

  // 리그 전체를 한 번에 키운다. poseRig는 AVATAR_METRICS의 실제 치수를 쓰므로
  // 이 배율로 나눠 넣는다(rig.heightScale).
  rig.scale.setScalar(SCALE);
  rig.heightScale = SCALE;

  const hips = new THREE.Group();
  hips.position.y = STAND_HIP;
  rig.add(hips);
  const spine = new THREE.Group();
  hips.add(spine);

  // 아이보리 튜닉은 허리 위(상체)와 치마로 나눈다. 앉을 때 치마만 무릎 위로
  // 접어 펼 수 있어야 다리가 의자 앞으로 자연스럽게 나온다.
  const bodiceProfile = [
    [0.0, -0.048], [0.146, -0.044], [0.156, -0.016], [0.153, 0.058],
    [0.159, 0.098], [0.169, 0.136], [0.176, 0.170], [0.171, 0.200],
    [0.146, 0.224], [0.095, 0.241], [0.0, 0.248],
  ];
  const torso = new THREE.Mesh(
    new THREE.LatheGeometry(bodiceProfile.map(([r, y]) => new THREE.Vector2(r, y)), 30),
    mats.robe,
  );
  torso.scale.set(1.0, 1.0, 0.94);
  torso.castShadow = true;
  torso.receiveShadow = true;
  spine.add(torso);

  // 치마: 골반을 축으로 스스로 돌아가며, 앉으면 앞으로 접힌다.
  const skirtProfile = [
    [0.0, -0.152], [0.170, -0.148], [0.186, -0.124], [0.184, -0.092],
    [0.174, -0.050], [0.163, -0.008], [0.158, 0.030],
  ];
  const skirt = new THREE.Group();
  spine.add(skirt);
  const skirtMesh = new THREE.Mesh(
    new THREE.LatheGeometry(skirtProfile.map(([r, y]) => new THREE.Vector2(r, y)), 30),
    mats.robe,
  );
  skirtMesh.scale.set(1.0, 1.0, 0.94);
  skirtMesh.castShadow = true;
  skirtMesh.receiveShadow = true;
  skirt.add(skirtMesh);

  // 밑단의 금빛 자수 띠
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.0075, 8, 34), mats.trim);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = -0.140;
  hem.scale.set(1.0, 0.94, 1);
  skirt.add(hem);

  // 어깨를 감싸는 부드러운 요크(같은 아이보리 톤 한 겹)
  const yokeProfile = [
    [0.0, 0.176], [0.181, 0.178], [0.183, 0.190], [0.177, 0.205],
    [0.163, 0.220], [0.140, 0.233], [0.100, 0.243], [0.052, 0.248], [0.0, 0.249],
  ];
  const yoke = new THREE.Mesh(
    new THREE.LatheGeometry(yokeProfile.map(([r, y]) => new THREE.Vector2(r, y)), 30),
    mats.mantle,
  );
  yoke.scale.set(1.0, 1.0, 0.94);
  yoke.castShadow = true;
  spine.add(yoke);

  // 목선: 얇은 크림색 깃
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.009, 8, 26), mats.mantle);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.228;
  collar.scale.set(1.0, 0.94, 1);
  spine.add(collar);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.06, 16), mats.skin);
  neck.position.y = 0.244;
  spine.add(neck);

  // 허리 리본(포인트 색)
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.0115, 8, 32), mats.accent);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.036;
  sash.scale.set(1.0, 0.94, 1);
  spine.add(sash);



  // 가슴 앞 작은 금빛 십자가 목걸이
  if (!simple) {
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.078, 0.0045, 6, 24), mats.trim);
    cord.rotation.x = Math.PI / 2 - 0.22;
    cord.position.set(0, 0.196, -0.108);
    spine.add(cord);
  }
  // 어깨에 둘러 가슴 앞으로 늘어뜨린 주황 천(uttariya).
  // 예전에는 원기둥 껍질 하나라 가슴 앞에 네모 판이 붕 뜬 것처럼 보였다.
  // 이제는 옷(몸통·요크) 곡면을 그대로 따라가는 얇은 곡면으로 만들어 몸에
  // 붙이고, 자락만 옆구리에서 살짝 늘어뜨린다.
  {
    const profileRadius = (profile, y) => {
      if (y <= profile[0][1]) return profile[0][0];
      for (let i = 1; i < profile.length; i += 1) {
        if (y <= profile[i][1]) {
          const [r0, y0] = profile[i - 1];
          const [r1, y1] = profile[i];
          const k = (y - y0) / Math.max(1e-6, y1 - y0);
          return r0 + (r1 - r0) * k;
        }
      }
      return profile[profile.length - 1][0];
    };
    // 천은 몸통 위에 겹쳐 입은 요크(어깨 망토) 바깥을 따라가되, 두 옷이
    // 만나는 높이에서 반지름이 꿈틀하지 않도록 부드럽게 잇는다(주름 방지).
    const bodyRadius = (y) => {
      const base = profileRadius(bodiceProfile, y);
      const k = Math.min(1, Math.max(0, (y - 0.163) / 0.03));
      const s = k * k * (3 - 2 * k);
      return base + (profileRadius(yokeProfile, Math.max(y, 0.178)) - base) * s;
    };
    const clothMat = mats.accent.clone();
    clothMat.side = THREE.DoubleSide;
    clothMat.roughness = 0.86;

    const AMAX = 0.94;   // 앞면을 감싸는 반각(라디안) — 팔 소매 앞에서 멈춘다
    const SU = 26;
    const SV = 6;
    const LIFT = 0.007;  // 몸통에서 띄우는 두께(옷이 겹친 두께)
    const topAt = (u) => 0.226 - 0.034 * u * u;      // 목선 아래 가장자리
    // 오른쪽 자락만 길게 늘어뜨려 천이 한쪽으로 흘러내린 모양을 만든다
    const bottomAt = (u) => 0.118 + 0.056 * u * u - 0.078 * Math.pow(Math.max(0, u), 3);

    const pos = [];
    const uv = [];
    const index = [];
    for (let j = 0; j <= SV; j += 1) {
      const v = j / SV;
      for (let i = 0; i <= SU; i += 1) {
        const u = (i / SU) * 2 - 1;
        const a = u * AMAX;
        const y = bottomAt(u) + (topAt(u) - bottomAt(u)) * v;
        // 밑단은 천이 몸에서 살짝 떨어져 내려오는 두께를 준다
        const r = bodyRadius(y) + LIFT + 0.008 * (1 - v) * (1 - v);
        pos.push(r * Math.sin(a), y, -r * Math.cos(a) * 0.94);
        uv.push(i / SU, v);
      }
    }
    for (let j = 0; j < SV; j += 1) {
      for (let i = 0; i < SU; i += 1) {
        const p0 = j * (SU + 1) + i;
        const p1 = p0 + 1;
        const p2 = p0 + SU + 1;
        const p3 = p2 + 1;
        index.push(p0, p2, p1, p1, p2, p3);
      }
    }
    const clothGeo = new THREE.BufferGeometry();
    clothGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    clothGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    clothGeo.setIndex(index);
    clothGeo.computeVertexNormals();
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.castShadow = false;
    cloth.receiveShadow = true;
    spine.add(cloth);
  }

  // 마리골드 화환 — 목선에서 가슴으로 한 줄 드리운 작은 주황 꽃들
  {
    const garland = new THREE.Group();
    if (simple) {
      // 멀리 있는 다른 방문자용: 꽃 22송이 대신 한 줄의 주황 띠 — 한 번의
      // 드로우콜로 같은 마리골드를 두르고, 여럿이 늘어나도 화면이 무너지지 않는다
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.02, 6, 20), mats.marigold);
      band.rotation.x = Math.PI / 2 - 0.08;
      band.position.set(0, 0.166, -0.018);
      band.scale.set(1, 0.88, 0.94);
      garland.add(band);
    } else {
      const petals = 22;
      for (let i = 0; i < petals; i += 1) {
        const a = (i / petals) * Math.PI * 2;
        const r = 0.118 + 0.012 * Math.cos(a * 2);
        const flower = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), mats.marigold);
        flower.position.set(Math.sin(a) * r, 0.196 - Math.cos(a * 2) * 0.052 - 0.028, -Math.abs(Math.cos(a)) * 0.028 - 0.022);
        flower.scale.set(1.15, 0.9, 1);
        garland.add(flower);
      }
    }
    garland.position.y = 0.02;
    spine.add(garland);
  }

  /* -------------------------------- head --------------------------------- */

  const headPivot = new THREE.Group();
  headPivot.position.y = 0.248;
  spine.add(headPivot);

  const HEAD_Y = 0.148;
  const HEAD_R = 0.195;
  const head = new THREE.Mesh(new THREE.SphereGeometry(HEAD_R, 24, 18), mats.skin);
  head.scale.set(1.0, 0.98, 0.96);
  head.position.y = HEAD_Y;
  head.castShadow = true;
  headPivot.add(head);

  // 머리카락: 정수리를 덮는 둥근 모자 + 목덜미를 감싸는 뒷머리
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.205, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.44),
    mats.hair,
  );
  hairCap.position.set(0, HEAD_Y + 0.004, 0.006);
  hairCap.scale.set(1.01, 1.0, 1.03);
  hairCap.castShadow = false;
  headPivot.add(hairCap);

  // 이마 위로 살짝 내려오는 앞머리 – 눈은 덮지 않는 부드러운 컬 세 가닥
  for (const [x, y, z, sx, sy, sz] of (simple ? [] : [
    [0, 0.212, -0.198, 1.5, 0.8, 0.75],
    [-0.084, 0.204, -0.183, 0.95, 0.78, 0.72],
    [0.084, 0.204, -0.183, 0.95, 0.78, 0.72],
    [-0.148, 0.176, -0.132, 0.7, 0.85, 0.7],
    [0.148, 0.176, -0.132, 0.7, 0.85, 0.7],
  ])) {
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 10), mats.hair);
    tuft.position.set(x, y, z);
    tuft.scale.set(sx, sy, sz);
    headPivot.add(tuft);
  }

  const backHair = new THREE.Mesh(
    new THREE.SphereGeometry(0.203, 22, 16, Math.PI * 0.5 - 1.75, 3.5, Math.PI * 0.40, Math.PI * 0.42),
    mats.hair,
  );
  backHair.castShadow = false;
  backHair.position.set(0, HEAD_Y + 0.004, 0.006);
  backHair.scale.set(1.01, 1.0, 1.03);
  headPivot.add(backHair);

  if (look.bun) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), mats.hair);
    bun.position.set(0, HEAD_Y + 0.176, 0.085);
    bun.scale.set(1.1, 0.9, 1);
    headPivot.add(bun);
  }

  if (!simple) {
    // 옆머리: 얼굴 옆으로 흘러내리는 짧은 컬
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.1, 5, 10), mats.hair);
      lock.position.set(side * 0.172, HEAD_Y - 0.03, -0.012);
      lock.rotation.z = side * 0.16;
      lock.rotation.x = -0.1;
      headPivot.add(lock);
    }

    if (look.pins) {
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), mats.gold);
      pin.position.set(0.152, HEAD_Y + 0.1, -0.132);
      headPivot.add(pin);
    }
  }

 else if (!simple) {
    // 미사포를 쓰지 않는 날에는 목덜미에 작은 리본 하나
    const bow = new THREE.Group();
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mats.accent);
      loop.scale.set(1.15, 0.72, 0.5);
      loop.position.set(side * 0.03, 0, 0);
      loop.rotation.z = side * 0.35;
      bow.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), mats.accent);
    bow.add(knot);
    bow.position.set(0, HEAD_Y - 0.135, 0.205);
    bow.rotation.x = 0.3;
    headPivot.add(bow);
  }

  // 귀 뒤에 꽂은 작은 꽃 한 송이
  if (!simple) {
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mats.marigold);
    petal.position.set(0.176, HEAD_Y + 0.03, 0.02);
    petal.scale.set(0.55, 1.15, 1.05);
    petal.rotation.z = -0.5;
    headPivot.add(petal);
    const petalCore = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), mats.trim);
    petalCore.position.set(0.198, HEAD_Y + 0.036, 0.0);
    headPivot.add(petalCore);
  }

  {
    // 얼굴: 큰 눈과 반짝임, 발그레한 볼, 작은 미소
    // (멀리 있는 다른 사람 캐릭터도 같은 얼굴을 가진다 — 민무늬 머리로 보이지 않게)
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.043, 14, 12), mats.eye);
      eye.position.set(side * 0.074, HEAD_Y - 0.022, -0.164);
      eye.scale.set(1, 1.2, 0.62);
      headPivot.add(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.0135, 8, 6), mats.glint);
      glint.position.set(side * 0.059, HEAD_Y + 0.001, -0.194);
      glint.scale.set(1, 1.05, 0.7);
      headPivot.add(glint);

      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mats.blush);
      blush.position.set(side * 0.117, HEAD_Y - 0.068, -0.144);
      blush.scale.set(1, 0.62, 0.34);
      headPivot.add(blush);

    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), mats.skin);
    nose.position.set(0, HEAD_Y - 0.052, -0.187);
    nose.scale.set(1, 0.8, 0.7);
    headPivot.add(nose);

    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0055, 6, 14, Math.PI), mats.mouth);
    smile.position.set(0, HEAD_Y - 0.082, -0.174);
    smile.rotation.set(0.24, 0, Math.PI);
    headPivot.add(smile);
  }

  /* -------------------------------- limbs -------------------------------- */

  const arms = {};
  const legs = {};
  const SHOULDER_Y = 0.162;

  for (const side of [-1, 1]) {
    const key = side < 0 ? 'L' : 'R';

    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.198, SHOULDER_Y, 0);
    spine.add(shoulder);

    // 짧고 통통한 소매
    const sleeve = new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 12), mats.mantle);
    sleeve.scale.set(1, 1.02, 0.98);
    sleeve.position.y = -0.022;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.038, 6, 12), mats.robe);
    upper.position.y = -0.072;
    upper.castShadow = true;
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.y = -0.104;
    shoulder.add(elbow);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.042, 6, 12), mats.robe);
    fore.position.y = -0.038;
    fore.castShadow = true;
    elbow.add(fore);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0095, 7, 16), mats.trim);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.072;
    elbow.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), mats.skin);
    hand.position.y = -0.1;
    hand.scale.set(0.9, 1.05, 0.78);
    hand.castShadow = true;
    elbow.add(hand);

    arms[key] = { shoulder, elbow, hand };

    const hip = new THREE.Group();
    hip.position.set(side * 0.074, 0, 0);
    hips.add(hip);

    // 허벅지: 앉았을 때 무릎이 치마 밖으로 나올 만큼의 길이.
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.054, 0.098, 6, 12), mats.leg);
    thigh.position.y = -0.102;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.205;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.047, 0.098, 6, 12), mats.leg);
    shin.position.y = -0.078;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.098, 0.062, 0.148), mats.shoe);
    shoe.position.set(0, -0.163, -0.03);
    shoe.castShadow = true;
    knee.add(shoe);
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 9), mats.shoe);
    toe.scale.set(1, 0.6, 1.05);
    toe.position.set(0, -0.168, -0.096);
    knee.add(toe);

    // 발목 고리 — 은은한 금빛 테
    const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.007, 6, 16), mats.trim);
    anklet.rotation.x = Math.PI / 2;
    anklet.position.set(0, -0.128, 0);
    knee.add(anklet);

    legs[key] = { hip, knee, shoe };
  }

  /* ------------------------------- lighting ------------------------------ */

  if (options.light !== false) {
    const fill = new THREE.PointLight(0xffe6c4, 2.6, 3.4, 2);
    fill.position.set(0, 1.6, 0.42);
    root.add(fill);
  }
  if (!cast) {
    root.traverse((node) => { if (node.isMesh && node !== shadow) node.castShadow = false; });
  }

  return {
    root, rig, hips, spine, torso, skirt, skirtMesh, headPivot, arms, legs, shadow, mats, look,
    heightScale: SCALE,
  };
}
