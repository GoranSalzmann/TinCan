// SPDX-License-Identifier: AGPL-3.0-or-later
// Draws the stone, gold and wood of the Speakeasy theme (src/theme/textures/*.webp) from seeded noise. They are
// original: no photograph or other artwork goes in. Run by hand when the materials change, then look at the result:
//   node apps/web/scripts/gen-textures.mjs [output directory]
// Every texture is a seamless tile. Like gen-icons.mjs, it borrows `sharp` from the server workspace.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const sharp = createRequire(new URL("../../server/package.json", import.meta.url))("sharp");
const OUT = process.argv[2] ?? fileURLToPath(new URL("../src/theme/textures", import.meta.url));
mkdirSync(OUT, { recursive: true });

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mod = (n, m) => ((n % m) + m) % m;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(x, y, seed) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Gradient noise, about -1..1, over a lattice that repeats every `px` by `py` cells. */
function noise(x, y, px, py, seed) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const corner = (i, j) => {
    const a = hash(mod(xi + i, px), mod(yi + j, py), seed) * Math.PI * 2;
    return Math.cos(a) * (xf - i) + Math.sin(a) * (yf - j);
  };
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  return 1.5 * mix(mix(corner(0, 0), corner(1, 0), u), mix(corner(0, 1), corner(1, 1), u), v);
}
/** Octaves of noise at `fx` by `fy` cells per tile. `u` and `v` run 0..1 over the tile. */
function fbm(u, v, fx, fy, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise(u * fx, v * fy, fx, fy, seed + o);
    fx *= 2;
    fy *= 2;
    amp *= 0.5;
  }
  return sum;
}
/** Value noise on a line that repeats every `p` cells. */
function line(x, p, seed) {
  const i = Math.floor(x);
  const t = x - i;
  return mix(hash(mod(i, p), 0, seed), hash(mod(i + 1, p), 0, seed), t * t * (3 - 2 * t));
}
/** A colour ramp through evenly spaced stops. */
function ramp(stops) {
  const c = stops.map(hex);
  return (t) => {
    const x = clamp(t) * (c.length - 1);
    const i = Math.min(c.length - 2, Math.floor(x));
    return c[i].map((a, k) => mix(a, c[i + 1][k], x - i));
  };
}
const save = async (name, data, width, height, channels, quality) => {
  const info = await sharp(data, { raw: { width, height, channels } })
    .webp({ quality, alphaQuality: 80, effort: 6, smartSubsample: true })
    .toFile(join(OUT, `${name}.webp`));
  console.log(name, `${width}x${height}`, `${Math.round(info.size / 1024)} KB`);
};

// ---- Stone ----------------------------------------------------------------------------------------------------------

const S = 1600;
/** Folded washes of ink: 0 is the ground, 1 the palest smoke. `vein` is the field whose contours carry the gold. */
function stone() {
  const tone = new Float32Array(S * S);
  const vein = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      const wu = u + 0.11 * fbm(u, v, 2, 2, 4, 11);
      const wv = v + 0.11 * fbm(u, v, 2, 2, 4, 23);
      const cloud = fbm(wu, wv, 3, 3, 5, 31);
      const wisp = fbm(u + 0.16 * cloud + 0.1 * wv, v + 0.2 * cloud, 5, 4, 5, 61);
      let t = 0.34 + 0.55 * cloud + 0.22 * Math.exp(-Math.abs(wisp) / 0.035) * smooth(-0.1, 0.3, cloud);
      // Each wash ends in a soft bright front with a fine dark line where the ink pooled.
      for (let k = 0; k < 5; k++) {
        const f =
          fbm(wu + 0.07 * cloud, wv - 0.05 * cloud, 2 + (k % 2), 3 - (k % 2), 3, 41 + k * 9) - (k - 2) * 0.09;
        t += f > 0 ? 0.2 * Math.exp(-f / 0.05) : -0.3 * Math.exp(f / 0.007);
      }
      t *= 1 - 0.85 * smooth(0.04, 0.3, fbm(wu, wv, 2, 2, 3, 97)); // pools of plain black
      t += 0.035 * noise(u * 400, v * 400, 400, 400, 7);
      tone[y * S + x] = t;
      vein[y * S + x] = fbm(wu, wv, 2, 2, 3, 131) + 0.06 * cloud;
    }
  }
  return { tone, vein };
}

