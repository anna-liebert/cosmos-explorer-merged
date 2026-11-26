import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { makePlanetTexture, makeSunTexture, makeGlowTexture, makeStarTexture } from "./textures.js";
import { GM_SUN, J2000_MS, SUN_RADIUS_AU, MOONS, isMajorMoon, impactEnergyMegatons, poleOf, rotateByPole, updatePolesForDate, spinAxisOf, orbitalRotationMatrix, orbitalPosition } from "../data/planets.js";
import { stateFromElements, keplerPosition, step as physicsStep, maxAngularRate, resolveCollisions } from "../physics/localGravity.js";
import { getSandboxPreset } from "../physics/sandboxPresets.js";
import {
  makeRing, setLiveCount as ringSetLive, stepLive as ringStepLive, writePositions as ringWrite,
  resetAllAnalytic as ringResetAnalytic, liveBudget as ringLiveBudget,
} from "../physics/ringParticles.js";

// Planets whose rings are drawn as thousands of orbiting particles (see physics/ringParticles.js)
// instead of flat bands. Others keep the flat bands.
const PARTICLE_RING_PLANETS = new Set(["uranus", "neptune", "jupiter", "saturn"]);
const RING_BUDGET_MS = 5;        // frame time the LIVE ring particles may use
const RING_START_LIVE = 1500;    // live count right after (re)seeding, before the cost is measured

