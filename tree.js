// Ray-traced ASCII bonsai with wind animation (spheres for foliage, capsules for wood)
// and sparse dithered falling leaves in the background.
// Inspired by the ringed planet on ascii.rest by bas3line.

const COLS = 76, FPS = 20;
const RAMP = " .,:-=+*#%@";
const ANGLE = 0.10;
const PITCH = 0.08;
const WIND = 1;
const SEED = 23;

const unit = (v) => v.map((c) => c / Math.hypot(...v));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const SUN = unit([-0.55, 0.72, 0.42]);

function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- view ----------------------------------------------------------------

const cs = Math.cos(ANGLE), ss = Math.sin(ANGLE), cp = Math.cos(PITCH), sp = Math.sin(PITCH);
const toTree = ([x, y, z]) => {
  const y1 = cp * y + sp * z, z1 = -sp * y + cp * z;
  return [cs * x - ss * z1, y1, ss * x + cs * z1];
};
const toView = ([x, y, z]) => {
  const z1 = -ss * x + cs * z;
  return [cs * x + ss * z, cp * y - sp * z1, sp * y + cp * z1];
};
const X = toTree([1, 0, 0]), Y = toTree([0, 1, 0]), Z = toTree([0, 0, 1]);
const DIR = toTree([0, 0, -1]), SUNT = toTree(SUN);
const GUST = unit([X[0], 0, X[2]]);

// ---- grow ----------------------------------------------------------------
// Tree space: y up, root base near y = 0, one unit = one row of text.

const rand = mulberry32(SEED);
const pads = []; // foliage pads: { c, vx, r, phase, at, leaves }
const wood = []; // capsules: [ax, ay, az, bx, by, bz, r, cx, cy, cz, R]

function pad(c, spread, lift, n, size) {
  const leaves = [];
  // Plush inner clusters for soft volume without a single rigid core sphere
  for (let i = 0; i < Math.max(5, Math.floor(n / 5)); i++) {
    const a = rand() * 2 * Math.PI, d = Math.sqrt(rand()) * spread * 0.48;
    leaves.push([
      c[0] + Math.cos(a) * d,
      c[1] + lift * (0.28 + 0.38 * rand()),
      c[2] + Math.sin(a) * d * 0.65,
      size * (1.1 + 0.35 * rand()),
    ]);
  }
  // Scalloped, billowy outer foliage tufts
  for (let i = 0; i < n; i++) {
    const a = rand() * 2 * Math.PI;
    const d = Math.pow(rand(), 0.5) * spread * (0.85 + 0.28 * Math.sin(a * 4 + rand()));
    const e = Math.min(1, d / (spread * 1.12));
    const hTop = (1 - e * e * 0.82) * lift;
    const yOff = hTop * (0.15 + 0.85 * rand()) - 0.1 * lift * e * rand();
    leaves.push([
      c[0] + Math.cos(a) * d,
      c[1] + yOff,
      c[2] + Math.sin(a) * d * 0.65,
      size * (0.72 + 0.65 * (1 - 0.2 * e) * rand()),
    ]);
  }
  const maxD = Math.max(1, spread);
  for (const s of leaves) {
    const dist = Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]);
    // [x, y, z, r, phase, wx, wy, wz, flutterWeight]
    s.push(rand() * 6.283, s[0], s[1], s[2], 0.55 + 0.75 * Math.min(1, dist / maxD));
  }
  const r = Math.max(...leaves.map(([x, y, z, s]) => Math.hypot(x - c[0], y - c[1], z - c[2]) + s));
  pads.push({ c, vx: toView(c)[0], r: r + 1.2, phase: rand() * 6.283, at: [...c], leaves });
}

function branch(a, b, r) {
  const half = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2;
  wood.push([...a, ...b, r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, half + r]);
}

function spline(ctrl, steps = 2) {
  const pts = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      pts.push([0, 1, 2, 3].map((k) =>
        0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
      ));
    }
  }
  pts.push(ctrl[ctrl.length - 1]);
  for (let i = 1; i < pts.length; i++)
    branch(pts[i - 1].slice(0, 3), pts[i].slice(0, 3), (pts[i - 1][3] + pts[i][3]) / 2);
  return pts;
}

// Sculptural flared S-curved trunk
spline([
  [ 0.2,  0.2,  0.0, 2.60],
  [-0.5,  3.2,  0.1, 1.85],
  [-1.6,  7.6,  0.2, 1.45],
  [-0.2, 12.6,  0.1, 1.25],
  [ 1.6, 17.0, -0.1, 1.05],
  [ 1.4, 21.4, -0.1, 0.85],
  [ 0.0, 25.0,  0.0, 0.65],
]);

