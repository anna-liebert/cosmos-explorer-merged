// Shared between ThreeScene.jsx (sizing the flash/shake/screen-flash) and
// Explorer.jsx (wording the toast) so "how big it looks" and "how big it
// sounds" always agree — both are driven off the same log-scale of the same
// megatons-of-TNT number computed in data/planets.js.

const LOG_MIN = -3; // a faint flash — negligible
const LOG_MAX = 16; // star-on-star collision — off the charts

// 0..1, log-scaled so the difference between "asteroid" and "star" is
// visually dramatic rather than the linear scale burying everything below
// the top tier at a single pixel.
export function impactIntensity(megatons) {
  const logMt = Math.log10(Math.max(megatons, 1e-9));
  const t = (logMt - LOG_MIN) / (LOG_MAX - LOG_MIN);
  return Math.max(0, Math.min(1, t));
}

// Real-world reference points: Hiroshima ~0.015 MT, Tunguska (1908) ~10-15 MT,
// Tsar Bomba (largest nuclear test) ~50 MT, Chicxulub impactor (dinosaur
// extinction) ~1e8 MT.
const TIERS = [
  { max: 1e-3, label: "a faint flash \u2014 barely a scratch" },
  { max: 1, label: "Hiroshima-scale" },
  { max: 60, label: "Tunguska-to-Tsar-Bomba-scale" },
  { max: 1e4, label: "regional devastation" },
  { max: 1e6, label: "continent-scale catastrophe" },
  { max: 1e8, label: "approaching Chicxulub scale" },
  { max: 1e10, label: "Chicxulub-class \u2014 the dinosaur-extinction impact" },
  { max: 1e13, label: "crust-shattering, world-sterilizing" },
  { max: Infinity, label: "stellar-scale \u2014 enough to visibly disturb a star" },
];

export function impactLabel(megatons) {
  const tier = TIERS.find((t) => megatons < t.max) || TIERS[TIERS.length - 1];
  return tier.label;
}

const megatonFormatter = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });

export function formatMegatons(megatons) {
  if (megatons < 0.001) return "<0.001 megatons";
  return `${megatonFormatter.format(megatons)} megatons`;
}
