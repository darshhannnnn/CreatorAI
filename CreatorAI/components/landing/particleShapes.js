import { HAND_DOT_COUNT, HAND_ASPECT, HAND_DOTS_B64 } from "./handData.js";

/**
 * Procedural 3D particle target generators for CreatorAI's cinematic landing page.
 * Pure deterministic math (seeded PRNG) + compact inline silhouette data — zero external images or models.
 *
 * Formations:
 *   0. aHero    — billowing stippled wave terrain across lower viewport
 *   1. aSpark   — exact stippled 3D reaching hands framing the glowing amber-to-coral orb
 *   2. aScript  — 3D angled screenplay page with dotted border, fold & active beat
 *   3. aFilm    — curved panoramic film strip with sprockets & central play symbol
 *   4. aPhones  — three fanned vertical 9:16 phone frames with subtle reel UI
 *   5. aHorizon — calm perspective horizon plane stretching into pure black
 */

export const DESKTOP_PARTICLE_COUNT = 26000;
export const MOBILE_PARTICLE_COUNT = 7500;

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand) {
  const u = Math.max(rand(), 1e-6);
  const v = rand();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function rotate3D(x, y, z, rx, ry, rz) {
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = y * cx - z1 * sx;
  const z2 = y * sx + z1 * cx;
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return [x1 * cz - y2 * sz, x1 * sz + y2 * cz, z2];
}

function decodeBase64Bytes(b64) {
  if (typeof globalThis.atob === "function") {
    const bin = globalThis.atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return Buffer.from(b64, "base64");
}

let cachedHandDots = null;
function getHandDots() {
  if (cachedHandDots) return cachedHandDots;
  const bytes = decodeBase64Bytes(HAND_DOTS_B64);
  const count = Math.floor(bytes.length / 3);
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);
  const bs = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const off = i * 3;
    const packed = (bytes[off] << 16) | (bytes[off + 1] << 8) | bytes[off + 2];
    xs[i] = ((packed >>> 14) & 0x3ff) / 1023;
    ys[i] = ((packed >>> 4) & 0x3ff) / 1023;
    bs[i] = (packed & 0xf) / 15;
  }
  cachedHandDots = { xs, ys, bs, count };
  return cachedHandDots;
}

function sampleRoundedRectPerimeter(w, h, r, rand) {
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw, hh);
  const straightW = w - 2 * cr;
  const straightH = h - 2 * cr;
  const arcLen = Math.PI * 0.5 * cr;
  const total = 2 * straightW + 2 * straightH + 4 * arcLen;
  let d = rand() * total;

  if (d < straightW) return [-hw + cr + d, hh];
  d -= straightW;
  if (d < arcLen) {
    const a = Math.PI * 0.5 - (d / arcLen) * (Math.PI * 0.5);
    return [hw - cr + Math.cos(a) * cr, hh - cr + Math.sin(a) * cr];
  }
  d -= arcLen;
  if (d < straightH) return [hw, hh - cr - d];
  d -= straightH;
  if (d < arcLen) {
    const a = -(d / arcLen) * (Math.PI * 0.5);
    return [hw - cr + Math.cos(a) * cr, -hh + cr + Math.sin(a) * cr];
  }
  d -= arcLen;
  if (d < straightW) return [hw - cr - d, -hh];
  d -= straightW;
  if (d < arcLen) {
    const a = -Math.PI * 0.5 - (d / arcLen) * (Math.PI * 0.5);
    return [-hw + cr + Math.cos(a) * cr, -hh + cr + Math.sin(a) * cr];
  }
  d -= arcLen;
  if (d < straightH) return [-hw, -hh + cr + d];
  d -= straightH;
  const a = Math.PI - (d / arcLen) * (Math.PI * 0.5);
  return [-hw + cr + Math.cos(a) * cr, hh - cr + Math.sin(a) * cr];
}

/**
 * 0. Hero billowing lower wave cloud (crisp stippled silk folds).
 */
