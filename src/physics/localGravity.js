/* ============================================================================
   LOCAL GRAVITY ENGINE — real N-body physics scoped to ONE planet's family.

   Built for the planet pages (SystemScene.jsx), which deliberately show only
   the Sun (for sky reference) + one planet + its moons + anything injected,
   nothing else in the solar system — so this needs its own small sim rather
   than reusing the main Explorer's ~50-body one (ThreeScene.jsx).

   Physics, not a simplification of it: everything here runs in the SAME real
   heliocentric frame the main Explorer's N-body mode uses — AU, days, solar
   masses, Sun fixed at the origin, Newtonian gravity, velocity-Verlet
   integration (energy-conserving, won't visibly spiral over a session). A
   planet page just seeds this engine with a small subset of real bodies
   (the one planet + its moons + whatever's injected) instead of all 8
   planets + comets + dwarfs. Because that subset is tiny (usually well under
   10 bodies vs. the main sim's ~50+), the O(n^2) pairwise force calculation
   this uses is cheap even every frame — "lesser load" comes from simulating
   fewer bodies, not from a cheaper (less accurate) method.

   This file is intentionally self-contained (no dependency on ThreeScene.jsx
   internals) so it can be read start to finish on its own.
============================================================================ */
import { GM_SUN, orbitalRotationMatrix, orbitalPosition } from "../data/planets.js";

// ---- Kepler's equation: mean anomaly -> true anomaly + radius ----
// Identical bisection-guarded Newton solver used throughout this app (e.g.
// ThreeScene.jsx's own keplerPosition) — duplicated here rather than
// imported so this module has no dependency on ThreeScene.jsx's internals.
export function keplerPosition(meanAnomalyRad, e, a) {
  const M = ((meanAnomalyRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let lo = M - e, hi = M + e, E = M;
  for (let i = 0; i < 30; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    if (f > 0) hi = E; else lo = E;
    const newtonStep = E - f / fp;
    E = (newtonStep > lo && newtonStep < hi) ? newtonStep : 0.5 * (lo + hi);
  }
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const r = a * (1 - e * Math.cos(E));
  return { nu, r };
}

// data/planets.js's own orbitalVelocity hardcodes GM_SUN, which is only
// correct for something orbiting the SUN. A moon orbits its PLANET, so this
// is the same perifocal-velocity formula generalized to take whatever GM
// actually applies (GM_SUN for a planet, GM_SUN*parentMassSolar for a moon).
export function keplerVelocity(nu, e, GM, h, Q) {
  const f = GM / h;
  const vxp = -f * Math.sin(nu), vyp = f * (e + Math.cos(nu));
  return { x: vxp * Q.Q11 + vyp * Q.Q12, y: vxp * Q.Q31 + vyp * Q.Q32, z: -(vxp * Q.Q21 + vyp * Q.Q22) };
}

// Full real position+velocity state from a set of orbital elements, around
// whichever body GM belongs to. Used for both the focused planet (GM_SUN)
// and its moons (GM_SUN * planet's massSolar) — see seedLocalSystem below.
export function stateFromElements({ aAU, e, incl, node, argPeri, meanAnomalyDeg, GM }) {
  const { nu, r } = keplerPosition((meanAnomalyDeg * Math.PI) / 180, e, aAU);
  const Q = orbitalRotationMatrix(node, incl, argPeri);
  const pos = orbitalPosition(nu, r, Q);
  const semiLatus = aAU * (1 - e * e);
  const h = Math.sqrt(GM * semiLatus);
  const vel = keplerVelocity(nu, e, GM, h, Q);
  return { pos, vel };
}

// ---- N-body accelerations: Sun's pull (fixed at the origin) on every body,
// plus mutual pairwise gravity between all bodies in the list. Identical
// formulation to the main Explorer's engine, which is what makes this a
// genuine scoped-down version of the same physics rather than a different,
// simplified one. massMultiplier lets mutual (non-Sun) pulls be exaggerated,
// same reasoning as the main Explorer's gravity-strength slider: real
// moon-on-moon perturbation is genuine but too subtle to see in a short
// session at 1x.
export function accelerations(bodies, massMultiplier = 1) {
  const n = bodies.length;
  const acc = new Array(n);
  for (let i = 0; i < n; i++) {
    const b = bodies[i];
    const r2 = b.x * b.x + b.y * b.y + b.z * b.z;
    const k = -GM_SUN / (r2 * Math.sqrt(r2));
    acc[i] = { ax: k * b.x, ay: k * b.y, az: k * b.z };
  }
  // Every body with real mass pulls on EVERY other body, each by its own real
  // GM. Bodies with mass 0 (minor moons with no measured mass, whose pull on
  // anything is ~1e-9 of the big bodies' anyway) are "test particles": they
  // feel all those pulls but pull on nothing, so they are skipped as SOURCES.
  // Cost is (all bodies) x (massive bodies) instead of (all bodies)^2 — e.g.
  // Saturn's 294 bodies with ~20 massive ones: ~6k pair terms, not ~43k.
  for (let j = 0; j < n; j++) {
    const src = bodies[j];
    if (!(src.mass > 0)) continue;
    const gmJ = GM_SUN * src.mass * massMultiplier;
    for (let i = 0; i < n; i++) {
      if (i === j) continue;
      const b = bodies[i];
      const dx = src.x - b.x, dy = src.y - b.y, dz = src.z - b.z;
      const r2 = dx * dx + dy * dy + dz * dz;
      const f = gmJ / (r2 * Math.sqrt(r2));
      acc[i].ax += f * dx; acc[i].ay += f * dy; acc[i].az += f * dz;
    }
  }
  return acc;
}

// Velocity-Verlet step (conserves energy far better than naive Euler).
export function step(bodies, dtDays, massMultiplier = 1) {
  const acc0 = accelerations(bodies, massMultiplier);
  bodies.forEach((b, i) => {
    b.x += b.vx * dtDays + 0.5 * acc0[i].ax * dtDays * dtDays;
    b.y += b.vy * dtDays + 0.5 * acc0[i].ay * dtDays * dtDays;
    b.z += b.vz * dtDays + 0.5 * acc0[i].az * dtDays * dtDays;
  });
  const acc1 = accelerations(bodies, massMultiplier);
  bodies.forEach((b, i) => {
    b.vx += 0.5 * (acc0[i].ax + acc1[i].ax) * dtDays;
    b.vy += 0.5 * (acc0[i].ay + acc1[i].ay) * dtDays;
    b.vz += 0.5 * (acc0[i].az + acc1[i].az) * dtDays;
  });
}

// Smallest surface-to-surface gap between any pair, in AU (negative =
// overlapping) — used to shrink the step size as two bodies close in, same
// idea as the main Explorer's adaptive substep.
export function minPairwiseGap(bodies) {
  let gap = Infinity;
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y, dz = bodies[j].z - bodies[i].z;
      const d = Math.hypot(dx, dy, dz) - (bodies[i].radius + bodies[j].radius);
      if (d < gap) gap = d;
    }
  }
  return gap;
}