/* ============================================================================
   SystemScene
   A small, self-contained Three.js scene for the per-planet "system" sub-page:
   just the one planet (or dwarf planet) plus its moons, orbiting in place —
   deliberately NOT the full N-body/heliocentric ThreeScene.jsx. Moon dist/r
   values already come from data/planets.js sized exactly for this zoomed-in
   view (see the comment above MOONS there), so they're reused as-is.

   Moon orbit speed here is a stylized Keplerian-ish visual (closer = faster),
   not tied to the real periodDays or to the main explorer's simulated clock —
   this page is about seeing the system clearly, not timekeeping.
============================================================================ */
export default function SystemScene({
  planet, moons, selectedKey, onSelect, belt,
  realGravity, gravityStrength, physicsResetTick, onCollision,
  sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire,
  paused, timeRate, realSize, initialDateMs, onDateChange, jumpToMs, jumpTick, showStars = true, onRingStatus,
}) {
  const mountRef = useRef(null);
  const stateRef = useRef({
    selectedKey, onSelect, realGravity, gravityStrength, onCollision,
    sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire,
    paused, timeRate, realSize, initialDateMs, onDateChange, showStars, onRingStatus,
  });
  const jumpRef = useRef(null);
  const isFirstJump = useRef(true);
  const moonsSig = (moons || []).map((m) => m.key).join(",");
  const isFirstPhysicsReset = useRef(true);

  useEffect(() => {
    stateRef.current.selectedKey = selectedKey;
    stateRef.current.onSelect = onSelect;
    stateRef.current.realGravity = realGravity;
    stateRef.current.gravityStrength = gravityStrength;
    stateRef.current.onCollision = onCollision;
    stateRef.current.sandboxMode = sandboxMode;
    stateRef.current.sandboxSpeedAU = sandboxSpeedAU;
    stateRef.current.sandboxSize = sandboxSize;
    stateRef.current.onSandboxFire = onSandboxFire;
    stateRef.current.paused = paused;
    stateRef.current.timeRate = timeRate;
    stateRef.current.realSize = realSize;
    stateRef.current.showStars = showStars;
    if (stateRef.current.applyStars) stateRef.current.applyStars();
    stateRef.current.onDateChange = onDateChange;
    stateRef.current.onRingStatus = onRingStatus;
    stateRef.current.initialDateMs = initialDateMs; // read when the scene (re)builds, so time survives "Show all"
  }, [selectedKey, onSelect, realGravity, gravityStrength, onCollision, sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire, paused, timeRate, realSize, onDateChange, initialDateMs, showStars, onRingStatus]);

  // "jump to date" / "Now" from the page's time bar
  useEffect(() => {
    if (isFirstJump.current) { isFirstJump.current = false; return; }
    if (jumpRef.current && jumpToMs != null) jumpRef.current(jumpToMs);
  }, [jumpTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Restart Simulation" (GravityPopover) needs to re-seed the live physics
  // mid-session without tearing down and rebuilding the whole Three.js scene
  // (that would also happen on every planet.key/belt change already handled
  // below) — same pattern as ThreeScene.jsx's physicsResetTick handling:
  // the scene-building effect assigns its own seed function onto this ref
  // each time it (re)runs, and this separate effect just calls whatever's
  // currently there when the tick changes.
  const physicsResetFnRef = useRef(null);
  useEffect(() => {
    if (isFirstPhysicsReset.current) { isFirstPhysicsReset.current = false; return; }
    if (physicsResetFnRef.current) physicsResetFnRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [physicsResetTick]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    
    // Belt pages don't need a detailed planet scene
    if (belt && !planet) {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / mount.clientHeight, 0.05, 500);
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      mount.appendChild(renderer.domElement);

      scene.add(new THREE.AmbientLight(0x445070, 0.85));
      // The Sun is the only body here and sits at the origin, so light comes
      // from the origin (was a fixed off-axis lamp unrelated to the Sun).
      const keyLight = new THREE.PointLight(0xfff2d8, 2.6, 0, 0);
      keyLight.position.set(0, 0, 0);
      scene.add(keyLight);

      // Starfield
      const starTex = makeStarTexture();
      function makeStarLayer(count, rMin, rMax, size, opacity) {
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          const r = rMin + Math.random() * (rMax - rMin);
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
          positions[i * 3 + 1] = r * Math.cos(phi);
          positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
          size, map: starTex, transparent: true, depthWrite: false, sizeAttenuation: true, opacity, color: 0xffffff,
        });
        return new THREE.Points(geo, mat);
      }
      const beltStars = new THREE.Group();
      beltStars.add(makeStarLayer(2600, 60, 160, 1.1, 0.7));
      beltStars.add(makeStarLayer(180, 60, 150, 2.6, 0.9));
      scene.add(beltStars);
      stateRef.current.applyStars = () => { beltStars.visible = stateRef.current.showStars !== false; };
      stateRef.current.applyStars();

      // Just add the Sun as reference
      const sunGeo = new THREE.SphereGeometry(0.8, 32, 32);
      const sunMat = new THREE.MeshBasicMaterial({ map: makeSunTexture() });
      const sunMesh = new THREE.Mesh(sunGeo, sunMat);
      scene.add(sunMesh);
      
      camera.position.set(0, 8, 12);
      camera.lookAt(0, 0, 0);

      function animate() {
        requestAnimationFrame(animate);
        renderer.render(scene, camera);
      }
      const raf = requestAnimationFrame(animate);
      
      return () => {
        cancelAnimationFrame(raf);
        mount.removeChild(renderer.domElement);
        renderer.dispose();
      };
    }

    if (!planet) return;

    /* ==========================================================================
       ONE MODEL FOR BOTH MODES
       Every moon is placed from its real orbital elements (same ones the
       physics engine is seeded with): same plane, same direction of motion,
       same size (orbitAU * localK scene units). Normal mode evaluates that
       Kepler orbit analytically at the simulated date; Real Gravity mode
       integrates the same bodies from the same starting state. The orbit ring
       is that same ellipse, so a moon sits on its ring in both modes.

       All moons live in an UNTILTED group (ecliptic frame, like the physics);
       only the planet and its rings sit in the tilted systemGroup. The Sun is
       placed in its true direction and the key light comes from it, so the
       lit face of every body points at the Sun.
    ========================================================================== */
    const scene = new THREE.Scene();
    const LREF_UNITS = 12; // scene units spanned by the major-moon system
    // A moon's orbital distance: the catalogued one when present, otherwise
    // derived from its period by Kepler's third law around THIS planet (a^3 =
    // GM (P/2pi)^2) — about 70% of Saturn's moons only have a period on file.
    const GM_PLANET = GM_SUN * (planet.massSolar || 0);
    function moonA(md) {
      if (md.orbitAU) return md.orbitAU;
      if (md.periodDays && GM_PLANET > 0) return Math.cbrt(GM_PLANET * Math.pow(md.periodDays / (2 * Math.PI), 2));
      return 0;
    }
    // Period used to advance a moon along its orbit. The catalogue periods of the tight inner
    // moons are rounded (Naiad 0.294 d vs 0.29440 true), and that 0.1% grows to half an orbit
    // in ~20 days, so normal mode would drift away from gravity mode (which runs on a and GM).
    // When the Kepler period from a and GM agrees with the catalogue to 1%, use it; otherwise
    // (approximate a, strong J2) keep the catalogue value. Sign is dropped: direction comes
    // from the inclination (>90 deg for retrograde), the negative sign in the data is a label.
    function moonPeriodDays(md) {
      const P = Math.abs(md.periodDays);
      const a = md.orbitAU || 0;
      if (a > 0 && GM_PLANET > 0) {
        const K = 2 * Math.PI * Math.sqrt((a * a * a) / (GM_PLANET + GM_SUN * (md.massSolar || 0)));
        if (Math.abs(K - P) / K < 0.01) return K;
      }
      return P;
    }
    const shownMoons = moons.filter((md) => moonA(md) > 0 && md.periodDays);
    const allForScale = (MOONS[planet.key] || moons).filter((md) => moonA(md) > 0);
    const scaleSet = allForScale.filter(isMajorMoon).length ? allForScale.filter(isMajorMoon) : allForScale;
    const refAU = scaleSet.reduce((m, md) => Math.max(m, moonA(md) * (1 + (md.ecc || 0))), 0);
    const hasMoons = refAU > 0;
    const localK = hasMoons ? LREF_UNITS / refAU : (planet.radiusAU ? 1 / planet.radiusAU : 40);
    const realPlanetR = planet.key === "sun" ? (planet.r || 1) : planet.radiusAU ? planet.radiusAU * localK : (planet.r || 1);
    // Enlarged planet size, capped so it never swallows the innermost moon (Neptune's Naiad is
    // only ~2x the planet's radius out, Triton's page scale would otherwise put it inside).
    const innerPerigeeAU = allForScale.reduce((m, md) => Math.min(m, moonA(md) * (1 - (md.ecc || 0))), Infinity);
    const EXAG_PLANET_R_RAW = hasMoons ? Math.max(realPlanetR, Math.min(LREF_UNITS * 0.06, innerPerigeeAU * localK * 0.7)) : realPlanetR;
    // Particle rings are drawn at their TRUE radii, so the enlarged planet must stay inside the
    // innermost ring edge (it already does for Uranus and Neptune; this guarantees it).
    const ringInnerUnits = PARTICLE_RING_PLANETS.has(planet.key) && planet.ring && planet.ring.bands
      ? Math.min(...planet.ring.bands.map((b) => b.innerRatio)) * realPlanetR : Infinity;
    const EXAG_PLANET_R = Math.max(realPlanetR, Math.min(EXAG_PLANET_R_RAW, ringInnerUnits * 0.97));
    const EXAG_MOON_R = LREF_UNITS * 0.012;

    // Hill sphere: the region where this planet's gravity wins over the Sun's —
    // the farthest anything can stay in orbit around it. Zoom reaches 2.4x it so
    // the whole sphere fits the view (fov 50 needs ~2.15x).
    const hillAU = planet.aAU && planet.massSolar ? planet.aAU * (1 - (planet.e || 0)) * Math.cbrt(planet.massSolar / 3) : 0;
    const hillUnits = hillAU * localK;
    const baseMaxR = Math.max(realPlanetR * 6, LREF_UNITS * 1.9 * 3);
    const camMaxR = Math.max(baseMaxR, hillUnits * 2.4);
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / mount.clientHeight, 0.01, camMaxR * 14);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x445070, 0.3));
    const keyLight = new THREE.PointLight(0xfff2d8, 2.8, 0, 0);
    keyLight.position.set(8, 6, 10);
    scene.add(keyLight);

    // ---- starfield backdrop: follows the camera (effectively at infinity),
    // fixed pixel-size dots so it looks the same at any zoom ----
    const starTex = makeStarTexture();
    const starGroup = new THREE.Group();
    function makeStarLayerPx(count, sizePx, opacity) {
      const R = camMaxR * 6;
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = R * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = R * Math.cos(phi);
        positions[i * 3 + 2] = R * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ size: sizePx, map: starTex, transparent: true, depthWrite: false, sizeAttenuation: false, opacity, color: 0xffffff });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      return pts;
    }
    starGroup.add(makeStarLayerPx(2600, 1.3, 0.7));
    starGroup.add(makeStarLayerPx(180, 2.8, 0.9));
    scene.add(starGroup);
    stateRef.current.applyStars = () => { starGroup.visible = stateRef.current.showStars !== false; };
    stateRef.current.applyStars();

    // ---- planet (+ rings) in the tilted group ----
    updatePolesForDate(((stateRef.current.initialDateMs ?? Date.now()) - J2000_MS) / 86400000);
    const planetPole = poleOf(planet);
    const systemGroup = new THREE.Group();
    systemGroup.rotation.order = "YXZ";
    systemGroup.rotation.x = (planetPole.tiltDeg * Math.PI) / 180;
    systemGroup.rotation.y = (planetPole.azDeg * Math.PI) / 180;
    // worldGroup is shifted each frame so the scene origin is the SYSTEM BARYCENTRE
    // (planet + its massive moons). Inside it everything stays planet-relative.
    // For Pluto/Charon (barycentre outside Pluto) this is what makes the pair
    // visibly orbit each other; for most planets the shift is imperceptible.
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);
    worldGroup.add(systemGroup);
    systemGroup.updateMatrixWorld(true);
    // moons + orbit rings + injected bodies: ecliptic frame, NOT tilted
    const orbitGroup = new THREE.Group();
    worldGroup.add(orbitGroup);

    const isSunlike = planet.key === "sun";
    // unit sphere, scaled per frame (so Real size / Exaggerated can toggle live)
    const planetGeo = new THREE.SphereGeometry(1, 48, 48);
    const planetMat = isSunlike
      ? new THREE.MeshBasicMaterial({ map: makeSunTexture() })
      : new THREE.MeshStandardMaterial({ map: makePlanetTexture(planet.color, !!planet.bands), roughness: 0.95, metalness: 0.02 });
    const planetMesh = new THREE.Mesh(planetGeo, planetMat);
    planetMesh.userData.key = planet.key;
    systemGroup.add(planetMesh);
    const spinSign = spinAxisOf(planet).flipped ? -1 : 1; // Venus/Uranus/Pluto spin backwards

    const ringGroup = new THREE.Group();
    const useParticleRings = PARTICLE_RING_PLANETS.has(planet.key) && !!(planet.ring && planet.ring.bands) && planet.radiusAU > 0 && GM_PLANET > 0;
    if (planet.ring && !useParticleRings) {
      const bands = planet.ring.bands || [{ innerRatio: planet.ring.innerRatio, outerRatio: planet.ring.outerRatio, color: planet.ring.color, opacity: planet.ring.opacity }];
      bands.forEach((b) => {
        const rg = new THREE.RingGeometry(b.innerRatio, b.outerRatio, 64);
        const rm = new THREE.MeshBasicMaterial({ color: b.color, transparent: true, opacity: b.opacity, side: THREE.DoubleSide });
        const ring = new THREE.Mesh(rg, rm);
        ring.rotation.x = Math.PI / 2;
        ringGroup.add(ring);
      });
      // sibling of planetMesh (which spins) so the ring tilt never precesses
      systemGroup.add(ringGroup);
    }

    // ---- dynamic orbit lines (Real Gravity / Inject only) ----
    // In gravity mode the real path is perturbed, so the fixed Kepler ring goes
    // stale. Each simulated body instead gets the osculating ellipse of its
    // CURRENT state around whichever massive body it is bound to (the smallest
    // Hill sphere that contains it). Bound -> closed ellipse; unbound -> the
    // open hyperbola branch (clipped); outside the planet's Hill sphere -> hidden.
    const DYN_PTS = 97;
    function makeDynLine(color, opacity) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DYN_PTS * 3), 3));
      geo.setDrawRange(0, 0);
      const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity }));
      line.frustumCulled = false;
      line.visible = false;
      line.userData.att = null;
      orbitGroup.add(line);
      return line;
    }
    function placeDynLine(line) {
      const att = line.userData.att;
      if (!att || !planetBody) return;
      line.position.set((att.x - planetBody.x) * localK, (att.y - planetBody.y) * localK, (att.z - planetBody.z) * localK);
    }
    function updateDynLine(line, body, bodies) {
      let att = null;
      for (let k = 0; k < bodies.length; k++) {
        const j = bodies[k];
        if (j === body || !(j.mass > 0) || !(j.hill > 0)) continue;
        const dx = body.x - j.x, dy = body.y - j.y, dz = body.z - j.z;
        if (Math.sqrt(dx * dx + dy * dy + dz * dz) < j.hill && (!att || j.hill < att.hill)) att = j;
      }
      if (!att) { line.visible = false; line.userData.att = null; return; }
      const rx = body.x - att.x, ry = body.y - att.y, rz = body.z - att.z;
      const vx = body.vx - att.vx, vy = body.vy - att.vy, vz = body.vz - att.vz;
      const r = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const mu = GM_SUN * (att.mass + (body.mass || 0));
      const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
      const h = Math.sqrt(hx * hx + hy * hy + hz * hz);
      if (!(h > 1e-20) || !(r > 0)) { line.visible = false; return; }
      const p = (h * h) / mu;
      // eccentricity vector = (v x h)/mu - r/|r|
      let ex = (vy * hz - vz * hy) / mu - rx / r, ey = (vz * hx - vx * hz) / mu - ry / r, ez = (vx * hy - vy * hx) / mu - rz / r;
      const e = Math.sqrt(ex * ex + ey * ey + ez * ez);
      let Px, Py, Pz;
      if (e > 1e-6) { Px = ex / e; Py = ey / e; Pz = ez / e; } else { Px = rx / r; Py = ry / r; Pz = rz / r; }
      const Wx = hx / h, Wy = hy / h, Wz = hz / h;
      const Qx = Wy * Pz - Wz * Py, Qy = Wz * Px - Wx * Pz, Qz = Wx * Py - Wy * Px;
      let nuLim = Math.PI;
      const rmax = att.hill * 2;
      if (e >= 1 - 1e-9) {
        nuLim = Math.min(Math.acos(-1 / Math.max(e, 1 + 1e-9)) * 0.985, Math.acos(Math.max(-1, Math.min(1, (p / rmax - 1) / e))));
      } else if (p / (1 - e) > rmax) {
        nuLim = Math.acos(Math.max(-1, Math.min(1, (p / rmax - 1) / e))); // very eccentric: clip the far end
      }
      const arr = line.geometry.attributes.position.array;
      for (let i = 0; i < DYN_PTS; i++) {
        const nu = -nuLim + (2 * nuLim * i) / (DYN_PTS - 1);
        const rr = p / (1 + e * Math.cos(nu));
        const c = Math.cos(nu) * rr * localK, sn = Math.sin(nu) * rr * localK;
        arr[i * 3] = Px * c + Qx * sn; arr[i * 3 + 1] = Py * c + Qy * sn; arr[i * 3 + 2] = Pz * c + Qz * sn;
      }
      line.geometry.attributes.position.needsUpdate = true;
      line.geometry.setDrawRange(0, DYN_PTS);
      line.userData.att = att;
      placeDynLine(line);
      line.visible = true;
    }

    // ---- moons: elements, orbit rings, analytic position ----
    const moonUnitGeo = new THREE.SphereGeometry(1, 24, 24);
    const moonEntries = shownMoons.map((md) => {
      const equatorRelative = md.inclToEcliptic === undefined;
      const incl = equatorRelative ? (md.inclLocal ?? 0) : md.inclToEcliptic;
      const Q = orbitalRotationMatrix(md.node || 0, incl, md.argPeri || 0);
      const e = md.ecc || 0;
      const aMoon = moonA(md);
      const toFrame = (p) => (equatorRelative ? rotateByPole(p, planetPole.tiltDeg, planetPole.azDeg) : p);
      const mat = new THREE.MeshStandardMaterial({ map: makePlanetTexture(md.color, false), roughness: 0.95, metalness: 0.02 });
      const mesh = new THREE.Mesh(moonUnitGeo, mat);
      mesh.userData.key = md.key;
      orbitGroup.add(mesh);
      // the orbit ring IS the moon's real ellipse, in the same frame/scale
      const pts = [];
      const segs = 128;
      for (let i = 0; i <= segs; i++) {
        const nu = (i / segs) * Math.PI * 2;
        const r = (aMoon * (1 - e * e)) / (1 + e * Math.cos(nu));
        const p = toFrame(orbitalPosition(nu, r, Q));
        pts.push(new THREE.Vector3(p.x * localK, p.y * localK, p.z * localK));
      }
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x5a6688, transparent: true, opacity: 0.35 })
      );
      orbitGroup.add(ring);
      const dyn = makeDynLine(0x5a6688, 0.4);
      return { mesh, ring, dyn, data: md, Q, e, toFrame, a: aMoon, realR: md.radiusAU ? md.radiusAU * localK : EXAG_MOON_R };
    });
    // Enlarged mode draws every moon at a fixed cartoon radius (EXAG_MOON_R). On a ring planet that
    // swallows neighbours and the true-radius rings (Neptune: ~116,000 km, wider than its whole ring
    // zone), so there each moon is capped at 30% of the gap to its nearest neighbouring moon orbit or
    // to the enlarged planet. Well-separated moons (Triton, Titania, Oberon) keep the cartoon size.
    if (PARTICLE_RING_PLANETS.has(planet.key)) {
      const aU = moonEntries.map((en) => en.a * localK);
      moonEntries.forEach((en, i) => {
        if (!(aU[i] > 0)) return; // no usable orbit: keep the default cartoon size
        let gap = Math.max(1e-9, aU[i] * (1 - en.e) - EXAG_PLANET_R);
        for (let j = 0; j < moonEntries.length; j++) if (j !== i && aU[j] > 0) {
          const d = Math.abs(aU[j] - aU[i]);
          if (d > 0.01 * aU[i]) gap = Math.min(gap, d); // co-orbital partners (Telesto/Calypso with Tethys, Helene with Dione) share the orbit by design
        }
        en.exagR = Math.min(EXAG_MOON_R, 0.3 * gap);
      });
    }
    // A moon whose orbit lies outside a big companion (Pluto's small moons outside
    // Charon) circles the BARYCENTRE of planet + companion, not the planet: catalogue
    // elements are barycentric and the dynamics are G(M_planet + M_companion).
    // innerRef lists the massive moons inside it, only when they matter (>5% of the planet).
    const BARY_REF_FRACTION = 0.05;
    const moonOrder = [...moonEntries].sort((p, q) => p.a - q.a);
    moonEntries.forEach((en) => {
      const inner = moonOrder.filter((q) => q !== en && q.a < en.a && (q.data.massSolar || 0) > 0);
      const sum = inner.reduce((t, q) => t + q.data.massSolar, 0);
      en.innerRef = planet.massSolar && sum > BARY_REF_FRACTION * planet.massSolar ? inner : null;
    });
    const posAU = new Map(); // moon key -> planet-relative position (AU), refreshed each frame
    function refPointAU(en, out) {
      out.x = out.y = out.z = 0;
      if (!en.innerRef) return out;
      let mt = planet.massSolar;
      en.innerRef.forEach((q) => {
        const p = posAU.get(q.data.key); if (!p) return;
        const m = q.data.massSolar; mt += m;
        out.x += m * p.x; out.y += m * p.y; out.z += m * p.z;
      });
      out.x /= mt; out.y /= mt; out.z /= mt;
      return out;
    }
    function moonRelPosAU(en, days) {
      const md = en.data;
      const M = ((((md.meanAnomaly0 ?? 0) + (360 * days) / moonPeriodDays(md)) % 360) + 360) % 360;
      const { nu, r } = keplerPosition((M * Math.PI) / 180, en.e, en.a);
      return en.toFrame(orbitalPosition(nu, r, en.Q));
    }

    // ---- ring particles (Uranus, Neptune) ----
    // Drawn at TRUE radii (not scaled with the enlarged planet), in the same planet-relative frame
    // as the moons, so a ring sits where it really is relative to its shepherd moons. Each particle
    // is analytic (circular Kepler orbit) or live (test particle in the gravity engine); how many
    // are live follows the measured frame cost, see the animate loop.
    let ringSys = null;
    if (useParticleRings) {
      const ring = makeRing({ bands: planet.ring.bands.map((b) => ({ ...b, outerRatio: b.particleOuterRatio ?? b.outerRatio })), radiusAU: planet.radiusAU, GMp: GM_PLANET, seedKey: planet.key });
      const Q0 = orbitalRotationMatrix(0, 0, 0);
      const e1 = rotateByPole(orbitalPosition(0, 1, Q0), planetPole.tiltDeg, planetPole.azDeg);
      const e2 = rotateByPole(orbitalPosition(Math.PI / 2, 1, Q0), planetPole.tiltDeg, planetPole.azDeg);
      const posArr = new Float32Array(ring.n * 3);
      const rgeo = new THREE.BufferGeometry();
      rgeo.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
      rgeo.setAttribute("color", new THREE.BufferAttribute(ring.color, 3));
      const rmat = new THREE.PointsMaterial({ size: 1.8, map: starTex, vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: false, opacity: 0.95 });
      const rpts = new THREE.Points(rgeo, rmat);
      rpts.frustumCulled = false;
      orbitGroup.add(rpts);
      const CAP = 512;
      ringSys = {
        ring, e1, e2, posArr, rgeo,
        costPP: 3e-4,   // smoothed ms per (live particle x substep), refined from real timings
        stepsEMA: 2,    // smoothed substeps per frame
        statusTimer: 0,
        src: { n: 0, x0: new Float64Array(CAP), y0: new Float64Array(CAP), z0: new Float64Array(CAP), x1: new Float64Array(CAP), y1: new Float64Array(CAP), z1: new Float64Array(CAP), gm: new Float64Array(CAP), rad: new Float64Array(CAP) },
      };
    }
    function ringCollectSources(mult, after) {
      const s = ringSys.src;
      let k = 0;
      for (let i = 0; i < localBodies.length && k < s.gm.length; i++) {
        const b = localBodies[i];
        if (!(b.mass > 0)) continue;
        if (after) { s.x1[k] = b.x; s.y1[k] = b.y; s.z1[k] = b.z; }
        else { s.x0[k] = b.x; s.y0[k] = b.y; s.z0[k] = b.z; s.gm[k] = GM_SUN * b.mass * mult; s.rad[k] = b.radius || 0; }
        k++;
      }
      if (!after) s.n = k;
    }

    // planet's heliocentric position at a date (same formula the physics seeds
    // from) — gives the true Sun direction when gravity is off
    const planetQ = planet.aAU ? orbitalRotationMatrix(planet.node, planet.incl, planet.argPeri) : null;
    function planetHelioAU(days) {
      const M = ((((planet.l0 - planet.node - planet.argPeri + (360 * days) / planet.periodDays) % 360) + 360) % 360);
      const { nu, r } = keplerPosition((M * Math.PI) / 180, planet.e, planet.aAU);
      return orbitalPosition(nu, r, planetQ);
    }

    // Sun-like glow sprite for the Sun's own (moonless) page
    if (isSunlike) {
      const glowMat = new THREE.SpriteMaterial({ map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
      const glow = new THREE.Sprite(glowMat);
      glow.scale.set(8, 8, 1);
      planetMesh.add(glow);
    }

    // ---- camera orbit controls ----
    const controls = {
      theta: 0.6, phi: 1.15,
      radius: Math.min(camMaxR, Math.max(realPlanetR * 4.5, hasMoons ? LREF_UNITS * 1.9 : realPlanetR * 5)),
      minR: 0.05, maxR: camMaxR,
      target: new THREE.Vector3(0, 0, 0), // what the camera orbits: the selected body
      goalRadius: null,                   // set on selection change; wheel/pinch cancels it
      settle: 0,                          // seconds of smooth transition left
    };
    const OVERVIEW_RADIUS = controls.radius;
    let focusKey = null;

    /* REAL GRAVITY + INJECT — see src/physics/localGravity.js. EVERY shown moon
       is simulated: those with a measured mass pull on everything by their
       real GM; those without are massless test particles (feel all pulls,
       exert none). */
    // EVERY shown moon is simulated. Moons with a measured mass pull on everything
    // by their real GM; moons without one are massless test particles that still
    // feel every pull (see accelerations() in localGravity.js).
    const physicsMoons = shownMoons;
    const physicsMoonKeys = new Set(physicsMoons.map((md) => md.key));

    // ---- the Sun, at its true angular size and true direction ----
    const sunStageDist = camMaxR * 2;
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 24), new THREE.MeshBasicMaterial({ map: makeSunTexture() }));
    const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sunMesh.add(sunGlow);
    sunMesh.visible = false;
    scene.add(sunMesh);
    function updateSunVisual(planetHelioPos) {
      const auDist = Math.hypot(planetHelioPos.x, planetHelioPos.y, planetHelioPos.z);
      if (auDist < 1e-6) { sunMesh.visible = false; return; }
      const dx = -planetHelioPos.x / auDist, dy = -planetHelioPos.y / auDist, dz = -planetHelioPos.z / auDist;
      sunMesh.position.set(dx * sunStageDist, dy * sunStageDist, dz * sunStageDist);
      keyLight.position.copy(sunMesh.position);
      const apparentAngle = 2 * Math.atan(SUN_RADIUS_AU / auDist);
      const visualRadius = Math.max(0.01, sunStageDist * Math.tan(apparentAngle / 2));
      sunMesh.scale.setScalar(visualRadius);
      sunGlow.scale.set(9, 9, 1);
      sunMesh.visible = true;
    }

    // ---- simulated clock ----
    let simDays = ((stateRef.current.initialDateMs ?? Date.now()) - J2000_MS) / 86400000;

    // ---- live physics state ----
    const localBodies = [];
    let planetBody = null;
    let planetMergeScale = 1;
    const customEntries = [];
    function removeDyn(l) { if (!l) return; orbitGroup.remove(l); l.geometry.dispose(); l.material.dispose(); }
    function clearCustomBodies() {
      customEntries.forEach((c) => { orbitGroup.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh.material.dispose(); removeDyn(c.dyn); });
      customEntries.length = 0;
    }
    function seedLocalSystem() {
      clearCustomBodies();
      localBodies.length = 0;
      planetMergeScale = 1;
      moonEntries.forEach((m) => { m.mesh.visible = true; });
      if (!planet.aAU) return;
      const { pos: pPos, vel: pVel } = stateFromElements({
        aAU: planet.aAU, e: planet.e, incl: planet.incl, node: planet.node, argPeri: planet.argPeri,
        meanAnomalyDeg: (((planet.l0 - planet.node - planet.argPeri + (360 * simDays) / planet.periodDays) % 360) + 360) % 360,
        GM: GM_SUN,
      });
      // Moons are seeded planet-relative (Kepler, G(M_ref + m)), outer moons around the
      // barycentre of planet + big inner companions where that applies, then the whole
      // massive system is shifted so ITS barycentre sits on the planet's heliocentric
      // Kepler track and carries that velocity (the catalogue planet state is the system's).
      const M0 = planet.massSolar || 0;
      const seeded = [];
      const placed = new Map();
      [...physicsMoons].sort((p, q) => moonA(p) - moonA(q)).forEach((md) => {
        const en = moonEntries.find((m) => m.data.key === md.key);
        let ref = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, Mref = M0;
        if (en && en.innerRef) {
          let mt = M0, cx = 0, cy = 0, cz = 0, cvx = 0, cvy = 0, cvz = 0;
          en.innerRef.forEach((q) => {
            const st = placed.get(q.data.key); if (!st) return;
            const m = q.data.massSolar; mt += m;
            cx += m * st.x; cy += m * st.y; cz += m * st.z; cvx += m * st.vx; cvy += m * st.vy; cvz += m * st.vz;
          });
          Mref = mt; ref = { x: cx / mt, y: cy / mt, z: cz / mt, vx: cvx / mt, vy: cvy / mt, vz: cvz / mt };
        }
        const meanAnomalyDeg = ((((md.meanAnomaly0 ?? 0) + (360 * simDays) / moonPeriodDays(md)) % 360) + 360) % 360;
        const incl = md.inclToEcliptic !== undefined ? md.inclToEcliptic : (md.inclLocal ?? 0);
        const { pos: rPosRaw, vel: rVelRaw } = stateFromElements({
          aAU: moonA(md), e: md.ecc || 0, incl, node: md.node || 0, argPeri: md.argPeri || 0, meanAnomalyDeg,
          GM: GM_SUN * (Mref + (md.massSolar || 0)),
        });
        const equatorRelative = md.inclToEcliptic === undefined;
        const rPos = equatorRelative ? rotateByPole(rPosRaw, planetPole.tiltDeg, planetPole.azDeg) : rPosRaw;
        const rVel = equatorRelative ? rotateByPole(rVelRaw, planetPole.tiltDeg, planetPole.azDeg) : rVelRaw;
        const st = { md, x: ref.x + rPos.x, y: ref.y + rPos.y, z: ref.z + rPos.z, vx: ref.vx + rVel.x, vy: ref.vy + rVel.y, vz: ref.vz + rVel.z };
        placed.set(md.key, st); seeded.push(st);
      });
      let mt = M0, ox = 0, oy = 0, oz = 0, ovx = 0, ovy = 0, ovz = 0;
      seeded.forEach((q) => {
        const m = q.md.massSolar || 0; if (!(m > 0)) return;
        mt += m; ox += m * q.x; oy += m * q.y; oz += m * q.z; ovx += m * q.vx; ovy += m * q.vy; ovz += m * q.vz;
      });
      ox /= mt; oy /= mt; oz /= mt; ovx /= mt; ovy /= mt; ovz /= mt;
      planetBody = {
        x: pPos.x - ox, y: pPos.y - oy, z: pPos.z - oz, vx: pVel.x - ovx, vy: pVel.y - ovy, vz: pVel.z - ovz,
        mass: planet.massSolar, radius: planet.radiusAU, key: planet.key, isPlanet: true, hill: hillAU,
      };
      localBodies.push(planetBody);
      seeded.forEach((q) => {
        const md = q.md;
        localBodies.push({
          x: pPos.x + q.x - ox, y: pPos.y + q.y - oy, z: pPos.z + q.z - oz,
          vx: pVel.x + q.vx - ovx, vy: pVel.y + q.vy - ovy, vz: pVel.z + q.vz - ovz,
          mass: md.massSolar || 0, radius: md.radiusAU || 1e-8, key: md.key, isMoon: true,
          hill: md.massSolar && planet.massSolar ? moonA(md) * Math.cbrt(md.massSolar / (3 * planet.massSolar)) : 0,
        });
        const en = moonEntries.find((m) => m.data.key === md.key);
        if (en) en.body = localBodies[localBodies.length - 1];
      });
      // ring particles: everything back to analytic (absorbed ones return), then the first batch
      // goes live from the freshly seeded planet; the count is then tuned to the measured cost
      if (ringSys) {
        ringResetAnalytic(ringSys.ring);
        ringSetLive(ringSys.ring, Math.min(ringSys.ring.n, RING_START_LIVE), planetBody, ringSys.e1, ringSys.e2, simDays);
      }
    }
    physicsResetFnRef.current = seedLocalSystem;
    jumpRef.current = (ms) => {
      simDays = (ms - J2000_MS) / 86400000;
      if (stateRef.current.realGravity && planet.aAU) seedLocalSystem();
    };
    let wasGravityOn = false;

    // ---- inject-a-body: click/drag on the ecliptic plane, release to fire ----
    const eclipticPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const aimRaycaster = new THREE.Raycaster();
    const aimMouseVec = new THREE.Vector2();
    let aimState = null;
    const aimLineGeo = new THREE.BufferGeometry();
    const aimLinePositions = new Float32Array(2 * 3);
    aimLineGeo.setAttribute("position", new THREE.BufferAttribute(aimLinePositions, 3));
    const aimLine = new THREE.Line(aimLineGeo, new THREE.LineBasicMaterial({ color: 0xff6a48, transparent: true, opacity: 0.85 }));
    aimLine.visible = false;
    aimLine.frustumCulled = false;
    scene.add(aimLine);
    function updateAimLineGeometry() {
      if (!aimState) return;
      aimLinePositions[0] = aimState.start.x; aimLinePositions[1] = aimState.start.y; aimLinePositions[2] = aimState.start.z;
      aimLinePositions[3] = aimState.current.x; aimLinePositions[4] = aimState.current.y; aimLinePositions[5] = aimState.current.z;
      aimLineGeo.attributes.position.needsUpdate = true;
    }
    function raycastEcliptic(clientX, clientY, out) {
      const rect = renderer.domElement.getBoundingClientRect();
      aimMouseVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      aimMouseVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      aimRaycaster.setFromCamera(aimMouseVec, camera);
      eclipticPlane.constant = -controls.target.y; // aim in the plane through the focused body
      return aimRaycaster.ray.intersectPlane(eclipticPlane, out);
    }
    const SANDBOX_MIN_AIM_SCENE = LREF_UNITS * 0.01; // ignore an accidental click with no real drag
    function finalizeAim() {
      if (!aimState || !stateRef.current.realGravity || !planetBody) return;
      const dirScene = aimState.current.clone().sub(aimState.start);
      if (dirScene.length() < SANDBOX_MIN_AIM_SCENE) return;
      const startAU = { x: (aimState.start.x - worldGroup.position.x) / localK, y: (aimState.start.y - worldGroup.position.y) / localK, z: (aimState.start.z - worldGroup.position.z) / localK };
      dirScene.normalize();
      const speedAU = stateRef.current.sandboxSpeedAU;
      // Reference body: the smallest Hill sphere containing the launch point (a
      // moon's, if you start inside one), else the planet. Launch speed is
      // relative to it, so a slow launch next to Luna curves round Luna.
      const sx = planetBody.x + startAU.x, sy = planetBody.y + startAU.y, sz = planetBody.z + startAU.z;
      let ref = planetBody;
      let best = Infinity;
      for (const j of localBodies) {
        if (!(j.mass > 0) || !(j.hill > 0)) continue;
        const d = Math.hypot(sx - j.x, sy - j.y, sz - j.z);
        if (d < j.hill && j.hill < best) { best = j.hill; ref = j; }
      }
      const velAU = { x: dirScene.x * speedAU, y: dirScene.y * speedAU, z: dirScene.z * speedAU };
      const refDist = Math.hypot(sx - ref.x, sy - ref.y, sz - ref.z);
      const vCirc = Math.sqrt(GM_SUN * ref.mass / Math.max(refDist, 1e-12));
      const preset = getSandboxPreset(stateRef.current.sandboxSize);
      const geo = new THREE.SphereGeometry(preset.r, 18, 18);
      const mat = new THREE.MeshStandardMaterial({ color: preset.color, roughness: 0.6, metalness: 0.1, emissive: preset.emissive, emissiveIntensity: preset.emissiveIntensity });
      const mesh = new THREE.Mesh(geo, mat);
      const key = `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      mesh.userData.key = key;
      orbitGroup.add(mesh);
      const body = {
        x: sx, y: sy, z: sz,
        vx: ref.vx + velAU.x, vy: ref.vy + velAU.y, vz: ref.vz + velAU.z,
        mass: preset.massSolar, radius: preset.radiusAU, key, isCustom: true,
      };
      localBodies.push(body);
      customEntries.push({ body, mesh, dyn: makeDynLine(0xff6a48, 0.85) });
      if (stateRef.current.onSandboxFire) stateRef.current.onSandboxFire({ size: stateRef.current.sandboxSize, speedAU, refKey: ref.key, vCircRatio: vCirc > 0 ? speedAU / vCirc : null });
    }

    const pointers = new Map();
    let pinchStartDist = null, pinchStartRadius = null;
    let dragMoved = false;
    function onPointerDown(e) {
      if (stateRef.current.sandboxMode && stateRef.current.realGravity) {
        renderer.domElement.setPointerCapture(e.pointerId);
        if (aimState) return;
        const hit = new THREE.Vector3();
        if (raycastEcliptic(e.clientX, e.clientY, hit)) {
          aimState = { pointerId: e.pointerId, start: hit.clone(), current: hit.clone() };
          aimLine.visible = true;
          updateAimLineGeometry();
        }
        return;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragMoved = false;
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartRadius = controls.radius;
      }
      renderer.domElement.setPointerCapture(e.pointerId);
    }
    function onPointerMove(e) {
      if (aimState && aimState.pointerId === e.pointerId) {
        const hit = new THREE.Vector3();
        if (raycastEcliptic(e.clientX, e.clientY, hit)) { aimState.current.copy(hit); updateAimLineGeometry(); }
        return;
      }
      if (!pointers.has(e.pointerId)) return;
      const p = pointers.get(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        controls.theta -= dx * 0.006;
        controls.phi = Math.max(0.25, Math.min(Math.PI - 0.25, controls.phi - dy * 0.006));
        if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        controls.goalRadius = null;
        if (pinchStartDist) controls.radius = Math.max(controls.minR, Math.min(controls.maxR, pinchStartRadius / (dist / pinchStartDist)));
        dragMoved = true;
      }
    }
    function onPointerUp(e) {
      if (aimState && aimState.pointerId === e.pointerId) { finalizeAim(); aimState = null; aimLine.visible = false; return; }
      const wasSingle = pointers.size === 1;
      const lastX = e.clientX, lastY = e.clientY;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStartDist = null;
      if (pointers.size === 0 && wasSingle && !dragMoved) pick(lastX, lastY);
    }
    function onWheel(e) {
      e.preventDefault();
      controls.goalRadius = null;
      controls.radius = Math.max(controls.minR, Math.min(controls.maxR, controls.radius * Math.pow(1.0015, e.deltaY)));
    }
    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();
    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);
      const hits = raycaster.intersectObjects([planetMesh, ...moonEntries.map((m) => m.mesh)], false);
      stateRef.current.onSelect(hits.length ? hits[0].object.userData.key : planet.key);
    }
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    function onResize() {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    }
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    // Max angle any body sweeps around its attractor per step. 0.05 rad (the main
    // Explorer's bound) left Io 3.3deg off a true Kepler orbit after 9 orbits; 0.01
    // brings that to 0.6deg (the rest is catalogue rounding), at ~5x the steps.
    const PHYSICS_MAX_RAD_PER_STEP = 0.01;
    const PHYSICS_DT_MAX = 0.02; // days
    const relPos = new THREE.Vector3();
    const tmpTarget = new THREE.Vector3();
    const refTmp = { x: 0, y: 0, z: 0 };
    let raf;
    let dateTimer = 0;
    let dynFrame = 0;
    const clock = new THREE.Clock();
    function animate() {
      const dt = Math.min(clock.getDelta(), 0.1);
      const st = stateRef.current;
      const gravityOn = st.realGravity && planet.aAU;
      const gravityWasOn = wasGravityOn;
      if (gravityOn && !wasGravityOn) seedLocalSystem();
      wasGravityOn = gravityOn;
      // gravity just switched off: live ring particles become analytic again, keeping their positions
      if (!gravityOn && gravityWasOn && ringSys && planetBody && ringSys.ring.liveCount > 0) {
        ringSetLive(ringSys.ring, 0, planetBody, ringSys.e1, ringSys.e2, simDays);
      }

      const rate = st.paused ? 0 : st.timeRate;
      const wantDays = rate * dt;

      // ---- sizes (Real size vs Exaggerated), applied live ----
      const planetVis = st.realSize ? realPlanetR : Math.max(realPlanetR, EXAG_PLANET_R);
      planetMesh.scale.setScalar(planetVis * planetMergeScale);
      ringGroup.scale.setScalar(planetVis);
      // ---- camera focus: follow the selected body (planet or moon) ----
      let focusVis = planetVis * 1.5, focusEntry = null;
      if (st.selectedKey && st.selectedKey !== planet.key) {
        focusEntry = moonEntries.find((m) => m.data.key === st.selectedKey) || null;
        if (focusEntry) focusVis = focusEntry.mesh.scale.x * 1.35; // scale is the body's visual radius
      }
      const wantKey = focusEntry ? st.selectedKey : (planet ? planet.key : null);
      if (wantKey !== focusKey) {
        const first = focusKey === null;
        focusKey = wantKey;
        if (!first) {
          controls.settle = 0.7;
          controls.goalRadius = focusEntry ? Math.max(focusVis * 5, 1e-3) : OVERVIEW_RADIUS;
        }
      }
      // minimum distance scales with the focused body, so a moon at true size
      // can be approached to a body-radius or so (the old limit was planet-based)
      controls.minR = Math.max(focusVis, 4e-4);
      if (controls.goalRadius != null) {
        const k = 1 - Math.exp(-dt * 7);
        controls.radius += (Math.max(controls.minR, Math.min(controls.maxR, controls.goalRadius)) - controls.radius) * k;
        if (Math.abs(controls.radius - controls.goalRadius) < 1e-3 * controls.goalRadius) controls.goalRadius = null;
      }
      if (controls.radius < controls.minR) controls.radius = controls.minR;
      planetMesh.rotation.y += (st.paused ? 0 : dt * 0.12 * spinSign * Math.sign(rate || 1));

      if (gravityOn && planetBody) {
        let remaining = Math.abs(wantDays), done = 0, guard = 0;
        const sign = wantDays < 0 ? -1 : 1;
        const gMult = st.gravityStrength || 1;
        const ringLiveStart = ringSys ? ringSys.ring.liveCount : 0;
        let ringMs = 0, ringSteps = 0;
        while (remaining > 1e-9 && guard < 200) {
          // fastest angular rate, heliocentric AND relative to the planet (a
          // close moon sweeps a big angle around its planet while barely moving
          // around the Sun)
          let angRate = maxAngularRate(localBodies);
          // ...and relative to every massive body: anything circling a MOON (an
          // injected asteroid orbiting Luna, say) sweeps a big angle around it
          // while barely moving relative to the planet or the Sun.
          for (let jm = 0; jm < localBodies.length; jm++) {
            const src = localBodies[jm];
            if (!(src.mass > 0)) continue;
            for (let i = 0; i < localBodies.length; i++) {
              if (i === jm) continue;
              const b = localBodies[i];
              const rx = b.x - src.x, ry = b.y - src.y, rz = b.z - src.z;
              const vx = b.vx - src.vx, vy = b.vy - src.vy, vz = b.vz - src.vz;
              const r2 = rx * rx + ry * ry + rz * rz;
              if (r2 < 1e-24) continue;
              const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
              const rate2 = (hx * hx + hy * hy + hz * hz) / (r2 * r2);
              if (rate2 > angRate * angRate) angRate = Math.sqrt(rate2);
            }
          }
          const dtStep = Math.min(PHYSICS_DT_MAX, remaining, angRate > 1e-9 ? PHYSICS_MAX_RAD_PER_STEP / angRate : PHYSICS_DT_MAX);
          const ringOn = ringSys && ringSys.ring.liveCount > 0;
          if (ringOn) { const t0 = performance.now(); ringCollectSources(gMult, false); ringMs += performance.now() - t0; }
          physicsStep(localBodies, sign * dtStep, gMult);
          if (ringOn) {
            const t1 = performance.now();
            ringCollectSources(gMult, true);
            ringStepLive(ringSys.ring, ringSys.src, sign * dtStep);
            ringMs += performance.now() - t1; ringSteps++;
          }
          remaining -= dtStep; done += dtStep; guard++;
        }
        simDays += sign * done; // clock only advances by what was actually integrated
        // ---- ring particles: tune how many are live to what the frame can afford ----
        // Slow simulation = few substeps per frame = many live particles; fast = many substeps =
        // fewer; faster still = none (all analytic). Cost per particle-substep is measured, with a
        // floor (coarse browser timers can read 0), and a slow frame cuts the live set immediately.
        if (ringSys) {
          if (guard > 0) ringSys.stepsEMA = 0.7 * ringSys.stepsEMA + 0.3 * guard;
          if (ringSteps > 0 && ringLiveStart > 0 && ringMs > 0) ringSys.costPP = Math.max(1.5e-4, 0.8 * ringSys.costPP + 0.2 * (ringMs / (ringLiveStart * ringSteps)));
          const live = ringSys.ring.liveCount;
          let target = ringLiveBudget(ringSys.costPP, ringSys.stepsEMA, RING_BUDGET_MS, ringSys.ring.n);
          if (live > 0 && (ringMs > RING_BUDGET_MS * 3 || dt > 0.05)) target = Math.min(target, Math.floor(live * 0.5));
          if (target < live * 0.85 || target > live * 1.2 + 20 || (target === 0 && live > 0) || (live === 0 && target > 0)) {
            ringSetLive(ringSys.ring, target, planetBody, ringSys.e1, ringSys.e2, simDays);
          }
        }
        resolveCollisions(localBodies, ({ survivor, absorbed, relSpeed }) => {
          const absorbedIsCustom = customEntries.find((c) => c.body === absorbed);
          const absorbedIsMoon = moonEntries.find((m) => m.data.key === absorbed.key);
          if (absorbedIsCustom) { orbitGroup.remove(absorbedIsCustom.mesh); absorbedIsCustom.mesh.geometry.dispose(); absorbedIsCustom.mesh.material.dispose(); removeDyn(absorbedIsCustom.dyn); customEntries.splice(customEntries.indexOf(absorbedIsCustom), 1); }
          if (absorbedIsMoon) absorbedIsMoon.mesh.visible = false;
          if (survivor === planetBody) planetMergeScale = Math.min(2, survivor.radius / planet.radiusAU);
          if (st.onCollision) {
            // a massless test particle has no measured mass: estimate one from its
            // radius (rock/ice ~2000 kg/m3) so the impact energy isn't reported as 0
            const absMass = absorbed.mass > 0 ? absorbed.mass : ((4 / 3) * Math.PI * Math.pow(absorbed.radius * 1.495978707e11, 3) * 2000) / 1.98847e30;
            const impactMegatons = impactEnergyMegatons(absMass, survivor.mass - absorbed.mass, relSpeed);
            st.onCollision({ type: "merge", absorbedKey: absorbed.key, survivorKey: survivor.key, impactMegatons });
          }
        });
        updateSunVisual(planetBody);
      } else {
        simDays += wantDays;
        if (planetQ) updateSunVisual(planetHelioAU(simDays)); else sunMesh.visible = false;
        customEntries.forEach((c) => { c.mesh.visible = false; if (c.dyn) c.dyn.visible = false; }); // nothing drives them with gravity off
      }
      if (gravityOn) customEntries.forEach((c) => { c.mesh.visible = true; });

      // ---- place moons ----
      moonEntries.forEach((m) => {
        const focused = st.selectedKey === m.data.key;
        const vis = st.realSize ? m.realR : Math.max(m.realR, m.exagR ?? EXAG_MOON_R);
        m.mesh.scale.setScalar(vis * (focused ? 1.35 : 1));
        m.mesh.rotation.y += dt * 0.3;
      });
      // positions (planet-relative, AU). Normal mode: analytic Kepler, inner companions
      // first so outer moons can hang off their barycentre. Gravity mode: the bodies.
      moonOrder.forEach((m) => {
        let p;
        if (gravityOn && planetBody && physicsMoonKeys.has(m.data.key) && m.body) {
          p = { x: m.body.x - planetBody.x, y: m.body.y - planetBody.y, z: m.body.z - planetBody.z };
        } else {
          const rel = moonRelPosAU(m, simDays);
          refPointAU(m, refTmp);
          p = { x: refTmp.x + rel.x, y: refTmp.y + rel.y, z: refTmp.z + rel.z };
          m.ring.position.set(refTmp.x * localK, refTmp.y * localK, refTmp.z * localK);
        }
        posAU.set(m.data.key, p);
        m.mesh.position.set(p.x * localK, p.y * localK, p.z * localK);
      });
      // system barycentre (planet at the origin of the planet frame) -> recentre the view on it
      {
        let mt = planet.massSolar || 0, bx = 0, by = 0, bz = 0;
        if (gravityOn && planetBody) {
          mt = planetBody.mass;
          localBodies.forEach((b) => {
            if (!b.isMoon || !(b.mass > 0)) return;
            mt += b.mass; bx += b.mass * (b.x - planetBody.x); by += b.mass * (b.y - planetBody.y); bz += b.mass * (b.z - planetBody.z);
          });
        } else {
          moonOrder.forEach((m) => {
            const mm = m.data.massSolar || 0; if (!(mm > 0)) return;
            const p = posAU.get(m.data.key); mt += mm; bx += mm * p.x; by += mm * p.y; bz += mm * p.z;
          });
        }
        if (mt > 0) worldGroup.position.set(-(bx / mt) * localK, -(by / mt) * localK, -(bz / mt) * localK);
      }
      if (gravityOn && planetBody) {
        localBodies.forEach((b) => {
          const c = customEntries.find((x) => x.body === b);
          if (c) c.mesh.position.set((b.x - planetBody.x) * localK, (b.y - planetBody.y) * localK, (b.z - planetBody.z) * localK);
        });
      }

      // ---- ring particles: write this frame's positions (planet-relative, same frame as the moons) ----
      if (ringSys) {
        ringWrite(ringSys.ring, ringSys.posArr, simDays, gravityOn && planetBody ? planetBody : null, ringSys.e1, ringSys.e2, localK);
        ringSys.rgeo.attributes.position.needsUpdate = true;
        ringSys.statusTimer += dt;
        if (ringSys.statusTimer > 0.4) {
          ringSys.statusTimer = 0;
          if (st.onRingStatus) {
            let gone = 0;
            for (let i = 0; i < ringSys.ring.n; i++) if (ringSys.ring.mode[i] === 2) gone++;
            st.onRingStatus({ live: gravityOn ? ringSys.ring.liveCount : 0, total: ringSys.ring.n, absorbed: gone });
          }
        }
      }

      // ---- orbit lines: fixed Kepler rings in normal mode; live osculating
      // ellipses in gravity/inject mode (custom + selected + massive bodies
      // every frame, the many massless moons round-robin 1/8 per frame) ----
      dynFrame++;
      moonEntries.forEach((m, idx) => {
        m.ring.visible = !(gravityOn && planetBody);
        if (!(gravityOn && planetBody) || !m.body || !m.mesh.visible) { m.dyn.visible = false; return; }
        const due = m.body.mass > 0 || st.selectedKey === m.data.key || idx % 8 === dynFrame % 8 || !m.dyn.userData.att;
        if (due) updateDynLine(m.dyn, m.body, localBodies); else placeDynLine(m.dyn);
      });
      if (gravityOn && planetBody) customEntries.forEach((c) => updateDynLine(c.dyn, c.body, localBodies));

      dateTimer += dt;
      if (dateTimer > 0.2) { dateTimer = 0; if (st.onDateChange) st.onDateChange(J2000_MS + simDays * 86400000); }

      camera.position.set(
        controls.radius * Math.sin(controls.phi) * Math.cos(controls.theta),
        controls.radius * Math.cos(controls.phi),
        controls.radius * Math.sin(controls.phi) * Math.sin(controls.theta)
      );
      // target: ease toward the focused body during the transition, then lock
      // exactly onto it (a moon moves, so easing forever would trail behind it)
      if (focusEntry) tmpTarget.copy(focusEntry.mesh.position).add(worldGroup.position); else tmpTarget.set(0, 0, 0);
      if (controls.settle > 0) {
        controls.settle -= dt;
        controls.target.lerp(tmpTarget, 1 - Math.exp(-dt * 9));
      } else controls.target.copy(tmpTarget);
      camera.position.add(controls.target);
      camera.lookAt(controls.target);
      const wantNear = Math.max(1e-4, controls.minR * 0.2);
      if (Math.abs(camera.near - wantNear) > 1e-9) { camera.near = wantNear; camera.updateProjectionMatrix(); }
      starGroup.position.copy(camera.position);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      mount.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      renderer.dispose();
      if (physicsResetFnRef.current === seedLocalSystem) physicsResetFnRef.current = null;
      jumpRef.current = null;
    };
    // The scene rebuilds when the planet or the SET of shown moons changes
    // (e.g. "Show all"); everything live (time, size mode, gravity) goes
    // through stateRef instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planet?.key, belt, moonsSig]);

  return <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />;
}