function fillHeroWave(out, accent, brightness, count, rand) {
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const p = rand();

    if (p < 0.88) {
      const u = rand() * 2 - 1;
      const v = rand() * 2 - 1;
      const x = u * 5.8;
      const z = v * 2.1 - 0.5;
      const ridge1 = Math.sin(u * 2.9 + v * 1.45) * 0.44;
      const ridge2 = Math.cos(u * 5.2 - v * 2.5) * 0.24;
      const ridge3 = Math.sin(u * 8.4 + v * 4.0) * 0.08;
      const edgeFade = 1.0 - Math.min(1, Math.abs(u) * 0.36);
      const y = -1.72 + (ridge1 + ridge2 + ridge3) * edgeFade + gaussian(rand) * 0.05;

      out[i3] = x;
      out[i3 + 1] = y;
      out[i3 + 2] = z;

      const slope = Math.abs(Math.cos(u * 2.9 + v * 1.45) * 0.65 + Math.sin(u * 5.2 - v * 2.5) * 0.35);
      const crest = Math.exp(-u * u * 5.5) * Math.max(0, 1 - Math.abs(v));
      accent[i] = crest * 0.16;
      brightness[i] = 0.28 + 0.68 * slope * (0.4 + 0.6 * (1 - Math.abs(v) * 0.55));
    } else {
      out[i3] = (rand() - 0.5) * 13.0;
      out[i3 + 1] = (rand() - 0.5) * 7.0;
      out[i3 + 2] = -2.2 - rand() * 3.8;
      accent[i] = rand() < 0.06 ? 0.25 : 0.0;
      brightness[i] = 0.25 + rand() * 0.35;
    }
  }
}

/**
 * 1. Stage 1 — Exact 1:1 stipple dot cloud extracted directly from the reference hands,
 *    mapped dot-for-dot with zero blur, zero clumps, and crisp silver-white contrast.
 */
function fillHandsAndOrb(out, accent, brightness, sizes, count, rand) {
  const dots = getHandDots();
  // Exact camera frustum match at z=6.2, fov=44 (visible width ~8.89 @ 16:9)
  const spanX = 9.05;
  const spanY = spanX / HAND_ASPECT;
  const offsetY = -0.18;
  const orbY = (0.5 - 0.56) * spanY + offsetY; // matches exact orb center (-0.49)

  // Map up to HAND_DOT_COUNT dots 1:1 on desktop, evenly strided on mobile
  const handAlloc = Math.min(dots.count, Math.floor(count * 0.905));

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;

    if (i < handAlloc) {
      const dIdx =
        handAlloc >= dots.count
          ? i
          : Math.min(dots.count - 1, Math.floor((i / handAlloc) * dots.count));
      const x = (dots.xs[dIdx] - 0.5) * spanX;
      const y = (0.5 - dots.ys[dIdx]) * spanY + offsetY;
      const b = dots.bs[dIdx];

      // Subtle living 3D depth so mouse parallax reveals gentle volume without shifting edges
      const z = -0.14 + b * 0.24;

      out[i3] = x;
      out[i3 + 1] = y;
      out[i3 + 2] = z;
      // Pure crystalline silver-white stipple matching the exact photo
      accent[i] = 0.0;
      brightness[i] = 0.16 + b * 0.84;
      sizes[i] = 0.48 + b * 0.46;
    } else if (i < handAlloc + Math.floor(count * 0.02)) {
      // Crisp tiny pinhole bright star at the dead center of the smooth glowing sphere orb
      const theta = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 2.8) * 0.055;
      out[i3] = Math.cos(theta) * r;
      out[i3 + 1] = orbY + Math.sin(theta) * r;
      out[i3 + 2] = 0.05;
      accent[i] = 0.95;
      brightness[i] = 0.98;
      sizes[i] = 0.72 + rand() * 0.45;
    } else {
      // Sparse quiet background dust across the pure black void
      out[i3] = (rand() - 0.5) * 13.0;
      out[i3 + 1] = (rand() - 0.5) * 7.6;
      out[i3 + 2] = -2.4 - rand() * 3.8;
      accent[i] = 0.0;
      brightness[i] = 0.12 + rand() * 0.26;
      sizes[i] = 0.42 + rand() * 0.32;
    }
  }
}