/** Leaf in the seams: broken lines of flakes along two contours of `vein`, thick in places, dust in others. */
function leaf(vein) {
  const cover = new Float32Array(S * S);
  const light = new Float32Array(S * S);
  const at = (x, y) => vein[mod(y, S) * S + mod(x, S)];
  const rand = rng(5);
  const flake = (cx, cy, r) => {
    const tilt = rand() * 6.28;
    const tone = rand();
    const long = 1 + rand() * 0.9;
    const R = Math.ceil(r * 2.4 + 1);
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const px = Math.floor(cx) + dx;
        const py = Math.floor(cy) + dy;
        const ox = px - cx;
        const oy = py - cy;
        const a = (ox * Math.cos(tilt) + oy * Math.sin(tilt)) / long;
        const b = -ox * Math.sin(tilt) + oy * Math.cos(tilt);
        const rag = r * (1 + 0.55 * noise(px / 3.1, py / 3.1, 4096, 4096, 3));
        const c = clamp(rag - Math.hypot(a, b) + 0.5);
        const i = mod(py, S) * S + mod(px, S);
        if (c > cover[i]) {
          cover[i] = c;
          light[i] = clamp(tone + 0.3 * noise(px / 2.3, py / 2.3, 4096, 4096, 9));
        }
      }
    }
  };
  for (let n = 0; n < 2600000; n++) {
    const x = rand() * S;
    const y = rand() * S;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const g = Math.hypot(at(xi + 2, yi) - at(xi - 2, yi), at(xi, yi + 2) - at(xi, yi - 2)) / 4 + 1e-4;
    const f = at(xi, yi);
    const d = Math.min(Math.abs(f - 0.07), Math.abs(f + 0.16)) / g;
    if (d > 60) continue;
    const here = smooth(-0.08, 0.16, fbm(x / S, y / S, 4, 4, 2, 211)); // where the seam is gilded at all
    const thick = smooth(0.05, 0.4, fbm(x / S, y / S, 14, 14, 2, 223));
    const p = here * (Math.exp(-((d / 2.2) ** 2)) * (0.35 + thick) * 0.6 + 0.012 * Math.exp(-d / 14));
    if (rand() < p) flake(x, y, d < 4 ? 0.5 + thick * rand() ** 2 * 3.6 : 0.3 + rand() ** 3 * 0.9);
  }
  return { cover, light };
}

// ---- Wood -----------------------------------------------------------------------------------------------------------

const W = 1200;
const H = 1600;
const KNOTS = [
  // x, y, radius across and along the grain, strength
  [0.16, 0.2, 0.05, 0.075, 5],
  [0.7, 0.6, 0.12, 0.17, 9],
  [0.4, 0.86, 0.04, 0.06, 3.6],
  [0.93, 0.05, 0.05, 0.08, -4],
];
/** The figure of a sawn board: growth rings are contours of a slow field that swells around knots. 0 dark, 1 bright. */
function wood() {
  const RINGS = 9;
  const tone = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const v = y / H;
      let f = RINGS * u + 2.3 * fbm(u, v, 2, 1, 2, 301) + 0.22 * fbm(u, v, 10, 4, 3, 311);
      for (const [ku, kv, ru, rv, a] of KNOTS) {
        const du = u - ku - Math.round(u - ku);
        const dv = v - kv - Math.round(v - kv);
        f += a * Math.exp(-Math.sqrt((du / ru) ** 2 + (dv / rv) ** 2 + 0.02));
      }
      const broad = line(f * 2, RINGS * 2, 401);
      const mid = line(f * 7, RINGS * 7, 409);
      const fine = line(f * 23, RINGS * 23, 419);
      let t = 0.12 + 0.62 * broad + 0.36 * (mid - 0.5) + 0.3 * (fine - 0.5);
      // Late wood: a dark line that is sharp on one side and bleeds away on the other.
      const ring = f * 3;
      const strong = hash(mod(Math.floor(ring), RINGS * 3), 1, 433);
      t -= 0.55 * strong * Math.exp(-(ring - Math.floor(ring)) / 0.16);
      t += 0.1 * noise(u * 260, v * 9, 260, 9, 443) + 0.1 * noise(u * 560, v * 26, 560, 26, 449); // fibre
      t *= 0.95 + 0.35 * fbm(u, v, 3, 3, 2, 457); // the sheen of the figure
      tone[y * W + x] = t;
    }
  }
  return tone;
}

// ---- Colour ---------------------------------------------------------------------------------------------------------

const paint = (tone, colour) => {
  const out = Buffer.alloc(tone.length * 3);
  for (let i = 0; i < tone.length; i++)
    colour(tone[i], i).forEach((c, k) => (out[i * 3 + k] = Math.round(c)));
  return out;
};

const { tone, vein } = stone();
const { cover, light } = leaf(vein);
const board = wood();

const gold = ramp(["#7A5518", "#B98A35", "#E2BC62", "#F7E2A0"]);
const leafOnly = Buffer.alloc(S * S * 4);
for (let i = 0; i < S * S; i++) {
  gold(light[i]).forEach((c, k) => (leafOnly[i * 4 + k] = Math.round(c)));
  leafOnly[i * 4 + 3] = Math.round(cover[i] * 255);
}
/** Under text the leaf is tarnished in dark and pale in light: theme.test.ts checks every pixel of the result. */
const inlay = (colour, metal) => (t, i) => {
  const ground = colour(t);
  return cover[i] ? ground.map((c, k) => mix(c, metal(light[i])[k], cover[i])) : ground;
};
const black = ramp(["#050506", "#151516", "#29292B", "#3C3C3F"]);
const pale = ramp(["#FBFAF8", "#F3F1EE", "#E4E1DD", "#CFCBC6"]);
const mahogany = ramp(["#0B0506", "#32110A", "#722C13", "#AE5524", "#E09A56"]);
const bleached = ramp(["#A98A70", "#C6AA90", "#DCC6B0", "#E9DACA", "#F3E9DE"]);

await save("leaf", leafOnly, S, S, 4, 70);
await save("stone-dark", paint(tone, inlay(black, ramp(["#36270F", "#463211", "#523B15"]))), S, S, 3, 88);
await save("stone-light", paint(tone, inlay(pale, ramp(["#E6CA84", "#EBD292", "#F0DCA4"]))), S, S, 3, 88);
await save("wood-dark", paint(board, mahogany), W, H, 3, 72);
await save("wood-light", paint(board, bleached), W, H, 3, 70);
