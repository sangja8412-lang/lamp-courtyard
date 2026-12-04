import * as THREE from './three.module.js?v=b26';

/* ------------------------------------------------------------------ *
 *  Lamp Courtyard — procedural canvas textures (drawn at runtime, no image files)
 * ------------------------------------------------------------------ */

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Tileable multi-octave value noise, returned as a flat Float32Array. */
function noiseField(size, octaves, seed) {
  const rand = mulberry32(seed);
  const out = new Float32Array(size * size);
  let cells = 4;
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o += 1) {
    const grid = new Float32Array((cells + 1) * (cells + 1));
    for (let i = 0; i < grid.length; i += 1) grid[i] = rand();
    const step = cells / size;
    for (let y = 0; y < size; y += 1) {
      const fy = y * step;
      const y0 = fy | 0;
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const r0 = y0 * (cells + 1);
      const r1 = (y0 + 1) * (cells + 1);
      for (let x = 0; x < size; x += 1) {
        const fx = x * step;
        const x0 = fx | 0;
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const a = grid[r0 + x0];
        const b = grid[r0 + x0 + 1];
        const c = grid[r1 + x0];
        const d = grid[r1 + x0 + 1];
        out[y * size + x] += amp * ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy);
      }
    }
    total += amp;
    cells *= 2;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i += 1) out[i] /= total;
  return out;
}