const SCRIPT_LINES = [
  { x: -0.96, w: 1.28, y: 1.28, z: 0.09, t: 0.056, weight: 0.085, accent: 0.92, segs: [[0, 0.18], [0.23, 0.52], [0.58, 0.65], [0.7, 0.98]] },
  { x: -0.96, w: 1.92, y: 0.94, z: 0.02, t: 0.036, weight: 0.06, accent: 0.0, segs: [[0, 0.16], [0.19, 0.39], [0.42, 0.61], [0.64, 0.79], [0.82, 0.98]] },
  { x: -0.96, w: 1.86, y: 0.77, z: 0.02, t: 0.036, weight: 0.055, accent: 0.0, segs: [[0, 0.23], [0.26, 0.42], [0.45, 0.67], [0.7, 0.92]] },
  { x: -0.96, w: 1.38, y: 0.60, z: 0.02, t: 0.036, weight: 0.042, accent: 0.0, segs: [[0, 0.24], [0.28, 0.55], [0.59, 0.85]] },
  { x: -0.32, w: 0.72, y: 0.28, z: 0.03, t: 0.042, weight: 0.035, accent: 0.08, segs: [[0, 0.46], [0.54, 0.95]] },
  { x: -0.44, w: 0.86, y: 0.13, z: 0.03, t: 0.028, weight: 0.024, accent: 0.0, segs: [[0, 0.31], [0.36, 0.92]] },
  { x: -0.58, w: 1.24, y: -0.05, z: 0.14, t: 0.054, weight: 0.105, accent: 1.0, segs: [[0, 0.23], [0.27, 0.51], [0.55, 0.76], [0.8, 0.99]] },
  { x: -0.58, w: 1.1, y: -0.22, z: 0.03, t: 0.036, weight: 0.045, accent: 0.06, segs: [[0, 0.28], [0.33, 0.61], [0.66, 0.95]] },
  { x: -0.96, w: 1.9, y: -0.54, z: 0.02, t: 0.036, weight: 0.056, accent: 0.0, segs: [[0, 0.19], [0.23, 0.44], [0.48, 0.68], [0.72, 0.97]] },
  { x: -0.96, w: 1.5, y: -0.71, z: 0.02, t: 0.036, weight: 0.042, accent: 0.0, segs: [[0, 0.26], [0.3, 0.54], [0.58, 0.88]] },
  { x: -0.32, w: 0.62, y: -0.98, z: 0.03, t: 0.04, weight: 0.028, accent: 0.04, segs: [[0, 0.95]] },
  { x: -0.58, w: 1.02, y: -1.14, z: 0.03, t: 0.036, weight: 0.038, accent: 0.0, segs: [[0, 0.34], [0.39, 0.68], [0.73, 0.96]] },
  { x: 0.46, w: 0.5, y: -1.42, z: 0.05, t: 0.038, weight: 0.028, accent: 0.78, segs: [[0, 0.48], [0.58, 0.96]] },
];
const SCRIPT_WEIGHT_SUM = SCRIPT_LINES.reduce((s, l) => s + l.weight, 0);

/**
 * 2. Stage 2 — Angled 3D screenplay page.
 */
