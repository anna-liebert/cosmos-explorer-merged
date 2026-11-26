// Eight sidebar classes for the bodies that orbit the Sun and are not one of the eight planets (user's option B).
// THE CLASSIFICATION IS MINE (a working scheme, not an official catalogue): I used the usual dynamical definitions below with the
// orbital elements stored in planets.js, and fixed a few bodies by hand where one rule would put them in a surprising place.
// Rules (a = semi-major axis, q = perihelion distance, P = period):
//   dwarfIAU     the five bodies the IAU has named dwarf planets: Ceres, Pluto, Haumea, Makemake, Eris.
//   candidates   dwarf-planet CANDIDATES (not IAU-recognised) and detached objects: Quaoar, Orcus, Gonggong, Salacia (candidates, large
//                round-looking TNOs) and Sedna, 2012 VP113, Leleakuhonua (detached: perihelion beyond ~70 AU, not held by Neptune).
//   kuiper       other Kuiper-belt objects, 30 < a < 50 AU: here only Arrokoth (Pluto, Haumea, Makemake, Quaoar, Orcus, Salacia are also
//                Kuiper-belt bodies but sit in the two dwarf classes above, so each body is in ONE class).
//   nearEarth    asteroids with q < 1.3 AU (the standard near-Earth-object limit).
//   mainBelt     asteroids with q >= 1.3 and a < 3.3 AU.
//   centaurTrojan asteroids with a >= 3.3 AU inside Neptune's orbit: Centaurs (Chiron, Chariklo), Jupiter Trojans (Patroclus) and the
//                Jupiter co-orbital Kaepaokaawela.
//   shortComet   comets with P < 200 yr (Halley-type and Jupiter-family), including Wilson-Harrington (comet/asteroid) and SL9.
//   longComet    comets with P >= 200 yr, hyperbolic comets and the sungrazers (Hale-Bopp, McNaught, NEOWISE, 1882, West, Lovejoy, ISON).
// Bodies not in the table below are classified from these rules, so a new catalogue entry still lands in a class.

export const SUBCLASSES = [
  { key: "dwarfIAU",      group: "Dwarf planets & TNOs", label: "Dwarf planets (IAU)",     color: "#4FD6C4", hint: "Ceres, Pluto, Haumea, Makemake, Eris" },
  { key: "candidates",    group: "Dwarf planets & TNOs", label: "Candidates & detached",   color: "#B58CFF", hint: "Quaoar, Orcus, Gonggong, Salacia; Sedna, 2012 VP113, Leleakuhonua" },
  { key: "kuiper",        group: "Dwarf planets & TNOs", label: "Kuiper belt",             color: "#FF7FB0", hint: "Other Kuiper-belt objects (Arrokoth)" },
  { key: "nearEarth",     group: "Asteroids",            label: "Near-Earth",              color: "#FF6B5B", hint: "Perihelion under 1.3 AU: Eros, Bennu, Apophis, Phaethon, Didymos, Cruithne, Don Quixote" },
  { key: "mainBelt",      group: "Asteroids",            label: "Main belt",               color: "#FFB454", hint: "Vesta, Pallas, Hygiea, Psyche, Ida, Mathilde, Gault" },
  { key: "centaurTrojan", group: "Asteroids",            label: "Centaurs & Trojans",      color: "#9BE564", hint: "Chiron, Chariklo, Patroclus, Kaepaokaawela" },
  { key: "shortComet",    group: "Comets",               label: "Short-period comets",     color: "#7CC4FF", hint: "Period under 200 years: Halley, Encke, Holmes, Swift-Tuttle, SL9" },
  { key: "longComet",     group: "Comets",               label: "Long-period & sungrazers", color: "#3F6FFF", hint: "Hale-Bopp, McNaught, NEOWISE, West, Lovejoy, ISON, the Great Comet of 1882" },
];
export const SUBCLASS_KEYS = SUBCLASSES.map((s) => s.key);
export const CLASS_COLORS = Object.fromEntries(SUBCLASSES.map((s) => [s.key, s.color]));

const BY_KEY = {
  ceres: "dwarfIAU", pluto: "dwarfIAU", haumea: "dwarfIAU", makemake: "dwarfIAU", eris: "dwarfIAU",
  quaoar: "candidates", orcus: "candidates", gonggong: "candidates", salacia: "candidates",
  sedna: "candidates", vp113: "candidates", leleakuhonua: "candidates",
  arrokoth: "kuiper",
};

// kind: "dwarf" | "comet" | "asteroid" (which catalogue list the body came from). Cached on the data object.
export function subclassOf(p) {
  if (!p) return null;
  if (p._subclass) return p._subclass;
  let s = BY_KEY[p.key];
  if (!s) {
    const q = p.aAU * (1 - p.e);
    if (p.asteroid) {
      if (p.aAU >= 30 && p.aAU < 50) s = "kuiper";
      else if (q < 1.3) s = "nearEarth";
      else if (p.aAU < 3.3) s = "mainBelt";
      else s = "centaurTrojan";
    } else if (p.periodDays !== undefined && !p.hyperbolic && p.periodDays / 365.25 < 200) s = "shortComet";
    else if (p.aAU !== undefined && p.e >= 1 || p.hyperbolic || (p.periodDays && p.periodDays / 365.25 >= 200)) s = "longComet";
    else s = p.isDwarf || p.dwarf ? "candidates" : "shortComet";
  }
  try { Object.defineProperty(p, "_subclass", { value: s, enumerable: false }); } catch { /* frozen: just recompute next time */ }
  return s;
}

// Dwarf-planet catalogue entries (DWARF_PLANETS): the five IAU bodies, everything else is a candidate/detached object.
export function dwarfSubclassOf(p) { return BY_KEY[p.key] || "candidates"; }

// Is the body present in the scene at this Julian date? Returns null if yes, else a short plain-language reason (used to warn / block
// search and selection instead of flying the camera to an empty place). Mirrors the scene's own rule: dissolveK <= 0 after
// endJD + dissolveDays, and no body before startJD.
export function bodyStatusAt(p, jd) {
  if (!p) return null;
  if (p.startJD !== undefined && jd < p.startJD) return "has not formed yet at this date";
  if (p.endJD !== undefined && jd >= p.endJD + (p.dissolveDays || 0)) return "no longer exists at this date (it broke up or hit its target)";
  return null;
}

// Perihelion of a heliocentric small body from its stored elements (two-body, so dates drift from the real ones by perturbations).
// Returns { q (AU), prevJD, nextJD } (null where there is none: hyperbolic bodies pass once). Closed orbits: mean anomaly at J2000
// M0 = l0 - node - argPeri, perihelion when M = 0, i.e. t = J2000 - M0/360 * P + k * P.
export function perihelionInfo(p, jdNow) {
  if (!p || p.sl9 || p.aAU === undefined || p.e === undefined) return null;
  const q = p.hyperbolic ? p.aAU * (p.e - 1) : p.aAU * (1 - p.e);
  let prevJD = null, nextJD = null;
  if (p.hyperbolic) { if (p.tpJD <= jdNow) prevJD = p.tpJD; else nextJD = p.tpJD; }
  else if (p.periodDays) {
    const M0 = (((p.l0 - p.node - p.argPeri) % 360) + 360) % 360;
    const t0 = 2451545.0 - (M0 / 360) * p.periodDays;
    const k = Math.floor((jdNow - t0) / p.periodDays);
    prevJD = t0 + k * p.periodDays; nextJD = prevJD + p.periodDays;
  }
  return { q, prevJD, nextJD, periodYears: p.periodDays ? p.periodDays / 365.25 : null };
}
