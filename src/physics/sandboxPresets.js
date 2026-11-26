/* ============================================================================
   SANDBOX (inject-a-body) size presets.
   Shared by the main Explorer (ThreeScene.jsx) and the planet-page local
   gravity sim (SystemScene.jsx) — same size slider, same physical anchors,
   so "a comet" means the same mass/radius everywhere it's injected.
============================================================================ */
import { kmToAU } from "../data/planets.js";

// Sun's real radius, duplicated here (rather than importing SUN_RADIUS_AU
// from planets.js) only because the Star preset needs it and this file is
// meant to be a standalone, dependency-light reference table — kmToAU(696000)
// is exactly what SUN_RADIUS_AU already evaluates to.
const SUN_RADIUS_AU = kmToAU(696000);

export const SANDBOX_PRESETS_ANCHORS = [
  { key: "asteroid", label: "Asteroid", r: 0.08, radiusAU: kmToAU(2), massSolar: 2e-13,
    color: 0x8a7864, emissive: 0x241c14, emissiveIntensity: 0.35 },
  { key: "comet", label: "Comet", r: 0.14, radiusAU: kmToAU(30), massSolar: 5e-12,
    color: 0xbfe0e8, emissive: 0x16262b, emissiveIntensity: 0.35 },
  { key: "dwarf", label: "Dwarf Planet", r: 0.22, radiusAU: kmToAU(470), massSolar: 4.75e-10,
    color: 0xb8a98f, emissive: 0x2a2519, emissiveIntensity: 0.35 },
  { key: "moon", label: "Moon", r: 0.32, radiusAU: kmToAU(1737), massSolar: 3.69e-8,
    color: 0xaaaaaa, emissive: 0x232323, emissiveIntensity: 0.35 },
  { key: "planet", label: "Planet", r: 0.55, radiusAU: kmToAU(6371), massSolar: 3.0035e-6,
    color: 0x3c7dbf, emissive: 0x0d2036, emissiveIntensity: 0.4 },
  { key: "giant", label: "Gas Giant", r: 1.55, radiusAU: kmToAU(69911), massSolar: 9.5459e-4,
    color: 0xc9a16b, emissive: 0x3a2a14, emissiveIntensity: 0.45 },
  { key: "star", label: "Star", r: 2.6, radiusAU: SUN_RADIUS_AU, massSolar: 1.0,
    color: 0xffce7a, emissive: 0xffb347, emissiveIntensity: 1.1 },
];

function lerpColor(colorA, colorB, t) {
  const aR = (colorA >> 16) & 255, aG = (colorA >> 8) & 255, aB = colorA & 255;
  const bR = (colorB >> 16) & 255, bG = (colorB >> 8) & 255, bB = colorB & 255;
  return (Math.round(aR + (bR - aR) * t) << 16) | (Math.round(aG + (bG - aG) * t) << 8) | Math.round(aB + (bB - aB) * t);
}

// Interpolated preset for a continuous 0-1 slider value across all anchors.
export function getSandboxPreset(sizeIndex) {
  const t = Math.max(0, Math.min(1, sizeIndex));
  const posInRange = t * (SANDBOX_PRESETS_ANCHORS.length - 1);
  const lowerIdx = Math.floor(posInRange), upperIdx = Math.ceil(posInRange);
  const localT = posInRange - lowerIdx;
  const lower = SANDBOX_PRESETS_ANCHORS[lowerIdx], upper = SANDBOX_PRESETS_ANCHORS[upperIdx];
  if (localT === 0 || lowerIdx === upperIdx) return lower;
  return {
    label: lower.label,
    r: lower.r + (upper.r - lower.r) * localT,
    radiusAU: lower.radiusAU + (upper.radiusAU - lower.radiusAU) * localT,
    massSolar: Math.exp(Math.log(lower.massSolar) + (Math.log(upper.massSolar) - Math.log(lower.massSolar)) * localT),
    color: lerpColor(lower.color, upper.color, localT),
    emissive: lerpColor(lower.emissive, upper.emissive, localT),
    emissiveIntensity: lower.emissiveIntensity + (upper.emissiveIntensity - lower.emissiveIntensity) * localT,
  };
}

export const SANDBOX_PRESETS = SANDBOX_PRESETS_ANCHORS.reduce((acc, preset) => {
  acc[preset.key] = preset;
  return acc;
}, {});