// Wide grounded nebari root flare
for (const rc of [
  [[-0.8, 2.6,  0.2, 1.35], [-2.5, 0.8,  0.3, 1.05], [-5.4, 0.05,  0.3, 0.65]],
  [[-0.5, 2.1,  0.5, 1.15], [-2.0, 0.6,  1.1, 0.85], [-4.0, 0.10,  1.4, 0.50]],
  [[ 0.0, 2.1,  0.4, 1.20], [ 0.2, 0.6,  1.1, 0.85], [ 0.5, 0.15,  1.6, 0.50]],
  [[ 0.9, 2.6,  0.2, 1.40], [ 2.8, 0.8,  0.3, 1.10], [ 6.2, 0.05,  0.2, 0.70]],
  [[ 0.8, 2.1, -0.5, 1.15], [ 2.6, 0.6, -1.2, 0.85], [ 4.8, 0.05, -1.5, 0.50]],
  [[-0.6, 2.1, -0.6, 1.10], [-2.2, 0.6, -1.5, 0.80], [-4.2, 0.05, -1.7, 0.48]],
]) spline(rc);

// Lower-left sweeping bough + foliage cloud
spline([
  [ -1.4, 7.2, 0.2, 1.05],
  [ -4.8, 7.6, 0.3, 0.80],
  [ -9.2, 7.0, 0.3, 0.58],
  [-12.5, 7.2, 0.2, 0.42],
]);
pad([-10.5, 7.8, 0.2], 5.6, 3.8, 52, 1.32);
pad([-14.4, 7.4, 0.2], 3.4, 2.5, 28, 1.18);
pad([ -6.6, 8.2, 0.2], 3.2, 2.4, 26, 1.15);

// Mid-lower-right sweeping bough + foliage cloud
spline([
  [-0.4, 11.4,  0.1, 0.92],
  [ 3.4, 11.8,  0.0, 0.72],
  [ 7.8, 12.0, -0.1, 0.54],
  [10.8, 12.6, -0.1, 0.40],
]);
pad([10.5, 12.8, -0.1], 4.8, 3.2, 44, 1.24);
pad([13.8, 12.4, -0.1], 2.8, 2.1, 22, 1.12);

// Upper-right arching bough + foliage cloud
spline([
  [ 1.5, 16.8, -0.1, 0.90],
  [ 5.2, 19.0, -0.2, 0.72],
  [ 9.6, 20.0, -0.2, 0.56],
  [13.4, 19.8, -0.2, 0.42],
]);
pad([11.8, 20.4, -0.2], 5.6, 4.0, 54, 1.32);
pad([16.0, 19.8, -0.2], 3.5, 2.6, 28, 1.18);
pad([ 8.4, 20.8, -0.2], 3.1, 2.5, 24, 1.15);

// Upper-left crown limb + sweeping hero canopy
spline([
  [  1.2, 21.2, -0.1, 0.82],
  [ -2.5, 22.6,  0.0, 0.68],
  [ -7.0, 23.0,  0.1, 0.54],
  [-10.4, 22.8,  0.1, 0.40],
]);
pad([ -1.0, 27.6,  0.0], 6.4, 5.4, 68, 1.42);
pad([ -6.4, 25.2,  0.1], 5.6, 4.4, 56, 1.38);
pad([-11.0, 23.2,  0.1], 4.6, 3.6, 44, 1.30);
pad([  3.2, 26.2, -0.1], 4.0, 3.4, 38, 1.26);

// Fit tree bounds into the character grid
let left = Infinity, right = -Infinity, above = -Infinity, below = Infinity;
let high = 0, low = 0, reach = 4;
const extend = (p, r) => {
  const [x, y] = toView(p);
  (left = Math.min(left, x - r)), (right = Math.max(right, x + r));
  (below = Math.min(below, y - r)), (above = Math.max(above, y + r));
};
for (const p of pads)
  for (const s of p.leaves) {
    extend(s, s[3] + 2.0);
    high = Math.max(high, s[1] + s[3]);
    reach = Math.max(reach, Math.hypot(s[0], s[2]) + s[3] + 2.0);
  }
for (const w of wood) {
  extend([w[0], w[1], w[2]], w[6] + 0.4);
  extend([w[3], w[4], w[5]], w[6] + 0.4);
  low = Math.min(low, w[1] - w[6], w[4] - w[6]);
  reach = Math.max(reach, Math.hypot(w[0], w[2]) + w[6], Math.hypot(w[3], w[5]) + w[6]);
}
const MID = (high + low) / 2;
const BOUND = Math.hypot(reach, (high - low) / 2 + 1);
const SCALE = (1.03 * (right - left)) / (COLS * 0.5);
const ROWS = Math.ceil((above - below) / SCALE) + 1;
const CX = (left + right) / 2, CY = (above + below) / 2;

