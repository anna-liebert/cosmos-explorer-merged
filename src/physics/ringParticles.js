/* ============================================================================
   RING PARTICLES — a planet's rings as thousands of small points, each one
   either (a) on an ANALYTIC circular Kepler orbit around the planet, or
   (b) LIVE: a massless test particle integrated in the same heliocentric
   frame, units and formulation as localGravity.js (Sun fixed at the origin,
   every massive body — the planet, its massive moons, injected bodies — pulls
   on it, velocity-Verlet).

   Which particles are live is decided by the caller, from how much frame time
   the live ones are costing. Slow simulation = few substeps per frame = many
   live particles; fast simulation = many substeps = fewer live ones; faster
   still = none (all analytic). A particle converted between the two modes
   keeps its position, so nothing jumps.

   What this does NOT model (so the rings do not show it): collisions between
   ring particles, the ring's own self-gravity, and the planet's flattening
   (J2). Real narrow rings stay narrow partly because of those. Live particles
   do feel the real pull of the shepherd moons and everything else, so wakes
   and perturbations appear, but the ring is not "confined" by physics here.
============================================================================ */
import { GM_SUN } from "../data/planets.js";

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Particle budget per band: narrow rings get a fixed number (they would vanish
// otherwise), broad ones scale a little with width.
export function planBandCounts(bands) {
  return bands.map((b) => {
    const w = b.outerRatio - b.innerRatio;
    return w < 0.03 ? 300 : Math.round(Math.min(1200, 400 + 700 * w));
  });
}

// bands: [{innerRatio, outerRatio, color(hex int), opacity}], ratios of the planet radius.
export function makeRing({ bands, radiusAU, GMp, seedKey }) {
  const rnd = mulberry32(hashStr(seedKey));
  const counts = planBandCounts(bands);
  const n = counts.reduce((a, b) => a + b, 0);
  const ring = {
    n, GMp, radiusAU,
    r: new Float64Array(n), phi: new Float64Array(n), tref: new Float64Array(n), rate: new Float64Array(n),
    band: new Int16Array(n), rank: new Uint32Array(n), mode: new Uint8Array(n), // mode 0 analytic, 1 live, 2 absorbed
    x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n),
    vx: new Float64Array(n), vy: new Float64Array(n), vz: new Float64Array(n),
    color: new Float32Array(n * 3),
    liveIdx: new Int32Array(0), liveCount: 0, nLiveWanted: 0,
  };
  let k = 0;
  bands.forEach((b, bi) => {
    // lighten the (very dark, realistic) band colours so single points stay visible on a dark sky
    const cr = ((b.color >> 16) & 255) / 255, cg = ((b.color >> 8) & 255) / 255, cb = (b.color & 255) / 255;
    const bright = Math.max(0.55, Math.min(1, 0.55 + b.opacity * 1.2));
    for (let c = 0; c < counts[bi]; c++, k++) {
      ring.r[k] = (b.innerRatio + rnd() * (b.outerRatio - b.innerRatio)) * radiusAU;
      ring.phi[k] = rnd() * 2 * Math.PI;
      ring.tref[k] = 0;
      ring.rate[k] = Math.sqrt(GMp / Math.pow(ring.r[k], 3));
      ring.band[k] = bi;
      ring.color[k * 3] = Math.min(1, (cr * 0.45 + 0.62) * bright);
      ring.color[k * 3 + 1] = Math.min(1, (cg * 0.45 + 0.6) * bright);
      ring.color[k * 3 + 2] = Math.min(1, (cb * 0.45 + 0.57) * bright);
    }
  });
  // random but fixed order: the first nLive in this order are the live ones, so thinning the
  // live set thins every band evenly
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  order.forEach((idx, pos) => { ring.rank[idx] = pos; });
  return ring;
}

// planet-relative analytic position (AU) of particle i at simDays, in the planet's equatorial
// plane spanned by the unit vectors e1, e2 (prograde = increasing phi).
function analyticRel(ring, i, simDays, e1, e2, out) {
  const ph = ring.phi[i] + ring.rate[i] * (simDays - ring.tref[i]);
  const c = Math.cos(ph) * ring.r[i], s = Math.sin(ph) * ring.r[i];
  out.x = c * e1.x + s * e2.x; out.y = c * e1.y + s * e2.y; out.z = c * e1.z + s * e2.z;
  out.ph = ph;
  return out;
}

// Everything analytic again, absorbed particles included (used when the system is reseeded).
export function resetAllAnalytic(ring) {
  for (let i = 0; i < ring.n; i++) ring.mode[i] = 0;
  ring.liveIdx = new Int32Array(0); ring.liveCount = 0;
}

const tmp = { x: 0, y: 0, z: 0, ph: 0 };

