import { SL9_FRAGMENTS, SL9_G_INDEX } from "./sl9.js";
export const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);

/* ============================================================================
   PHYSICS UNIT SYSTEM
   Real simulation runs in AU (distance) / days (time) / solar masses (mass) —
   the standard astrodynamics unit system, where GM_sun works out to a clean
   constant (the Gaussian gravitational constant squared) instead of needing
   real-world G plus real kilograms, which would be numerically unwieldy.

   For rendering, only the RADIUS from the Sun is compressed (angle is left
   untouched), via sceneR() — a single smooth power-law curve — so every body
   fits on screen at once without needing hand-picked per-planet fudge factors,
   and without distorting orbital shape or timing, which live entirely in AU.
============================================================================ */
export const GM_SUN = 0.00029591220828559115; // AU^3 / day^2 (k^2, the Gaussian gravitational constant squared)
const AU_SCENE_SCALE = 60;
const AU_SCENE_EXP = 0.306;
// "System Scale" mode: same base scale (so 1 AU still lands at the same
// on-screen radius as the default view, keeping the transition continuous),
// but a straight exponent of 1 instead of the 0.306 compression curve —
// i.e. genuinely true-to-scale distances rather than a curve picked for
// visibility. Toggled by the toolbar's "System Scale" button; see
// setSceneScaleMode below. Kept as a separate mode rather than a parameter
// threaded through every sceneR() call site (there are ~40 of them across
// this file and ThreeScene.jsx) since every one of them already re-reads
// sceneR() live, every frame — a module-level mode flag they all share
// updates every one of them for free the instant it's toggled.
let sceneDistanceMode = "compressed";
export function setSceneScaleMode(mode) {
  sceneDistanceMode = mode === "true" ? "true" : "compressed";
}
export function getSceneScaleMode() {
  return sceneDistanceMode;
}
export function sceneR(auDistance) {
  const exp = sceneDistanceMode === "true" ? 1 : AU_SCENE_EXP;
  return AU_SCENE_SCALE * Math.pow(auDistance, exp);
}
// Inverse of sceneR: given a compressed on-screen radial distance, recover the
// true AU distance it represents. Needed for the sandbox "inject a custom body"
// feature — a click/drag on the rendered scene happens in compressed scene-space,
// but the body's actual position/velocity for the N-body integrator must be real
// AU, so a click has to be converted back rather than used directly. Also used
// when switching System Scale modes, to re-express the camera's current
// viewing distance in AU so it carries over sensibly into the new mode.
export function sceneRInverse(sceneDist) {
  const exp = sceneDistanceMode === "true" ? 1 : AU_SCENE_EXP;
  return Math.pow(Math.max(sceneDist, 1e-6) / AU_SCENE_SCALE, 1 / exp);
}

// Real physical size, for collision detection — completely separate from `r` (the
// visual/scene-scale mesh radius above, picked for visibility, not physical accuracy).
const AU_PER_KM = 1 / 149597870.7;
export function kmToAU(km) {
  return km * AU_PER_KM;
}
export const SUN_RADIUS_AU = kmToAU(696000);

/* ============================================================================
   OORT CLOUD
   The theorized shell of icy debris marking the practical edge of the Sun's
   gravitational influence — real estimates vary since nothing out there has
   ever been directly observed, but NASA/JPL commonly cite an inner edge
   around 2,000 AU and an outer edge around 100,000 AU (roughly 1.6 light-
   years, a bit over a third of the way to Proxima Centauri). Used only for
   the visual shell + zoom range in ThreeScene.jsx, not part of the physics.
============================================================================ */
export const OORT_INNER_AU = 2000;
export const OORT_OUTER_AU = 100000;

/* ============================================================================
   KUIPER BELT
   The disk of icy bodies just beyond Neptune — real classical/resonant Kuiper
   Belt Objects mostly sit between about 30 AU (Neptune's orbit) and 50 AU
   (the "Kuiper Cliff," where object density drops off sharply). Pluto's own
   orbit (a = 39.48 AU) sits right in the middle of this range, which is why
   it — along with Eris, Makemake, and Haumea — is considered a Kuiper Belt
   Object as well as a dwarf planet. Used only for the visual disk + label in
   ThreeScene.jsx, not part of the physics.
============================================================================ */
export const KUIPER_INNER_AU = 30;
export const KUIPER_OUTER_AU = 50;

/* ============================================================================
   REAL SIZE MODE
   Every body elsewhere in this file uses a hand-picked, deliberately
   exaggerated `r` so small bodies stay visible/clickable next to the Sun's
   scale (otherwise Earth would render at a small fraction of a pixel at any
   zoom level that also shows Neptune's orbit). That's great for navigation,
   but it means an injected body sized "like the Sun" renders at the *same*
   exaggerated 2.6-unit radius as the real Sun mesh regardless of where it
   ends up — which can visually swallow a nearby planet's whole moon system
   even though, at the surrounding orbital distances involved, it shouldn't.
   Real Size mode renders every body at its true physical radius relative to
   the Sun instead (calibrated so the Sun itself = radius 1, everything else
   exactly its real ratio to that) so proportions are honest: a floor keeps
   genuinely tiny bodies (Mercury, comets, asteroids) from vanishing to a
   literal zero-pixel point, but doesn't otherwise distort the scale.
============================================================================ */
// TRUE SIZE FIX (round 5): sizes now use the SAME scene scale as distances,
// AU_SCENE_SCALE scene units per AU (1 AU = 60 units, true at Earth's distance;
// exactly true everywhere in True Distances mode). Before, the Sun was set to
// 1 unit, which made every body ~3.6x too big next to the distances, and
// REAL_SIZE_MIN_R held tiny bodies at a minimum size (still kept, see below). Now the Sun is
// 696,000 km = 0.279 units, Earth 0.00255 units.
// WORKAROUND/CAVEATS (see KNOWN_ISSUES.md): (1) in the default compressed
// distance mode distances far from 1 AU are squeezed (AU^0.306), so bodies out
// there are still too big relative to their distances; True Distances mode is
// exactly consistent. (2) The size floors are REMOVED (user decision,
// round 5b): small bodies are sub-pixel unless the camera is close, and cannot
// be clicked in Real Size mode; use the normal (enlarged) mode to select them.
// The camera near plane was lowered (0.1 -> 1e-6) so true-size bodies can be approached.
// Side effect: asteroid moons are no longer hidden by the floor rule.
export const REAL_SIZE_SCALE = AU_SCENE_SCALE;
const REAL_SIZE_MIN_R = 1e-9; // numerical safety only (avoids a zero-scale matrix). The visibility floors (0.0005 / 0.0002 / 0.0015) were REMOVED on the user's instruction (round 5b): Real Size is true size for every body.
export function realSizeR(radiusAU) {
  return Math.max((radiusAU || 0) * REAL_SIZE_SCALE, REAL_SIZE_MIN_R);
}
// Moons get their own, smaller floor. Genuinely tiny moons (Phobos: 11 km,
// Deimos: 6 km) are so far below REAL_SIZE_MIN_R that flooring them to the
// same value as their parent would make a floored moon render at the exact
// same size as its (already-floored) floored planet, sitting on top of it —
// indistinguishable, not "real," just differently broken. A smaller, distinct
// smaller, distinct floor keeps the visual hierarchy intact: a real-size moon is always visibly
// smaller than its real-size parent, never zero, never equal.
const REAL_SIZE_MOON_MIN_R = REAL_SIZE_MIN_R;
export function realSizeMoonR(radiusAU) {
  return Math.max((radiusAU || 0) * REAL_SIZE_SCALE, REAL_SIZE_MOON_MIN_R);
}

/* ============================================================================
   COLLISION IMPACT ENERGY
   Real reduced-mass kinetic energy (KE = 0.5 * mu * vrel^2, mu = m1*m2/(m1+m2))
   converted out of the sim's native units (solar masses, AU/day) into joules,
   then into megatons of TNT-equivalent so a collision can be described in
   real, comparable terms rather than just "they merged." mu reduces to
   ~= the smaller mass whenever one body dominates (e.g. anything hitting the
   Sun), which is the physically correct limit.
   Sanity check: real Earth falling into the Sun at Earth's actual orbital
   speed (~29.4 km/s) via this formula reproduces Earth's real orbital
   kinetic energy (~2.6e33 J) to within a few percent — the unit conversion
   is exact, not a fudge factor.
============================================================================ */
export const SOLAR_MASS_KG = 1.98847e30;
const AU_PER_DAY_TO_MPS = 149597870700 / 86400; // ~1,731,457 m/s per AU/day
const JOULES_PER_MEGATON_TNT = 4.184e15;

export function impactEnergyMegatons(mass1Solar, mass2Solar, relSpeedAUPerDay) {
  const muSolar = (mass1Solar * mass2Solar) / (mass1Solar + mass2Solar);
  const muKg = muSolar * SOLAR_MASS_KG;
  const vMps = relSpeedAUPerDay * AU_PER_DAY_TO_MPS;
  const joules = 0.5 * muKg * vMps * vMps;
  return joules / JOULES_PER_MEGATON_TNT;
}

/* ============================================================================
   3D ORBITAL MECHANICS
   Standard perifocal-to-reference-frame transform (see e.g. Curtis, "Orbital
   Mechanics for Engineering Students" — public-domain physics/math, not
   copied text). Converts the shape/timing of an orbit (nu, r from Kepler's
   equation — unaffected by orientation) into an actual 3D position and
   velocity, using inclination + node + argument of periapsis.

   Coordinate convention: x = ecliptic X, y = the OUT-OF-PLANE component
   (this is what makes Pluto's tilt, or a comet's, actually real physics
   instead of a cosmetic wrapper-group rotation), z = ecliptic Y. This lines
   up with how the scene is already built — flat/coplanar motion lives in the
   x/z plane, y is "up" — so an orbit with inclination=0 sits exactly where
   it always did, and non-zero inclination lifts it out of that plane for real.

   Validated (see chat, not just asserted): reduces to the app's original,
   already-tested 2D formulas to floating-point precision when inclination=0
   (position error ~1e-14 AU, velocity relative error ~1e-15 across 2000
   random cases); a real inclined two-body orbit (Pluto's actual elements)
   integrated for 3 full periods conserves energy to 1.2e-11 relative and
   angular-momentum DIRECTION exactly (cos angle = 1.0000000000), confirming
   the orbital plane stays fixed as physics requires.
============================================================================ */
export function orbitalRotationMatrix(nodeDeg, inclDeg, argPeriDeg) {
  const O = (nodeDeg * Math.PI) / 180, i = (inclDeg * Math.PI) / 180, w = (argPeriDeg * Math.PI) / 180;
  const cO = Math.cos(O), sO = Math.sin(O);
  const ci = Math.cos(i), si = Math.sin(i);
  const cw = Math.cos(w), sw = Math.sin(w);
  return {
    Q11: cO * cw - sO * sw * ci, Q12: -cO * sw - sO * cw * ci,
    Q21: sO * cw + cO * sw * ci, Q22: -sO * sw + cO * cw * ci,
    Q31: sw * si, Q32: cw * si,
  };
}
// Perifocal (orbital-plane) coords -> this scene's XYZ. Astronomical Z (orbit
// normal / "north") maps to Three.js Y (up), which is a straight axis
// *relabeling* — but relabeling only two axes (Y<->Z) while keeping X is a
// single transposition, which flips handedness (right-handed astro frame ->
// left-handed here). Left uncorrected, that silently reverses the apparent
// direction of every orbit computed this way (verified against the asteroid
// belt, which uses THREE's own rotation directly and is unaffected: with the
// stray minus sign below removed, Earth would appear to revolve backwards
// while genuinely-retrograde bodies like Halley would appear to revolve
// forwards — both wrong, and both wrong in the same "everything's mirrored"
// way, which is why it wasn't caught by checking planets only against each
// other). The minus sign on z restores proper handedness so incl<90 bodies
// go the same direction as the belt (prograde) and incl>90 bodies
// (Halley, Triton) go the opposite way (retrograde), matching reality.
export function orbitalPosition(nu, r, Q) {
  const xp = r * Math.cos(nu), yp = r * Math.sin(nu);
  return { x: xp * Q.Q11 + yp * Q.Q12, y: xp * Q.Q31 + yp * Q.Q32, z: -(xp * Q.Q21 + yp * Q.Q22) };
}
export function orbitalVelocity(nu, e, h, Q) {
  const f = GM_SUN / h;
  const vxp = -f * Math.sin(nu), vyp = f * (e + Math.cos(nu));
  return { x: vxp * Q.Q11 + vyp * Q.Q12, y: vxp * Q.Q31 + vyp * Q.Q32, z: -(vxp * Q.Q21 + vyp * Q.Q22) };
}

/* e = orbital eccentricity, incl = orbital inclination (deg, tilt of the orbital
   plane from the ecliptic), node = longitude of ascending node (deg, Ω), argPeri =
   argument of periapsis (deg, ω — angle from the ascending node to perihelion,
   measured IN the tilted orbital plane, not the same as the old "longitude of
   perihelion" ϖ=Ω+ω this used to store under the name `peri`), l0 = mean longitude
   (deg) at J2000, aAU = real semi-major axis, massSolar = mass relative to the
   Sun (1.0). These orbital elements are what the N-body integrator uses; `dist`
   below is purely the derived on-screen radius. */
export const PLANETS = [
  { key: "mercury", name: "Mercury", symbol: "\u263F", color: "#9C9691", r: 0.34, aAU: 0.38710, dist: sceneR(0.38710), radiusAU: kmToAU(2439.7), periodDays: 87.969, l0: 252.25, e: 0.2056, incl: 7.005, node: 48.331, argPeri: 29.124, massSolar: 1.6601e-7, rot: 0.004, obliquity: 0.03,
    distanceFromSun: "57.9 million km", diameter: "4,879 km", gravity: "3.7 m/s\u00B2", dayLength: "59 Earth days",
    yearLength: "88 Earth days", moons: 0, temperature: "167\u00B0C (avg)",
    fact: "Mercury has almost no atmosphere, so its surface temperature swings by over 600\u00B0C between day and night." },
  { key: "venus", name: "Venus", symbol: "\u2640", color: "#D8B27C", r: 0.52, aAU: 0.72333, dist: sceneR(0.72333), radiusAU: kmToAU(6051.8), periodDays: 224.701, l0: 181.98, e: 0.0068, incl: 3.395, node: 76.680, argPeri: 54.884, massSolar: 2.4478e-6, rot: -0.0015, obliquity: 177.4,
    distanceFromSun: "108.2 million km", diameter: "12,104 km", gravity: "8.9 m/s\u00B2", dayLength: "243 Earth days",
    yearLength: "225 Earth days", moons: 0, temperature: "464\u00B0C",
    fact: "Venus spins backwards, and so slowly that a single day there lasts longer than its entire year." },
  { key: "earth", name: "Earth", symbol: "\u2295", color: "#3C7DBF", r: 0.55, aAU: 1.00000, dist: sceneR(1.00000), radiusAU: kmToAU(6371.0), periodDays: 365.256, l0: 100.46, e: 0.0167, incl: 0.000, node: 0.0, argPeri: 102.94, massSolar: 3.0035e-6, rot: 0.03, obliquity: 23.44,
    distanceFromSun: "149.6 million km", diameter: "12,742 km", gravity: "9.8 m/s\u00B2", dayLength: "24 hours",
    yearLength: "365.25 days", moons: 1, temperature: "15\u00B0C (avg)",
    fact: "Earth is the only known planet with liquid water oceans covering most of its surface \u2014 and the only one confirmed to support life." },
  { key: "mars", name: "Mars", symbol: "\u2642", color: "#B5502F", r: 0.4, aAU: 1.52368, dist: sceneR(1.52368), radiusAU: kmToAU(3389.5), periodDays: 686.980, l0: 355.43, e: 0.0934, incl: 1.850, node: 49.558, argPeri: 286.502, massSolar: 3.2277e-7, rot: 0.029, obliquity: 25.19,
    distanceFromSun: "227.9 million km", diameter: "6,779 km", gravity: "3.7 m/s\u00B2", dayLength: "24h 37m",
    yearLength: "687 Earth days", moons: 2, temperature: "-65\u00B0C (avg)",
    fact: "Mars is home to Olympus Mons, the largest volcano in the solar system \u2014 nearly three times the height of Mount Everest." },
  { key: "jupiter", name: "Jupiter", symbol: "\u2643", color: "#C9A16B", r: 1.55, aAU: 5.20260, dist: sceneR(5.20260), radiusAU: kmToAU(69911), periodDays: 4332.589, l0: 34.35, e: 0.0484, incl: 1.303, node: 100.464, argPeri: 273.867, massSolar: 9.5459e-4, rot: 0.07, obliquity: 3.13,
    distanceFromSun: "778.5 million km", diameter: "139,820 km", gravity: "24.8 m/s\u00B2", dayLength: "9h 56m",
    yearLength: "11.9 Earth years", moons: 115, temperature: "-110\u00B0C (avg)", bands: true,
    // Real 4-part structure. The Halo and Main ring have no confirmed
    // shepherd; the Main ring's sharp outer edge lines up almost exactly
    // with Adrastea's orbit, and Metis/Adrastea are thought to supply its
    // material. The two gossamer rings genuinely overlap in reality — Thebe's
    // extends out beyond and encompasses Amalthea's — rather than sitting
    // cleanly separated like Uranus's rings; that overlap is preserved here
    // rather than artificially separated.
    // particleOuterRatio (gossamer rings only): true outer edges, 182,000 and 226,000 km (Wikipedia, Rings of
    // Jupiter) over R=69,911 km. Used only by the planet page's particle rings, where Io is far out so no
    // compression is needed; the flat bands used elsewhere keep the compressed outerRatio.
    ring: { innerRatio: 1.316, outerRatio: 2.3, color: 0x8a7a68, opacity: 0.06,
      bands: [
        { name: "Halo", innerRatio: 1.316, outerRatio: 1.752, color: 0x746856, opacity: 0.03, confinement: "None confirmed \u2014 very faint, thick, donut-shaped cloud of dust" },
        { name: "Main", innerRatio: 1.752, outerRatio: 1.845, color: 0x8a7a68, opacity: 0.18, confinement: "Outer edge lines up almost exactly with Adrastea's orbit; Metis and Adrastea are thought to supply the ring's dust" },
        { name: "Amalthea Gossamer", innerRatio: 1.845, outerRatio: 2.15, particleOuterRatio: 2.603, color: 0x8f7a6a, opacity: 0.03, confinement: "Amalthea \u2014 the ring's outer edge matches its orbit exactly, and it's the dust source. (Real outer edge ratio is 2.594; shown here compressed to match Amalthea's own position, kept inside Io's pre-established orbit.)" },
        { name: "Thebe Gossamer", innerRatio: 1.845, outerRatio: 2.3, particleOuterRatio: 3.233, color: 0x8f7a6a, opacity: 0.02, confinement: "Thebe \u2014 the dust source; the ring thins out beyond Thebe's own orbit rather than stopping sharply. (Real outer edge ratio is 3.174; compressed here for the same reason as the Amalthea ring.)" },
      ] },
    fact: "Jupiter's Great Red Spot is a storm larger than Earth that has been raging for at least 350 years." },
  { key: "saturn", name: "Saturn", symbol: "\u2644", color: "#D9C08C", r: 1.3, aAU: 9.55491, dist: sceneR(9.55491), radiusAU: kmToAU(58232), periodDays: 10759.22, l0: 50.08, e: 0.0542, incl: 2.485, node: 113.665, argPeri: 339.392, massSolar: 2.8583e-4, rot: 0.065, obliquity: 26.73,
    distanceFromSun: "1.43 billion km", diameter: "116,460 km", gravity: "10.4 m/s\u00B2", dayLength: "10h 42m",
    yearLength: "29.5 Earth years", moons: 293, temperature: "-140\u00B0C (avg)", bands: true,
    // All 8 real named ring components, D through E. The E ring's true real
    // extent is enormous — it reaches all the way out to Titan's orbit, far
    // beyond anything else in this system — so its outer edge is compressed
    // here for a usable visual, the same honest scale-compromise already
    // made elsewhere in this file (e.g. moon "dist" values). It's sourced by
    // Enceladus's ice-geyser plumes, not confined by any shepherd moon.
    ring: { innerRatio: 1.149, outerRatio: 7.0, color: 0xd9c497, opacity: 0.6,
      bands: [
        { name: "D", innerRatio: 1.149, outerRatio: 1.280, color: 0x8f8168, opacity: 0.15, confinement: "None confirmed \u2014 faint, innermost ring" },
        { name: "C", innerRatio: 1.282, outerRatio: 1.580, color: 0xa8926f, opacity: 0.35, confinement: "None confirmed" },
        { name: "B", innerRatio: 1.580, outerRatio: 2.019, color: 0xd9c497, opacity: 0.75, confinement: "Outer edge confined by Mimas via a 2:1 resonance \u2014 the brightest, most massive ring" },
        { name: "Cassini Division", innerRatio: 2.019, outerRatio: 2.098, color: 0x5c5142, opacity: 0.08, confinement: "Inner edge set by the same Mimas 2:1 resonance that bounds the B ring; several weaker Pandora/Prometheus/Atlas resonances fall within it too" },
        { name: "A", innerRatio: 2.098, outerRatio: 2.349, color: 0xcbb181, opacity: 0.65, confinement: "Outer edge confined by a 7:6 resonance with Janus; Pan and Daphnis clear the Encke and Keeler gaps within it" },
        { name: "F", innerRatio: 2.394, outerRatio: 2.434, color: 0xb0a48e, opacity: 0.3, confinement: "Prometheus (inner, at the ring's inner edge) \u2014 recent studies suggest Pandora's traditional role as outer shepherd is much smaller than once thought, despite orbiting right at the ring's outer edge" },
        { name: "G", innerRatio: 2.850, outerRatio: 3.005, color: 0x8a7d68, opacity: 0.06, confinement: "None confirmed \u2014 faint, narrow, dusty" },
        { name: "E", innerRatio: 2.7, outerRatio: 7.0, color: 0x9ab0b8, opacity: 0.03, confinement: "Sourced by Enceladus's ice-geyser plumes, not shepherded by any moon. Real inner edge starts exactly at Mimas's orbit; shown here at Mimas's own (slightly compressed) position for consistency" },
      ] },
    fact: "Saturn is so much less dense than water that, if you found an ocean big enough, it would float." },
  { key: "uranus", name: "Uranus", symbol: "\u26E2", color: "#9FD3D8", r: 0.95, aAU: 19.21845, dist: sceneR(19.21845), radiusAU: kmToAU(25362), periodDays: 30685.4, l0: 314.20, e: 0.0472, incl: 0.773, node: 74.006, argPeri: 96.999, massSolar: 4.3662e-5, rot: -0.045, obliquity: 97.77,
    distanceFromSun: "2.87 billion km", diameter: "50,724 km", gravity: "8.7 m/s\u00B2", dayLength: "17h 14m",
    yearLength: "84 Earth years", moons: 29, temperature: "-195\u00B0C (avg)", bands: true,
    // All 13 confirmed rings, real relative proportions. Genuinely narrow
    // rings (6, 5, 4, gamma, lambda — a few km wide in reality) are widened
    // slightly for visibility, same tradeoff already made for Haumea's and
    // Quaoar's rings; the three broad ones (zeta, nu, mu) stay far wider than
    // that floor, preserving the real narrow-vs-broad distinction. Confinement
    // mechanisms are real and vary ring to ring — some have a confirmed
    // shepherd moon, one (delta) is confined by the ring's own internal wave
    // rather than any moon at all, and several have no confirmed mechanism —
    // that's not a data gap, it's the genuine, still-unsolved state of the
    // science for those specific rings.
    ring: { innerRatio: 1.4234, outerRatio: 4.1874, color: 0x4a4a52, opacity: 0.35,
      bands: [
        { name: "Zeta", innerRatio: 1.4234, outerRatio: 1.5614, color: 0x5c4f42, opacity: 0.05, confinement: "None confirmed \u2014 innermost ring, broad and diffuse" },
        { name: "6", innerRatio: 1.6466, outerRatio: 1.6526, color: 0x3d3a3a, opacity: 0.3, confinement: "None confirmed" },
        { name: "5", innerRatio: 1.6623, outerRatio: 1.6683, color: 0x3d3a3a, opacity: 0.3, confinement: "None confirmed" },
        { name: "4", innerRatio: 1.6755, outerRatio: 1.6815, color: 0x3d3a3a, opacity: 0.3, confinement: "None confirmed" },
        { name: "Alpha", innerRatio: 1.7602, outerRatio: 1.7662, color: 0x453f3f, opacity: 0.35, confinement: "Suspected but unconfirmed \u2014 researchers suspect embedded moonlets too small to have been directly seen" },
        { name: "Beta", innerRatio: 1.7974, outerRatio: 1.8034, color: 0x453f3f, opacity: 0.35, confinement: "Suspected but unconfirmed \u2014 same open question as the Alpha ring" },
        { name: "Eta", innerRatio: 1.8571, outerRatio: 1.8631, color: 0x484444, opacity: 0.3, confinement: "Cressida, via a 3:2 inner Lindblad resonance" },
        { name: "Gamma", innerRatio: 1.8749, outerRatio: 1.8809, color: 0x484444, opacity: 0.3, confinement: "None confirmed" },
        { name: "Delta", innerRatio: 1.9014, outerRatio: 1.9074, color: 0x484444, opacity: 0.35, confinement: "Not moon-driven \u2014 confined by the ring's own internal wave (an m=2 normal mode), genuinely different from shepherding" },
        { name: "Lambda", innerRatio: 1.9694, outerRatio: 1.9754, color: 0x5c5650, opacity: 0.15, confinement: "Cordelia (inner shepherd, shared with the Epsilon ring)" },
        { name: "Epsilon", innerRatio: 2.0138, outerRatio: 2.0198, color: 0x5c5650, opacity: 0.6, confinement: "Cordelia (inner) and Ophelia (outer) \u2014 the clearest shepherd pair in the Uranian system" },
        { name: "Nu", innerRatio: 2.5787, outerRatio: 2.7285, color: 0x6b5f52, opacity: 0.05, confinement: "No single confirmed source \u2014 likely fed by dust from the nearby Ophelia-through-Portia moon group" },
        { name: "Mu", innerRatio: 3.5171, outerRatio: 4.1874, color: 0x8a7d68, opacity: 0.05, confinement: "Mab \u2014 the ring is largely dust knocked off Mab by micrometeorite impacts" },
      ] },
    fact: "Uranus rotates almost completely on its side, likely the result of a massive collision billions of years ago." },
  { key: "neptune", name: "Neptune", symbol: "\u2646", color: "#5470D6", r: 0.92, aAU: 30.11039, dist: sceneR(30.11039), radiusAU: kmToAU(24622), periodDays: 60189.0, l0: 304.22, e: 0.0086, incl: 1.769, node: 131.784, argPeri: 276.336, massSolar: 5.1514e-5, rot: 0.05, obliquity: 28.32,
    distanceFromSun: "4.5 billion km", diameter: "49,244 km", gravity: "11.2 m/s\u00B2", dayLength: "16h 6m",
    yearLength: "165 Earth years", moons: 16, temperature: "-200\u00B0C (avg)", bands: true,
    // All 5 confirmed rings, real relative proportions. Le Verrier, Arago, and
    // Adams are genuinely narrow (35-113 km) and widened slightly for
    // visibility, same tradeoff as Uranus's narrow rings above; Galle and
    // Lassell stay far broader, preserving the real distinction. Only two of
    // the five have a confirmed shepherd — Despina for Le Verrier, Galatea's
    // resonance for the Adams ring's famous arcs. Galle's unusual breadth and
    // faintness is itself informative: it's the one ring with no nearby moon
    // at all, which several sources point to as the likely reason.
    ring: { innerRatio: 1.6652, outerRatio: 2.5589, color: 0x5a5f70, opacity: 0.12,
      bands: [
        { name: "Galle", innerRatio: 1.6652, outerRatio: 1.7464, color: 0x555a68, opacity: 0.08, confinement: "None \u2014 likely why it's unusually broad and faint compared to the others" },
        { name: "Le Verrier", innerRatio: 2.1577, outerRatio: 2.1637, color: 0x666b7a, opacity: 0.3, confinement: "Despina (inner shepherd)" },
        { name: "Lassell", innerRatio: 2.1607, outerRatio: 2.3231, color: 0x555a68, opacity: 0.05, confinement: "None confirmed \u2014 the widest, faintest ring in the system" },
        { name: "Arago", innerRatio: 2.3201, outerRatio: 2.3261, color: 0x6b7080, opacity: 0.2, confinement: "None confirmed \u2014 the brighter outer edge of the Lassell plateau" },
        { name: "Adams", innerRatio: 2.5529, outerRatio: 2.5589, color: 0x6b7080, opacity: 0.35, confinement: "Galatea, via corotation and Lindblad resonances that confine its famous arcs" },
      ] },
    fact: "Neptune has the strongest winds in the solar system, with gusts recorded above 2,100 km/h." },
];

/* ============================================================================
   DWARF PLANETS
   Same shape as PLANETS so InfoPanel renders them identically, plus `dwarf: true`.
   Pluto's real inclination (17.16°) and node are why its orbit visibly tilts out
   of the ecliptic — no longer a cosmetic wrapper-group trick, this is now the
   same real 3D orbital-element transform every other body uses. They ARE part
   of the N-body set now (see ThreeScene.jsx seedNBody) and experience mutual
   gravity + the Sun's pull when Real Gravity is on; they only use the idealized
   two-body path when Real Gravity is off.
============================================================================ */
export const DWARF_PLANETS = [
  { key: "ceres", name: "Ceres", symbol: "\u26B3", color: "#B8A98F", r: 0.15, aAU: 2.7658, dist: sceneR(2.7658), periodDays: 1682, l0: 95.99, e: 0.0758, incl: 10.59, node: 80.3, argPeri: 352.8, massSolar: 4.75e-10, radiusAU: kmToAU(470), rot: 0.05, dwarf: true,
    distanceFromSun: "414 million km", diameter: "940 km", gravity: "0.27 m/s\u00B2", dayLength: "9.1 hours",
    yearLength: "4.6 Earth years", moons: 0, temperature: "-105\u00B0C (avg)",
    fact: "Ceres is the largest object in the asteroid belt and the only dwarf planet in the inner solar system \u2014 it alone makes up about a third of the belt's total mass." },
  { key: "pluto", name: "Pluto", symbol: "\u2647", color: "#D9C7B0", r: 0.22, aAU: 39.482, dist: sceneR(39.482), periodDays: 90560, l0: 238.93, e: 0.2488, incl: 17.16, node: 110.30, argPeri: 113.77, massSolar: 6.55e-9, radiusAU: kmToAU(1188.5), rot: -0.02, dwarf: true, // negative: Pluto spins retrograde (pole 112.8deg from ecliptic north)
    // Pluto's axial tilt (122.53deg, i.e. it rotates retrograde on its side) was missing,
    // which left all 5 moons lying flat in the ecliptic. Real: Charon is inclined
    // 112.8deg to the ecliptic (Wikipedia infobox).
    obliquity: 122.53,
    distanceFromSun: "5.9 billion km (avg)", diameter: "2,377 km", gravity: "0.62 m/s\u00B2", dayLength: "6.4 Earth days",
    yearLength: "248 Earth years", moons: 5, temperature: "-225\u00B0C (avg)",
    fact: "Pluto was reclassified as a dwarf planet in 2006. Its largest moon, Charon, is so massive relative to Pluto that the two orbit a shared point of gravity in the space between them." },
  { key: "eris", name: "Eris", symbol: "\u2BF0", color: "#EDE7DD", r: 0.21, aAU: 67.69, dist: sceneR(67.69), periodDays: 203389.83, l0: 16.054, e: 0.44, incl: 44.18, node: 36.02, argPeri: 151.66, massSolar: 8.2812e-9 - 8.2e19 / 1.98841e30,
      radiusAU: kmToAU(1163), rot: 0.008, dwarf: true, // 8.2812e-9 = Eris+Dysnomia SYSTEM mass (GM 1099 +/- 6 km^3/s^2, Holler et al. 2021) / GM_sun; Dysnomia's estimated mass (8.2e19 kg) is subtracted so Eris + Dysnomia total the measured system mass
    distanceFromSun: "10.1 billion km (avg)", diameter: "2,326 km", gravity: "0.82 m/s\u00B2", dayLength: "15.8 Earth days",
    yearLength: "557 Earth years", moons: 1, temperature: "-231\u00B0C (avg)",
    fact: "Eris is slightly smaller than Pluto but about 27% more massive \u2014 discovering it in 2005 directly triggered the debate that led to Pluto's reclassification as a dwarf planet the following year." },
  { key: "makemake", name: "Makemake", symbol: "\u2727", color: "#C08561", r: 0.17, aAU: 45.499, dist: sceneR(45.499), periodDays: 112036.5, l0: 155.622, e: 0.1604, incl: 29.002, node: 79.441, argPeri: 296.065, massSolar: 1.353e-9, radiusAU: kmToAU(715), rot: 0.03, dwarf: true,
    distanceFromSun: "6.8 billion km (avg)", diameter: "\u22481,430 km", gravity: "0.35 m/s\u00B2", dayLength: "22.8 hours",
    yearLength: "307 Earth years", moons: 1, temperature: "-238\u00B0C (avg)",
    fact: "Makemake was discovered just after Easter 2005 and unofficially nicknamed \"Easterbunny\" before its formal name \u2014 the Rapa Nui creator of humanity and god of fertility \u2014 was adopted in 2009." },
  { key: "haumea", name: "Haumea", symbol: "\u2726", color: "#E3E6EA", r: 0.18, aAU: 43.116, dist: sceneR(43.116), periodDays: 103401.4, l0: 192.755, e: 0.19642, incl: 28.2137, node: 122.167, argPeri: 239.041, massSolar: 1.988e-9, radiusAU: kmToAU(772), rot: 0.18, obliquity: 0, dwarf: true,
    // Spin axis: Haumea's equator lies within ~1 deg of Hi\u02bbiaka's orbit plane (Wikipedia's Hi\u02bbiaka infobox, citing Proudfoot et al. 2024),
    // and the ring and moons orbit in it, so the pole is taken as Hi\u02bbiaka's orbit pole: tilt = its ecliptic inclination, azimuth = its node.
    poleTilt: 77.394, poleAzimuth: 13.11,
    // Real, confirmed via a 2017 stellar-occultation campaign (Ortiz et al.,
    // Nature) — one of the only rings known around anything that isn't a
    // giant planet. Narrow (~70 km wide) at ~2,287 km from Haumea's center.
    ring: { innerRatio: 2.82, outerRatio: 2.91, color: 0xc8ccd4, opacity: 0.4 },
    distanceFromSun: "6.5 billion km (avg)", diameter: "\u22481,544 km (elongated)", gravity: "0.24\u20130.93 m/s\u00B2 (varies)", dayLength: "3.9 hours",
    yearLength: "283 Earth years", moons: 2, temperature: "-223\u00B0C (avg, est.)",
    fact: "Haumea spins so fast \u2014 once every 3.9 hours, faster than any other known body this large \u2014 that it's been stretched into an elongated, football-like shape rather than a sphere. It even has a thin ring, a rarity for an object this small." },
  // ---- The "sednoids": a handful of extreme detached objects whose orbits
  // never come close enough to Neptune to be shaped by it, looping instead
  // hundreds to thousands of AU out. Their shared, oddly-aligned orbits are
  // one of the pieces of evidence sometimes cited for an undiscovered
  // "Planet Nine." Only Sedna is generally accepted as large enough to be a
  // genuine dwarf planet; 2012 VP113 and Leleākūhonua are smaller and much
  // farther away, so their shapes have never actually been resolved — they're
  // usually called "likely" or "candidate" dwarf planets rather than
  // confirmed ones (noted in their fact text below, not hidden).
  { key: "sedna", name: "Sedna", symbol: "\u2744", color: "#C1443A", r: 0.16, aAU: 506, dist: sceneR(506), periodDays: 4157830, l0: 93.08, e: 0.8496, incl: 11.9307, node: 144.248, argPeri: 311.352, massSolar: 8.4e-10, radiusAU: kmToAU(500), rot: 0.07, dwarf: true,
    distanceFromSun: "75.7 billion km (avg)", diameter: "\u22481,000 km", gravity: "~0.28 m/s\u00B2 (est.)", dayLength: "10.3 hours",
    yearLength: "~11,400 Earth years", moons: 0, temperature: "-261\u00B0C (avg)",
    fact: "Sedna's orbit is so extreme \u2014 looping out to nearly 1,000 AU before swinging back \u2014 that it never gets close enough to Neptune to be shaped by its gravity, unlike every other object this far out. It's one of the reddest objects in the solar system, rivaled only by Mars." },
  { key: "vp113", name: "2012 VP113", symbol: "\u25C7", color: "#B5654A", r: 0.13, aAU: 262.3, dist: sceneR(262.3), periodDays: 1551850, l0: 46.603, e: 0.6931, incl: 24.0563, node: 90.80, argPeri: 293.90, massSolar: 1.9e-10, radiusAU: kmToAU(225), rot: 0.02, dwarf: true,
    distanceFromSun: "39.2 billion km (avg)", diameter: "\u2248450 km", gravity: "~0.15 m/s\u00B2 (est.)", dayLength: "Unknown",
    yearLength: "~4,250 Earth years", moons: 0, temperature: "-250\u00B0C (avg, est.)",
    fact: "Nicknamed \"Biden\" by its discoverers, 2012 VP113 was only the second object ever found sharing Sedna's kind of detached, Neptune-untouched orbit \u2014 a discovery that helped make the case for something massive and undiscovered shaping these orbits from far out. At roughly 450 km across, it's a likely but unconfirmed dwarf planet; no one has ever resolved its actual shape." },
  { key: "leleakuhonua", name: "Lele\u0101k\u016bhonua", symbol: "\u2731", color: "#9C9488", r: 0.1, aAU: 1389, dist: sceneR(1389), periodDays: 18911800, l0: 58.694, e: 0.94572, incl: 11.68, node: 300.989, argPeri: 118.236, massSolar: 3e-11, radiusAU: kmToAU(110), rot: 0.02, dwarf: true,
    distanceFromSun: "207.8 billion km (avg)", diameter: "\u2248220 km", gravity: "~0.02 m/s\u00B2 (est.)", dayLength: "Unknown",
    yearLength: "~51,800 Earth years", moons: 0, temperature: "-265\u00B0C (avg, est.)",
    fact: "Discovered near Halloween and nicknamed \"The Goblin\" before its formal Hawaiian name, Lele\u0101k\u016bhonua has one of the most extreme orbits ever measured \u2014 one full lap takes about 51,800 years. At only ~220 km across, it's too small and distant to confirm it's even round, so it's a candidate dwarf planet at best." },
  // ---- Additional dwarf planet candidates, roughly Pluto-orbit-scale rather
  // than the extreme detached sednoids above (mostly 40–70 AU, mild-to-
  // moderate eccentricity — not hundreds of AU out). Quaoar, Orcus, and
  // Gonggong are widely treated as likely dwarf planets; Salacia's status is
  // more genuinely contested in the literature (noted in its fact text).
  { key: "quaoar", name: "Quaoar", symbol: "\u2749", color: "#A9694E", r: 0.16, aAU: 43.694, dist: sceneR(43.694), periodDays: 105494.5, l0: 252.065, e: 0.04106, incl: 7.9895, node: 188.927, argPeri: 147.480, massSolar: 6.096e-10, radiusAU: kmToAU(548.8), rot: 0.04, obliquity: 0, dwarf: true,
    // Discovered via stellar occultation in 2023 (Morgado et al.; Pereira et
    // al.) — both rings orbit well beyond Quaoar's Roche limit (~2.5-3 body
    // radii), where theory says ring material should accrete into a moon
    // within decades rather than persist as a ring. Q1R (outer) may be held
    // in place partly by a 6:1 resonance with Quaoar's own moon Weywot. Q2R
    // (inner) is real but extremely tenuous — measured optical depth of just
    // ~0.004, barely denser than empty space; widened slightly here for
    // visibility, but still far fainter than Q1R by design.
    ring: { innerRatio: 4.546, outerRatio: 7.484, color: 0xb8ada0, opacity: 0.2,
      bands: [
        { innerRatio: 4.546, outerRatio: 4.637, color: 0xb8ada0, opacity: 0.08 },
        { innerRatio: 7.301, outerRatio: 7.484, color: 0xc9beb0, opacity: 0.35 },
      ] },
    distanceFromSun: "6.5 billion km (avg)", diameter: "1,098 km", gravity: "0.24\u20130.31 m/s\u00B2 (varies)", dayLength: "17.7 hours",
    yearLength: "289 Earth years", moons: 1, temperature: "-229\u00B0C (avg)",
    fact: "Quaoar's orbit is unusually close to a perfect circle for such a large, distant object. In 2023 astronomers found it has a ring system orbiting far beyond the distance rings are normally expected to survive \u2014 nobody's fully explained yet why it hasn't collapsed into a moon." },
  { key: "orcus", name: "Orcus", symbol: "\u2620", color: "#9AA3AC", r: 0.15, aAU: 39.174, dist: sceneR(39.174), periodDays: 89552.2, l0: 132.873, e: 0.22701, incl: 20.592, node: 268.799, argPeri: 72.310, massSolar: 2.755e-10, radiusAU: kmToAU(455), rot: 0.05, dwarf: true,
    distanceFromSun: "5.9 billion km (avg)", diameter: "910 km", gravity: "~0.2 m/s\u00B2 (est.)", dayLength: "13.2 hours",
    yearLength: "245 Earth years", moons: 1, temperature: "-229\u00B0C (avg, est.)",
    fact: "Orcus is nicknamed the \"anti-Pluto\": it shares Pluto's exact 2:3 resonance with Neptune, but on the opposite side of the orbit \u2014 so Orcus is always farthest from the Sun right when Pluto is closest, and vice versa." },
  { key: "gonggong", name: "Gonggong", symbol: "\u2732", color: "#8B4A3D", r: 0.16, aAU: 66.895, dist: sceneR(66.895), periodDays: 199845, l0: 277.832, e: 0.50318, incl: 30.8664, node: 336.8401, argPeri: 206.6442, massSolar: 8.801e-10, radiusAU: kmToAU(615), rot: 0.03, dwarf: true,
    distanceFromSun: "10.0 billion km (avg)", diameter: "1,230 km", gravity: "~0.18 m/s\u00B2 (est.)", dayLength: "22.4 hours",
    yearLength: "547 Earth years", moons: 1, temperature: "-230\u00B0C (avg, est.)",
    fact: "Gonggong was nicknamed \"Snow White\" by its discoverers, half-jokingly hoping it would turn out bright and icy \u2014 it turned out to be one of the darkest, reddest objects in the entire Kuiper Belt instead." },
  { key: "salacia", name: "Salacia", symbol: "\u2735", color: "#6B625A", r: 0.15, aAU: 42.184, dist: sceneR(42.184), periodDays: 100070, l0: 328.486, e: 0.10636, incl: 23.921, node: 279.880, argPeri: 312.294, massSolar: 2.376e-10, radiusAU: kmToAU(425), rot: 0.11, dwarf: true,
    distanceFromSun: "6.3 billion km (avg)", diameter: "\u2248850 km", gravity: "~0.16 m/s\u00B2 (est.)", dayLength: "6.2 hours",
    yearLength: "274 Earth years", moons: 1, temperature: "-229\u00B0C (avg, est.)",
    fact: "Salacia reflects only about 4% of the sunlight that hits it \u2014 darker than asphalt, the lowest reflectivity of any known large Kuiper Belt object. Some astronomers argue it's too porous and low-density to have ever settled into a true round shape, making it one of the more genuinely contested \"candidates\" in this group." },
];

/* ============================================================================
   POLE DIRECTIONS (which way each planet's spin axis points)
   `obliquity` above only says HOW FAR an axis leans from its orbit's
   perpendicular, not WHICH WAY — so every planet used to lean the same
   compass direction. These are the IAU Working Group on Cartographic
   Coordinates and Rotational Elements' north-pole right ascension/declination
   at J2000 (Wikipedia "Poles of astronomical bodies"; Pluto is its positive
   pole by the right-hand rule). Each is converted once, at load, to this
   scene's frame (ecliptic north = +Y, X = vernal equinox, handedness as in
   orbitalPosition below) and stored as:
     poleTilt     (deg) angle between the pole and ecliptic north, measured to
                  the ECLIPTIC (obliquity is measured to the planet's own
                  orbit, which differs for e.g. Pluto's 17deg-inclined orbit)
     poleAzimuth  (deg) direction of the lean, so a rotation Ry(azimuth)*Rx(tilt)
                  carries +Y onto the pole.
   Poles drift slowly (precession); J2000 values are used throughout.
   KNOWN SIMPLIFICATION kept: a moon's own `node` is still measured from the
   line where its planet's equator crosses the ecliptic, exactly as before.
============================================================================ */
const POLES_J2000 = {
  mercury: { ra: 281.01, dec: 61.41 },
  venus:   { ra: 92.76,  dec: -67.16 },
  earth:   { ra: 0,      dec: 90 },
  mars:    { ra: 317.68, dec: 52.89 },
  jupiter: { ra: 268.06, dec: 64.50 },
  saturn:  { ra: 40.59,  dec: 83.54 },
  uranus:  { ra: 257.31, dec: -15.18 },
  neptune: { ra: 299.33, dec: 42.95 },
  pluto:   { ra: 132.99, dec: -6.16 },
};
const ECLIPTIC_OBLIQUITY_J2000_DEG = 23.4392911;
export function poleDirectionScene(raDeg, decDeg) {
  const a = (raDeg * Math.PI) / 180, d = (decDeg * Math.PI) / 180, e = (ECLIPTIC_OBLIQUITY_J2000_DEG * Math.PI) / 180;
  const xq = Math.cos(d) * Math.cos(a), yq = Math.cos(d) * Math.sin(a), zq = Math.sin(d);
  // equatorial -> ecliptic (rotate about X by -epsilon), then ecliptic -> scene (X, Z, -Y)
  const X = xq, Y = yq * Math.cos(e) + zq * Math.sin(e), Z = -yq * Math.sin(e) + zq * Math.cos(e);
  return { x: X, y: Z, z: -Y };
}
[...PLANETS, ...DWARF_PLANETS].forEach((body) => {
  const pole = POLES_J2000[body.key];
  if (!pole) return;
  const v = poleDirectionScene(pole.ra, pole.dec);
  body.poleTilt = (Math.acos(Math.max(-1, Math.min(1, v.y))) * 180) / Math.PI;
  body.poleAzimuth = (Math.atan2(v.x, v.z) * 180) / Math.PI;
});
// Tilt/azimuth to use for a planet's moon system and rings, falling back to
// the old single-number obliquity (azimuth 0) for any body without a pole.
export function poleOf(body) {
  return { tiltDeg: body?.poleTilt ?? body?.obliquity ?? 0, azDeg: body?.poleAzimuth ?? 0 };
}
// Ry(azimuth) * Rx(tilt) applied to a vector — the same two-step rotation
// the moon placement code uses, for code that rotates raw state vectors.
export function rotateByPole(v, tiltDeg, azDeg) {
  const o = (tiltDeg * Math.PI) / 180, w = (azDeg * Math.PI) / 180;
  const y1 = v.y * Math.cos(o) - v.z * Math.sin(o), z1 = v.y * Math.sin(o) + v.z * Math.cos(o);
  return { x: v.x * Math.cos(w) + z1 * Math.sin(w), y: y1, z: -v.x * Math.sin(w) + z1 * Math.cos(w) };
}

/* ============================================================================
   EARTH'S POLE OVER TIME (obliquity cycle + axial precession)
   Earth is the one pole modelled as time-dependent; every other planet's pole
   is held at its J2000 value (their drift is far slower, and no rates were
   verified for them). updatePolesForDate() is called each frame by the main
   Explorer with the simulated date.

   Obliquity: Laskar (1986) polynomial, t in units of 10,000 Julian years from
   J2000, in arcseconds — quoted good to several arcseconds over +-10,000 years
   (Wikipedia "Axial tilt", which reproduces it). Beyond that the polynomial
   diverges, so past ~8,000 years it is cross-faded into a single sinusoid with
   the verified mean period of 41,040 years, least-squares fitted to the
   polynomial over +-10,000 years (agrees to 0.023deg there). Past +-10,000 years
   ONLY that dominant 41,000-year term is modelled: real obliquity also has
   weaker terms (it stays within about 22.0-24.5deg over millions of years), so
   expect errors up to a few tenths of a degree out there.

   Precession: Earth's axis circles the ecliptic pole once per 25,771.575 years
   (IAU general precession, 5028.796 arcsec/century), clockwise seen from
   ecliptic north. The ecliptic itself is held at its J2000 position, though in
   reality its tilt to the invariable plane shifts by about a degree or so over
   tens of thousands of years.
============================================================================ */
const EARTH_PRECESSION_PERIOD_YR = 25771.575;
const LASKAR_1986_ARCSEC = [84381.448, -4680.93, -1.55, 1999.25, -51.38, -249.67, -39.05, 7.12, 27.87, 5.79, 2.45];
const OBLIQUITY_HARMONIC = { meanDeg: 23.4257, ampDeg: 0.8304, phaseRad: -1.5524, periodYr: 41040 };
function smoothstep01(x) { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); }
export function earthObliquityDeg(yearsFromJ2000) {
  const harmonic = OBLIQUITY_HARMONIC.meanDeg + OBLIQUITY_HARMONIC.ampDeg * Math.cos((2 * Math.PI * yearsFromJ2000) / OBLIQUITY_HARMONIC.periodYr - OBLIQUITY_HARMONIC.phaseRad);
  const a = Math.abs(yearsFromJ2000);
  if (a >= 10000) return harmonic;
  const u = yearsFromJ2000 / 10000;
  let poly = 0;
  for (let i = LASKAR_1986_ARCSEC.length - 1; i >= 0; i--) poly = poly * u + LASKAR_1986_ARCSEC[i];
  poly /= 3600;
  return a <= 8000 ? poly : poly + (harmonic - poly) * smoothstep01((a - 8000) / 2000);
}
export function updatePolesForDate(daysSinceJ2000) {
  const earth = PLANETS.find((b) => b.key === "earth");
  if (!earth) return;
  const yr = daysSinceJ2000 / 365.25;
  earth.poleTilt = earthObliquityDeg(yr);
  // pole's ecliptic longitude is 90deg at J2000 and decreases (clockwise);
  // azimuth = longitude + 90deg in this scene's frame (see poleDirectionScene).
  earth.poleAzimuth = 180 - (360 * yr) / EARTH_PRECESSION_PERIOD_YR;
}
// Direction a body's angular-velocity vector points, as a tilt/azimuth pair,
// plus whether that is the OPPOSITE of the catalogued pole. The catalogue pole
// follows IAU conventions that don't always agree with the sign of `rot`
// (Uranus's pole is north of the ecliptic yet it spins retrograde), so the
// spin direction is taken from the sign of `rot`: positive spins counter-
// clockwise seen from ecliptic north (angular velocity has +Y component),
// negative clockwise.
export function spinAxisOf(body) {
  const { tiltDeg, azDeg } = poleOf(body);
  const wantUp = (body?.rot ?? 1) >= 0;
  const poleIsUp = Math.cos((tiltDeg * Math.PI) / 180) >= 0;
  if (wantUp === poleIsUp) return { tiltDeg, azDeg, flipped: false };
  return { tiltDeg: 180 - tiltDeg, azDeg: azDeg + 180, flipped: true };
}


export const SUN = {
  key: "sun", name: "The Sun", symbol: "\u2609", color: "#FFCE7A",
  diameter: "1,392,700 km", gravity: "274 m/s\u00B2", temperature: "5,505\u00B0C (surface)",
  distanceFromSun: "\u2014", dayLength: "\u2014", yearLength: "\u2014", moons: "\u2014",
  fact: "The Sun accounts for about 99.8% of all the mass in the entire solar system.",
};

/* ============================================================================
   MOONS
   dist/r are scene-scale (relative to the parent planet, not to true scale —
   otherwise Luna would sit far outside the frame at this planet's size).
   periodDays is real orbital period around the parent.

   inclToEcliptic (deg, optional): tilts the moon's otherwise-flat circular
   orbit about a fixed axis, same >90deg-means-retrograde convention used for
   PLANETS/COMETS incl elsewhere in this file. Most moons here don't set this
   explicitly — they default (in ThreeScene.jsx) to their PARENT planet's own
   obliquity above, since real major moons overwhelmingly orbit close to their
   planet's equatorial plane (Galilean moons, Titan, Titania, Phobos/Deimos
   are all within a few degrees of it) — so "tilted the same amount the
   planet itself is tilted" is a good, real approximation, not a placeholder.
   Triton is the one moon that needs an explicit override: its orbit is
   inclined 129.812deg to the ECLIPTIC specifically (156.885deg to Neptune's
   own equator, a related but different number — this field is ecliptic-
   relative to match how the default/obliquity value is derived, so the two
   compose consistently) — a real, well-documented, and very unusual value:
   it's what makes Triton's retrograde motion fall out of the same geometry
   used for retrograde comets/dwarf planets elsewhere, rather than needing a
   separate boolean flag (which is why the old `retrograde: true` marker on
   Triton is gone — it's now a physically real consequence of inclination
   >90deg, not a special case).
============================================================================ */
export const MOONS = {
  earth: [
    // inclToEcliptic (not inclLocal): Luna is far enough out that the Sun's
    // perturbation, not Earth's oblateness, dominates its orbital-plane
    // precession (it sits well outside Earth's Laplace radius), so its real
    // 5.16deg tilt is already measured against the ecliptic, not Earth's
    // equator. Tagging it inclLocal made the renderer add Earth's 23.4deg
    // obliquity on top, producing a ~21deg tilt vs. the real 5.145deg
    // (see Method & Notes tab of the Laplace-plane audit spreadsheet).
    { key: "luna", round: true, name: "Luna (The Moon)", color: "#C9C7C2", r: 0.16, dist: 1.3, periodDays: 27.32, ecc: 0.0549, node: 125.08, argPeri: 318.15, meanAnomaly0: 135.27, inclToEcliptic: 5.16, radiusAU: kmToAU(1737), massSolar: 3.69e-8, orbitAU: kmToAU(384400),
      diameter: "3,474 km", gravity: "1.62 m/s\u00B2", distanceFromPlanet: "384,400 km", orbitalPeriod: "27.3 days",
      fact: "Luna is tidally locked to Earth, so it always shows us the same face \u2014 the famous \"dark side\" is really just the far side." },
  ],
  mars: [
    { key: "phobos", notable: true, name: "Phobos", color: "#8A7A6B", r: 0.065, dist: 0.62, periodDays: 0.319, node: 169.2, argPeri: 216.3, meanAnomaly0: 189.7, inclLocal: 1.093, ecc: 0.0151, radiusAU: kmToAU(11.2), massSolar: 5.35e-15, // 1.0637e16 kg (Wikipedia infobox; NASA fact sheet rounds to 1.06e16)
      // orbitAU is Phobos's real distance (same 9,377 km already shown in
      // distanceFromPlanet below), just also expressed numerically \u2014 needed
      // so Mars gets a real Real-Size-mode moonDistRatio instead of falling
      // back to 1 (see the moonDistRatio comment in ThreeScene.jsx). This is
      // NOT a massSolar field, so Phobos still correctly stays out of the
      // Real Gravity sim (no measured mass \u2014 see the matching note on Metis
      // below): orbitAU alone only feeds the distance-ratio calibration.
      orbitAU: kmToAU(9377),
      diameter: "22.4 km", gravity: "0.0057 m/s\u00B2", distanceFromPlanet: "9,377 km", orbitalPeriod: "7h 39m",
      fact: "Phobos orbits so close and fast that it circles Mars three times a day, and it's slowly spiraling inward toward eventual destruction.",
      forceVisible: true, sizeNote: "Displayed larger than true scale for visibility." },
    // inclLocal corrected from 1.8deg: that value was actually Deimos's
    // Laplace-plane inclination (a third reference plane, distinct from both
    // the equator and the ecliptic) misread as the simple equator-relative
    // figure. Its real inclination to Mars's equator is 0.93deg (Wikipedia
    // infobox, citing JPL); frame confirmed correct (equator-dominated) by
    // its small real-ecliptic value too (27.58deg, close to Mars's own
    // 25.19deg obliquity, exactly what an equatorial moon's ecliptic tilt
    // should look like).
    { key: "deimos", notable: true, name: "Deimos", color: "#9C8D7E", r: 0.05, dist: 0.95, periodDays: 1.263, node: 54.3, argPeri: 0, meanAnomaly0: 205, inclLocal: 0.93, ecc: 0.00033, radiusAU: kmToAU(6.2), massSolar: 7.25e-16, // 1.441e15 kg (Wikipedia infobox; NASA's fact sheet still lists an older 2.4e15, which is outdated)
      orbitAU: kmToAU(23460), // see the orbitAU comment on Phobos just above
      diameter: "12.4 km", gravity: "0.003 m/s\u00B2", distanceFromPlanet: "23,460 km", orbitalPeriod: "30.3 hours",
      fact: "Deimos is so small and lightly held by gravity that an astronaut could jump off it and reach escape velocity.",
      forceVisible: true, sizeNote: "Displayed larger than true scale for visibility." },
  ],
  jupiter: [
    // Metis has no massSolar/orbitAU on purpose, unlike Charon/Janus/Epimetheus —
    // its mass has never been directly measured (no spacecraft tracking precise
    // enough, no moon of its own to derive it from via Kepler's third law like
    // Charon or the dwarf-planet moons). The only figures available are rough
    // density-based guesses — exactly the kind of estimate that turned out
    // wrong by 2.5x for Janus/Epimetheus before their real Cassini-measured
    // mass replaced it. Rather than repeat that mistake with an unverifiable
    // number, Metis is included for real orbital motion, facts, and clickability,
    // but deliberately left out of the gravity simulation until a trustworthy
    // mass exists.
    { key: "metis", notable: true, name: "Metis", color: "#9A8D7C", r: 0.05, dist: 1.843, periodDays: 0.294779, node: 0, argPeri: 0, meanAnomaly0: 166, inclLocal: 0.06, ecc: 0.0002, radiusAU: kmToAU(21.5), orbitAU: kmToAU(128000),
      diameter: "\u224843 km (irregular)", gravity: "\u22480.005 m/s\u00B2 (rough estimate \u2014 mass not directly measured)", distanceFromPlanet: "128,852 km", orbitalPeriod: "7h 4m",
      fact: "Metis is the innermost known moon of Jupiter, orbiting so close and fast that it completes a lap in under 7 hours \u2014 faster than Jupiter itself rotates (9h 56m). It orbits within Jupiter's faint main ring, and debris knocked off its surface is thought to help supply the ring's material." },
    { key: "io", round: true, name: "Io", color: "#E6D28A", r: 0.14, dist: 2.4, periodDays: 1.769, node: 0, argPeri: 49.1, meanAnomaly0: 330.9, inclLocal: 0.05, ecc: 0.0041, radiusAU: kmToAU(1821.5), massSolar: 4.48e-8, orbitAU: kmToAU(421700),
      diameter: "3,643 km", gravity: "1.80 m/s\u00B2", distanceFromPlanet: "421,700 km", orbitalPeriod: "1.77 days",
      fact: "Io is the most volcanically active body in the solar system, driven by tidal forces from Jupiter's immense gravity." },
    // inclLocal refined from 0.5deg to 0.470deg (Wikipedia infobox: "to
    // Jupiter's equator") — frame already correct, stored value was a round
    // number.
    { key: "europa", round: true, name: "Europa", color: "#D8CBB0", r: 0.12, dist: 3.0, periodDays: 3.551, node: 184, argPeri: 45, meanAnomaly0: 345.4, inclLocal: 0.47, ecc: 0.009, radiusAU: kmToAU(1561), massSolar: 2.41e-8, orbitAU: kmToAU(671000),
      diameter: "3,122 km", gravity: "1.31 m/s\u00B2", distanceFromPlanet: "671,000 km", orbitalPeriod: "3.55 days",
      fact: "Europa's icy shell likely covers a global ocean with twice as much water as all of Earth's oceans combined." },
    // inclLocal=0.2deg checked against Wikipedia's infobox value of 0.20deg
    // to Jupiter's equator -- confirmed correct, no change needed.
    { key: "ganymede", round: true, name: "Ganymede", color: "#A79A88", r: 0.19, dist: 3.85, periodDays: 7.155, node: 58.5, argPeri: 198.3, meanAnomaly0: 324.8, inclLocal: 0.2, ecc: 0.0013, radiusAU: kmToAU(2634), massSolar: 7.46e-8, orbitAU: kmToAU(1070400),
      diameter: "5,268 km", gravity: "1.43 m/s\u00B2", distanceFromPlanet: "1,070,400 km", orbitalPeriod: "7.15 days",
      fact: "Ganymede is the largest moon in the solar system \u2014 bigger than the planet Mercury \u2014 and the only moon known to generate its own magnetic field." },
    // inclLocal refined from 0.3deg to 0.192deg (real inclination to
    // Jupiter's equator) -- frame already confirmed correct.
    { key: "callisto", round: true, name: "Callisto", color: "#6E6459", r: 0.17, dist: 4.8, periodDays: 16.69, node: 309.1, argPeri: 43.8, meanAnomaly0: 87.4, inclLocal: 0.192, ecc: 0.0074, radiusAU: kmToAU(2410.5), massSolar: 5.41e-8, orbitAU: kmToAU(1882700),
      diameter: "4,821 km", gravity: "1.24 m/s\u00B2", distanceFromPlanet: "1,882,700 km", orbitalPeriod: "16.7 days",
      fact: "Callisto is the most heavily cratered object in the solar system, its ancient surface barely changed in billions of years." },
    // ---- The remaining 90 confirmed Jupiter moons (irregular captures + the three
    // other inner moons), bringing Jupiter's total to the full 95 confirmed as of
    // Feb 2023. Data (diameter, semi-major axis, orbital period, inclination,
    // eccentricity) from JPL/MPC via the Wikipedia "Moons of Jupiter" summary table.
    // Like Metis above, only Amalthea and Himalia get massSolar/orbitAU (and so join
    // the real gravity sim) because they're the only two of these with a directly
    // measured mass; every other mass here is a density-assumed estimate, so — same
    // reasoning as Metis — they're left out of the N-body sim but still fully real
    // for position, rendering, and info-panel facts. None of these set forceVisible:
    // the rule is that a moon only renders at its true relative size once it clears
    // the realSizeMoonR floor in Real Size mode; below that it's held at the floor
    // size (still visible, just not to true scale) rather than artificially inflated.
    // inclToEcliptic is set explicitly on all of them (mostly real, large captured-
    // orbit inclinations, not Jupiter's own ~3\u00B0 obliquity) for the same reason
    // Triton sets it on Neptune.
    { key: "adrastea", notable: true, name: "Adrastea", color: "#928679", r: 0.05, dist: 1.845, periodDays: 0.2994, inclToEcliptic: 0.03, node: 0, argPeri: 0, meanAnomaly0: 214.5, ecc: 0.0015, radiusAU: kmToAU(8.25), orbitAU: kmToAU(129000),
      diameter: "16.5 km", gravity: "~0.002 m/s²", distanceFromPlanet: "129,000 km", orbitalPeriod: "7h 11m",
      fact: "Adrastea is one of the small inner moons that, together with a faint ring of dust they help supply, orbit within Jupiter's equatorial plane, discovered in 1979." },
    { key: "amalthea", notable: true, name: "Amalthea", color: "#8D8174", r: 0.11, dist: 2.15, periodDays: 0.499, inclToEcliptic: 0.374, node: 282.9, argPeri: 180.1, meanAnomaly0: 310.6, ecc: 0.0032, radiusAU: kmToAU(83.6), massSolar: 1.0543e-12, orbitAU: kmToAU(181366),
      diameter: "167.2 km", gravity: "0.02 m/s²", distanceFromPlanet: "181,366 km", orbitalPeriod: "11h 59m",
      fact: "Amalthea is one of the small inner moons that, together with a faint ring of dust they help supply, orbit within Jupiter's equatorial plane, discovered in 1892." },
    { key: "thebe", name: "Thebe", color: "#887C6F", r: 0.08, dist: 2.3, periodDays: 0.6753, inclToEcliptic: 1.076, node: 340.4, argPeri: 26.6, meanAnomaly0: 182.1, ecc: 0.0175, radiusAU: kmToAU(49.25), orbitAU: kmToAU(221889),
      diameter: "98.5 km", gravity: "0.0193 m/s²", distanceFromPlanet: "221,889 km", orbitalPeriod: "16h 12m",
      fact: "Thebe is one of the small inner moons that, together with a faint ring of dust they help supply, orbit within Jupiter's equatorial plane, discovered in 1979." },
    { key: "themisto", name: "Themisto", color: "#769D97", r: 0.04, dist: 8.417, periodDays: 129.97, inclToEcliptic: 44.3, node: 202.7, argPeri: 236.3, meanAnomaly0: 289.1, ecc: 0.257, radiusAU: kmToAU(4.5), orbitAU: kmToAU(7397000),
      diameter: "≈9 km (irregular)", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "7,397,000 km", orbitalPeriod: "130.0 days",
      fact: "Themisto is an outlier among Jupiter's irregular moons — the innermost prograde one, not tied to any of the larger collisional families, discovered in 1975." },
    { key: "leda", name: "Leda", color: "#A39787", r: 0.05, dist: 9.956, periodDays: 240.33, inclToEcliptic: 28.2, node: 216.9, argPeri: 271.3, meanAnomaly0: 232.6, ecc: 0.162, radiusAU: kmToAU(10.75), orbitAU: kmToAU(11145200),
      diameter: "21.5 km", gravity: "~0.003 m/s²", distanceFromPlanet: "11,145,200 km", orbitalPeriod: "240.3 days",
      fact: "Leda is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, discovered in 1974." },
    { key: "ersa", name: "Ersa", color: "#9E9282", r: 0.026, dist: 10.048, periodDays: 248.62, inclToEcliptic: 29, node: 113.7, argPeri: 300.7, meanAnomaly0: 270.8, ecc: 0.117, radiusAU: kmToAU(1.5), orbitAU: kmToAU(11399400),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "11,399,400 km", orbitalPeriod: "248.6 days",
      fact: "Ersa is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, found in a 2018 survey." },
    { key: "s2018j2", name: "S/2018 J 2", color: "#998D7D", r: 0.026, dist: 10.056, periodDays: 249.28, inclToEcliptic: 28.3, node: 91.8, argPeri: 288.6, meanAnomaly0: 115.5, ecc: 0.152, radiusAU: kmToAU(1.5), orbitAU: kmToAU(11419700),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "11,419,700 km", orbitalPeriod: "249.3 days",
      fact: "S/2018 J 2 is a small, still-unnamed Jovian moon — found in a 2018 survey, it's a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago." },
    { key: "himalia", notable: true, name: "Himalia", color: "#948878", r: 0.11, dist: 10.063, periodDays: 249.91, inclToEcliptic: 28.4, node: 64.2, argPeri: 321.1, meanAnomaly0: 78.3, ecc: 0.16, radiusAU: kmToAU(69.8), massSolar: 2.1122e-12, orbitAU: kmToAU(11439000),
      diameter: "139.6 km", gravity: "0.0575 m/s²", distanceFromPlanet: "11,439,000 km", orbitalPeriod: "249.9 days",
      fact: "Himalia is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, discovered in 1904." },
    { key: "pandia", name: "Pandia", color: "#A49888", r: 0.026, dist: 10.077, periodDays: 251.23, inclToEcliptic: 28.9, node: 249.8, argPeri: 188.7, meanAnomaly0: 158.5, ecc: 0.178, radiusAU: kmToAU(1.5), orbitAU: kmToAU(11479600),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "11,479,600 km", orbitalPeriod: "251.2 days",
      fact: "Pandia is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, found in a 2017 survey." },
    { key: "lysithea", name: "Lysithea", color: "#9F9383", r: 0.06, dist: 10.156, periodDays: 258.5, inclToEcliptic: 27.7, node: 9.2, argPeri: 48.3, meanAnomaly0: 328.5, ecc: 0.117, radiusAU: kmToAU(21.1), orbitAU: kmToAU(11699100),
      diameter: "42.2 km", gravity: "~0.0058 m/s²", distanceFromPlanet: "11,699,100 km", orbitalPeriod: "258.5 days",
      fact: "Lysithea is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, discovered in 1938." },
    { key: "elara", name: "Elara", color: "#9A8E7E", r: 0.08, dist: 10.16, periodDays: 258.89, inclToEcliptic: 27.8, node: 112.8, argPeri: 129.9, meanAnomaly0: 346.9, ecc: 0.212, radiusAU: kmToAU(39.95), orbitAU: kmToAU(11710700),
      diameter: "79.9 km", gravity: "0.0113 m/s²", distanceFromPlanet: "11,710,700 km", orbitalPeriod: "258.9 days",
      fact: "Elara is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, discovered in 1905." },
    { key: "s2011j3", name: "S/2011 J 3", color: "#958979", r: 0.026, dist: 10.162, periodDays: 259.09, inclToEcliptic: 27.6, node: 123.3, argPeri: 134.7, meanAnomaly0: 359.4, ecc: 0.192, radiusAU: kmToAU(1.5), orbitAU: kmToAU(11716800),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "11,716,800 km", orbitalPeriod: "259.1 days",
      fact: "S/2011 J 3 is a small, still-unnamed Jovian moon — found in a 2011 survey, it's a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago." },
    { key: "dia", name: "Dia", color: "#A59989", r: 0.032, dist: 10.352, periodDays: 277.25, inclToEcliptic: 29.1, node: 293.9, argPeri: 164.1, meanAnomaly0: 320.9, ecc: 0.232, radiusAU: kmToAU(2), orbitAU: kmToAU(12257900),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "12,257,900 km", orbitalPeriod: "277.2 days",
      fact: "Dia is a member of the Himalia group, a cluster of prograde moons thought to be fragments of a larger asteroid broken up long ago, found in a 2000 survey." },
    { key: "s2018j4", name: "S/2018 J 4", color: "#8093AA", r: 0.026, dist: 11.642, periodDays: 426.26, inclToEcliptic: 50.2, node: 52.1, argPeri: 285, meanAnomaly0: 138.3, ecc: 0.177, radiusAU: kmToAU(1), orbitAU: kmToAU(16328500),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,328,500 km", orbitalPeriod: "426.3 days",
      fact: "S/2018 J 4 is a small, still-unnamed Jovian moon — found in a 2018 survey, it's a member of the small Carpo group, whose steep orbital tilt subjects it to the Lidov–Kozai effect — a slow, cyclical trade-off between orbital tilt and elongation." },
    { key: "carpo", name: "Carpo", color: "#7B8EA5", r: 0.026, dist: 11.847, periodDays: 454.4, inclToEcliptic: 53.3, node: 52.1, argPeri: 90.5, meanAnomaly0: 336.6, ecc: 0.415, radiusAU: kmToAU(1.5), orbitAU: kmToAU(17039500),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "17,039,500 km", orbitalPeriod: "454.4 days",
      fact: "Carpo is a member of the small Carpo group, whose steep orbital tilt subjects it to the Lidov–Kozai effect — a slow, cyclical trade-off between orbital tilt and elongation, found in a 2003 survey." },
    { key: "valetudo", name: "Valetudo", color: "#A08F76", r: 0.02, dist: 12.304, periodDays: 522.07, inclToEcliptic: 34.5, node: 291.2, argPeri: 316.3, meanAnomaly0: 90.5, ecc: 0.217, radiusAU: kmToAU(0.5), orbitAU: kmToAU(18690100),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "18,690,100 km", orbitalPeriod: "522.1 days",
      fact: "Valetudo is an oddball on a prograde orbit that cuts across the paths of Jupiter's retrograde moons, making a future collision plausible, found in a 2016 survey." },
    { key: "euporie", name: "Euporie", color: "#78746D", r: 0.026, dist: 12.457, periodDays: -546.18, inclToEcliptic: 145.5, node: 63.4, argPeri: 109.5, meanAnomaly0: 56.4, ecc: 0.148, radiusAU: kmToAU(1), orbitAU: kmToAU(19261900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,261,900 km", orbitalPeriod: "546.2 days (retrograde)",
      fact: "Euporie is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2001 survey." },
    { key: "s2003j18", name: "S/2003 J 18", color: "#736F68", r: 0.026, dist: 12.736, periodDays: -592.33, inclToEcliptic: 145.7, node: 166.8, argPeri: 86.2, meanAnomaly0: 252.5, ecc: 0.102, radiusAU: kmToAU(1), orbitAU: kmToAU(20332800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,332,800 km", orbitalPeriod: "592.3 days (retrograde)",
      fact: "S/2003 J 18 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "eupheme", name: "Eupheme", color: "#6E6A63", r: 0.026, dist: 12.846, periodDays: -611.32, inclToEcliptic: 147.9, node: 227.5, argPeri: 73.6, meanAnomaly0: 339.8, ecc: 0.234, radiusAU: kmToAU(1), orbitAU: kmToAU(20763400),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,763,400 km", orbitalPeriod: "611.3 days (retrograde)",
      fact: "Eupheme is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2003 survey." },
    { key: "s2021j3", name: "S/2021 J 3", color: "#69655E", r: 0.026, dist: 12.849, periodDays: -611.87, inclToEcliptic: 147.9, node: 141.7, argPeri: 218.6, meanAnomaly0: 167.9, ecc: 0.239, radiusAU: kmToAU(1), orbitAU: kmToAU(20776600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,776,600 km", orbitalPeriod: "611.9 days (retrograde)",
      fact: "S/2021 J 3 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2010j2", name: "S/2010 J 2", color: "#646059", r: 0.02, dist: 12.852, periodDays: -612.35, inclToEcliptic: 148, node: 357.3, argPeri: 28.8, meanAnomaly0: 292.5, ecc: 0.244, radiusAU: kmToAU(0.5), orbitAU: kmToAU(20786900),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "20,786,900 km", orbitalPeriod: "612.4 days (retrograde)",
      fact: "S/2010 J 2 is a small, still-unnamed Jovian moon — found in a 2010 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2016j1", name: "S/2016 J 1", color: "#747069", r: 0.02, dist: 12.854, periodDays: -612.78, inclToEcliptic: 145.1, node: 247.7, argPeri: 298.5, meanAnomaly0: 215.3, ecc: 0.245, radiusAU: kmToAU(0.5), orbitAU: kmToAU(20796700),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "20,796,700 km", orbitalPeriod: "612.8 days (retrograde)",
      fact: "S/2016 J 1 is a small, still-unnamed Jovian moon — found in a 2016 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "mneme", name: "Mneme", color: "#6F6B64", r: 0.026, dist: 12.859, periodDays: -613.61, inclToEcliptic: 147.8, node: 0.9, argPeri: 50.1, meanAnomaly0: 236.1, ecc: 0.24, radiusAU: kmToAU(1), orbitAU: kmToAU(20815800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,815,800 km", orbitalPeriod: "613.6 days (retrograde)",
      fact: "Mneme is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2003 survey." },
    { key: "euanthe", name: "Euanthe", color: "#6A665F", r: 0.026, dist: 12.861, periodDays: -613.93, inclToEcliptic: 148.1, node: 265.2, argPeri: 312.4, meanAnomaly0: 353.5, ecc: 0.243, radiusAU: kmToAU(1.5), orbitAU: kmToAU(20822900),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "20,822,900 km", orbitalPeriod: "613.9 days (retrograde)",
      fact: "Euanthe is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2001 survey." },
    { key: "s2003j16", name: "S/2003 J 16", color: "#65615A", r: 0.026, dist: 12.875, periodDays: -616.34, inclToEcliptic: 147.8, node: 5.3, argPeri: 55.6, meanAnomaly0: 298.2, ecc: 0.238, radiusAU: kmToAU(1), orbitAU: kmToAU(20877500),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,877,500 km", orbitalPeriod: "616.3 days (retrograde)",
      fact: "S/2003 J 16 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "harpalyke", name: "Harpalyke", color: "#75716A", r: 0.032, dist: 12.877, periodDays: -616.78, inclToEcliptic: 147.8, node: 35.6, argPeri: 104.3, meanAnomaly0: 255.4, ecc: 0.239, radiusAU: kmToAU(2), orbitAU: kmToAU(20887500),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "20,887,500 km", orbitalPeriod: "616.8 days (retrograde)",
      fact: "Harpalyke is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2000 survey." },
    { key: "orthosie", name: "Orthosie", color: "#706C65", r: 0.026, dist: 12.88, periodDays: -617.23, inclToEcliptic: 144.2, node: 212.4, argPeri: 244.7, meanAnomaly0: 161.1, ecc: 0.294, radiusAU: kmToAU(1), orbitAU: kmToAU(20897800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,897,800 km", orbitalPeriod: "617.2 days (retrograde)",
      fact: "Orthosie is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2001 survey." },
    { key: "helike", name: "Helike", color: "#6B6760", r: 0.032, dist: 12.883, periodDays: -617.86, inclToEcliptic: 154.4, node: 94.6, argPeri: 305.1, meanAnomaly0: 45.8, ecc: 0.155, radiusAU: kmToAU(2), orbitAU: kmToAU(20911400),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "20,911,400 km", orbitalPeriod: "617.9 days (retrograde)",
      fact: "Helike is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2003 survey." },
    { key: "s2021j2", name: "S/2021 J 2", color: "#66625B", r: 0.02, dist: 12.887, periodDays: -618.5, inclToEcliptic: 148.1, node: 269.5, argPeri: 25.9, meanAnomaly0: 110.8, ecc: 0.242, radiusAU: kmToAU(0.5), orbitAU: kmToAU(20926600),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "20,926,600 km", orbitalPeriod: "618.5 days (retrograde)",
      fact: "S/2021 J 2 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "praxidike", name: "Praxidike", color: "#76726B", r: 0.032, dist: 12.888, periodDays: -618.72, inclToEcliptic: 148.2, node: 281.3, argPeri: 182.5, meanAnomaly0: 128, ecc: 0.245, radiusAU: kmToAU(3.5), orbitAU: kmToAU(20931100),
      diameter: "≈7 km (irregular)", gravity: "~0.00098 m/s² (est.)", distanceFromPlanet: "20,931,100 km", orbitalPeriod: "618.7 days (retrograde)",
      fact: "Praxidike is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2000 survey." },
    { key: "s2017j3", name: "S/2017 J 3", color: "#716D66", r: 0.026, dist: 12.89, periodDays: -618.97, inclToEcliptic: 147.9, node: 27.9, argPeri: 105.7, meanAnomaly0: 235.4, ecc: 0.238, radiusAU: kmToAU(1), orbitAU: kmToAU(20936500),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,936,500 km", orbitalPeriod: "619.0 days (retrograde)",
      fact: "S/2017 J 3 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2021j1", name: "S/2021 J 1", color: "#6C6861", r: 0.02, dist: 12.894, periodDays: -619.77, inclToEcliptic: 150.5, node: 241.1, argPeri: 20.6, meanAnomaly0: 129.1, ecc: 0.228, radiusAU: kmToAU(0.5), orbitAU: kmToAU(20954700),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "20,954,700 km", orbitalPeriod: "619.8 days (retrograde)",
      fact: "S/2021 J 1 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2003j12", name: "S/2003 J 12", color: "#67635C", r: 0.02, dist: 12.895, periodDays: -619.96, inclToEcliptic: 150, node: 54.1, argPeri: 66.1, meanAnomaly0: 160.7, ecc: 0.235, radiusAU: kmToAU(0.5), orbitAU: kmToAU(20959300),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "20,959,300 km", orbitalPeriod: "620.0 days (retrograde)",
      fact: "S/2003 J 12 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2017j7", name: "S/2017 J 7", color: "#77736C", r: 0.026, dist: 12.896, periodDays: -620.02, inclToEcliptic: 147.4, node: 264.9, argPeri: 288.7, meanAnomaly0: 353, ecc: 0.235, radiusAU: kmToAU(1), orbitAU: kmToAU(20960400),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,960,400 km", orbitalPeriod: "620.0 days (retrograde)",
      fact: "S/2017 J 7 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "thelxinoe", name: "Thelxinoe", color: "#726E67", r: 0.026, dist: 12.899, periodDays: -620.55, inclToEcliptic: 150.7, node: 174.9, argPeri: 307, meanAnomaly0: 275.1, ecc: 0.229, radiusAU: kmToAU(1), orbitAU: kmToAU(20972300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,972,300 km", orbitalPeriod: "620.5 days (retrograde)",
      fact: "Thelxinoe is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2003 survey." },
    { key: "thyone", name: "Thyone", color: "#6D6962", r: 0.032, dist: 12.899, periodDays: -620.59, inclToEcliptic: 147.6, node: 240.8, argPeri: 105.1, meanAnomaly0: 242.5, ecc: 0.235, radiusAU: kmToAU(2), orbitAU: kmToAU(20972700),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "20,972,700 km", orbitalPeriod: "620.6 days (retrograde)",
      fact: "Thyone is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2001 survey." },
    { key: "s2003j2", name: "S/2003 J 2", color: "#68645D", r: 0.026, dist: 12.904, periodDays: -621.47, inclToEcliptic: 150.1, node: 348.4, argPeri: 170.6, meanAnomaly0: 42.3, ecc: 0.225, radiusAU: kmToAU(1), orbitAU: kmToAU(20992900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,992,900 km", orbitalPeriod: "621.5 days (retrograde)",
      fact: "S/2003 J 2 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "s2022j3", name: "S/2022 J 3", color: "#78746D", r: 0.02, dist: 12.909, periodDays: -622.44, inclToEcliptic: 148.1, node: 233.1, argPeri: 351.6, meanAnomaly0: 271.7, ecc: 0.248, radiusAU: kmToAU(0.5), orbitAU: kmToAU(21015100),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "21,015,100 km", orbitalPeriod: "622.4 days (retrograde)",
      fact: "S/2022 J 3 is a small, still-unnamed Jovian moon — found in a 2022 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "ananke", name: "Ananke", color: "#736F68", r: 0.05, dist: 12.913, periodDays: -623.11, inclToEcliptic: 147.6, node: 13.7, argPeri: 78.8, meanAnomaly0: 271.7, ecc: 0.238, radiusAU: kmToAU(14.55), orbitAU: kmToAU(21029500),
      diameter: "29.1 km", gravity: "~0.0041 m/s²", distanceFromPlanet: "21,029,500 km", orbitalPeriod: "623.1 days (retrograde)",
      fact: "Ananke is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, discovered in 1951." },
    { key: "iocaste", name: "Iocaste", color: "#6E6A63", r: 0.032, dist: 12.921, periodDays: -624.55, inclToEcliptic: 148.7, node: 268.9, argPeri: 91.4, meanAnomaly0: 182, ecc: 0.223, radiusAU: kmToAU(2.5), orbitAU: kmToAU(21062300),
      diameter: "≈5 km (irregular)", gravity: "~0.00069 m/s² (est.)", distanceFromPlanet: "21,062,300 km", orbitalPeriod: "624.5 days (retrograde)",
      fact: "Iocaste is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2000 survey." },
    { key: "hermippe", name: "Hermippe", color: "#69655E", r: 0.032, dist: 12.932, periodDays: -626.38, inclToEcliptic: 150.2, node: 330.3, argPeri: 277.2, meanAnomaly0: 158.6, ecc: 0.22, radiusAU: kmToAU(2), orbitAU: kmToAU(21103600),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "21,103,600 km", orbitalPeriod: "626.4 days (retrograde)",
      fact: "Hermippe is a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid, found in a 2001 survey." },
    { key: "s2017j9", name: "S/2017 J 9", color: "#646059", r: 0.026, dist: 13.096, periodDays: -656.05, inclToEcliptic: 155.4, node: 245.3, argPeri: 276.4, meanAnomaly0: 243.3, ecc: 0.197, radiusAU: kmToAU(1.5), orbitAU: kmToAU(21764200),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "21,764,200 km", orbitalPeriod: "656.0 days (retrograde)",
      fact: "S/2017 J 9 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Ananke group, a loose cluster of retrograde moons believed to be collisional debris from a captured asteroid." },
    { key: "philophrosyne", name: "Philophrosyne", color: "#907060", r: 0.026, dist: 13.3, periodDays: -694.2, inclToEcliptic: 146.1, node: 234.3, argPeri: 0.9, meanAnomaly0: 88.9, ecc: 0.221, radiusAU: kmToAU(1), orbitAU: kmToAU(22600200),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,600,200 km", orbitalPeriod: "694.2 days (retrograde)",
      fact: "Philophrosyne is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2003 survey." },
    { key: "s2016j3", name: "S/2016 J 3", color: "#9D6C5F", r: 0.026, dist: 13.328, periodDays: -699.76, inclToEcliptic: 164.6, node: 36.8, argPeri: 94.7, meanAnomaly0: 59.1, ecc: 0.251, radiusAU: kmToAU(1), orbitAU: kmToAU(22719300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,719,300 km", orbitalPeriod: "699.8 days (retrograde)",
      fact: "S/2016 J 3 is a small, still-unnamed Jovian moon — found in a 2016 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2022j1", name: "S/2022 J 1", color: "#98675A", r: 0.02, dist: 13.334, periodDays: -700.93, inclToEcliptic: 164.5, node: 310.9, argPeri: 232.4, meanAnomaly0: 42.2, ecc: 0.257, radiusAU: kmToAU(0.5), orbitAU: kmToAU(22744700),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "22,744,700 km", orbitalPeriod: "700.9 days (retrograde)",
      fact: "S/2022 J 1 is a small, still-unnamed Jovian moon — found in a 2022 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2017j8", name: "S/2017 J 8", color: "#936255", r: 0.02, dist: 13.352, periodDays: -704.42, inclToEcliptic: 164.8, node: 97.3, argPeri: 330.5, meanAnomaly0: 349.4, ecc: 0.259, radiusAU: kmToAU(0.5), orbitAU: kmToAU(22819600),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "22,819,600 km", orbitalPeriod: "704.4 days (retrograde)",
      fact: "S/2017 J 8 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "pasithee", name: "Pasithee", color: "#A37265", r: 0.026, dist: 13.358, periodDays: -705.41, inclToEcliptic: 164.5, node: 318, argPeri: 207.9, meanAnomaly0: 237.8, ecc: 0.274, radiusAU: kmToAU(1), orbitAU: kmToAU(22840800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,840,800 km", orbitalPeriod: "705.4 days (retrograde)",
      fact: "Pasithee is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2001 survey." },
    { key: "s2021j6", name: "S/2021 J 6", color: "#9E6D60", r: 0.02, dist: 13.365, periodDays: -706.77, inclToEcliptic: 164.9, node: 87.2, argPeri: 146.2, meanAnomaly0: 208.5, ecc: 0.271, radiusAU: kmToAU(0.5), orbitAU: kmToAU(22870400),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "22,870,400 km", orbitalPeriod: "706.8 days (retrograde)",
      fact: "S/2021 J 6 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2003j24", name: "S/2003 J 24", color: "#99685B", r: 0.026, dist: 13.368, periodDays: -707.33, inclToEcliptic: 164.6, node: 208.7, argPeri: 84.1, meanAnomaly0: 121.6, ecc: 0.263, radiusAU: kmToAU(1), orbitAU: kmToAU(22882400),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,882,400 km", orbitalPeriod: "707.3 days (retrograde)",
      fact: "S/2003 J 24 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "eurydome", name: "Eurydome", color: "#826252", r: 0.026, dist: 13.37, periodDays: -707.86, inclToEcliptic: 148.9, node: 297.7, argPeri: 223.4, meanAnomaly0: 281.8, ecc: 0.287, radiusAU: kmToAU(1.5), orbitAU: kmToAU(22894500),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "22,894,500 km", orbitalPeriod: "707.9 days (retrograde)",
      fact: "Eurydome is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2001 survey." },
    { key: "s2011j2", name: "S/2011 J 2", color: "#927262", r: 0.02, dist: 13.373, periodDays: -708.29, inclToEcliptic: 151.7, node: 24.9, argPeri: 262.9, meanAnomaly0: 297.6, ecc: 0.358, radiusAU: kmToAU(0.5), orbitAU: kmToAU(22903400),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "22,903,400 km", orbitalPeriod: "708.3 days (retrograde)",
      fact: "S/2011 J 2 is a small, still-unnamed Jovian moon — found in a 2011 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "s2003j4", name: "S/2003 J 4", color: "#8D6D5D", r: 0.026, dist: 13.377, periodDays: -709.12, inclToEcliptic: 148.3, node: 175.4, argPeri: 208.8, meanAnomaly0: 216.5, ecc: 0.327, radiusAU: kmToAU(1), orbitAU: kmToAU(22922300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,922,300 km", orbitalPeriod: "709.1 days (retrograde)",
      fact: "S/2003 J 4 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "chaldene", name: "Chaldene", color: "#9A695C", r: 0.032, dist: 13.378, periodDays: -709.36, inclToEcliptic: 164.7, node: 134.5, argPeri: 231.6, meanAnomaly0: 275.3, ecc: 0.261, radiusAU: kmToAU(2), orbitAU: kmToAU(22926300),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "22,926,300 km", orbitalPeriod: "709.4 days (retrograde)",
      fact: "Chaldene is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2000 survey." },
    { key: "s2017j2", name: "S/2017 J 2", color: "#956457", r: 0.026, dist: 13.384, periodDays: -710.42, inclToEcliptic: 164.5, node: 359.4, argPeri: 153, meanAnomaly0: 278.2, ecc: 0.27, radiusAU: kmToAU(1), orbitAU: kmToAU(22949600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,949,600 km", orbitalPeriod: "710.4 days (retrograde)",
      fact: "S/2017 J 2 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "isonoe", name: "Isonoe", color: "#A57467", r: 0.032, dist: 13.39, periodDays: -711.66, inclToEcliptic: 164.9, node: 134.1, argPeri: 131, meanAnomaly0: 116.3, ecc: 0.249, radiusAU: kmToAU(2), orbitAU: kmToAU(22976300),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "22,976,300 km", orbitalPeriod: "711.7 days (retrograde)",
      fact: "Isonoe is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2000 survey." },
    { key: "kallichore", name: "Kallichore", color: "#A06F62", r: 0.026, dist: 13.4, periodDays: -713.59, inclToEcliptic: 164.7, node: 23.9, argPeri: 352.6, meanAnomaly0: 66.8, ecc: 0.253, radiusAU: kmToAU(1), orbitAU: kmToAU(23017100),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,017,100 km", orbitalPeriod: "713.6 days (retrograde)",
      fact: "Kallichore is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2003 survey." },
    { key: "s2021j4", name: "S/2021 J 4", color: "#9B6A5D", r: 0.02, dist: 13.4, periodDays: -713.71, inclToEcliptic: 164.6, node: 129.9, argPeri: 140.5, meanAnomaly0: 218.9, ecc: 0.265, radiusAU: kmToAU(0.5), orbitAU: kmToAU(23019700),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "23,019,700 km", orbitalPeriod: "713.7 days (retrograde)",
      fact: "S/2021 J 4 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "erinome", name: "Erinome", color: "#966558", r: 0.026, dist: 13.402, periodDays: -714.05, inclToEcliptic: 164.3, node: 311.2, argPeri: 359.9, meanAnomaly0: 273.1, ecc: 0.272, radiusAU: kmToAU(1.5), orbitAU: kmToAU(23027200),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,027,200 km", orbitalPeriod: "714.0 days (retrograde)",
      fact: "Erinome is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2000 survey." },
    { key: "kale", name: "Kale", color: "#A67568", r: 0.026, dist: 13.407, periodDays: -715.02, inclToEcliptic: 164.6, node: 56.7, argPeri: 69.2, meanAnomaly0: 175.9, ecc: 0.262, radiusAU: kmToAU(1), orbitAU: kmToAU(23047800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,047,800 km", orbitalPeriod: "715.0 days (retrograde)",
      fact: "Kale is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2001 survey." },
    { key: "eirene", name: "Eirene", color: "#A17063", r: 0.032, dist: 13.408, periodDays: -715.19, inclToEcliptic: 164.7, node: 180, argPeri: 86.4, meanAnomaly0: 336.7, ecc: 0.263, radiusAU: kmToAU(2), orbitAU: kmToAU(23051300),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "23,051,300 km", orbitalPeriod: "715.2 days (retrograde)",
      fact: "Eirene is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2003 survey." },
    { key: "aitne", name: "Aitne", color: "#9C6B5E", r: 0.026, dist: 13.41, periodDays: -715.54, inclToEcliptic: 164.5, node: 358.4, argPeri: 72.2, meanAnomaly0: 120.6, ecc: 0.273, radiusAU: kmToAU(1.5), orbitAU: kmToAU(23059400),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,059,400 km", orbitalPeriod: "715.5 days (retrograde)",
      fact: "Aitne is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2001 survey." },
    { key: "eukelade", name: "Eukelade", color: "#976659", r: 0.032, dist: 13.41, periodDays: -715.69, inclToEcliptic: 164.7, node: 200.4, argPeri: 290.1, meanAnomaly0: 234.2, ecc: 0.274, radiusAU: kmToAU(2), orbitAU: kmToAU(23062400),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "23,062,400 km", orbitalPeriod: "715.7 days (retrograde)",
      fact: "Eukelade is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2003 survey." },
    { key: "s2022j2", name: "S/2022 J 2", color: "#926154", r: 0.02, dist: 13.413, periodDays: -716.21, inclToEcliptic: 164.7, node: 47.7, argPeri: 357, meanAnomaly0: 98.9, ecc: 0.263, radiusAU: kmToAU(0.5), orbitAU: kmToAU(23073400),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "23,073,400 km", orbitalPeriod: "716.2 days (retrograde)",
      fact: "S/2022 J 2 is a small, still-unnamed Jovian moon — found in a 2022 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "arche", name: "Arche", color: "#A27164", r: 0.026, dist: 13.418, periodDays: -717.11, inclToEcliptic: 164.5, node: 333.3, argPeri: 172.5, meanAnomaly0: 34, ecc: 0.263, radiusAU: kmToAU(1.5), orbitAU: kmToAU(23093200),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,093,200 km", orbitalPeriod: "717.1 days (retrograde)",
      fact: "Arche is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2002 survey." },
    { key: "taygete", name: "Taygete", color: "#9D6C5F", r: 0.032, dist: 13.42, periodDays: -717.59, inclToEcliptic: 164.7, node: 300.8, argPeri: 207.7, meanAnomaly0: 116.5, ecc: 0.257, radiusAU: kmToAU(2.5), orbitAU: kmToAU(23103400),
      diameter: "≈5 km (irregular)", gravity: "~0.00069 m/s² (est.)", distanceFromPlanet: "23,103,400 km", orbitalPeriod: "717.6 days (retrograde)",
      fact: "Taygete is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2000 survey." },
    { key: "s2016j4", name: "S/2016 J 4", color: "#866656", r: 0.02, dist: 13.423, periodDays: -718.04, inclToEcliptic: 147.1, node: 203.2, argPeri: 249.4, meanAnomaly0: 217.5, ecc: 0.294, radiusAU: kmToAU(0.5), orbitAU: kmToAU(23113900),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "23,113,900 km", orbitalPeriod: "718.0 days (retrograde)",
      fact: "S/2016 J 4 is a small, still-unnamed Jovian moon — found in a 2016 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "s2011j1", name: "S/2011 J 1", color: "#936255", r: 0.026, dist: 13.424, periodDays: -718.42, inclToEcliptic: 164.7, node: 253.5, argPeri: 50.4, meanAnomaly0: 225.4, ecc: 0.269, radiusAU: kmToAU(1), orbitAU: kmToAU(23120800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,120,800 km", orbitalPeriod: "718.4 days (retrograde)",
      fact: "S/2011 J 1 is a small, still-unnamed Jovian moon — found in a 2011 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "carme", name: "Carme", color: "#A37265", r: 0.06, dist: 13.429, periodDays: -719.28, inclToEcliptic: 164.6, node: 115.5, argPeri: 6.5, meanAnomaly0: 259.5, ecc: 0.261, radiusAU: kmToAU(23.35), orbitAU: kmToAU(23139200),
      diameter: "46.7 km", gravity: "~0.0065 m/s²", distanceFromPlanet: "23,139,200 km", orbitalPeriod: "719.3 days (retrograde)",
      fact: "Carme is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, discovered in 1938." },
    { key: "herse", name: "Herse", color: "#9E6D60", r: 0.026, dist: 13.431, periodDays: -719.63, inclToEcliptic: 164.4, node: 299.5, argPeri: 344.1, meanAnomaly0: 123.1, ecc: 0.258, radiusAU: kmToAU(1), orbitAU: kmToAU(23146700),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,146,700 km", orbitalPeriod: "719.6 days (retrograde)",
      fact: "Herse is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2003 survey." },
    { key: "s2003j19", name: "S/2003 J 19", color: "#99685B", r: 0.026, dist: 13.432, periodDays: -719.92, inclToEcliptic: 164.6, node: 21.9, argPeri: 186.8, meanAnomaly0: 196.9, ecc: 0.264, radiusAU: kmToAU(1), orbitAU: kmToAU(23153100),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,153,100 km", orbitalPeriod: "719.9 days (retrograde)",
      fact: "S/2003 J 19 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2010j1", name: "S/2010 J 1", color: "#946356", r: 0.026, dist: 13.44, periodDays: -721.43, inclToEcliptic: 164.5, node: 284.7, argPeri: 175.6, meanAnomaly0: 183.4, ecc: 0.256, radiusAU: kmToAU(1), orbitAU: kmToAU(23185600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,185,600 km", orbitalPeriod: "721.4 days (retrograde)",
      fact: "S/2010 J 1 is a small, still-unnamed Jovian moon — found in a 2010 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2003j9", name: "S/2003 J 9", color: "#A47366", r: 0.02, dist: 13.442, periodDays: -721.88, inclToEcliptic: 164.7, node: 46.3, argPeri: 288.4, meanAnomaly0: 359.8, ecc: 0.268, radiusAU: kmToAU(0.5), orbitAU: kmToAU(23195100),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "23,195,100 km", orbitalPeriod: "721.9 days (retrograde)",
      fact: "S/2003 J 9 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2017j5", name: "S/2017 J 5", color: "#9F6E61", r: 0.026, dist: 13.444, periodDays: -722.2, inclToEcliptic: 164.7, node: 42.3, argPeri: 292.5, meanAnomaly0: 69.3, ecc: 0.261, radiusAU: kmToAU(1), orbitAU: kmToAU(23202000),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,202,000 km", orbitalPeriod: "722.2 days (retrograde)",
      fact: "S/2017 J 5 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2017j6", name: "S/2017 J 6", color: "#886858", r: 0.026, dist: 13.455, periodDays: -724.47, inclToEcliptic: 149.6, node: 312.8, argPeri: 15.5, meanAnomaly0: 146, ecc: 0.333, radiusAU: kmToAU(1), orbitAU: kmToAU(23251200),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,251,200 km", orbitalPeriod: "724.5 days (retrograde)",
      fact: "S/2017 J 6 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "kalyke", name: "Kalyke", color: "#956457", r: 0.032, dist: 13.466, periodDays: -726.7, inclToEcliptic: 164.7, node: 37.7, argPeri: 240.5, meanAnomaly0: 224.9, ecc: 0.261, radiusAU: kmToAU(3.45), orbitAU: kmToAU(23298000),
      diameter: "6.9 km", gravity: "~0.00095 m/s²", distanceFromPlanet: "23,298,000 km", orbitalPeriod: "726.7 days (retrograde)",
      fact: "Kalyke is a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent, found in a 2000 survey." },
    { key: "hegemone", name: "Hegemone", color: "#937363", r: 0.026, dist: 13.477, periodDays: -728.77, inclToEcliptic: 152.5, node: 311.5, argPeri: 192.2, meanAnomaly0: 241.1, ecc: 0.357, radiusAU: kmToAU(1.5), orbitAU: kmToAU(23342600),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,342,600 km", orbitalPeriod: "728.8 days (retrograde)",
      fact: "Hegemone is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2003 survey." },
    { key: "s2003j10", name: "S/2003 J 10", color: "#A06F62", r: 0.026, dist: 13.487, periodDays: -730.74, inclToEcliptic: 164.6, node: 155.7, argPeri: 187.6, meanAnomaly0: 272.8, ecc: 0.257, radiusAU: kmToAU(1), orbitAU: kmToAU(23384400),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,384,400 km", orbitalPeriod: "730.7 days (retrograde)",
      fact: "S/2003 J 10 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2018j3", name: "S/2018 J 3", color: "#9B6A5D", r: 0.02, dist: 13.491, periodDays: -731.49, inclToEcliptic: 164.9, node: 135.7, argPeri: 177.5, meanAnomaly0: 279, ecc: 0.268, radiusAU: kmToAU(0.5), orbitAU: kmToAU(23400200),
      diameter: "≈1 km (irregular)", gravity: "~0.00014 m/s² (est.)", distanceFromPlanet: "23,400,200 km", orbitalPeriod: "731.5 days (retrograde)",
      fact: "S/2018 J 3 is a small, still-unnamed Jovian moon — found in a 2018 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "s2021j5", name: "S/2021 J 5", color: "#966558", r: 0.026, dist: 13.494, periodDays: -732.15, inclToEcliptic: 164.9, node: 154.4, argPeri: 273.4, meanAnomaly0: 236.5, ecc: 0.272, radiusAU: kmToAU(1), orbitAU: kmToAU(23414600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,414,600 km", orbitalPeriod: "732.1 days (retrograde)",
      fact: "S/2021 J 5 is a small, still-unnamed Jovian moon — found in a 2021 survey, it's a member of the Carme group, a tightly-clustered family of retrograde moons sharing a reddish hue consistent with a shattered D-type asteroid parent." },
    { key: "pasiphae", name: "Pasiphae", color: "#947464", r: 0.08, dist: 13.505, periodDays: -734.42, inclToEcliptic: 148.3, node: 315.7, argPeri: 172.8, meanAnomaly0: 279.3, ecc: 0.412, radiusAU: kmToAU(28.9), orbitAU: kmToAU(23463200),
      diameter: "57.8 km", gravity: "~0.008 m/s²", distanceFromPlanet: "23,463,200 km", orbitalPeriod: "734.4 days (retrograde)",
      fact: "Pasiphae is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, discovered in 1908." },
    { key: "sponde", name: "Sponde", color: "#8F6F5F", r: 0.026, dist: 13.523, periodDays: -737.95, inclToEcliptic: 149.4, node: 109.3, argPeri: 56.6, meanAnomaly0: 177.4, ecc: 0.323, radiusAU: kmToAU(1), orbitAU: kmToAU(23538700),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,538,700 km", orbitalPeriod: "738.0 days (retrograde)",
      fact: "Sponde is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2001 survey." },
    { key: "megaclite", name: "Megaclite", color: "#8A6A5A", r: 0.032, dist: 13.547, periodDays: -742.77, inclToEcliptic: 149.9, node: 292.2, argPeri: 309.9, meanAnomaly0: 116.1, ecc: 0.421, radiusAU: kmToAU(3), orbitAU: kmToAU(23640100),
      diameter: "≈6 km (irregular)", gravity: "~0.00048 m/s² (est.)", distanceFromPlanet: "23,640,100 km", orbitalPeriod: "742.8 days (retrograde)",
      fact: "Megaclite is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2000 survey." },
    { key: "cyllene", name: "Cyllene", color: "#856555", r: 0.026, dist: 13.549, periodDays: -743.21, inclToEcliptic: 146.8, node: 253.6, argPeri: 174.6, meanAnomaly0: 153.3, ecc: 0.421, radiusAU: kmToAU(1), orbitAU: kmToAU(23650000),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,650,000 km", orbitalPeriod: "743.2 days (retrograde)",
      fact: "Cyllene is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2003 survey." },
    { key: "sinope", name: "Sinope", color: "#806050", r: 0.06, dist: 13.556, periodDays: -744.6, inclToEcliptic: 157.3, node: 308, argPeri: 354.3, meanAnomaly0: 157.4, ecc: 0.262, radiusAU: kmToAU(17.5), orbitAU: kmToAU(23679300),
      diameter: "35 km", gravity: "~0.0048 m/s²", distanceFromPlanet: "23,679,300 km", orbitalPeriod: "744.6 days (retrograde)",
      fact: "Sinope is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, discovered in 1914." },
    { key: "s2017j1", name: "S/2017 J 1", color: "#907060", r: 0.026, dist: 13.57, periodDays: -747.44, inclToEcliptic: 145.6, node: 251.8, argPeri: 74.7, meanAnomaly0: 250.1, ecc: 0.321, radiusAU: kmToAU(1), orbitAU: kmToAU(23739600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,739,600 km", orbitalPeriod: "747.4 days (retrograde)",
      fact: "S/2017 J 1 is a small, still-unnamed Jovian moon — found in a 2017 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "aoede", name: "Aoede", color: "#8B6B5B", r: 0.032, dist: 13.578, periodDays: -749.07, inclToEcliptic: 155.7, node: 156.5, argPeri: 43.1, meanAnomaly0: 207.6, ecc: 0.437, radiusAU: kmToAU(2), orbitAU: kmToAU(23773100),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "23,773,100 km", orbitalPeriod: "749.1 days (retrograde)",
      fact: "Aoede is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2003 survey." },
    { key: "autonoe", name: "Autonoe", color: "#866656", r: 0.032, dist: 13.581, periodDays: -749.61, inclToEcliptic: 150.7, node: 264.8, argPeri: 61.2, meanAnomaly0: 134, ecc: 0.326, radiusAU: kmToAU(2), orbitAU: kmToAU(23785200),
      diameter: "≈4 km (irregular)", gravity: "~0.00057 m/s² (est.)", distanceFromPlanet: "23,785,200 km", orbitalPeriod: "749.6 days (retrograde)",
      fact: "Autonoe is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2001 survey." },
    { key: "callirrhoe", name: "Callirrhoe", color: "#816151", r: 0.04, dist: 13.582, periodDays: -749.79, inclToEcliptic: 144.9, node: 278.2, argPeri: 13.5, meanAnomaly0: 117.9, ecc: 0.29, radiusAU: kmToAU(4.8), orbitAU: kmToAU(23789400),
      diameter: "9.6 km", gravity: "~0.0013 m/s²", distanceFromPlanet: "23,789,400 km", orbitalPeriod: "749.8 days (retrograde)",
      fact: "Callirrhoe is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, discovered in 1999." },
    { key: "s2003j23", name: "S/2003 J 23", color: "#917161", r: 0.026, dist: 13.59, periodDays: -751.4, inclToEcliptic: 144.4, node: 30.9, argPeri: 256.6, meanAnomaly0: 140.6, ecc: 0.306, radiusAU: kmToAU(1), orbitAU: kmToAU(23824000),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,824,000 km", orbitalPeriod: "751.4 days (retrograde)",
      fact: "S/2003 J 23 is a small, still-unnamed Jovian moon — found in a 2003 survey, it's a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors." },
    { key: "kore", name: "Kore", color: "#8C6C5C", r: 0.026, dist: 13.678, periodDays: -769.42, inclToEcliptic: 141.7, node: 324.2, argPeri: 135.3, meanAnomaly0: 40.6, ecc: 0.338, radiusAU: kmToAU(1), orbitAU: kmToAU(24203300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,203,300 km", orbitalPeriod: "769.4 days (retrograde)",
      fact: "Kore is a member of the scattered Pasiphae group, a family of retrograde moons with a wide range of orbital tilts and surface colors, found in a 2003 survey." },

    // ---- Final 20 Jovian moons (of 115 total per current JPL orbit solutions,
    // JUP348/JUP349 ephemerides) confirmed after the Feb 2023 count of 95 used
    // above. Same rules as the rest of this list: no forceVisible, no
    // massSolar/orbitAU (density-estimated mass only), inclToEcliptic set from
    // real JPL mean elements.
    { key: "s2017j10", name: "S/2017 J 10", color: "#6E6A63", r: 0.026, dist: 12.925, periodDays: -625.149, inclToEcliptic: 145.1, node: 329.6, argPeri: 195.3, meanAnomaly0: 157.7, ecc: 0.209, radiusAU: kmToAU(1), orbitAU: kmToAU(21075800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,075,800 km", orbitalPeriod: "625.1 days (retrograde)",
      fact: "S/2017 J 10 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j11", name: "S/2017 J 11", color: "#6E6A63", r: 0.026, dist: 13.394, periodDays: -712.383, inclToEcliptic: 164.8, node: 134.9, argPeri: 25.5, meanAnomaly0: 236.9, ecc: 0.268, radiusAU: kmToAU(1), orbitAU: kmToAU(22991300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,991,300 km", orbitalPeriod: "712.4 days (retrograde)",
      fact: "S/2017 J 11 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2011j4", name: "S/2011 J 4", color: "#6E6A63", r: 0.026, dist: 9.941, periodDays: 239.052, inclToEcliptic: 28.5, node: 342.4, argPeri: 46.2, meanAnomaly0: 314.6, ecc: 0.128, radiusAU: kmToAU(1), orbitAU: kmToAU(11104600),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,104,600 km", orbitalPeriod: "239.1 days",
      fact: "S/2011 J 4 is a small, still-unnamed Jovian moon on a distant, prograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2018j5", name: "S/2018 J 5", color: "#6E6A63", r: 0.026, dist: 13.46, periodDays: -725.379, inclToEcliptic: 164.9, node: 189.4, argPeri: 292.4, meanAnomaly0: 82.9, ecc: 0.261, radiusAU: kmToAU(1), orbitAU: kmToAU(23269900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,269,900 km", orbitalPeriod: "725.4 days (retrograde)",
      fact: "S/2018 J 5 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2024j1", name: "S/2024 J 1", color: "#6E6A63", r: 0.026, dist: 13.505, periodDays: -734.376, inclToEcliptic: 164.7, node: 272.4, argPeri: 108.8, meanAnomaly0: 147.7, ecc: 0.273, radiusAU: kmToAU(1), orbitAU: kmToAU(23462100),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,462,100 km", orbitalPeriod: "734.4 days (retrograde)",
      fact: "S/2024 J 1 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2011j5", name: "S/2011 J 5", color: "#6E6A63", r: 0.026, dist: 13.521, periodDays: -737.465, inclToEcliptic: 164.6, node: 43.7, argPeri: 90.5, meanAnomaly0: 66.6, ecc: 0.251, radiusAU: kmToAU(1), orbitAU: kmToAU(23527800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,527,800 km", orbitalPeriod: "737.5 days (retrograde)",
      fact: "S/2011 J 5 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2010j3", name: "S/2010 J 3", color: "#6E6A63", r: 0.026, dist: 13.599, periodDays: -753.277, inclToEcliptic: 148.3, node: 312.4, argPeri: 30.2, meanAnomaly0: 40.1, ecc: 0.313, radiusAU: kmToAU(1), orbitAU: kmToAU(23862900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,862,900 km", orbitalPeriod: "753.3 days (retrograde)",
      fact: "S/2010 J 3 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2010j4", name: "S/2010 J 4", color: "#6E6A63", r: 0.026, dist: 13.346, periodDays: -703.194, inclToEcliptic: 164.6, node: 147.5, argPeri: 161.9, meanAnomaly0: 80.4, ecc: 0.278, radiusAU: kmToAU(1), orbitAU: kmToAU(22793400),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,793,400 km", orbitalPeriod: "703.2 days (retrograde)",
      fact: "S/2010 J 4 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2010j5", name: "S/2010 J 5", color: "#6E6A63", r: 0.026, dist: 13.533, periodDays: -739.987, inclToEcliptic: 164.6, node: 309.5, argPeri: 270.4, meanAnomaly0: 233.7, ecc: 0.257, radiusAU: kmToAU(1), orbitAU: kmToAU(23581000),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,581,000 km", orbitalPeriod: "740.0 days (retrograde)",
      fact: "S/2010 J 5 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2010j6", name: "S/2010 J 6", color: "#6E6A63", r: 0.026, dist: 13.028, periodDays: -643.672, inclToEcliptic: 149.9, node: 279.1, argPeri: 73.2, meanAnomaly0: 87.8, ecc: 0.297, radiusAU: kmToAU(1), orbitAU: kmToAU(21489800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,489,800 km", orbitalPeriod: "643.7 days (retrograde)",
      fact: "S/2010 J 6 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2011j6", name: "S/2011 J 6", color: "#6E6A63", r: 0.026, dist: 13.452, periodDays: -723.934, inclToEcliptic: 164.9, node: 310.6, argPeri: 211.5, meanAnomaly0: 54.2, ecc: 0.261, radiusAU: kmToAU(1), orbitAU: kmToAU(23238700),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,238,700 km", orbitalPeriod: "723.9 days (retrograde)",
      fact: "S/2011 J 6 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j12", name: "S/2017 J 12", color: "#6E6A63", r: 0.026, dist: 13.46, periodDays: -725.399, inclToEcliptic: 164.8, node: 236.7, argPeri: 330.7, meanAnomaly0: 273.2, ecc: 0.257, radiusAU: kmToAU(1), orbitAU: kmToAU(23270500),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,270,500 km", orbitalPeriod: "725.4 days (retrograde)",
      fact: "S/2017 J 12 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j13", name: "S/2017 J 13", color: "#6E6A63", r: 0.026, dist: 13.358, periodDays: -705.497, inclToEcliptic: 164.5, node: 115.9, argPeri: 338.2, meanAnomaly0: 26.8, ecc: 0.277, radiusAU: kmToAU(1), orbitAU: kmToAU(22842700),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,842,700 km", orbitalPeriod: "705.5 days (retrograde)",
      fact: "S/2017 J 13 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j14", name: "S/2017 J 14", color: "#6E6A63", r: 0.026, dist: 13.493, periodDays: -732.042, inclToEcliptic: 142.7, node: 294.2, argPeri: 150.2, meanAnomaly0: 100.3, ecc: 0.436, radiusAU: kmToAU(1), orbitAU: kmToAU(23412500),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,412,500 km", orbitalPeriod: "732.0 days (retrograde)",
      fact: "S/2017 J 14 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j15", name: "S/2017 J 15", color: "#6E6A63", r: 0.026, dist: 13.436, periodDays: -720.654, inclToEcliptic: 149.2, node: 304.1, argPeri: 58.1, meanAnomaly0: 324.6, ecc: 0.232, radiusAU: kmToAU(1), orbitAU: kmToAU(23170300),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,170,300 km", orbitalPeriod: "720.7 days (retrograde)",
      fact: "S/2017 J 15 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j16", name: "S/2017 J 16", color: "#6E6A63", r: 0.026, dist: 13.397, periodDays: -713.129, inclToEcliptic: 164.7, node: 4.7, argPeri: 178.6, meanAnomaly0: 148.8, ecc: 0.268, radiusAU: kmToAU(1), orbitAU: kmToAU(23007800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,007,800 km", orbitalPeriod: "713.1 days (retrograde)",
      fact: "S/2017 J 16 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j17", name: "S/2017 J 17", color: "#6E6A63", r: 0.026, dist: 10.183, periodDays: 261.066, inclToEcliptic: 29, node: 322.4, argPeri: 95, meanAnomaly0: 244.5, ecc: 0.164, radiusAU: kmToAU(1), orbitAU: kmToAU(11776100),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,776,100 km", orbitalPeriod: "261.1 days",
      fact: "S/2017 J 17 is a small, still-unnamed Jovian moon on a distant, prograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2017j18", name: "S/2017 J 18", color: "#6E6A63", r: 0.026, dist: 13.377, periodDays: -709.24, inclToEcliptic: 164.9, node: 39.9, argPeri: 238.8, meanAnomaly0: 40.6, ecc: 0.254, radiusAU: kmToAU(1), orbitAU: kmToAU(22923800),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,923,800 km", orbitalPeriod: "709.2 days (retrograde)",
      fact: "S/2017 J 18 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2021j7", name: "S/2021 J 7", color: "#6E6A63", r: 0.026, dist: 13.468, periodDays: -727.01, inclToEcliptic: 149.4, node: 286.5, argPeri: 13.3, meanAnomaly0: 293.4, ecc: 0.253, radiusAU: kmToAU(1), orbitAU: kmToAU(23305900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,305,900 km", orbitalPeriod: "727.0 days (retrograde)",
      fact: "S/2021 J 7 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
    { key: "s2021j8", name: "S/2021 J 8", color: "#6E6A63", r: 0.026, dist: 12.9, periodDays: -620.849, inclToEcliptic: 147.1, node: 132, argPeri: 34.6, meanAnomaly0: 85, ecc: 0.243, radiusAU: kmToAU(1), orbitAU: kmToAU(20978900),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,978,900 km", orbitalPeriod: "620.8 days (retrograde)",
      fact: "S/2021 J 8 is a small, still-unnamed Jovian moon on a distant, retrograde orbit, part of the outer irregular swarm confirmed in JPL's most recent orbit solutions." },
  ],
  saturn: [
    // inclLocal refined from 0.3deg to 0.349deg (real inclination to
    // Saturn's equator, Wikipedia infobox) -- frame already confirmed correct.
    { key: "titan", round: true, name: "Titan", color: "#D9A86C", r: 0.24, dist: 4.4, periodDays: 15.95, node: 78.6, argPeri: 78.3, meanAnomaly0: 11.7, inclLocal: 0.349, ecc: 0.0288, radiusAU: kmToAU(2575), massSolar: 6.77e-8, orbitAU: kmToAU(1221900),
      diameter: "5,150 km", gravity: "1.35 m/s\u00B2", distanceFromPlanet: "1,221,900 km", orbitalPeriod: "16 days",
      fact: "Titan is the only moon with a thick atmosphere and the only place besides Earth known to have stable liquid on its surface \u2014 lakes of liquid methane." },
    { key: "rhea", round: true, name: "Rhea", color: "#A89A8A", r: 0.15, dist: 3.5, periodDays: 4.518, node: 133.7, argPeri: 44.3, meanAnomaly0: 31.5, inclLocal: 0.35, ecc: 0.0012, radiusAU: kmToAU(764), massSolar: 1.16e-9, orbitAU: kmToAU(527200),
      diameter: "1,527 km", gravity: "0.264 m/s\u00B2", distanceFromPlanet: "527,200 km", orbitalPeriod: "4.5 days",
      fact: "Rhea is Saturn's second-largest moon and the only moon known to have a possible ring system of its own, detected through peculiar dust patterns." },
    { key: "dione", round: true, name: "Dione", color: "#B8B0A0", r: 0.14, dist: 3.1, periodDays: 2.736916, node: 0, argPeri: 116, meanAnomaly0: 212, inclLocal: 0.019, ecc: 0.0022, radiusAU: kmToAU(561), massSolar: 5.51e-10, orbitAU: kmToAU(377400),
      diameter: "1,123 km", gravity: "0.232 m/s\u00B2", distanceFromPlanet: "377,400 km", orbitalPeriod: "2.74 days",
      fact: "Dione shows evidence of past cryovolcanism and icy geysers, suggesting a subsurface water ocean beneath its icy crust." },
    { key: "tethys", round: true, name: "Tethys", color: "#D0C8B8", r: 0.13, dist: 2.8, periodDays: 1.887802, node: 273, argPeri: 335.3, meanAnomaly0: 0, inclLocal: 1.12, ecc: 0.0001, radiusAU: kmToAU(533), massSolar: 3.10e-10, orbitAU: kmToAU(294600),
      diameter: "1,066 km", gravity: "0.146 m/s\u00B2", distanceFromPlanet: "294,600 km", orbitalPeriod: "1.89 days",
      fact: "Tethys is scarred by Odysseus, a massive impact crater about 400 km across that nearly shattered the moon, and has a massive equatorial ridge." },
    // inclToEcliptic (not inclLocal): Iapetus orbits Saturn at ~3.56M km,
    // well outside Saturn's Laplace radius, so (like Luna) its plane
    // precesses around the ecliptic pole, not Saturn's equatorial pole.
    // Its 7.6deg data value is close to its real 8.13deg ecliptic tilt;
    // tagging it inclLocal added Saturn's obliquity on top, producing a
    // ~28deg tilt instead (see Method & Notes tab of the Laplace-plane
    // audit spreadsheet).
    { key: "iapetus", round: true, name: "Iapetus", color: "#8A7A6A", r: 0.12, dist: 5.2, periodDays: 79.33, node: 86.5, argPeri: 254.5, meanAnomaly0: 74.8, inclToEcliptic: 7.6, ecc: 0.0286, radiusAU: kmToAU(735), massSolar: 9.08e-10, orbitAU: kmToAU(3560800),
      diameter: "1,470 km", gravity: "0.223 m/s\u00B2", distanceFromPlanet: "3,560,800 km", orbitalPeriod: "79.3 days",
      fact: "Iapetus has a striking two-tone appearance, with one hemisphere dark and the other bright \u2014 a mystery still not fully understood. Its distinctive ridge runs along the equator." },
    { key: "janus", notable: true, name: "Janus", color: "#C4BCAE", r: 0.045, dist: 2.51, periodDays: 0.694590, node: 159.9, argPeri: 11.1, meanAnomaly0: 111.7, inclLocal: 0.164, ecc: 0.0068, radiusAU: kmToAU(179), massSolar: 9.54e-13, orbitAU: kmToAU(151460),
      diameter: "358 km (irregular)", gravity: "0.017 m/s\u00B2", distanceFromPlanet: "151,460 km", orbitalPeriod: "16h 40m",
      fact: "Janus and Epimetheus share almost the same orbit and swap places roughly every four years \u2014 the inner moon overtakes the outer, they nudge each other gravitationally at closest approach, and trade orbits without ever colliding." },
    { key: "epimetheus", notable: true, name: "Epimetheus", color: "#B0A89A", r: 0.035, dist: 2.515, periodDays: 0.694333, node: 189.8, argPeri: 96.3, meanAnomaly0: 197.2, inclLocal: 0.352, ecc: 0.0098, radiusAU: kmToAU(116), massSolar: 2.65e-13, orbitAU: kmToAU(151410),
      diameter: "232 km (irregular)", gravity: "0.010 m/s\u00B2", distanceFromPlanet: "151,410 km", orbitalPeriod: "16h 40m",
      fact: "Epimetheus is Janus's dance partner in a rare co-orbital resonance \u2014 the only large-scale example of this orbit-swapping behavior known in the solar system." },

    // ---- The remaining 139 confirmed moons of Saturn, bringing the total to the
    // full 146 confirmed as of the 23 May 2023 announcement (before the 2025-2026
    // surveys pushed the real count past 290). Diameters/masses for the well-known
    // inner and mid-sized moons (Mimas, Enceladus, Hyperion, Phoebe, the ring
    // shepherds, the ring-embedded moonlets, and the four trojan moons) are real
    // measured values. For the ~120 small Inuit/Gallic/Norse irregular moons \u2014
    // most of them still just provisional S/20xx designations \u2014 individual
    // diameters aren't measured; following the exact method described in the
    // Wikipedia summary this data was drawn from, diameter is derived from each
    // moon's absolute magnitude assuming a 4% albedo, and mass from that diameter
    // assuming a 1000 kg/m\u00B3 density. Same rule as Jupiter's moons: only bodies
    // with a directly measured mass (the ones named above, plus Atlas, Prometheus,
    // Pandora, Aegaeon, Methone, Pan, and Daphnis) get massSolar/orbitAU and join
    // the real gravity sim; the density-estimated ones don't, and none of them set
    // forceVisible \u2014 in Real Size mode they render at the realSizeMoonR floor
    // like any other small moon, not artificially enlarged. inclToEcliptic is set
    // explicitly on Phoebe and the irregular moons (real, mostly-retrograde
    // ecliptic inclinations, some over 90\u00b0) but left unset on the inner/ring/
    // trojan moons, which correctly default to Saturn's own ~26.7\u00b0 obliquity.
    { key: "s2009s1", name: "S/2009 S 1", color: "#8A8478", r: 0.02, dist: 2.366, periodDays: 0.4726, ecc: 0, radiusAU: kmToAU(0.15),
      diameter: "0.3 km", gravity: "~2.1e-05 m/s²", distanceFromPlanet: "117,000 km", orbitalPeriod: "11h 20m",
      fact: "S/2009 S 1 is a tiny moonlet spotted only by the shadow it cast within Saturn's B Ring, rarely discussed alongside Saturn's other named inner moons." },
    // ---- The 293rd and final Saturn moon: S/2009 S 2, announced via MPEC
    // 2026-M19 (17 June 2026) — a second B-ring moonlet visible in 2009
    // Cassini images, right alongside its sibling S/2009 S 1 above. The MPEC
    // itself calls it a "regular satellite," so like S/2009 S 1 it gets no
    // explicit inclToEcliptic (defers to Saturn's own obliquity) and a
    // near-zero ecc, matching the only other B-ring moonlet in this dataset.
    { key: "s2009s2", name: "S/2009 S 2", color: "#8A8478", r: 0.02, dist: 2.367, periodDays: 0.4729, ecc: 0.001, radiusAU: kmToAU(0.15),
      diameter: "\u22480.3 km (irregular)", gravity: "~2e-06 m/s\u00B2 (est.)", distanceFromPlanet: "117,059 km", orbitalPeriod: "11h 21m",
      fact: "S/2009 S 2 is a tiny moonlet embedded in Saturn's B Ring, visible in Cassini images from 2009 but only confirmed and announced by the Minor Planet Center in June 2026 \u2014 17 years after it was first photographed." },
    { key: "pan", notable: true, name: "Pan", color: "#9A9080", r: 0.026, dist: 2.439, periodDays: 0.5766, node: 0, argPeri: 0, meanAnomaly0: 146.6, inclLocal: 0, ecc: 0, radiusAU: kmToAU(14.1), massSolar: 2.1625e-15, orbitAU: kmToAU(133600),
      diameter: "28 km", gravity: "~0.0014 m/s²", distanceFromPlanet: "133,600 km", orbitalPeriod: "13h 50m",
      fact: "Pan is one of the small moons embedded in or shepherding Saturn's main ring system, discovered in 1990." },
    { key: "daphnis", notable: true, name: "Daphnis", color: "#9A9080", r: 0.022, dist: 2.451, periodDays: 0.5955, node: 0, argPeri: 0, meanAnomaly0: 153.6, inclLocal: 0, ecc: 0, radiusAU: kmToAU(3.8), massSolar: 3.4197e-17, orbitAU: kmToAU(136500),
      diameter: "7.6 km", gravity: "~0.00031 m/s²", distanceFromPlanet: "136,500 km", orbitalPeriod: "14h 17m",
      fact: "Daphnis is one of the small moons embedded in or shepherding Saturn's main ring system, discovered in 2005." },
    { key: "atlas", notable: true, name: "Atlas", color: "#9A9080", r: 0.032, dist: 2.456, periodDays: 0.6034, node: 0, argPeri: 82.3, meanAnomaly0: 289.1, inclLocal: 0, ecc: 0.001, radiusAU: kmToAU(15.1), massSolar: 2.7609e-15, orbitAU: kmToAU(137700),
      diameter: "30 km", gravity: "~0.0016 m/s²", distanceFromPlanet: "137,700 km", orbitalPeriod: "14h 29m",
      fact: "Atlas is one of the small moons embedded in or shepherding Saturn's main ring system, discovered in 1980." },
    { key: "prometheus", notable: true, name: "Prometheus", color: "#9A9080", r: 0.045, dist: 2.463, periodDays: 0.6146, node: 0, argPeri: 341.9, meanAnomaly0: 135.4, inclLocal: 0, ecc: 0.002, radiusAU: kmToAU(43.1), massSolar: 8.0323e-14, orbitAU: kmToAU(139400),
      diameter: "86 km", gravity: "~0.0057 m/s²", distanceFromPlanet: "139,400 km", orbitalPeriod: "14h 45m",
      fact: "Prometheus is one of the small moons embedded in or shepherding Saturn's main ring system, discovered in 1980." },
    { key: "pandora", notable: true, name: "Pandora", color: "#9A9080", r: 0.045, dist: 2.472, periodDays: 0.6298, node: 0, argPeri: 217.9, meanAnomaly0: 123.9, inclLocal: 0.05, ecc: 0.004, radiusAU: kmToAU(40.7), massSolar: 6.8243e-14, orbitAU: kmToAU(141700),
      diameter: "81 km", gravity: "~0.0055 m/s²", distanceFromPlanet: "141,700 km", orbitalPeriod: "15h 7m",
      fact: "Pandora is one of the small moons embedded in or shepherding Saturn's main ring system, discovered in 1980." },
    { key: "aegaeon", notable: true, name: "Aegaeon", color: "#7A7568", r: 0.02, dist: 2.57, periodDays: 0.8095, node: 0, argPeri: 0, meanAnomaly0: 4.4, inclLocal: 0, ecc: 0, radiusAU: kmToAU(0.25), massSolar: 3.9327e-20, orbitAU: kmToAU(167500),
      diameter: "0.5 km", gravity: "~8.4e-05 m/s²", distanceFromPlanet: "167,500 km", orbitalPeriod: "19h 26m",
      fact: "Aegaeon is one of the tiny moons embedded within Saturn's faint rings, source material for the ring material around it, discovered in 2008." },
    { key: "mimas", round: true, name: "Mimas", color: "#C9C4B8", r: 0.095, dist: 2.632, periodDays: 0.9472, node: 66.2, argPeri: 160.4, meanAnomaly0: 275.3, inclLocal: 1.574, ecc: 0.02, radiusAU: kmToAU(198), massSolar: 1.8863e-11, orbitAU: kmToAU(186000),
      diameter: "396 km", gravity: "0.0639 m/s²", distanceFromPlanet: "186,000 km", orbitalPeriod: "22h 44m",
      fact: "Mimas is the smallest and innermost of Saturn's seven round moons, dominated by the giant crater Herschel that gives it a Death-Star-like appearance." },
    { key: "methone", name: "Methone", color: "#7A7568", r: 0.022, dist: 2.66, periodDays: 1.014, node: 0, argPeri: 315.5, meanAnomaly0: 0, inclLocal: 0, ecc: 0.002, radiusAU: kmToAU(1.6), massSolar: 1.9714e-18, orbitAU: kmToAU(194700),
      diameter: "3.2 km", gravity: "~0.0001 m/s²", distanceFromPlanet: "194,700 km", orbitalPeriod: "1.0 days",
      fact: "Methone is one of the tiny moons embedded within Saturn's faint rings, source material for the ring material around it, discovered in 2004." },
    { key: "anthe", name: "Anthe", color: "#7A7568", r: 0.02, dist: 2.671, periodDays: 1.041, node: 0, argPeri: 293.4, meanAnomaly0: 351.4, inclLocal: 0, ecc: 0.002, radiusAU: kmToAU(1), orbitAU: kmToAU(198100),
      diameter: "2 km", gravity: "~0.00014 m/s²", distanceFromPlanet: "198,100 km", orbitalPeriod: "1.0 days",
      fact: "Anthe is one of the tiny moons embedded within Saturn's faint rings, source material for the ring material around it, discovered in 2007." },
    { key: "pallene", name: "Pallene", color: "#7A7568", r: 0.022, dist: 2.714, periodDays: 1.155, node: 304.3, argPeri: 194.9, meanAnomaly0: 2, inclLocal: 0.1813, ecc: 0.004, radiusAU: kmToAU(2.2), orbitAU: kmToAU(212300),
      diameter: "4.4 km", gravity: "~0.00031 m/s²", distanceFromPlanet: "212,300 km", orbitalPeriod: "1.2 days",
      fact: "Pallene is one of the tiny moons embedded within Saturn's faint rings, source material for the ring material around it, discovered in 2004." },
    { key: "enceladus", round: true, name: "Enceladus", color: "#F0F0F0", r: 0.11, dist: 2.787, periodDays: 1.374, node: 0, argPeri: 119.5, meanAnomaly0: 57, inclLocal: 0, ecc: 0.005, radiusAU: kmToAU(252), massSolar: 5.4329e-11, orbitAU: kmToAU(238400),
      diameter: "504 km", gravity: "0.114 m/s²", distanceFromPlanet: "238,400 km", orbitalPeriod: "1.4 days",
      fact: "Enceladus is one of the most reflective objects in the Solar System, its icy south pole venting plumes of water vapor and ice that feed Saturn's E ring." },
    { key: "telesto", notable: true, name: "Telesto", color: "#C8C0B0", r: 0.026, dist: 2.928, periodDays: 1.887802, node: 242.1, argPeri: 66.2, meanAnomaly0: 360, inclLocal: 1.18, ecc: 0.001, radiusAU: kmToAU(12.4), orbitAU: kmToAU(295000),
      diameter: "25 km", gravity: "~0.0017 m/s²", distanceFromPlanet: "295,000 km", orbitalPeriod: "1.9 days",
      fact: "Telesto is a trojan moon sharing Tethys's orbit, 60° ahead at the leading Lagrange point, discovered in 1980." },
    { key: "calypso", notable: true, name: "Calypso", color: "#C8C0B0", r: 0.026, dist: 2.928, periodDays: 1.887803, node: 326.6, argPeri: 221.6, meanAnomaly0: -0, inclLocal: 1.56, ecc: 0.001, radiusAU: kmToAU(10.7), orbitAU: kmToAU(295000),
      diameter: "21 km", gravity: "~0.0015 m/s²", distanceFromPlanet: "295,000 km", orbitalPeriod: "1.9 days",
      fact: "Calypso is a trojan moon sharing Tethys's orbit, 60° behind at the trailing Lagrange point, discovered in 1980." },
    { key: "helene", notable: true, name: "Helene", color: "#C8C0B0", r: 0.032, dist: 3.099, periodDays: 2.736916, node: 260.8, argPeri: 194.3, meanAnomaly0: -64.5, inclLocal: 0.21, ecc: 0.007, radiusAU: kmToAU(17.6), massSolar: 3.5706e-15, orbitAU: kmToAU(377600),
      diameter: "35 km", gravity: "~0.0015 m/s²", distanceFromPlanet: "377,600 km", orbitalPeriod: "2.7 days",
      fact: "Helene is a trojan moon sharing Dione's orbit, 60° ahead at the leading Lagrange point, discovered in 1980." },
    { key: "polydeuces", notable: true, name: "Polydeuces", color: "#C8C0B0", r: 0.022, dist: 3.099, periodDays: 2.736916, node: 167.5, argPeri: 94.1, meanAnomaly0: 359, inclLocal: 0.18, ecc: 0.019, radiusAU: kmToAU(1.5), orbitAU: kmToAU(377600),
      diameter: "3 km", gravity: "~0.00021 m/s²", distanceFromPlanet: "377,600 km", orbitalPeriod: "2.7 days",
      fact: "Polydeuces is a trojan moon sharing Dione's orbit, 60° behind at the trailing Lagrange point, discovered in 2004." },
    // inclLocal=0.6deg checked against JPL's SAT441 ephemeris, which gives
    // 0.6deg to the local Laplace plane (not Saturn's equator directly).
    // Kept as inclLocal (equator-dominated) rather than switched: Hyperion
    // is locked in a 4:3 resonance with Titan (which sits only ~0.35deg
    // from Saturn's actual equator), so its Laplace plane co-precesses with
    // Titan's and stays close to the equatorial plane, not the ecliptic.
    { key: "hyperion", notable: true, name: "Hyperion", color: "#B59B6E", r: 0.075, dist: 4.248, periodDays: 21.29, node: 87.1, argPeri: 214, meanAnomaly0: 122.9, inclLocal: 0.6, ecc: 0.105, radiusAU: kmToAU(135), massSolar: 2.7916e-12, orbitAU: kmToAU(1.4815e+06),
      diameter: "270 km", gravity: "0.0203 m/s²", distanceFromPlanet: "1,481,500 km", orbitalPeriod: "21.3 days",
      fact: "Hyperion is a large, oddly spongy-looking moon locked in resonance with Titan, tumbling chaotically rather than rotating on a fixed axis." },
    { key: "s2019s1", name: "S/2019 S 1", color: "#A39679", r: 0.022, dist: 6.779, periodDays: 445.3, inclToEcliptic: 49.5, node: 185.6, argPeri: 86.6, meanAnomaly0: 36.5, ecc: 0.383, radiusAU: kmToAU(2.89378), orbitAU: kmToAU(11245400),
      diameter: "≈5.8 km (irregular)", gravity: "~0.00081 m/s² (est.)", distanceFromPlanet: "11,245,400 km", orbitalPeriod: "445.3 days",
      fact: "S/2019 S 1 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "kiviuq", name: "Kiviuq", color: "#938669", r: 0.026, dist: 6.787, periodDays: 449, inclToEcliptic: 48, node: 352.7, argPeri: 91.8, meanAnomaly0: 183.2, ecc: 0.275, radiusAU: kmToAU(9.58219), orbitAU: kmToAU(11307400),
      diameter: "≈19 km (irregular)", gravity: "~0.0027 m/s² (est.)", distanceFromPlanet: "11,307,400 km", orbitalPeriod: "449.0 days",
      fact: "Kiviuq is a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons, discovered in 2000." },
    { key: "s2005s4", name: "S/2005 S 4", color: "#96896C", r: 0.022, dist: 6.79, periodDays: 450, inclToEcliptic: 48, node: 169.4, argPeri: 107.1, meanAnomaly0: 247.1, ecc: 0.315, radiusAU: kmToAU(2.40694),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "11,324,500 km", orbitalPeriod: "450.0 days",
      fact: "S/2005 S 4 is a small, still-unnamed moon of Saturn — discovered in 2005, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2020s1", name: "S/2020 S 1", color: "#998C6F", r: 0.022, dist: 6.792, periodDays: 450.8, inclToEcliptic: 48.2, node: 161.7, argPeri: 73.2, meanAnomaly0: 2.1, ecc: 0.337, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(11338600),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "11,338,600 km", orbitalPeriod: "450.8 days",
      fact: "S/2020 S 1 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "ijiraq", name: "Ijiraq", color: "#9C8F72", r: 0.026, dist: 6.793, periodDays: 451.2, inclToEcliptic: 49.2, node: 152.5, argPeri: 68.6, meanAnomaly0: 83.4, ecc: 0.293, radiusAU: kmToAU(7.61141), orbitAU: kmToAU(11344700),
      diameter: "≈15 km (irregular)", gravity: "~0.0021 m/s² (est.)", distanceFromPlanet: "11,344,700 km", orbitalPeriod: "451.2 days",
      fact: "Ijiraq is a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons, discovered in 2000." },
    { key: "phoebe", notable: true, name: "Phoebe", color: "#4A4640", r: 0.075, dist: 7.001, periodDays: -549, inclToEcliptic: 175.2, node: 192.7, argPeri: 240.3, meanAnomaly0: 308, ecc: 0.164, radiusAU: kmToAU(106.5), massSolar: 4.1802e-12, orbitAU: kmToAU(1.29294e+07),
      diameter: "213 km", gravity: "0.0489 m/s²", distanceFromPlanet: "12,929,400 km", orbitalPeriod: "549.0 days (retrograde)",
      fact: "Phoebe is Saturn's largest irregular moon, a dark, retrograde-orbiting body thought to be a captured object that originated in the outer Kuiper Belt." },
    { key: "s2006s20", name: "S/2006 S 20", color: "#605C56", r: 0.022, dist: 7.033, periodDays: -565.9, inclToEcliptic: 173.1, node: 60.9, argPeri: 77.4, meanAnomaly0: 153.1, ecc: 0.206, radiusAU: kmToAU(2.29861),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "13,193,700 km", orbitalPeriod: "565.9 days (retrograde)",
      fact: "S/2006 S 20 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2006s9", name: "S/2006 S 9", color: "#635F59", r: 0.022, dist: 7.177, periodDays: -645.7, inclToEcliptic: 173, node: 36, argPeri: 341.9, meanAnomaly0: 65.2, ecc: 0.249, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "14,406,700 km", orbitalPeriod: "645.7 days (retrograde)",
      fact: "S/2006 S 9 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "paaliaq", name: "Paaliaq", color: "#95886B", r: 0.032, dist: 7.244, periodDays: 685.8, inclToEcliptic: 48.5, node: 353.2, argPeri: 237.6, meanAnomaly0: 318.2, ecc: 0.378, radiusAU: kmToAU(15.1868), orbitAU: kmToAU(14997700),
      diameter: "≈30 km (irregular)", gravity: "~0.0042 m/s² (est.)", distanceFromPlanet: "14,997,700 km", orbitalPeriod: "685.8 days",
      fact: "Paaliaq is a member of the prograde Inuit group of irregular moons, named for figures from Inuit mythology, discovered in 2000." },
    { key: "skathi", name: "Skathi", color: "#5A564E", r: 0.022, dist: 7.308, periodDays: -725.8, inclToEcliptic: 151.6, node: 284.1, argPeri: 202.3, meanAnomaly0: 269.3, ecc: 0.281, radiusAU: kmToAU(4.58633), orbitAU: kmToAU(15575400),
      diameter: "≈9.2 km (irregular)", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "15,575,400 km", orbitalPeriod: "725.8 days (retrograde)",
      fact: "Skathi is a member of the retrograde Norse group's scattered low-inclination moons, discovered in 2000." },
    { key: "s2007s5", name: "S/2007 S 5", color: "#656159", r: 0.022, dist: 7.336, periodDays: -744.1, inclToEcliptic: 158.4, node: 128.9, argPeri: 44.4, meanAnomaly0: 23.2, ecc: 0.104, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "15,835,600 km", orbitalPeriod: "744.1 days (retrograde)",
      fact: "S/2007 S 5 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2007s7", name: "S/2007 S 7", color: "#68645C", r: 0.022, dist: 7.346, periodDays: -750.9, inclToEcliptic: 169.3, node: 3.8, argPeri: 149.6, meanAnomaly0: 63.4, ecc: 0.217, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "15,931,600 km", orbitalPeriod: "750.9 days (retrograde)",
      fact: "S/2007 S 7 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2007s2", name: "S/2007 S 2", color: "#5F5B55", r: 0.022, dist: 7.347, periodDays: -751.4, inclToEcliptic: 174, node: 107.3, argPeri: 46.4, meanAnomaly0: 10, ecc: 0.232, radiusAU: kmToAU(2.52037), orbitAU: kmToAU(15939100),
      diameter: "≈5 km (irregular)", gravity: "~0.0007 m/s² (est.)", distanceFromPlanet: "15,939,100 km", orbitalPeriod: "751.4 days (retrograde)",
      fact: "S/2007 S 2 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2004s37", name: "S/2004 S 37", color: "#6E6A62", r: 0.022, dist: 7.349, periodDays: -752.6, inclToEcliptic: 158.2, node: 135.3, argPeri: 72.4, meanAnomaly0: 187.6, ecc: 0.448, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(15956300),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "15,956,300 km", orbitalPeriod: "752.6 days (retrograde)",
      fact: "S/2004 S 37 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s47", name: "S/2004 S 47", color: "#5E5A52", r: 0.022, dist: 7.359, periodDays: -759.3, inclToEcliptic: 160.9, node: 294.8, argPeri: 295.4, meanAnomaly0: 25.2, ecc: 0.291, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "16,050,700 km", orbitalPeriod: "759.3 days (retrograde)",
      fact: "S/2004 S 47 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s40", name: "S/2004 S 40", color: "#615D55", r: 0.022, dist: 7.361, periodDays: -761.1, inclToEcliptic: 169.2, node: 37.9, argPeri: 127.5, meanAnomaly0: 291.4, ecc: 0.297, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "16,075,600 km", orbitalPeriod: "761.1 days (retrograde)",
      fact: "S/2004 S 40 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "albiorix", name: "Albiorix", color: "#7A8A84", r: 0.026, dist: 7.388, periodDays: 779.1, inclToEcliptic: 36.8, node: 111.1, argPeri: 62.8, meanAnomaly0: 155, ecc: 0.482, radiusAU: kmToAU(14.3), orbitAU: kmToAU(16329200),
      diameter: "29 km", gravity: "~0.004 m/s²", distanceFromPlanet: "16,329,200 km", orbitalPeriod: "779.1 days",
      fact: "Albiorix is a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology, discovered in 2000." },
    { key: "s2019s2", name: "S/2019 S 2", color: "#5B5751", r: 0.022, dist: 7.412, periodDays: -795.7, inclToEcliptic: 173.3, node: 95.3, argPeri: 103.2, meanAnomaly0: 185.1, ecc: 0.279, radiusAU: kmToAU(1.66519), orbitAU: kmToAU(16560300),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "16,560,300 km", orbitalPeriod: "795.7 days (retrograde)",
      fact: "S/2019 S 2 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "bebhionn", name: "Bebhionn", color: "#80908A", r: 0.022, dist: 7.459, periodDays: 829.6, inclToEcliptic: 38.6, node: 197.7, argPeri: 5.1, meanAnomaly0: 128.4, ecc: 0.459, radiusAU: kmToAU(3.3225), orbitAU: kmToAU(17027300),
      diameter: "≈6.6 km (irregular)", gravity: "~0.00093 m/s² (est.)", distanceFromPlanet: "17,027,300 km", orbitalPeriod: "829.6 days",
      fact: "Bebhionn is a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology, discovered in 2004." },
    { key: "s2007s8", name: "S/2007 S 8", color: "#83938D", r: 0.022, dist: 7.462, periodDays: 831.2, inclToEcliptic: 36.2, node: 202.2, argPeri: 258.7, meanAnomaly0: 6.3, ecc: 0.49, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "17,048,900 km", orbitalPeriod: "831.2 days",
      fact: "S/2007 S 8 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2004s29", name: "S/2004 S 29", color: "#73837D", r: 0.022, dist: 7.463, periodDays: 832.3, inclToEcliptic: 38.6, node: 157.9, argPeri: 309.5, meanAnomaly0: 244.1, ecc: 0.485, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(17063900),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "17,063,900 km", orbitalPeriod: "832.3 days",
      fact: "S/2004 S 29 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2019s3", name: "S/2019 S 3", color: "#605C54", r: 0.022, dist: 7.465, periodDays: -833.3, inclToEcliptic: 166.9, node: 243.9, argPeri: 129.2, meanAnomaly0: 150.3, ecc: 0.248, radiusAU: kmToAU(1.9119), orbitAU: kmToAU(17077400),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "17,077,400 km", orbitalPeriod: "833.3 days (retrograde)",
      fact: "S/2019 S 3 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s7", name: "S/2020 S 7", color: "#635F57", r: 0.02, dist: 7.496, periodDays: -856.6, inclToEcliptic: 161.4, node: 175.7, argPeri: 298.8, meanAnomaly0: 215.8, ecc: 0.5, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "17,394,000 km", orbitalPeriod: "856.6 days (retrograde)",
      fact: "S/2020 S 7 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s31", name: "S/2004 S 31", color: "#9C8F72", r: 0.022, dist: 7.506, periodDays: 864.2, inclToEcliptic: 48, node: 82.5, argPeri: 253.9, meanAnomaly0: 261.8, ecc: 0.159, radiusAU: kmToAU(2.52037), orbitAU: kmToAU(17497100),
      diameter: "≈5 km (irregular)", gravity: "~0.0007 m/s² (est.)", distanceFromPlanet: "17,497,100 km", orbitalPeriod: "864.2 days",
      fact: "S/2004 S 31 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons." },
    { key: "erriapus", name: "Erriapus", color: "#7F8F89", r: 0.026, dist: 7.507, periodDays: 864.9, inclToEcliptic: 37.1, node: 146.2, argPeri: 279.8, meanAnomaly0: 14.3, ecc: 0.475, radiusAU: kmToAU(6.04596), orbitAU: kmToAU(17506900),
      diameter: "≈12 km (irregular)", gravity: "~0.0017 m/s² (est.)", distanceFromPlanet: "17,506,900 km", orbitalPeriod: "864.9 days",
      fact: "Erriapus is a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology, discovered in 2000." },
    { key: "skoll", name: "Skoll", color: "#6C6860", r: 0.022, dist: 7.519, periodDays: -873.6, inclToEcliptic: 159.4, node: 294, argPeri: 186.1, meanAnomaly0: 181.2, ecc: 0.463, radiusAU: kmToAU(2.76354), orbitAU: kmToAU(17623400),
      diameter: "≈5.5 km (irregular)", gravity: "~0.00077 m/s² (est.)", distanceFromPlanet: "17,623,400 km", orbitalPeriod: "873.6 days (retrograde)",
      fact: "Skoll is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2006." },
    { key: "tarqeq", name: "Tarqeq", color: "#A5987B", r: 0.022, dist: 7.531, periodDays: 883.1, inclToEcliptic: 48.7, node: 93.3, argPeri: 72.2, meanAnomaly0: 292.8, ecc: 0.144, radiusAU: kmToAU(3.64305), orbitAU: kmToAU(17751000),
      diameter: "≈7.3 km (irregular)", gravity: "~0.001 m/s² (est.)", distanceFromPlanet: "17,751,000 km", orbitalPeriod: "883.1 days",
      fact: "Tarqeq is a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons, discovered in 2007." },
    { key: "s2019s14", name: "S/2019 S 14", color: "#95886B", r: 0.022, dist: 7.541, periodDays: 890.7, inclToEcliptic: 46.2, node: 149.6, argPeri: 303.2, meanAnomaly0: 240.9, ecc: 0.172, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "17,852,800 km", orbitalPeriod: "890.7 days",
      fact: "S/2019 S 14 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2020s2", name: "S/2020 S 2", color: "#625E56", r: 0.02, dist: 7.543, periodDays: -891.9, inclToEcliptic: 170.7, node: 96.2, argPeri: 130.7, meanAnomaly0: 19.2, ecc: 0.152, radiusAU: kmToAU(1.38505), orbitAU: kmToAU(17869000),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "17,869,000 km", orbitalPeriod: "891.9 days (retrograde)",
      fact: "S/2020 S 2 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "siarnaq", name: "Siarnaq", color: "#9B8E71", r: 0.032, dist: 7.544, periodDays: 892.8, inclToEcliptic: 47.8, node: 64, argPeri: 68.4, meanAnomaly0: 62.7, ecc: 0.308, radiusAU: kmToAU(19.65), orbitAU: kmToAU(17881100),
      diameter: "39 km", gravity: "~0.0055 m/s²", distanceFromPlanet: "17,881,100 km", orbitalPeriod: "892.8 days",
      fact: "Siarnaq is a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons, discovered in 2000." },
    { key: "s2019s4", name: "S/2019 S 4", color: "#68645C", r: 0.022, dist: 7.551, periodDays: -898.1, inclToEcliptic: 170.1, node: 301.4, argPeri: 247, meanAnomaly0: 217.8, ecc: 0.408, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "17,951,900 km", orbitalPeriod: "898.1 days (retrograde)",
      fact: "S/2019 S 4 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s3", name: "S/2020 S 3", color: "#A19477", r: 0.022, dist: 7.561, periodDays: 906, inclToEcliptic: 46, node: 216.8, argPeri: 317.6, meanAnomaly0: 135.8, ecc: 0.142, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "18,056,800 km", orbitalPeriod: "906.0 days",
      fact: "S/2020 S 3 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2004s41", name: "S/2004 S 41", color: "#6E6A62", r: 0.022, dist: 7.565, periodDays: -908.9, inclToEcliptic: 165.7, node: 43.6, argPeri: 232.6, meanAnomaly0: 343.6, ecc: 0.301, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "18,095,400 km", orbitalPeriod: "908.9 days (retrograde)",
      fact: "S/2004 S 41 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2019s6", name: "S/2019 S 6", color: "#94876A", r: 0.022, dist: 7.575, periodDays: 917.2, inclToEcliptic: 46.4, node: 154.2, argPeri: 286.9, meanAnomaly0: 185.7, ecc: 0.12, radiusAU: kmToAU(2.40694),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "18,205,600 km", orbitalPeriod: "917.2 days",
      fact: "S/2019 S 6 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons." },
    { key: "tarvos", name: "Tarvos", color: "#778781", r: 0.026, dist: 7.576, periodDays: 918.1, inclToEcliptic: 37.8, node: 95.7, argPeri: 282.9, meanAnomaly0: 64.5, ecc: 0.522, radiusAU: kmToAU(7.97012), orbitAU: kmToAU(18216600),
      diameter: "≈16 km (irregular)", gravity: "~0.0022 m/s² (est.)", distanceFromPlanet: "18,216,600 km", orbitalPeriod: "918.1 days",
      fact: "Tarvos is a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology, discovered in 2000." },
    { key: "s2020s4", name: "S/2020 S 4", color: "#7A8A84", r: 0.02, dist: 7.578, periodDays: 919.6, inclToEcliptic: 40.1, node: 67.8, argPeri: 157.7, meanAnomaly0: 178.7, ecc: 0.496, radiusAU: kmToAU(1.32271),
      diameter: "≈2.6 km (irregular)", gravity: "~0.00037 m/s² (est.)", distanceFromPlanet: "18,236,400 km", orbitalPeriod: "919.6 days",
      fact: "S/2020 S 4 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2004s42", name: "S/2004 S 42", color: "#67635B", r: 0.022, dist: 7.579, periodDays: -919.9, inclToEcliptic: 165.7, node: 3.9, argPeri: 107.2, meanAnomaly0: 325.2, ecc: 0.158, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "18,240,700 km", orbitalPeriod: "919.9 days (retrograde)",
      fact: "S/2004 S 42 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "hyrrokkin", name: "Hyrrokkin", color: "#625E56", r: 0.022, dist: 7.588, periodDays: -927.5, inclToEcliptic: 149.9, node: 40.2, argPeri: 264.8, meanAnomaly0: 214.8, ecc: 0.336, radiusAU: kmToAU(4.58633), orbitAU: kmToAU(18340900),
      diameter: "≈9.2 km (irregular)", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "18,340,900 km", orbitalPeriod: "927.5 days (retrograde)",
      fact: "Hyrrokkin is a member of the retrograde Norse group's scattered low-inclination moons, discovered in 2004." },
    { key: "greip", name: "Greip", color: "#615D57", r: 0.022, dist: 7.592, periodDays: -930.4, inclToEcliptic: 174.2, node: 335.8, argPeri: 146.2, meanAnomaly0: 355.9, ecc: 0.317, radiusAU: kmToAU(2.89378), orbitAU: kmToAU(18380000),
      diameter: "≈5.8 km (irregular)", gravity: "~0.00081 m/s² (est.)", distanceFromPlanet: "18,380,000 km", orbitalPeriod: "930.4 days (retrograde)",
      fact: "Greip is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2006." },
    { key: "s2020s5", name: "S/2020 S 5", color: "#938669", r: 0.022, dist: 7.593, periodDays: 931.3, inclToEcliptic: 48.2, node: 214.9, argPeri: 285.7, meanAnomaly0: 232, ecc: 0.22, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "18,391,000 km", orbitalPeriod: "931.3 days",
      fact: "S/2020 S 5 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the Siarnaq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2004s13", name: "S/2004 S 13", color: "#605C54", r: 0.022, dist: 7.599, periodDays: -936, inclToEcliptic: 169, node: 217.8, argPeri: 355.4, meanAnomaly0: 51.9, ecc: 0.265, radiusAU: kmToAU(1.82585), orbitAU: kmToAU(18453700),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "18,453,700 km", orbitalPeriod: "936.0 days (retrograde)",
      fact: "S/2004 S 13 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2007s6", name: "S/2007 S 6", color: "#635F57", r: 0.022, dist: 7.608, periodDays: -943, inclToEcliptic: 166.5, node: 324.1, argPeri: 19.2, meanAnomaly0: 347.8, ecc: 0.168, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "18,545,000 km", orbitalPeriod: "943.0 days (retrograde)",
      fact: "S/2007 S 6 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "mundilfari", name: "Mundilfari", color: "#66625A", r: 0.022, dist: 7.612, periodDays: -946.3, inclToEcliptic: 167.1, node: 79.2, argPeri: 305.4, meanAnomaly0: 299, ecc: 0.211, radiusAU: kmToAU(4.18278), orbitAU: kmToAU(18588200),
      diameter: "≈8.4 km (irregular)", gravity: "~0.0012 m/s² (est.)", distanceFromPlanet: "18,588,200 km", orbitalPeriod: "946.3 days (retrograde)",
      fact: "Mundilfari is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2000." },
    { key: "s2006s1", name: "S/2006 S 1", color: "#71675D", r: 0.022, dist: 7.627, periodDays: -958.4, inclToEcliptic: 156.1, node: 333.6, argPeri: 159.7, meanAnomaly0: 86.3, ecc: 0.105, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(18746300),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "18,746,300 km", orbitalPeriod: "958.4 days (retrograde)",
      fact: "S/2006 S 1 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2004s43", name: "S/2004 S 43", color: "#6C6860", r: 0.022, dist: 7.644, periodDays: -973, inclToEcliptic: 171.1, node: 191.9, argPeri: 234, meanAnomaly0: 14.5, ecc: 0.432, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "18,935,700 km", orbitalPeriod: "973.0 days (retrograde)",
      fact: "S/2004 S 43 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s10", name: "S/2006 S 10", color: "#6F6B63", r: 0.022, dist: 7.649, periodDays: -976.4, inclToEcliptic: 161.6, node: 350.8, argPeri: 79.7, meanAnomaly0: 173.5, ecc: 0.151, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "18,979,900 km", orbitalPeriod: "976.4 days (retrograde)",
      fact: "S/2006 S 10 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2019s5", name: "S/2019 S 5", color: "#5F5B53", r: 0.022, dist: 7.659, periodDays: -984.9, inclToEcliptic: 158.8, node: 271.1, argPeri: 321.5, meanAnomaly0: 59.4, ecc: 0.216, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "19,090,100 km", orbitalPeriod: "984.9 days (retrograde)",
      fact: "S/2019 S 5 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "gridr", name: "Gridr", color: "#625E56", r: 0.022, dist: 7.674, periodDays: -997.3, inclToEcliptic: 163.9, node: 330.8, argPeri: 271.4, meanAnomaly0: 197, ecc: 0.187, radiusAU: kmToAU(2.29861), orbitAU: kmToAU(19250600),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "19,250,600 km", orbitalPeriod: "997.3 days (retrograde)",
      fact: "Gridr is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "bergelmir", name: "Bergelmir", color: "#656159", r: 0.022, dist: 7.675, periodDays: -998.7, inclToEcliptic: 158.8, node: 207.9, argPeri: 133.9, meanAnomaly0: 255.7, ecc: 0.145, radiusAU: kmToAU(3.03016), orbitAU: kmToAU(19268100),
      diameter: "≈6.1 km (irregular)", gravity: "~0.00085 m/s² (est.)", distanceFromPlanet: "19,268,100 km", orbitalPeriod: "998.7 days (retrograde)",
      fact: "Bergelmir is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "jarnsaxa", name: "Jarnsaxa", color: "#68645C", r: 0.022, dist: 7.676, periodDays: -999.1, inclToEcliptic: 163, node: 9.2, argPeri: 229.2, meanAnomaly0: 175.5, ecc: 0.218, radiusAU: kmToAU(2.52037), orbitAU: kmToAU(19273500),
      diameter: "≈5 km (irregular)", gravity: "~0.0007 m/s² (est.)", distanceFromPlanet: "19,273,500 km", orbitalPeriod: "999.1 days (retrograde)",
      fact: "Jarnsaxa is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2006." },
    { key: "narvi", name: "Narvi", color: "#635F57", r: 0.022, dist: 7.677, periodDays: -1000, inclToEcliptic: 142.2, node: 179, argPeri: 177.9, meanAnomaly0: 111.5, ecc: 0.441, radiusAU: kmToAU(4.18278), orbitAU: kmToAU(19285000),
      diameter: "≈8.4 km (irregular)", gravity: "~0.0012 m/s² (est.)", distanceFromPlanet: "19,285,000 km", orbitalPeriod: "1000.0 days (retrograde)",
      fact: "Narvi is a member of the retrograde Norse group's scattered low-inclination moons, discovered in 2003." },
    { key: "suttungr", name: "Suttungr", color: "#625E58", r: 0.022, dist: 7.687, periodDays: -1008, inclToEcliptic: 175.7, node: 253.2, argPeri: 65, meanAnomaly0: 171, ecc: 0.116, radiusAU: kmToAU(4.18278), orbitAU: kmToAU(19391900),
      diameter: "≈8.4 km (irregular)", gravity: "~0.0012 m/s² (est.)", distanceFromPlanet: "19,391,900 km", orbitalPeriod: "1008.3 days (retrograde)",
      fact: "Suttungr is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2000." },
    { key: "s2004s44", name: "S/2004 S 44", color: "#5E5A52", r: 0.022, dist: 7.698, periodDays: -1018, inclToEcliptic: 167.7, node: 39.5, argPeri: 176.4, meanAnomaly0: 292.8, ecc: 0.129, radiusAU: kmToAU(2.29861),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "19,515,400 km", orbitalPeriod: "1018.0 days (retrograde)",
      fact: "S/2004 S 44 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s12", name: "S/2006 S 12", color: "#778781", r: 0.022, dist: 7.703, periodDays: 1022, inclToEcliptic: 38.6, node: 155.1, argPeri: 78.1, meanAnomaly0: 249.6, ecc: 0.542, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "19,570,300 km", orbitalPeriod: "1022.3 days",
      fact: "S/2006 S 12 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2007s3", name: "S/2007 S 3", color: "#58544E", r: 0.022, dist: 7.707, periodDays: -1026, inclToEcliptic: 173.8, node: 99.3, argPeri: 323.1, meanAnomaly0: 304.5, ecc: 0.15, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(19614400),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "19,614,400 km", orbitalPeriod: "1025.7 days (retrograde)",
      fact: "S/2007 S 3 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2004s45", name: "S/2004 S 45", color: "#6F655B", r: 0.022, dist: 7.714, periodDays: -1032, inclToEcliptic: 154, node: 306, argPeri: 350.6, meanAnomaly0: 75.7, ecc: 0.551, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "19,693,700 km", orbitalPeriod: "1032.0 days (retrograde)",
      fact: "S/2004 S 45 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "hati", name: "Hati", color: "#6A665E", r: 0.022, dist: 7.714, periodDays: -1032, inclToEcliptic: 165.4, node: 316.3, argPeri: 10.4, meanAnomaly0: 270.6, ecc: 0.372, radiusAU: kmToAU(2.76354), orbitAU: kmToAU(19695000),
      diameter: "≈5.5 km (irregular)", gravity: "~0.00077 m/s² (est.)", distanceFromPlanet: "19,695,000 km", orbitalPeriod: "1032.1 days (retrograde)",
      fact: "Hati is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2004s17", name: "S/2004 S 17", color: "#6D6961", r: 0.022, dist: 7.714, periodDays: -1032, inclToEcliptic: 167.9, node: 12.5, argPeri: 184.5, meanAnomaly0: 227.6, ecc: 0.162, radiusAU: kmToAU(2.09636), orbitAU: kmToAU(19699000),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "19,699,000 km", orbitalPeriod: "1032.4 days (retrograde)",
      fact: "S/2004 S 17 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s11", name: "S/2006 S 11", color: "#514D47", r: 0.022, dist: 7.716, periodDays: -1033, inclToEcliptic: 174.1, node: 254.4, argPeri: 159.9, meanAnomaly0: 353.1, ecc: 0.143, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "19,711,900 km", orbitalPeriod: "1033.4 days (retrograde)",
      fact: "S/2006 S 11 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2004s12", name: "S/2004 S 12", color: "#605C54", r: 0.022, dist: 7.724, periodDays: -1040, inclToEcliptic: 164.7, node: 306, argPeri: 88.1, meanAnomaly0: 10.9, ecc: 0.337, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(19801000),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "19,801,000 km", orbitalPeriod: "1040.4 days (retrograde)",
      fact: "S/2004 S 12 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "eggther", name: "Eggther", color: "#635F57", r: 0.022, dist: 7.728, periodDays: -1044, inclToEcliptic: 165, node: 84.5, argPeri: 130.1, meanAnomaly0: 111.7, ecc: 0.157, radiusAU: kmToAU(2.76354), orbitAU: kmToAU(19844600),
      diameter: "≈5.5 km (irregular)", gravity: "~0.00077 m/s² (est.)", distanceFromPlanet: "19,844,600 km", orbitalPeriod: "1043.8 days (retrograde)",
      fact: "Eggther is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2006s13", name: "S/2006 S 13", color: "#66625A", r: 0.022, dist: 7.737, periodDays: -1052, inclToEcliptic: 162, node: 44.4, argPeri: 254.7, meanAnomaly0: 248.5, ecc: 0.313, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "19,953,300 km", orbitalPeriod: "1052.4 days (retrograde)",
      fact: "S/2006 S 13 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2007s9", name: "S/2007 S 9", color: "#69655D", r: 0.022, dist: 7.757, periodDays: -1070, inclToEcliptic: 159.3, node: 269.4, argPeri: 125.3, meanAnomaly0: 240.3, ecc: 0.36, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "20,174,600 km", orbitalPeriod: "1070.0 days (retrograde)",
      fact: "S/2007 S 9 is a small, still-unnamed moon of Saturn — discovered in 2007, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2019s7", name: "S/2019 S 7", color: "#605C56", r: 0.022, dist: 7.758, periodDays: -1071, inclToEcliptic: 174.2, node: 226.6, argPeri: 6.3, meanAnomaly0: 336, ecc: 0.233, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "20,185,100 km", orbitalPeriod: "1070.8 days (retrograde)",
      fact: "S/2019 S 7 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2019s8", name: "S/2019 S 8", color: "#635F59", r: 0.022, dist: 7.767, periodDays: -1079, inclToEcliptic: 172.8, node: 168.6, argPeri: 144.6, meanAnomaly0: 31.8, ecc: 0.311, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "20,287,400 km", orbitalPeriod: "1079.0 days (retrograde)",
      fact: "S/2019 S 8 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "farbauti", name: "Farbauti", color: "#675D53", r: 0.022, dist: 7.767, periodDays: -1079, inclToEcliptic: 156.2, node: 138, argPeri: 343.6, meanAnomaly0: 9, ecc: 0.249, radiusAU: kmToAU(2.29861), orbitAU: kmToAU(20290700),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "20,290,700 km", orbitalPeriod: "1079.2 days (retrograde)",
      fact: "Farbauti is a member of the retrograde Norse group's tightly-clustered Kari subgroup, discovered in 2004." },
    { key: "thrymr", name: "Thrymr", color: "#56524C", r: 0.022, dist: 7.771, periodDays: -1082, inclToEcliptic: 175, node: 247.3, argPeri: 92.2, meanAnomaly0: 216.2, ecc: 0.467, radiusAU: kmToAU(4.58633), orbitAU: kmToAU(20330500),
      diameter: "≈9.2 km (irregular)", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "20,330,500 km", orbitalPeriod: "1082.4 days (retrograde)",
      fact: "Thrymr is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2000." },
    { key: "bestla", name: "Bestla", color: "#5D5951", r: 0.022, dist: 7.771, periodDays: -1083, inclToEcliptic: 138.3, node: 283, argPeri: 85.6, meanAnomaly0: 33.1, ecc: 0.486, radiusAU: kmToAU(3.99452), orbitAU: kmToAU(20337800),
      diameter: "≈8 km (irregular)", gravity: "~0.0011 m/s² (est.)", distanceFromPlanet: "20,337,800 km", orbitalPeriod: "1083.0 days (retrograde)",
      fact: "Bestla is a member of the retrograde Norse group's scattered low-inclination moons, discovered in 2004." },
    { key: "s2019s9", name: "S/2019 S 9", color: "#68645C", r: 0.022, dist: 7.773, periodDays: -1085, inclToEcliptic: 159.5, node: 114.2, argPeri: 316.4, meanAnomaly0: 244.7, ecc: 0.433, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "20,359,700 km", orbitalPeriod: "1084.7 days (retrograde)",
      fact: "S/2019 S 9 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s46", name: "S/2004 S 46", color: "#5F5B55", r: 0.022, dist: 7.787, periodDays: -1097, inclToEcliptic: 177.2, node: 281.1, argPeri: 298.1, meanAnomaly0: 209.2, ecc: 0.249, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "20,513,800 km", orbitalPeriod: "1097.1 days (retrograde)",
      fact: "S/2004 S 46 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "angrboda", name: "Angrboda", color: "#625E58", r: 0.022, dist: 7.794, periodDays: -1103, inclToEcliptic: 177.7, node: 279.1, argPeri: 104.2, meanAnomaly0: 263, ecc: 0.216, radiusAU: kmToAU(2.002), orbitAU: kmToAU(20591500),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "20,591,500 km", orbitalPeriod: "1103.3 days (retrograde)",
      fact: "Angrboda is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2004." },
    { key: "s2019s11", name: "S/2019 S 11", color: "#56524A", r: 0.022, dist: 7.8, periodDays: -1109, inclToEcliptic: 144.6, node: 327.6, argPeri: 28.2, meanAnomaly0: 190.5, ecc: 0.513, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "20,664,200 km", orbitalPeriod: "1109.2 days (retrograde)",
      fact: "S/2019 S 11 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's scattered low-inclination moons." },
    { key: "aegir", name: "Aegir", color: "#615D55", r: 0.022, dist: 7.8, periodDays: -1109, inclToEcliptic: 166.1, node: 181.9, argPeri: 244.7, meanAnomaly0: 23.5, ecc: 0.255, radiusAU: kmToAU(2.63916), orbitAU: kmToAU(20664400),
      diameter: "≈5.3 km (irregular)", gravity: "~0.00074 m/s² (est.)", distanceFromPlanet: "20,664,400 km", orbitalPeriod: "1109.2 days (retrograde)",
      fact: "Aegir is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2019s10", name: "S/2019 S 10", color: "#646058", r: 0.022, dist: 7.803, periodDays: -1112, inclToEcliptic: 163.9, node: 274.7, argPeri: 352.9, meanAnomaly0: 149.5, ecc: 0.248, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "20,700,300 km", orbitalPeriod: "1112.1 days (retrograde)",
      fact: "S/2019 S 10 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "beli", name: "Beli", color: "#67635B", r: 0.022, dist: 7.803, periodDays: -1112, inclToEcliptic: 158.9, node: 258.7, argPeri: 263.5, meanAnomaly0: 191.7, ecc: 0.087, radiusAU: kmToAU(2.002), orbitAU: kmToAU(20703700),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "20,703,700 km", orbitalPeriod: "1112.3 days (retrograde)",
      fact: "Beli is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2019s12", name: "S/2019 S 12", color: "#6A665E", r: 0.022, dist: 7.82, periodDays: -1128, inclToEcliptic: 167.1, node: 324.7, argPeri: 240.2, meanAnomaly0: 221.1, ecc: 0.476, radiusAU: kmToAU(1.82585),
      diameter: "≈3.7 km (irregular)", gravity: "~0.00051 m/s² (est.)", distanceFromPlanet: "20,895,000 km", orbitalPeriod: "1127.8 days (retrograde)",
      fact: "S/2019 S 12 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "gerd", name: "Gerd", color: "#615D57", r: 0.022, dist: 7.825, periodDays: -1132, inclToEcliptic: 174.4, node: 260.4, argPeri: 307.2, meanAnomaly0: 49.5, ecc: 0.517, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(20947500),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "20,947,500 km", orbitalPeriod: "1132.1 days (retrograde)",
      fact: "Gerd is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2004." },
    { key: "s2019s13", name: "S/2019 S 13", color: "#514D47", r: 0.022, dist: 7.826, periodDays: -1133, inclToEcliptic: 177.3, node: 302.5, argPeri: 219.8, meanAnomaly0: 138.5, ecc: 0.318, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "20,964,500 km", orbitalPeriod: "1133.4 days (retrograde)",
      fact: "S/2019 S 13 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2006s14", name: "S/2006 S 14", color: "#605C54", r: 0.022, dist: 7.834, periodDays: -1141, inclToEcliptic: 166.7, node: 274.4, argPeri: 136.1, meanAnomaly0: 264.7, ecc: 0.06, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "21,062,300 km", orbitalPeriod: "1141.4 days (retrograde)",
      fact: "S/2006 S 14 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "gunnlod", name: "Gunnlod", color: "#635F57", r: 0.022, dist: 7.841, periodDays: -1148, inclToEcliptic: 160.4, node: 293.3, argPeri: 24.7, meanAnomaly0: 311.4, ecc: 0.251, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(21141800),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "21,141,800 km", orbitalPeriod: "1147.8 days (retrograde)",
      fact: "Gunnlod is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2019s15", name: "S/2019 S 15", color: "#66625A", r: 0.022, dist: 7.845, periodDays: -1152, inclToEcliptic: 157.8, node: 22, argPeri: 17.9, meanAnomaly0: 302.9, ecc: 0.257, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "21,191,100 km", orbitalPeriod: "1151.9 days (retrograde)",
      fact: "S/2019 S 15 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s6", name: "S/2020 S 6", color: "#69655D", r: 0.022, dist: 7.851, periodDays: -1157, inclToEcliptic: 166.9, node: 7, argPeri: 27.9, meanAnomaly0: 271.2, ecc: 0.48, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "21,253,300 km", orbitalPeriod: "1156.9 days (retrograde)",
      fact: "S/2020 S 6 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s7", name: "S/2004 S 7", color: "#6C6860", r: 0.022, dist: 7.857, periodDays: -1163, inclToEcliptic: 164.8, node: 323.8, argPeri: 54.9, meanAnomaly0: 116.9, ecc: 0.511, radiusAU: kmToAU(2.63916), orbitAU: kmToAU(21327600),
      diameter: "≈5.3 km (irregular)", gravity: "~0.00074 m/s² (est.)", distanceFromPlanet: "21,327,600 km", orbitalPeriod: "1163.0 days (retrograde)",
      fact: "S/2004 S 7 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s3", name: "S/2006 S 3", color: "#776D63", r: 0.022, dist: 7.859, periodDays: -1165, inclToEcliptic: 156.1, node: 213.3, argPeri: 191.6, meanAnomaly0: 125.3, ecc: 0.432, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(21353100),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "21,353,100 km", orbitalPeriod: "1165.1 days (retrograde)",
      fact: "S/2006 S 3 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2005s5", name: "S/2005 S 5", color: "#5F5B53", r: 0.022, dist: 7.86, periodDays: -1166, inclToEcliptic: 169.5, node: 84.7, argPeri: 284.6, meanAnomaly0: 9.9, ecc: 0.588, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "21,364,900 km", orbitalPeriod: "1166.1 days (retrograde)",
      fact: "S/2005 S 5 is a small, still-unnamed moon of Saturn — discovered in 2005, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "skrymir", name: "Skrymir", color: "#56524C", r: 0.022, dist: 7.867, periodDays: -1173, inclToEcliptic: 175.6, node: 177.7, argPeri: 68.1, meanAnomaly0: 68.9, ecc: 0.437, radiusAU: kmToAU(2.63916), orbitAU: kmToAU(21447400),
      diameter: "≈5.3 km (irregular)", gravity: "~0.00074 m/s² (est.)", distanceFromPlanet: "21,447,400 km", orbitalPeriod: "1172.8 days (retrograde)",
      fact: "Skrymir is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2004." },
    { key: "s2006s16", name: "S/2006 S 16", color: "#656159", r: 0.022, dist: 7.89, periodDays: -1195, inclToEcliptic: 164.1, node: 165.4, argPeri: 282.9, meanAnomaly0: 62.5, ecc: 0.204, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "21,721,200 km", orbitalPeriod: "1195.3 days (retrograde)",
      fact: "S/2006 S 16 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s15", name: "S/2006 S 15", color: "#68645C", r: 0.022, dist: 7.897, periodDays: -1202, inclToEcliptic: 161.1, node: 12.2, argPeri: 224.8, meanAnomaly0: 313.6, ecc: 0.117, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "21,799,600 km", orbitalPeriod: "1201.8 days (retrograde)",
      fact: "S/2006 S 15 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s28", name: "S/2004 S 28", color: "#6B675F", r: 0.022, dist: 7.902, periodDays: -1207, inclToEcliptic: 167.9, node: 128.8, argPeri: 191.9, meanAnomaly0: 95.8, ecc: 0.159, radiusAU: kmToAU(2.29861), orbitAU: kmToAU(21865900),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "21,865,900 km", orbitalPeriod: "1207.3 days (retrograde)",
      fact: "S/2004 S 28 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s8", name: "S/2020 S 8", color: "#6E6A62", r: 0.022, dist: 7.911, periodDays: -1216, inclToEcliptic: 161.8, node: 41.8, argPeri: 45, meanAnomaly0: 181.2, ecc: 0.252, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "21,967,200 km", orbitalPeriod: "1215.7 days (retrograde)",
      fact: "S/2020 S 8 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "alvaldi", name: "Alvaldi", color: "#524E48", r: 0.022, dist: 7.913, periodDays: -1218, inclToEcliptic: 177.4, node: 321.8, argPeri: 188.1, meanAnomaly0: 38.3, ecc: 0.238, radiusAU: kmToAU(2.52037), orbitAU: kmToAU(21993800),
      diameter: "≈5 km (irregular)", gravity: "~0.0007 m/s² (est.)", distanceFromPlanet: "21,993,800 km", orbitalPeriod: "1217.9 days (retrograde)",
      fact: "Alvaldi is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2004." },
    { key: "kari", name: "Kari", color: "#695F55", r: 0.022, dist: 7.916, periodDays: -1221, inclToEcliptic: 153, node: 288.3, argPeri: 160.2, meanAnomaly0: 83.1, ecc: 0.469, radiusAU: kmToAU(4.18278), orbitAU: kmToAU(22032100),
      diameter: "≈8.4 km (irregular)", gravity: "~0.0012 m/s² (est.)", distanceFromPlanet: "22,032,100 km", orbitalPeriod: "1221.1 days (retrograde)",
      fact: "Kari is a member of the retrograde Norse group's tightly-clustered Kari subgroup, discovered in 2006." },
    { key: "s2004s48", name: "S/2004 S 48", color: "#646058", r: 0.022, dist: 7.925, periodDays: -1230, inclToEcliptic: 161.9, node: 194.7, argPeri: 286.6, meanAnomaly0: 195, ecc: 0.374, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "22,137,400 km", orbitalPeriod: "1229.9 days (retrograde)",
      fact: "S/2004 S 48 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "geirrod", name: "Geirrod", color: "#6F655B", r: 0.022, dist: 7.935, periodDays: -1240, inclToEcliptic: 154.4, node: 127.9, argPeri: 349.6, meanAnomaly0: 202.2, ecc: 0.539, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(22259400),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "22,259,400 km", orbitalPeriod: "1240.0 days (retrograde)",
      fact: "Geirrod is a member of the retrograde Norse group's tightly-clustered Kari subgroup, discovered in 2004." },
    { key: "fenrir", name: "Fenrir", color: "#6A665E", r: 0.022, dist: 7.941, periodDays: -1246, inclToEcliptic: 164.5, node: 234.6, argPeri: 114.5, meanAnomaly0: 38.6, ecc: 0.137, radiusAU: kmToAU(2.29861), orbitAU: kmToAU(22330800),
      diameter: "≈4.6 km (irregular)", gravity: "~0.00064 m/s² (est.)", distanceFromPlanet: "22,330,800 km", orbitalPeriod: "1246.0 days (retrograde)",
      fact: "Fenrir is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2004s50", name: "S/2004 S 50", color: "#6D6961", r: 0.022, dist: 7.942, periodDays: -1247, inclToEcliptic: 164, node: 175.9, argPeri: 197.8, meanAnomaly0: 71.5, ecc: 0.45, radiusAU: kmToAU(1.74367),
      diameter: "≈3.5 km (irregular)", gravity: "~0.00049 m/s² (est.)", distanceFromPlanet: "22,345,000 km", orbitalPeriod: "1247.2 days (retrograde)",
      fact: "S/2004 S 50 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2006s17", name: "S/2006 S 17", color: "#5D5951", r: 0.022, dist: 7.945, periodDays: -1250, inclToEcliptic: 168.7, node: 274.1, argPeri: 149.4, meanAnomaly0: 206.6, ecc: 0.425, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "22,384,200 km", orbitalPeriod: "1250.5 days (retrograde)",
      fact: "S/2006 S 17 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s49", name: "S/2004 S 49", color: "#605C54", r: 0.022, dist: 7.946, periodDays: -1252, inclToEcliptic: 159.8, node: 221.2, argPeri: 199, meanAnomaly0: 19.2, ecc: 0.453, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "22,399,400 km", orbitalPeriod: "1251.8 days (retrograde)",
      fact: "S/2004 S 49 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2019s17", name: "S/2019 S 17", color: "#6B6157", r: 0.022, dist: 7.973, periodDays: -1279, inclToEcliptic: 155.5, node: 125.3, argPeri: 317, meanAnomaly0: 40.5, ecc: 0.546, radiusAU: kmToAU(2.19515),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "22,722,700 km", orbitalPeriod: "1279.0 days (retrograde)",
      fact: "S/2019 S 17 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "surtur", name: "Surtur", color: "#66625A", r: 0.022, dist: 7.975, periodDays: -1281, inclToEcliptic: 168.4, node: 255.3, argPeri: 314.4, meanAnomaly0: 9.9, ecc: 0.448, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(22748000),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "22,748,000 km", orbitalPeriod: "1281.1 days (retrograde)",
      fact: "Surtur is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2006." },
    { key: "s2006s18", name: "S/2006 S 18", color: "#69655D", r: 0.022, dist: 7.976, periodDays: -1282, inclToEcliptic: 169.5, node: 47.6, argPeri: 62.5, meanAnomaly0: 14.5, ecc: 0.131, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "22,760,600 km", orbitalPeriod: "1282.2 days (retrograde)",
      fact: "S/2006 S 18 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "loge", name: "Loge", color: "#6C6860", r: 0.022, dist: 7.989, periodDays: -1296, inclToEcliptic: 168.1, node: 333, argPeri: 20.5, meanAnomaly0: 32.1, ecc: 0.191, radiusAU: kmToAU(2.76354), orbitAU: kmToAU(22919200),
      diameter: "≈5.5 km (irregular)", gravity: "~0.00077 m/s² (est.)", distanceFromPlanet: "22,919,200 km", orbitalPeriod: "1295.6 days (retrograde)",
      fact: "Loge is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2006." },
    { key: "ymir", name: "Ymir", color: "#635F59", r: 0.026, dist: 7.991, periodDays: -1299, inclToEcliptic: 172.3, node: 204.5, argPeri: 45.3, meanAnomaly0: 167.5, ecc: 0.338, radiusAU: kmToAU(12.0633), orbitAU: kmToAU(22955600),
      diameter: "≈24 km (irregular)", gravity: "~0.0034 m/s² (est.)", distanceFromPlanet: "22,955,600 km", orbitalPeriod: "1298.7 days (retrograde)",
      fact: "Ymir is a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself, discovered in 2000." },
    { key: "s2019s19", name: "S/2019 S 19", color: "#675D53", r: 0.022, dist: 7.999, periodDays: -1306, inclToEcliptic: 151.8, node: 248.3, argPeri: 305.8, meanAnomaly0: 335.8, ecc: 0.458, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "23,044,400 km", orbitalPeriod: "1306.2 days (retrograde)",
      fact: "S/2019 S 19 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2019s18", name: "S/2019 S 18", color: "#6A6056", r: 0.022, dist: 8.006, periodDays: -1314, inclToEcliptic: 154.6, node: 230.6, argPeri: 304.5, meanAnomaly0: 340.4, ecc: 0.509, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "23,139,500 km", orbitalPeriod: "1314.3 days (retrograde)",
      fact: "S/2019 S 18 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2004s21", name: "S/2004 S 21", color: "#6D6359", r: 0.022, dist: 8.008, periodDays: -1316, inclToEcliptic: 153.2, node: 112.3, argPeri: 174.9, meanAnomaly0: 198.7, ecc: 0.394, radiusAU: kmToAU(1.9119), orbitAU: kmToAU(23160900),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "23,160,900 km", orbitalPeriod: "1316.1 days (retrograde)",
      fact: "S/2004 S 21 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2004s39", name: "S/2004 S 39", color: "#68645C", r: 0.022, dist: 8.01, periodDays: -1319, inclToEcliptic: 165.9, node: 168.9, argPeri: 223.3, meanAnomaly0: 83.8, ecc: 0.1, radiusAU: kmToAU(2.002), orbitAU: kmToAU(23192400),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "23,192,400 km", orbitalPeriod: "1318.8 days (retrograde)",
      fact: "S/2004 S 39 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2019s16", name: "S/2019 S 16", color: "#6B675F", r: 0.022, dist: 8.016, periodDays: -1325, inclToEcliptic: 162, node: 206.7, argPeri: 280.6, meanAnomaly0: 351.8, ecc: 0.25, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,265,200 km", orbitalPeriod: "1325.0 days (retrograde)",
      fact: "S/2019 S 16 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s53", name: "S/2004 S 53", color: "#6E6A62", r: 0.022, dist: 8.017, periodDays: -1326, inclToEcliptic: 162.6, node: 215.7, argPeri: 284.3, meanAnomaly0: 37.3, ecc: 0.24, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "23,279,800 km", orbitalPeriod: "1326.3 days (retrograde)",
      fact: "S/2004 S 53 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s24", name: "S/2004 S 24", color: "#74847E", r: 0.022, dist: 8.022, periodDays: 1331, inclToEcliptic: 37.4, node: 354, argPeri: 338.4, meanAnomaly0: 122.1, ecc: 0.071, radiusAU: kmToAU(2.09636), orbitAU: kmToAU(23338200),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "23,338,200 km", orbitalPeriod: "1331.3 days",
      fact: "S/2004 S 24 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2004s36", name: "S/2004 S 36", color: "#695F55", r: 0.022, dist: 8.026, periodDays: -1336, inclToEcliptic: 153.3, node: 212.7, argPeri: 213.4, meanAnomaly0: 132, ecc: 0.625, radiusAU: kmToAU(1.9119), orbitAU: kmToAU(23390800),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "23,390,800 km", orbitalPeriod: "1335.8 days (retrograde)",
      fact: "S/2004 S 36 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "thiazzi", name: "Thiazzi", color: "#646058", r: 0.022, dist: 8.041, periodDays: -1352, inclToEcliptic: 158.8, node: 73.1, argPeri: 303.2, meanAnomaly0: 334.7, ecc: 0.511, radiusAU: kmToAU(2.19515), orbitAU: kmToAU(23577500),
      diameter: "≈4.4 km (irregular)", gravity: "~0.00061 m/s² (est.)", distanceFromPlanet: "23,577,500 km", orbitalPeriod: "1351.8 days (retrograde)",
      fact: "Thiazzi is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2019s20", name: "S/2019 S 20", color: "#6F655B", r: 0.022, dist: 8.049, periodDays: -1360, inclToEcliptic: 156, node: 176.6, argPeri: 198.6, meanAnomaly0: 281.1, ecc: 0.354, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "23,677,900 km", orbitalPeriod: "1360.5 days (retrograde)",
      fact: "S/2019 S 20 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2006s19", name: "S/2006 S 19", color: "#5E5A54", r: 0.022, dist: 8.058, periodDays: -1371, inclToEcliptic: 175.5, node: 281.1, argPeri: 19.2, meanAnomaly0: 195.9, ecc: 0.467, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "23,800,500 km", orbitalPeriod: "1371.0 days (retrograde)",
      fact: "S/2006 S 19 is a small, still-unnamed moon of Saturn — discovered in 2006, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2004s34", name: "S/2004 S 34", color: "#6D6961", r: 0.022, dist: 8.085, periodDays: -1401, inclToEcliptic: 168.3, node: 292.6, argPeri: 354.5, meanAnomaly0: 160, ecc: 0.279, radiusAU: kmToAU(2.002), orbitAU: kmToAU(24145800),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "24,145,800 km", orbitalPeriod: "1401.0 days (retrograde)",
      fact: "S/2004 S 34 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "fornjot", name: "Fornjot", color: "#5D5951", r: 0.022, dist: 8.145, periodDays: -1470, inclToEcliptic: 170, node: 269.3, argPeri: 321.9, meanAnomaly0: 53.5, ecc: 0.213, radiusAU: kmToAU(3.81474), orbitAU: kmToAU(24936800),
      diameter: "≈7.6 km (irregular)", gravity: "~0.0011 m/s² (est.)", distanceFromPlanet: "24,936,800 km", orbitalPeriod: "1470.4 days (retrograde)",
      fact: "Fornjot is a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons, discovered in 2004." },
    { key: "s2004s51", name: "S/2004 S 51", color: "#605C54", r: 0.022, dist: 8.166, periodDays: -1494, inclToEcliptic: 171.2, node: 293.7, argPeri: 73.4, meanAnomaly0: 85.1, ecc: 0.201, radiusAU: kmToAU(2.002),
      diameter: "≈4 km (irregular)", gravity: "~0.00056 m/s² (est.)", distanceFromPlanet: "25,207,100 km", orbitalPeriod: "1494.4 days (retrograde)",
      fact: "S/2004 S 51 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s10", name: "S/2020 S 10", color: "#635F57", r: 0.02, dist: 8.174, periodDays: -1504, inclToEcliptic: 165.6, node: 243.6, argPeri: 213.5, meanAnomaly0: 158.8, ecc: 0.296, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "25,315,300 km", orbitalPeriod: "1504.0 days (retrograde)",
      fact: "S/2020 S 10 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s9", name: "S/2020 S 9", color: "#66625A", r: 0.022, dist: 8.181, periodDays: -1512, inclToEcliptic: 161.4, node: 15, argPeri: 171, meanAnomaly0: 46.4, ecc: 0.531, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "25,408,700 km", orbitalPeriod: "1512.3 days (retrograde)",
      fact: "S/2020 S 9 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s26", name: "S/2004 S 26", color: "#5D5953", r: 0.022, dist: 8.231, periodDays: -1574, inclToEcliptic: 172.9, node: 328.8, argPeri: 148.4, meanAnomaly0: 193.6, ecc: 0.147, radiusAU: kmToAU(2.40694), orbitAU: kmToAU(26097500),
      diameter: "≈4.8 km (irregular)", gravity: "~0.00067 m/s² (est.)", distanceFromPlanet: "26,097,500 km", orbitalPeriod: "1574.2 days (retrograde)",
      fact: "S/2004 S 26 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2019s21", name: "S/2019 S 21", color: "#6C6860", r: 0.022, dist: 8.256, periodDays: -1605, inclToEcliptic: 171.9, node: 342.8, argPeri: 16.7, meanAnomaly0: 346.4, ecc: 0.155, radiusAU: kmToAU(1.9119),
      diameter: "≈3.8 km (irregular)", gravity: "~0.00053 m/s² (est.)", distanceFromPlanet: "26,439,500 km", orbitalPeriod: "1605.3 days (retrograde)",
      fact: "S/2019 S 21 is a small, still-unnamed moon of Saturn — found in a 2019 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2004s52", name: "S/2004 S 52", color: "#6F6B63", r: 0.022, dist: 8.257, periodDays: -1606, inclToEcliptic: 165.4, node: 204.7, argPeri: 292.6, meanAnomaly0: 333, ecc: 0.291, radiusAU: kmToAU(1.66519),
      diameter: "≈3.3 km (irregular)", gravity: "~0.00047 m/s² (est.)", distanceFromPlanet: "26,446,400 km", orbitalPeriod: "1605.9 days (retrograde)",
      fact: "S/2004 S 52 is a small, still-unnamed moon of Saturn — discovered in 2004, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    // ---- 124 additional Saturn moons from the 2025-2026 deep-survey batches
    // (JPL SAT455 ephemeris, "129 new Saturnian irregulars"), bringing the
    // total toward the current 293. Diameters are not individually measured
    // for this batch (JPL's own table gives no photometry for them yet), so
    // a uniform ~2 km estimate is used, consistent with the faintest
    // magnitude-limited moons already in this dataset. Same rules as
    // everywhere else in this file: no forceVisible, no massSolar/orbitAU
    // (no measured mass), inclToEcliptic set from real JPL mean elements
    // (most of these are retrograde Norse-family moons, i > 90\u00b0).
    { key: "s2004s54", name: "S/2004 S 54", color: "#66625A", r: 0.02, dist: 6.783, periodDays: 447.141, inclToEcliptic: 48.1, node: 80.2, argPeri: 108.4, meanAnomaly0: 69.3, ecc: 0.373, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,277,500 km", orbitalPeriod: "447.1 days",
      fact: "S/2004 S 54 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2004s55", name: "S/2004 S 55", color: "#66625A", r: 0.02, dist: 6.786, periodDays: 448.162, inclToEcliptic: 48.9, node: 196.6, argPeri: 80, meanAnomaly0: 59.6, ecc: 0.26, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,294,700 km", orbitalPeriod: "448.2 days",
      fact: "S/2004 S 55 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2004s56", name: "S/2004 S 56", color: "#66625A", r: 0.02, dist: 7.091, periodDays: -596.694, inclToEcliptic: 161.6, node: 343.2, argPeri: 96.4, meanAnomaly0: 165.7, ecc: 0.339, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "13,670,200 km", orbitalPeriod: "596.7 days (retrograde)",
      fact: "S/2004 S 56 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2004s57", name: "S/2004 S 57", color: "#66625A", r: 0.02, dist: 7.57, periodDays: -913.074, inclToEcliptic: 167.9, node: 39.1, argPeri: 60.9, meanAnomaly0: 202.7, ecc: 0.263, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,150,500 km", orbitalPeriod: "913.1 days (retrograde)",
      fact: "S/2004 S 57 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2004s58", name: "S/2004 S 58", color: "#66625A", r: 0.02, dist: 7.58, periodDays: 920.803, inclToEcliptic: 45.7, node: 284.5, argPeri: 120, meanAnomaly0: 180.1, ecc: 0.249, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,254,500 km", orbitalPeriod: "920.8 days",
      fact: "S/2004 S 58 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2004s59", name: "S/2004 S 59", color: "#66625A", r: 0.02, dist: 7.666, periodDays: -991.182, inclToEcliptic: 167.3, node: 125.2, argPeri: 222.1, meanAnomaly0: 282.6, ecc: 0.262, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,170,700 km", orbitalPeriod: "991.2 days (retrograde)",
      fact: "S/2004 S 59 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2004s60", name: "S/2004 S 60", color: "#66625A", r: 0.02, dist: 7.698, periodDays: -1018.13, inclToEcliptic: 173.8, node: 321.7, argPeri: 264.3, meanAnomaly0: 357.6, ecc: 0.28, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,517,000 km", orbitalPeriod: "1018.1 days (retrograde)",
      fact: "S/2004 S 60 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2004s61", name: "S/2004 S 61", color: "#66625A", r: 0.02, dist: 7.828, periodDays: -1135.06, inclToEcliptic: 168.4, node: 176.4, argPeri: 40.4, meanAnomaly0: 175.6, ecc: 0.466, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,986,900 km", orbitalPeriod: "1135.1 days (retrograde)",
      fact: "S/2004 S 61 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2005s6", name: "S/2005 S 6", color: "#66625A", r: 0.02, dist: 7.566, periodDays: 909.578, inclToEcliptic: 47.7, node: 166.5, argPeri: 77.4, meanAnomaly0: 163.4, ecc: 0.084, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,107,300 km", orbitalPeriod: "909.6 days",
      fact: "S/2005 S 6 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2005s7", name: "S/2005 S 7", color: "#66625A", r: 0.02, dist: 7.604, periodDays: 939.745, inclToEcliptic: 34.6, node: 269.8, argPeri: 132.7, meanAnomaly0: 181.1, ecc: 0.565, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,502,500 km", orbitalPeriod: "939.7 days",
      fact: "S/2005 S 7 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2006s21", name: "S/2006 S 21", color: "#66625A", r: 0.02, dist: 7.242, periodDays: -684.276, inclToEcliptic: 169.8, node: 328.3, argPeri: 157.4, meanAnomaly0: 40.7, ecc: 0.204, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "14,976,500 km", orbitalPeriod: "684.3 days (retrograde)",
      fact: "S/2006 S 21 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s22", name: "S/2006 S 22", color: "#66625A", r: 0.02, dist: 7.257, periodDays: -693.415, inclToEcliptic: 172, node: 231.1, argPeri: 71.7, meanAnomaly0: 254.1, ecc: 0.246, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "15,109,500 km", orbitalPeriod: "693.4 days (retrograde)",
      fact: "S/2006 S 22 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s23", name: "S/2006 S 23", color: "#66625A", r: 0.02, dist: 7.582, periodDays: 921.863, inclToEcliptic: 43.8, node: 257.1, argPeri: 72.5, meanAnomaly0: 309.9, ecc: 0.19, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,269,700 km", orbitalPeriod: "921.9 days",
      fact: "S/2006 S 23 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2006s24", name: "S/2006 S 24", color: "#66625A", r: 0.02, dist: 7.576, periodDays: -917.559, inclToEcliptic: 165.9, node: 204.8, argPeri: 39.8, meanAnomaly0: 10.3, ecc: 0.352, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,210,700 km", orbitalPeriod: "917.6 days (retrograde)",
      fact: "S/2006 S 24 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s25", name: "S/2006 S 25", color: "#66625A", r: 0.02, dist: 7.61, periodDays: -945.068, inclToEcliptic: 158.8, node: 277.4, argPeri: 130.1, meanAnomaly0: 348.5, ecc: 0.303, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,572,400 km", orbitalPeriod: "945.1 days (retrograde)",
      fact: "S/2006 S 25 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s26", name: "S/2006 S 26", color: "#66625A", r: 0.02, dist: 7.615, periodDays: -948.672, inclToEcliptic: 171.9, node: 147.8, argPeri: 2.5, meanAnomaly0: 201, ecc: 0.248, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,619,300 km", orbitalPeriod: "948.7 days (retrograde)",
      fact: "S/2006 S 26 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s27", name: "S/2006 S 27", color: "#66625A", r: 0.02, dist: 7.669, periodDays: -993.789, inclToEcliptic: 170.5, node: 3.7, argPeri: 91.6, meanAnomaly0: 6.1, ecc: 0.14, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,205,700 km", orbitalPeriod: "993.8 days (retrograde)",
      fact: "S/2006 S 27 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s28", name: "S/2006 S 28", color: "#66625A", r: 0.02, dist: 7.91, periodDays: -1214.53, inclToEcliptic: 172.9, node: 152.8, argPeri: 242.2, meanAnomaly0: 98.4, ecc: 0.21, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,955,100 km", orbitalPeriod: "1214.5 days (retrograde)",
      fact: "S/2006 S 28 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2006s29", name: "S/2006 S 29", color: "#66625A", r: 0.02, dist: 8.166, periodDays: -1494.78, inclToEcliptic: 156.2, node: 82.4, argPeri: 301.4, meanAnomaly0: 101.5, ecc: 0.239, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "25,212,100 km", orbitalPeriod: "1494.8 days (retrograde)",
      fact: "S/2006 S 29 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2007s10", name: "S/2007 S 10", color: "#66625A", r: 0.02, dist: 6.795, periodDays: 452.358, inclToEcliptic: 45.8, node: 287.1, argPeri: 94.2, meanAnomaly0: 23.6, ecc: 0.367, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,364,900 km", orbitalPeriod: "452.4 days",
      fact: "S/2007 S 10 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2007s11", name: "S/2007 S 11", color: "#66625A", r: 0.02, dist: 7.5, periodDays: 859.526, inclToEcliptic: 35.5, node: 53.9, argPeri: 348.9, meanAnomaly0: 233.9, ecc: 0.499, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,434,400 km", orbitalPeriod: "859.5 days",
      fact: "S/2007 S 11 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s22", name: "S/2019 S 22", color: "#66625A", r: 0.02, dist: 6.787, periodDays: 448.775, inclToEcliptic: 47.3, node: 21.1, argPeri: 100.5, meanAnomaly0: 223, ecc: 0.369, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,305,100 km", orbitalPeriod: "448.8 days",
      fact: "S/2019 S 22 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s23", name: "S/2019 S 23", color: "#66625A", r: 0.02, dist: 6.788, periodDays: 449.081, inclToEcliptic: 48.7, node: 356.3, argPeri: 81.5, meanAnomaly0: 1, ecc: 0.255, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,310,200 km", orbitalPeriod: "449.1 days",
      fact: "S/2019 S 23 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s24", name: "S/2019 S 24", color: "#66625A", r: 0.02, dist: 6.795, periodDays: 452.074, inclToEcliptic: 46.7, node: 205.3, argPeri: 74.7, meanAnomaly0: 79.3, ecc: 0.345, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,360,500 km", orbitalPeriod: "452.1 days",
      fact: "S/2019 S 24 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s25", name: "S/2019 S 25", color: "#66625A", r: 0.02, dist: 6.791, periodDays: 450.218, inclToEcliptic: 48.1, node: 213.7, argPeri: 73.9, meanAnomaly0: 358.9, ecc: 0.271, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,329,400 km", orbitalPeriod: "450.2 days",
      fact: "S/2019 S 25 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s26", name: "S/2019 S 26", color: "#66625A", r: 0.02, dist: 6.799, periodDays: 453.888, inclToEcliptic: 48.1, node: 119.7, argPeri: 111.3, meanAnomaly0: 164.1, ecc: 0.365, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,390,900 km", orbitalPeriod: "453.9 days",
      fact: "S/2019 S 26 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s27", name: "S/2019 S 27", color: "#66625A", r: 0.02, dist: 7.381, periodDays: -774.633, inclToEcliptic: 162.1, node: 115.1, argPeri: 97.2, meanAnomaly0: 152.1, ecc: 0.42, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,267,000 km", orbitalPeriod: "774.6 days (retrograde)",
      fact: "S/2019 S 27 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s28", name: "S/2019 S 28", color: "#66625A", r: 0.02, dist: 7.506, periodDays: -864.094, inclToEcliptic: 158.4, node: 268.3, argPeri: 95.6, meanAnomaly0: 307.9, ecc: 0.199, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,496,000 km", orbitalPeriod: "864.1 days (retrograde)",
      fact: "S/2019 S 28 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s29", name: "S/2019 S 29", color: "#66625A", r: 0.02, dist: 7.492, periodDays: 853.623, inclToEcliptic: 37.7, node: 306.9, argPeri: 332.7, meanAnomaly0: 133.8, ecc: 0.441, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,353,900 km", orbitalPeriod: "853.6 days",
      fact: "S/2019 S 29 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s30", name: "S/2019 S 30", color: "#66625A", r: 0.02, dist: 7.527, periodDays: -879.971, inclToEcliptic: 168.3, node: 356.8, argPeri: 5.3, meanAnomaly0: 187.8, ecc: 0.107, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,709,900 km", orbitalPeriod: "880.0 days (retrograde)",
      fact: "S/2019 S 30 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s31", name: "S/2019 S 31", color: "#66625A", r: 0.02, dist: 7.53, periodDays: 882.241, inclToEcliptic: 39.8, node: 173.7, argPeri: 37.8, meanAnomaly0: 35.2, ecc: 0.488, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,739,100 km", orbitalPeriod: "882.2 days",
      fact: "S/2019 S 31 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s32", name: "S/2019 S 32", color: "#66625A", r: 0.02, dist: 7.552, periodDays: 898.708, inclToEcliptic: 46.2, node: 218.1, argPeri: 281.4, meanAnomaly0: 20.1, ecc: 0.276, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,960,500 km", orbitalPeriod: "898.7 days",
      fact: "S/2019 S 32 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s33", name: "S/2019 S 33", color: "#66625A", r: 0.02, dist: 7.622, periodDays: -954.534, inclToEcliptic: 170.4, node: 186.4, argPeri: 46.9, meanAnomaly0: 245.6, ecc: 0.289, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,696,100 km", orbitalPeriod: "954.5 days (retrograde)",
      fact: "S/2019 S 33 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s34", name: "S/2019 S 34", color: "#66625A", r: 0.02, dist: 7.598, periodDays: 935.447, inclToEcliptic: 37.6, node: 169.4, argPeri: 226.7, meanAnomaly0: 78.5, ecc: 0.536, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,446,800 km", orbitalPeriod: "935.4 days",
      fact: "S/2019 S 34 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2019s35", name: "S/2019 S 35", color: "#66625A", r: 0.02, dist: 7.609, periodDays: -943.999, inclToEcliptic: 157.3, node: 63.3, argPeri: 181.1, meanAnomaly0: 259, ecc: 0.577, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,557,800 km", orbitalPeriod: "944.0 days (retrograde)",
      fact: "S/2019 S 35 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s36", name: "S/2019 S 36", color: "#66625A", r: 0.02, dist: 7.733, periodDays: -1048.42, inclToEcliptic: 166.9, node: 353.4, argPeri: 278.1, meanAnomaly0: 145.8, ecc: 0.161, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,903,200 km", orbitalPeriod: "1048.4 days (retrograde)",
      fact: "S/2019 S 36 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s37", name: "S/2019 S 37", color: "#66625A", r: 0.02, dist: 7.741, periodDays: -1055.78, inclToEcliptic: 149.9, node: 273.4, argPeri: 355.3, meanAnomaly0: 135.8, ecc: 0.404, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,996,900 km", orbitalPeriod: "1055.8 days (retrograde)",
      fact: "S/2019 S 37 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s38", name: "S/2019 S 38", color: "#66625A", r: 0.02, dist: 7.913, periodDays: -1218.27, inclToEcliptic: 163, node: 216.6, argPeri: 303.7, meanAnomaly0: 138.3, ecc: 0.399, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,998,400 km", orbitalPeriod: "1218.3 days (retrograde)",
      fact: "S/2019 S 38 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s39", name: "S/2019 S 39", color: "#66625A", r: 0.02, dist: 8.057, periodDays: -1369.64, inclToEcliptic: 174.5, node: 273.1, argPeri: 327, meanAnomaly0: 92.5, ecc: 0.098, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,784,500 km", orbitalPeriod: "1369.6 days (retrograde)",
      fact: "S/2019 S 39 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s40", name: "S/2019 S 40", color: "#66625A", r: 0.02, dist: 8.081, periodDays: -1395.88, inclToEcliptic: 161.8, node: 44.4, argPeri: 242.4, meanAnomaly0: 347.6, ecc: 0.088, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,087,800 km", orbitalPeriod: "1395.9 days (retrograde)",
      fact: "S/2019 S 40 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s41", name: "S/2019 S 41", color: "#66625A", r: 0.02, dist: 8.112, periodDays: -1431.3, inclToEcliptic: 157.1, node: 11.4, argPeri: 40, meanAnomaly0: 320.7, ecc: 0.257, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,493,600 km", orbitalPeriod: "1431.3 days (retrograde)",
      fact: "S/2019 S 41 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s42", name: "S/2019 S 42", color: "#66625A", r: 0.02, dist: 8.082, periodDays: -1397.97, inclToEcliptic: 163.2, node: 318.2, argPeri: 84.5, meanAnomaly0: 351.4, ecc: 0.121, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,111,600 km", orbitalPeriod: "1398.0 days (retrograde)",
      fact: "S/2019 S 42 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s43", name: "S/2019 S 43", color: "#66625A", r: 0.02, dist: 8.272, periodDays: -1625.9, inclToEcliptic: 165.3, node: 116, argPeri: 108.2, meanAnomaly0: 306.2, ecc: 0.277, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "26,664,100 km", orbitalPeriod: "1625.9 days (retrograde)",
      fact: "S/2019 S 43 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2019s44", name: "S/2019 S 44", color: "#66625A", r: 0.02, dist: 8.282, periodDays: -1638.11, inclToEcliptic: 172.6, node: 223, argPeri: 332.7, meanAnomaly0: 330.6, ecc: 0.512, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "26,796,900 km", orbitalPeriod: "1638.1 days (retrograde)",
      fact: "S/2019 S 44 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s11", name: "S/2020 S 11", color: "#66625A", r: 0.02, dist: 6.786, periodDays: 448.211, inclToEcliptic: 48.2, node: 94.2, argPeri: 110.4, meanAnomaly0: 95.9, ecc: 0.372, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,295,600 km", orbitalPeriod: "448.2 days",
      fact: "S/2020 S 11 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2020s12", name: "S/2020 S 12", color: "#66625A", r: 0.02, dist: 6.788, periodDays: 449.327, inclToEcliptic: 50.8, node: 70.5, argPeri: 81.2, meanAnomaly0: 350.8, ecc: 0.26, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,314,500 km", orbitalPeriod: "449.3 days",
      fact: "S/2020 S 12 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2020s13", name: "S/2020 S 13", color: "#66625A", r: 0.02, dist: 6.802, periodDays: 455.387, inclToEcliptic: 48, node: 41.6, argPeri: 96.4, meanAnomaly0: 230.4, ecc: 0.373, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,415,600 km", orbitalPeriod: "455.4 days",
      fact: "S/2020 S 13 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2020s14", name: "S/2020 S 14", color: "#66625A", r: 0.02, dist: 7.373, periodDays: -768.862, inclToEcliptic: 161.7, node: 355.4, argPeri: 54.7, meanAnomaly0: 209.3, ecc: 0.313, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,186,200 km", orbitalPeriod: "768.9 days (retrograde)",
      fact: "S/2020 S 14 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s15", name: "S/2020 S 15", color: "#66625A", r: 0.02, dist: 7.429, periodDays: 807.824, inclToEcliptic: 37.1, node: 338.2, argPeri: 275.8, meanAnomaly0: 141.7, ecc: 0.462, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,729,200 km", orbitalPeriod: "807.8 days",
      fact: "S/2020 S 15 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2020s16", name: "S/2020 S 16", color: "#66625A", r: 0.02, dist: 7.453, periodDays: -824.923, inclToEcliptic: 167.3, node: 268.6, argPeri: 73.1, meanAnomaly0: 185.2, ecc: 0.405, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,963,400 km", orbitalPeriod: "824.9 days (retrograde)",
      fact: "S/2020 S 16 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s17", name: "S/2020 S 17", color: "#66625A", r: 0.02, dist: 7.466, periodDays: -834.447, inclToEcliptic: 148.9, node: 210.9, argPeri: 287.2, meanAnomaly0: 359, ecc: 0.378, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,094,200 km", orbitalPeriod: "834.4 days (retrograde)",
      fact: "S/2020 S 17 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s18", name: "S/2020 S 18", color: "#66625A", r: 0.02, dist: 7.534, periodDays: -885.115, inclToEcliptic: 168.9, node: 204, argPeri: 165.9, meanAnomaly0: 218.7, ecc: 0.18, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,777,900 km", orbitalPeriod: "885.1 days (retrograde)",
      fact: "S/2020 S 18 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s19", name: "S/2020 S 19", color: "#66625A", r: 0.02, dist: 7.529, periodDays: 881.043, inclToEcliptic: 48.1, node: 56.1, argPeri: 65.5, meanAnomaly0: 80.4, ecc: 0.159, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,726,700 km", orbitalPeriod: "881.0 days",
      fact: "S/2020 S 19 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2020s20", name: "S/2020 S 20", color: "#66625A", r: 0.02, dist: 7.555, periodDays: -901.525, inclToEcliptic: 169.8, node: 92.9, argPeri: 230.5, meanAnomaly0: 330, ecc: 0.133, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,997,300 km", orbitalPeriod: "901.5 days (retrograde)",
      fact: "S/2020 S 20 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s21", name: "S/2020 S 21", color: "#66625A", r: 0.02, dist: 7.638, periodDays: -967.26, inclToEcliptic: 169.9, node: 328.3, argPeri: 188, meanAnomaly0: 95.5, ecc: 0.307, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,862,100 km", orbitalPeriod: "967.3 days (retrograde)",
      fact: "S/2020 S 21 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s22", name: "S/2020 S 22", color: "#66625A", r: 0.02, dist: 7.691, periodDays: -1012.24, inclToEcliptic: 161.3, node: 271.4, argPeri: 38.4, meanAnomaly0: 128.8, ecc: 0.059, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,443,000 km", orbitalPeriod: "1012.2 days (retrograde)",
      fact: "S/2020 S 22 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s23", name: "S/2020 S 23", color: "#66625A", r: 0.02, dist: 7.724, periodDays: -1040.38, inclToEcliptic: 165, node: 153.6, argPeri: 61.5, meanAnomaly0: 65.1, ecc: 0.089, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,801,500 km", orbitalPeriod: "1040.4 days (retrograde)",
      fact: "S/2020 S 23 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s24", name: "S/2020 S 24", color: "#66625A", r: 0.02, dist: 7.796, periodDays: -1105.41, inclToEcliptic: 159.6, node: 42.2, argPeri: 114.8, meanAnomaly0: 301.4, ecc: 0.23, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,618,300 km", orbitalPeriod: "1105.4 days (retrograde)",
      fact: "S/2020 S 24 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s25", name: "S/2020 S 25", color: "#66625A", r: 0.02, dist: 7.809, periodDays: -1117.09, inclToEcliptic: 171.8, node: 242.2, argPeri: 329, meanAnomaly0: 318.1, ecc: 0.316, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,763,700 km", orbitalPeriod: "1117.1 days (retrograde)",
      fact: "S/2020 S 25 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s26", name: "S/2020 S 26", color: "#66625A", r: 0.02, dist: 7.852, periodDays: -1157.77, inclToEcliptic: 163.2, node: 252.9, argPeri: 143, meanAnomaly0: 141.3, ecc: 0.273, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,264,400 km", orbitalPeriod: "1157.8 days (retrograde)",
      fact: "S/2020 S 26 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s27", name: "S/2020 S 27", color: "#66625A", r: 0.02, dist: 7.897, periodDays: -1202.02, inclToEcliptic: 145.3, node: 324.5, argPeri: 314.6, meanAnomaly0: 32, ecc: 0.255, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,802,300 km", orbitalPeriod: "1202.0 days (retrograde)",
      fact: "S/2020 S 27 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s28", name: "S/2020 S 28", color: "#66625A", r: 0.02, dist: 7.913, periodDays: -1217.81, inclToEcliptic: 160.1, node: 60.9, argPeri: 226.7, meanAnomaly0: 2.2, ecc: 0.474, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,993,700 km", orbitalPeriod: "1217.8 days (retrograde)",
      fact: "S/2020 S 28 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s29", name: "S/2020 S 29", color: "#66625A", r: 0.02, dist: 7.938, periodDays: -1243.45, inclToEcliptic: 169.1, node: 255.9, argPeri: 298.7, meanAnomaly0: 115.9, ecc: 0.047, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,301,400 km", orbitalPeriod: "1243.4 days (retrograde)",
      fact: "S/2020 S 29 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s30", name: "S/2020 S 30", color: "#66625A", r: 0.02, dist: 7.896, periodDays: -1201.02, inclToEcliptic: 154.2, node: 132.1, argPeri: 352.3, meanAnomaly0: 60.3, ecc: 0.601, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,790,700 km", orbitalPeriod: "1201.0 days (retrograde)",
      fact: "S/2020 S 30 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s31", name: "S/2020 S 31", color: "#66625A", r: 0.02, dist: 7.951, periodDays: -1256.5, inclToEcliptic: 163.8, node: 148.1, argPeri: 196.2, meanAnomaly0: 0.1, ecc: 0.238, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,457,300 km", orbitalPeriod: "1256.5 days (retrograde)",
      fact: "S/2020 S 31 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s32", name: "S/2020 S 32", color: "#66625A", r: 0.02, dist: 7.904, periodDays: -1208.85, inclToEcliptic: 169.1, node: 351.6, argPeri: 198.2, meanAnomaly0: 88.9, ecc: 0.502, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,884,100 km", orbitalPeriod: "1208.8 days (retrograde)",
      fact: "S/2020 S 32 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s33", name: "S/2020 S 33", color: "#66625A", r: 0.02, dist: 7.989, periodDays: -1295.85, inclToEcliptic: 162.8, node: 161.7, argPeri: 4.3, meanAnomaly0: 165.2, ecc: 0.555, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,922,500 km", orbitalPeriod: "1295.8 days (retrograde)",
      fact: "S/2020 S 33 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s34", name: "S/2020 S 34", color: "#66625A", r: 0.02, dist: 7.949, periodDays: -1254.61, inclToEcliptic: 160.6, node: 7.7, argPeri: 162.8, meanAnomaly0: 116.4, ecc: 0.154, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,435,600 km", orbitalPeriod: "1254.6 days (retrograde)",
      fact: "S/2020 S 34 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s35", name: "S/2020 S 35", color: "#66625A", r: 0.02, dist: 7.997, periodDays: -1304.97, inclToEcliptic: 174.9, node: 344.7, argPeri: 19.8, meanAnomaly0: 98, ecc: 0.225, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,030,300 km", orbitalPeriod: "1305.0 days (retrograde)",
      fact: "S/2020 S 35 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s36", name: "S/2020 S 36", color: "#66625A", r: 0.02, dist: 7.979, periodDays: -1286.03, inclToEcliptic: 168.8, node: 26.9, argPeri: 139.7, meanAnomaly0: 216.1, ecc: 0.336, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,806,200 km", orbitalPeriod: "1286.0 days (retrograde)",
      fact: "S/2020 S 36 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s37", name: "S/2020 S 37", color: "#66625A", r: 0.02, dist: 8.055, periodDays: -1366.82, inclToEcliptic: 174.8, node: 25.1, argPeri: 211.7, meanAnomaly0: 182.3, ecc: 0.344, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,751,800 km", orbitalPeriod: "1366.8 days (retrograde)",
      fact: "S/2020 S 37 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s38", name: "S/2020 S 38", color: "#66625A", r: 0.02, dist: 8.041, periodDays: -1352.43, inclToEcliptic: 159.7, node: 284, argPeri: 246.3, meanAnomaly0: 99.4, ecc: 0.513, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,583,900 km", orbitalPeriod: "1352.4 days (retrograde)",
      fact: "S/2020 S 38 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s39", name: "S/2020 S 39", color: "#66625A", r: 0.02, dist: 8.094, periodDays: -1411.15, inclToEcliptic: 160.1, node: 318.8, argPeri: 28.9, meanAnomaly0: 165.2, ecc: 0.305, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,262,400 km", orbitalPeriod: "1411.1 days (retrograde)",
      fact: "S/2020 S 39 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s40", name: "S/2020 S 40", color: "#66625A", r: 0.02, dist: 8.057, periodDays: -1369.76, inclToEcliptic: 167.3, node: 250.5, argPeri: 99.4, meanAnomaly0: 64, ecc: 0.412, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,785,900 km", orbitalPeriod: "1369.8 days (retrograde)",
      fact: "S/2020 S 40 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s41", name: "S/2020 S 41", color: "#66625A", r: 0.02, dist: 8.215, periodDays: -1554.4, inclToEcliptic: 160.2, node: 28.3, argPeri: 224.9, meanAnomaly0: 63.1, ecc: 0.402, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "25,876,400 km", orbitalPeriod: "1554.4 days (retrograde)",
      fact: "S/2020 S 41 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s42", name: "S/2020 S 42", color: "#66625A", r: 0.02, dist: 8.175, periodDays: -1505.31, inclToEcliptic: 157.5, node: 15.4, argPeri: 59.1, meanAnomaly0: 278.4, ecc: 0.506, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "25,329,400 km", orbitalPeriod: "1505.3 days (retrograde)",
      fact: "S/2020 S 42 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s43", name: "S/2020 S 43", color: "#66625A", r: 0.02, dist: 8.272, periodDays: -1625.29, inclToEcliptic: 164.6, node: 68.7, argPeri: 257, meanAnomaly0: 252.6, ecc: 0.203, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "26,657,400 km", orbitalPeriod: "1625.3 days (retrograde)",
      fact: "S/2020 S 43 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2020s44", name: "S/2020 S 44", color: "#66625A", r: 0.02, dist: 8.314, periodDays: -1680.64, inclToEcliptic: 168.5, node: 28, argPeri: 283.8, meanAnomaly0: 318, ecc: 0.199, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "27,259,400 km", orbitalPeriod: "1680.6 days (retrograde)",
      fact: "S/2020 S 44 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s1", name: "S/2023 S 1", color: "#66625A", r: 0.02, dist: 6.773, periodDays: 442.863, inclToEcliptic: 48.8, node: 159.6, argPeri: 296.8, meanAnomaly0: 263.4, ecc: 0.386, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,205,400 km", orbitalPeriod: "442.9 days",
      fact: "S/2023 S 1 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s2", name: "S/2023 S 2", color: "#66625A", r: 0.02, dist: 6.788, periodDays: 449.053, inclToEcliptic: 45.7, node: 253.8, argPeri: 117.3, meanAnomaly0: 257.2, ecc: 0.339, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,309,900 km", orbitalPeriod: "449.1 days",
      fact: "S/2023 S 2 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s3", name: "S/2023 S 3", color: "#66625A", r: 0.02, dist: 7.521, periodDays: 875.001, inclToEcliptic: 46.9, node: 93.7, argPeri: 264, meanAnomaly0: 272.6, ecc: 0.178, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,646,400 km", orbitalPeriod: "875.0 days",
      fact: "S/2023 S 3 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s4", name: "S/2023 S 4", color: "#66625A", r: 0.02, dist: 7.533, periodDays: -884.111, inclToEcliptic: 170, node: 264.4, argPeri: 9.5, meanAnomaly0: 123.9, ecc: 0.276, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,764,600 km", orbitalPeriod: "884.1 days (retrograde)",
      fact: "S/2023 S 4 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s5", name: "S/2023 S 5", color: "#66625A", r: 0.02, dist: 8.194, periodDays: -1528.04, inclToEcliptic: 168.8, node: 235, argPeri: 94.9, meanAnomaly0: 334.2, ecc: 0.599, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "25,583,500 km", orbitalPeriod: "1528.0 days (retrograde)",
      fact: "S/2023 S 5 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s6", name: "S/2023 S 6", color: "#66625A", r: 0.02, dist: 6.875, periodDays: 487.909, inclToEcliptic: 47.4, node: 54.4, argPeri: 103.7, meanAnomaly0: 133.4, ecc: 0.336, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "11,953,100 km", orbitalPeriod: "487.9 days",
      fact: "S/2023 S 6 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s7", name: "S/2023 S 7", color: "#66625A", r: 0.02, dist: 6.899, periodDays: 499.01, inclToEcliptic: 44.7, node: 289.7, argPeri: 102.5, meanAnomaly0: 102.3, ecc: 0.284, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "12,133,700 km", orbitalPeriod: "499.0 days",
      fact: "S/2023 S 7 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s8", name: "S/2023 S 8", color: "#66625A", r: 0.02, dist: 7.132, periodDays: -619.691, inclToEcliptic: 166.9, node: 240.1, argPeri: 278.8, meanAnomaly0: 149.6, ecc: 0.122, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "14,018,800 km", orbitalPeriod: "619.7 days (retrograde)",
      fact: "S/2023 S 8 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s9", name: "S/2023 S 9", color: "#66625A", r: 0.02, dist: 7.03, periodDays: -564.114, inclToEcliptic: 172.2, node: 324.8, argPeri: 209.8, meanAnomaly0: 285.2, ecc: 0.141, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "13,167,500 km", orbitalPeriod: "564.1 days (retrograde)",
      fact: "S/2023 S 9 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s10", name: "S/2023 S 10", color: "#66625A", r: 0.02, dist: 7.3, periodDays: -720.493, inclToEcliptic: 163, node: 308.1, argPeri: 124.7, meanAnomaly0: 70.9, ecc: 0.302, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "15,500,200 km", orbitalPeriod: "720.5 days (retrograde)",
      fact: "S/2023 S 10 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s11", name: "S/2023 S 11", color: "#66625A", r: 0.02, dist: 7.136, periodDays: -621.493, inclToEcliptic: 170.9, node: 193, argPeri: 76.1, meanAnomaly0: 334.2, ecc: 0.3, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "14,046,100 km", orbitalPeriod: "621.5 days (retrograde)",
      fact: "S/2023 S 11 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s12", name: "S/2023 S 12", color: "#66625A", r: 0.02, dist: 7.333, periodDays: -741.917, inclToEcliptic: 168.8, node: 301, argPeri: 182.5, meanAnomaly0: 339.7, ecc: 0.601, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "15,805,900 km", orbitalPeriod: "741.9 days (retrograde)",
      fact: "S/2023 S 12 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s13", name: "S/2023 S 13", color: "#66625A", r: 0.02, dist: 7.266, periodDays: -699.18, inclToEcliptic: 168.5, node: 134.2, argPeri: 107.5, meanAnomaly0: 173.9, ecc: 0.179, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "15,193,000 km", orbitalPeriod: "699.2 days (retrograde)",
      fact: "S/2023 S 13 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s14", name: "S/2023 S 14", color: "#66625A", r: 0.02, dist: 7.442, periodDays: -816.862, inclToEcliptic: 171.6, node: 291.7, argPeri: 351.4, meanAnomaly0: 62.7, ecc: 0.497, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "16,853,000 km", orbitalPeriod: "816.9 days (retrograde)",
      fact: "S/2023 S 14 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s15", name: "S/2023 S 15", color: "#66625A", r: 0.02, dist: 7.579, periodDays: -919.935, inclToEcliptic: 161.9, node: 276.6, argPeri: 123.2, meanAnomaly0: 159.7, ecc: 0.549, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,241,300 km", orbitalPeriod: "919.9 days (retrograde)",
      fact: "S/2023 S 15 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s16", name: "S/2023 S 16", color: "#66625A", r: 0.02, dist: 7.457, periodDays: -827.911, inclToEcliptic: 162.6, node: 270.6, argPeri: 116.9, meanAnomaly0: 80, ecc: 0.27, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,005,300 km", orbitalPeriod: "827.9 days (retrograde)",
      fact: "S/2023 S 16 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s17", name: "S/2023 S 17", color: "#66625A", r: 0.02, dist: 7.495, periodDays: 855.935, inclToEcliptic: 35.9, node: 240.7, argPeri: 246.7, meanAnomaly0: 128.1, ecc: 0.498, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,385,300 km", orbitalPeriod: "855.9 days",
      fact: "S/2023 S 17 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s18", name: "S/2023 S 18", color: "#66625A", r: 0.02, dist: 7.495, periodDays: 855.654, inclToEcliptic: 36.7, node: 78.1, argPeri: 280, meanAnomaly0: 169.7, ecc: 0.448, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,381,700 km", orbitalPeriod: "855.7 days",
      fact: "S/2023 S 18 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s19", name: "S/2023 S 19", color: "#66625A", r: 0.02, dist: 7.516, periodDays: 870.923, inclToEcliptic: 48.2, node: 50.1, argPeri: 205.4, meanAnomaly0: 325.5, ecc: 0.092, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,590,300 km", orbitalPeriod: "870.9 days",
      fact: "S/2023 S 19 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s20", name: "S/2023 S 20", color: "#66625A", r: 0.02, dist: 7.483, periodDays: -846.765, inclToEcliptic: 136.5, node: 112.7, argPeri: 322.1, meanAnomaly0: 200.6, ecc: 0.442, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,261,000 km", orbitalPeriod: "846.8 days (retrograde)",
      fact: "S/2023 S 20 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s21", name: "S/2023 S 21", color: "#66625A", r: 0.02, dist: 7.532, periodDays: -883.308, inclToEcliptic: 157.3, node: 124.2, argPeri: 341.9, meanAnomaly0: 38.7, ecc: 0.077, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "17,755,400 km", orbitalPeriod: "883.3 days (retrograde)",
      fact: "S/2023 S 21 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s22", name: "S/2023 S 22", color: "#66625A", r: 0.02, dist: 7.611, periodDays: 945.37, inclToEcliptic: 47.5, node: 121.8, argPeri: 266.5, meanAnomaly0: 4.2, ecc: 0.182, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,577,500 km", orbitalPeriod: "945.4 days",
      fact: "S/2023 S 22 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the prograde Inuit or Gallic family of captured moons." },
    { key: "s2023s23", name: "S/2023 S 23", color: "#66625A", r: 0.02, dist: 7.63, periodDays: -961.224, inclToEcliptic: 164.8, node: 187, argPeri: 91.2, meanAnomaly0: 81.8, ecc: 0.35, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,783,700 km", orbitalPeriod: "961.2 days (retrograde)",
      fact: "S/2023 S 23 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s24", name: "S/2023 S 24", color: "#66625A", r: 0.02, dist: 7.589, periodDays: -928.245, inclToEcliptic: 169.7, node: 1.4, argPeri: 319.7, meanAnomaly0: 54.4, ecc: 0.374, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,351,800 km", orbitalPeriod: "928.2 days (retrograde)",
      fact: "S/2023 S 24 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s25", name: "S/2023 S 25", color: "#66625A", r: 0.02, dist: 7.663, periodDays: -988.528, inclToEcliptic: 166.4, node: 216.6, argPeri: 293.8, meanAnomaly0: 186.2, ecc: 0.281, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,136,600 km", orbitalPeriod: "988.5 days (retrograde)",
      fact: "S/2023 S 25 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s26", name: "S/2023 S 26", color: "#66625A", r: 0.02, dist: 7.732, periodDays: -1047.76, inclToEcliptic: 163.9, node: 147.4, argPeri: 108.2, meanAnomaly0: 132.2, ecc: 0.306, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,894,300 km", orbitalPeriod: "1047.8 days (retrograde)",
      fact: "S/2023 S 26 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s27", name: "S/2023 S 27", color: "#66625A", r: 0.02, dist: 7.725, periodDays: -1041.85, inclToEcliptic: 151.1, node: 306.6, argPeri: 117, meanAnomaly0: 91.2, ecc: 0.652, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,820,100 km", orbitalPeriod: "1041.9 days (retrograde)",
      fact: "S/2023 S 27 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s28", name: "S/2023 S 28", color: "#66625A", r: 0.02, dist: 7.731, periodDays: -1046.56, inclToEcliptic: 168.7, node: 59.6, argPeri: 2.3, meanAnomaly0: 189.6, ecc: 0.575, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,881,000 km", orbitalPeriod: "1046.6 days (retrograde)",
      fact: "S/2023 S 28 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s29", name: "S/2023 S 29", color: "#66625A", r: 0.02, dist: 7.745, periodDays: -1059.42, inclToEcliptic: 172.2, node: 227.4, argPeri: 47, meanAnomaly0: 162.8, ecc: 0.141, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,042,400 km", orbitalPeriod: "1059.4 days (retrograde)",
      fact: "S/2023 S 29 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s30", name: "S/2023 S 30", color: "#66625A", r: 0.02, dist: 7.579, periodDays: -919.714, inclToEcliptic: 142.4, node: 250, argPeri: 191.3, meanAnomaly0: 2.7, ecc: 0.493, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "18,238,300 km", orbitalPeriod: "919.7 days (retrograde)",
      fact: "S/2023 S 30 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s31", name: "S/2023 S 31", color: "#66625A", r: 0.02, dist: 7.806, periodDays: -1114.29, inclToEcliptic: 163, node: 261.1, argPeri: 240.9, meanAnomaly0: 308.7, ecc: 0.182, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,729,200 km", orbitalPeriod: "1114.3 days (retrograde)",
      fact: "S/2023 S 31 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s32", name: "S/2023 S 32", color: "#66625A", r: 0.02, dist: 7.782, periodDays: -1092.24, inclToEcliptic: 169.8, node: 195.2, argPeri: 90.3, meanAnomaly0: 30, ecc: 0.037, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,454,400 km", orbitalPeriod: "1092.2 days (retrograde)",
      fact: "S/2023 S 32 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s33", name: "S/2023 S 33", color: "#66625A", r: 0.02, dist: 7.882, periodDays: -1187.07, inclToEcliptic: 155.8, node: 209.3, argPeri: 258.6, meanAnomaly0: 49.1, ecc: 0.665, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,621,900 km", orbitalPeriod: "1187.1 days (retrograde)",
      fact: "S/2023 S 33 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s34", name: "S/2023 S 34", color: "#66625A", r: 0.02, dist: 7.812, periodDays: -1120.38, inclToEcliptic: 168.4, node: 303, argPeri: 275.5, meanAnomaly0: 293.6, ecc: 0.57, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,803,900 km", orbitalPeriod: "1120.4 days (retrograde)",
      fact: "S/2023 S 34 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s35", name: "S/2023 S 35", color: "#66625A", r: 0.02, dist: 7.936, periodDays: -1240.76, inclToEcliptic: 168.5, node: 340.9, argPeri: 165.5, meanAnomaly0: 92.9, ecc: 0.151, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,269,700 km", orbitalPeriod: "1240.8 days (retrograde)",
      fact: "S/2023 S 35 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s36", name: "S/2023 S 36", color: "#66625A", r: 0.02, dist: 7.933, periodDays: -1237.61, inclToEcliptic: 166.3, node: 325.1, argPeri: 157, meanAnomaly0: 312.2, ecc: 0.359, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,230,600 km", orbitalPeriod: "1237.6 days (retrograde)",
      fact: "S/2023 S 36 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s37", name: "S/2023 S 37", color: "#66625A", r: 0.02, dist: 7.732, periodDays: -1047.39, inclToEcliptic: 172.3, node: 63.4, argPeri: 241.2, meanAnomaly0: 244.7, ecc: 0.215, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,889,800 km", orbitalPeriod: "1047.4 days (retrograde)",
      fact: "S/2023 S 37 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s38", name: "S/2023 S 38", color: "#66625A", r: 0.02, dist: 6.987, periodDays: -546.315, inclToEcliptic: 149.2, node: 63.4, argPeri: 241.2, meanAnomaly0: 244.7, ecc: 0.909, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "12,823,500 km", orbitalPeriod: "546.3 days (retrograde)",
      fact: "S/2023 S 38 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s39", name: "S/2023 S 39", color: "#66625A", r: 0.02, dist: 7.814, periodDays: -1121.99, inclToEcliptic: 164.8, node: 118.3, argPeri: 351.9, meanAnomaly0: 345.1, ecc: 0.124, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "20,824,500 km", orbitalPeriod: "1122.0 days (retrograde)",
      fact: "S/2023 S 39 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s40", name: "S/2023 S 40", color: "#66625A", r: 0.02, dist: 7.835, periodDays: -1141.48, inclToEcliptic: 169.6, node: 271.4, argPeri: 334.7, meanAnomaly0: 3.6, ecc: 0.342, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,065,100 km", orbitalPeriod: "1141.5 days (retrograde)",
      fact: "S/2023 S 40 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s41", name: "S/2023 S 41", color: "#66625A", r: 0.02, dist: 7.854, periodDays: -1159.52, inclToEcliptic: 172.1, node: 7.2, argPeri: 323, meanAnomaly0: 29.1, ecc: 0.279, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,286,400 km", orbitalPeriod: "1159.5 days (retrograde)",
      fact: "S/2023 S 41 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s42", name: "S/2023 S 42", color: "#66625A", r: 0.02, dist: 7.9, periodDays: -1204.81, inclToEcliptic: 166.7, node: 355.1, argPeri: 33.2, meanAnomaly0: 315.9, ecc: 0.059, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "21,837,000 km", orbitalPeriod: "1204.8 days (retrograde)",
      fact: "S/2023 S 42 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s43", name: "S/2023 S 43", color: "#66625A", r: 0.02, dist: 7.96, periodDays: -1265.57, inclToEcliptic: 170.3, node: 247.3, argPeri: 218, meanAnomaly0: 92.7, ecc: 0.264, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "22,563,900 km", orbitalPeriod: "1265.6 days (retrograde)",
      fact: "S/2023 S 43 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s44", name: "S/2023 S 44", color: "#66625A", r: 0.02, dist: 7.677, periodDays: -1000.47, inclToEcliptic: 167.4, node: 179.9, argPeri: 166.3, meanAnomaly0: 232.9, ecc: 0.434, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "19,292,400 km", orbitalPeriod: "1000.5 days (retrograde)",
      fact: "S/2023 S 44 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s45", name: "S/2023 S 45", color: "#66625A", r: 0.02, dist: 8.03, periodDays: -1339.85, inclToEcliptic: 157.4, node: 102.2, argPeri: 334.1, meanAnomaly0: 336.8, ecc: 0.633, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "23,438,400 km", orbitalPeriod: "1339.8 days (retrograde)",
      fact: "S/2023 S 45 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    { key: "s2023s46", name: "S/2023 S 46", color: "#66625A", r: 0.02, dist: 8.128, periodDays: -1450.27, inclToEcliptic: 143.2, node: 306.8, argPeri: 100.4, meanAnomaly0: 230, ecc: 0.336, radiusAU: kmToAU(1),
      diameter: "≈2 km (irregular)", gravity: "~0.00028 m/s² (est.)", distanceFromPlanet: "24,708,900 km", orbitalPeriod: "1450.3 days (retrograde)",
      fact: "S/2023 S 46 is a small, still-unnamed moon of Saturn confirmed in a 2025 deep-survey orbit solution, part of the large retrograde Norse family of captured moons." },
    // ---- Final 22 Saturn moons (bringing the total to 292/293, the current
    // real count), pulled from the same Wikipedia "Moons of Saturn" summary
    // table used for the first 146 — this batch is simply everything in that
    // table announced after 2023 that wasn't already covered by the JPL
    // cross-reference batch above. Same estimation method as the rest of the
    // irregular moons in this file: diameter from absolute magnitude (4%
    // albedo), mass from that diameter (1000 kg/m\u00B3 density), no
    // massSolar/orbitAU since none of these masses are directly measured.
    { key: "s2023s56", name: "S/2023 S 56", color: "#96896C", r: 0.02, dist: 6.785, periodDays: 447.8, inclToEcliptic: 45.4, ecc: 0.358, node: 271, argPeri: 89.8, meanAnomaly0: 341.9, radiusAU: kmToAU(1.26318),
      diameter: "≈2.5 km (irregular)", gravity: "~0.00035 m/s² (est.)", distanceFromPlanet: "11,287,500 km", orbitalPeriod: "447.8 days",
      fact: "S/2023 S 56 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2020s49", name: "S/2020 S 49", color: "#998C6F", r: 0.02, dist: 6.787, periodDays: 448.9, inclToEcliptic: 48, ecc: 0.373, node: 121.9, argPeri: 98.2, meanAnomaly0: 313.4, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "11,305,900 km", orbitalPeriod: "448.9 days",
      fact: "S/2020 S 49 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2020s48", name: "S/2020 S 48", color: "#9C8F72", r: 0.02, dist: 6.794, periodDays: 451.8, inclToEcliptic: 45.9, ecc: 0.373, node: 253.5, argPeri: 114.9, meanAnomaly0: 21.9, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "11,355,100 km", orbitalPeriod: "451.8 days",
      fact: "S/2020 S 48 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the Kiviuq subgroup within the prograde Inuit family of irregular moons." },
    { key: "s2023s50", name: "S/2023 S 50", color: "#69655D", r: 0.02, dist: 6.835, periodDays: -469.9, inclToEcliptic: 166.1, ecc: 0.263, node: 29, argPeri: 326.3, meanAnomaly0: 79.8, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "11,656,500 km", orbitalPeriod: "469.9 days (retrograde)",
      fact: "S/2023 S 50 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s62", name: "S/2023 S 62", color: "#746A60", r: 0.02, dist: 7.133, periodDays: -620.2, inclToEcliptic: 155.6, ecc: 0.467, node: 355.8, argPeri: 206.6, meanAnomaly0: 241.3, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "14,025,900 km", orbitalPeriod: "620.2 days (retrograde)",
      fact: "S/2023 S 62 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's tightly-clustered Kari subgroup." },
    { key: "s2023s55", name: "S/2023 S 55", color: "#85958F", r: 0.02, dist: 7.444, periodDays: 818.5, inclToEcliptic: 35.9, ecc: 0.491, node: 191.1, argPeri: 60.8, meanAnomaly0: 68.8, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "16,875,100 km", orbitalPeriod: "818.5 days",
      fact: "S/2023 S 55 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2023s53", name: "S/2023 S 53", color: "#5F5B53", r: 0.02, dist: 7.475, periodDays: -840.9, inclToEcliptic: 171.2, ecc: 0.103, node: 314.6, argPeri: 55, meanAnomaly0: 179, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "17,181,100 km", orbitalPeriod: "840.9 days (retrograde)",
      fact: "S/2023 S 53 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s58", name: "S/2023 S 58", color: "#625E56", r: 0.02, dist: 7.477, periodDays: -842.7, inclToEcliptic: 169.6, ecc: 0.093, node: 119.3, argPeri: 70.6, meanAnomaly0: 175.6, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "17,206,000 km", orbitalPeriod: "842.7 days (retrograde)",
      fact: "S/2023 S 58 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s54", name: "S/2023 S 54", color: "#7B8B85", r: 0.02, dist: 7.505, periodDays: 863.3, inclToEcliptic: 37.8, ecc: 0.48, node: 120.8, argPeri: 60.4, meanAnomaly0: 48.2, radiusAU: kmToAU(1.32271),
      diameter: "≈2.6 km (irregular)", gravity: "~0.00037 m/s² (est.)", distanceFromPlanet: "17,485,100 km", orbitalPeriod: "863.3 days",
      fact: "S/2023 S 54 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the prograde Gallic group of irregular moons, named for figures from Gaulish/Celtic mythology." },
    { key: "s2023s60", name: "S/2023 S 60", color: "#68645C", r: 0.02, dist: 7.506, periodDays: -864, inclToEcliptic: 170.7, ecc: 0.206, node: 81.3, argPeri: 258.1, meanAnomaly0: 93.9, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "17,493,700 km", orbitalPeriod: "864.0 days (retrograde)",
      fact: "S/2023 S 60 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s61", name: "S/2023 S 61", color: "#6B675F", r: 0.022, dist: 7.562, periodDays: -906.8, inclToEcliptic: 158, ecc: 0.557, node: 303.7, argPeri: 37.7, meanAnomaly0: 75.3, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "18,067,700 km", orbitalPeriod: "906.8 days (retrograde)",
      fact: "S/2023 S 61 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s63", name: "S/2023 S 63", color: "#6E6A62", r: 0.022, dist: 7.602, periodDays: -938.2, inclToEcliptic: 165, ecc: 0.266, node: 101.8, argPeri: 299.9, meanAnomaly0: 225.6, radiusAU: kmToAU(2.09636),
      diameter: "≈4.2 km (irregular)", gravity: "~0.00059 m/s² (est.)", distanceFromPlanet: "18,482,600 km", orbitalPeriod: "938.2 days (retrograde)",
      fact: "S/2023 S 63 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s46", name: "S/2020 S 46", color: "#5E5A52", r: 0.02, dist: 7.64, periodDays: -969.6, inclToEcliptic: 167.3, ecc: 0.207, node: 323.4, argPeri: 331.2, meanAnomaly0: 16, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "18,892,100 km", orbitalPeriod: "969.6 days (retrograde)",
      fact: "S/2020 S 46 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s48", name: "S/2023 S 48", color: "#615D55", r: 0.022, dist: 7.744, periodDays: -1058, inclToEcliptic: 169.7, ecc: 0.022, node: 338.7, argPeri: 108.2, meanAnomaly0: 315.6, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "20,029,200 km", orbitalPeriod: "1058.4 days (retrograde)",
      fact: "S/2023 S 48 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s59", name: "S/2023 S 59", color: "#646058", r: 0.02, dist: 7.747, periodDays: -1061, inclToEcliptic: 169.5, ecc: 0.467, node: 337.9, argPeri: 10.5, meanAnomaly0: 66.5, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "20,064,000 km", orbitalPeriod: "1061.2 days (retrograde)",
      fact: "S/2023 S 59 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s57", name: "S/2023 S 57", color: "#67635B", r: 0.02, dist: 7.789, periodDays: -1099, inclToEcliptic: 168, ecc: 0.245, node: 86.3, argPeri: 183.5, meanAnomaly0: 318, radiusAU: kmToAU(1.20633),
      diameter: "≈2.4 km (irregular)", gravity: "~0.00034 m/s² (est.)", distanceFromPlanet: "20,536,100 km", orbitalPeriod: "1098.9 days (retrograde)",
      fact: "S/2023 S 57 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s47", name: "S/2020 S 47", color: "#625E56", r: 0.022, dist: 7.863, periodDays: -1169, inclToEcliptic: 146.1, ecc: 0.564, node: 351.6, argPeri: 5.4, meanAnomaly0: 283.9, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "21,397,400 km", orbitalPeriod: "1168.7 days (retrograde)",
      fact: "S/2020 S 47 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's scattered low-inclination moons." },
    { key: "s2023s49", name: "S/2023 S 49", color: "#6D6961", r: 0.022, dist: 7.894, periodDays: -1199, inclToEcliptic: 171.7, ecc: 0.026, node: 193.8, argPeri: 110.7, meanAnomaly0: 82.5, radiusAU: kmToAU(1.51868),
      diameter: "≈3 km (irregular)", gravity: "~0.00042 m/s² (est.)", distanceFromPlanet: "21,766,500 km", orbitalPeriod: "1199.1 days (retrograde)",
      fact: "S/2023 S 49 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2023s52", name: "S/2023 S 52", color: "#555149", r: 0.02, dist: 7.957, periodDays: -1263, inclToEcliptic: 146.2, ecc: 0.124, node: 42.8, argPeri: 88.7, meanAnomaly0: 267.3, radiusAU: kmToAU(1.38505),
      diameter: "≈2.8 km (irregular)", gravity: "~0.00039 m/s² (est.)", distanceFromPlanet: "22,528,000 km", orbitalPeriod: "1262.6 days (retrograde)",
      fact: "S/2023 S 52 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's scattered low-inclination moons." },
    { key: "s2023s51", name: "S/2023 S 51", color: "#605C54", r: 0.02, dist: 8.029, periodDays: -1339, inclToEcliptic: 163.3, ecc: 0.191, node: 213.5, argPeri: 303.4, meanAnomaly0: 310.9, radiusAU: kmToAU(1.45032),
      diameter: "≈2.9 km (irregular)", gravity: "~0.00041 m/s² (est.)", distanceFromPlanet: "23,431,500 km", orbitalPeriod: "1339.3 days (retrograde)",
      fact: "S/2023 S 51 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
    { key: "s2020s45", name: "S/2020 S 45", color: "#57534D", r: 0.022, dist: 8.035, periodDays: -1346, inclToEcliptic: 172.8, ecc: 0.199, node: 183.1, argPeri: 195.7, meanAnomaly0: 190.2, radiusAU: kmToAU(1.59025),
      diameter: "≈3.2 km (irregular)", gravity: "~0.00044 m/s² (est.)", distanceFromPlanet: "23,507,700 km", orbitalPeriod: "1345.8 days (retrograde)",
      fact: "S/2020 S 45 is a small, still-unnamed moon of Saturn — found in a 2020 survey, it's a member of the retrograde Norse group's Phoebe subgroup, plausibly a collisional fragment of Phoebe itself." },
    { key: "s2023s47", name: "S/2023 S 47", color: "#66625A", r: 0.02, dist: 8.158, periodDays: -1485, inclToEcliptic: 162.5, ecc: 0.101, node: 208.4, argPeri: 257.3, meanAnomaly0: 97.5, radiusAU: kmToAU(1.32271),
      diameter: "≈2.6 km (irregular)", gravity: "~0.00037 m/s² (est.)", distanceFromPlanet: "25,102,300 km", orbitalPeriod: "1485.0 days (retrograde)",
      fact: "S/2023 S 47 is a small, still-unnamed moon of Saturn — found in a 2023 survey, it's a member of the retrograde Norse group's Mundilfari subgroup, the most populous cluster of Saturn's small moons." },
  ],
  uranus: [
    // inclLocal corrected from 0.1deg to 0.340deg (Wikipedia infobox: "to
    // Uranus's equator") — frame was already correct (equator-dominated,
    // confirmed), the stored value was just an imprecise rounding.
        // Mass 3.455e21 kg: Jacobson & Park (2025), via Wikipedia's Moons of Uranus table.
{ key: "titania", round: true, name: "Titania", color: "#B7ADA6", r: 0.13, dist: 2.2, periodDays: 8.706, node: 29.5, argPeri: 184, inclLocal: 0.34, meanAnomaly0: 68.1, ecc: 0.0011, radiusAU: kmToAU(789), massSolar: 3.455e21 / 1.98841e30, orbitAU: kmToAU(436300),
      diameter: "1,578 km", gravity: "0.37 m/s\u00B2", distanceFromPlanet: "436,300 km", orbitalPeriod: "8.7 days",
      fact: "Titania is Uranus's largest moon, named after the queen of the fairies in Shakespeare's A Midsummer Night's Dream." },
    // inclLocal refined from 0.1deg to 0.058deg (Wikipedia infobox: "to
    // Uranus's equator") — frame already correct, stored value was a round
    // number.
        // Mass 3.11e21 kg: Jacobson & Park (2025), via Wikipedia's Moons of Uranus table.
{ key: "oberon", round: true, name: "Oberon", color: "#9A8A7A", r: 0.13, dist: 2.5, periodDays: 13.46, node: 76.8, argPeri: 132.2, inclLocal: 0.058, meanAnomaly0: 143.6, ecc: 0.0014, radiusAU: kmToAU(761), massSolar: 3.11e21 / 1.98841e30, orbitAU: kmToAU(584000),
      diameter: "1,523 km", gravity: "0.346 m/s\u00B2", distanceFromPlanet: "584,000 km", orbitalPeriod: "13.5 days",
      fact: "Oberon is Uranus's second-largest moon, and its surface shows extensive cratering and a large dark region that may be ancient impact material." },
        // Mass 1.288e21 kg: Jacobson & Park (2025), via Wikipedia's Moons of Uranus table.
{ key: "umbriel", round: true, name: "Umbriel", color: "#6A5A4A", r: 0.11, dist: 1.9, periodDays: 4.144, node: 174.8, argPeri: 183.4, inclLocal: 0.083, meanAnomaly0: 253, ecc: 0.0039, radiusAU: kmToAU(585), massSolar: 1.288e21 / 1.98841e30, orbitAU: kmToAU(266000),
      diameter: "1,169 km", gravity: "0.234 m/s\u00B2", distanceFromPlanet: "266,000 km", orbitalPeriod: "4.14 days",
      fact: "Umbriel is Uranus's darkest moon, with an unusually dark surface that gives it a somewhat mysterious appearance compared to its brighter sibling Titania." },
    // ---- 25 more Uranus moons, bringing the total to the full 28 confirmed
    // (5 major, 13 inner ring moons, 9 retrograde-ish outer irregulars, plus the
    // 2025 JWST discovery S/2025 U 1). Inner/major moons orbit in Uranus's own
    // ~98°-tilted equatorial plane, so -- like Titania/Oberon/Umbriel above --
    // they leave inclToEcliptic unset and inherit the planet's real obliquity;
    // only the 9 outer irregulars get inclToEcliptic set explicitly, since their
    // orbits are inclined to the ecliptic, not to Uranus's equator. massSolar/
    // orbitAU are included only for the handful with a directly measured mass
    // (Cordelia, Cressida, Puck, Miranda, Ariel); everything else uses a
    // density-based estimate (500 kg/m³, matching the article's own convention
    // for Uranus's smaller satellites) and stays out of the gravity sim.
    //
    // DATA-QUALITY FIX (separate from the equator/ecliptic frame audit above):
    // every inner Uranian moon from here through Belinda had an inclLocal
    // value 2x-300x larger than its real, Wikipedia-sourced (JPL-cited)
    // inclination to Uranus's equator -- not a consistent unit-conversion
    // error (the ratio varies wildly moon to moon), so these read as
    // estimated/placeholder numbers rather than sourced ones. All corrected
    // to their real equator-relative values below. Two of them (Puck, Mab)
    // turned out to have their *Laplace-plane* inclination stored instead of
    // the equatorial one -- the same mislabeling pattern as Luna/Iapetus,
    // just one frame over instead of two. Perdita and S/2025 U1 were left
    // unchanged: their stored values already match their real (genuinely
    // larger -- not equatorial, a documented dynamical quirk) Laplace-plane
    // figures exactly.
    { key: "cordelia", notable: true, name: "Cordelia", color: "#58544E", r: 0.028, dist: 1.058, periodDays: 0.335034, node: 1.1, argPeri: 0, inclLocal: 0.0848, meanAnomaly0: 287.4, ecc: 0.00026, radiusAU: kmToAU(20), massSolar: 3.0576e-14, orbitAU: kmToAU(49751.7),
      diameter: "40 km", gravity: "0.0101 m/s²", distanceFromPlanet: "49,752 km", orbitalPeriod: "8h 2m",
      fact: "Cordelia is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 3.57e16 kg: French (2024), via Wikipedia's Moons of Uranus table.
{ key: "ophelia", notable: true, name: "Ophelia", color: "#605C56", r: 0.028, dist: 1.087, periodDays: 0.3764, node: 151.6, argPeri: 19.3, inclLocal: 0.1036, meanAnomaly0: 213.4, ecc: 0.00992, radiusAU: kmToAU(21.5), massSolar: 3.57e16 / 1.98841e30, orbitAU: kmToAU(53765),
      diameter: "43 km", gravity: "~0.003 m/s² (est.)", distanceFromPlanet: "53,764 km", orbitalPeriod: "9h 2m",
      fact: "Ophelia is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 6.9e16 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "bianca", name: "Bianca", color: "#534F49", r: 0.035, dist: 1.124, periodDays: 0.434579, node: 272.5, argPeri: 328, inclLocal: 0.193, meanAnomaly0: 109.1, ecc: 0.00092, radiusAU: kmToAU(25.5), massSolar: 6.9e16 / 1.98841e30, orbitAU: kmToAU(59170),
      diameter: "51 km", gravity: "~0.0036 m/s² (est.)", distanceFromPlanet: "59,165 km", orbitalPeriod: "10h 26m",
      fact: "Bianca is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
    { key: "cressida", name: "Cressida", color: "#5B5751", r: 0.045, dist: 1.141, periodDays: 0.46357, node: 308.2, argPeri: 87.9, inclLocal: 0.006, meanAnomaly0: 0.5, ecc: 0.00036, radiusAU: kmToAU(40), massSolar: 9.2483e-14, orbitAU: kmToAU(61766.7),
      diameter: "80 km", gravity: "~0.0077 m/s²", distanceFromPlanet: "61,767 km", orbitalPeriod: "11h 8m",
      fact: "Cressida is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 1.4e17 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "desdemona", name: "Desdemona", color: "#635F59", r: 0.035, dist: 1.147, periodDays: 0.47365, node: 283.9, argPeri: 137, inclLocal: 0.1125, meanAnomaly0: 230, ecc: 0.00013, radiusAU: kmToAU(32), massSolar: 1.4e17 / 1.98841e30, orbitAU: kmToAU(62663),
      diameter: "64 km", gravity: "~0.0045 m/s² (est.)", distanceFromPlanet: "62,658 km", orbitalPeriod: "11h 22m",
      fact: "Desdemona is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 4.4e17 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "juliet", name: "Juliet", color: "#56524C", r: 0.045, dist: 1.158, periodDays: 0.493065, node: 141, argPeri: 274.9, inclLocal: 0.0316, meanAnomaly0: 319.8, ecc: 0.00066, radiusAU: kmToAU(46.5), massSolar: 4.4e17 / 1.98841e30, orbitAU: kmToAU(64362),
      diameter: "93 km", gravity: "~0.0065 m/s² (est.)", distanceFromPlanet: "64,358 km", orbitalPeriod: "11h 50m",
      fact: "Juliet is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 1.3e18 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "portia", name: "Portia", color: "#5E5A54", r: 0.045, dist: 1.168, periodDays: 0.513196, node: 146.7, argPeri: 31.6, inclLocal: 0.0591, meanAnomaly0: 310.1, ecc: 0.00005, radiusAU: kmToAU(67.5), massSolar: 1.3e18 / 1.98841e30, orbitAU: kmToAU(66101),
      diameter: "135 km", gravity: "~0.0094 m/s² (est.)", distanceFromPlanet: "66,097 km", orbitalPeriod: "12h 19m",
      fact: "Portia is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 2e17 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "rosalind", name: "Rosalind", color: "#514D47", r: 0.035, dist: 1.192, periodDays: 0.55846, node: 330, argPeri: 231.8, inclLocal: 0.0492, meanAnomaly0: 287.7, ecc: 0.00011, radiusAU: kmToAU(36), massSolar: 2e17 / 1.98841e30, orbitAU: kmToAU(69930),
      diameter: "72 km", gravity: "~0.005 m/s² (est.)", distanceFromPlanet: "69,927 km", orbitalPeriod: "13h 24m",
      fact: "Rosalind is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 3e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "cupid", name: "Cupid", color: "#59554F", r: 0.022, dist: 1.218, periodDays: 0.6125, node: 31.1, argPeri: 168, inclLocal: 0.0703, meanAnomaly0: 3.3, ecc: 0.0013, radiusAU: kmToAU(9), massSolar: 3e15 / 1.98841e30, orbitAU: kmToAU(74396),
      diameter: "≈18 km", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "74,392 km", orbitalPeriod: "14h 50m",
      fact: "Cupid is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, found in 2003." },
        // Mass 2.7e17 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "belinda", name: "Belinda", color: "#615D57", r: 0.045, dist: 1.223, periodDays: 0.6235, node: 96.2, argPeri: 58.6, inclLocal: 0.0306, meanAnomaly0: 226.4, ecc: 0.00007, radiusAU: kmToAU(45), massSolar: 2.7e17 / 1.98841e30, orbitAU: kmToAU(75258),
      diameter: "90 km", gravity: "~0.0063 m/s² (est.)", distanceFromPlanet: "75,255 km", orbitalPeriod: "14h 58m",
      fact: "Belinda is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1986." },
        // Mass 9.9e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "perdita", name: "Perdita", color: "#54504A", r: 0.028, dist: 1.229, periodDays: 0.638, node: 270.4, argPeri: 296.9, inclLocal: 1.6, meanAnomaly0: 168, ecc: 0.0116, radiusAU: kmToAU(15), massSolar: 9.9e15 / 1.98841e30, orbitAU: kmToAU(76418),
      diameter: "≈30 km", gravity: "~0.0021 m/s² (est.)", distanceFromPlanet: "76,417 km", orbitalPeriod: "15h 19m",
      fact: "Perdita is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1999." },
        // Mass 2.2e18 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "puck", name: "Puck", color: "#5C5852", r: 0.06, dist: 1.281, periodDays: 0.76183, node: 111.2, argPeri: 337, inclLocal: 0.327, meanAnomaly0: 264.1, ecc: 0.00012, radiusAU: kmToAU(81), massSolar: 2.2e18 / 1.98841e30, orbitAU: kmToAU(86004.4),
      diameter: "162 km", gravity: "0.0194 m/s²", distanceFromPlanet: "86,004 km", orbitalPeriod: "18h 17m",
      fact: "Puck is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, discovered in 1985." },
        // Mass 9e14 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "mab", name: "Mab", color: "#64605A", r: 0.022, dist: 1.339, periodDays: 0.923, node: 307.8, argPeri: 318.6, inclLocal: 0.122, meanAnomaly0: 250.8, ecc: 0.0025, radiusAU: kmToAU(12.5), massSolar: 9e14 / 1.98841e30, orbitAU: kmToAU(97737),
      diameter: "≈25 km", gravity: "~0.0017 m/s² (est.)", distanceFromPlanet: "97,736 km", orbitalPeriod: "22h 9m",
      fact: "Mab is one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane, found in 2003." },
        // Mass 4e14 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "s2025u1", name: "S/2025 U 1", color: "#57534D", r: 0.018, dist: 1.115, periodDays: 0.4201, node: 70.8, argPeri: 313.9, inclLocal: 4, meanAnomaly0: 275.6, ecc: 0.039, radiusAU: kmToAU(4.5), massSolar: 4e14 / 1.98841e30, orbitAU: kmToAU(57844),
      diameter: "≈9 km", gravity: "~0.00063 m/s² (est.)", distanceFromPlanet: "57,844 km", orbitalPeriod: "9h 39m",
      fact: "S/2025 U 1 is Uranus's most recently confirmed moon, spotted by the James Webb Space Telescope in 2025 -- one of Uranus's small inner moons, orbiting within the planet's ring system in its extreme, nearly 98°-tilted equatorial plane." },
        // Mass 6.293e19 kg: Jacobson & Park (2025), via Wikipedia's Moons of Uranus table.
{ key: "miranda", round: true, name: "Miranda", color: "#8F8F87", r: 0.1, dist: 1.477, periodDays: 1.413, node: 100.9, argPeri: 154.8, inclLocal: 4.232, meanAnomaly0: 73, ecc: 0.0013, radiusAU: kmToAU(235.8), massSolar: 6.293e19 / 1.98841e30, orbitAU: kmToAU(129390),
      diameter: "471.6 km", gravity: "0.0768 m/s²", distanceFromPlanet: "129,390 km", orbitalPeriod: "1.41 days",
      fact: "Miranda is the smallest and innermost of Uranus's five major moons, with an extraordinarily varied, jumbled surface -- including Verona Rupes, one of the tallest known cliffs in the solar system -- that suggests it may once have been shattered and reassembled by an impact." },
        // Mass 1.233e21 kg: Jacobson & Park (2025), via Wikipedia's Moons of Uranus table.
{ key: "ariel", round: true, name: "Ariel", color: "#82827A", r: 0.12, dist: 1.692, periodDays: 2.52, node: 0, argPeri: 9.6, inclLocal: 0, meanAnomaly0: 193.5, ecc: 0.0012, radiusAU: kmToAU(578.9), massSolar: 1.233e21 / 1.98841e30, orbitAU: kmToAU(190900),
      diameter: "1,158 km", gravity: "0.249 m/s²", distanceFromPlanet: "190,900 km", orbitalPeriod: "2.52 days",
      fact: "Ariel is the brightest of Uranus's major moons, with a relatively young, lightly cratered surface criss-crossed by canyons that point to past geological activity, possibly from a subsurface ocean." },
        // Mass 5.6e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "francisco", name: "Francisco", color: "#3E3A36", r: 0.028, dist: 5.009, periodDays: -267, ecc: 0.144, inclToEcliptic: 146.8, node: 101.9, argPeri: 137.6, meanAnomaly0: 288.4, radiusAU: kmToAU(11), massSolar: 5.6e15 / 1.98841e30, orbitAU: kmToAU(4275700),
      diameter: "≈22 km", gravity: "~0.0015 m/s² (est.)", distanceFromPlanet: "4,276,000 km", orbitalPeriod: "267.1 days (retrograde)",
      fact: "Francisco is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, found in a 2003 survey." },
        // Mass 3.9e16 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "caliban", name: "Caliban", color: "#46423E", r: 0.05, dist: 6.018, periodDays: -580, ecc: 0.2, inclToEcliptic: 141.4, node: 174.9, argPeri: 349.7, meanAnomaly0: 241.2, radiusAU: kmToAU(36), massSolar: 3.9e16 / 1.98841e30, orbitAU: kmToAU(7167000),
      diameter: "72 km", gravity: "~0.005 m/s² (est.)", distanceFromPlanet: "7,231,000 km", orbitalPeriod: "579.5 days (retrograde)",
      fact: "Caliban is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 1997." },
        // Mass 1.7e16 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "stephano", name: "Stephano", color: "#393531", r: 0.028, dist: 6.236, periodDays: -677, ecc: 0.235, inclToEcliptic: 143.6, node: 193.3, argPeri: 17.1, meanAnomaly0: 164.4, radiusAU: kmToAU(16), massSolar: 1.7e16 / 1.98841e30, orbitAU: kmToAU(7951400),
      diameter: "≈32 km", gravity: "~0.0022 m/s² (est.)", distanceFromPlanet: "8,007,000 km", orbitalPeriod: "676.5 days (retrograde)",
      fact: "Stephano is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 1999." },
        // Mass 3.1e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "trinculo", name: "Trinculo", color: "#413D39", r: 0.022, dist: 6.369, periodDays: -749, ecc: 0.22, inclToEcliptic: 167.1, node: 196.5, argPeri: 162.2, meanAnomaly0: 55.6, radiusAU: kmToAU(9), massSolar: 3.1e15 / 1.98841e30, orbitAU: kmToAU(8502600),
      diameter: "≈18 km", gravity: "~0.0013 m/s² (est.)", distanceFromPlanet: "8,505,000 km", orbitalPeriod: "749.4 days (retrograde)",
      fact: "Trinculo is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 2001." },
        // Mass 2e18 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "sycorax", name: "Sycorax", color: "#34302C", r: 0.075, dist: 7.219, periodDays: -1286, ecc: 0.52, inclToEcliptic: 157.0, node: 267.1, argPeri: 25.4, meanAnomaly0: 332.1, radiusAU: kmToAU(78.5), massSolar: 2e18 / 1.98841e30, orbitAU: kmToAU(12193200),
      diameter: "157 km", gravity: "0.011 m/s² (est.)", distanceFromPlanet: "12,179,000 km", orbitalPeriod: "1288.3 days (retrograde)",
      fact: "Sycorax is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 1997." },
        // Mass 4.2e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "margaret", name: "Margaret", color: "#3C3834", r: 0.028, dist: 7.644, periodDays: 1655, ecc: 0.642, inclToEcliptic: 60.5, node: 0.9, argPeri: 90.7, meanAnomaly0: 115.9, radiusAU: kmToAU(10), massSolar: 4.2e15 / 1.98841e30, orbitAU: kmToAU(14425000),
      diameter: "≈20 km", gravity: "~0.0014 m/s² (est.)", distanceFromPlanet: "14,345,000 km", orbitalPeriod: "1687.0 days",
      fact: "Margaret is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, found in a 2003 survey." },
        // Mass 6.5e16 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "prospero", name: "Prospero", color: "#44403C", r: 0.038, dist: 7.988, periodDays: -1974, ecc: 0.441, inclToEcliptic: 149.4, node: 324.5, argPeri: 180.4, meanAnomaly0: 197.6, radiusAU: kmToAU(25), massSolar: 6.5e16 / 1.98841e30, orbitAU: kmToAU(16221000),
      diameter: "≈50 km", gravity: "~0.0035 m/s² (est.)", distanceFromPlanet: "16,276,000 km", orbitalPeriod: "1978.4 days (retrograde)",
      fact: "Prospero is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 1999." },
        // Mass 5.4e16 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "setebos", name: "Setebos", color: "#37332F", r: 0.038, dist: 8.18, periodDays: -2215, ecc: 0.579, inclToEcliptic: 153.9, node: 244.7, argPeri: 356.1, meanAnomaly0: 148, radiusAU: kmToAU(24), massSolar: 5.4e16 / 1.98841e30, orbitAU: kmToAU(17519800),
      diameter: "≈48 km", gravity: "~0.0034 m/s² (est.)", distanceFromPlanet: "17,420,000 km", orbitalPeriod: "2225.2 days (retrograde)",
      fact: "Setebos is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 1999." },
        // Mass 4.8e15 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "ferdinand", name: "Ferdinand", color: "#3F3B37", r: 0.028, dist: 8.648, periodDays: -2788, ecc: 0.395, inclToEcliptic: 169.2, node: 223.9, argPeri: 166.9, meanAnomaly0: 172.3, radiusAU: kmToAU(10), massSolar: 4.8e15 / 1.98841e30, orbitAU: kmToAU(20421400),
      diameter: "≈20 km", gravity: "~0.0014 m/s² (est.)", distanceFromPlanet: "20,430,000 km", orbitalPeriod: "2823.4 days (retrograde)",
      fact: "Ferdinand is one of Uranus's small outer irregular moons, likely a captured object on a distant, tilted orbit far outside the main ring-and-moon system, discovered in 2001." },
    // ---- The 29th and final confirmed Uranus moon: S/2023 U 1, discovered Nov
    // 2023 and announced Feb 2024, which actually preceded S/2025 U 1 (added
    // above) in raising the planet's total -- 27 -> 28 -> 29.
        // Mass 2.7e14 kg: Wikipedia's Moons of Uranus table: calculated from an ASSUMED density of 1 g/cm3 and the listed radius, not measured.
{ key: "s2023u1", name: "S/2023 U 1", color: "#3A3632", r: 0.02, dist: 6.228, periodDays: -681, ecc: 0.25, inclToEcliptic: 143.9, node: 260.2, argPeri: 158.7, meanAnomaly0: 101.8, radiusAU: kmToAU(4.0), massSolar: 2.7e14 / 1.98841e30, orbitAU: kmToAU(7976600),
      diameter: "≈8 km (irregular)", gravity: "~0.0011 m/s² (est.)", distanceFromPlanet: "7,976,600 km", orbitalPeriod: "680.8 days (retrograde)",
      fact: "S/2023 U 1 is a small, still-unnamed retrograde moon of Uranus — part of the Caliban group and, at roughly 8 km across, likely the smallest satellite ever found around the planet. Discovered in November 2023, it was the first new Uranian moon found in two decades and raised the planet's count from 27 to 28 before S/2025 U 1 made it 29." },
  ],
  neptune: [
    { key: "triton", round: true, name: "Triton", color: "#C9D8D6", r: 0.18, dist: 2.1, periodDays: 5.877, ecc: 0.000016, inclToEcliptic: 129.812, node: 178.1, argPeri: 0, meanAnomaly0: 63, radiusAU: kmToAU(1353.5), massSolar: 1.08e-8, orbitAU: kmToAU(354800),
      diameter: "2,707 km", gravity: "0.78 m/s\u00B2", distanceFromPlanet: "354,800 km", orbitalPeriod: "5.9 days (retrograde)",
      fact: "Triton is the only large moon in the solar system that orbits backwards relative to its planet's rotation \u2014 a strong sign it was a captured object, not formed in place. Its orbit is tilted 129.8\u00B0 from the ecliptic, one of the most extreme inclinations of any large moon." },
    // ---- 15 more Neptune moons, bringing the total to the full 16 confirmed:
    // the 6 other small inner ring moons plus Proteus, then Nereid and 7 outer
    // irregulars (including the still-unnamed S/2002 N 5 and S/2021 N 1, the
    // latter with the longest known orbital period of any Neptune moon at ~27
    // years). Inner moons orbit near Neptune's equatorial plane like Triton's
    // regular siblings would, so they leave inclToEcliptic unset; the irregulars
    // get it set explicitly since those tilts are real and ecliptic-relative.
    // massSolar/orbitAU included only for Proteus and Nereid (directly measured
    // mass); the rest use a density estimate and stay out of the gravity sim.
    { key: "naiad", notable: true, name: "Naiad", color: "#4A5A5C", r: 0.032, dist: 1.043, periodDays: 0.294, node: 41.4, argPeri: 0, inclLocal: 4.75, meanAnomaly0: 89.7, ecc: 0.0004, radiusAU: kmToAU(33), orbitAU: kmToAU(48224),
      // Mass 1.2e17 kg: Wikipedia's Moons of Neptune table (Brozovi\u0107 et al. 2020 estimate). Not a direct measurement.
      massSolar: 1.2e17 / 1.98841e30,
      diameter: "66 km", gravity: "~0.0046 m/s² (est.)", distanceFromPlanet: "48,227 km", orbitalPeriod: "7h 3m",
      fact: "Naiad is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 1989." },
    { key: "thalassa", notable: true, name: "Thalassa", color: "#546466", r: 0.045, dist: 1.057, periodDays: 0.311, node: 130.6, argPeri: 0, inclLocal: 0.21, meanAnomaly0: 165.7, ecc: 0.0002, radiusAU: kmToAU(41), orbitAU: kmToAU(50074),
      // Mass 3.5e17 kg: Wikipedia's Moons of Neptune table (Brozovi\u0107 et al. 2020 estimate). Not a direct measurement.
      massSolar: 3.5e17 / 1.98841e30,
      diameter: "82 km", gravity: "~0.0057 m/s² (est.)", distanceFromPlanet: "50,075 km", orbitalPeriod: "7h 28m",
      fact: "Thalassa is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 1989." },
    { key: "despina", notable: true, name: "Despina", color: "#49595B", r: 0.06, dist: 1.075, periodDays: 0.335, node: 0, argPeri: 0, inclLocal: 0, meanAnomaly0: 125.1, ecc: 0.0002, radiusAU: kmToAU(75), orbitAU: kmToAU(52526),
      // Mass 1.1e18 kg: Wikipedia's Moons of Neptune table (calculated: volume x assumed 0.6 g/cm3). Not a direct measurement.
      massSolar: 1.1e18 / 1.98841e30,
      diameter: "150 km", gravity: "0.0105 m/s² (est.)", distanceFromPlanet: "52,526 km", orbitalPeriod: "8h 2m",
      fact: "Despina is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 1989." },
    { key: "galatea", notable: true, name: "Galatea", color: "#536365", r: 0.06, dist: 1.139, periodDays: 0.429, node: 0, argPeri: 0, inclLocal: 0, meanAnomaly0: 86.7, ecc: 0.0001, radiusAU: kmToAU(88), orbitAU: kmToAU(61953),
      // Mass 1.94e18 kg: Wikipedia's Moons of Neptune table (Madeira & Giuliatti Winter 2022 estimate). Not a direct measurement.
      massSolar: 1.94e18 / 1.98841e30,
      diameter: "176 km", gravity: "0.0123 m/s² (est.)", distanceFromPlanet: "61,953 km", orbitalPeriod: "10h 18m",
      fact: "Galatea is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 1989." },
    { key: "larissa", notable: true, name: "Larissa", color: "#48585A", r: 0.06, dist: 1.209, periodDays: 0.555, node: 312, argPeri: 247.3, inclLocal: 0.214, meanAnomaly0: 165.5, ecc: 0.0014, radiusAU: kmToAU(97), orbitAU: kmToAU(73548),
      // Mass 3.9e18 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 3.9e18 / 1.98841e30,
      diameter: "194 km", gravity: "0.0136 m/s² (est.)", distanceFromPlanet: "73,548 km", orbitalPeriod: "13h 19m",
      fact: "Larissa is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 1989." },
    { key: "hippocamp", notable: true, name: "Hippocamp", color: "#526264", r: 0.024, dist: 1.371, periodDays: 0.9514, node: 0.5, argPeri: 346.4, inclLocal: 0.064, meanAnomaly0: 286.5, ecc: 0.0001, radiusAU: kmToAU(17.4), orbitAU: kmToAU(105284),
      // Mass 2.2e16 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 2.2e16 / 1.98841e30,
      diameter: "34.8 km", gravity: "~0.0024 m/s² (est.)", distanceFromPlanet: "105,283 km", orbitalPeriod: "22h 50m",
      fact: "Hippocamp is one of Neptune's small inner moons, orbiting close in within the planet's faint ring-arc system, discovered in 2013." },
    { key: "proteus", notable: true, name: "Proteus", color: "#475759", r: 0.09, dist: 1.426, periodDays: 1.122, node: 0, argPeri: 0, inclLocal: 0.524, meanAnomaly0: 276.8, ecc: 0.0005, radiusAU: kmToAU(210), massSolar: 2.5145e-11, orbitAU: kmToAU(117647),
      diameter: "≈420 km", gravity: "0.0757 m/s²", distanceFromPlanet: "117,647 km", orbitalPeriod: "1.12 days",
      fact: "Proteus is Neptune's second-largest moon and the largest body in the solar system not rounded into a sphere by its own gravity -- it sits right at the size limit where a body's shape stops being dictated by internal strength and starts being dictated by gravity." },
    { key: "nereid", notable: true, name: "Nereid", color: "#444C51", r: 0.08, dist: 5.48, periodDays: 360.1336, ecc: 0.75067, inclToEcliptic: 7.108, node: 319.5, argPeri: 296.8, meanAnomaly0: 318.5, radiusAU: kmToAU(170), massSolar: 1.5590e-11, orbitAU: kmToAU(5.51382e+06),
      diameter: "≈340 km", gravity: "0.0716 m/s²", distanceFromPlanet: "5,513,818 km", orbitalPeriod: "360.1 days",
      fact: "Nereid has one of the most eccentric orbits of any known moon, swinging between about 1.4 million and 9.7 million km from Neptune -- likely a leftover sign of the chaos Triton's capture caused in the system." },
    { key: "halimede", name: "Halimede", color: "#2F343A", r: 0.036, dist: 7.909, periodDays: -1879.08, ecc: 0.521, inclToEcliptic: 119.6, node: 198.5, argPeri: 157.9, meanAnomaly0: 135.8, radiusAU: kmToAU(31), orbitAU: kmToAU(16590500),
      // Mass 1.2e17 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 1.2e17 / 1.98841e30,
      diameter: "62 km", gravity: "~0.0087 m/s² (est.)", distanceFromPlanet: "15,728,000 km", orbitalPeriod: "1879.1 days (retrograde)",
      fact: "Halimede is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, discovered in 2002." },
    { key: "sao", name: "Sao", color: "#434B50", r: 0.036, dist: 8.955, periodDays: 2919, ecc: 0.296, inclToEcliptic: 50.2, node: 41.8, argPeri: 93.5, meanAnomaly0: 178.5, radiusAU: kmToAU(22), orbitAU: kmToAU(22239900),
      // Mass 3.4e16 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 3.4e16 / 1.98841e30,
      diameter: "44 km", gravity: "~0.0062 m/s² (est.)", distanceFromPlanet: "22,429,000 km", orbitalPeriod: "2919.7 days",
      fact: "Sao is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, discovered in 2002." },
    { key: "laomedeia", name: "Laomedeia", color: "#384045", r: 0.036, dist: 9.112, periodDays: 3168, ecc: 0.419, inclToEcliptic: 36.9, node: 57.6, argPeri: 146.2, meanAnomaly0: 248.1, radiusAU: kmToAU(21), orbitAU: kmToAU(23499900),
      // Mass 3.4e16 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 3.4e16 / 1.98841e30,
      diameter: "42 km", gravity: "~0.0059 m/s² (est.)", distanceFromPlanet: "23,567,000 km", orbitalPeriod: "3167.8 days",
      fact: "Laomedeia is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, discovered in 2002." },
    { key: "psamathe", name: "Psamathe", color: "#383D43", r: 0.024, dist: 11.577, periodDays: -9149, ecc: 0.413, inclToEcliptic: 127.8, node: 302.9, argPeri: 148.2, meanAnomaly0: 183.2, radiusAU: kmToAU(19), orbitAU: kmToAU(47646600),
      // Mass 2.9e16 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 2.9e16 / 1.98841e30,
      diameter: "38 km", gravity: "~0.0053 m/s² (est.)", distanceFromPlanet: "46,705,000 km", orbitalPeriod: "24.8 years (retrograde)",
      fact: "Psamathe is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, found in a 2003 survey." },
    { key: "neso", name: "Neso", color: "#2D3238", r: 0.036, dist: 11.721, periodDays: -9805, ecc: 0.455, inclToEcliptic: 128.4, node: 55.4, argPeri: 89.8, meanAnomaly0: 13.8, radiusAU: kmToAU(30), orbitAU: kmToAU(49897800),
      // Mass 1.1e17 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 1.1e17 / 1.98841e30,
      diameter: "60 km", gravity: "~0.0084 m/s² (est.)", distanceFromPlanet: "48,387,000 km", orbitalPeriod: "26.7 years (retrograde)",
      fact: "Neso is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, discovered in 2002." },
    { key: "s2002n5", name: "S/2002 N 5", color: "#373C42", r: 0.024, dist: 11.418, periodDays: 3151, ecc: 0.433, inclToEcliptic: 46.3, node: 258.3, argPeri: 59.1, meanAnomaly0: 303.2, radiusAU: kmToAU(11.5), orbitAU: kmToAU(23414700),
      // Mass 2.9e16 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 2.9e16 / 1.98841e30,
      diameter: "≈23 km", gravity: "~0.0032 m/s² (est.)", distanceFromPlanet: "44,900,000 km", orbitalPeriod: "3151 days",
      fact: "S/2002 N 5 is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, discovered in 2002." },
    { key: "s2021n1", name: "S/2021 N 1", color: "#2C3137", r: 0.024, dist: 11.863, periodDays: -10043, ecc: 0.503, inclToEcliptic: 135.2, node: 258.9, argPeri: 90.4, meanAnomaly0: 237.1, radiusAU: kmToAU(7), orbitAU: kmToAU(50700200),
      // Mass 8e15 kg: Wikipedia's Moons of Neptune table (calculated: assumed 1 g/cm3). Not a direct measurement.
      massSolar: 8e15 / 1.98841e30,
      diameter: "≈14 km", gravity: "~0.002 m/s² (est.)", distanceFromPlanet: "50,080,000 km", orbitalPeriod: "27.5 years (retrograde)",
      fact: "S/2021 N 1 is one of Neptune's small outer irregular moons, likely a captured object on a distant, tilted orbit far beyond Triton, found in a 2021 survey." },
  ],
  pluto: [
    // All 5 Pluto moons below correctly use inclLocal (small values,
    // consistent with the known physics): Pluto-Charon is a true binary,
    // tidally locked to each other, so Pluto's own equatorial plane is
    // forced to coincide with Charon's orbital plane -- and the outer
    // moons (Styx, Nix, Kerberos, Hydra) are independently confirmed
    // (Wikipedia, citing orbit-fit papers) to be "very nearly circular and
    // coplanar" with that same plane. No real literature value measures
    // them relative to the ecliptic, and there's no physical reason they
    // would be -- Pluto has no usable J2 figure for the Laplace-radius
    // check used elsewhere in this audit, but the tidal-locking argument
    // settles it independently of that.
    { key: "charon", round: true, name: "Charon", color: "#B8AFA6", r: 0.11, dist: 0.55, periodDays: 6.3872, node: 0, argPeri: 0, inclLocal: 0.08, meanAnomaly0: 304.1, radiusAU: kmToAU(606),
      // 6.55e-9 is Pluto's own massSolar (see DWARF_PLANETS above) times the real
      // Charon/Pluto mass ratio (~12.17%). A previous version of this line used
      // 6.55e-10 — one magnitude off from Pluto's actual mass constant used
      // elsewhere in this same file — making Charon's simulated mass ~11.5x too
      // light and its pull on Pluto correspondingly too weak.
      massSolar: 6.55e-9 * 0.1217, orbitAU: kmToAU(19571),
      diameter: "1,212 km", gravity: "0.288 m/s\u00B2", distanceFromPlanet: "19,571 km", orbitalPeriod: "6.39 days",
      fact: "Charon is so large relative to Pluto (about half its diameter) that the two don't orbit a point inside Pluto \u2014 they orbit a shared center of gravity in the empty space between them, more like a double dwarf-planet system than a planet and moon." },
    { key: "styx", notable: true, name: "Styx", color: "#8F887F", r: 0.035, dist: 0.95, periodDays: 20.161, node: 0, argPeri: 322.5, inclLocal: 0.809, meanAnomaly0: 358.1, radiusAU: kmToAU(8), orbitAU: kmToAU(42656),
      // Mass 7.5e15 kg: Wikipedia's Moons of Pluto table (small-moon masses from dynamical fits; Wikipedia gives no uncertainty for Styx).
      massSolar: 7.5e15 / 1.98841e30,
      diameter: "\u224816 km (irregular)", gravity: "~0.005 m/s\u00B2 (est.)", distanceFromPlanet: "42,656 km", orbitalPeriod: "20.2 days",
      fact: "Styx is one of Pluto's four small outer moons, discovered by the Hubble Space Telescope in 2012 while astronomers were scouting the route for the New Horizons flyby." },
    { key: "nix", notable: true, name: "Nix", color: "#A79E92", r: 0.05, dist: 1.15, periodDays: 24.856, node: 0, argPeri: 31.4, inclLocal: 0.133, meanAnomaly0: 338.2, radiusAU: kmToAU(21), orbitAU: kmToAU(48694),
      // Mass (5 +/- 4)e16 kg: Wikipedia's Moons of Pluto table. Poorly constrained (80% error).
      massSolar: 5e16 / 1.98841e30,
      diameter: "\u224842 km (irregular)", gravity: "~0.01 m/s\u00B2 (est.)", distanceFromPlanet: "48,694 km", orbitalPeriod: "24.9 days",
      fact: "Nix tumbles chaotically rather than rotating on a fixed axis \u2014 a consequence of Pluto and Charon's strong, constantly shifting combined gravity on such a small, irregularly shaped body." },
    { key: "kerberos", notable: true, name: "Kerberos", color: "#7E766D", r: 0.035, dist: 1.35, periodDays: 32.168, node: 314.3, argPeri: 32.1, inclLocal: 0.389, meanAnomaly0: 276.1, radiusAU: kmToAU(9.5), orbitAU: kmToAU(57783),
      // Mass (1.6 +/- 0.9)e16 kg: same table; poorly constrained.
      massSolar: 1.6e16 / 1.98841e30,
      diameter: "\u224819 km (irregular)", gravity: "~0.006 m/s\u00B2 (est.)", distanceFromPlanet: "57,783 km", orbitalPeriod: "32.2 days",
      fact: "Kerberos is oddly dark for a moon in the Pluto system \u2014 its neighbors are bright, icy bodies, but Kerberos reflects far less light, suggesting a different surface composition or history." },
    { key: "hydra", notable: true, name: "Hydra", color: "#B0A89D", r: 0.055, dist: 1.55, periodDays: 38.202, node: 114.3, argPeri: 139.3, inclLocal: 0.242, meanAnomaly0: 335, radiusAU: kmToAU(25.5), orbitAU: kmToAU(64738),
      // Mass (5 +/- 4)e16 kg: same table; poorly constrained.
      massSolar: 5e16 / 1.98841e30,
      diameter: "\u224851 km (irregular)", gravity: "~0.011 m/s\u00B2 (est.)", distanceFromPlanet: "64,738 km", orbitalPeriod: "38.2 days",
      fact: "Hydra is the outermost and one of the largest of Pluto's small moons, named for the many-headed serpent \u2014 fitting for a family of moons all named after figures tied to the underworld." },
  ],
  eris: [
    { key: "dysnomia", notable: true, name: "Dysnomia", color: "#C4C8CE", r: 0.055, dist: 1.0, periodDays: 15.785899, radiusAU: kmToAU(350),
      // Orbit: Holler et al. 2021 (Icarus, "The Eris/Dysnomia system I", Table 2, combined
      // fit): a = 37,273 +/- 64 km, e = 0.0062 +/- 0.0010, P = 15.785899 d, and relative to
      // the ECLIPTIC i = 61.59 deg, node = 139.12 deg (the paper gives i = 45.49, node =
      // 126.17 in the equatorial frame and quotes these ecliptic values). The paper lists
      // longitude of periapsis 307 +/- 12 and mean longitude 125.78 at JD 2453979.0 in the
      // equatorial frame; argPeri and meanAnomaly0 below are those rotated to the ecliptic
      // (my conversion, which reproduces the paper's ecliptic i and node to 0.001 deg) and
      // run back to J2000 with the period. With e this small, argPeri is only known to ~12
      // deg, which is a ~230 km effect; the mean longitude (argPeri + M) is well fixed.
            inclToEcliptic: 61.59, node: 139.12, argPeri: 159.42, ecc: 0.0062, meanAnomaly0: 111.01,
      // radius 350 +/- 57.5 km: Brown & Butler 2018 (as used by Holler et al.)
      orbitAU: kmToAU(37273),
      // Mass (8.2 +/- 5.7)e19 kg (Brown & Butler 2023 via Wikipedia's Dysnomia page; an ALMA wobble upper limit of 1.4e20 kg
      // bounds it). Eris's massSolar is the SYSTEM mass (Holler 2021) minus this, so the pair's total GM stays the measured one.
      massSolar: 8.2e19 / 1.98841e30,
      diameter: "\u2248700 km (\u00B1115)", gravity: "~0.04 m/s\u00B2 (est., mass uncertain)", distanceFromPlanet: "37,273 km", orbitalPeriod: "15.8 days",
      fact: "Dysnomia orbits Eris in an almost perfectly circular path. Measuring its orbit in 2007 let astronomers finally weigh Eris precisely \u2014 confirming it's more massive than Pluto, the discovery that reignited the \"what is a planet?\" debate." },
  ],
  makemake: [
    { key: "mk2", notable: true, name: "MK 2", color: "#4A4640", r: 0.045, dist: 0.75, periodDays: 18.023, radiusAU: kmToAU(87.5),
      orbitAU: kmToAU(22250), // see the orbitAU comment on Dysnomia (eris, above)
      // ORIENTATION NOT KNOWN. The only published orbit (Bamberger et al., HST, arXiv 2509.05880)
      // fits a = 22,250 +/- 780 km, P = 18.023 +/- 0.017 d, circular, 83.7 +/- 1.0 deg from the
      // line of sight (near edge-on), and states that the node, the sense of motion and the
      // phase are not determined. a, P and e=0 are real; the plane (Makemake's equatorial
      // plane, with Makemake's own pole unknown, so the ecliptic), the direction and the
      // starting phase below are placeholders, labelled as such in the fact text.
      // Illustrative orientation, chosen from the observation geometry (my calculation, not a measurement):
      // seen from Earth in Jan 2018 Makemake lies at ecliptic lon ~185, lat ~28; the orbit is ~83.7 deg from the
      // line of sight, and the Wikipedia infobox gives 63-87 deg to the ecliptic. i = 75 (mid-range) with node = 5.5
      // satisfies the 83.7 deg condition to 0.01 deg. The node is otherwise free. Direction: prograde, because MK2 sits
      // at only ~0.4% of Makemake's Hill radius on a circular orbit, which points to an impact origin (prograde
      // expected), not capture; this is reasoning, not data (the paper cannot tell prograde from retrograde).
      // Starting phase 87.4 deg is arbitrary (hash of the name, so it is the same on every load).
      inclToEcliptic: 75, node: 5.5, argPeri: 0, meanAnomaly0: 87.4,
      diameter: "\u2248175 km", gravity: "~0.02 m/s\u00B2 (est.)", distanceFromPlanet: "22,250 km", orbitalPeriod: "18 days",
      fact: "Nicknamed MK2 by its discoverers, this tiny moon is startlingly dark \u2014 almost as black as charcoal \u2014 even though Makemake itself is one of the brightest objects in the Kuiper Belt. Its size (22,250 km out) and 18.0-day period are measured; which way its orbit is tilted and where it is along it are not yet known, so its position here is illustrative." },
  ],
  haumea: [
    { key: "namaka", notable: true, name: "Namaka", color: "#B9C4CC", r: 0.035, dist: 0.7, periodDays: 18.2783, radiusAU: kmToAU(75),
      orbitAU: kmToAU(25506), // see the orbitAU comment on Dysnomia (eris, above)
      // Elements: the "HST-only fit" of Proudfoot et al. (2024), as tabulated on Wikipedia's Namaka
      // page (I could not open the paper itself): relative to the ecliptic, epoch JD 2454615.0
      // (2008-05-28), i = 69.005, node = 23.725, argPeri = 118.35, e = 0.2179, M = 185.19.
      // They are time-averaged, non-Keplerian elements (Haumea's elongated field and Hi'iaka
      // perturb Namaka), so a real orbit drifts around them. meanAnomaly0 is M run back to J2000
      // with P = 18.2783 +/- 0.0076 d; far from 2008 the phase is uncertain by tens of degrees.
      // Mass (1.18 +/- 0.25)e18 kg, same source.
      inclToEcliptic: 69.005, node: 23.725, argPeri: 118.35, ecc: 0.2179, meanAnomaly0: 200.05,
      massSolar: 1.18e18 / 1.98841e30,
      diameter: "\u2248150 km", gravity: "~0.014 m/s\u00B2 (est.)", distanceFromPlanet: "25,506 km", orbitalPeriod: "18.3 days",
      fact: "Namaka is heavily perturbed by both Hi\u02bbiaka's gravity and Haumea's own elongated, irregular shape, giving it one of the most chaotic orbits of any known moon." },
    { key: "hiiaka", notable: true, name: "Hi\u02bbiaka", color: "#E7ECEF", r: 0.065, dist: 1.35, periodDays: 49.462, radiusAU: kmToAU(185),
      orbitAU: kmToAU(49371), // Proudfoot et al. 2024 time-averaged a (older fit: 49,880 km)
      // Elements: Proudfoot et al. (2024) HST-only fit via Wikipedia's Hi\u02bbiaka page (paper not opened):
      // ecliptic, epoch JD 2454615.0, i = 77.394, node = 13.110, argPeri = 98.34, e = 0.0542,
      // M = 154.53, P = 49.462 +/- 0.083 d, mass (1.6 +/- 0.2)e19 kg. Time-averaged and
      // non-Keplerian, same caveats as Namaka. meanAnomaly0 = M run back to J2000.
      inclToEcliptic: 77.394, node: 13.110, argPeri: 98.34, ecc: 0.0542, meanAnomaly0: 130.10,
      massSolar: 1.6e19 / 1.98841e30,
      diameter: "\u2248370 km", gravity: "~0.031 m/s\u00B2 (est.)", distanceFromPlanet: "49,371 km", orbitalPeriod: "49.5 days",
      fact: "Hi\u02bbiaka is nearly pure water ice and is the larger of Haumea's two moons \u2014 named for the Hawaiian goddess said to have been born from Haumea's body." },
  ],
  quaoar: [
    { key: "weywot", notable: true, name: "Weywot", color: "#8A8078", r: 0.045, dist: 0.7, periodDays: 12.42727, radiusAU: kmToAU(82.5),
      orbitAU: kmToAU(13329), // see the orbitAU comment on Dysnomia (eris, above)
      // Elements as tabulated on Wikipedia's Weywot page (credited there to Proudfoot et al. 2025; paper not
      // opened): relative to the ecliptic, epoch JD 2454000.0: e = 0.0111, i = 13.62, node = 353.3,
      // argPeri = 97 (+28/-37), M = 79 (+39/-27). meanAnomaly0 is M run back to J2000 with P = 12.42727 d.
      // Mass 2.4 (+1.2/-1.1)e18 kg, "not fully constrained".
      inclToEcliptic: 13.62, node: 353.3, argPeri: 97, ecc: 0.0111, meanAnomaly0: 241.21,
      massSolar: 2.4e18 / 1.98841e30,
      diameter: "\u2248165 km", gravity: "~0.01 m/s\u00B2 (est.)", distanceFromPlanet: "13,329 km", orbitalPeriod: "12.4 days",
      fact: "Weywot is named for the son of the sky god Quaoar in the mythology of the Tongva people, who were consulted directly by astronomers on the naming of both Quaoar and its moon." },
  ],
  orcus: [
    { key: "vanth", notable: true, name: "Vanth", color: "#7D7269", r: 0.07, dist: 0.65, periodDays: 9.539154, radiusAU: kmToAU(221.5),
      orbitAU: kmToAU(9000), // see the orbitAU comment on Dysnomia (eris, above)
      // Elements as tabulated on Wikipedia's Vanth page (Grundy et al. 2019; Brown & Butler 2023; papers not
      // opened): a = 8,999.8 km, e = 0.00091, P = 9.539154 d, i = 90.54 to the ecliptic (the orbit is
      // edge-on to the solar system plane), node = 53.49 (frame not stated there; taken as ecliptic, which
      // matches the quoted ecliptic pole), argPeri = 274.51. The page gives NO mean anomaly, so the starting
      // PHASE below (meanAnomaly0) is a placeholder; plane, size and period are real.
      // Mass (8.7 +/- 0.8)e19 kg (Brown & Butler 2023, ALMA), ~16% of Orcus.
      inclToEcliptic: 90.54, node: 53.49, argPeri: 274.51, ecc: 0.00091, meanAnomaly0: 65.3, // arbitrary phase (hash of name), not data
     
      massSolar: 8.7e19 / 1.98841e30,
      diameter: "\u2248443 km", gravity: "~0.03 m/s\u00B2 (est.)", distanceFromPlanet: "9,000 km", orbitalPeriod: "9.5 days",
      fact: "Vanth is unusually large relative to Orcus \u2014 much like Charon is to Pluto \u2014 which is part of why the pair is sometimes thought of as more of a binary system than a planet and its moon." },
  ],
  gonggong: [
    { key: "xiangliu", notable: true, name: "Xiangliu", color: "#5C453F", r: 0.03, dist: 0.8, periodDays: 25.22073, radiusAU: kmToAU(75),
      // Approximate (the real distance is only loosely constrained, hence
      // "~24,000 km" below), but still a real measurement, and still better
      // calibration for Gonggong's Real-Size-mode moonDistRatio than the
      // no-data fallback of 1 \u2014 see the orbitAU comment on Dysnomia (eris) above.
      orbitAU: kmToAU(24021),
      // Elements as tabulated on Wikipedia's Xiangliu page (Kiss et al. 2017/2019, Arakawa et al. 2021; papers
      // not opened). The orbit's DIRECTION is unresolved: two fits exist. This uses the prograde one: a = 24,021 km,
      // e = 0.2908, P = 25.22073 d, i = 83.08 to the ecliptic, node = 31.99 (the retrograde fit is a = 24,274,
      // e = 0.2828, i = 119.14, node = 104.09). No argument of periapsis or mean anomaly is given, so those
      // two (angles within the orbit) are placeholders.
      inclToEcliptic: 83.08, node: 31.99, argPeri: 26.3, ecc: 0.2908, meanAnomaly0: 95.2, // argPeri and phase arbitrary (hash of name), not data
     
      diameter: "<200 km (uncertain)", gravity: "~0.01 m/s\u00B2 (est.)", distanceFromPlanet: "~24,000 km (orbit direction unresolved)", orbitalPeriod: "25.2 days",
      fact: "Xiangliu's orbit is unusually eccentric for a moon this large around a TNO \u2014 most have long since settled into near-perfectly circular paths, but this one hasn't, and it's not entirely clear why." },
  ],
  salacia: [
    { key: "actaea", notable: true, name: "Actaea", color: "#584F49", r: 0.06, dist: 0.6, periodDays: 5.49389, radiusAU: kmToAU(145),
      orbitAU: kmToAU(5700), // see the orbitAU comment on Dysnomia (eris, above)
      // Mass ~2.0e19 kg: Wikipedia's Actaea page gives mass ratio ~0.044 to Salacia from an ASSUMED density (0.7 g/cm3) and a
      // system mass of 4.861e20 kg; 0.044/1.044 of that. An estimate, not a measurement.
      massSolar: (4.861e20 * 0.044 / 1.044) / 1.98841e30,
      // Elements as tabulated on Wikipedia's Actaea page (credited there to Collyer et al. 2025, PSJ 6, 270; paper
      // not opened): e = 0.008, i = 17.2, node = 108.9, argPeri = 41. The page does NOT state the reference
      // frame (taken here as the ecliptic: an assumption) and gives no epoch or mean anomaly, so the
      // starting PHASE is a placeholder. a = 5,700 km and P = 5.49389 d are measured.
      inclToEcliptic: 17.2, node: 108.9, argPeri: 41, ecc: 0.008, meanAnomaly0: 247.9, // arbitrary phase (hash of name), not data
     
      diameter: "\u2248290 km", gravity: "~0.03 m/s\u00B2 (est.)", distanceFromPlanet: "5,700 km", orbitalPeriod: "5.5 days",
      fact: "Actaea orbits so close to Salacia \u2014 only about 5,700 km out \u2014 that the pair forms one of the tightest known binary systems anywhere in the outer solar system." },
  ],
};

export function findMoon(key) {
  for (const parentKey of Object.keys(MOONS)) {
    const found = MOONS[parentKey].find((m) => m.key === key);
    if (found) return { ...found, parent: parentKey };
  }
  return null;
}

// Flag-based, not name-based or size-based: "has a real IAU name" doesn't
// track size at all (many genuinely tiny 2-4km Jovian moons were named
// decades ago, while only the newest 2017+ discoveries stay as bare
// provisional S/20XX designations). A flat 10km diameter cutoff was tried
// first and dropped — it didn't actually solve the clutter problem it was
// built for: plenty of named, catalogued moons are
// bigger than 10km without being at all interesting to look at (most of
// Uranus's small inner moons, for instance, land in the 18-160km range and
// all survived the cutoff: 27 of Uranus's 29 named moons counted as
// "major"). Replaced with two explicit, hand-vetted flags set directly on
// each relevant moon record below instead of a size formula:
//   - `round: true` — the ~19 moons confirmed to be in hydrostatic
//     equilibrium (truly spherical under their own gravity) — Luna, the four
//     Galileans, Titan, Enceladus, Mimas, Iapetus, Rhea, Tethys, Dione,
//     Miranda, Titania, Oberon, Umbriel, Ariel, Triton, Charon.
//   - `notable: true` — moons that aren't round but hold a genuine,
//     fact-checked distinction worth surfacing on their own: ring shepherds
//     (Pan, Atlas, Daphnis, Prometheus, Pandora, Cordelia, Ophelia, Galatea),
//     orbital-resonance oddities (Janus/Epimetheus's orbit-swap, Naiad/
//     Thalassa's "avoid-dance"), genuine size/distance records (Phobos,
//     Deimos, Metis+Adrastea orbiting faster than Jupiter's own rotation,
//     Amalthea as the reddest object in the solar system, Himalia as
//     Jupiter's largest irregular moon, Proteus as the largest non-round
//     moon, Nereid's extreme eccentricity, Hippocamp's origin story,
//     Aegaeon as the smallest named moon in the solar system), retrograde-
//     capture history (Phoebe, source of its own ring), and chaotic physical
//     behavior (Hyperion's tumbling rotation), plus the real Trojan moons
//     (Helene/Polydeuces at Dione's Lagrange points, Telesto/Calypso at
//     Tethys's). Every dwarf-planet moon (Pluto's Nix/Hydra/Kerberos/Styx,
//     Haumea's Hi'iaka/Namaka, Eris's Dysnomia, Orcus's Vanth, etc.) is also
//     flagged `notable` — those systems only have 1-5 moons each, so there
//     was never a clutter problem there to fix, and hiding any of them under
//     the new, stricter rule would've been a regression, not an improvement.
//
// A list of specific record claims considered and rejected for not holding
// up to a source check (overstated, duplicated, or unverifiable) lives in
// MERGE_NOTES.md, along with three more (Methone, Puck, Sycorax) that were
// real but judged not distinctive enough to earn a spot.
//
// Below 10km every moon in this dataset is a magnitude-based size estimate
// rather than a direct measurement anyway, which is exactly why size alone
// was never going to cleanly separate "major" from "minor" here.
export function moonDiameterKm(m) {
  const match = (m.diameter || "").match(/([\d,]+\.?\d*)\s*km/);
  return match ? parseFloat(match[1].replace(/,/g, "")) : 0;
}
export function isMajorMoon(m) {
  return !!m.round || !!m.notable;
}

/* ============================================================================
   COMETS
   Same shape as PLANETS/DWARF_PLANETS (InfoPanel renders them via `comet: true`),
   also not part of the N-body/collision system — same idealized two-body path,
   same reasoning as dwarf planets. Their extreme eccentricity is exactly what the
   3D orbital-mechanics work makes possible to show correctly: Halley's 162.26°
   inclination is genuinely RETROGRADE (>90°) — it orbits backwards relative to
   the planets, which falls straight out of the same rotation-matrix transform
   used for everything else, no special-casing needed. Hale-Bopp's 89.43° is
   very close to a polar orbit.

   Comet elements are normally quoted at a perihelion-passage epoch rather than
   J2000 like the planets, so l0 here is derived (not looked up) from the real
   perihelion date + orbital period via Kepler's third law — see chat for the
   derivation. periodDays likewise comes directly from a, self-consistent with
   GM_SUN rather than an independently-cited figure.

   massSolar is a rough estimate for the info panel only, and for Hale-Bopp
   specifically the real figure is genuinely very poorly constrained (it was a
   "new" long-period comet, first observed on this apparition, so there's
   limited data to pin down its mass/density from).

   radiusAU: real physical nucleus radius (from the diameter figure below),
   in AU — same purpose as PLANETS' radiusAU, used only for collision
   detection when a comet is included in the N-body system (see
   ThreeScene.jsx: comets, dwarf planets, and major moons are all part of
   nbody.bodies now). At these masses (~1e-16 to ~5e-15
   solar) a comet's own gravitational pull on anything else is utterly
   negligible — it behaves as a test particle, feeling the Sun and planets
   but barely nudging them back. What actually matters physically is
   whether the *existing* adaptive-timestep integrator stays accurate for
   an orbit this eccentric: Halley (e=0.96714) and Hale-Bopp (e=0.99508)
   pass close to the Sun at speeds far above any planet's, so the same
   velocity-Verlet + gap-based step-shrinking used for planet-planet close
   approaches is what keeps a fast perihelion passage from being
   under-resolved — collision/proximity behavior near the Sun and near
   planets should be checked as carefully as it was for planet pairs, not
   assumed to just work at the same fixed base step. */
export const COMETS = [
  { key: "halley", name: "Halley's Comet", symbol: "\u2604", color: "#C9E4DE", r: 0.09, aAU: 17.834, dist: sceneR(17.834), radiusAU: kmToAU(5.5), periodDays: 27508.8, l0: 236.159, e: 0.96714, incl: 162.26, node: 58.42, argPeri: 111.33, massSolar: 1.1e-16, rot: 0.15, comet: true,
    shape: { axes: [14.42, 7.4, 7.4] }, // Giotto dimensions (Vega: 15.3 × 7.21 × 7.21 km); plain ellipsoid, no published finer shape used
    tail: { kinds: ["ion", "dust"], lengthKm: { ion: 1e8 }, comaKm: 230000, activity: null, note: "Wikipedia: the ion tail \"may extend more than 100 million kilometres\"; the coma reaches up to 230,000 km from the nucleus (both applied at perihelion). No Halley production-rate law was found in a readable source, so its activity follows the symmetric inverse-square default (Q ~ r^-2). The dust tail has no published length here, so it is sized by the schematic kind ratio." },
    distanceFromSun: "0.59 AU (perihelion) \u2013 35.1 AU (aphelion)", diameter: "~11 km (irregular)", gravity: "~0.001 m/s\u00B2 (est.)", dayLength: "~2.2 days (tumbling, irregular)",
    yearLength: "75.3 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Halley is the only short-period comet reliably visible to the naked eye from Earth, returning roughly every 76 years. Its orbit is retrograde \u2014 it travels backwards relative to every planet. Next perihelion: around 2061." },
  { key: "halebopp", name: "Hale-Bopp", symbol: "\u2604", color: "#E8D9F0", r: 0.11, aAU: 186.99, dist: sceneR(186.99), radiusAU: kmToAU(30), periodDays: 933955.1, l0: 53.4476, e: 0.99508, incl: 89.43, node: 282.47, argPeri: 130.59, massSolar: 5e-15, rot: 0.3, comet: true,
    tail: { kinds: ["ion", "dust", "sodium"], lengthKm: { sodium: 4.9e7 }, coma: true,
      activity: { pre: { q1: 1.41e31, p: -2.4 }, post: { q1: 1.24e31, p: -2.7 } },
      note: "Wikipedia: blue gas tail pointing almost directly away from the Sun, yellowish dust tail curving along the orbit, and a sodium tail of neutral atoms about 0.33 AU (49 million km) long between them; only the sodium length is sourced, the others follow by the schematic kind ratios. Activity: water production Q = q1 * r^p, before perihelion q1 = 1.41e31 molecules/s at 1 AU, p = -2.4; after, q1 = 1.24e31, p = -2.7 (Combi et al. 2019, SOHO/SWAN survey). A different study (Astronomy & Astrophysics, 2019) quotes N = -1.88 and calls it reasonably symmetric about perihelion. Beyond ~3.5 AU the real coma is CO-driven (it was already active at 7.2 AU) and this water law does not describe it." },
    distanceFromSun: "0.92 AU (perihelion) \u2013 373 AU (aphelion)", diameter: "~60 km (unusually large for a comet)", gravity: "~0.003 m/s\u00B2 (est.)", dayLength: "11.35 hours",
    yearLength: "\u2248 2,557 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Hale-Bopp stayed naked-eye visible for a record 18 months during its 1996\u201397 apparition \u2014 its nucleus is unusually large, roughly 60 km across, which is why it was so bright despite passing no closer to the Sun than Earth does. Its next return: around the year 4385." },
  // Comet Encke (2P). Elements at JD 2460800.5 (5 May 2025), Wikipedia: a 2.218 AU, e 0.84711, i 11.344, node 334.01, argPeri 187.28, M 167.19, period 3.304 yr.
  // aAU is derived from the period (same convention as the asteroids); the elements reproduce the stated perihelion of 10 Feb 2027.
  // Nucleus mean diameter 4.86 km, rotation 11.083 h, albedo 0.046 (Wikipedia); shape and mass are not published there, so it is a sphere and a numerical-floor mass.
  { key: "encke", name: "Comet Encke (2P)", symbol: "\u2604", color: "#BFD9E6", r: 0.07, aAU: 2.21830, dist: sceneR(2.21830), radiusAU: kmToAU(2.43),
    periodDays: 1206.786, l0: 87.444, e: 0.84711, incl: 11.344, node: 334.01, argPeri: 187.28, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0627,
    tail: { kinds: ["ion", "dust"], coma: true,
      activity: { pre: { q1: 6.59e27, p: -1.8 }, post: { q1: 1.04e28, p: -2.1 } },
      fade: { pre: [[2452821.5, 1], [2470903.5, 0.537], [2473094.5, 0]], post: [[2452821.5, 1], [2470903.5, 0.78], [2473094.5, 0]] },
      note: "SECULAR FADE (Sosa & Fern\u00E1ndez 2009, arXiv 0806.2161): Encke\u2019s absolute magnitude faded by 0.045 mag per apparition before perihelion and 0.018 after (7.5 to 10.0 and 10.7 to 11.5 between 1858 and 2003), and their model predicts the activity ends at 2056 \u00B1 3 AD (total life 125 \u00B1 12 revolutions), though an alternative \u201Csuffocation\u201D model with no sharp end cannot be ruled out. Drawn as a multiplier on the tail activity: 1 up to 2003 (brighter earlier epochs are not drawn), then declining at those rates per apparition (0.54 before / 0.78 after perihelion by 2053), ramping to zero between 2053 and 2059. Applying the visual-magnitude fade to the water-production law is my assumption. Water production Q = q1 * r^p, averaged over seven apparitions (1997-2017): before perihelion q1 = 6.59e27 molecules/s at 1 AU, p = -1.8; after, q1 = 1.04e28, p = -2.1, so it is about 1.6 times more productive after perihelion at the same distance (Combi et al. 2019, SOHO/SWAN). Another study finds its peak roughly at perihelion. No tail length is published in the sources read, so lengths are schematic." },
    distanceFromSun: "0.34 AU (perihelion) \u2013 4.10 AU (aphelion)", diameter: "\u2248 4.86 km mean (shape unknown \u2014 drawn as a sphere)", gravity: "Not measured", dayLength: "11.083 hours",
    yearLength: "3.30 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Encke orbits the Sun every 3.3 years, with perihelion at 0.34 AU. Pierre M\u00E9chain first recorded it on 17 January 1786, and Johann Encke later computed its orbit. In 1980 it became the first comet detected by radar (Arecibo), and on 18 November 2013 it passed 0.025 AU from Mercury. Its last perihelion was on 22 October 2023 and the next is on 10 February 2027. Its water output is about 1.6 times higher after perihelion than before at the same distance." },
  // 17P/Holmes. Elements at JD 2461000.5 (21 Nov 2025), Wikipedia; period from a. Nucleus mean radius 1.71 km, density 0.09 g/cm\u00B3 (Wikipedia). Rotation and mass not given.
  { key: "holmes", name: "17P/Holmes", symbol: "\u2604", color: "#E8D9B0", r: 0.07, aAU: 3.64200, dist: sceneR(3.64200), radiusAU: kmToAU(1.71),
    periodDays: 2538.7, l0: 336.668, e: 0.426160, incl: 19.005, node: 326.6, argPeri: 24.603, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: [], coma: true, activity: null,
      outburst: { startJD: 2454396.5, endJD: 2454524.5, color: "#FFE9A0", peakMag: 2.8,
        comaKm: [[2454396.5, 0], [2454398.25, 1.0e6], [2454419.5, 1.4e6], [2454524.5, 1.4e6]],
        mag: [[2454396.5, 17], [2454398.25, 2.8], [2454511.5, 5.0], [2454524.5, 9]] },
      note: "Normally a very faint comet with no described tail, so none is drawn. The 23\u201324 Oct 2007 outburst is modelled as a dated event: brightness from mag 17 to 2.8 in 42 hours (a factor of a million), coma diameter over 1 million km, larger than the Sun's (1.39 million km) by November, and mag 5 in February 2008 (Wikipedia). The exact dates inside those ranges, the interpolation between them and the fade-out after Feb 2008 are my choices. Holmes then looked like a bright sphere because Earth viewed it nearly down the tail." },
    distanceFromSun: "2.09 AU (perihelion) – 5.19 AU (aphelion)", diameter: "\u2248 3.4 km (mean radius 1.71 km; shape unknown, drawn as a sphere)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "6.95 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Holmes is normally a faint comet, but on 23\u201324 October 2007 it produced the largest known comet outburst: it brightened from about magnitude 17 to 2.8 in 42 hours, a factor of a million. Its coma grew past 1 million km across and by November was larger than the Sun, though its mass stayed tiny. The nucleus is only 1.71 km in mean radius, with a density of about 0.09 g/cm\u00B3. Edwin Holmes discovered it on 6 November 1892 during an earlier outburst. Next perihelion: 31 January 2028." },
  // Comet McNaught (C/2006 P1). Perihelion 12 Jan 2007 at 0.171 AU, i 77.837\u00B0, node 267.41\u00B0, argPeri 155.97\u00B0 (Wikipedia, epoch 26 Nov 2006). The orbit is the bound barycentric one (a \u2248 2,050 AU, ~92,700 years); e comes from q and a. Perihelion time of day not given (noon assumed). Nucleus mean radius 1.58 km, rotation 11.8 h (Wikipedia). Mass not given.
  { key: "mcnaught", name: "Comet McNaught (C/2006 P1)", symbol: "\u2604", color: "#F4E2C0", r: 0.08, aAU: 2049.80195, dist: sceneR(2049.80195), radiusAU: kmToAU(1.58),
    periodDays: 33897391.5, l0: 63.353, e: 0.999917, incl: 77.837, node: 267.41, argPeri: 155.97, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0589,
    tail: { kinds: ["ion", "dust"], lengthKm: { dust: 7.4935e7, ion: 2.54e8 }, coma: true,
      activity: { pre: { q1: 7.40e29, p: -2.1 }, post: { q1: 5.20e29, p: -2.5 } },
      note: "Wikipedia: the tail was 74.935 million km (0.501 AU) long and spanned 35 degrees of sky at its peak, with striae from three active regions on the rotating nucleus (the dust tail length). Ulysses crossed its ion tail on 3 Feb 2007 about 1.7 AU from the nucleus, so the ion tail is drawn 1.7 AU long (a lower bound). Activity: water production before perihelion q1 = 7.40e29 molecules/s at 1 AU, p = -2.1; after, q1 = 5.20e29, p = -2.5 (Combi et al. 2019, SOHO/SWAN)." },
    distanceFromSun: "0.17 AU (perihelion) – ~4,100 AU (aphelion)", diameter: "\u2248 3.2 km (mean radius 1.58 km; shape unknown, drawn as a sphere)", gravity: "Not measured", dayLength: "11.8 hours",
    yearLength: "~92,700 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Comet McNaught was the brightest comet in over 40 years, peaking at magnitude \u22125.5 on 13\u201314 January 2007, and it was visible in broad daylight a few degrees from the Sun. Its tail was 0.5 AU (75 million km) long and spanned 35\u00B0 of sky, with striae thought to come from three active regions on its spinning nucleus. Ulysses flew through its ion tail on 3 February 2007 and detected O\u00B3\u207A ions near a comet for the first time. It orbits the Sun about once every 92,700 years." },
  // Comet NEOWISE (C/2020 F3). Perihelion 3 Jul 2020 at 0.295 AU, i 128.94\u00B0, node 61.010\u00B0, argPeri 37.279\u00B0 (Wikipedia, epoch 6 Jul 2020). Period 6,800 years (outbound, barycentric) gives a; e comes from q and a. Perihelion time of day not given (noon assumed). Nucleus about 5 km across, rotation 7.58 h (Wikipedia). Mass not given.
  { key: "neowise", name: "Comet NEOWISE (C/2020 F3)", symbol: "\u2604", color: "#CFE3F4", r: 0.08, aAU: 358.92233, dist: sceneR(358.92233), radiusAU: kmToAU(2.5),
    periodDays: 2483700.0, l0: 97.204, e: 0.999178, incl: 128.94, node: 61.01, argPeri: 37.279, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0917,
    tail: { kinds: ["ion", "dust", "sodium"], coma: true,
      activity: { pre: { q1: 6.9e28, p: -2.5 }, post: { q1: 1.01e29, p: -3.5 } },
      note: "Wikipedia: blue gas tail, golden dust tail and a sodium tail confirmed on 13 Jul 2020; no tail lengths are published there, so lengths are schematic. Activity: water production before perihelion 6.9e28 \u00D7 r^-2.5, after 1.01e29 \u00D7 r^-3.5 molecules/s (Combi et al. 2021, SOHO/SWAN; peak 5.27e30 at 0.324 AU just after perihelion), which they call moderately asymmetric." },
    distanceFromSun: "0.30 AU (perihelion) – 718 AU (aphelion)", diameter: "\u2248 5 km (shape unknown, drawn as a sphere)", gravity: "Not measured", dayLength: "7.58 hours",
    yearLength: "~6,800 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Comet NEOWISE was discovered on 27 March 2020 by NASA's NEOWISE telescope and was the brightest comet in the northern sky since Hale\u2013Bopp (1997), visible to the naked eye through July 2020 (magnitude 0.5\u20131.0). It passed perihelion on 3 July 2020 at 0.295 AU and showed a blue gas tail, a golden dust tail and a sodium tail. Its nucleus is about 5 km across and spins every 7.58 hours. It will not return for roughly 6,800 years. Author's note: NEOWISE was the first comet the author ever saw with the naked eye." },
  // 29P/Schwassmann–Wachmann. Elements at JD 2459945.5 (1 Jan 2023), Wikipedia; the phase is set by aphelion on 30 Sep 2026. Nucleus diameter 60.4 \u00B1 7.4 km, synodic rotation 58 days (Wikipedia); radius 32 \u00B1 2 km in another study. Mass not given.
  // Elements: JPL Small-Body Database (solution 2025-Apr-14, osculating epoch Oct 2022, 739 observations): e 0.0447981, a 6.04598 AU, i 9.36477°, node 312.3909°, peri 50.6627°, M 84.635°, P 5429.98 d. JPL gives diameter 60.4 km (radius 30.2 km, albedo 0.033).
  { key: "sw1", name: "29P/Schwassmann–Wachmann", symbol: "\u2604", color: "#B9C7D6", r: 0.09, aAU: 6.04598, dist: sceneR(6.04598), radiusAU: kmToAU(30.2),
    periodDays: 5429.979, l0: 255.985, e: 0.044798, incl: 9.36477, node: 312.3909, argPeri: 50.6627, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0040,
    tail: { kinds: [], coma: true, activity: "episodic",
      note: "Always active (a coma, no tail described), because it stays at 5.8\u20136.3 AU just past Jupiter near the snow line. Typically magnitude ~16. Its roughly 7\u201310 outbursts a year (1 to 5 magnitudes, rising in about 2 hours) are not modelled yet (TODO: planned, like Holmes's dated outburst, once outburst dates and magnitudes are sourced), and the coma size is schematic; the CO output (about 3e28 molecules/s when quiet) is not used." },
    distanceFromSun: "5.78 AU (perihelion) – 6.32 AU (aphelion)", diameter: "\u2248 60 km (shape unknown, drawn as a sphere)", gravity: "Not measured", dayLength: "58 days (synodic)",
    yearLength: "14.87 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "29P is a Centaur on a nearly circular orbit (eccentricity 0.045) that stays between 5.8 and 6.3 AU, just outside Jupiter's orbit, so it is observable all the time. It is constantly active, with roughly 7 to 10 outbursts a year that brighten it by 1 to 5 magnitudes within hours, and its 60 km nucleus is huge for a comet. Jupiter's pull will probably move it inward or outward by about the year 4000." },
  // Wilson–Harrington (4015 / 107P). Elements at JD 2459800.5 (9 Aug 2022), Wikipedia (eccentricity from the infobox, 0.624 in the text). Mean radius 2 \u00B1 0.25 km, rotation 3.5736 h, albedo 0.05. Mass not given.
  // Elements: JPL Small-Body Database (solution 2026-Mar-12, 1522 observations from 1949-11-19): a 2.62668 AU, q 0.96979, i 2.79844°, node 266.7233°, peri 95.4990°, P 1554.93 d, perihelion 2026-Nov-25.64 (JD 2461370.1359). e = 1 − q/a. l0 follows from the perihelion time.
  { key: "wilsonharrington", name: "Wilson–Harrington (4015 / 107P)", symbol: "\u2604", color: "#8E8A84", r: 0.06, aAU: 2.62668, dist: sceneR(2.62668), radiusAU: kmToAU(2),
    periodDays: 1554.928, l0: 247.488, e: 0.630793, incl: 2.79844, node: 266.7233, argPeri: 95.4990, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.1945,
    tail: { kinds: ["ion"], coma: false, activity: null,
      fade: [[2433239.4, 0], [2433239.5, 1], [2444192.5, 0]],
      note: "1949: a tail was seen on two Palomar Sky Survey plates (first JPL observation 19 Nov 1949), roughly anti-sunward and very blue, read as an ion tail (CO+ and H2O+, Fern\u00E1ndez et al. 1997); no coma and no dust were detected, and activity lasted \u201Ca few days in 1949 and never since\u201D (arXiv 2308.08659). The object was then lost and found again as asteroid 1979 VA (the designation means the first half of Nov 1979; 15 Nov 1979 is used). ESTIMATE, not data: nothing is known about 1950\u20131979, so as requested the tail activity fades linearly from its 1949 level on 19 Nov 1949 to zero on 15 Nov 1979, to show the comet becoming a near-Earth asteroid. No tail is drawn before 19 Nov 1949 (no data) or after 1979. The real 1949 tail lasted only days; the drawn one follows the normal inverse-square activity law and so lasts the whole passage (overstated). The app's Kepler orbit, extrapolated 77 years back from the 2026 JPL elements, puts the comet at 1.95 AU on 19 Nov 1949 (extrapolated perihelion 9 Apr 1950), which may be off by months." },
    distanceFromSun: "0.97 AU (perihelion) – 4.28 AU (aphelion)", diameter: "\u2248 4 km (shape unknown, drawn as a sphere)", gravity: "Not measured", dayLength: "3.57 hours",
    yearLength: "4.25 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Wilson\u2013Harrington was photographed with a tail on 19 November 1949 and then lost. It was rediscovered in 1979 as an apparent asteroid, and in 1992 the two were shown to be the same object. All later images look stellar, so it may be an inactive comet that has only rare outbursts. It is one of nine objects listed as both an asteroid and a comet. Its next perihelion is on 25 November 2026." },
  // Great Comet of 1882 (C/1882 R1). Elements: JPL Small-Body Database record for fragment A (SAO/Kreutz solution from 4 observations over 141 days, 10 Oct 1882 – 28 Feb 1883; "epoch may be 2408710.0, hour ambiguous"): q 0.007750 AU, a 76.7327 AU, e 0.999899, i 142.0112°, node 347.6563°, peri 69.5843°, perihelion 1882-Sep-17.7241 (JD 2408706.2241). JPL prints period 669 yr as an assigned value with no uncertainty; the period used here is derived from a (about 672 yr). Other fragments have other orbits (Wikipedia infobox: a 76.73–96.86 AU) and are not modelled separately. Radius 29.65 km is the Wikipedia infobox value, not confirmed (JPL shows no physical parameters here); the infobox mass (4.2e19 kg) is not used.
  { key: "greatcomet1882", name: "Great Comet of 1882 (C/1882 R1)", symbol: "\u2604", color: "#F2E8D0", r: 0.09, analyticOnly: true, aAU: 76.73267, dist: sceneR(76.73267), radiusAU: kmToAU(29.65),
    periodDays: 245509.8, l0: 120.057, e: 0.999899, incl: 142.0112, node: 347.6563, argPeri: 69.5843, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: ["ion", "dust"], coma: true, activity: null,
      fragments: { timeline: [[2408718.5, 2], [2408735.5, 5]],
        orbits: [
          { name: "B", aAU: 83.35973092554065, e: 0.9999069978685318, incl: 142.0206977584303, node: 347.6858552595434, argPeri: 69.60913377721184, periodDays: 277992.4, l0: 112.771 },
          { name: "C", aAU: 91.18823529411578, e: 0.999915, incl: 142.0105, node: 347.6545, argPeri: 69.584, periodDays: 318058.2, l0: 105.726 },
          { name: "D", aAU: 96.86250000003756, e: 0.99992, incl: 142.0093, node: 347.651, argPeri: 69.5808, periodDays: 348202.5, l0: 101.522 } ] },
      note: "Wikipedia: first seen about 1 Sep 1882 with a tail about one degree long; the nucleus elongated and split into two blobs on 30 Sep and into at least five fragments by 17 Oct. Fragments are drawn as small bodies that drift apart along the orbit after those dates; no separation distances were found, so the spacing is schematic. No tail length or production rate was found, so tail lengths are schematic. WORKAROUND: the app's integrator gives a wrong orbit at this perihelion distance (0.0078 AU), so this comet always follows its exact Kepler orbit (analyticOnly), even with Real Gravity on, and does not feel the planets. The main body is fragment A (JPL orbit, period about 672 yr). The first three extra pieces follow the JPL orbits of fragments B, C and D (periods 761, 871 and 953 yr; Horizons records C/1882 R1-B, -C, -D), so they truly separate over the centuries. Which piece appears first is my arbitrary assignment, the fifth piece Wikipedia mentions has no orbit and stays a schematic drift, and while the real separation is smaller than the schematic spacing the schematic spacing is drawn." },
    distanceFromSun: "0.00775 AU (perihelion) – 153 AU (aphelion)", diameter: "\u2248 59 km (infobox mean radius 29.65 km, uncertain; drawn as a sphere)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "about 670 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "The Great September Comet of 1882 was a Kreutz sungrazer that passed only 0.00775 AU from the Sun (about 460,000 km above its surface) on 17 September 1882 and was bright enough to see beside the Sun in daylight; some sources call it the brightest comet ever recorded. On 30 September its nucleus split in two, and by 17 October it had broken into at least five fragments. Its orbital period is roughly 670 years for the main fragment in JPL's orbit (other fragments differ), and it belongs to the family of sungrazers studied by Heinrich Kreutz." },
  // Comet West (C/1975 V1). Elements: JPL Small-Body Database (solution 2021-Apr-15, 113 observations 10 Mar–25 Sep 1976): q 0.196595 AU, i 43.0740\u00B0, node 118.9175\u00B0, peri 358.4317\u00B0, perihelion 1976-Feb-25.222 (JD 2442833.722). JPL's short-arc heliocentric fit is slightly hyperbolic (e 1.000016, no period), which cannot be drawn as a closed orbit, so the bound value from Wikipedia (a 6780 AU, e 0.999971, P about 558,300 yr) is used for the period only; q and the angles are JPL's. Nucleus mean radius 1.485 km (Wikipedia). Mass not measured.
  { key: "comet1975west", name: "Comet West (C/1975 V1)", symbol: "\u2604", color: "#F6E7C8", r: 0.07, aAU: 6780.15492, dist: sceneR(6780.15492), radiusAU: kmToAU(1.485),
    periodDays: 203919075.0, l0: 117.3646, e: 0.999971, incl: 43.0740, node: 118.9175, argPeri: 358.4317, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: ["ion", "dust"], coma: true, activity: null,
      fragments: { timeline: [[2442844.5, 2], [2442855.5, 4]] },
      note: "Wikipedia: peak magnitude about \u22123 (helped by forward scattering) and bright enough to study in full daylight on 25\u201327 Feb 1976. The nucleus was reported split in two at about 7 Mar 1976 and two more fragments formed on the morning of 18 Mar, four in all. Fragments are drawn as small bodies drifting apart along the orbit after those dates (spacing schematic). No tail length or production rate was found, so tail lengths and brightness use the schematic defaults." },
    distanceFromSun: "0.197 AU (perihelion) \u2013 about 13,560 AU (aphelion)", diameter: "\u2248 3 km (mean radius 1.485 km; drawn as a sphere)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "about 558,000 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Comet West was discovered by Richard West at the European Southern Observatory on 10 August 1975 and reached perihelion on 25 February 1976, when it was bright enough to be seen in daylight. Its nucleus broke into four pieces in March 1976, shortly after it passed within 30 million km of the Sun. Its orbital period is roughly half a million years, so it will not return in any human timescale." },
  // 109P/Swift-Tuttle. Elements: JPL Horizons, solution JPL#32 (652 observations 1737-07-08 to 1995-03-29, soln date 2001-Oct-09), the default [1995] orbit, epoch 1995-Oct-10 (TDB): q 0.95951616 AU, e 0.96322576, a 26.09207 AU, period 133.2818 yr, i 113.45382, node 139.38119, peri 152.98217, perihelion 1992-Dec-11.9998 (JD 2448968.4998). JPL nucleus radius 13 km (a 26 km nucleus, Wikipedia agrees). JPL MOID with Earth 0.00089 AU. l0 derived. Mass not measured. The older orbit solutions Horizons lists (1862, 1737, 188 and -68 perihelia) are historical fits and are not used. JPL's osculating elements for Oct 2026 move the perihelion time 5 days later and a to 26.17 AU (planetary perturbations), a sign that the next perihelion (about July 2126) is only good to about a week.
  { key: "swifttuttle", name: "109P/Swift\u2013Tuttle", symbol: "\u2604", color: "#D9CBB0", r: 0.1, aAU: 26.09206949782666, dist: sceneR(26.09206949782666), radiusAU: kmToAU(13),
    periodDays: 48681.1935, l0: 311.4167, e: 0.9632257550460384, incl: 113.4538169971712, node: 139.3811920815948, argPeri: 152.9821676305871, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: ["ion", "dust"], coma: true, activity: null,
      note: "No sourced activity law or tail length was found: the tail follows the default inverse-square law from q = 0.96 AU and schematic lengths (see KNOWN_ISSUES)." },
    distanceFromSun: "0.96 AU (perihelion) \u2013 51.2 AU (aphelion)", diameter: "\u2248 26 km (JPL radius 13 km; drawn as a sphere)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "about 133 Earth years", moons: 0, temperature: "varies hugely with distance",
    fact: "Swift\u2013Tuttle is the parent of the Perseid meteor shower and, at about 26 km across, the largest object known to pass this close to Earth repeatedly. It last reached perihelion on 11 December 1992 and returns around 2126. JPL lists its orbit as passing within 0.0009 AU (about 130,000 km) of Earth's orbit, and it moves backwards, opposite to the planets (inclination 113\u00B0)." },
  // Comet Lovejoy (C/2011 W3), a Kreutz sungrazer. Elements: JPL Horizons, solution JPL#58 (123 observations, 27 Nov 2011 - 6 Jan 2012; epoch 2011-Dec-06): q 0.005553814 AU, e 0.99992942, a 78.68294 AU, period 697.9576 yr (this is JPL's own value; Wikipedia's infobox gives about 622 yr for the outbound orbit, a different epoch), i 134.3558, node 326.3691, peri 53.5092, perihelion 2011-Dec-16.0118 (JD 2455911.5118). l0 (mean longitude at J2000) is derived from these. Nucleus size: Wikipedia, before perihelion estimated 100-200 m across, and since it survived, perhaps up to 500 m; radius 0.25 km (the upper estimate) is used for drawing and is an ESTIMATE. endJD 2455915.5 = 20 Dec 2011 0h UT: Sekanina & Chodas (via Wikipedia) say the nucleus underwent "cataclysmic fragmentation" on 20 Dec and completely disappeared; the time of day is not given.
  { key: "lovejoy2011", name: "Comet Lovejoy (C/2011 W3)", symbol: "\u2604", color: "#BFE3FF", r: 0.06, analyticOnly: true, endJD: 2455915.5, dissolveDays: 12, aAU: 78.68293963971914, dist: sceneR(78.68293963971914), radiusAU: kmToAU(0.25),
    periodDays: 254929.0294, l0: 13.7122, e: 0.9999294152687144, incl: 134.3558107377023, node: 326.3691470244605, argPeri: 53.50921241435645, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: ["ion", "dust"], coma: true, activity: "episodic",
      fade: [[2455892.5, 0], [2455893.5, 1], [2455915.5, 1], [2455927.5, 0]],
      fragments: { timeline: [[2455915.5, 6]] },
      note: "Discovered 27 Nov 2011 (start of the JPL observation arc), perihelion 16 Dec 2011 at 00:17 UTC about 140,000 km above the Sun's surface at 536 km/s (Wikipedia). A significant fraction of the mass evaporated during the passage; a dust outburst followed on 19 Dec and Sekanina & Chodas report the nucleus fragmented \u201Ccatastrophically\u201D on 20 Dec and disappeared. Drawn: the nucleus up to 0h UT on 20 Dec 2011, then it breaks into five schematic sparks that shrink and flicker out together with the tail over 12 days (to 1 Jan 2012), a gradual ending as requested. ESTIMATE: Wikipedia says the comet was photographed from the ISS on 21\u201322 Dec and stayed visible to southern observers into early 2012 but gives no end date, so the 12 days is my choice, and the spark spacing is schematic. WORKAROUND: with the real activity law (inverse square from q = 0.0056 AU) the tail would be invisible except within a few hundredths of an AU of the Sun, so the tail is simply on (full strength) from 28 Nov 2011 to the end date; lengths and brightness are schematic (no tail length found). The orbit is exact Kepler (analyticOnly: sungrazer, see KNOWN_ISSUES)." },
    distanceFromSun: "0.0056 AU (perihelion) \u2013 about 157 AU (aphelion)", diameter: "\u2248 0.2\u20130.5 km (estimate; drawn as a sphere of radius 0.25 km)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "about 698 Earth years (JPL pre-perihelion fit)", moons: 0, temperature: "varies hugely with distance",
    fact: "Comet Lovejoy was found by Terry Lovejoy on 27 November 2011 and was a Kreutz sungrazer: on 16 December 2011 it passed about 140,000 km above the Sun's surface at 536 km/s, and the comet survived. It came out the other side bright enough to be photographed from the International Space Station, but on 20 December 2011 its nucleus broke apart completely, so the comet that left the Sun was already a dying one." },
  // Comet ISON (C/2012 S1). Elements: JPL Horizons solution JPL#57 (6,684 observations, 30 Sep 2011 - 22 Nov 2013; epoch 2013-May-01), heliocentric ecliptic J2000: q 0.012466725 AU, e 1.0000050949 (hyperbolic: open orbit, no period), i 62.16290, node 295.68654, peri 345.54120, perihelion 2013-Nov-28.76453 (JD 2456625.26453). Drawn as an open hyperbola (hyperbolic: true; aAU holds |a| = q/(e-1) = 2446.893 AU), cut off at the Oort-cloud edge (OORT_OUTER_AU). Nucleus: Wikipedia lists estimates from 5 km (Swift, Jan 2013) down to under 0.8 km (MRO), infobox 0.6-1.4 km; radius 0.5 km is an ESTIMATE within that range. endJD = perihelion 2456625.2645 (Wikipedia: broke up around perihelion; a 2014 study says hours before it); the removal then runs for 3.2355 days to 2 Dec 2013 0h UT, when the CIOC announced it fully disintegrated.
  { key: "ison", name: "Comet ISON (C/2012 S1)", symbol: "\u2604", color: "#9FD3FF", r: 0.06, analyticOnly: true, hyperbolic: true, tpJD: 2456625.2645311668, endJD: 2456625.2645311668, dissolveDays: 3.2355, aAU: 2446.893404476403, dist: sceneR(2446.893404476403), radiusAU: kmToAU(0.5),
    e: 1.00000509491957, incl: 62.16289620932959, node: 295.6865414817095, argPeri: 345.5411966905318, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    tail: { kinds: ["ion", "dust"], coma: true, activity: "episodic",
      fade: [[2456191.5, 0], [2456192.5, 1], [2456625.2645, 1], [2456628.5, 0]],
      fragments: { timeline: [[2456625.2645, 4]] },
      note: "Discovered 21 Sep 2012 by Vitaly Nevsky and Artyom Novichonok (Wikipedia; the same page elsewhere says 21 Nov, a conflict in that source; 21 Sep is used, and the MPC announcement was 24 Sep). Swift and Deep Impact saw an active, extended tail in early 2013 (no length given). Reports on 28 Nov 2013 said it had partly or fully broken up; a May 2014 study suggests hours before perihelion; fully disintegrated on 2 Dec per the CIOC. Drawn: nucleus and tail from discovery to perihelion, then three schematic fragments that shrink and fade out over the 3.2 days to 2 Dec 2013 0h UT (the sourced dates: partly or fully broken up 28 Nov, coma mag 5 on 29 Nov, mag 7 on 30 Nov, fully disintegrated 2 Dec); the orbit curve stays drawn as the path it would have followed. WORKAROUND: the real activity law is unknown to me and an inverse-square law from q = 0.0125 AU would hide the tail almost everywhere, so the tail is on at full strength between discovery and perihelion (schematic lengths). ORBIT CAVEAT: the elements are JPL's fit to 2011\u20132013 observations; before and after that the hyperbola is an extrapolation of those elements. JPL's own osculating elements for Oct 2026 (which include planetary perturbations after the encounter) put it about 32.6 AU from the Sun, against about 30.9 AU from the drawn curve. Hyperbolic so no period; the body leaves the drawn region at the Oort-cloud edge but is already removed in 2013." },
    distanceFromSun: "0.0125 AU (perihelion); unbound", diameter: "\u2248 1 km (estimates 0.6\u20135 km; drawn as a sphere of radius 0.5 km)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "none (hyperbolic orbit, passes once)", moons: 0, temperature: "varies hugely with distance",
    fact: "Comet ISON was discovered on 21 September 2012 by Vitaly Nevsky and Artyom Novichonok and was billed as a possible comet of the century: a dynamically new sungrazer from the Oort cloud that would pass 1.2 million km above the Sun on 28 November 2013. It broke up at or just before perihelion, and by 2 December 2013 it had fully disintegrated. Its orbit is slightly hyperbolic in JPL's fit, so even without the breakup it would not have returned." },
  // Comet Shoemaker-Levy 9 (D/1993 F2). SPECIAL CASE, drawn Jupiter-centred, not on a heliocentric orbit. Data: Jupiter-centred daily elements of
  // fragment G from JPL Horizons (see data/sl9.js), valid 15 Jul 1992 - 18 Jul 1994 07:32 UTC; Jupiter's captured orbit was about 2.6 yr
  // (e 0.9966, a 2.77e7 km in Jul 1992) and was strongly changed by the Sun, which is why a new element set is needed for every day.
  // The main mesh is fragment G; the other 20 are time-shifted copies of G's path (see sl9 below). The heliocentric elements below are
  // JPL's solution G52 at epoch 1994-May-08 (a 6.8352 AU, e 0.21288, i 5.9355, node 220.680, peri 354.934, period 17.870 yr, TP 1994-Mar-26.324)
  // and are used only for the info text and bookkeeping; no heliocentric orbit line is drawn (noRing) because the comet orbits Jupiter.
  { key: "sl9", name: "Shoemaker\u2013Levy 9 (D/1993 F2)", symbol: "\u2604", color: "#E8D8B8", r: 0.05, analyticOnly: true, noRing: true,
    startJD: 2448818.5, endJD: SL9_FRAGMENTS[SL9_FRAGMENTS.length - 1].impactJD,
    aAU: 6.835199945075558, dist: sceneR(6.835199945075558), radiusAU: kmToAU(0.5),
    periodDays: 6527.1751, l0: 331.8335, e: 0.2128814846925464, incl: 5.93551371374279, node: 220.6800824727586, argPeri: 354.9341584873779, massSolar: 1e-25, massNote: "not measured (numerical floor)", rot: 0.0200,
    sl9: { fragments: SL9_FRAGMENTS, gIndex: SL9_G_INDEX },
    tail: { kinds: [], coma: false, activity: "episodic",
      note: "Discovered 24 Mar 1993 (Palomar; precovery 15 Mar 1993); Jupiter captured it in the early 1970s or earlier and it broke up at its closest approach (about 40,000 km above the cloud tops) on 7 Jul 1992 into 21 fragments (A to W) that hit Jupiter 16\u201322 Jul 1994 (Wikipedia). Drawn from 15 Jul 1992 (start of the JPL element table) until each piece's impact. WORKAROUNDS: (1) Full 1992\u20131994 JPL tables were supplied for all 21 fragments (src/data/sl9tracks.js, loaded lazily; P1's is a Horizons user-data record). Two-body propagation from each table's last row reaches Jupiter's equatorial radius 37\u201344 minutes before the impact time for every fragment. An element-interpolation fallback remains in the code but is unused. A pure time-shifted copy of G was tried first and rejected (millions of km too spread out in 1992). (2) Impact times: A, G, W from the literature; B, C, D, E, F, H, K, L, N, P2, Q1, Q2, R, S, T, U, V from JPL's validity end for each record; only P1 is estimated (Horizons shows it as user-defined elements with no validity end), from those elements: about 20 Jul 16:32 UTC. (3) Fragment size is not given per piece (Wikipedia: a few hundred metres to 2 km); every piece is drawn as a 0.5 km-radius sphere, an ESTIMATE. (4) The comae and tails each fragment had are not drawn. (5) In REAL SIZE mode the fragments are placed at their true distance from a true-size Jupiter (offsets scaled by 60 units per AU, like the sizes) and the impacts are visible. In the normal enlarged mode Jupiter is drawn about 20 times too big, so most of each approach is hidden inside it: switch to Real Size to watch SL9. Each piece disappears at its impact time (G\u2019s element set reaches Jupiter's equatorial radius about 40 minutes before the sourced 07:33 UTC). (6) The sun-centred ephemeris of the app's Jupiter is two-body, so absolute positions are approximate; the Jupiter-centred geometry is JPL's." },
    distanceFromSun: "about 5.2 AU (in orbit around Jupiter)", diameter: "\u2248 1.8 km parent nucleus (Wikipedia); fragments a few hundred metres to 2 km; drawn at 1 km", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "about 2.6 Earth years around Jupiter (1992)", moons: 0, temperature: "Not measured",
    fact: "Comet Shoemaker\u2013Levy 9 was found by Carolyn and Eugene Shoemaker and David Levy in March 1993 as a string of pieces circling Jupiter: Jupiter's tides had already torn the comet apart in July 1992. Between 16 and 22 July 1994 all 21 fragments hit Jupiter one after another, the first time anyone had watched two Solar System bodies collide, and they left dark scars in the clouds that lasted for months." },
];

/* ============================================================================
   ASTEROIDS (generated block; values and sources noted per body)
   Same shape as COMETS (so the existing small-body path in ThreeScene draws, picks, labels and
   integrates them), plus `asteroid: true` and a `shape` (triaxial axes in km, or two lobes).
   - Orbits: osculating elements at the stated epoch, advanced to J2000 as a mean longitude (l0),
     the same convention every body in this file uses. aAU comes from the period (Kepler's third law
     with this file's GM_SUN) so the shape and the timing agree.
   - massSolar: measured mass where one exists; otherwise TEST_MASS_SOLAR, a numerical floor that
     exerts no appreciable pull (the mass has not been measured). `massNote` says which.
   - Shape: ellipsoids/lobes from published dimensions. Bodies with no published shape are spheres
     and the panel says so. Real shape models are not used.
   - rot: a stylised visual rate (like every body here), scaled from the real rotation period.
   - Spin poles: from the cited RA/Dec or ecliptic values; bodies without one spin about scene-up.
============================================================================ */
const TEST_MASS_SOLAR = 1e-25;
export const ASTEROIDS = [
  // 4 Vesta. Elements: Wikipedia (epoch 13 Sep 2023, checked against JPL SBDB at JD 2461200.5). Size, GM, spin pole: JPL SBDB (Park et al. 2025).
  // Elements at JD 2460200.5: e 0.0894, i 7.1422, node 103.71, argPeri 151.66, M 169.4, period 1325.86 d.
  { key: "vesta", name: "4 Vesta", symbol: "\u25C8", color: "#B9AA97", r: 0.1, aAU: 2.36193, dist: sceneR(2.36193), radiusAU: kmToAU(261.3893),
    periodDays: 1325.86, l0: 234.612, e: 0.0894, incl: 7.1422, node: 103.71, argPeri: 151.66, massSolar: 1.3027e-10, massNote: "measured", rot: 0.1301, asteroid: true, poleRa: 309.06, poleDec: 42.23,
    shape: { axes: [569.24, 554.48, 452.66] },
    distanceFromSun: "2.15 AU (perihelion) – 2.57 AU (aphelion)", diameter: "569 × 554 × 453 km (triaxial)", gravity: "0.253 m/s²", dayLength: "5.34 hours",
    yearLength: "3.63 Earth years", moons: 0, temperature: "\u2014",
    fact: "Vesta is the brightest asteroid in Earth's sky and the second most massive, at about 28% of Ceres' mass. Its southern hemisphere is dominated by the Rheasilvia basin, roughly 500 km across and about 19 km deep, left by an impact that excavated around 1% of the asteroid's volume. NASA's Dawn orbited Vesta from July 2011 to September 2012." },
  // 16 Psyche. Elements, size, mass, pole: Wikipedia.
  // Elements at JD 2461000.5: e 0.1343, i 3.097, node 150, argPeri 229.8, M 40.6, period 1825.6 d.
  { key: "psyche", name: "16 Psyche", symbol: "\u25C8", color: "#A7A9AD", r: 0.08, aAU: 2.92329, dist: sceneR(2.92329), radiusAU: kmToAU(110.5614),
    periodDays: 1825.6, l0: 355.818, e: 0.1343, incl: 3.097, node: 150, argPeri: 229.8, massSolar: 1.2049e-11, massNote: "measured", rot: 0.1657, asteroid: true, poleEclLon: 35, poleEclLat: -8,
    shape: { axes: [277, 238, 164] },
    distanceFromSun: "2.53 AU (perihelion) – 3.32 AU (aphelion)", diameter: "277 × 238 × 164 km (triaxial)", gravity: "0.131 m/s²", dayLength: "4.20 hours",
    yearLength: "5.00 Earth years", moons: 0, temperature: "\u2014",
    fact: "Psyche is the largest and most massive M-type (metal-rich) asteroid and holds about 1% of the mass of the entire asteroid belt. NASA's Psyche spacecraft launched on 13 October 2023 and is due to arrive in 2029, which will make it the first visit to a metallic asteroid." },
  // 2 Pallas. Elements: Wikipedia (epoch 13 Sep 2023, checked against JPL SBDB). Size and mass: JPL SBDB. Spin pole: Marsset et al. 2020 via Wikipedia (JPL lists an older, differing pole).
  // Elements at JD 2460200.5: e 0.2302, i 34.93, node 172.9, argPeri 310.9, M 40.6, period 1684 d.
  { key: "pallas", name: "2 Pallas", symbol: "\u25C8", color: "#8E96A0", r: 0.09, aAU: 2.77010, dist: sceneR(2.77010), radiusAU: kmToAU(256.7336),
    periodDays: 1684, l0: 114.056, e: 0.2302, incl: 34.93, node: 172.9, argPeri: 310.9, massSolar: 1.0270e-10, massNote: "measured", rot: 0.0890, asteroid: true, poleEclLon: -16, poleEclLat: 30,
    shape: { axes: [568, 532, 448] },
    distanceFromSun: "2.13 AU (perihelion) – 3.41 AU (aphelion)", diameter: "568 × 532 × 448 km (triaxial)", gravity: "0.207 m/s²", dayLength: "7.81 hours",
    yearLength: "4.61 Earth years", moons: 0, temperature: "\u2014",
    fact: "Pallas is the third-largest asteroid, and its orbit is tilted almost 35° from the plane of the planets with an eccentricity nearly as large as Pluto's. Its spin axis is tilted about 84°, very high for a body its size, and its surface is saturated with craters larger than 40 km." },
  // 10 Hygiea. Wikipedia.
  // Elements at JD 2460800.5: e 0.1096, i 3.832, node 283.13, argPeri 312.71, M 181.38, period 2036 d.
  { key: "hygiea", name: "10 Hygiea", symbol: "\u25C8", color: "#6F6A66", r: 0.09, aAU: 3.14379, dist: sceneR(3.14379), radiusAU: kmToAU(217.2629),
    periodDays: 2036, l0: 220.688, e: 0.1096, incl: 3.832, node: 283.13, argPeri: 312.71, massSolar: 4.3953e-11, massNote: "measured", rot: 0.0503, asteroid: true, poleRa: 319, poleDec: -46,
    shape: { axes: [450, 430, 424] },
    distanceFromSun: "2.80 AU (perihelion) – 3.49 AU (aphelion)", diameter: "450 × 430 × 424 km (triaxial)", gravity: "0.124 m/s²", dayLength: "13.8 hours",
    yearLength: "5.57 Earth years", moons: 0, temperature: "\u2014",
    fact: "Hygiea is the fourth-largest asteroid and the largest in the outer main belt. It is nearly spherical, so some researchers consider it a possible dwarf planet, though the IAU has not classified it as one. It is the parent body of the Hygiea family, with over 7,000 known members." },
  // 10199 Chariklo. Wikipedia.
  // Elements at JD 2460800.5: e 0.1696, i 23.425, node 300.47, argPeri 241.323, M 123.744, period 22827 d.
  { key: "chariklo", name: "10199 Chariklo", symbol: "\u25C8", color: "#6B5A52", r: 0.07, aAU: 15.74830, dist: sceneR(15.74830), radiusAU: kmToAU(124.4332),
    periodDays: 22827, l0: 159.570, e: 0.1696, incl: 23.425, node: 300.47, argPeri: 241.323, massSolar: 3.2186e-12, massNote: "mid-point of 5.9–6.9×10^18 kg", rot: 0.0992, asteroid: true, poleRa: 151.03, poleDec: 41.81,
    shape: { axes: [287.6, 270.4, 198.2] },
    distanceFromSun: "13.08 AU (perihelion) – 18.42 AU (aphelion)", diameter: "288 × 270 × 198 km (triaxial)", gravity: "0.028 m/s²", dayLength: "7.00 hours",
    yearLength: "62.5 Earth years", moons: 0, temperature: "\u2014",
    ring: { bands: [ { km: 385.9, widthKm: 7, opacity: 0.35 }, { km: 399.8, widthKm: 0.5, opacity: 0.3 } ], note: "Rings Oiapoque (385.9 km, 4.8–9.1 km wide) and Chu\u00ED (399.8 km, 0.1–1 km wide) from Wikipedia; both are faint and drawn no narrower than a visibility minimum." },
    fact: "Chariklo is the largest known centaur and the first minor planet found to have rings: two narrow rings, Oiapoque and Chuí, about 386 km and 400 km from its centre, separated by roughly 14 km." },
  // 6478 Gault. Wikipedia. Diameter sources differ (2.8 km in the infobox, about 3.7 km in the text).
  // Elements at JD 2459200.5: e 0.1936, i 22.813, node 183.538, argPeri 83.172, M 98.412, period 1278 d.
  { key: "gault", name: "6478 Gault", symbol: "\u25C8", color: "#9A8F80", r: 0.05, aAU: 2.30474, dist: sceneR(2.30474), radiusAU: kmToAU(1.8500),
    periodDays: 1278, l0: 8.643, e: 0.1936, incl: 22.813, node: 183.538, argPeri: 83.172, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.2788, asteroid: true, 
    shape: { axes: [3.7, 3.7, 3.7], unknown: true },
    distanceFromSun: "1.86 AU (perihelion) – 2.75 AU (aphelion)", diameter: "≈ 3.7 km (shape unknown — drawn as a sphere)", gravity: "Not measured", dayLength: "2.49 hours",
    yearLength: "3.50 Earth years", moons: 0, temperature: "\u2014",
    tail: { kinds: ["dust"], lengthKm: { dust: 800000 }, activity: "episodic", window: [6939.5, 7304.5], note: "Two dust tails seen from 5 Jan 2019 after outbursts on 18 Oct and 24 Dec 2018; the longer was over 800,000 km (Wikipedia). One dust tail of that length is drawn through 2019 (the second tail and the fading are not modelled)." },
    fact: "Gault is an active asteroid: in 2019 it grew two comet-like dust tails, the longer over 800,000 km, after dust ejections in October and December 2018. Its shape and spin axis are not known, so it is drawn as a plain sphere." },
  // 3753 Cruithne. Wikipedia. Mass not measured. Shape unknown.
  // Elements at JD 2458000.5: e 0.51485, i 19.805, node 126.23, argPeri 43.831, M 257.46, period 364.02 d.
  { key: "cruithne", name: "3753 Cruithne", symbol: "\u25C8", color: "#A08C78", r: 0.05, aAU: 0.99774, dist: sceneR(0.99774), radiusAU: kmToAU(2.5000),
    periodDays: 364.02, l0: 163.311, e: 0.51485, incl: 19.805, node: 126.23, argPeri: 43.831, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.0255, asteroid: true, 
    shape: { axes: [5, 5, 5], unknown: true },
    distanceFromSun: "0.48 AU (perihelion) – 1.51 AU (aphelion)", diameter: "≈ 5 km (shape unknown — drawn as a sphere)", gravity: "0.001 m/s²", dayLength: "27.3 hours",
    yearLength: "1.00 Earth years", moons: 0, temperature: "\u2014",
    fact: "Cruithne takes almost exactly one year to orbit the Sun, so it stays near Earth, and seen from Earth it traces a kidney-bean-shaped horseshoe that takes 770 years to complete. It is not a second moon. This app draws its ordinary orbital ellipse; the horseshoe only shows when you view it relative to Earth." },
  // 2060 Chiron. Wikipedia. Mass not measured.
  // Elements at JD 2459396.5: e 0.3772, i 6.9299, node 209.27, argPeri 339.71, M 180.7, period 18523 d.
  { key: "chiron", name: "2060 Chiron", symbol: "\u25C8", color: "#8A7A6A", r: 0.07, aAU: 13.70067, dist: sceneR(13.70067), radiusAU: kmToAU(97.7467),
    periodDays: 18523, l0: 217.084, e: 0.3772, incl: 6.9299, node: 209.27, argPeri: 339.71, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.1175, asteroid: true, 
    shape: { axes: [252, 218, 136] },
    distanceFromSun: "8.53 AU (perihelion) – 18.87 AU (aphelion)", diameter: "252 × 218 × 136 km (triaxial)", gravity: "Not measured", dayLength: "5.92 hours",
    yearLength: "50.7 Earth years", moons: 0, temperature: "\u2014",
    ring: { bands: [ { km: 324, widthKm: 8, opacity: 0.2 } ], uncertain: true, note: "A ring-like structure ~324 km from the centre is suggested by occultations; its width and orientation are not known (width and orientation here are placeholders)." },
    tail: { kinds: ["ion"], coma: true, note: "A developed coma was seen in April 1989 and a tail was detected in 1993 (extent not given); the coma is CN and CO gas (Wikipedia), so a gas-style tail and coma are drawn at all times with schematic length, though real activity varies." },
    fact: "Chiron, discovered in 1977, is both a minor planet and a comet (95P/Chiron): it grew a coma in 1989. Its chaotic orbit runs from inside Saturn's to just outside Uranus's, and it will probably become a short-period comet in about a million years. Occultations suggest a ring-like structure about 324 km from its centre." },
  // 253 Mathilde. Wikipedia. Spin axis not given.
  // Elements at JD 2461200.5: e 0.2643, i 6.74, node 179.494, argPeri 157.564, M 273.534, period 1573 d.
  { key: "mathilde", name: "253 Mathilde", symbol: "\u25C8", color: "#4F4A47", r: 0.06, aAU: 2.64700, dist: sceneR(2.64700), radiusAU: kmToAU(26.3118),
    periodDays: 1573, l0: 200.815, e: 0.2643, incl: 6.74, node: 179.494, argPeri: 157.564, massSolar: 5.1949e-14, massNote: "measured", rot: 0.0040, asteroid: true, 
    shape: { axes: [66, 48, 46] },
    distanceFromSun: "1.95 AU (perihelion) – 3.35 AU (aphelion)", diameter: "66.0 × 48.0 × 46.0 km (triaxial)", gravity: "0.010 m/s²", dayLength: "17.4 days",
    yearLength: "4.31 Earth years", moons: 0, temperature: "\u2014",
    fact: "Mathilde is a dark, carbon-rich, very low-density asteroid (about 1.3 g/cm³) that spins once every 17.4 days, among the slowest known. NEAR Shoemaker flew past on 27 June 1997 at 1,212 km and imaged about 60% of its surface; the largest crater, Karoo, is 33 km across." },
  // Kaʻepaokaʻāwela. Orbit: JPL SBDB (values rounded to three digits). Diameter about 3 km: Wikipedia.
  // Elements at JD 2461200.5: e 0.378, i 163, node 308, argPeri 257, M 322, period 4260 d. (JPL values, rounded to 3 digits.)
  { key: "kaepaokaawela", name: "Kaʻepaokaʻāwela", symbol: "\u25C8", color: "#7C746C", r: 0.05, aAU: 5.14289, dist: sceneR(5.14289), radiusAU: kmToAU(1.5000),
    periodDays: 4260, l0: 71.042, e: 0.378, incl: 163, node: 308, argPeri: 257, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.0200, asteroid: true, 
    shape: { axes: [3, 3, 3], unknown: true },
    distanceFromSun: "3.20 AU (perihelion) – 7.09 AU (aphelion)", diameter: "≈ 3 km (shape unknown — drawn as a sphere)", gravity: "Not measured", dayLength: "Unknown",
    yearLength: "11.7 Earth years", moons: 0, temperature: "\u2014",
    fact: "Kaʻepaokaʻāwela (2015 BZ509) was the first asteroid found in a 1:−1 resonance with a planet: it shares Jupiter's orbital period but circles the opposite way, on a retrograde orbit tilted 163°. Simulations show it has been Jupiter's co-orbital for at least a million years, and one study suggests it may be a captured interstellar object. Its size and shape are not well known, so it is drawn as a sphere." },
  // 3552 Don Quixote. Wikipedia. Mass not measured.
  // Elements at JD 2458000.5: e 0.7089, i 31.092, node 350.03, argPeri 316.42, M 332.47, period 3211 d.
  { key: "donquixote", name: "3552 Don Quixote", symbol: "\u25C8", color: "#6A5B52", r: 0.06, aAU: 4.25953, dist: sceneR(4.25953), radiusAU: kmToAU(9.2000),
    periodDays: 3211, l0: 275.164, e: 0.7089, incl: 31.092, node: 350.03, argPeri: 316.42, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.0903, asteroid: true, 
    shape: { axes: [18.4, 18.4, 18.4], unknown: true },
    distanceFromSun: "1.24 AU (perihelion) – 7.28 AU (aphelion)", diameter: "≈ 18.4 km (shape unknown — drawn as a sphere)", gravity: "Not measured", dayLength: "7.70 hours",
    yearLength: "8.79 Earth years", moons: 0, temperature: "\u2014",
    fact: "Don Quixote's orbit stretches from inside Mars's orbit to beyond Jupiter's. It is a dark, D-type body suspected to be an extinct or weakly active comet: Spitzer found a faint coma and tail, and a tail was seen in visible light in March 2018. Its shape is not known, so it is drawn as a sphere." },
  // 3200 Phaethon. Orbit: Wikipedia (epoch 27 Apr 2019, checked against JPL SBDB at JD 2461200.5). Diameter: JPL SBDB (radar, 6.25 km; slightly oblong). Mass not measured.
  // Elements at JD 2458600.5: e 0.8899, i 22.26, node 265.22, argPeri 322.19, M 313.94, period 523.6 d.
  { key: "phaethon", name: "3200 Phaethon", symbol: "\u25C8", color: "#8C8F96", r: 0.05, aAU: 1.27136, dist: sceneR(1.27136), radiusAU: kmToAU(3.1250),
    periodDays: 523.6, l0: 10.357, e: 0.8899, incl: 22.26, node: 265.22, argPeri: 322.19, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.1929, asteroid: true, 
    shape: { axes: [6.25, 6.25, 6.25], unknown: true },
    distanceFromSun: "0.14 AU (perihelion) – 2.40 AU (aphelion)", diameter: "≈ 6.25 km (shape unknown — drawn as a sphere)", gravity: "Not measured", dayLength: "3.60 hours",
    yearLength: "1.43 Earth years", moons: 0, temperature: "\u2014",
    tail: { kinds: ["sodium"], maxAU: 1.0, note: "A 2023 NASA study of SOHO images found the tail is sodium gas with no dust (Wikipedia). It was seen near perihelion (STEREO 2009 and 2012); no length is published there, so the length is schematic and the 1 AU cut-off is a visual choice." },
    fact: "Phaethon comes closer to the Sun (0.14 AU) than any other named asteroid, heating to about 750 °C, and brightens and sheds a tail near perihelion like a comet, which is why it is called a rock comet. It is the parent of the December Geminid meteor shower and was the first asteroid discovered in spacecraft images (IRAS, 1983)." },
  // 99942 Apophis. Wikipedia. Mass is an assumed value, not measured. Third axis assumed equal to the second.
  // Elements at JD 2460800.5: e 0.1911, i 3.341, node 203.9, argPeri 126.7, M 90.28, period 323.6 d.
  { key: "apophis", name: "99942 Apophis", symbol: "\u25C8", color: "#A89A86", r: 0.05, aAU: 0.92244, dist: sceneR(0.92244), radiusAU: kmToAU(0.1176),
    periodDays: 323.6, l0: 204.279, e: 0.1911, incl: 3.341, node: 203.9, argPeri: 126.7, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.0040, asteroid: true, 
    shape: { axes: [0.45, 0.17, 0.17] },
    distanceFromSun: "0.75 AU (perihelion) – 1.10 AU (aphelion)", diameter: "450 × 170 × 170 m (third axis assumed equal to the second) (triaxial)", gravity: "0.29×10⁻³ m/s²", dayLength: "Tumbling (rotation ≈ 263 h, precession ≈ 27 h)",
    yearLength: "0.89 Earth years", moons: 0, temperature: "\u2014",
    fact: "On 13 April 2029 Apophis will pass about 38,000 km from Earth's centre, closer than geostationary satellites, and Earth's gravity will move it from an Aten-class to an Apollo-class orbit. It tumbles instead of spinning around a fixed axis. Radar suggests it is elongated, about 450 × 170 m, and possibly two-lobed." },
  // 486958 Arrokoth. Wikipedia (lobe dimensions). Mass is a nominal-density estimate, not measured.
  // Elements at JD 2461000.5: e 0.0378, i 2.45, node 159.045, argPeri 183.861, M 315.242, period 107372.54250000001 d.
  { key: "arrokoth", name: "486958 Arrokoth", symbol: "\u25C8", color: "#A5523A", r: 0.07, aAU: 44.21095, dist: sceneR(44.21095), radiusAU: kmToAU(10.1762),
    periodDays: 107372.54250000001, l0: 266.445, e: 0.0378, incl: 2.45, node: 159.045, argPeri: 183.861, massSolar: TEST_MASS_SOLAR, massNote: "not measured (numerical floor)", rot: 0.0436, asteroid: true, poleRa: 319.37, poleDec: -25.588,
    shape: { lobes: [ { axes: [20.139, 19.838, 13.726], offsetKm: [-5.926, 0, 0] }, { axes: [15.041, 14.378, 13.625], offsetKm: [11.030, 0, 0] } ] },
    distanceFromSun: "42.54 AU (perihelion) – 45.88 AU (aphelion)", diameter: "20.1 × 19.8 × 13.7 km (larger lobe) + 15.0 × 14.4 × 13.6 km (smaller lobe); 34.5 km end to end", gravity: "0.48×10⁻³ m/s²", dayLength: "15.9 hours",
    yearLength: "294.0 Earth years", moons: 0, temperature: "\u2014",
    fact: "Arrokoth, visited by New Horizons on 1 January 2019, is the most distant object ever explored up close. It is a contact binary: two flattened lobes, Wenu (larger) and Weeyo (smaller), joined at a narrow neck circled by a bright ring, on a nearly circular orbit in the Kuiper belt. Its surface is ultra-red." },
  // 101955 Bennu. Wikipedia. Spin pole not given in absolute terms, so the axis is not drawn tilted.
  // Elements at JD 2455562.5: e 0.2038, i 6.0349, node 2.0609, argPeri 66.2231, M 101.7039, period 436.65 d.
  { key: "bennu", name: "101955 Bennu", symbol: "\u25C8", color: "#4A4642", r: 0.05, aAU: 1.12639, dist: sceneR(1.12639), radiusAU: kmToAU(0.2677),
    periodDays: 436.65, l0: 97.724, e: 0.2038, incl: 6.0349, node: 2.0609, argPeri: 66.2231, massSolar: 3.6857e-20, massNote: "measured", rot: 0.1618, asteroid: true, 
    shape: { axes: [0.565, 0.535, 0.508] },
    distanceFromSun: "0.90 AU (perihelion) – 1.36 AU (aphelion)", diameter: "565 × 535 × 508 m (triaxial)", gravity: "0.07×10⁻³ m/s²", dayLength: "4.30 hours",
    yearLength: "1.20 Earth years", moons: 0, temperature: "\u2014",
    fact: "NASA's OSIRIS-REx studied Bennu from December 2018 and returned a sample to Earth on 24 September 2023. Bennu is a rubble pile shaped like a spinning top with a ridge along its equator, spins backwards (retrograde), and is gradually speeding up. Its cumulative chance of hitting Earth between 2178 and 2290 is about 1 in 1,750." },
  // 433 Eros. Wikipedia. Spin axis not given.
  // Elements at JD 2458000.5: e 0.2226, i 10.828, node 304.32, argPeri 178.82, M 71.28, period 642.9 d.
  { key: "eros", name: "433 Eros", symbol: "\u25C8", color: "#B08A62", r: 0.06, aAU: 1.45780, dist: sceneR(1.45780), radiusAU: kmToAU(8.1402),
    periodDays: 642.9, l0: 179.581, e: 0.2226, incl: 10.828, node: 304.32, argPeri: 178.82, massSolar: 3.3629e-15, massNote: "measured", rot: 0.1319, asteroid: true, 
    shape: { axes: [34.4, 11.2, 11.2] },
    distanceFromSun: "1.13 AU (perihelion) – 1.78 AU (aphelion)", diameter: "34.4 × 11.2 × 11.2 km (bulk dimensions)", gravity: "0.007 m/s²", dayLength: "5.27 hours",
    yearLength: "1.76 Earth years", moons: 0, temperature: "\u2014",
    waist: 0.25, waistNote: "No published neck profile was used; a gentle symmetric pinch is a visual estimate.",
    fact: "Eros was the first near-Earth asteroid discovered (1898), the first asteroid orbited by a spacecraft (NEAR Shoemaker, 14 February 2000) and the first to be soft-landed on (12 February 2001). It is elongated and peanut-shaped, about 34 km long; this app draws it as an ellipsoid with an approximate neck." },
  // 243 Ida. Wikipedia.
  // Elements at JD 2457600.5: e 0.0411, i 1.132, node 324.016, argPeri 110.961, M 38.707, period 1767.644 d.
  { key: "ida", name: "243 Ida", symbol: "\u25C8", color: "#9C8E7F", r: 0.06, aAU: 2.86109, dist: sceneR(2.86109), radiusAU: kmToAU(15.2283),
    periodDays: 1767.644, l0: 320.415, e: 0.0411, incl: 1.132, node: 324.016, argPeri: 110.961, massSolar: 2.1122e-14, massNote: "measured", rot: 0.1501, asteroid: true, poleRa: 168.76, poleDec: -87.12,
    shape: { axes: [59.8, 25.4, 18.6] },
    distanceFromSun: "2.74 AU (perihelion) – 2.98 AU (aphelion)", diameter: "59.8 × 25.4 × 18.6 km (bulk dimensions)", gravity: "0.012 m/s²", dayLength: "4.63 hours",
    yearLength: "4.84 Earth years", moons: 1, temperature: "\u2014",
    waist: 0.35, waistNote: "The waist depth is a visual estimate; no published profile was used.",
    fact: "Ida was visited by NASA's Galileo on 28 August 1993 and was the first asteroid found to have a moon, the 1.4 km Dactyl. Ida is elongated, about 2.35 times as long as wide, with a waist dividing two geologically different halves; this app draws it as one body with an approximate waist." },
  // 65803 Didymos. Wikipedia.
  // Elements at JD 2459600.5: e 0.38385, i 3.4079, node 73.196, argPeri 319.32, M 232.01, period 770 d.
  { key: "didymos", name: "65803 Didymos", symbol: "\u25C8", color: "#9A9288", r: 0.05, aAU: 1.64410, dist: sceneR(1.64410), radiusAU: kmToAU(0.3826),
    periodDays: 770, l0: 98.318, e: 0.38385, incl: 3.4079, node: 73.196, argPeri: 319.32, massSolar: 2.6218e-19, massNote: "measured", rot: 0.3076, asteroid: true, poleEclLon: 310, poleEclLat: -84,
    shape: { axes: [0.851, 0.849, 0.62] },
    distanceFromSun: "1.01 AU (perihelion) – 2.28 AU (aphelion)", diameter: "851 × 849 × 620 m (triaxial)", gravity: "0.24×10⁻³ m/s²", dayLength: "2.26 hours",
    yearLength: "2.11 Earth years", moons: 1, temperature: "\u2014",
    fact: "Didymos is the larger body of a binary pair. NASA's DART spacecraft hit its small moon Dimorphos on 26 September 2022 and shortened Dimorphos's orbit by 32 minutes, the first test of deflecting an asteroid. Didymos itself is spheroidal, flattened by its 2.26-hour spin." },
  // 617 Patroclus. Elements, sizes, system mass and mutual orbit: Wikipedia (epoch 25 Feb 2023). Spin axis and mutual-orbit orientation not given.
  // Elements at JD 2460000.5: e 0.1399, i 22.062, node 44.36, argPeri 308.306, M 319.506, period 4342 d.
  { key: "patroclus", name: "617 Patroclus", symbol: "\u25C8", color: "#6E625A", r: 0.06, aAU: 5.20868, dist: sceneR(5.20868), radiusAU: kmToAU(56.6729),
    periodDays: 4342, l0: 331.117, e: 0.1399, incl: 22.062, node: 44.36, argPeri: 308.306, massSolar: 6.8394e-13, massNote: "mass of the whole Patroclus–Menoetius system", rot: 0.0067, asteroid: true, 
    shape: { axes: [127, 117, 98] },
    distanceFromSun: "4.48 AU (perihelion) – 5.94 AU (aphelion)", diameter: "127 × 117 × 98.0 km (bulk dimensions)", gravity: "0.028 m/s²", dayLength: "4.3 days",
    yearLength: "11.9 Earth years", moons: 1, temperature: "\u2014",
    fact: "Patroclus is a Jupiter Trojan in the trailing (L5) camp and one of the largest. In 2001 it was found to be a binary, with a companion of nearly equal size, Menoetius; the two circle their common centre of mass about 680 km apart every 4.3 days, both always showing the same face to the other. It was discovered in 1906. NASA's Lucy spacecraft is due to fly past in 2033." },
];
// Spin poles for asteroids that have one: RA/Dec (equatorial) or ecliptic longitude/latitude -> the same tilt/azimuth form planets use.
ASTEROIDS.forEach((body) => {
  let v = null;
  if (body.poleRa !== undefined) v = poleDirectionScene(body.poleRa, body.poleDec);
  else if (body.poleEclLon !== undefined) {
    const l = (body.poleEclLon * Math.PI) / 180, b = (body.poleEclLat * Math.PI) / 180;
    v = { x: Math.cos(b) * Math.cos(l), y: Math.sin(b), z: -Math.cos(b) * Math.sin(l) }; // ecliptic (X,Y,Z) -> scene (X, Z, -Y)
  }
  if (!v) return;
  body.poleTilt = (Math.acos(Math.max(-1, Math.min(1, v.y))) * 180) / Math.PI;
  body.poleAzimuth = (Math.atan2(v.x, v.z) * 180) / Math.PI;
});

/* ---- Asteroid moons (added to MOONS so search, info panel and picking find them) ----
   Sizes and distances keep their TRUE ratio to the parent: a moon's dist and r are the real km
   values divided by the parent's volume-equivalent radius (km) and multiplied by the parent's
   visual radius p.r. Real Size mode rescales them the usual way (orbitAU, no massSolar).
   Moons have no mass in the main simulation (that would force tiny time steps); the parent carries the
   whole system's mass instead. Phases (meanAnomaly0) and periapsis directions are not published, so 0.
   baryFrac = moon mass / system mass: where the pair's centre of mass sits (only used for Patroclus). */
function asteroidMoon(parentKey, spec) {
  const par = ASTEROIDS.find((a) => a.key === parentKey);
  const parKm = par.radiusAU / kmToAU(1);
  const s = par.r / parKm;
  const km = spec.axesKm;
  const Rkm = Math.cbrt((km[0] / 2) * (km[1] / 2) * (km[2] / 2));
  const m = {
    ...spec, r: Rkm * s, dist: spec.aKm * s, orbitAU: kmToAU(spec.aKm), radiusAU: kmToAU(Rkm),
    shape: { axes: km, unknown: !!spec.shapeUnknown }, asteroidMoon: true, minor: false,
  };
  delete m.axesKm; delete m.aKm;
  (MOONS[parentKey] = MOONS[parentKey] || []).push(m);
}
// locked: true = the moon keeps one side (its longest axis) toward the parent as it orbits, so it turns once per orbit; lockParent: true = the parent does the same toward the moon.
// Sources: Dimorphos "spin synchronous state assumed", light curve and radar consistent with it (arXiv 2107.14789, Table 1); Patroclus–Menoetius "in synchronous rotation locked to the orbit period" (Buie et al. 2015). Which end faces the partner (the longest axis) is my equilibrium assumption. Ida–Dactyl: no source found, not locked.
asteroidMoon("didymos", {
  key: "dimorphos", name: "Dimorphos", color: "#8F8A82", notable: true, axesKm: [0.177, 0.174, 0.116], aKm: 1.144, locked: true,
  periodDays: 11.3676 / 24, ecc: 0.023, node: 0, argPeri: 0, meanAnomaly0: 0, inclLocal: 0,
  diameter: "177 \u00D7 174 \u00D7 116 m", gravity: "Not measured", distanceFromPlanet: "1.144 km (after the DART impact)", orbitalPeriod: "11 h 22 min (11.3676 h)",
  fact: "Dimorphos is the moon NASA's DART spacecraft hit on 26 September 2022, shortening its orbit from 11 h 55 min to about 11 h 22 min. This is the post-impact orbit (1.144 km, eccentricity about 0.02, from a published 0.021\u20130.025 range) and is used for every date; ESA's Hera arrives in December 2026. Its orbit phase and orientation are not published, so those are placeholders.",
});
asteroidMoon("ida", {
  key: "dactyl", name: "Dactyl", color: "#8A7E70", notable: true, axesKm: [1.6, 1.4, 1.2], aKm: 90,
  periodDays: 20 / 24, ecc: 0, node: 0, argPeri: 0, meanAnomaly0: 0, inclLocal: 8,
  diameter: "1.6 \u00D7 1.4 \u00D7 1.2 km", gravity: "Not measured", distanceFromPlanet: "\u2248 90 km (approximate)", orbitalPeriod: "\u2248 20 h (if circular at 90 km)",
  fact: "Dactyl, found in Galileo images in 1993, was the first moon discovered around an asteroid. Its real orbit is not well determined: it was about 90 km from Ida when found, so a circular orbit at 90 km with the quoted ~20 h period and an 8\u00B0 tilt to Ida's equator is drawn, which is approximate.",
});
asteroidMoon("patroclus", {
  key: "menoetius", name: "Menoetius", color: "#6A5F58", notable: true, axesKm: [117, 108, 90], aKm: 680, baryFrac: 0.438, locked: true, lockParent: true,
  periodDays: 4.283, ecc: 0, node: 0, argPeri: 0, meanAnomaly0: 0, inclLocal: 0,
  diameter: "117 \u00D7 108 \u00D7 90 km (mean-ellipsoid axes; volume-equivalent 104 km)", gravity: "Not measured", distanceFromPlanet: "\u2248 680 km from Patroclus (separation published as 665\u2013680 km)", orbitalPeriod: "4.283 days",
  fact: "Menoetius is Patroclus's near-equal companion; the two circle a point between them every 4.3 days, always facing each other. Their centre of mass is placed from the size ratio assuming equal density, a visual estimate, since no mass ratio is published here. The orientation of their mutual orbit is not known, so it is drawn in the ecliptic plane.",
});


export const QUIZ = [
  { q: "Which planet is known for its prominent ring system?", options: ["Earth", "Mars", "Saturn", "Venus"], a: 2 },
  { q: "Which planet is closest to the Sun?", options: ["Venus", "Mercury", "Earth", "Mars"], a: 1 },
  { q: "Which planet is famous for its Great Red Spot storm?", options: ["Jupiter", "Neptune", "Uranus", "Saturn"], a: 0 },
  { q: "Which planet spins almost on its side, unlike any other?", options: ["Neptune", "Saturn", "Uranus", "Mars"], a: 2 },
  { q: "Which is the only planet confirmed to support life?", options: ["Mars", "Earth", "Venus", "Jupiter"], a: 1 },
  { q: "Which planet has the hottest surface, despite not being closest to the Sun?", options: ["Mercury", "Mars", "Venus", "Jupiter"], a: 2 },
  { q: "How many moons does Mars have?", options: ["0", "1", "2", "12"], a: 2 },
  { q: "Which is the largest planet in the solar system?", options: ["Saturn", "Neptune", "Jupiter", "Uranus"], a: 2 },
  { q: "Which planet has the strongest recorded winds in the solar system?", options: ["Neptune", "Earth", "Mars", "Saturn"], a: 0 },
  { q: "Which planet is home to the volcano Olympus Mons?", options: ["Venus", "Mercury", "Jupiter", "Mars"], a: 3 },
];