// ---- trace ---------------------------------------------------------------

let T = 0, KIND = 0, HIT = null;

function sphere(o, d, cx, cy, cz, r) {
  const lx = o[0] - cx, ly = o[1] - cy, lz = o[2] - cz;
  const b = lx * d[0] + ly * d[1] + lz * d[2];
  const h = b * b - (lx * lx + ly * ly + lz * lz - r * r);
  return h < 0 ? -1 : -b - Math.sqrt(h);
}

function near(o, d, cx, cy, cz, r) {
  const lx = o[0] - cx, ly = o[1] - cy, lz = o[2] - cz;
  const b = lx * d[0] + ly * d[1] + lz * d[2], c = lx * lx + ly * ly + lz * lz - r * r;
  return b * b - c >= 0 && (b < 0 || c < 0);
}

// Ray-capsule intersection (Inigo Quilez)
function capsule(o, d, w) {
  const bax = w[3] - w[0], bay = w[4] - w[1], baz = w[5] - w[2];
  const oax = o[0] - w[0], oay = o[1] - w[1], oaz = o[2] - w[2];
  const baba = bax * bax + bay * bay + baz * baz;
  const bard = bax * d[0] + bay * d[1] + baz * d[2];
  const baoa = bax * oax + bay * oay + baz * oaz;
  const rdoa = d[0] * oax + d[1] * oay + d[2] * oaz;
  const oaoa = oax * oax + oay * oay + oaz * oaz;
  const a = baba - bard * bard;
  const b = baba * rdoa - baoa * bard;
  const c = baba * oaoa - baoa * baoa - w[6] * w[6] * baba;
  const h = b * b - a * c;
  if (h < 0) return -1;
  const t = (-b - Math.sqrt(h)) / a, y = baoa + t * bard;
  if (y > 0 && y < baba) return t;
  return y <= 0 ? sphere(o, d, w[0], w[1], w[2], w[6]) : sphere(o, d, w[3], w[4], w[5], w[6]);
}

function cast(o, d, any) {
  T = Infinity;
  KIND = 0;
  for (const p of pads) {
    if (!near(o, d, p.at[0], p.at[1], p.at[2], p.r)) continue;
    for (const s of p.leaves) {
      const t = sphere(o, d, s[5], s[6], s[7], s[3]);
      if (t > 1e-3 && t < T) {
        (T = t), (KIND = 1), (HIT = s);
        if (any) return true;
      }
    }
  }
  for (const w of wood) {
    if (!near(o, d, w[7], w[8], w[9], w[10])) continue;
    const t = capsule(o, d, w);
    if (t > 1e-3 && t < T) {
      (T = t), (KIND = 2), (HIT = w);
      if (any) return true;
    }
  }
  return KIND > 0;
}

let SHADE = 0;
function sample(o, d, sun) {
  if (!near(o, d, 0, MID, 0, BOUND) || !cast(o, d, false)) return 0;
  const kind = KIND, h = HIT;
  const P = [o[0] + d[0] * T, o[1] + d[1] * T, o[2] + d[2] * T];
  let N;
  if (kind === 1) N = [(P[0] - h[5]) / h[3], (P[1] - h[6]) / h[3], (P[2] - h[7]) / h[3]];
  else {
    const ba = [h[3] - h[0], h[4] - h[1], h[5] - h[2]], pa = [P[0] - h[0], P[1] - h[1], P[2] - h[2]];
    const u = Math.min(1, Math.max(0, dot(pa, ba) / dot(ba, ba)));
    N = [(pa[0] - u * ba[0]) / h[6], (pa[1] - u * ba[1]) / h[6], (pa[2] - u * ba[2]) / h[6]];
  }
  const lam = dot(N, sun);
  const lit = lam > 0 && !cast([P[0] + N[0] * 0.05, P[1] + N[1] * 0.05, P[2] + N[2] * 0.05], sun, true) ? lam : 0;
  if (kind === 1) {
    const q = [P[0] - h[5] + h[0], P[1] - h[6] + h[1], P[2] - h[7] + h[2]];
    const f = Math.sin(q[0] * 2.3 + Math.sin(q[2] * 1.9)) * Math.sin(q[1] * 3.1 + Math.sin(q[0] * 1.7)) * Math.sin(q[2] * 2.7 + q[1]);
    SHADE = (0.42 + 0.58 * lit) * (0.85 + 0.2 * f) * (0.85 - 0.15 * dot(N, d));
  } else SHADE = 0.35 + 0.55 * lit;
  return kind;
}