function fillScriptPage(out, accent, brightness, count, rand) {
  const halfW = 1.28;
  const halfH = 1.72;
  const fold = 0.34;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const p = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let a = 0.0;
    let b = 0.8;

    if (p < 0.26) {
      const e = rand();
      const jit = gaussian(rand) * 0.007;
      if (e < 0.25) { x = -halfW + jit; y = (rand() * 2 - 1) * halfH; b = 0.72; }
      else if (e < 0.48) { x = halfW + jit; y = -halfH + rand() * (halfH * 2 - fold); b = 0.68; }
      else if (e < 0.70) { x = -halfW + rand() * (halfW * 2 - fold); y = halfH + jit; b = 0.85; }
      else if (e < 0.88) { x = (rand() * 2 - 1) * halfW; y = -halfH + jit; b = 0.62; }
      else if (e < 0.945) {
        const t = rand();
        x = halfW - fold + t * fold + jit;
        y = halfH - t * fold + jit;
        a = 0.7;
        b = 0.95;
      } else {
        x = -0.96 + rand() * 1.92;
        y = 1.12 + jit * 0.4;
        a = 0.28;
        b = 0.72;
      }
      z = jit * 0.4;
    } else if (p < 0.82) {
      let r = rand() * SCRIPT_WEIGHT_SUM;
      let line = SCRIPT_LINES[0];
      for (let k = 0; k < SCRIPT_LINES.length; k++) {
        r -= SCRIPT_LINES[k].weight;
        if (r <= 0) { line = SCRIPT_LINES[k]; break; }
      }
      const seg = line.segs[Math.floor(rand() * line.segs.length)];
      x = line.x + (seg[0] + rand() * (seg[1] - seg[0])) * line.w;
      y = line.y + (rand() - 0.5) * line.t;
      z = line.z + (rand() - 0.5) * 0.015;
      a = line.accent;
      b = a > 0.5 ? 0.98 : 0.72;
    } else if (p < 0.90) {
      const angle = rand() * Math.PI * 2;
      const r = 1.28 + gaussian(rand) * 0.18;
      out[i3] = Math.cos(angle) * r;
      out[i3 + 1] = -2.02 + gaussian(rand) * 0.025;
      out[i3 + 2] = Math.sin(angle) * r * 0.52;
      accent[i] = 0.08;
      brightness[i] = 0.42;
      continue;
    } else if (p < 0.95) {
      x = -0.58 + rand() * 1.24 + gaussian(rand) * 0.14;
      y = -0.05 + gaussian(rand) * 0.10;
      z = 0.06 + gaussian(rand) * 0.04;
      a = 0.95;
      b = 0.45;
    } else {
      out[i3] = (rand() - 0.5) * 12.0;
      out[i3 + 1] = (rand() - 0.5) * 7.2;
      out[i3 + 2] = -2.2 - rand() * 3.8;
      accent[i] = 0.0;
      brightness[i] = 0.25 + rand() * 0.25;
      continue;
    }

    const [tx, ty, tz] = rotate3D(x, y, z, 0.08, -0.32, -0.025);
    out[i3] = tx;
    out[i3 + 1] = ty;
    out[i3 + 2] = tz;
    accent[i] = a;
    brightness[i] = b;
  }
}

/**
 * 3. Stage 3 — Curved panoramic film strip with sprockets & central play symbol.
 */