// Make exactly the first nLive particles (in rank order) live and the rest analytic,
// converting each changed particle in place. planetBody is the planet's physics state.
export function setLiveCount(ring, nLive, planetBody, e1, e2, simDays) {
  ring.nLiveWanted = nLive;
  if (!planetBody) nLive = 0;
  let changed = false;
  for (let i = 0; i < ring.n; i++) {
    const m = ring.mode[i];
    if (m === 2) continue;
    const want = ring.rank[i] < nLive;
    if (want && m === 0) {
      analyticRel(ring, i, simDays, e1, e2, tmp);
      const r = ring.r[i], sp = r * ring.rate[i];
      const tx = -Math.sin(tmp.ph), ty = Math.cos(tmp.ph); // d(position)/d(phi) in the (e1,e2) basis
      ring.x[i] = planetBody.x + tmp.x; ring.y[i] = planetBody.y + tmp.y; ring.z[i] = planetBody.z + tmp.z;
      ring.vx[i] = planetBody.vx + sp * (tx * e1.x + ty * e2.x);
      ring.vy[i] = planetBody.vy + sp * (tx * e1.y + ty * e2.y);
      ring.vz[i] = planetBody.vz + sp * (tx * e1.z + ty * e2.z);
      ring.mode[i] = 1; changed = true;
    } else if (!want && m === 1) {
      const rx = ring.x[i] - planetBody.x, ry = ring.y[i] - planetBody.y, rz = ring.z[i] - planetBody.z;
      const u = rx * e1.x + ry * e1.y + rz * e1.z, v = rx * e2.x + ry * e2.y + rz * e2.z;
      const r = Math.hypot(u, v);
      if (r > 0) {
        ring.r[i] = r; ring.phi[i] = Math.atan2(v, u); ring.tref[i] = simDays;
        ring.rate[i] = Math.sqrt(ring.GMp / (r * r * r));
      }
      ring.mode[i] = 0; changed = true;
    }
  }
  if (changed || ring.liveIdx.length === 0) {
    const idx = [];
    for (let i = 0; i < ring.n; i++) if (ring.mode[i] === 1) idx.push(i);
    ring.liveIdx = Int32Array.from(idx); ring.liveCount = idx.length;
  }
}

// Advance the live particles by one step of dt days (either sign), velocity-Verlet, given the
// massive bodies' states at the start (x0..) and end (x1..) of the same step.
// src: { n, x0,y0,z0, x1,y1,z1 (Float64Array), gm (GM of each, already x gravity multiplier), rad }
export function stepLive(ring, src, dt) {
  const idx = ring.liveIdx, L = idx.length;
  if (!L) return;
  const n = src.n, h2 = 0.5 * dt * dt, hd = 0.5 * dt;
  let died = false;
  for (let q = 0; q < L; q++) {
    const i = idx[q];
    let x = ring.x[i], y = ring.y[i], z = ring.z[i];
    // acceleration at the start
    let r2 = x * x + y * y + z * z, k = -GM_SUN / (r2 * Math.sqrt(r2));
    let ax0 = k * x, ay0 = k * y, az0 = k * z;
    for (let j = 0; j < n; j++) {
      const dx = src.x0[j] - x, dy = src.y0[j] - y, dz = src.z0[j] - z;
      const d2 = dx * dx + dy * dy + dz * dz + 1e-30;
      const f = src.gm[j] / (d2 * Math.sqrt(d2));
      ax0 += f * dx; ay0 += f * dy; az0 += f * dz;
    }
    x += ring.vx[i] * dt + ax0 * h2; y += ring.vy[i] * dt + ay0 * h2; z += ring.vz[i] * dt + az0 * h2;
    // acceleration at the end
    r2 = x * x + y * y + z * z; k = -GM_SUN / (r2 * Math.sqrt(r2));
    let ax1 = k * x, ay1 = k * y, az1 = k * z;
    let hit = false;
    for (let j = 0; j < n; j++) {
      const dx = src.x1[j] - x, dy = src.y1[j] - y, dz = src.z1[j] - z;
      const d2 = dx * dx + dy * dy + dz * dz + 1e-30;
      if (d2 <= src.rad[j] * src.rad[j]) hit = true;
      const f = src.gm[j] / (d2 * Math.sqrt(d2));
      ax1 += f * dx; ay1 += f * dy; az1 += f * dz;
    }
    ring.x[i] = x; ring.y[i] = y; ring.z[i] = z;
    ring.vx[i] += (ax0 + ax1) * hd; ring.vy[i] += (ay0 + ay1) * hd; ring.vz[i] += (az0 + az1) * hd;
    if (hit) { ring.mode[i] = 2; died = true; }
  }
  if (died) {
    const idx2 = [];
    for (let q = 0; q < L; q++) if (ring.mode[idx[q]] === 1) idx2.push(idx[q]);
    ring.liveIdx = Int32Array.from(idx2); ring.liveCount = idx2.length;
  }
}

// Write planet-relative positions (scene units = AU * localK) of every visible particle into
// `out` (Float32Array, 3 per particle). Absorbed particles are parked far away and hidden by the
// caller's draw range / far position.
export function writePositions(ring, out, simDays, planetBody, e1, e2, localK) {
  for (let i = 0; i < ring.n; i++) {
    const m = ring.mode[i];
    if (m === 1 && planetBody) {
      out[i * 3] = (ring.x[i] - planetBody.x) * localK;
      out[i * 3 + 1] = (ring.y[i] - planetBody.y) * localK;
      out[i * 3 + 2] = (ring.z[i] - planetBody.z) * localK;
    } else if (m === 2) {
      out[i * 3] = out[i * 3 + 1] = out[i * 3 + 2] = 1e9;
    } else {
      analyticRel(ring, i, simDays, e1, e2, tmp);
      out[i * 3] = tmp.x * localK; out[i * 3 + 1] = tmp.y * localK; out[i * 3 + 2] = tmp.z * localK;
    }
  }
}

// How many live particles the measured cost allows. costPerParticleStepMs: smoothed ms per
// (particle x substep); stepsPerFrame: smoothed substeps per frame; budgetMs: frame time we may
// spend on the live ring. Returns 0 below minLive (not worth it: go fully analytic).
export function liveBudget(costPerParticleStepMs, stepsPerFrame, budgetMs, maxLive, minLive = 40) {
  const s = Math.max(1, stepsPerFrame);
  const n = budgetMs / (Math.max(1e-9, costPerParticleStepMs) * s);
  const v = Math.min(maxLive, Math.floor(n));
  return v < minLive ? 0 : v;
}