// ---- wind ----------------------------------------------------------------

function gustAt(t) {
  const swell = Math.pow(0.5 + 0.5 * Math.sin(t * 0.27), 1.8);
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.67 + 1.9);
  return WIND * (0.15 + 0.95 * swell * (0.45 + 0.55 * pulse));
}

function blow(t) {
  const g = gustAt(t);
  for (const p of pads) {
    const h = Math.max(0, p.c[1]) / high;
    const flex = 0.18 + 0.82 * h * h;
    const wave = Math.sin(t * 1.15 - p.vx * 0.14 + p.phase * 0.35);
    const secondary = Math.sin(t * 2.1 - p.vx * 0.22 + p.phase);
    const lean = flex * (1.25 * g + (0.28 + 0.45 * g) * wave + 0.12 * g * secondary);
    const dx = GUST[0] * lean, dz = GUST[2] * lean;
    const dy = -0.14 * lean * lean * Math.sign(lean || 1) + 0.12 * flex * (0.3 + g) * secondary;
    p.at[0] = p.c[0] + dx, p.at[1] = p.c[1] + dy, p.at[2] = p.c[2] + dz;
    for (const s of p.leaves) {
      const amp = (0.14 + 0.36 * g) * s[8];
      const fx = amp * Math.sin(t * 3.4 + s[4] - p.vx * 0.1);
      const fy = amp * 0.65 * Math.sin(t * 2.7 + s[4] * 1.5);
      const fz = amp * 0.45 * Math.cos(t * 3.1 + s[4] * 0.8);
      s[5] = s[0] + dx + GUST[0] * fx + Z[0] * fz;
      s[6] = s[1] + dy + fy;
      s[7] = s[2] + dz + GUST[2] * fx + Z[2] * fz;
    }
  }
}

// ---- draw ----------------------------------------------------------------

const CLASS = ["", "leaf", "wood"];

function frame(t) {
  blow(t);
  let html = "";
  const o = [0, 0, 0], count = [0, 0, 0];
  for (let r = 0; r < ROWS; r++) {
    let run = "";
    for (let c = 0; c < COLS; c++) {
      let sum = 0, hits = 0;
      count.fill(0);
      for (let k = 0; k < 4; k++) {
        const px = (c + 0.25 + 0.5 * (k & 1) - COLS / 2) * 0.5 * SCALE + CX;
        const py = (ROWS / 2 - r - 0.25 - 0.5 * (k >> 1)) * SCALE + CY;
        for (let i = 0; i < 3; i++) o[i] = px * X[i] + py * Y[i] + 100 * Z[i];
        const kind = sample(o, DIR, SUNT);
        if (kind) (sum += SHADE), hits++, count[kind]++;
      }
      let ch = " ", cls = run;
      if (hits >= 2) {
        const v = sum / hits;
        let i = Math.min(RAMP.length - 1, Math.max(1, Math.round(v * (RAMP.length - 1))));
        if (PAPER) i = Math.max(2, RAMP.length - i);
        ch = RAMP[i];
        const kind = count[2] > count[1] ? 2 : 1;
        cls = kind === 1 && v > 0.55 ? "leaf2" : CLASS[kind];
      }
      if (cls !== run) {
        if (run) html += "</i>";
        if (cls) html += `<i class="${cls}">`;
        run = cls;
      }
      html += ch;
    }
    if (run) html += "</i>";
    html += "\n";
  }
  return html;
}

// ---- background dithered falling leaves ----------------------------------

const leafCanvas = document.getElementById("leaves");
const lctx = leafCanvas ? leafCanvas.getContext("2d") : null;
const PIXEL = 3;
const BAYER4 = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5,
];
const falling = [];
let lw = 0, lh = 0, nextLeaf = 0.15;

function resizeLeaves() {
  if (!leafCanvas) return;
  lw = Math.max(1, Math.ceil(leafCanvas.clientWidth / PIXEL));
  lh = Math.max(1, Math.ceil(leafCanvas.clientHeight / PIXEL));
  leafCanvas.width = lw;
  leafCanvas.height = lh;
}
if (leafCanvas) {
  resizeLeaves();
  addEventListener("resize", resizeLeaves);
  if ("ResizeObserver" in window) new ResizeObserver(resizeLeaves).observe(document.body);
}