// Fastest current orbital angular rate (rad/day) across all bodies — needed
// because a tight, fast moon (short period) can sweep a large angle in one
// step even when it's nowhere near another body, which minPairwiseGap alone
// wouldn't catch. |r x v| / r^2 is the position vector's instantaneous
// angular rate (exact for a circular orbit, a good approximation generally).
export function maxAngularRate(bodies) {
  let maxRate = 0;
  bodies.forEach((b) => {
    const r2 = b.x * b.x + b.y * b.y + b.z * b.z;
    if (r2 < 1e-18) return;
    const hx = b.y * b.vz - b.z * b.vy, hy = b.z * b.vx - b.x * b.vz, hz = b.x * b.vy - b.y * b.vx;
    const h = Math.sqrt(hx * hx + hy * hy + hz * hz);
    const rate = h / r2;
    if (rate > maxRate) maxRate = rate;
  });
  return maxRate;
}

export function findCollidingPair(bodies) {
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      if (!(bodies[i].mass > 0) && !(bodies[j].mass > 0)) continue; // two test particles never merge
      const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y, dz = bodies[j].z - bodies[i].z;
      const rr = bodies[i].radius + bodies[j].radius;
      if (dx * dx + dy * dy + dz * dz <= rr * rr) return [i, j];
    }
  }
  return null;
}

// Perfectly inelastic, momentum- and mass-conserving merge (volume-
// conserving combined radius, same-density assumption) — mutates `bodies`
// in place (removes the absorbed one) and returns what happened so the
// caller can update visuals/show a toast. Pure data: no mesh/scene
// references here, unlike the main Explorer's mergeBodies which also drives
// Three.js visuals directly.
export function mergeBodies(bodies, i, j) {
  const a = bodies[i], b = bodies[j];
  const totalMass = a.mass + b.mass;
  const survivor = a.mass >= b.mass ? a : b;
  const absorbed = a.mass >= b.mass ? b : a;
  const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz);
  survivor.x = (a.x * a.mass + b.x * b.mass) / totalMass;
  survivor.y = (a.y * a.mass + b.y * b.mass) / totalMass;
  survivor.z = (a.z * a.mass + b.z * b.mass) / totalMass;
  survivor.vx = (a.vx * a.mass + b.vx * b.mass) / totalMass;
  survivor.vy = (a.vy * a.mass + b.vy * b.mass) / totalMass;
  survivor.vz = (a.vz * a.mass + b.vz * b.mass) / totalMass;
  survivor.mass = totalMass;
  survivor.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
  bodies.splice(bodies.indexOf(absorbed), 1);
  return { survivor, absorbed, relSpeed };
}

// Merges everything currently overlapping (a while-loop since one merge can,
// rarely, leave the result overlapping a third body in a tight pileup).
// No Sun-collision check here, unlike the main Explorer: at planet-page
// scale (a planet's own moon system, a tiny fraction of an AU across) a body
// actually falling all the way into the Sun isn't a realistic event within
// a normal viewing session, so it's left out rather than built and unused.
export function resolveCollisions(bodies, onMerge) {
  let pair;
  while ((pair = findCollidingPair(bodies))) {
    const result = mergeBodies(bodies, pair[0], pair[1]);
    if (onMerge) onMerge(result);
  }
}
