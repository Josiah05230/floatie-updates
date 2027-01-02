// The whole slide is built up front from a seed, so every phone gets the same one.
// It coils back over and under itself, which is what makes shortcuts possible.
'use strict';
const HALF = 4.4;        // radius of the pipe
const RIM = 1.22;        // radians up an open wall
const TUBE_RIM = 2.7;    // how far round you can ride inside a tube
const STEP = 3;          // metres between samples
const KICK_LONG = 9, KICK_HIGH = 1.8;   // ramp size
const SAMPLES = 620;     // about 1.9 km

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each kind of track draws its pieces from its own bag.
const TRACKS = {
  Classic: ['straight', 'bend', 'bend', 'bend', 'hairpin', 'hairpin', 'spiral', 'drop', 'tube', 'snake', 'ramp', 'ramp'],
  Twisty: ['bend', 'bend', 'hairpin', 'hairpin', 'hairpin', 'snake', 'snake', 'snake', 'spiral', 'ramp'],
  Drops: ['straight', 'bend', 'bend', 'drop', 'drop', 'drop', 'drop', 'hairpin', 'ramp'],
  Tunnels: ['tube', 'tube', 'tube', 'tube', 'bend', 'hairpin', 'spiral', 'ramp'],
  Jumps: ['straight', 'bend', 'bend', 'ramp', 'ramp', 'ramp', 'ramp', 'hairpin', 'drop'],
  Coaster: ['waves', 'waves', 'waves', 'bend', 'bend', 'hairpin', 'spiral', 'drop', 'ramp'],
};

// Lay pieces end to end; a piece that would run into earlier slide is thrown out.
function layout(rand, samples, bag) {
  const out = [], marks = [], names = [];
  const cur = { x: 0, y: 900, z: 0, h: 0, slope: .22, turn: 0 };
  const between = (a, b) => a + rand() * (b - a);
  const clear = (x, y, z, made) => {
    for (let j = 0; j < out.length + made.length - 14; j++) {
      const q = j < out.length ? out[j] : made[j - out.length];
      if ((q.x - x) ** 2 + (q.z - z) ** 2 < (2 * HALF + 2) ** 2 && Math.abs(q.y - y) < 11) return false;
    }
    return true;
  };
  function piece(kind) {
    // Mostly turn back toward the middle, so later slide passes below earlier slide.
    const inward = Math.sin(Math.atan2(-cur.x, cur.z) - cur.h) >= 0 ? 1 : -1;
    const dir = rand() < .65 ? inward : -inward;
    if (kind === 'straight') return { n: between(8, 16), turn: 0, slope: between(.16, .28) };
    if (kind === 'bend') { const t = between(.045, .08); return { n: between(.8, 1.7) / t, turn: t * dir, slope: between(.18, .28) }; }
    if (kind === 'hairpin') return { n: Math.PI / .125, turn: .125 * dir, slope: .24 };
    if (kind === 'spiral') return { n: between(1.7, 2.3) * Math.PI / .11, turn: .11 * dir, slope: .23 };
    if (kind === 'drop') return { n: between(9, 14), turn: 0, slope: .8 };
    if (kind === 'tube') return { n: between(16, 26), turn: between(-.06, .06), slope: .3, tube: true };
    if (kind === 'snake') return { n: 30, turn: .09 * dir, slope: .2, wave: 10 };
    if (kind === 'waves') return { n: between(22, 32), turn: between(.02, .04) * dir, slope: .2, humps: true };
    return { n: 10, turn: 0, slope: .14, ramp: true };
  }
  function lay(p) {
    const s = { ...cur }, made = [];
    const n = Math.min(Math.round(p.n), samples - out.length);
    for (let k = 0; k < n; k++) {
      const want = p.wave && (k / p.wave | 0) % 2 ? -p.turn : p.turn;
      s.turn += (want - s.turn) * .18;
      s.slope += ((p.humps ? ((k / 5 | 0) % 2 ? .55 : .02) : p.slope) - s.slope) * .22;
      s.h += s.turn;
      const l = Math.hypot(1, s.slope);
      if (!clear(s.x, s.y, s.z, made)) return false;
      made.push({ x: s.x, y: s.y, z: s.z, h: s.h, slope: s.slope / l, curve: s.turn / STEP, tube: !!p.tube });
      s.x += Math.sin(s.h) / l * STEP;
      s.z -= Math.cos(s.h) / l * STEP;
      s.y -= s.slope / l * STEP;
    }
    out.push(...made);
    Object.assign(cur, s);
    return true;
  }
  lay({ n: 16, turn: 0, slope: .22 });
  let last = '';
  while (out.length < samples) {
    let done = false;
    for (let tries = 0; tries < 25 && !done; tries++) {
      const kind = bag[rand() * bag.length | 0];
      if (kind === last && kind !== 'bend') continue;
      const at = out.length, before = { ...cur };
      if (!lay(piece(kind))) continue;
      // Every ramp has somewhere to come down: a long open run that may curve away, so steer in the air.
      if (kind === 'ramp') {
        const mark = out.length - 2;
        if (!lay({ n: 34, turn: between(-.02, .02), slope: .22 })) { out.length = at; Object.assign(cur, before); continue; }
        if (mark < samples - 22) marks.push(mark * STEP);
      }
      done = true; last = kind; names.push(kind);
    }
    if (!done) return null;      // boxed in: start over
  }
  return { out, marks, names };
}