function spawnLeaf(now) {
  const rect = el.getBoundingClientRect();
  const p = pads[Math.floor(Math.random() * pads.length)];
  const s = p.leaves[Math.floor(Math.random() * p.leaves.length)];
  const [vx, vy] = toView([s[5], s[6], s[7]]);
  const u = ((vx - CX) / (0.5 * SCALE) + COLS / 2) / COLS;
  const v = (ROWS / 2 - (vy - CY) / SCALE) / ROWS;
  const sx = rect.left + scrollX + u * rect.width;
  const sy = rect.top + scrollY + v * rect.height;
  falling.push({
    x: sx / PIXEL,
    y: sy / PIXEL,
    vx: (Math.random() - 0.5) * 1.2 + gustAt(now) * 0.6,
    vy: 6.0 + Math.random() * 4.0,
    age: 0,
    life: 9 + Math.random() * 6,
    size: 2.0 + Math.random() * 0.9,
    phase: Math.random() * 6.283,
    spin: (Math.random() > 0.5 ? 1 : -1) * (0.5 + Math.random() * 0.6),
    tumble: 0.9 + Math.random() * 0.8,
    alpha: 0.55 + Math.random() * 0.22,
  });
}

function stepLeaves(dt, now) {
  if (!lctx) return;
  lctx.clearRect(0, 0, lw, lh);
  const g = gustAt(now);
  if (now >= nextLeaf && falling.length < 45) {
    spawnLeaf(now);
    nextLeaf = now + (0.44 + Math.random() * 0.48) / (0.75 + 0.5 * g);
  }
  for (let i = falling.length - 1; i >= 0; i--) {
    const lf = falling[i];
    lf.age += dt;
    const sway = Math.sin(now * 1.3 + lf.phase) * 2.4;
    lf.x += (lf.vx + g * 2.2 + sway) * dt;
    lf.y += (lf.vy + Math.cos(now * 1.6 + lf.phase) * 1.3) * dt;
    if (lf.age > lf.life || lf.y > lh + 10 || lf.x > lw + 12 || lf.x < -12) {
      falling.splice(i, 1);
      continue;
    }
    const fadeIn = Math.min(1, lf.age / 0.55);
    const fadeOut = Math.min(1, (lf.life - lf.age) / 1.8, (lh - lf.y) / 28);
    const vis = lf.alpha * fadeIn * fadeOut;
    if (vis <= 0.02) continue;

    const ang = lf.phase + now * lf.spin;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const flip = 0.35 + 0.65 * Math.abs(Math.cos(now * lf.tumble + lf.phase));
    const rx = lf.size, ry = lf.size * 0.52 * flip;
    const R = Math.ceil(rx) + 1;
    const cx = Math.round(lf.x), cy = Math.round(lf.y);

    for (let py = cy - R; py <= cy + R; py++) {
      if (py < 0 || py >= lh) continue;
      for (let px = cx - R; px <= cx + R; px++) {
        if (px < 0 || px >= lw) continue;
        const dx = px - lf.x, dy = py - lf.y;
        const lx = dx * ca + dy * sa;
        const ly = -dx * sa + dy * ca;
        const u = lx / rx;
        if (Math.abs(u) >= 1) continue;
        const pinch = Math.max(0.15, 1 - 0.55 * u * u);
        const v = ly / (ry * pinch);
        const d2 = u * u + v * v;
        if (d2 >= 1) continue;
        const density = (1 - d2 * 0.65) * vis;
        const thresh = (BAYER4[((py & 3) << 2) | (px & 3)] + 0.5) / 16;
        if (density > thresh) {
          lctx.fillStyle = (lx * -0.5 + ly * -0.7 > -0.2 && flip > 0.55) ? "#6db35a" : "#3a7a3c";
          lctx.fillRect(px, py, 1, 1);
        }
      }
    }
  }
}

const el = document.getElementById("tree");
const PAPER = (() => {
  const [r, g, b] = getComputedStyle(el).color.match(/[\d.]+/g).map(Number);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
})();
const still = matchMedia("(prefers-reduced-motion: reduce)");
let t = 0, last = 0, raf = 0;
const draw = () => (el.innerHTML = frame(t));
const tick = (now) => {
  raf = requestAnimationFrame(tick);
  const dt = now - last;
  if (dt < 1000 / FPS - 2) return;
  last = now;
  const step = Math.min(dt, 100) / 1000;
  t += step;
  draw();
  stepLeaves(step, t);
};
const run = () => {
  const go = !document.hidden && !still.matches;
  if (go && !raf) (last = performance.now()), (raf = requestAnimationFrame(tick));
  else if (!go && raf) cancelAnimationFrame(raf), (raf = 0);
};
draw();
run();
document.addEventListener("visibilitychange", run);
still.addEventListener("change", run);