function toTexture(cnv, { srgb = true, repeat = [1, 1] } = {}) {
  const tex = new THREE.CanvasTexture(cnv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* --------------------------------- stone --------------------------------- */

function stone() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n1 = noiseField(S, 4, 91);
  const n2 = noiseField(S, 3, 177);
  const rand = mulberry32(31);
  const img = ctx.createImageData(S, S);
  const bump = canvas(S, S);
  const bctx = bump.getContext('2d');
  const bimg = bctx.createImageData(S, S);
  const rows = 9;
  const cols = 6;
  const bh = S / rows;
  const bw = S / cols;
  const shades = new Float32Array(rows * cols);
  for (let i = 0; i < shades.length; i += 1) shades[i] = 0.86 + rand() * 0.26;
  for (let y = 0; y < S; y += 1) {
    const brow = (y / bh) | 0;
    const offset = (brow % 2) * bw * 0.5;
    const ly = y - brow * bh;
    for (let x = 0; x < S; x += 1) {
      const xx = (x + offset) % S;
      const bcol = (xx / bw) | 0;
      const lx = xx - bcol * bw;
      const edge = Math.min(lx, ly, bw - lx, bh - ly);
      const mortar = edge < 3.2;
      const i = (y * S + x) * 4;
      let v = 0.5 + n1[y * S + x] * 0.3 + n2[y * S + x] * 0.18;
      v *= shades[(brow % rows) * cols + (bcol % cols)];
      if (mortar) v *= 0.58;
      else v *= 0.9 + 0.14 * Math.min(1, edge / 8);
      const grain = 0.94 + rand() * 0.12;
      img.data[i] = Math.min(255, v * 255 * 1.12 * grain);
      img.data[i + 1] = Math.min(255, v * 255 * 1.03 * grain);
      img.data[i + 2] = Math.min(255, v * 255 * 0.93 * grain);
      img.data[i + 3] = 255;
      const b = mortar ? 40 + v * 60 : 110 + v * 120 + Math.min(28, edge * 3);
      bimg.data[i] = bimg.data[i + 1] = bimg.data[i + 2] = b;
      bimg.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  bctx.putImageData(bimg, 0, 0);
  return { map: c, bump };
}

/* -------------------------------- paving -------------------------------- */

/** Warm sandstone paving: large square slabs, thin joints, gentle tone shifts. */
function paving() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n = noiseField(S, 4, 313);
  const rand = mulberry32(88);
  const cols = 4;
  const rows = 4;
  const bw = S / cols;
  const bh = S / rows;
  const img = ctx.createImageData(S, S);
  const tones = new Float32Array(cols * rows);
  for (let i = 0; i < tones.length; i += 1) tones[i] = 0.9 + rand() * 0.18;
  for (let y = 0; y < S; y += 1) {
    const row = (y / bh) | 0;
    const ly = y - row * bh;
    for (let x = 0; x < S; x += 1) {
      const col = (x / bw) | 0;
      const lx = x - col * bw;
      const edge = Math.min(lx, ly, bw - lx, bh - ly);
      const joint = edge < 2.4;
      const v = (0.82 + n[y * S + x] * 0.22) * tones[row * cols + col] * (joint ? 0.72 : 1);
      const grain = 0.97 + rand() * 0.06;
      const i = (y * S + x) * 4;
      img.data[i] = Math.min(255, v * 255 * 1.02 * grain);
      img.data[i + 1] = Math.min(255, v * 255 * 0.95 * grain);
      img.data[i + 2] = Math.min(255, v * 255 * 0.86 * grain);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* --------------------------------- marble -------------------------------- */

function marble(seed = 12, base = [232, 225, 212], vein = [120, 116, 112]) {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n1 = noiseField(S, 5, seed);
  const n2 = noiseField(S, 4, seed + 5);
  const n3 = noiseField(S, 3, seed + 9);
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const k = y * S + x;
      const cloud = 0.9 + n1[k] * 0.16;
      const warp = n2[k];
      const ridge = Math.abs(Math.sin((x * 0.014 + y * 0.006 + warp * 4.2) * 3.0 + n3[k] * 2.2));
      const veinAmt = Math.pow(1 - Math.min(1, ridge), 14) * 0.85 + Math.pow(1 - Math.min(1, Math.abs(n2[k] - 0.5) * 5), 18) * 0.35;
      const i = k * 4;
      img.data[i] = base[0] * cloud * (1 - veinAmt) + vein[0] * veinAmt;
      img.data[i + 1] = base[1] * cloud * (1 - veinAmt) + vein[1] * veinAmt;
      img.data[i + 2] = base[2] * cloud * (1 - veinAmt) + vein[2] * veinAmt;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ---------------------------------- wood --------------------------------- */

function wood(seed, base, plankRows = 0) {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n1 = noiseField(S, 4, seed);
  const n2 = noiseField(S, 3, seed + 3);
  const rand = mulberry32(seed + 11);
  const img = ctx.createImageData(S, S);
  const rowShade = new Float32Array(16);
  for (let i = 0; i < rowShade.length; i += 1) rowShade[i] = 0.88 + rand() * 0.24;
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const k = y * S + x;
      const warp = n1[k] * 3.4 + n2[k] * 1.2;
      let grain = 0.86 + 0.2 * Math.sin((y * 0.16 + warp * 7) + Math.sin(x * 0.012) * 2.2);
      grain *= 0.93 + 0.14 * n2[k];
      let shade = 1;
      if (plankRows) {
        const row = (y / (S / plankRows)) | 0;
        const ly = y - row * (S / plankRows);
        shade = rowShade[row % rowShade.length];
        if (ly < 2.4) grain *= 0.55;
        else grain *= 0.96 + 0.08 * Math.min(1, ly / 10);
      }
      const v = grain * shade;
      const i = k * 4;
      img.data[i] = Math.min(255, base[0] * v);
      img.data[i + 1] = Math.min(255, base[1] * v);
      img.data[i + 2] = Math.min(255, base[2] * v);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // a few knots
  for (let i = 0; i < 5; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 4 + rand() * 7;
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, 'rgba(58,36,22,.75)');
    g.addColorStop(0.6, 'rgba(86,55,32,.35)');
    g.addColorStop(1, 'rgba(86,55,32,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/* -------------------------------- cobbles -------------------------------- */

function cobbles() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(44);
  ctx.fillStyle = '#3c3a36';
  ctx.fillRect(0, 0, S, S);
  const cellSize = 62;
  for (let gy = -1; gy < S / cellSize + 1; gy += 1) {
    for (let gx = -1; gx < S / cellSize + 1; gx += 1) {
      const cx = gx * cellSize + cellSize * 0.5 + (rand() - 0.5) * 12;
      const cy = gy * cellSize + cellSize * 0.5 + (rand() - 0.5) * 12;
      const rx = cellSize * (0.42 + rand() * 0.1);
      const ry = cellSize * (0.36 + rand() * 0.12);
      const tone = 108 + rand() * 46;
      ctx.beginPath();
      const pts = 8;
      for (let p = 0; p < pts; p += 1) {
        const a = (p / pts) * Math.PI * 2;
        const wobble = 0.82 + rand() * 0.3;
        const px = cx + Math.cos(a) * rx * wobble;
        const py = cy + Math.sin(a) * ry * wobble;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      const grad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      grad.addColorStop(0, `rgb(${tone + 18},${tone + 14},${tone + 8})`);
      grad.addColorStop(1, `rgb(${tone - 18},${tone - 20},${tone - 22})`);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }
  const n = noiseField(S, 4, 71);
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.78 + n[i] * 0.44;
    img.data[i * 4] *= v;
    img.data[i * 4 + 1] *= v;
    img.data[i * 4 + 2] *= v;
  }
  ctx.putImageData(img, 0, 0);
  // moss in the joints
  for (let i = 0; i < 130; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    ctx.fillStyle = `rgba(${52 + rand() * 30},${70 + rand() * 34},${40 + rand() * 20},${0.15 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(x, y, 1 + rand() * 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/* --------------------------------- grass --------------------------------- */

function grass() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(88);
  ctx.fillStyle = '#3f5a34';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const len = 3 + rand() * 10;
    const g = 70 + rand() * 60;
    ctx.strokeStyle = `rgba(${28 + rand() * 26},${g},${34 + rand() * 24},${0.28 + rand() * 0.45})`;
    ctx.lineWidth = 1 + rand();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y - len);
    ctx.stroke();
  }
  const n = noiseField(S, 4, 93);
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.7 + n[i] * 0.55;
    img.data[i * 4] *= v * 1.02;
    img.data[i * 4 + 1] *= 0.98 + n[i] * 0.3;
    img.data[i * 4 + 2] *= v * 0.92;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* -------------------------------- plaster -------------------------------- */

function plaster() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n = noiseField(S, 5, 123);
  const img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.72 + n[i] * 0.4;
    img.data[i * 4] = 206 * v;
    img.data[i * 4 + 1] = 194 * v;
    img.data[i * 4 + 2] = 172 * v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* ---------------------------------- rock --------------------------------- */

function rock() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const n = noiseField(S, 5, 201);
  const n2 = noiseField(S, 4, 209);
  const img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.45 + n[i] * 0.6;
    const crust = Math.pow(1 - Math.min(1, Math.abs(n2[i] - 0.5) * 4), 9) * 0.5;
    img.data[i * 4] = 150 * v * (1 - crust) + 60 * crust;
    img.data[i * 4 + 1] = 142 * v * (1 - crust) + 58 * crust;
    img.data[i * 4 + 2] = 126 * v * (1 - crust) + 54 * crust;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/* --------------------------------- fabric -------------------------------- */

function fabric(base = [238, 232, 218]) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const weave = 0.93 + 0.05 * Math.sin(x * 1.9) + 0.05 * Math.sin(y * 1.9);
      const i = (y * S + x) * 4;
      img.data[i] = base[0] * weave;
      img.data[i + 1] = base[1] * weave;
      img.data[i + 2] = base[2] * weave;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(186,150,88,.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, S - 36, S - 36);
  ctx.strokeStyle = 'rgba(186,150,88,.32)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(26, 26, S - 52, S - 52);
  return c;
}

/* --------------------------------- carpet -------------------------------- */

function carpet() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(303);
  ctx.fillStyle = '#6b1f24';
  ctx.fillRect(0, 0, S, S);
  const n = noiseField(S, 4, 311);
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.72 + n[i] * 0.5;
    img.data[i * 4] *= v;
    img.data[i * 4 + 1] *= v;
    img.data[i * 4 + 2] *= v;
  }
  ctx.putImageData(img, 0, 0);
  ctx.strokeStyle = 'rgba(206,170,96,.8)';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, S - 20, S - 20);
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, S - 40, S - 40);
  for (let i = 0; i < 40; i += 1) {
    const x = 26 + rand() * (S - 52);
    const y = 26 + rand() * (S - 52);
    ctx.fillStyle = 'rgba(206,170,96,.24)';
    ctx.beginPath();
    ctx.arc(x, y, 1.4 + rand() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/* --------------------------------- sprites -------------------------------- */

function radialSprite(inner, mid, outer, size = 64, power = 2) {
  const c = canvas(size, size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function flameSprite() {
  const W = 64;
  const H = 96;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(W / 2, H * 0.66, 1, W / 2, H * 0.6, H * 0.5);
  g.addColorStop(0, '#fffbe8');
  g.addColorStop(0.22, '#ffe39a');
  g.addColorStop(0.5, 'rgba(255,168,60,.85)');
  g.addColorStop(1, 'rgba(255,120,20,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(W / 2, 2);
  ctx.bezierCurveTo(W * 0.92, H * 0.42, W * 0.84, H * 0.95, W / 2, H * 0.98);
  ctx.bezierCurveTo(W * 0.16, H * 0.95, W * 0.08, H * 0.42, W / 2, 2);
  ctx.fill();
  return c;
}

/* ----------------------------------- sky ---------------------------------- */

function shaftTexture() {
  const W = 128;
  const H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y += 1) {
    const along = 1 - y / H;
    const lengthFade = Math.pow(along, 1.6) * Math.min(1, (1 - along) * 8 + 0.25);
    for (let x = 0; x < W; x += 1) {
      const t = (x / W) * 2 - 1;
      const across = Math.exp(-t * t * 3.4);
      const a = Math.max(0, Math.min(1, lengthFade * across));
      const i = (y * W + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 244;
      img.data[i + 2] = 218;
      img.data[i + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function poolTexture(color = '255,220,170') {
  const S = 128;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 2, S / 2, S / 2, S / 2);
  g.addColorStop(0, `rgba(${color},.85)`);
  g.addColorStop(0.45, `rgba(${color},.35)`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return c;
}

function skyTexture(dusk = true) {
  const W = 1024;
  const H = 512;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (dusk) {
    g.addColorStop(0, '#070d21');
    g.addColorStop(0.34, '#152449');
    g.addColorStop(0.58, '#3a4874');
    g.addColorStop(0.72, '#8a7288');
    g.addColorStop(0.82, '#c89073');
    g.addColorStop(1, '#1b1d2a');
  } else {
    g.addColorStop(0, '#0a1024');
    g.addColorStop(0.5, '#1d2f52');
    g.addColorStop(1, '#0c1524');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const rand = mulberry32(9);
  for (let i = 0; i < 420; i += 1) {
    const x = rand() * W;
    const y = rand() * H * 0.55;
    const a = rand() * 0.8;
    ctx.fillStyle = `rgba(255,246,224,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, rand() < 0.9 ? 0.7 : 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // soft clouds
  for (let i = 0; i < 22; i += 1) {
    const x = rand() * W;
    const y = H * (0.42 + rand() * 0.2);
    const rx = 60 + rand() * 170;
    const ry = 8 + rand() * 20;
    const cg = ctx.createRadialGradient(x, y, 1, x, y, rx);
    cg.addColorStop(0, `rgba(${190 + rand() * 40},${160 + rand() * 40},${150 + rand() * 50},.12)`);
    cg.addColorStop(1, 'rgba(160,150,160,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/* Warm wood with a diagonally slatted diamond lattice, as on the pediment reredos. */
function environmentTexture() {
  const W = 512;
  const H = 256;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2536');
  g.addColorStop(0.5, '#5b5347');
  g.addColorStop(0.68, '#a3846a');
  g.addColorStop(1, '#22262e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // warm window bands around the horizon
  for (let i = 0; i < 7; i += 1) {
    const x = (i / 7) * W + 22;
    const grad = ctx.createLinearGradient(x, 0, x + 36, 0);
    grad.addColorStop(0, 'rgba(255,214,150,0)');
    grad.addColorStop(0.5, 'rgba(255,206,138,.75)');
    grad.addColorStop(1, 'rgba(255,214,150,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, H * 0.42, 36, H * 0.3);
  }
  return c;
}

/* ------------------------------- detail pass ----------------------------- */

/* 마당 연못 — 달빛이 잔잔하게 흔들리는 물결. repeat로 이어 붙여도 티가 적게. */
function waterSurface() {
  const S = 512;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(311);
  const g = ctx.createLinearGradient(0, 0, S, S);
  g.addColorStop(0, '#173442');
  g.addColorStop(0.45, '#1f4553');
  g.addColorStop(1, '#112a35');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  // 잔물결 고리
  for (let i = 0; i < 120; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 8 + rand() * 58;
    ctx.strokeStyle = `rgba(${168 + rand() * 60},${208 + rand() * 40},${224 + rand() * 30},${0.04 + rand() * 0.12})`;
    ctx.lineWidth = 1 + rand() * 1.6;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.28 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 달빛 반짝임
  for (let i = 0; i < 340; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    ctx.fillStyle = `rgba(226,244,255,${0.05 + rand() * 0.22})`;
    ctx.fillRect(x, y, 1 + rand() * 3, 1);
  }
  return c;
}

/* 입구 나무 안내판 — 판에 새긴 듯한 글씨. */
function signBoard() {
  const W = 512;
  const H = 320;
  const c = canvas(W, H);
  const ctx = c.getContext('2d');
  ctx.drawImage(wood(61, [148, 104, 66]), 0, 0, W, H);
  ctx.fillStyle = 'rgba(255,233,196,.26)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(56,34,18,.12)';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(66,40,22,.9)';
  ctx.lineWidth = 12;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.strokeStyle = 'rgba(238,214,168,.28)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  const font = (size, weight = 700) => `${weight} ${size}px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = font(92);
  ctx.fillStyle = 'rgba(255,240,208,.45)';
  ctx.fillText('작은 성당', W / 2, 118 + 3);
  ctx.fillStyle = '#3b2311';
  ctx.fillText('작은 성당', W / 2, 118);
  ctx.font = font(35, 500);
  ctx.fillStyle = 'rgba(255,242,214,.35)';
  ctx.fillText('걸어서 만나는 기도의 공간', W / 2, 212 + 2);
  ctx.fillStyle = 'rgba(58,34,18,.92)';
  ctx.fillText('걸어서 만나는 기도의 공간', W / 2, 212);
  // 작은 십자 표식
  ctx.fillStyle = 'rgba(243,226,186,.5)';
  ctx.fillRect(W / 2 - 3, 244, 6, 34);
  ctx.fillRect(W / 2 - 17, 254, 34, 6);
  return c;
}

/* 이끼·풀숲 바닥 — 화단 테두리와 바위 위에 얹는 초록. */
function mossGround() {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(404);
  ctx.fillStyle = '#3c5330';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i += 1) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 1 + rand() * 4;
    const v = rand();
    ctx.fillStyle = `rgba(${52 + v * 54},${84 + v * 62},${40 + v * 40},${0.18 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const n = noiseField(S, 4, 517);
  const img = ctx.getImageData(0, 0, S, S);
  for (let i = 0; i < S * S; i += 1) {
    const v = 0.7 + n[i] * 0.6;
    img.data[i * 4] *= v;
    img.data[i * 4 + 1] *= 0.9 + n[i] * 0.4;
    img.data[i * 4 + 2] *= v;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}


/* --------------------------------- export -------------------------------- */

export function createTextures(renderer) {
  const maxAniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  const stoneMaps = stone();
  const make = (cnv, srgb = true) => {
    const tex = toTexture(cnv, { srgb });
    tex.anisotropy = maxAniso;
    return tex;
  };
  const T = {
    stone: make(stoneMaps.map),
    stoneBump: make(stoneMaps.bump, false),
    marble: make(marble()),
    marbleWhite: make(marble(77, [244, 241, 234], [150, 148, 146])),
    sandstone: make(marble(19, [222, 178, 142], [176, 122, 92])),
    paving: make(paving()),
    wood: make(wood(21, [128, 86, 55])),
    woodDark: make(wood(35, [86, 62, 44])),
    cobble: make(cobbles()),
    grass: make(grass()),
    plaster: make(plaster()),
    rock: make(rock()),
    fabric: make(fabric()),
    flame: make(flameSprite()),
    dust: make(radialSprite('rgba(255,248,225,.95)', 'rgba(255,238,196,.32)', 'rgba(255,238,196,0)')),
    glow: make(radialSprite('rgba(255,226,168,.9)', 'rgba(255,198,120,.30)', 'rgba(255,190,110,0)')),
    glowCool: make(radialSprite('rgba(206,226,255,.9)', 'rgba(150,180,230,.25)', 'rgba(140,170,230,0)')),
    halo: make(radialSprite('rgba(255,240,200,.85)', 'rgba(255,214,150,.25)', 'rgba(255,214,150,0)', 128)),
    shaft: make(shaftTexture()),
    poolWarm: make(poolTexture('255,214,150')),
    shadow: make(radialSprite('rgba(8,10,16,.55)', 'rgba(8,10,16,.28)', 'rgba(8,10,16,0)', 128)),
    sky: make(skyTexture(true)),
    env: make(environmentTexture()),
    water: make(waterSurface()),
    moss: make(mossGround()),
  };
  T.env.mapping = THREE.EquirectangularReflectionMapping;
  T.sky.mapping = THREE.EquirectangularReflectionMapping;
  return T;
}

/** Clone a texture with its own repeat (the image data is shared). */
export function repeat(texture, x, y) {
  const tex = texture.clone();
  tex.needsUpdate = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(x, y);
  return tex;
}