function fillFilmStrip(out, accent, brightness, count, rand) {
  const stripW = 6.2;
  const halfH = 0.98;
  const sprocketY = 0.78;
  const sprocketCount = 12;

  const bendPoint = (x, y, z) => {
    const curveZ = -0.068 * x * x + z;
    return rotate3D(x, y, curveZ, 0.14, -0.1, -0.04);
  };

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const p = rand();

    if (p < 0.24) {
      const rail = Math.floor(rand() * 4);
      const x = (rand() - 0.5) * stripW;
      const y = rail === 0 ? halfH : rail === 1 ? -halfH : rail === 2 ? 0.60 : -0.60;
      const [bx, by, bz] = bendPoint(x, y + gaussian(rand) * 0.008, gaussian(rand) * 0.008);
      out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
      accent[i] = 0.0;
      brightness[i] = rail < 2 ? 0.92 : 0.55;
    } else if (p < 0.44) {
      const isTop = rand() < 0.5;
      const idx = Math.floor(rand() * sprocketCount);
      const cx = -stripW * 0.5 + 0.28 + idx * ((stripW - 0.56) / (sprocketCount - 1));
      const cy = isTop ? sprocketY : -sprocketY;
      const [px, py] = sampleRoundedRectPerimeter(0.24, 0.19, 0.04, rand);
      const [bx, by, bz] = bendPoint(cx + px, cy + py, gaussian(rand) * 0.006);
      out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
      accent[i] = 0.08;
      brightness[i] = 0.88;
    } else if (p < 0.56) {
      const divs = [-3.1, -1.62, 1.62, 3.1];
      const dx = divs[Math.floor(rand() * divs.length)];
      const dy = (rand() * 2 - 1) * halfH;
      const [bx, by, bz] = bendPoint(dx + gaussian(rand) * 0.008, dy, gaussian(rand) * 0.008);
      out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
      accent[i] = Math.abs(dx) < 2 ? 0.22 : 0.0;
      brightness[i] = 0.78;
    } else if (p < 0.68) {
      const side = rand() < 0.5 ? -1 : 1;
      const x = side * (1.84 + rand() * 1.05);
      const bar = Math.sin((x - side * 1.84) * 14.0) * 0.22;
      const y = (rand() - 0.5) * 0.92;
      const keep = Math.abs(y) < Math.abs(bar) + 0.16;
      const [bx, by, bz] = bendPoint(x, keep ? y : (rand() - 0.5) * 0.04, gaussian(rand) * 0.01);
      out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
      accent[i] = 0.0;
      brightness[i] = keep ? 0.36 : 0.55;
    } else if (p < 0.88) {
      if (rand() < 0.44) {
        const angle = rand() * Math.PI * 2;
        const r = 0.62 + gaussian(rand) * 0.012;
        const [bx, by, bz] = bendPoint(Math.cos(angle) * r, Math.sin(angle) * r, 0.24);
        out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
        accent[i] = 0.88;
        brightness[i] = 0.98;
      } else {
        let u = rand();
        let v = rand();
        if (u + v > 1) { u = 1 - u; v = 1 - v; }
        const tx = -0.20 + v * 0.52;
        const ty = 0.30 - u * 0.60 - v * 0.30;
        const [bx, by, bz] = bendPoint(tx, ty, 0.32 + gaussian(rand) * 0.012);
        out[i3] = bx; out[i3 + 1] = by; out[i3 + 2] = bz;
        accent[i] = 1.0;
        brightness[i] = 0.96;
      }
    } else if (p < 0.94) {
      const angle = rand() * Math.PI * 2;
      const r = 2.85 + gaussian(rand) * 0.06;
      const [bx, by, bz] = rotate3D(Math.cos(angle) * r, Math.sin(angle) * r * 0.28, Math.sin(angle) * r, 0.2, -0.08, -0.04);
      out[i3] = bx; out[i3 + 1] = by - 0.1; out[i3 + 2] = bz - 0.8;
      accent[i] = 0.0;
      brightness[i] = 0.45;
    } else {
      out[i3] = (rand() - 0.5) * 13.0;
      out[i3 + 1] = (rand() - 0.5) * 7.8;
      out[i3 + 2] = -2.5 - rand() * 3.8;
      accent[i] = 0.0;
      brightness[i] = 0.28;
    }
  }
}

/**
 * 4. Stage 4 — Three fanned vertical 9:16 phone frames.
 */