function makeTrack(seed, samples = SAMPLES, kind = 'Classic') {
  const rand = rng(seed);
  let plan = null;
  while (!plan) plan = layout(rand, samples, TRACKS[kind] || TRACKS.Classic);
  const N = plan.out.length - 1, length = N * STEP, worldUp = new THREE.Vector3(0, 1, 0);
  const pts = plan.out.map(q => {
    const l = Math.sqrt(1 - q.slope * q.slope);
    const fwd = new THREE.Vector3(Math.sin(q.h) * l, -q.slope, -Math.cos(q.h) * l);
    const right = new THREE.Vector3().crossVectors(fwd, worldUp).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    return { p: new THREE.Vector3(q.x, q.y, q.z), fwd, right, up, curve: q.curve, slope: q.slope, tube: q.tube };
  });
  const minY = pts[N].p.y;
  const ramps = plan.marks;
  const boosts = [], buoys = [];
  for (let s = 80; s < length - 80; s += 42 + rand() * 40) boosts.push({ s, a: (rand() - .5) * 1.5 });
  for (let s = 120; s < length - 90; s += 35 + rand() * 60) {
    if (ramps.some(r => Math.abs(r - s) < 40) || boosts.some(b => Math.abs(b.s - s) < 12)) continue;
    buoys.push({ s, a: (rand() - .5) * 1.6 });
  }

  const items = [];
  for (let s = 100; s < length - 100; s += 85 + rand() * 50) {
    if (ramps.some(r => Math.abs(r - s) < 25) || buoys.some(b => Math.abs(b.s - s) < 10)) continue;
    items.push({ s, a: (rand() - .5) * 1.3 });
  }

  if (items.length) items[items.length * 3 / 5 | 0].gold = true;      // one golden box a race

  function at(s) {
    const x = Math.max(0, Math.min(N - .001, s / STEP)), i = x | 0, f = x - i, A = pts[i], B = pts[i + 1];
    return {
      p: A.p.clone().lerp(B.p, f), fwd: A.fwd.clone().lerp(B.fwd, f).normalize(),
      right: A.right.clone().lerp(B.right, f).normalize(), up: A.up.clone().lerp(B.up, f).normalize(),
      curve: A.curve + (B.curve - A.curve) * f, slope: A.slope, tube: A.tube,
    };
  }
  function surface(s, a, lift = 0) {
    const F = at(s), r = HALF - lift;
    return F.p.addScaledVector(F.right, Math.sin(a) * r).addScaledVector(F.up, HALF - Math.cos(a) * r);
  }

  // Coins in short lines to swerve for, clear of the ramps.
  const coins = [];
  for (let s = 70; s < length - 60; s += 55 + rand() * 45) {
    const a = (rand() - .5) * 1.3, drift = (rand() - .5) * .16;
    for (let k = 0; k < 5; k++) if (!ramps.some(r => s + k * 4 > r - 16 && s + k * 4 < r + 45)) coins.push({ s: s + k * 4, a: a + drift * k });
  }

  // How far the ramp has lifted you off the slide floor at this point.
  function kick(s) {
    for (const r of ramps) if (s <= r && s > r - KICK_LONG) return KICK_HIGH * (1 - (r - s) / KICK_LONG) ** 2;
    return 0;
  }

  // Which bit of open slide is a falling racer touching? Looks at the whole track.
  const CELL = 12, grid = new Map();
  pts.forEach((q, i) => {
    const k = Math.floor(q.p.x / CELL) + ',' + Math.floor(q.p.z / CELL);
    (grid.get(k) || grid.set(k, []).get(k)).push(i);
  });
  const rel = new THREE.Vector3();
  function landing(v, sinking) {
    let best = null;
    const cx = Math.floor(v.x / CELL), cz = Math.floor(v.z / CELL);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get((cx + i) + ',' + (cz + j)) || []) {
      const q = pts[n];
      rel.subVectors(v, q.p);
      const along = rel.dot(q.fwd), side = rel.dot(q.right), height = rel.dot(q.up);
      if (Math.abs(along) > STEP * .6 || Math.abs(side) > Math.sin(RIM) * HALF + .5) continue;
      // Coming down on top of a tube puts you inside it, not through it.
      if (q.tube && height <= HALF * 2 + .5 && height > HALF * 2 - 3 && (!best || q.p.y > best.y)) best = { s: n * STEP + along, a: 0, y: q.p.y };
      const a = Math.asin(Math.max(-1, Math.min(1, side / HALF))), floor = HALF * (1 - Math.cos(a));
      if (sinking && (height > floor || sinking.dot(q.up) >= 0 || (Math.abs(side) > 3 && side * sinking.dot(q.right) > 0))) continue;
      if (height <= floor + .5 && height > floor - 3 && (!best || q.p.y > best.y)) best = { s: n * STEP + along, a, y: q.p.y };
    }
    return best;
  }

  const mesh = (time, theme, sky, world, faces, hoop) => buildScene({ faces, hoop, N, pts, length, coins, kick, ramps, boosts, buoys, at, surface, rand, minY }, time, theme, sky, world);
  return { length, minY, taken: new Set(), pieces: plan.names, boosts, buoys, items, ramps, coins, kick, at, surface, landing, mesh };
}