function fillThreePhones(out, accent, brightness, count, rand) {
  const frames = [
    { x: -1.86, y: -0.08, z: -0.46, ry: 0.32, rx: 0.04, rz: 0.04, scale: 0.88, isCenter: false },
    { x: 0.0, y: 0.08, z: 0.28, ry: 0.0, rx: 0.03, rz: 0.0, scale: 1.06, isCenter: true },
    { x: 1.86, y: -0.08, z: -0.46, ry: -0.32, rx: 0.04, rz: -0.04, scale: 0.88, isCenter: false },
  ];
  const pw = 1.24;
  const ph = 2.38;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const p = rand();

    if (p < 0.92) {
      const slot = rand();
      const frame = slot < 0.28 ? frames[0] : slot < 0.72 ? frames[1] : frames[2];
      const q = rand();
      let lx = 0, ly = 0, lz = 0, a = 0.0, b = frame.isCenter ? 0.9 : 0.62;

      if (q < 0.50) {
        [lx, ly] = sampleRoundedRectPerimeter(pw, ph, 0.21, rand);
        lx += gaussian(rand) * 0.006;
        ly += gaussian(rand) * 0.006;
        lz = gaussian(rand) * 0.008;
        a = frame.isCenter ? 0.16 : 0.0;
        b = frame.isCenter ? 0.96 : 0.72;
      } else if (q < 0.62) {
        if (rand() < 0.82) {
          [lx, ly] = sampleRoundedRectPerimeter(pw - 0.13, ph - 0.14, 0.15, rand);
          b = frame.isCenter ? 0.58 : 0.36;
        } else {
          [lx, ly] = sampleRoundedRectPerimeter(0.32, 0.065, 0.032, rand);
          ly += ph * 0.5 - 0.17;
          b = 0.65;
        }
        lz = 0.018;
      } else if (q < 0.78) {
        if (frame.isCenter) {
          if (rand() < 0.45) {
            const angle = rand() * Math.PI * 2;
            const r = 0.22 + gaussian(rand) * 0.008;
            lx = Math.cos(angle) * r;
            ly = 0.18 + Math.sin(angle) * r;
          } else {
            let u = rand(); let v = rand();
            if (u + v > 1) { u = 1 - u; v = 1 - v; }
            lx = -0.07 + v * 0.18;
            ly = 0.18 + (0.10 - u * 0.20 - v * 0.10);
          }
          lz = 0.04;
          a = 1.0;
          b = 0.98;
        } else {
          lx = (rand() - 0.5) * 0.84;
          ly = 0.15 + Math.sin(lx * 3.8 + (frame.x > 0 ? 1.2 : 0)) * 0.12 + gaussian(rand) * 0.05;
          lz = 0.02;
          b = 0.42;
        }
      } else if (q < 0.88) {
        const rLine = rand();
        if (rLine < 0.35) {
          lx = -0.44 + rand() * 0.88;
          ly = -0.94 + gaussian(rand) * 0.007;
          a = frame.isCenter ? 0.95 : 0.22;
          b = frame.isCenter ? 0.98 : 0.6;
        } else if (rLine < 0.68) {
          lx = -0.44 + rand() * 0.62;
          ly = -0.78 + gaussian(rand) * 0.01;
          b = 0.55;
        } else {
          lx = -0.44 + rand() * 0.44;
          ly = -0.66 + gaussian(rand) * 0.01;
          b = 0.45;
        }
        lz = 0.022;
      } else {
        const dotIdx = Math.floor(rand() * 3);
        const angle = rand() * Math.PI * 2;
        const r = Math.sqrt(rand()) * 0.046;
        lx = 0.38 + Math.cos(angle) * r;
        ly = -0.18 - dotIdx * 0.20 + Math.sin(angle) * r;
        lz = 0.025;
        a = dotIdx === 0 && frame.isCenter ? 0.95 : 0.0;
        b = 0.78;
      }

      const [rx, ry, rz] = rotate3D(
        lx * frame.scale, ly * frame.scale, lz * frame.scale,
        frame.rx, frame.ry, frame.rz
      );
      out[i3] = rx + frame.x; out[i3 + 1] = ry + frame.y; out[i3 + 2] = rz + frame.z;
      accent[i] = a;
      brightness[i] = b;
    } else {
      out[i3] = (rand() - 0.5) * 12.5;
      out[i3 + 1] = (rand() - 0.5) * 7.6;
      out[i3 + 2] = -2.4 - rand() * 3.8;
      accent[i] = 0.0;
      brightness[i] = 0.24;
    }
  }
}

/**
 * 5. Stage 5 — Calm glowing horizon plane.
 */
function fillHorizon(out, accent, brightness, count, rand) {
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const p = rand();

    if (p < 0.80) {
      const u = rand() * 2 - 1;
      const depthT = Math.pow(rand(), 0.72);
      const z = -9.5 + depthT * 13.0;
      const spreadX = 4.2 + (1 - depthT) * 7.5;
      const x = u * spreadX;
      const swell = Math.sin(x * 0.52 + z * 0.22) * 0.14 + Math.cos(x * 0.26 - z * 0.35) * 0.09;
      const y = -1.42 + swell * (0.45 + 0.55 * depthT) + gaussian(rand) * 0.015;
      out[i3] = x; out[i3 + 1] = y; out[i3 + 2] = z;

      const sunDist = Math.hypot(x * 0.42, (z + 6.5) * 0.36);
      accent[i] = Math.max(0, 0.92 * Math.exp(-sunDist * sunDist * 0.35));
      brightness[i] = 0.32 + 0.55 * (1 - depthT * 0.55);
    } else if (p < 0.92) {
      const x = (rand() - 0.5) * 11.5;
      const curve = -Math.pow(Math.abs(x) * 0.16, 2) * 0.35;
      out[i3] = x;
      out[i3 + 1] = -1.16 + curve + gaussian(rand) * 0.036;
      out[i3 + 2] = -3.8 + gaussian(rand) * 0.30;
      const glow = Math.exp(-x * x * 0.16);
      accent[i] = 0.2 + glow * 0.8;
      brightness[i] = 0.55 + glow * 0.45;
    } else {
      out[i3] = (rand() - 0.5) * 15.0;
      out[i3 + 1] = 0.2 + rand() * 5.2;
      out[i3 + 2] = -3.5 - rand() * 4.5;
      accent[i] = rand() < 0.15 ? 0.3 : 0.0;
      brightness[i] = 0.25 + rand() * 0.35;
    }
  }
}

export function generateParticleAttributes(count) {
  const rand = mulberry32(20261225);

  const hero = new Float32Array(count * 3);
  const spark = new Float32Array(count * 3);
  const script = new Float32Array(count * 3);
  const film = new Float32Array(count * 3);
  const phones = new Float32Array(count * 3);
  const horizon = new Float32Array(count * 3);

  const accentA = new Float32Array(count * 3);
  const accentB = new Float32Array(count * 3);
  const brightA = new Float32Array(count * 3);
  const brightB = new Float32Array(count * 3);

  const heroA = new Float32Array(count);
  const sparkA = new Float32Array(count);
  const scriptA = new Float32Array(count);
  const filmA = new Float32Array(count);
  const phonesA = new Float32Array(count);
  const horizonA = new Float32Array(count);

  const heroB = new Float32Array(count);
  const sparkB = new Float32Array(count);
  const scriptB = new Float32Array(count);
  const filmB = new Float32Array(count);
  const phonesB = new Float32Array(count);
  const horizonB = new Float32Array(count);

  const random = new Float32Array(count * 3);
  const size = new Float32Array(count);

  fillHeroWave(hero, heroA, heroB, count, rand);
  fillHandsAndOrb(spark, sparkA, sparkB, size, count, rand);
  fillScriptPage(script, scriptA, scriptB, count, rand);
  fillFilmStrip(film, filmA, filmB, count, rand);
  fillThreePhones(phones, phonesA, phonesB, count, rand);
  fillHorizon(horizon, horizonA, horizonB, count, rand);

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    accentA[i3] = heroA[i];
    accentA[i3 + 1] = sparkA[i];
    accentA[i3 + 2] = scriptA[i];
    accentB[i3] = filmA[i];
    accentB[i3 + 1] = phonesA[i];
    accentB[i3 + 2] = horizonA[i];

    brightA[i3] = heroB[i];
    brightA[i3 + 1] = sparkB[i];
    brightA[i3 + 2] = scriptB[i];
    brightB[i3] = filmB[i];
    brightB[i3 + 1] = phonesB[i];
    brightB[i3 + 2] = horizonB[i];

    random[i3] = rand();
    random[i3 + 1] = rand();
    random[i3 + 2] = rand() * 2 - 1;
  }

  return {
    hero,
    spark,
    script,
    film,
    phones,
    horizon,
    accentA,
    accentB,
    brightA,
    brightB,
    random,
    size,
  };
}
