import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { COLOR } from "../theme.js";
import { SUBCLASS_KEYS, subclassOf, dwarfSubclassOf } from "../data/classes.js";
import { SL9_SITES } from "../data/sl9sites.js";
import { jupiterSurfaceDirScene } from "../lib/jupiterFrame.js";
import { PLANETS, SUN, MOONS, DWARF_PLANETS, COMETS, ASTEROIDS, J2000_MS, GM_SUN, sceneR, sceneRInverse, setSceneScaleMode, getSceneScaleMode, SUN_RADIUS_AU, kmToAU, orbitalRotationMatrix, orbitalPosition, orbitalVelocity, impactEnergyMegatons, realSizeR, realSizeMoonR, REAL_SIZE_SCALE, KUIPER_INNER_AU, KUIPER_OUTER_AU, OORT_INNER_AU, OORT_OUTER_AU, isMajorMoon, poleOf, spinAxisOf, updatePolesForDate } from "../data/planets.js";
import { makePlanetTexture, makeSunTexture, makeGlowTexture, makeStarTexture } from "./textures.js";
import { impactIntensity } from "../lib/impactScale.js";

// Comets and asteroids share one small-body path (orbit, mesh, label, picking, real-gravity body).
const SMALL_BODIES = [...COMETS, ...ASTEROIDS];

// Mesh geometry for an asteroid from its published shape: one triaxial ellipsoid or two lobes (axes in km).
// Long axis along local x, shortest axis along local y (the spin axis of a principal-axis rotator), middle
// axis along z. Scaled so the volume-equivalent radius equals p.r (the same visual radius the sphere used),
// which keeps the Real Size / Enlarged scaling (it assumes that radius) correct. Normals are exact for an ellipsoid.
function makeSmallBodyGeometry(p) {
  const lobes = p.shape && p.shape.lobes ? p.shape.lobes : [{ axes: (p.shape && p.shape.axes) || [2, 2, 2], offsetKm: [0, 0, 0] }];
  const pos = [], nor = [], uv = [], idx = [];
  let vol = 0, base = 0;
  lobes.forEach((l) => {
    const g = new THREE.SphereGeometry(1, 40, 28);
    const A = l.axes[0] / 2, Bz = l.axes[1] / 2, Cy = l.axes[2] / 2;
    const o = l.offsetKm || [0, 0, 0];
    const pa = g.attributes.position.array, ua = g.attributes.uv.array, ia = g.index.array;
    // Optional neck (p.waist, 0..1, single-lobe bodies only: Eros, Ida): the cross-section is narrowed by
    // s(x) = 1 - waist*exp(-(x/(0.3A))^2) around the middle of the long axis. This is a visual estimate, not a shape model.
    const wst = lobes.length === 1 && p.waist ? p.waist : 0, sig = 0.3 * A;
    for (let i = 0; i < pa.length; i += 3) {
      const ux = pa[i], uy = pa[i + 1], uz = pa[i + 2]; // unit-sphere point
      if (wst) {
        const xk = ux * A, g = Math.exp(-(xk / sig) * (xk / sig)), sN = 1 - wst * g, sp = wst * g * 2 * xk / (sig * sig);
        pos.push(xk + o[0], uy * Cy * sN + o[1], uz * Bz * sN + o[2]);
        // gradient of F = (x/A)^2 + (y/(Cy s))^2 + (z/(Bz s))^2 on the surface
        const fx = 2 * xk / (A * A) - 2 * (sp / sN) * (1 - ux * ux), fy = 2 * uy / (Cy * sN), fz = 2 * uz / (Bz * sN), fl = Math.hypot(fx, fy, fz) || 1;
        nor.push(fx / fl, fy / fl, fz / fl);
        continue;
      }
      pos.push(ux * A + o[0], uy * Cy + o[1], uz * Bz + o[2]);
      const nx = ux / A, ny = uy / Cy, nz = uz / Bz, nl = Math.hypot(nx, ny, nz) || 1; // ellipsoid normal ~ (x/a^2, ...) with x = a*u
      nor.push(nx / nl, ny / nl, nz / nl);
    }
    for (let i = 0; i < ua.length; i++) uv.push(ua[i]);
    for (let i = 0; i < ia.length; i++) idx.push(ia[i] + base);
    base += pa.length / 3;
    if (wst) { // numeric volume of the pinched solid
      const N = 200; let v = 0;
      for (let n = 0; n < N; n++) { const xk = -A + ((n + 0.5) * 2 * A) / N, sN = 1 - wst * Math.exp(-(xk / sig) * (xk / sig)); v += Math.PI * Cy * Bz * (1 - (xk / A) * (xk / A)) * sN * sN * (2 * A / N); }
      vol += v;
    } else vol += (4 / 3) * Math.PI * A * Bz * Cy;
  });
  const k = p.r / Math.cbrt((3 * vol) / (4 * Math.PI));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos.map((v) => v * k), 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  return geo;
}

// Sandbox "inject a custom body" presets — deliberately reuse the same scale
// conventions as real bodies elsewhere in this file (r = hand-picked visual
// mesh radius, radiusAU = real physical radius for collision detection,
// massSolar = real mass fraction of the Sun). Each tier's radiusAU/massSolar
// matches a real reference object exactly (Ceres, the Moon, Earth, Jupiter,
// the Sun itself) so injected bodies have a genuinely real effect on the
// N-body sim rather than an arbitrary made-up size — spanning the full
// range from a 2 km asteroid up to a full 696,000 km / 1 solar-mass star.
// `r` climbs the same way (and tops out at 2.6, matching the real sunMesh
// radius below) so the visual size scales with the physical one.
const SANDBOX_PRESETS_ANCHORS = [
  {
    key: "asteroid",
    label: "Asteroid", r: 0.08, radiusAU: kmToAU(2), massSolar: 2e-13,
    color: 0x8a7864, emissive: 0x241c14, emissiveIntensity: 0.35,
  },
  {
    key: "comet",
    label: "Comet", r: 0.14, radiusAU: kmToAU(30), massSolar: 5e-12,
    color: 0xbfe0e8, emissive: 0x16262b, emissiveIntensity: 0.35,
  },
  {
    key: "dwarf",
    // Matches Ceres' actual mass/radius from DWARF_PLANETS — a real object,
    // not an arbitrary "large" bucket.
    label: "Dwarf Planet", r: 0.22, radiusAU: kmToAU(470), massSolar: 4.75e-10,
    color: 0xb8a98f, emissive: 0x2a2519, emissiveIntensity: 0.35,
  },
  {
    key: "moon",
    label: "Moon", r: 0.32, radiusAU: kmToAU(1737), massSolar: 3.69e-8,
    color: 0xaaaaaa, emissive: 0x232323, emissiveIntensity: 0.35,
  },
  {
    key: "planet",
    // Matches Earth's actual mass/radius from PLANETS.
    label: "Planet", r: 0.55, radiusAU: kmToAU(6371), massSolar: 3.0035e-6,
    color: 0x3c7dbf, emissive: 0x0d2036, emissiveIntensity: 0.4,
  },
  {
    key: "giant",
    // Matches Jupiter's actual mass/radius from PLANETS.
    label: "Gas Giant", r: 1.55, radiusAU: kmToAU(69911), massSolar: 9.5459e-4,
    color: 0xc9a16b, emissive: 0x3a2a14, emissiveIntensity: 0.45,
  },
  {
    key: "star",
    // A full solar mass at the Sun's actual radius — genuinely injecting a
    // second star into the system. This will meaningfully disrupt the real
    // N-body sim rather than being a token "biggest" option.
    label: "Star", r: 2.6, radiusAU: SUN_RADIUS_AU, massSolar: 1.0,
    color: 0xffce7a, emissive: 0xffb347, emissiveIntensity: 1.1,
  },
];

// Interpolate color smoothly between two hex colors
function lerpColor(colorA, colorB, t) {
  const aR = (colorA >> 16) & 255;
  const aG = (colorA >> 8) & 255;
  const aB = colorA & 255;
  const bR = (colorB >> 16) & 255;
  const bG = (colorB >> 8) & 255;
  const bB = colorB & 255;
  const r = Math.round(aR + (bR - aR) * t);
  const g = Math.round(aG + (bG - aG) * t);
  const b = Math.round(aB + (bB - aB) * t);
  return (r << 16) | (g << 8) | b;
}

// Get interpolated body preset for continuous sizeIndex (0-6 across all presets)
function getSandboxPreset(sizeIndex) {
  // Clamp to valid range
  const t = Math.max(0, Math.min(1, sizeIndex));
  
  // Map normalized [0-1] range to preset indices
  const posInRange = t * (SANDBOX_PRESETS_ANCHORS.length - 1);
  const lowerIdx = Math.floor(posInRange);
  const upperIdx = Math.ceil(posInRange);
  const localT = posInRange - lowerIdx;
  
  const lower = SANDBOX_PRESETS_ANCHORS[lowerIdx];
  const upper = SANDBOX_PRESETS_ANCHORS[upperIdx];
  
  // If we're exactly on a preset, return it directly
  if (localT === 0) return lower;
  if (lowerIdx === upperIdx) return lower;
  
  // Interpolate between lower and upper presets
  const interpolated = {
    label: lower.label, // Keep lower label for now, or generate intermediate
    r: lower.r + (upper.r - lower.r) * localT,
    radiusAU: lower.radiusAU + (upper.radiusAU - lower.radiusAU) * localT,
    massSolar: Math.exp(Math.log(lower.massSolar) + (Math.log(upper.massSolar) - Math.log(lower.massSolar)) * localT),
    color: lerpColor(lower.color, upper.color, localT),
    emissive: lerpColor(lower.emissive, upper.emissive, localT),
    emissiveIntensity: lower.emissiveIntensity + (upper.emissiveIntensity - lower.emissiveIntensity) * localT,
  };
  
  return interpolated;
}

const SANDBOX_PRESETS = SANDBOX_PRESETS_ANCHORS.reduce((acc, preset) => {
  acc[preset.key] = preset;
  return acc;
}, {});

const classKeyOf = (c) => SUBCLASS_KEYS.map((k) => (c?.[k] === false ? 0 : 1)).join("");

export default function ThreeScene({
  paused, speed, showLabels, selectedKey, resetTick, onSelect, onEnterSystem, onEnterBelt, initialDateMs, jumpToMs, jumpTick, onDateChange,
  realGravity, gravityStrength, physicsResetTick, onCollision,
  sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire, reverseTime, realSize,
  showMoons, majorMoonsOnly, systemScale, showStars = true,
  classes, differentiate = false, classColors,
}) {
  const mountRef = useRef(null);
  const labelsRef = useRef(null);
  const zoomSliderRef = useRef(null);
  const stateRef = useRef({
    paused, speed, showLabels, selectedKey, onSelect, onEnterSystem, onEnterBelt, onDateChange, realGravity, gravityStrength, onCollision,
    sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire, reverseTime, realSize,
    showMoons, majorMoonsOnly, systemScale, showStars,
    classes, differentiate, classColors,
  });
  const classChangeRef = useRef(null);
  const prevClassKey = useRef(`${classKeyOf(classes)}${differentiate}`);
  const isFirstReset = useRef(true);
  const isFirstJump = useRef(true);
  const isFirstPhysicsReset = useRef(true);
  const prevRealGravity = useRef(realGravity);
  const prevSystemScale = useRef(systemScale);
  const prevRealSize = useRef(realSize);

  // signal into the animation-loop closure below, telling it to reset all planet
  // visuals (undo any prior merges) and re-seed the N-body state from the
  // analytic (idealized) solution at the current date
  const reseedGravitySignalRef = useRef(null);
  // signal for entering/leaving Real Gravity mode specifically — always resets
  // visuals (so idealized mode never shows a stale "absorbed" planet as missing),
  // and additionally re-seeds physics only when switching INTO gravity mode
  const gravityModeChangeRef = useRef(null);
  // signal for the System Scale toggle (true-to-scale orbital distances vs.
  // the default visibility-compressed curve) — needs to touch camera.far and
  // controls.maxR (both calibrated to the compressed curve's range), which
  // only exist inside the scene-setup effect below, so this is set there too.
  const systemScaleChangeRef = useRef(null);
  // signal for the Real Size toggle — moon MESH positions already read
  // moonDisplayDist() every frame in updateMoons() and so always track Real
  // Size correctly, but each moon's orbit RING is a static line loop built
  // once at scene setup; it needs an explicit nudge to recompute its own
  // geometry whenever Real Size flips, same reasoning as systemScaleChangeRef
  // above for the planet/dwarf/comet rings on the System Scale toggle.
  const realSizeChangeRef = useRef(null);

  // keep latest prop values available inside the persistent animation loop
  useEffect(() => {
    stateRef.current.paused = paused;
    stateRef.current.speed = speed;
    stateRef.current.showLabels = showLabels;
    stateRef.current.selectedKey = selectedKey;
    stateRef.current.onSelect = onSelect;
    stateRef.current.onEnterSystem = onEnterSystem;
    stateRef.current.onDateChange = onDateChange;
    stateRef.current.realGravity = realGravity;
    stateRef.current.gravityStrength = gravityStrength;
    stateRef.current.onCollision = onCollision;
    stateRef.current.sandboxMode = sandboxMode;
    stateRef.current.sandboxSpeedAU = sandboxSpeedAU;
    stateRef.current.sandboxSize = sandboxSize;
    stateRef.current.onSandboxFire = onSandboxFire;
    stateRef.current.reverseTime = reverseTime;
    stateRef.current.realSize = realSize;
    stateRef.current.showMoons = showMoons;
    stateRef.current.showStars = showStars;
    if (stateRef.current.applyStars) stateRef.current.applyStars();
    stateRef.current.majorMoonsOnly = majorMoonsOnly;
    stateRef.current.systemScale = systemScale;
    stateRef.current.classes = classes;
    stateRef.current.differentiate = differentiate; stateRef.current.classColors = classColors;
    const classKeyNow = `${classKeyOf(classes)}${differentiate}`;
    if (classKeyNow !== prevClassKey.current && classChangeRef.current) classChangeRef.current();
    prevClassKey.current = classKeyNow;
    if (realGravity !== prevRealGravity.current && gravityModeChangeRef.current) {
      gravityModeChangeRef.current(realGravity);
    }
    prevRealGravity.current = realGravity;
    if (systemScale !== prevSystemScale.current && systemScaleChangeRef.current) {
      systemScaleChangeRef.current(systemScale);
    }
    prevSystemScale.current = systemScale;
    if (realSize !== prevRealSize.current && realSizeChangeRef.current) {
      realSizeChangeRef.current();
    }
    prevRealSize.current = realSize;
  }, [paused, speed, showLabels, selectedKey, onSelect, onEnterSystem, onDateChange, realGravity, gravityStrength, onCollision,
    sandboxMode, sandboxSpeedAU, sandboxSize, onSandboxFire, reverseTime, realSize, showMoons, majorMoonsOnly, systemScale, showStars, classes, differentiate]);

  // camera reset trigger
  const resetSignalRef = useRef(null);
  useEffect(() => {
    if (isFirstReset.current) { isFirstReset.current = false; return; }
    if (resetSignalRef.current) resetSignalRef.current();
  }, [resetTick]);

  // "jump to date" trigger — teleports the simulated clock, camera keeps orbiting normally
  const jumpSignalRef = useRef(null);
  useEffect(() => {
    if (isFirstJump.current) { isFirstJump.current = false; return; }
    if (jumpSignalRef.current) jumpSignalRef.current(jumpToMs);
  }, [jumpTick]);

  // "restart simulation" trigger — re-seeds N-body state at the current date without changing it
  useEffect(() => {
    if (isFirstPhysicsReset.current) { isFirstPhysicsReset.current = false; return; }
    if (reseedGravitySignalRef.current) reseedGravitySignalRef.current();
  }, [physicsResetTick]);

  useEffect(() => {
    const mount = mountRef.current;
    const labelsContainer = labelsRef.current;
    let width = mount.clientWidth, height = mount.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, width / height, 1e-6, 8000); // near lowered from 0.1: true-size bodies are tiny (Earth 0.0026 units); safe with the log depth buffer
    // logarithmicDepthBuffer: True Distances mode pushes the camera's far
    // plane out to 64,000 scene units while near stays at 0.1 — a depth
    // range ratio of 640,000:1. A standard depth buffer can't resolve that
    // range with enough precision at the far end, which is exactly what
    // shows up as orbit rings flickering/partially disappearing (z-fighting
    // against themselves and nearby geometry) and a focused body appearing
    // to sit slightly off its own orbit ring once zoomed in enough to
    // notice a sub-pixel depth error. The log depth buffer trades a little
    // GPU cost for precision that scales with distance instead of being
    // spread evenly (and uselessly) across the whole near-far range.
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, logarithmicDepthBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";

    // ---- collision screen-flash overlay ----
    // A plain DOM div rather than a post-process pass: cheap, and guaranteed
    // visible regardless of where the camera happens to be looking, which is
    // the whole point — a body vanishing into the Sun on the far side of the
    // scene from the camera would otherwise be easy to miss entirely.
    const flashOverlay = document.createElement("div");
    flashOverlay.style.cssText =
      "position:absolute;inset:0;background:#fff8e8;opacity:0;pointer-events:none;mix-blend-mode:screen;";
    mount.appendChild(flashOverlay);
    function triggerScreenFlash(intensity, isSunImpact) {
      const peak = Math.min(0.8, 0.08 + intensity * 0.55 + (isSunImpact ? 0.14 : 0));
      const durMs = 240 + intensity * 320;
      flashOverlay.style.transition = "none";
      flashOverlay.style.opacity = String(peak);
      // eslint-disable-next-line no-unused-expressions
      flashOverlay.offsetWidth; // force reflow so the transition below actually animates
      flashOverlay.style.transition = `opacity ${durMs}ms ease-out`;
      flashOverlay.style.opacity = "0";
    }

    // ---- camera shake ----
    // Small random per-frame jitter, decayed each frame in animate(); amount
    // is set (never accumulated past its current peak) by triggerShake below.
    let shakeIntensity = 0;
    function triggerShake(amount) {
      shakeIntensity = Math.max(shakeIntensity, amount);
    }

    // ---- lighting ----
    scene.add(new THREE.AmbientLight(0x2a3550, 0.55));
    const sunLight = new THREE.PointLight(0xffdcae, 3.4, 0, 0);
    scene.add(sunLight);

    // ---- starfield backdrop (two layers: fine dust + a sparser layer of brighter stars for depth) ----
    const starTex = makeStarTexture();
    // Each layer is built as a thin UNIT shell (radius 1.0-1.1, thickness varies
    // per layer) and then scaled by STARFIELD_R0 (see setStarfieldRadius) so the
    // whole backdrop sits just beyond the farthest possible camera distance in
    // the current mode. size is in PIXELS (sizeAttenuation off): at millions of
    // scene units a world-sized dot would be sub-pixel and vanish.
    const starLayers = [];
    function makeStarLayer(count, shellMin, shellMax, sizePx, opacity) {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = shellMin + Math.random() * (shellMax - shellMin);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size: sizePx, map: starTex, transparent: true, depthWrite: false,
        sizeAttenuation: false, opacity, color: 0xffffff,
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false; // camera is inside the shell; never cull
      starLayers.push(pts);
      return pts;
    }
    stateRef.current.applyStars = () => {
      const on = stateRef.current.showStars !== false;
      starLayers.forEach((l) => { l.visible = on; });
    };
    stateRef.current.applyStars();
    function setStarfieldRadius(r0) {
      starLayers.forEach((l) => l.scale.setScalar(r0));
    }
    // The three layers now sit just BEYOND the farthest camera distance of the
    // current mode (compressed 2,240 / true 6,200,000), instead of a fixed
    // 150-650 shell that overlapped the Oort Cloud. Everything between the Sun
    // and the sky is then empty void apart from real bodies, and the Oort
    // rocks are the only thing "around" their label. Radii: compressed 2,400
    // (shell to 2,640), true 6,400,000 (shell to 7,040,000) — see
    // systemScaleChangeRef, which re-scales them on a mode toggle.
    const STARFIELD_R0_COMPRESSED = 2400, STARFIELD_R0_TRUE = 6400000;
    scene.add(makeStarLayer(4200, 1.0, 1.04, 1.3, 0.75)); // fine dust
    scene.add(makeStarLayer(260, 1.0, 1.1, 2.8, 0.95)); // sparse bright stars
    scene.add(makeStarLayer(500, 1.04, 1.1, 1.8, 0.6)); // outer starfield layer
    setStarfieldRadius(STARFIELD_R0_COMPRESSED);

    // ---- Oort Cloud shell ----
    // A sparse, faint particle shell standing in for the (theorized, never
    // directly observed) icy debris field marking the edge of the Sun's
    // gravitational influence.
    //
    // Compressed mode keeps the old visual-only placement: proportionally
    // beyond wherever the Kuiper Belt's outer edge currently sits, rather
    // than its real 2,000-100,000 AU span, which even compressed would be
    // an ~600-6,000 scene-unit range dwarfing everything else compressed
    // mode is trying to keep comfortably on screen together. That's an
    // intentional simplification for a mode whose whole point is "squeeze
    // it all into one comfortable view," not a bug.
    //
    // True Distances mode now places it at the REAL OORT_INNER_AU/
    // OORT_OUTER_AU (2,000-100,000 AU -> 120,000-6,000,000 scene units at
    // this mode's linear 60-units/AU curve) — it used to get the same fake
    // proportional placement as compressed mode even here, which is what
    // let it end up rendered *inside* Sedna's and Leleʻākūhonua's own
    // (accurately placed) orbits: every other body in this mode is honest
    // about its real distance, so the Oort Cloud should be too. This only
    // works without reintroducing float32 jitter because the shell is
    // rendered camera-relative (see makeOortCloud/updateOortCloudPositions
    // below) instead of at its raw absolute position.
    //
    // Each particle's raw log-position `t` (0=inner edge, 1=outer edge) is
    // kept in oortRawData so the shell can be re-placed relative to
    // whichever bounds currently apply, on a mode toggle, without
    // re-randomizing it (which would look like a totally different cloud
    // rather than the same one moving/resizing).
    const OORT_INNER_MULT = 1.7, OORT_OUTER_MULT = 3.6;
    const oortRawData = new Array(5000);
    function oortShellBounds() {
      if (getSceneScaleMode() === "true") {
        return { innerR: sceneR(OORT_INNER_AU), outerR: sceneR(OORT_OUTER_AU) };
      }
      const kuiperOuterR = sceneR(KUIPER_OUTER_AU);
      return { innerR: kuiperOuterR * OORT_INNER_MULT, outerR: kuiperOuterR * OORT_OUTER_MULT };
    }
    // Reference shell radius captured right now, under whichever sceneR()
    // mode is active at scene construction (always "compressed" — System
    // Scale defaults off, and even when it's on at mount, that's applied a
    // moment later via systemScaleChangeRef, below). size: 1.4 on the
    // PointsMaterial below was tuned by eye for THIS shell size. System
    // Scale's true mode pushes the shell's actual radius out by roughly an
    // order of magnitude (sceneR's exponent goes from 0.306 to 1), but
    // THREE.PointsMaterial's sizeAttenuation only accounts for the CAMERA's
    // distance shrinking a point, not for the shell itself having grown —
    // with a fixed size, each point's apparent footprint at the much larger
    // true-scale viewing distance was well under a pixel, which is the "Oort
    // Cloud is there (repositionOortCloud() correctly moves it) but
    // effectively invisible" bug. Fixed by scaling material.size by how much
    // bigger the CURRENT shell is than this reference one, in
    // repositionOortCloud() below, every time the shell is repositioned.
    const BASE_OORT_OUTER_R = oortShellBounds().outerR;
    // Matches THREE.PointsMaterial's own sizeAttenuation formula (size *
    // (viewportHeight / (2*tan(fov/2))) / distanceFromCamera) — used below so
    // the custom shader's unclamped size exactly reproduces the stock
    // behavior up to the point where the clamp in makeOortCloud kicks in.
    function pointMultiplier() {
      return mount.clientHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    }
    // True-mode positions now reach up to ~6,000,000 scene units (see
    // oortShellBounds above). A GPU vertex attribute is always 32-bit float,
    // which at that magnitude only has ~0.5-1 unit of precision — enough to
    // visibly jitter a point that's actually close enough to the camera to
    // be resolved on screen. The fix (standard "floating origin" / camera-
    // relative rendering): keep each point's TRUE position in this
    // ordinary JS array (double precision, no magnitude limit), and every
    // frame upload (true position - camera position) instead — a small
    // number whenever the camera is actually near enough to a point for its
    // precision to matter, regardless of how far that point's absolute
    // position is from the Sun. See updateOortCloudPositions and the
    // onBeforeRender/onAfterRender pair below for the other half of this
    // (the GPU-side matrix also can't carry the camera's large absolute
    // position, or the same precision loss just reappears there instead).
    const oortAbsolutePositions = new Float64Array(5000 * 3);
    function computeOortAbsolutePositions() {
      const { innerR, outerR } = oortShellBounds();
      for (let i = 0; i < oortRawData.length; i++) {
        const { t, theta, phi } = oortRawData[i];
        const r = innerR * Math.pow(outerR / innerR, t);
        oortAbsolutePositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        oortAbsolutePositions[i * 3 + 1] = r * Math.cos(phi);
        oortAbsolutePositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
    }
    function makeOortCloud(count) {
      const positions = new Float32Array(count * 3); // filled per-frame, camera-relative — see above
      for (let i = 0; i < count; i++) {
        const t = Math.random();
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        oortRawData[i] = { t, theta, phi };
      }
      computeOortAbsolutePositions();
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      geo.attributes.position.setUsage(THREE.DynamicDrawUsage); // rewritten every frame, not just on toggle
      // A plain PointsMaterial's sizeAttenuation grows a point's on-screen
      // size without any upper bound as the camera happens to pass close to
      // it. That's fine for a single star, but these 5000 points are spread
      // across a wide shell (5,100-10,800 scene units in True Distances
      // mode) — wide enough that just framing the outer planets can put the
      // camera only a few hundred units from some of the NEAREST shell
      // points, even though the shell as a whole is still far beyond
      // Neptune. Those nearby points then balloon into a screen-filling haze
      // around whatever's in view (reported: looked like the Oort Cloud
      // sitting on top of Jupiter/Saturn). A custom shader keeps the normal
      // grow-with-proximity behavior but clamps it to uMaxPx pixels, so a
      // close point reads as a small bright dot instead of a blob.
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          map: { value: starTex },
          color: { value: new THREE.Color(0xaebbd6) },
          opacity: { value: 0.3 },
          uBaseSize: { value: 1.4 },
          uSizeScale: { value: 1 },
          uPointMultiplier: { value: pointMultiplier() },
          uMaxPx: { value: 6 },
          uMinPx: { value: 1.8 },
        },
        vertexShader: `
          uniform float uBaseSize;
          uniform float uSizeScale;
          uniform float uPointMultiplier;
          uniform float uMaxPx;
          uniform float uMinPx;
          #include <common>
          #include <logdepthbuf_pars_vertex>
          void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            float dist = max(-mvPosition.z, 0.0001);
            float px = uBaseSize * uSizeScale * uPointMultiplier / dist;
            // uMinPx: at true scale the shell is millions of units across, so
            // the physically-sized point works out to a fraction of a pixel and
            // vanishes entirely. A floor keeps every rock drawn as a faint dot.
            gl_PointSize = clamp(px, uMinPx, uMaxPx);
            gl_Position = projectionMatrix * mvPosition;
            #include <logdepthbuf_vertex>
          }
        `,
        fragmentShader: `
          uniform sampler2D map;
          uniform vec3 color;
          uniform float opacity;
          #include <logdepthbuf_pars_fragment>
          void main() {
            #include <logdepthbuf_fragment>
            vec4 tex = texture2D(map, gl_PointCoord);
            gl_FragColor = vec4(color, opacity) * tex;
          }
        `,
        transparent: true,
        depthWrite: false,
      });
      return new THREE.Points(geo, mat);
    }
    const oortCloudPoints = makeOortCloud(5000);
    // Called on a mode toggle (True Distances / Compressed), NOT every
    // frame — this only needs to recompute each point's TRUE absolute
    // position, which changes when the shell's bounds change, not when the
    // camera moves. updateOortCloudPositions (below) is the per-frame half.
    function repositionOortCloud() {
      computeOortAbsolutePositions();
      const { outerR } = oortShellBounds();
      // Nudges the UNCLAMPED size up a bit in True Distances mode so points
      // that end up far from the camera (the common case — most of the
      // shell, at any reasonable zoom) aren't vanishingly small. uMaxPx in
      // makeOortCloud above is what actually prevents blow-up for the
      // uncommon case where the camera ends up close to a handful of points.
      const sizeScale = Math.max(1, Math.min(30, outerR / BASE_OORT_OUTER_R));
      oortCloudPoints.material.uniforms.uSizeScale.value = sizeScale;
      // True scale: the cloud is far too distant for physical point size to
      // register (~0.05 px), so floor it at ~1.8 px. Compressed keeps the old look.
      oortCloudPoints.material.uniforms.uMinPx.value = 1.8; // floor in BOTH modes: compressed mode had none, so rocks farther than ~780 units shrank under 1.8 px and, at opacity 0.3, vanished
    }
    // Per-frame half of the floating-origin scheme: re-express every point
    // as (true position - camera position) in ordinary JS numbers (double
    // precision, computed fresh each time, so no accumulated error) and
    // only THEN write the result into the Float32Array the GPU reads. Since
    // the camera is usually not sitting right next to a far-out point, most
    // of these stay large-ish too — the precision win only materializes
    // when the camera actually is close to a given point, which is exactly
    // when it would otherwise be resolved on screen (and so is exactly when
    // precision would otherwise matter).
    function updateOortCloudPositions() {
      const rel = oortCloudPoints.geometry.attributes.position.array;
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      for (let i = 0; i < oortRawData.length; i++) {
        rel[i * 3] = oortAbsolutePositions[i * 3] - cx;
        rel[i * 3 + 1] = oortAbsolutePositions[i * 3 + 1] - cy;
        rel[i * 3 + 2] = oortAbsolutePositions[i * 3 + 2] - cz;
      }
      oortCloudPoints.geometry.attributes.position.needsUpdate = true;
    }
    // oortCloudPoints itself stays at the identity transform forever (never
    // call .position.set on it) — its vertex positions above are already
    // camera-relative, so the usual modelViewMatrix = viewMatrix * identity
    // would still carry the camera's large absolute position through
    // camera.matrixWorldInverse's translation column, reintroducing the
    // exact float32 precision loss this whole scheme exists to avoid (that
    // column gets cast to float32 the moment the matrix is uploaded as a
    // shader uniform, same as any other large number would be). Since the
    // subtraction above has already been done once, correctly, on the CPU,
    // the GPU only needs the camera's ROTATION for this one draw call — so
    // these hooks zero out just the translation column of the camera's
    // (shared, otherwise-untouched) view matrix for the duration of this
    // object's own draw call, then restore it immediately after, exactly
    // the way a skybox/starfield is conventionally rendered "infinitely far
    // away," except here the points still move correctly as the camera
    // actually approaches them (via updateOortCloudPositions above), since
    // only the matrix's translation is suppressed, not the per-vertex delta.
    const oortMatrixTranslation = new THREE.Vector3();
    oortCloudPoints.onBeforeRender = function (renderer, sceneArg, cam) {
      const e = cam.matrixWorldInverse.elements;
      oortMatrixTranslation.set(e[12], e[13], e[14]);
      e[12] = 0; e[13] = 0; e[14] = 0;
    };
    oortCloudPoints.onAfterRender = function (renderer, sceneArg, cam) {
      const e = cam.matrixWorldInverse.elements;
      e[12] = oortMatrixTranslation.x; e[13] = oortMatrixTranslation.y; e[14] = oortMatrixTranslation.z;
    };
    // Same stale-bounding-sphere issue as makeOrbitRing's ring.frustumCulled
    // fix elsewhere in this file, but worse here: geometry.boundingSphere is
    // computed lazily from whatever the position buffer holds the FIRST time
    // the renderer frustum-checks this object, then never recomputed — except
    // this buffer is now rewritten every single frame (updateOortCloudPositions
    // above), so that cached sphere goes stale on the very next frame the
    // camera moves, not just on a mode toggle. Recomputing it every frame
    // would work but is pure waste for 5000 points that should simply never
    // be culled (they're meant to still show, faintly, near the edge of view
    // at any zoom) — same call as the rings: just never cull it.
    oortCloudPoints.frustumCulled = false;
    scene.add(oortCloudPoints);

    // Label anchor for the shell — not a real body, just a fixed point roughly
    // at the shell's (log-scale) midpoint so the "Oort Cloud" label lands
    // somewhere inside it rather than at one edge. Only shown once the camera
    // is zoomed out far enough that it's meaningfully in view (see the label
    // block in animate() below) — otherwise it'd sit oddly near the horizon
    // even while looking at Earth up close.
    const oortMarker = new THREE.Object3D();
    const OORT_MARKER_THETA = 0.6, OORT_MARKER_PHI = 1.15;
    function repositionOortMarker() {
      const { innerR, outerR } = oortShellBounds();
      const r = Math.sqrt(innerR * outerR);
      oortMarker.position.set(
        r * Math.sin(OORT_MARKER_PHI) * Math.cos(OORT_MARKER_THETA),
        r * Math.cos(OORT_MARKER_PHI),
        r * Math.sin(OORT_MARKER_PHI) * Math.sin(OORT_MARKER_THETA)
      );
    }
    repositionOortMarker();
    scene.add(oortMarker);

    // ---- Kuiper Belt disk ----
    // Unlike the Oort Cloud (a full spherical shell far out), the real Kuiper
    // Belt is a comparatively thin disk close to the ecliptic plane, roughly
    // 30–50 AU out (see KUIPER_INNER_AU/KUIPER_OUTER_AU in data/planets.js).
    // Sampled linearly in AU (a 1.7x range, unlike the Oort Cloud's 50x) with
    // a shallow vertical scatter to read as a flattened disk rather than a
    // sphere. Pluto/Eris/Makemake/Haumea are real, named, clickable bodies
    // rendered separately via DWARF_PLANETS below — this is just the loose
    // scattering of countless smaller, unnamed KBOs around them. Raw per-
    // particle (auR, theta, heightScatter) is kept the same way as the Oort
    // Cloud above, for the same reason.
    const kuiperRawData = new Array(3600);
    function makeKuiperBelt(count) {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const auR = KUIPER_INNER_AU + Math.random() * (KUIPER_OUTER_AU - KUIPER_INNER_AU);
        const theta = Math.random() * Math.PI * 2;
        // Sum-of-uniforms instead of a single Math.random() approximates a
        // Gaussian-ish falloff, so most points cluster near the ecliptic
        // plane with a scattered "hot" population tapering off above/below —
        // closer to how the real belt looks than a hard-edged flat disk.
        const heightScatter = ((Math.random() + Math.random() + Math.random()) / 3 - 0.5) * 2;
        kuiperRawData[i] = { auR, theta, heightScatter };
        const r = sceneR(auR);
        positions[i * 3] = r * Math.cos(theta);
        positions[i * 3 + 1] = heightScatter * r * 0.12;
        positions[i * 3 + 2] = r * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        size: 1.1, map: starTex, transparent: true, depthWrite: false,
        sizeAttenuation: true, opacity: 0.5, color: 0xcfd9c2,
      });
      return new THREE.Points(geo, mat);
    }
    const kuiperBeltPoints = makeKuiperBelt(3600);
    function repositionKuiperBelt() {
      const positions = kuiperBeltPoints.geometry.attributes.position.array;
      for (let i = 0; i < kuiperRawData.length; i++) {
        const { auR, theta, heightScatter } = kuiperRawData[i];
        const r = sceneR(auR);
        positions[i * 3] = r * Math.cos(theta);
        positions[i * 3 + 1] = heightScatter * r * 0.12;
        positions[i * 3 + 2] = r * Math.sin(theta);
      }
      kuiperBeltPoints.geometry.attributes.position.needsUpdate = true;
    }
    scene.add(kuiperBeltPoints);

    // Label anchor for the belt, same idea as oortMarker above — a fixed point
    // near the belt's midpoint (~40 AU), offset from the ecliptic plane's
    // planet orbits so the label doesn't sit exactly on top of Pluto's path.
    const kuiperMarker = new THREE.Object3D();
    const KUIPER_MARKER_THETA = 2.1;
    function repositionKuiperMarker() {
      const auR = (KUIPER_INNER_AU + KUIPER_OUTER_AU) / 2;
      const r = sceneR(auR);
      kuiperMarker.position.set(r * Math.cos(KUIPER_MARKER_THETA), r * 0.1, r * Math.sin(KUIPER_MARKER_THETA));
    }
    repositionKuiperMarker();
    scene.add(kuiperMarker);

    // ---- sun ----
    const SUN_BASE_R = 2.6; // exaggerated-mode radius; Real Size mode targets realSizeR(SUN_RADIUS_AU) instead
    const SUN_GLOW_BASE_SCALE = 15; // kept proportional to the Sun's own radius as it resizes (see applyBodyScale below)
    const sunGeo = new THREE.SphereGeometry(SUN_BASE_R, 48, 48);
    const sunMat = new THREE.MeshBasicMaterial({ map: makeSunTexture() });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.userData.key = "sun";
    sunMesh.userData.kind = "sun";
    scene.add(sunMesh);

    const glowMat = new THREE.SpriteMaterial({
      map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(SUN_GLOW_BASE_SCALE, SUN_GLOW_BASE_SCALE, 1);
    scene.add(glowSprite);

    // ---- orbit guide rings + planets ----
    const orbitGroup = new THREE.Group();
    const planetGroup = new THREE.Group();
    scene.add(orbitGroup, planetGroup);

    // `Q`: an orbitalRotationMatrix (inclination/node/argPeri baked in) for bodies
    // orbiting the Sun — the ring is drawn in true AU and compressed per-point,
    // matching exactly how the body itself is placed (see sceneR below). Moons
    // orbit their *planet*, stay flat (no Q, no compression) — pass Q=null.
    // compress=true rings (planets/dwarf planets/comets) are only correct for
    // whichever sceneR() mode was active when the points were computed — they
    // don't update on their own. repositionOrbitRings() below recomputes every
    // one of them after a System Scale toggle; compress=false rings (moons,
    // already in planet-relative units untouched by that toggle) are correctly
    // left alone by THAT function. They have their own separate update need
    // though: Real Size mode re-scales moon distances via moonDisplayDist()
    // (see that function's comment), which moon MESHES already follow every
    // frame but a ring's static geometry does not — repositionMoonRings(),
    // defined alongside the moon-system setup below, handles that instead,
    // wired to the Real Size toggle rather than System Scale. All three
    // functions share computeOrbitRingPoints so none of them can drift out of
    // sync with each other.
    // Eccentric-anomaly samples for a closed orbit: uniform, plus clusters (cubic spacing, +-0.05 rad) at perihelion and aphelion, the two
    // sharp tips of a very eccentric orbit (Comet West, e = 0.99997, otherwise turns ~29 degrees in one step at perihelion).
    function eccAnomalySamples(D, C = 600) {
      const TWO_PI = Math.PI * 2, Es = [];
      for (let i = 0; i < D; i++) Es.push((i / D) * TWO_PI);
      for (let j = 0; j <= C; j++) {
        const d = 0.05 * Math.pow(j / C, 3);
        for (const c of [0, Math.PI]) for (const sg of [1, -1]) Es.push((((c + sg * d) % TWO_PI) + TWO_PI) % TWO_PI);
      }
      return Es.sort((x, y) => x - y);
    }
    function computeOrbitRingPoints(a, e, Q, compress) {
      if (e > 1) {
        // Open hyperbola (a = |a|): parametrised by H, r = a (e cosh H - 1), x = a (e - cosh H), y = a sqrt(e^2-1) sinh H,
        // drawn from the Oort-cloud edge (OORT_OUTER_AU) in to perihelion and out to the edge again. H is clustered
        // (cubic) towards perihelion so the sharp turn at a few hundredths of an AU is still resolved.
        const Hmax = Math.acosh(Math.max(1, (OORT_OUTER_AU / a + 1) / e));
        const hp = [];
        const N = 120;
        for (let i = -N; i <= N; i++) {
          const t = Math.abs(i) / N, H = Math.sign(i) * Hmax * t * t * t;
          const x = a * (e - Math.cosh(H)), y = a * Math.sqrt(e * e - 1) * Math.sinh(H);
          const nu = Math.atan2(y, x), rRaw = a * (e * Math.cosh(H) - 1);
          const q = Q ? orbitalPosition(nu, rRaw, Q) : { x: Math.cos(nu) * rRaw, y: 0, z: Math.sin(nu) * rRaw };
          const k = compress ? sceneR(rRaw) / rRaw : 1;
          hp.push(new THREE.Vector3(q.x * k, q.y * k, q.z * k));
        }
        return hp;
      }
      // Dense sampling uniform in ECCENTRIC anomaly (fine near the far tip of a long orbit too), then refineClosed() keeps a point only
      // where the curve has turned by ~2.5 degrees or run ~1/300 of its length. The old 160 points uniform in TRUE anomaly left a few
      // huge straight segments at the far end of high-eccentricity orbits (visible "edges" on comet orbits).
      const dense = [];
      const kk = Math.sqrt((1 + e) / (1 - e));
      for (const E of eccAnomalySamples(2400)) {
        const nu = 2 * Math.atan(kk * Math.tan(E / 2)) + (E > Math.PI ? 2 * Math.PI : 0);
        const rRaw = a * (1 - e * Math.cos(E));
        let px, py, pz;
        if (Q) { const p2 = orbitalPosition(nu, rRaw, Q); px = p2.x; py = p2.y; pz = p2.z; }
        else { px = Math.cos(nu) * rRaw; py = 0; pz = Math.sin(nu) * rRaw; }
        if (compress) { const scale = sceneR(rRaw) / rRaw; px *= scale; py *= scale; pz *= scale; }
        dense.push(new THREE.Vector3(px, py, pz));
      }
      return refineClosed(dense);
    }
    // Keep a closed polyline's shape with far fewer points: a vertex is kept once the accumulated turning angle reaches maxTurn or the
    // accumulated length reaches 1/300 of the loop. Used for every orbit curve (catalogue and live).
    function refineClosed(dense) {
      const n = dense.length;
      if (n < 8) return dense;
      let total = 0;
      for (let i = 0; i < n; i++) total += dense[i].distanceTo(dense[(i + 1) % n]);
      const maxArc = total / 300, maxTurn = 0.045;
      const out = [dense[0]];
      let arc = 0, turn = 0, prev = null;
      for (let i = 1; i < n; i++) {
        const seg = dense[i].clone().sub(dense[i - 1]), len = seg.length();
        if (len === 0) continue;
        seg.divideScalar(len);
        if (prev) turn += prev.angleTo(seg);
        prev = seg; arc += len;
        if (turn >= maxTurn || arc >= maxArc) { out.push(dense[i]); turn = 0; arc = 0; }
      }
      return out;
    }
    function makeOrbitRing(a, e, Q, compress) {
      const geo = new THREE.BufferGeometry().setFromPoints(computeOrbitRingPoints(a, e, Q, compress));
      const mat = new THREE.LineBasicMaterial({ color: 0x28324a, transparent: true, opacity: 0.55 });
      const ring = e > 1 ? new THREE.Line(geo, mat) : new THREE.LineLoop(geo, mat); // open hyperbola vs closed ellipse
      // Frustum culling tests against geometry.boundingSphere, which three.js
      // computes once lazily and caches. repositionOrbitRings() below rebuilds
      // this geometry's points in place (same object, new vertex data) every
      // time System Scale is toggled, but never invalidates that cached
      // sphere — so a ring that started small (compressed mode) keeps a
      // small/stale bounding sphere forever, even after its real points
      // balloon out to true-scale size. The renderer then culls the parts of
      // the (now much bigger) ring that fall outside that stale sphere as
      // soon as they're not dead-center in view — exactly what panning/
      // rotating around a wide ring like Sedna's or a long-period comet's
      // exposes. Rings are cheap (one LineLoop each, ~160 points): simplest
      // fully-robust fix is to just never cull them, rather than trying to
      // keep a cached sphere in sync across every future geometry rebuild.
      ring.frustumCulled = false;
      ring.userData.ringParams = { a, e, Q, compress };
      return ring;
    }
    function setOrbitRingVisible(key, v) { orbitGroup.children.forEach((ring) => { if (ring.userData.key === key) ring.visible = v; }); }
    // ---- live (osculating) orbit curves in Real Gravity (main view) ----
    // Same idea as SystemScene's dynamic lines: in Real Gravity the fixed catalogue ring goes stale after a
    // collision or a close encounter, so every heliocentric body's curve is rebuilt from its CURRENT position
    // and velocity (Sun fixed at the origin, mu = GM_SUN*(1+mass)). Points are placed with the same radial
    // compression as the bodies (sceneR). Bound -> closed ellipse; unbound -> the hyperbola branch out to
    // OORT_OUTER_AU, drawn out and back along itself so the LineLoop's closing segment is invisible.
    // Rebuilt for each body every LIVE_RING_EVERY frames (staggered). Leaving Real Gravity restores the catalogue rings.
    // Untested visually (cannot run the app here); see KNOWN_ISSUES.md.
    const LIVE_RING_EVERY = 20, LIVE_RING_PTS = 181;
    let liveRingFrame = 0;
    const ringByKey = new Map();
    function ringFor(key) {
      if (!ringByKey.size) orbitGroup.children.forEach((rg) => { if (rg.userData.key) ringByKey.set(rg.userData.key, rg); });
      return ringByKey.get(key);
    }
    function updateLiveRing(b) {
      const ring = ringFor(b.key);
      if (!ring) return;
      const rx = b.x, ry = b.y, rz = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
      const rr0 = Math.hypot(rx, ry, rz);
      const mu = GM_SUN * (1 + (b.mass || 0));
      const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
      const h = Math.hypot(hx, hy, hz);
      if (!(h > 1e-20) || !(rr0 > 0)) return;
      const p = (h * h) / mu;
      const ex = (vy * hz - vz * hy) / mu - rx / rr0, ey = (vz * hx - vx * hz) / mu - ry / rr0, ez = (vx * hy - vy * hx) / mu - rz / rr0;
      const e = Math.hypot(ex, ey, ez);
      let Px, Py, Pz;
      if (e > 1e-6) { Px = ex / e; Py = ey / e; Pz = ez / e; } else { Px = rx / rr0; Py = ry / rr0; Pz = rz / rr0; }
      const Wx = hx / h, Wy = hy / h, Wz = hz / h;
      const Qx = Wy * Pz - Wz * Py, Qy = Wz * Px - Wx * Pz, Qz = Wx * Py - Wy * Px;
      const pts = [];
      const put = (nu) => {
        const rr = p / (1 + e * Math.cos(nu));
        if (!(rr > 0) || !isFinite(rr)) return;
        const k = sceneR(rr) / rr, c = Math.cos(nu) * rr * k, sn = Math.sin(nu) * rr * k;
        pts.push(new THREE.Vector3(Px * c + Qx * sn, Py * c + Qy * sn, Pz * c + Qz * sn));
      };
      if (e < 1 - 1e-9) {
        // dense in eccentric anomaly, thinned by refineClosed (same reason as the catalogue rings: smooth far tip on long orbits)
        const kk = Math.sqrt((1 + e) / (1 - e));
        for (const E of eccAnomalySamples(400, 120)) { put(2 * Math.atan(kk * Math.tan(E / 2)) + (E > Math.PI ? 2 * Math.PI : 0)); }
        if (pts.length > 8) { const r = refineClosed(pts); pts.length = 0; pts.push(...r); }
      } else {
        const lim = Math.min(Math.acos(-1 / Math.max(e, 1 + 1e-9)) * 0.985, Math.acos(Math.max(-1, Math.min(1, (p / OORT_OUTER_AU - 1) / e))));
        const half = [];
        for (let i = 0; i <= LIVE_RING_PTS / 2; i++) half.push(-lim + (2 * lim * i) / (LIVE_RING_PTS / 2));
        half.forEach(put);
        for (let i = half.length - 2; i > 0; i--) put(half[i]);
      }
      if (pts.length > 2) { ring.geometry.setFromPoints(pts); ring.geometry.computeBoundingSphere(); ring.visible = true; }
    }
    function restoreCatalogueRings() {
      orbitGroup.children.forEach((rg) => {
        const q = rg.userData.ringParams;
        if (rg.userData.key && q && q.compress) rg.geometry.setFromPoints(computeOrbitRingPoints(q.a, q.e, q.Q, q.compress));
      });
    }
    function repositionOrbitRings() {
      orbitGroup.children.forEach((ring) => {
        const p = ring.userData.ringParams;
        if (!p || !p.compress) return; // moon rings live in orbitGroup's sibling moonGroups, not here, but skip defensively anyway
        ring.geometry.setFromPoints(computeOrbitRingPoints(p.a, p.e, p.Q, p.compress));
      });
    }

    // A ring lies in its body's equatorial plane, which is tilted relative to
    // the orbital plane by exactly the body's axial obliquity — so that's the
    // correct rotation to use, not a hand-picked constant. This is also what
    // gives Uranus's ring its famous "bullseye" look (obliquity 97.77°, so the
    // ring ends up almost edge-on to the orbital plane) instead of every
    // ringed body looking like a slightly-tilted version of Saturn.
    // (Superseded: both ring LODs now use the planet's full pole rotation,
    // Ry(azimuth)*Rx(tilt), so they share one plane exactly and lean the same
    // way as the moon orbits.) Ring objects carry that orientation in
    // userData.poleQuat; the per-frame spin is applied about the ring's own
    // normal (local Y — makeSimpleRingBands lays its bands flat for this) on
    // top of it, rather than overwriting an Euler component, so spin can't
    // erase the azimuth.
    function poleQuaternion(pole) {
      return new THREE.Quaternion().setFromEuler(new THREE.Euler((pole.tiltDeg * Math.PI) / 180, (pole.azDeg * Math.PI) / 180, 0, "YXZ"));
    }
    // Planets and dwarf planets spin about their real axis (not ecliptic north):
    // orientation = Ry(az)*Rx(tilt) of the spin axis, then the day/night spin
    // about local Y on top of it. Bodies without a catalogued pole (comets,
    // most dwarfs, moons) keep the old plain spin about Y.
    const poleDataByKey = {};
    [...PLANETS, ...DWARF_PLANETS, ...ASTEROIDS].forEach((b) => { poleDataByKey[b.key] = b; });
    const spinQuatTmp = new THREE.Quaternion();
    const spinYAxis = new THREE.Vector3(0, 1, 0);
    function advanceSpin(mesh, poleSrc, rotRate, dtScaled) {
      if (!poleSrc || poleSrc.poleTilt === undefined) { mesh.rotation.y += rotRate * dtScaled; return; }
      const axis = spinAxisOf(poleSrc);
      // spin magnitude only: the sign of `rot` already chose which way the axis points
      const spin = (mesh.userData.spin || 0) + Math.abs(rotRate) * dtScaled;
      mesh.userData.spin = spin;
      mesh.quaternion.copy(poleQuaternion({ tiltDeg: axis.tiltDeg, azDeg: axis.azDeg })).multiply(spinQuatTmp.setFromAxisAngle(spinYAxis, spin));
    }
    const ringSpinAxis = new THREE.Vector3(0, 1, 0);
    const ringSpinQuat = new THREE.Quaternion();
    function orientRing(obj, spinAngle) {
      obj.quaternion.copy(obj.userData.poleQuat).multiply(ringSpinQuat.setFromAxisAngle(ringSpinAxis, spinAngle));
    }

    // Always-resident, system-wide-visible tier: a few flat painted bands, cheap
    // enough to keep in the scene permanently regardless of zoom. Saturn's real
    // ring structure is rich enough to warrant its own named `bands` (bright,
    // multi-toned); every other ringed body just gets one uniform, appropriately
    // faint band — matching how comparatively subtle their real rings are.
    function makeSimpleRingBands(ringData, planetR, poleBody) {
      const pole = poleOf(poleBody);
      const group = new THREE.Group();
      const bands = ringData.bands || [{ innerRatio: ringData.innerRatio, outerRatio: ringData.outerRatio, color: ringData.color, opacity: ringData.opacity }];
      bands.forEach((b) => {
        const geo = new THREE.RingGeometry(planetR * b.innerRatio, planetR * b.outerRatio, 64);
        const mat = new THREE.MeshBasicMaterial({ color: b.color, transparent: true, opacity: b.opacity, side: THREE.DoubleSide, depthWrite: false });
        const bandMesh = new THREE.Mesh(geo, mat);
        bandMesh.rotation.x = Math.PI / 2; // RingGeometry is built in XY; lay it flat in XZ first
        group.add(bandMesh);
      });
      group.userData.poleQuat = poleQuaternion(pole);
      group.quaternion.copy(group.userData.poleQuat);
      return group;
    }

    // Lazily-constructed tier: real rings are countless individual ice/rock
    // particles, not a solid disc — same underlying truth as the asteroid belt,
    // just far denser, flatter, and closer to its parent body. Deliberately NOT
    // built until a camera actually gets close enough to need it (see the
    // per-frame distance check in the animation loop), and disposed again once
    // the camera backs away — five ring systems' worth of particle geometry
    // sitting resident forever, mostly unseen, is exactly the kind of cost that
    // was fine for one Saturn but won't stay fine as more gets added later.
    function buildRingParticles(ringData, planetR, poleBody) {
      const pole = poleOf(poleBody);
      const count = 900;
      const geo = new THREE.IcosahedronGeometry(1, 0);
      const mat = new THREE.MeshStandardMaterial({ color: ringData.color, roughness: 1, metalness: 0 });
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      const dummy = new THREE.Object3D();
      // Some rings are really several distinct bands with real gaps between
      // them (Saturn's Cassini division; Quaoar's Q1R/Q2R, ~2,700 km of empty
      // space apart) — scattering particles across one continuous
      // innerRatio-outerRatio span would incorrectly fill those gaps with
      // material that doesn't exist. Distributing per-band, weighted by each
      // band's own radial width, keeps real gaps genuinely empty.
      const bands = ringData.bands || [{ innerRatio: ringData.innerRatio, outerRatio: ringData.outerRatio }];
      const totalSpan = bands.reduce((s, b) => s + (b.outerRatio - b.innerRatio), 0);
      let idx = 0;
      bands.forEach((band, bi) => {
        const isLast = bi === bands.length - 1;
        const bandCount = isLast ? count - idx : Math.round(count * (band.outerRatio - band.innerRatio) / totalSpan);
        for (let i = 0; i < bandCount && idx < count; i++, idx++) {
          const r = planetR * (band.innerRatio + Math.random() * (band.outerRatio - band.innerRatio));
          const theta = Math.random() * Math.PI * 2;
          // Real rings are extremely flat compared to their width — nowhere near
          // the asteroid belt's own vertical spread, which is a genuinely
          // thicker, looser structure by comparison.
          const yJitter = (Math.random() - 0.5) * planetR * 0.01;
          dummy.position.set(Math.cos(theta) * r, yJitter, Math.sin(theta) * r);
          const s = planetR * (0.008 + Math.random() * 0.014);
          dummy.scale.set(s, s, s);
          dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
      // Unlike makeSimpleRingBands' RingGeometry (default XY-plane, needs
      // ringTiltX's 90-obliquity complement to lie flat), these particles are
      // already placed flat in XZ above — so tilting by that same complement
      // was double-rotating them into a near-polar orientation instead of
      // matching the simple disc's real ~obliquity-degree tilt. Confirmed
      // numerically: at Saturn's 26.73deg obliquity the old formula gave a
      // y/z edge ratio of 1.986 (nearly vertical) vs the disc's correct
      // 0.504 — this fix makes both LOD levels of the same physical ring
      // match exactly, so switching between them on zoom doesn't visibly snap.
      mesh.userData.poleQuat = poleQuaternion(pole);
      mesh.quaternion.copy(mesh.userData.poleQuat);
      return mesh;
    }

    // Solves Kepler's equation M = E - e*sin(E) for the eccentric anomaly E, then
    // returns the true anomaly and radius (in whatever unit `a` is given in) — this
    // is what makes motion speed up near perihelion and slow down near aphelion
    // (Kepler's second law), not just a static ellipse shape.
    //
    // Safeguarded Newton-Raphson (falls back to bisection when a Newton step would
    // leave the known-valid bracket [M-e, M+e]) rather than plain Newton — plain
    // Newton actively DIVERGES for high-eccentricity orbits like comets: its
    // derivative (1 - e*cos(E)) shrinks toward zero as e approaches 1, making the
    // step size blow up. Confirmed by testing before this was fixed: at e=0.995
    // (Hale-Bopp), 6 iterations of plain Newton left a residual of 1.275e+5 instead
    // of converging, and 10 iterations made it WORSE (2.057e+8) — not slow
    // convergence, genuine divergence. The bracket is guaranteed valid because
    // Kepler's equation is strictly monotonic in E for e<1 (derivative always
    // positive), so bisection alone would always work, just slowly; this gets
    // Newton's speed when safe and bisection's guaranteed convergence when not.
    // Validated across the full 0-360deg range for both comets down to ~7e-8
    // residual at 30 iterations, with no regression for the low-eccentricity
    // planets/dwarf-planets (which converge with plain Newton in a handful of
    // steps regardless, so this costs nothing extra for them in practice).
    function keplerPosition(meanAnomalyRad, e, a) {
      if (e > 1) return hyperbolicPosition(meanAnomalyRad, e, Math.abs(a));
      const M = ((meanAnomalyRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      let lo = M - e, hi = M + e;
      let E = M;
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

    // HYPERBOLIC ORBITS (e > 1; ISON): M = e sinh H - H, r = a (e cosh H - 1), with a = |semi-major axis|, M
    // measured from perihelion in radians and NOT wrapped (an open orbit has no period). Bracketed Newton
    // (bisection fallback), because plain Newton overshoots when e is only just above 1.
    function hyperbolicPosition(M, e, a) {
      const sgn = M < 0 ? -1 : 1, m = Math.abs(M);
      let lo = 0, hi = 1;
      while (e * Math.sinh(hi) - hi < m && hi < 700) hi *= 2;
      let H = Math.min(hi, Math.asinh(m / e) || 0);
      for (let i = 0; i < 100; i++) {
        const f = e * Math.sinh(H) - H - m;
        if (f > 0) hi = H; else lo = H;
        const nw = H - f / (e * Math.cosh(H) - 1);
        H = (nw > lo && nw < hi) ? nw : 0.5 * (lo + hi);
      }
      H *= sgn;
      const x = a * (e - Math.cosh(H)), y = a * Math.sqrt(e * e - 1) * Math.sinh(H);
      return { nu: Math.atan2(y, x), r: a * (e * Math.cosh(H) - 1) };
    }
    // Mean anomaly (radians) of a small body at `days` since J2000. Closed orbits use the longitude-at-J2000 + period
    // form (wrapped); hyperbolic ones (data.hyperbolic, with tpJD = perihelion Julian date) use n (t - tp), unwrapped.
    function bodyMeanRad(d, days) {
      if (d.hyperbolic) return Math.sqrt(GM_SUN / Math.pow(d.aAU, 3)) * (days + 2451545.0 - d.tpJD);
      const meanDeg = (((d.l0 - d.node - d.argPeri + (360 * days) / d.periodDays) % 360) + 360) % 360;
      return (meanDeg * Math.PI) / 180;
    }
    // perihelion distance for closed (a(1-e)) and hyperbolic (|a|(e-1)) orbits alike
    function periAU(d) { return d.hyperbolic ? d.aAU * (d.e - 1) : d.aAU * (1 - (d.e || 0)); }

    /* ==========================================================================
       N-BODY GRAVITY (real Newtonian mutual attraction, Sun + 8 planets + 2 comets)
       Runs entirely in AU / days / solar masses, in full 3D — inclination and
       node are real orbital elements now (see orbitalPosition/orbitalVelocity
       in data/planets.js), not a cosmetic rotated wrapper group. The Sun is
       treated as fixed at the origin (its own small wobble from planetary
       tugs is real but visually negligible at this scale — the standard
       simplification). Integrated with velocity Verlet, which conserves
       orbital energy far better than naive Euler stepping and won't visibly
       spiral in/out over a session.

       Collisions: each substep first checks for overlapping bodies (real
       physical radii, not the visual mesh size) and merges them — momentum-
       and mass-conserving, volume-conserving combined radius. No fragmentation
       or bounce; two things become one thing, the standard simplification used
       in toy accretion models. The step size shrinks automatically as any pair
       closes in (down to a floor), so a fast near-miss can't tunnel straight
       through undetected between fixed-size steps.

       Comets ARE part of this system: Halley and Hale-Bopp are seeded into
       nbody.bodies alongside the planets (see seedNBody), can merge with a
       planet or fall into the Sun, and their tails are driven by the same
       real integrated position rather than the idealized Kepler formula while
       Real Gravity is on. Their masses are so small (~1e-16 to ~5e-15 solar)
       that they're effectively test particles — they feel the Sun and planets
       but barely perturb anything back — so the thing that actually needed
       checking wasn't new physics, it was whether the EXISTING adaptive
       timestep (which already shrinks near close approaches for planet pairs)
       stays fine enough for a fast, extreme-eccentricity perihelion passage;
       it's driven by the same real physical radius / gap logic as everything
       else here, not a separate comet-specific path.

       Moons, dwarf planets, and the asteroid belt are still NOT part of this
       system, and can't collide with anything — mixing Mercury's tight fast
       orbit with Pluto's huge slow one in a single timestep-adaptive
       integrator, or giving 1,400 asteroids their own collision checks, is
       real added complexity that's out of scope here; they stay on their
       idealized path always.
    ========================================================================== */
    const nbody = { bodies: [] };
    const absorbedPlanetKeys = new Set(); // keys removed by a collision, since Real Gravity mode was turned on

    // shared by both planets and comets below — same orbital-elements-to-state
    // conversion either way, only the mesh bookkeeping (moons vs. tail) differs
    function seedBody(p, daysSinceJ2000) {
      const { nu, r } = keplerPosition(bodyMeanRad(p, daysSinceJ2000), p.e, p.aAU);
      const Q = orbitalRotationMatrix(p.node, p.incl, p.argPeri);
      const pos = orbitalPosition(nu, r, Q);
      const semiLatus = Math.abs(p.aAU * (1 - p.e * p.e));
      const h = Math.sqrt(GM_SUN * semiLatus); // specific angular momentum
      const vel = orbitalVelocity(nu, p.e, h, Q);
      return { pos, vel };
    }

    function resetPlanetVisuals() {
      absorbedPlanetKeys.clear();
      orbitGroup.children.forEach((ring) => { if (ring.userData.key) ring.visible = true; });
      planetMeshes.forEach((pm) => {
        pm.mesh.visible = true;
        pm.mesh.scale.set(1, 1, 1);
        if (pm.moonGroup) pm.moonGroup.visible = true;
      });
      cometMeshes.forEach((cm) => {
        cm.mesh.visible = true;
        cm.mesh.scale.set(1, 1, 1);
        cm.tailMesh.visible = !cm.data.asteroid;
      });
      dwarfMeshes.forEach((dm) => {
        dm.mesh.visible = true;
        dm.mesh.scale.set(1, 1, 1);
        if (dm.moonGroup) dm.moonGroup.visible = true;
      });
    }

    // ---- class toggles (sidebar): dwarf planets / comets / asteroids ----
    // Eight classes (data/classes.js): classOn(subclassKey). smallClass(p) = a comet/asteroid's class, dwarfClass(p) = a dwarf planet's.
    const classOn = (cls) => stateRef.current.classes?.[cls] !== false;
    const smallClass = (p) => subclassOf(p);
    const dwarfClass = (p) => dwarfSubclassOf(p);
    function makeSmallBody(p, i, daysSinceJ2000) {
      const { pos, vel } = seedBody(p, daysSinceJ2000);
      const cm = cometMeshes[i];
      return {
        x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z,
        mass: p.massSolar, radius: p.radiusAU, rot: p.rot, key: p.key,
        mesh: cm.mesh, moonGroup: null, moons: null,
        isComet: true, isAsteroid: !!p.asteroid, tailCfg: p.tail, visualR: p.r, tailMesh: cm.tailMesh,
        baseR: p.r, exagR: p.r,
      };
    }
    function makeDwarfBody(p, i, daysSinceJ2000) {
      const { pos, vel } = seedBody(p, daysSinceJ2000);
      const dm = dwarfMeshes[i];
      return {
        x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z,
        mass: p.massSolar, radius: p.radiusAU, rot: p.rot, key: p.key,
        mesh: dm.mesh, moonGroup: dm.moonGroup, moons: dm.moons,
        obliquity: p.obliquity, poleTilt: p.poleTilt, poleAzimuth: p.poleAzimuth,
        isDwarf: true,
        ringOwner: dm,
        baseR: p.r, exagR: p.r,
      };
    }
    function makeMoonBody(m, parents, daysSinceJ2000) {
      if (!m.data.massSolar || !m.data.orbitAU) return null;
      const parentEntry = Object.entries(MOONS).find(([, moons]) => moons.some((moon) => moon.key === m.data.key));
      if (!parentEntry) return null;
      const parentKey = parentEntry[0];
      const parentBody = parents.find((b) => b.key === parentKey);
      if (!parentBody) return null;

      const mAngleDeg = ((m.data.meanAnomaly0 ?? 0) + ((360 * daysSinceJ2000) / m.data.periodDays) % 360 + 360) % 360;
      const angleRad = (mAngleDeg * Math.PI) / 180;
      const angularSpeed = Math.sqrt((GM_SUN * parentBody.mass) / Math.pow(m.data.orbitAU, 3));
      const hasEcliptic = m.data.inclToEcliptic !== undefined;
      const parentPole = poleOf(parentBody);
      const outerTiltDeg = hasEcliptic ? 0 : parentPole.tiltDeg;
      const outerAzDeg = hasEcliptic ? 0 : parentPole.azDeg;
      const inclLocalDeg = hasEcliptic ? m.data.inclToEcliptic : (m.data.inclLocal ?? 0);
      const { pos: relPos, vel: relVel } = moonRelativeState(angleRad, angularSpeed, m.data.orbitAU, outerTiltDeg, m.data.ecc, m.data.node, m.data.argPeri, inclLocalDeg, outerAzDeg);

      return {
        x: parentBody.x + relPos.x, y: parentBody.y + relPos.y, z: parentBody.z + relPos.z,
        vx: parentBody.vx + relVel.x, vy: parentBody.vy + relVel.y, vz: parentBody.vz + relVel.z,
        mass: m.data.massSolar, radius: m.data.radiusAU, rot: m.data.rot, key: m.data.key,
        mesh: m.mesh, moonGroup: null, moons: null, isMoon: true,
        baseR: m.data.r, exagR: m.data.r, parentKey, visualDist: m.data.dist,
      };
    }
    function seedNBody(daysSinceJ2000) {
      // drop any sandbox-injected bodies from a previous session first — a
      // re-seed (turning gravity on, or "Restart Simulation") always starts
      // clean from the idealized planets+comets, same as everything else here
      nbody.bodies.forEach((b) => {
        if (b.isCustom) {
          planetGroup.remove(b.mesh);
          b.mesh.geometry.dispose();
          b.mesh.material.dispose();
        }
      });
      resetPlanetVisuals();
      const planetBodies = PLANETS.map((p, i) => {
        const { pos, vel } = seedBody(p, daysSinceJ2000);
        const pm = planetMeshes[i];
        return {
          x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z,
          mass: p.massSolar, radius: p.radiusAU, rot: p.rot, key: p.key,
          mesh: pm.mesh, moonGroup: pm.moonGroup, moons: pm.moons, obliquity: p.obliquity, poleTilt: p.poleTilt, poleAzimuth: p.poleAzimuth,
          // Ring group(s) now live as siblings of mesh, not children (see the
          // ring-decoupling comment above) — a reference back to the live pm
          // entry (not a one-time copy of simpleRingGroup/particleRing) is
          // what mergeBodies/checkSunCollision need to hide them on
          // absorption, since particleRing gets lazily rebuilt/replaced
          // over time and a copied reference would go stale.
          ringOwner: pm,
          baseR: p.r, exagR: p.r,
        };
      });
      // Hidden classes (sidebar toggles) are NOT seeded: no gravity, no collisions while hidden (user rule). They rejoin from their
      // catalogue orbit at the current date when shown again (addClassBodies).
      const cometBodies = SMALL_BODIES.map((p, i) => makeSmallBody(p, i, daysSinceJ2000))
        .filter((_, i) => !SMALL_BODIES[i].analyticOnly && classOn(smallClass(SMALL_BODIES[i]))); // analyticOnly bodies (sungrazers) stay on their Kepler orbit, see data
      const dwarfBodies = DWARF_PLANETS.map((p, i) => makeDwarfBody(p, i, daysSinceJ2000)).filter((_, i) => classOn(dwarfClass(DWARF_PLANETS[i])));
      
      // Add major moons to gravity simulation — only those with massSolar (and
      // orbitAU, its real distance from the parent) defined. Each moon is seeded
      // with the parent's position/velocity PLUS its own orbit offset and
      // velocity around the parent (moonRelativeState) — without the
      // relative velocity term, a moon starts with zero motion relative to its
      // planet and free-falls straight in instead of orbiting (this was a real
      // bug in an earlier version: moons were seeded with `vx: parentBody.vx`
      // and nothing else, so e.g. Charon crashed into Pluto within hours
      // instead of dancing around their shared barycenter).
      //
      // angularSpeed (mean motion, how fast the mean anomaly advances) is
      // derived from this sim's own GM_parent and orbitAU via n = sqrt(GM/a^3)
      // rather than from the data's real-world periodDays. Those two only
      // match if periodDays happens to agree exactly with this engine's
      // (rounded) parent mass; deriving n from GM instead guarantees the
      // seeded velocity is exactly what a stable orbit needs under this sim's
      // own force law, instead of starting with a tiny energy mismatch that
      // drifts/precesses over time. The starting *position* still comes from
      // meanAnomaly0 (each moon's real starting orbital phase, via periodDays)
      // — that's what places every moon at its own real position instead of
      // all of them bunched at one shared epoch angle.
      const moonBodies = [];
      const allParentBodies = [...planetBodies, ...dwarfBodies];
      allMoonMeshes.forEach((m) => { const mb = makeMoonBody(m, allParentBodies, daysSinceJ2000); if (mb) moonBodies.push(mb); });

      nbody.bodies = [...planetBodies, ...cometBodies, ...dwarfBodies, ...moonBodies];
    }

    function nbodyAccelerations(bodies, massMultiplier) {
      const acc = bodies.map(() => ({ ax: 0, ay: 0, az: 0 }));
      // Sun's pull on each planet — always at true strength, this is what keeps orbits sane
      bodies.forEach((b, i) => {
        const r2 = b.x * b.x + b.y * b.y + b.z * b.z;
        const r = Math.sqrt(r2);
        const k = -GM_SUN / (r2 * r);
        acc[i].ax += k * b.x;
        acc[i].ay += k * b.y;
        acc[i].az += k * b.z;
      });
      // mutual planet-planet pulls — scaled by massMultiplier so the effect can be
      // exaggerated to something visible within a short session, since real planet-
      // on-planet perturbation is genuine but subtle on human timescales
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y, dz = bodies[j].z - bodies[i].z;
          const r2 = dx * dx + dy * dy + dz * dz;
          const r = Math.sqrt(r2);
          const gmI = GM_SUN * bodies[i].mass * massMultiplier;
          const gmJ = GM_SUN * bodies[j].mass * massMultiplier;
          const invR3 = 1 / (r2 * r);
          acc[i].ax += gmJ * dx * invR3;
          acc[i].ay += gmJ * dy * invR3;
          acc[i].az += gmJ * dz * invR3;
          acc[j].ax -= gmI * dx * invR3;
          acc[j].ay -= gmI * dy * invR3;
          acc[j].az -= gmI * dz * invR3;
        }
      }
      return acc;
    }

    function nbodyStep(dtDays, massMultiplier) {
      const bodies = nbody.bodies;
      const acc0 = nbodyAccelerations(bodies, massMultiplier);
      bodies.forEach((b, i) => {
        b.x += b.vx * dtDays + 0.5 * acc0[i].ax * dtDays * dtDays;
        b.y += b.vy * dtDays + 0.5 * acc0[i].ay * dtDays * dtDays;
        b.z += b.vz * dtDays + 0.5 * acc0[i].az * dtDays * dtDays;
      });
      const acc1 = nbodyAccelerations(bodies, massMultiplier);
      bodies.forEach((b, i) => {
        b.vx += 0.5 * (acc0[i].ax + acc1[i].ax) * dtDays;
        b.vy += 0.5 * (acc0[i].ay + acc1[i].ay) * dtDays;
        b.vz += 0.5 * (acc0[i].az + acc1[i].az) * dtDays;
      });
    }

    // smallest surface-to-surface gap in the whole system (any pair, or any body vs
    // the Sun), in AU — negative means overlapping. Used both to size the next
    // integration step and as the trigger for collision resolution.
    // Returns three separate minimum gaps rather than one: moons of the same
    // planet are routinely 100,000-800,000 km apart (~0.001-0.005 AU), which
    // is comfortably "close" by interplanetary standards but is their normal,
    // stable, everyday separation — not an encounter. Using one shared
    // CLOSE_ZONE_AU for everything meant the simulation treated literally
    // every moon pair, all the time, as if it were a fast-closing emergency,
    // permanently forcing near-minimum timestep (and the O(n^2) substep cost
    // that comes with it) even when nothing dramatic was happening. Keeping
    // gapNonMoon on the original threshold preserves the exact old behavior
    // for planet/dwarf/comet encounters (e.g. a comet grazing a planet);
    // gapMoon gets its own, much smaller threshold sized for actual moon-moon
    // encounters (e.g. Janus/Epimetheus's real ~15,000-50,000 km swap
    // distance), so that specific event still gets fine resolution without
    // punishing every other moon pair for just existing.
    function minPairwiseGaps(bodies) {
      let gapNonMoon = Infinity;
      let gapMoon = Infinity;
      bodies.forEach((b) => {
        const r = Math.hypot(b.x, b.y, b.z);
        const gap = r - (b.radius + SUN_RADIUS_AU);
        if (b.isMoon) { if (gap < gapMoon) gapMoon = gap; }
        else if (gap < gapNonMoon) gapNonMoon = gap;
      });
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y, dz = bodies[j].z - bodies[i].z;
          const dist = Math.hypot(dx, dy, dz);
          const gap = dist - (bodies[i].radius + bodies[j].radius);
          if (bodies[i].isMoon || bodies[j].isMoon) { if (gap < gapMoon) gapMoon = gap; }
          else if (gap < gapNonMoon) gapNonMoon = gap;
        }
      }
      return { gapNonMoon, gapMoon };
    }

    // Fastest current orbital angular rate (rad/day) across all tracked
    // bodies — moons measured relative to their parent planet, everything
    // else relative to the Sun. The proximity-based substep shrink in the
    // main loop (see CLOSE_ZONE_AU/_MOON below) only reacts once two bodies
    // are already close together; it does nothing for a body that's simply
    // moving fast along a tight, short-period orbit of its own, like a close
    // Saturn ring moon (Daphnis: ~0.6-day period) or Cordelia at Uranus
    // (~0.33 days). At the default 0.05-day substep those cover 30-50+
    // degrees of arc in one step — far too coarse for a stable integration —
    // so their orbits distort within a handful of simulated days and they
    // drift into their neighbors. This gives the step loop a second signal
    // to shrink by, based on how fast each body is actually sweeping.
    function maxAngularRate(bodies) {
      let maxRate = 0;
      bodies.forEach((b) => {
        let rx = b.x, ry = b.y, rz = b.z, vx = b.vx, vy = b.vy, vz = b.vz;
        if (b.isMoon) {
          const parent = bodies.find((p) => p.key === b.parentKey);
          if (parent) {
            rx -= parent.x; ry -= parent.y; rz -= parent.z;
            vx -= parent.vx; vy -= parent.vy; vz -= parent.vz;
          }
        }
        const r2 = rx * rx + ry * ry + rz * rz;
        if (r2 < 1e-18) return;
        // |r x v| / r^2 — specific angular momentum over r^2, the position
        // vector's instantaneous angular rate (exact for a circular orbit,
        // a good approximation anywhere else).
        const hx = ry * vz - rz * vy, hy = rz * vx - rx * vz, hz = rx * vy - ry * vx;
        const h = Math.sqrt(hx * hx + hy * hy + hz * hz);
        const rate = h / r2;
        if (rate > maxRate) maxRate = rate;
      });
      return maxRate;
    }

    function findCollidingPair(bodies) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const dx = bodies[j].x - bodies[i].x, dy = bodies[j].y - bodies[i].y, dz = bodies[j].z - bodies[i].z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist <= bodies[i].radius + bodies[j].radius) return [i, j];
        }
      }
      return null;
    }

    // perfectly inelastic merge: conserves momentum and mass, volume-conserving
    // combined radius (same-density assumption). Survivor keeps the identity of
    // whichever body was more massive; the absorbed body's mesh is hidden, the
    // survivor's mesh grows to match its new (larger) physical size.
    function mergeBodies(bodies, i, j) {
      const a = bodies[i], b = bodies[j];
      const totalMass = a.mass + b.mass;
      const survivor = a.mass >= b.mass ? a : b;
      const absorbed = a.mass >= b.mass ? b : a;

      // captured before either body's velocity is overwritten below — this
      // is the actual closing speed at impact, not the post-merge speed
      const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz);
      const impactMegatons = impactEnergyMegatons(a.mass, b.mass, relSpeed);

      survivor.x = (a.x * a.mass + b.x * b.mass) / totalMass;
      survivor.y = (a.y * a.mass + b.y * b.mass) / totalMass;
      survivor.z = (a.z * a.mass + b.z * b.mass) / totalMass;
      survivor.vx = (a.vx * a.mass + b.vx * b.mass) / totalMass;
      survivor.vy = (a.vy * a.mass + b.vy * b.mass) / totalMass;
      survivor.vz = (a.vz * a.mass + b.vz * b.mass) / totalMass;
      survivor.mass = totalMass;
      survivor.radius = Math.cbrt(a.radius ** 3 + b.radius ** 3);
      // exagR (the exaggerated-mode visual target) grows by the same volume-
      // conserving formula as the real physical radius, so a merge still
      // looks right in either size mode — see applyBodyScale.
      survivor.exagR = Math.cbrt(a.exagR ** 3 + b.exagR ** 3);
      applyBodyScale(survivor.mesh, survivor.baseR, survivor.exagR, survivor.radius);

      absorbed.mesh.visible = false;
      if (absorbed.moonGroup) absorbed.moonGroup.visible = false;
      if (absorbed.tailMesh) absorbed.tailMesh.visible = false;
      // Ring is a sibling of mesh now, not a child, so hiding mesh no longer
      // hides it automatically — see the ring-decoupling comment above.
      if (absorbed.ringOwner?.simpleRingGroup) absorbed.ringOwner.simpleRingGroup.visible = false;
      if (absorbed.ringOwner?.particleRing) absorbed.ringOwner.particleRing.visible = false;
      absorbedPlanetKeys.add(absorbed.key);
      setOrbitRingVisible(absorbed.key, false); // disintegration rule: an absorbed body leaves no orbit curve behind

      const rAU = Math.hypot(survivor.x, survivor.y, survivor.z);
      const sceneScale = rAU > 1e-6 ? sceneR(rAU) / rAU : 1;
      spawnExplosion(survivor.x * sceneScale, survivor.y * sceneScale, survivor.z * sceneScale, visualRadiusOf(survivor.mesh), impactMegatons, false);

      const info = { type: "merge", absorbedKey: absorbed.key, survivorKey: survivor.key, impactMegatons };
      bodies.splice(bodies.indexOf(absorbed), 1);
      if (stateRef.current.onCollision) stateRef.current.onCollision(info);
    }

    function checkSunCollision(bodies) {
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const r = Math.hypot(b.x, b.y, b.z);
        if (r <= b.radius + SUN_RADIUS_AU) {
          // Sun is fixed at the origin in this sim, so the body's own speed
          // *is* the closing speed. Sun's mass in solar-mass units is 1.0.
          const relSpeed = Math.hypot(b.vx, b.vy, b.vz);
          const impactMegatons = impactEnergyMegatons(b.mass, 1.0, relSpeed);
          b.mesh.visible = false;
          if (b.moonGroup) b.moonGroup.visible = false;
          if (b.tailMesh) b.tailMesh.visible = false;
          if (b.ringOwner?.simpleRingGroup) b.ringOwner.simpleRingGroup.visible = false;
          if (b.ringOwner?.particleRing) b.ringOwner.particleRing.visible = false;
          absorbedPlanetKeys.add(b.key);
          setOrbitRingVisible(b.key, false); // swallowed by the Sun: its orbit curve is deleted too
          const sceneScale = r > 1e-6 ? sceneR(r) / r : 1;
          spawnExplosion(b.x * sceneScale, b.y * sceneScale, b.z * sceneScale, visualRadiusOf(b.mesh), impactMegatons, true);
          const info = { type: "sun", absorbedKey: b.key, impactMegatons };
          bodies.splice(i, 1);
          if (stateRef.current.onCollision) stateRef.current.onCollision(info);
          return true;
        }
      }
      return false;
    }

    // merges everything currently overlapping — a while-loop since a single merge
    // can (rarely) leave the resulting body overlapping a third one in a tight pileup
    function resolveCollisions(bodies) {
      let pair;
      while ((pair = findCollidingPair(bodies))) {
        mergeBodies(bodies, pair[0], pair[1]);
      }
      checkSunCollision(bodies);
    }

    // ---- collision impact flash ----
    // Reuses the Sun's glow texture (already a soft warm radial gradient — reads
    // naturally as an "impact flash" without needing a second canvas texture).
    // Each explosion is its own short-lived sprite: expands and fades over real
    // time (not simulated time), so it's still clearly visible even at high
    // speed multipliers or right after the user pauses.
    //
    // Two things previously made a Sun impact specifically hard to see, both
    // fixed here: (1) the flash sprite sits almost exactly at the Sun's own
    // surface, so with normal depth-testing it was frequently z-fighting with
    // or hidden behind the opaque Sun mesh — depthTest is now off for these
    // sprites so the flash always draws on top, and (2) a small flash was
    // visually swallowed by the Sun's own 15-unit-wide glow sprite — Sun
    // impacts now get a forced-bright white-hot core plus a real screen flash
    // and camera shake, so it reads as an event regardless of camera angle.
    //
    // Flash size/brightness/duration and the shake/screen-flash strength are
    // all driven off the same impactIntensity(megatons) 0..1 value used for
    // the toast text (see lib/impactScale.js), so a bigger bang always looks
    // and feels bigger, not just gets a bigger number in a popup.
    const explosionTexture = makeGlowTexture();
    const activeExplosions = [];
    function spawnExplosion(sceneX, sceneY, sceneZ, visualR, impactMegatons = 0, isSunImpact = false) {
      const t = impactIntensity(impactMegatons); // 0..1
      const baseR = Math.max(visualR * 2.5, isSunImpact ? 1.1 : 0.6);
      const sizeMul = 1 + t * (isSunImpact ? 8 : 6);
      const startScale = baseR * sizeMul;
      const growMul = 4 + t * 7;
      const duration = (isSunImpact ? 0.85 : 0.7) + t * 1.4;

      // outer warm blast sprite
      const mat = new THREE.SpriteMaterial({
        map: explosionTexture, transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, opacity: 1, color: isSunImpact ? 0xffe6b0 : 0xffcf8a,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(sceneX, sceneY, sceneZ);
      sprite.renderOrder = 999;
      sprite.scale.set(startScale, startScale, 1);
      scene.add(sprite);
      activeExplosions.push({ sprite, elapsed: 0, duration, startScale, endScale: startScale * growMul });

      // small hot white core, mainly so bigger/sun impacts read as a genuine
      // flash rather than just a soft orange bloom
      if (t > 0.12 || isSunImpact) {
        const coreMat = new THREE.SpriteMaterial({
          map: explosionTexture, transparent: true, depthWrite: false, depthTest: false,
          blending: THREE.AdditiveBlending, opacity: 1, color: 0xffffff,
        });
        const core = new THREE.Sprite(coreMat);
        core.position.set(sceneX, sceneY, sceneZ);
        core.renderOrder = 1000;
        const coreStart = startScale * 0.45;
        core.scale.set(coreStart, coreStart, 1);
        scene.add(core);
        activeExplosions.push({
          sprite: core, elapsed: 0, duration: duration * 0.55,
          startScale: coreStart, endScale: coreStart * (2.2 + t * 2),
        });
      }

      triggerShake((isSunImpact ? 0.25 : 0.05) + t * (isSunImpact ? 1.6 : 1.1));
      triggerScreenFlash(t, isSunImpact);
    }
    function updateExplosions(realDt) {
      for (let i = activeExplosions.length - 1; i >= 0; i--) {
        const ex = activeExplosions[i];
        ex.elapsed += realDt;
        const t = Math.min(1, ex.elapsed / ex.duration);
        const eased = 1 - (1 - t) * (1 - t); // ease-out, fast expansion then settle
        const scale = ex.startScale + (ex.endScale - ex.startScale) * eased;
        ex.sprite.scale.set(scale, scale, 1);
        ex.sprite.material.opacity = 1 - t;
        if (t >= 1) {
          scene.remove(ex.sprite);
          ex.sprite.material.dispose();
          activeExplosions.splice(i, 1);
        }
      }
    }
    // Approximates a body's current on-screen radius from its mesh's actual
    // geometry + scale, rather than tracking a separate visual-size field per
    // body type — works uniformly for planets, comets, and injected bodies.
    function visualRadiusOf(mesh) {
      const base = mesh.geometry?.parameters?.radius || 0.2;
      return base * mesh.scale.x;
    }

    // Sets a mesh's scale so its rendered radius equals either its normal
    // (exaggerated, hand-tuned) radius or its Real Size radius, depending on
    // the current toggle — geometryBaseR is the fixed radius baked into the
    // mesh's geometry at creation, exagR is the *current* exaggerated-mode
    // target (equal to geometryBaseR unless this body has grown via a
    // merge). Safe to call every frame; it's just a scale assignment.
    function applyBodyScale(mesh, geometryBaseR, exagR, radiusAU) {
      const target = stateRef.current.realSize ? realSizeR(radiusAU) : exagR;
      mesh.scale.setScalar(target / geometryBaseR);
    }
    // Same idea as applyBodyScale above, but for moons specifically — uses
    // realSizeMoonR's smaller floor instead of realSizeR's, so a real-size
    // moon never grows to match or swallow its real-size parent (see the
    // comment on REAL_SIZE_MOON_MIN_R in data/planets.js).
    // Exception: forceVisible moons (Phobos, Deimos) bypass the floor to stay
    // discoverable despite being cosmically tiny.
    function applyMoonScale(mesh, geometryBaseR, radiusAU, moonData) {
      let target;
      if (stateRef.current.realSize) {
        if (moonData?.forceVisible) {
          // Render at true scale without the floor, but with a small minimum so it's visible
          target = Math.max((radiusAU || 0) * REAL_SIZE_SCALE, 1e-9); // true size (forceVisible floor removed)
        } else {
          target = realSizeMoonR(radiusAU);
        }
      } else {
        target = geometryBaseR;
      }
      mesh.scale.setScalar(target / geometryBaseR);
    }

    // A moon's orbit is no longer flush with the global ecliptic: it tilts by
    // inclToEcliptic if the moon defines one explicitly (Triton, and every
    // irregular moon added for Jupiter/Saturn/Uranus/Neptune), otherwise by
    // its PARENT planet's own obliquity (real major moons overwhelmingly orbit
    // close to their planet's equatorial plane, so this is a real approximation,
    // not a placeholder — see the comment on MOONS in data/planets.js). A tilt
    // >90deg naturally produces retrograde motion (same convention used for
    // inclined PLANETS/COMETS elsewhere), so Triton needs no special-case flag.
    //
    // node/argPeri/inclLocal (all default 0, moon-only, NOT touching
    // PLANETS/COMETS/asteroids): real orbits aren't just tilted circles/ellipses
    // starting at the same angle — real trojan moons like Telesto/Calypso sit at
    // a genuine +/-60deg offset from Tethys, and pairs like Janus/Epimetheus have
    // a real relative phase, none of which "angle=0 for everyone at J2000" can
    // represent. These three add the other two Keplerian angles (Ω, ω) plus,
    // for moons WITHOUT an inclToEcliptic override, a real small local
    // inclination relative to the parent's own equatorial/Laplace plane (e.g.
    // Iapetus's real 7.6deg, vs. treating every regular moon as perfectly
    // equatorial). meanAnomaly0 (added at the mAngleDeg call sites, not here)
    // supplies the last missing piece — each moon's real starting phase at
    // J2000, since node+argPeri alone still leave every moon's CURRENT position
    // along its orbit assumed to be 0 at epoch, which is wrong on its own (e.g.
    // Janus's real M0 is 111.7deg, Epimetheus's is 197.2deg — a real ~85deg
    // head start neither node nor argPeri captures). All four default to 0,
    // and for a moon with inclToEcliptic set, orbitalRotationMatrix(0,
    // inclToEcliptic, 0) + a 0deg outer tilt is PROVABLY the same transform as
    // the old "flat orbit tilted once by inclToEcliptic" — verified
    // algebraically, not just spot-checked — so this is a pure superset: every
    // moon without these fields renders bit-for-bit as before, and only moons
    // given real orbital-element data get the correct richer shape and phase.
    //
    // ecc (default 0): most moons here have no `ecc` field and take this
    // default, which makes keplerPosition below produce the exact original
    // circular formula, bit-for-bit (verified: diff ~1e-16, float noise) —
    // nothing changes for any moon this wasn't added to. Moons that DO define
    // a real eccentricity instead go through keplerPosition — the same
    // Kepler's-equation solver already used for planets/comets, needing only
    // the orbit's own shape (e, a) and mean anomaly, not the parent's GM.
    /* ==========================================================================
       REAL SIZE MODE — MOON DISTANCES
       An earlier version placed moons with real gravity data (`orbitAU`) at
       their true orbital distance in Real Size mode, and left every moon
       without it (most of Jupiter/Saturn's catalog) on the old exaggerated
       `dist`. That put siblings on two incompatible coordinate systems —
       Io's real orbit converts to ~0.6 (Sun-radii units) while Metis, with
       no orbitAU, stayed at its exaggerated 1.843 — so Io rendered *inside*
       Metis's orbit despite orbiting far outside it in reality.
       Fixed properly this time: instead of converting individual moons,
       each PLANET gets one ratio (moonDistRatio, computed once below from
       whichever of its moons DO have real orbitAU — geometric mean of
       true-distance/visual-distance across them, or 1 if none exist) and
       that same ratio is applied to every one of its moons' visual `dist`,
       converted or not. Every moon of a planet shares one coordinate system
       this way, so relative order can't invert — at the cost of the
       converted moons no longer sitting at their *exact* individual true
       distance (they're on the planet's average ratio instead), which is
       the right trade: approximately-true-and-consistent beats
       exactly-true-for-some-and-wrong-relative-to-the-rest.
    ========================================================================== */
    function moonDisplayDist(pmMeta, visualDist) {
      if (!stateRef.current.realSize) return visualDist;
      const ratio = pmMeta.moonDistRatio ?? 1;
      const scaled = visualDist * ratio;
      // Floor at a small multiple of the parent's own (also real-size-shrunken)
      // radius, so the innermost moon can't render inside/on top of its parent
      // purely from the ratio being aggressive for a particular planet.
      const parentRealR = realSizeR(pmMeta.data.radiusAU || 0);
      return Math.max(scaled, parentRealR * 1.6);
    }

    // Rotates a vector about scene-Y (ecliptic north) by the planet's pole
    // azimuth — the second half of the planet-pole rotation Ry(az)*Rx(tilt)
    // (see poleOf in data/planets.js). az=0 is a no-op, so bodies without a
    // pole direction behave exactly as before.
    function rotateAboutY(v, azDeg) {
      if (!azDeg) return v;
      const w = (azDeg * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w);
      return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
    }
    function tiltedMoonPos(angleRad, dist, outerTiltDeg, ecc = 0, node = 0, argPeri = 0, inclLocal = 0, outerAzDeg = 0) {
      const { nu, r } = keplerPosition(angleRad, ecc, dist);
      const Q = orbitalRotationMatrix(node, inclLocal, argPeri);
      const { x: xL, y: yL, z: zL } = orbitalPosition(nu, r, Q);
      const ob = (outerTiltDeg * Math.PI) / 180;
      return rotateAboutY({ x: xL, y: yL * Math.cos(ob) - zL * Math.sin(ob), z: yL * Math.sin(ob) + zL * Math.cos(ob) }, outerAzDeg);
    }

    // Same idea as tiltedMoonPos, but for physics: returns both the real-AU
    // offset from the parent AND the instantaneous orbital velocity, assuming
    // a circular orbit at the moon's real period/distance (mirrors how
    // seedBody gives planets a real vis-viva velocity instead of zero — a
    // moon seeded with only its parent's velocity has no relative motion and
    // free-falls straight into the parent instead of orbiting it).
    //
    // ecc=0 AND node=0 AND argPeri=0 AND inclLocal=0 (every pre-existing moon,
    // and every moon this data wasn't added to) takes the original exact
    // analytic branch, untouched, bit-for-bit. Otherwise position comes from
    // tiltedMoonPos above (reusing it rather than duplicating the rotation
    // math); velocity comes from a tiny finite-difference step in MEAN
    // anomaly, which advances at the exact known constant rate
    // angularSpeedRadPerDay regardless of eccentricity or orbital orientation
    // — so, same as before, this needs no planet GM at all.
    function moonRelativeState(angleRad, angularSpeedRadPerDay, orbitAU, outerTiltDeg, ecc = 0, node = 0, argPeri = 0, inclLocal = 0, outerAzDeg = 0) {
      if (!ecc && !node && !argPeri && !inclLocal) {
        const i = (outerTiltDeg * Math.PI) / 180;
        const xFlat = Math.cos(angleRad) * orbitAU;
        const zFlat = -Math.sin(angleRad) * orbitAU;
        const vxFlat = -Math.sin(angleRad) * orbitAU * angularSpeedRadPerDay;
        const vzFlat = -Math.cos(angleRad) * orbitAU * angularSpeedRadPerDay;
        return {
          pos: rotateAboutY({ x: xFlat, y: -zFlat * Math.sin(i), z: zFlat * Math.cos(i) }, outerAzDeg),
          vel: rotateAboutY({ x: vxFlat, y: -vzFlat * Math.sin(i), z: vzFlat * Math.cos(i) }, outerAzDeg),
        };
      }
      const dt = 1e-4;
      const p1 = tiltedMoonPos(angleRad, orbitAU, outerTiltDeg, ecc, node, argPeri, inclLocal, outerAzDeg);
      const p2 = tiltedMoonPos(angleRad + angularSpeedRadPerDay * dt, orbitAU, outerTiltDeg, ecc, node, argPeri, inclLocal, outerAzDeg);
      return {
        pos: p1,
        vel: { x: (p2.x - p1.x) / dt, y: (p2.y - p1.y) / dt, z: (p2.z - p1.z) / dt },
      };
    }
    function updateMoons(pm, daysSinceJ2000) {
      if (!pm.moonGroup) return;
      pm.moonGroup.position.copy(pm.mesh.position);
      const parentPole = poleOf(pm.data ?? pm);
      pm.moons.forEach((mn) => {
        // Moons with real mass+orbitAU (Charon, Luna, the Galileans, etc.) are
        // separately tracked as their own body in nbody.bodies when Real Gravity
        // is on, with a real integrated position (including barycenter wobble
        // for pairs like Pluto/Charon) — this idealized Kepler-local position
        // would silently overwrite that correct position if it ran after it, or
        // get overwritten itself if it ran first. Rather than depend on which
        // array order happens to win, skip those moons here entirely whenever
        // real gravity is active; their own nbody entry positions them instead.
        if (stateRef.current.realGravity && mn.data.massSolar && mn.data.orbitAU) return;
        const mAngleDeg = ((mn.data.meanAnomaly0 ?? 0) + ((360 * daysSinceJ2000) / mn.data.periodDays) % 360 + 360) % 360;
        const mAngleRad = (mAngleDeg * Math.PI) / 180;
        // Ecliptic-frame moons (inclToEcliptic set) carry their own full
        // orientation already, so the outer tilt is 0 and inclToEcliptic
        // itself feeds the *local* rotation (see the equivalence note on
        // tiltedMoonPos). Laplace-frame moons (no inclToEcliptic) keep the
        // parent-obliquity outer tilt, plus their own small real local
        // inclination (inclLocal) if this moon defines one.
        const hasEcliptic = mn.data.inclToEcliptic !== undefined;
        const outerTiltDeg = hasEcliptic ? 0 : parentPole.tiltDeg;
        const outerAzDeg = hasEcliptic ? 0 : parentPole.azDeg;
        const inclLocalDeg = hasEcliptic ? mn.data.inclToEcliptic : (mn.data.inclLocal ?? 0);
        const pos = tiltedMoonPos(mAngleRad, moonDisplayDist(pm, mn.data.dist), outerTiltDeg, mn.data.ecc, mn.data.node, mn.data.argPeri, inclLocalDeg, outerAzDeg);
        mn.mesh.position.set(pos.x, pos.y, pos.z);
        applyMoonScale(mn.mesh, mn.data.r, mn.data.radiusAU, mn.data);
      });
    }

    // Tail rebuilt in world-space vertices every frame — tip at the nucleus, base
    // further along "away from the Sun" (validated: see chat). Length/opacity scale
    // with proximity to the Sun (rAU, real distance — not the compressed scene
    // radius), matching how real comet tails brighten and lengthen near perihelion
    // from increased outgassing, and fade far from the Sun.
    const TAIL_UP = new THREE.Vector3(0, 1, 0);
    const TAIL_RIGHT = new THREE.Vector3(1, 0, 0);
    const AU_KM = 149597870.7;
    const smallBodyByKey = {};
    SMALL_BODIES.forEach((p) => { smallBodyByKey[p.key] = p; });
    // Tail kinds (all schematic in length unless the body's data gives lengthKm):
    //  ion    gas tail: narrow, straight, points directly away from the Sun (comet tail article: "quite narrow and straight")
    //  dust   dust tail: broad, pushed by radiation pressure, bends back along the orbit (more at higher orbital speed)
    //  sodium sodium-gas tail (Phaethon, NEOWISE): very narrow and straight
    const TAIL_KINDS = {
      ion:    { color: "#5FA8FF", lenF: 1.0,  widF: 0.035, bend: 0 },
      dust:   { color: "#FFE0A0", lenF: 0.75, widF: 0.10,  bend: 1 },
      sodium: { color: "#FFB040", lenF: 0.6,  widF: 0.02,  bend: 0 },
    };
    const TAIL_SEGS = 24;
    function makeTailPart(kind) {
      const N = TAIL_SEGS, g = new THREE.BufferGeometry();
      const nv = 4 * (N + 1);
      const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = [];
      for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) { const a = k * 2 * (N + 1) + 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } // two crossed ribbons
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("color", new THREE.BufferAttribute(col, 3));
      g.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      return { kind, mesh, pos, col, rgb: new THREE.Color(TAIL_KINDS[kind].color) };
    }
    let comaTexture = null;
    function makeComaSprite() {
      if (!comaTexture) {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const ctx = c.getContext("2d"), gr = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.25, "rgba(200,225,255,0.35)"); gr.addColorStop(1, "rgba(150,190,255,0)");
        ctx.fillStyle = gr; ctx.fillRect(0, 0, 64, 64);
        comaTexture = new THREE.CanvasTexture(c);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: comaTexture, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      return sp;
    }
    const tailVhat = new THREE.Vector3();
    const fragTmp = new THREE.Vector3();
    // Piecewise-linear lookup in [[jd, value], ...] (held constant before the first and after the last key).
    function lerpTimeKeys(keys, jd) {
      if (jd <= keys[0][0]) return keys[0][1];
      for (let k = 1; k < keys.length; k++) if (jd <= keys[k][0]) { const u = (jd - keys[k - 1][0]) / (keys[k][0] - keys[k - 1][0]); return keys[k - 1][1] + u * (keys[k][1] - keys[k - 1][1]); }
      return keys[keys.length - 1][1];
    }
    // ---- Shoemaker-Levy 9: pieces placed relative to Jupiter (data/sl9.js, data/sl9tracks.js) ----
    // JPL's daily Jupiter-centred element tables (one per fragment, loaded lazily) exist for the fragments listed in SL9_TRACKS. A fragment
    // without a table gets an INTERPOLATED orbit: the elements of the two tabled fragments whose impact times bracket its own, weighted
    // by impact time (mean anomaly with wrap-around). Between table rows the nearest row's Kepler orbit is propagated (at most half a
    // day; a table's last row is 17 Jul 1994, so pieces that hit later are propagated up to 5 days). Tested (leave-one-out on the
    // supplied tables): position error up to about 27,000 km over the whole 1992-94 range, against the A-W gap of 14,000 km to 3 million km.
    let sl9Tracks = null;
    import("../data/sl9tracks.js").then((m) => { sl9Tracks = m.SL9_TRACKS; }).catch(() => { sl9Tracks = null; });
    const sl9Tmp = new THREE.Vector3(), sl9El = new Array(7), sl9El2 = new Array(7);
    const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
    function sl9TrackElems(rows, k, jd0, out) { // [e, a, incl, node, argPeri, M(deg) at epoch jd0+k, n(rad/day)]
      const R = rows[Math.min(k, rows.length - 1)];
      out[0] = R[1]; out[1] = R[2]; out[2] = R[3]; out[3] = R[4]; out[4] = R[5];
      out[5] = R[6] + (((R[7] * (jd0 + k - R[0])) * 180) / Math.PI); // brings a table that ended earlier to the same epoch
      out[6] = R[7];
    }
    function sl9Offset(sl, frag, jd, out) { // Jupiter-centred offset of a fragment at JD jd, in scene axes, AU
      const T = sl9Tracks, jd0 = T.G[0][0], k = Math.min(732, Math.max(0, Math.round(jd - jd0)));
      if (!sl.known) sl.known = sl.fragments.filter((f) => T[f.name]).sort((x, y) => x.impactJD - y.impactJD);
      let e;
      if (T[frag.name]) { sl9TrackElems(T[frag.name], k, jd0, sl9El); e = sl9El; }
      else {
        let lo = null, hi = null;
        for (const f of sl.known) { if (f.impactJD <= frag.impactJD) lo = f; else if (!hi) hi = f; }
        lo = lo || hi; hi = hi || lo;
        sl9TrackElems(T[lo.name], k, jd0, sl9El); sl9TrackElems(T[hi.name], k, jd0, sl9El2);
        const wt = lo === hi ? 0 : (frag.impactJD - lo.impactJD) / (hi.impactJD - lo.impactJD);
        for (let j = 0; j < 7; j++) sl9El[j] = j === 5 ? sl9El[5] + wt * wrapDeg(sl9El2[5] - sl9El[5]) : sl9El[j] + wt * (sl9El2[j] - sl9El[j]);
        e = sl9El;
      }
      const kp = keplerPosition((e[5] * Math.PI) / 180 + e[6] * (jd - (jd0 + k)), e[0], e[1]);
      const op = orbitalPosition(kp.nu, kp.r, orbitalRotationMatrix(e[3], e[2], e[4])); // km
      out.set(op.x, op.y, op.z).multiplyScalar(1 / AU_KM);
    }
    const sl9HitJD = Object.fromEntries(SL9_SITES.map((x) => [x.name, x.jd]));
    // ---- SL9 impact scars on Jupiter ----
    // One dark patch per fragment, a spherical cap lying on Jupiter's surface (child of Jupiter's mesh, so it scales with it in either size
    // mode). Position: the site's planetocentric latitude / System III longitude (data/sl9sites.js, derived and checked against fragment G)
    // turned into a direction by the IAU Jupiter frame at the CURRENT date every frame, then into the mesh's own axes, so the scar rides on
    // the true rotation of the planet whatever phase the drawn texture has (the texture is procedural; only its bands matter).
    // Look: the G-site structure from the Hubble description (central dark spot 2,500 km across, thin ring 7,500 km, thick outer ring whose inner
    // edge is 12,000 km across; solarviews.com / NASA Hubble captions); the outer edge (14,000 km) and the profile shape are my choices; all 21
    // scars use G's size because no per-fragment sizes were found. Timeline: appears over 3 hours after the crossing (my choice; the plume
    // was seen within minutes and the site within 1.5 hours), full strength for 30 days, then fades to nothing at 270 days ("lasted for
    // months": the numbers are my estimate). Untested visually.
    const SL9_SCAR_HALF_KM = 7000, JUPITER_MEAN_R_KM = 69911, SL9_SCAR_FULL_DAYS = 30, SL9_SCAR_GONE_DAYS = 270;
    let sl9Scars = null;
    const scarDir = new THREE.Vector3(), scarQ = new THREE.Quaternion(), scarY = new THREE.Vector3(0, 1, 0);
    function makeScarTexture() {
      const c = document.createElement("canvas"); c.width = 4; c.height = 256;
      const ctx = c.getContext("2d");
      // row 0 = centre of the scar, row 255 = outer edge (radius fraction f = row / 255 of 7,000 km)
      const prof = (f) => {
        const bump = (c0, w, a) => a * Math.max(0, 1 - Math.abs(f - c0) / w);
        return Math.min(0.95, Math.max(0.12 * (f < 0.95 ? 1 : 0), 0) + bump(0, 0.2, 0.85) + bump(0.54, 0.07, 0.6) + bump(0.91, 0.1, 0.55)) * (f > 0.97 ? Math.max(0, (1 - f) / 0.03) : 1);
      };
      for (let y = 0; y < 256; y++) { ctx.fillStyle = `rgba(38,24,18,${prof(y / 255).toFixed(3)})`; ctx.fillRect(0, y, 4, 1); }
      const t = new THREE.CanvasTexture(c); t.wrapS = THREE.ClampToEdgeWrapping; return t;
    }
    function updateSL9Scars(days) {
      const jm = planetMeshes.find((pm) => pm.data.key === "jupiter");
      if (!jm) return;
      if (!sl9Scars) {
        const tex = makeScarTexture(), ang = SL9_SCAR_HALF_KM / JUPITER_MEAN_R_KM, R = jm.data.r * 1.003;
        sl9Scars = SL9_SITES.map((site) => {
          const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
          const m = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 12, 0, Math.PI * 2, 0, ang), mat);
          m.visible = false; m.frustumCulled = false; jm.mesh.add(m);
          return { site, m, mat };
        });
      }
      const jd = days + 2451545.0, gone = absorbedPlanetKeys.has("jupiter");
      sl9Scars.forEach(({ site, m, mat }) => {
        const age = jd - site.jd;
        if (gone || age < 0 || age > SL9_SCAR_GONE_DAYS) { m.visible = false; return; }
        const rise = Math.min(1, age / (3 / 24));
        const fade = age <= SL9_SCAR_FULL_DAYS ? 1 : 1 - (age - SL9_SCAR_FULL_DAYS) / (SL9_SCAR_GONE_DAYS - SL9_SCAR_FULL_DAYS);
        mat.opacity = rise * fade;
        const v = jupiterSurfaceDirScene(site.lat, site.lon, jd);
        scarDir.set(v[0], v[1], v[2]).applyQuaternion(scarQ.copy(jm.mesh.quaternion).invert()); // into the mesh's own axes (its parent is the scene)
        m.quaternion.setFromUnitVectors(scarY, scarDir);
        m.visible = jm.mesh.visible;
      });
    }
    function updateSL9(cm, days) {
      const sl = cm.data.sl9, jd = days + 2451545.0, frs = sl.fragments;
      if (!sl9Tracks) { cm.mesh.visible = false; cm.tailMesh.visible = false; return; } // tables still loading
      const jm = planetMeshes.find((pm) => pm.data.key === "jupiter");
      const ud = cm.tailMesh.userData;
      if (!ud.sl9Pieces) {
        ud.sl9Pieces = frs.map((f, i) => {
          if (i === sl.gIndex) return null; // G is the main mesh
          const m = new THREE.Mesh(new THREE.SphereGeometry(cm.data.r, 16, 16), new THREE.MeshStandardMaterial({ color: cm.data.color, roughness: 0.9, emissive: new THREE.Color(cm.data.color), emissiveIntensity: 0.3 }));
          cm.tailMesh.add(m); return m;
        });
      }
      const jp = jm.mesh.position, rJ = jp.length();
      // Scene units per AU for the offsets. Normal mode: the local compression scale at Jupiter (about 19). Real Size mode: REAL_SIZE_SCALE (60),
      // the same scale the bodies' true radii use, so the fragments sit at their true distance from Jupiter's true-size sphere (with the local scale
      // they would sit about 3 times too close and the last ~3 Jupiter radii would be hidden inside the planet). In normal (enlarged) mode Jupiter
      // is drawn far larger than its true size, so the approach is mostly hidden inside it: KNOWN_ISSUES.md row 23.
      const k = stateRef.current.realSize ? REAL_SIZE_SCALE : rJ / sceneRInverse(rJ);
      cm.tailMesh.visible = true;
      // Jupiter swallowed by a Real Gravity collision: its fragments have nothing to orbit, so SL9 disappears with it.
      if (absorbedPlanetKeys.has("jupiter")) { cm.mesh.visible = false; cm.tailMesh.visible = false; return; }
      // cm.mesh (fragment G's sphere) is also the handle for SL9's label, picking and camera focus. Once G has hit, it must stay a valid handle
      // while other fragments are still flying, so it is kept 'visible' but made invisible (material.visible) and moved onto the first live fragment.
      let anchor = null, anyOn = false;
      frs.forEach((f, i) => {
        const m = i === sl.gIndex ? cm.mesh : ud.sl9Pieces[i];
        const on = jd >= cm.data.startJD && jd < (sl9HitJD[f.name] ?? f.impactJD); // ends at the surface crossing (sl9sites.js), ~40 min before the listed time
        if (m !== cm.mesh) m.visible = on;
        if (!on) return;
        anyOn = true;
        sl9Offset(sl, f, jd, sl9Tmp);
        m.position.copy(jp).addScaledVector(sl9Tmp, k);
        if (m !== cm.mesh) { m.scale.copy(cm.mesh.scale); if (!anchor) anchor = m; }
        else anchor = cm.mesh;
      });
      const gOn = jd >= cm.data.startJD && jd < (sl9HitJD[frs[sl.gIndex].name] ?? frs[sl.gIndex].impactJD);
      cm.mesh.visible = anyOn;
      cm.mesh.material.visible = gOn;
      if (anyOn && !gOn && anchor) cm.mesh.position.copy(anchor.position);
    }
    function updateCometTail(cm, rAU, days, vel) {
      const d = smallBodyByKey[cm.data.key] || cm.data;
      if (cm.data.asteroid) {
        // Asteroids have no tail, except the active ones (data.tail), shown only inside their window / distance limit.
        const t = cm.data.tail;
        const on = t && (!t.window || (days >= t.window[0] && days <= t.window[1])) && (t.maxAU === undefined || rAU <= t.maxAU);
        cm.tailMesh.visible = !!on;
        if (!on) return;
      }
      const pos = cm.mesh.position;
      if (pos.length() < 1e-6) return; // degenerate (exactly at the Sun)
      const away = pos.clone().normalize();
      const reference = Math.abs(away.y) < 0.9 ? TAIL_UP : TAIL_RIGHT;
      const basis1 = new THREE.Vector3().crossVectors(away, reference).normalize();
      const basis2 = new THREE.Vector3().crossVectors(away, basis1).normalize();
      // Direction of motion: the integrated velocity under Real Gravity, otherwise from the Kepler elements.
      if (vel) tailVhat.set(vel.x, vel.y, vel.z);
      else if (d.periodDays || d.hyperbolic) {
        const { nu } = keplerPosition(bodyMeanRad(d, days), d.e, d.aAU);
        const v = orbitalVelocity(nu, d.e, Math.sqrt(GM_SUN * Math.abs(d.aAU * (1 - d.e * d.e))), orbitalRotationMatrix(d.node, d.incl, d.argPeri));
        tailVhat.set(v.x, v.y, v.z);
      } else tailVhat.set(0, 0, 0);
      tailVhat.normalize();
      // speed / circular speed at this distance, from vis-viva: v^2/vc^2 = 2 - r/a. More sweep when moving fast.
      const kappa = 0.6 * Math.min(1.6, Math.sqrt(Math.max(2 - (d.hyperbolic ? -1 : 1) * rAU / (d.aAU || rAU), 0.1))); // vis-viva: v^2/vc^2 = 2 - r/a (a < 0 when hyperbolic)
      // ACTIVITY: one law for every small body. f = Q(r)/Q(perihelion), where Q = q1 * r^p is the gas production
      // rate, fitted separately before and after perihelion where a source exists (tail.activity = { pre: {q1, p},
      // post: {q1, p} }; e.g. Hale-Bopp and Encke from the SOHO/SWAN survey, Combi et al. 2019). Bodies with no
      // sourced law use a symmetric inverse-square default (Q ~ r^-2, which the water-production literature gives
      // for inside ~1 AU). "episodic" bodies (Gault) are simply on (f = 1) inside their date window.
      // Length, brightness and coma size are tied to f by my schematic mapping (length ~ f, brightness ~ sqrt f,
      // coma radius ~ sqrt f); only Q(r) itself is sourced.
      const outbound = tailVhat.dot(away) > 0;
      const act0 = cm.data.tail?.activity;
      let f = 1, lenScale = 1;
      if (act0 && act0 !== "episodic") {
        const pre = act0?.pre ?? { q1: 1, p: -2 }, post = act0?.post ?? pre;
        const qAU = Math.max(d.aAU ? periAU(d) : rAU, 1e-3);
        const peak = Math.max(pre.q1 * Math.pow(qAU, pre.p), post.q1 * Math.pow(qAU, post.p));
        const side = outbound ? post : pre;
        f = Math.min(1, (side.q1 * Math.pow(rAU, side.p)) / peak);
        // Schematic lengths scale with the sourced absolute output, so a weak comet (Encke, Q ~1e29) is drawn
        // smaller than a strong one (Hale-Bopp, ~1.7e31): lenScale = (Q_peak / 1e30)^0.3, clamped to 0.15..1.5.
        lenScale = Math.min(1.5, Math.max(0.15, Math.pow(peak / 1e30, 0.3)));
      } else if (!act0) {
        const qAU0 = Math.max(d.aAU ? periAU(d) : rAU, 1e-3);
        f = Math.min(1, Math.pow(rAU / qAU0, -2));
      }
      // SECULAR FADE (optional): tail.fade = [[jd, factor], ...] or { pre: [...], post: [...] } multiplies the activity
      // f by a time-dependent factor, so a comet can lose its tail over the years (Encke, Wilson-Harrington).
      const fadeCfg = cm.data.tail?.fade;
      if (fadeCfg) { const ks = Array.isArray(fadeCfg) ? fadeCfg : (outbound ? fadeCfg.post : fadeCfg.pre); if (ks) f *= lerpTimeKeys(ks, days + 2451545.0); }
      const L0 = cm.data.r * 14 * 3 * f * lenScale;
      const sc = sceneR(rAU * 1.001) - sceneR(rAU);
      const unitsPerKm = sc > 0 ? sc / (rAU * 0.001 * AU_KM) : 0; // local scene units per real km
      const intensity = Math.min(1, 0.25 + 0.75 * Math.sqrt(f));
      const N = TAIL_SEGS, P = new THREE.Vector3(), dir = new THREE.Vector3(), off = new THREE.Vector3();
      // Sourced length(s) in km (tail.lengthKm). A kind with no sourced length is sized from the sourced one by the
      // schematic kind ratios (ion 1.0 : dust 0.75 : sodium 0.6), a visual choice. Sourced lengths apply at
      // perihelion (f = 1) and scale with f elsewhere.
      const tcfg = cm.data.tail;
      const anchorKind = tcfg?.lengthKm ? Object.keys(tcfg.lengthKm)[0] : null;
      const showTail = f >= 0.003; // too inactive to draw
      // Dated outburst (17P/Holmes only): tail.outburst = { startJD, endJD, color, peakMag, comaKm: [[jd, km]...], mag: [[jd, mag]...] }.
      // Inside the window the tail is hidden and a large coma is drawn: diameter and brightness interpolate
      // linearly between the keyframes; brightness from magnitude as 10^(-0.4 (m - peakMag)).
      const ob = tcfg?.outburst, jdNow = days + 2451545.0;
      const obActive = !!ob && jdNow >= ob.startJD && jdNow <= ob.endJD;
      const lerpKeys = (keys, jd) => {
        if (jd <= keys[0][0]) return keys[0][1];
        for (let k = 1; k < keys.length; k++) if (jd <= keys[k][0]) { const t = (jd - keys[k - 1][0]) / (keys[k][0] - keys[k - 1][0]); return keys[k - 1][1] + t * (keys[k][1] - keys[k - 1][1]); }
        return keys[keys.length - 1][1];
      };
      Object.values(cm.tailMesh.userData.parts || {}).forEach((part) => {
        const K = TAIL_KINDS[part.kind];
        let realKm = tcfg?.lengthKm?.[part.kind];
        if (!realKm && anchorKind) realKm = (tcfg.lengthKm[anchorKind] * K.lenF) / TAIL_KINDS[anchorKind].lenF;
        const L = realKm && unitsPerKm ? realKm * unitsPerKm * f : L0 * K.lenF * (cm.data.asteroid ? 0.6 : 1);
        part.mesh.visible = showTail && !obActive;
        P.copy(pos);
        for (let i = 0; i <= N; i++) {
          const s = i / N, w = L * K.widF * (0.25 + s), fade = Math.pow(1 - s, 1.5) * intensity * 0.6;
          for (let k = 0; k < 2; k++) {
            const bas = k === 0 ? basis1 : basis2, o = (k * 2 * (N + 1) + 2 * i) * 3;
            off.copy(bas).multiplyScalar(w);
            part.pos[o] = P.x + off.x; part.pos[o + 1] = P.y + off.y; part.pos[o + 2] = P.z + off.z;
            part.pos[o + 3] = P.x - off.x; part.pos[o + 4] = P.y - off.y; part.pos[o + 5] = P.z - off.z;
            for (let q = 0; q < 2; q++) { part.col[o + q * 3] = part.rgb.r * fade; part.col[o + q * 3 + 1] = part.rgb.g * fade; part.col[o + q * 3 + 2] = part.rgb.b * fade; }
          }
          if (i < N) { dir.copy(away).addScaledVector(tailVhat, -kappa * K.bend * s).normalize(); P.addScaledVector(dir, L / N); }
        }
        part.mesh.geometry.attributes.position.needsUpdate = true;
        part.mesh.geometry.attributes.color.needsUpdate = true;
      });
      // Fragments (tail.fragments.timeline = [[jd, count]...]): after each date that many pieces are drawn, drifting apart along the orbit.
      const frg = tcfg?.fragments;
      if (frg) {
        const ud = cm.tailMesh.userData;
        ud.frags = ud.frags || [];
        let nFrag = 0;
        frg.timeline.forEach(([jd, n]) => { if (jdNow >= jd) nFrag = n; });
        const firstJD = frg.timeline[0][0], since = Math.max(0, jdNow - firstJD);
        while (ud.frags.length < Math.max(0, nFrag - 1)) {
          const m = new THREE.Mesh(new THREE.SphereGeometry(cm.data.r * 0.45, 16, 16), new THREE.MeshStandardMaterial({ color: cm.data.color, roughness: 0.9, emissive: new THREE.Color(cm.data.color), emissiveIntensity: 0.3 }));
          cm.tailMesh.add(m); ud.frags.push(m);
        }
        // Real Size: the nucleus is drawn at its true (tiny) size, so its pieces and their schematic spacing shrink by the same factor
        // (otherwise the pieces stay at the enlarged-mode size, thousands of times bigger than the nucleus they came from).
        const sizeK = stateRef.current.realSize && d.radiusAU ? realSizeR(d.radiusAU) / cm.data.r : 1;
        const spacing = cm.data.r * sizeK * Math.min(0.8 + 0.06 * since, 300); // schematic: no separation distances were found. Grows without the old 60-day stop; capped at 300 nucleus radii only to keep the pieces in view
        ud.frags.forEach((m, i) => {
          m.visible = nFrag > 0 && i < nFrag - 1;
          const dk = cm.dissolveK ?? 1; // dissolving comets (Lovejoy, ISON): the pieces shrink and flicker like a dying firecracker
          m.scale.setScalar(sizeK * (dk < 1 ? Math.max(dk, 0.02) * (0.7 + 0.3 * Math.sin(i * 2.1 + jdNow * 60)) : 1));
          const slot = Math.floor(i / 2) + 1, sign = i % 2 === 0 ? 1 : -1;
          // Pieces with their own orbit (tail.fragments.orbits[i], e.g. 1882 fragments B-D) are placed on it, so they truly
          // separate over time; while that real separation is smaller than the schematic spacing, the schematic spacing is used.
          const orb = frg.orbits?.[i];
          let placed = false;
          if (orb && m.visible) {
            const mDeg = (((orb.l0 - orb.node - orb.argPeri + (360 * (jdNow - 2451545.0)) / orb.periodDays) % 360) + 360) % 360;
            const kp = keplerPosition((mDeg * Math.PI) / 180, orb.e, orb.aAU);
            orb._Q = orb._Q || orbitalRotationMatrix(orb.node, orb.incl, orb.argPeri);
            const op = orbitalPosition(kp.nu, kp.r, orb._Q);
            const sc2 = sceneR(kp.r) / kp.r;
            fragTmp.set(op.x * sc2, op.y * sc2, op.z * sc2);
            if (fragTmp.distanceTo(pos) > slot * spacing) { m.position.copy(fragTmp); placed = true; }
          }
          if (!placed) {
            // Along the orbit, plus a sideways drift that fans the pieces out of a single line (each piece gets its own cross direction and
            // sign; 0.35 of its along-track distance). Schematic: the real separation speeds of West's pieces were not found.
            const cross = i % 3 === 0 ? basis1 : i % 3 === 1 ? basis2 : off.copy(basis1).add(basis2).normalize();
            const side = (i % 4 < 2 ? 1 : -1) * 0.35 * slot * spacing;
            m.position.copy(pos).addScaledVector(tailVhat, sign * slot * spacing).addScaledVector(cross, side);
          }
        });
      }
      const coma = cm.tailMesh.userData.coma;
      if (coma && obActive) {
        coma.visible = true; coma.position.copy(pos);
        coma.scale.setScalar(lerpKeys(ob.comaKm, jdNow) * unitsPerKm);
        coma.material.color.set(ob.color);
        coma.material.opacity = Math.min(1, Math.pow(10, -0.4 * (lerpKeys(ob.mag, jdNow) - ob.peakMag)));
      } else if (coma) { coma.material.color.set("#FFFFFF"); coma.visible = showTail; coma.position.copy(pos); coma.scale.setScalar(tcfg?.comaKm && unitsPerKm ? 2 * tcfg.comaKm * unitsPerKm * Math.sqrt(f) : cm.data.r * 6 * Math.sqrt(3 * f)); coma.material.opacity = Math.min(1, 0.3 + 0.7 * Math.sqrt(f)); }
    }

    const planetMeshes = [];
    PLANETS.forEach((p, i) => {
      const Q = orbitalRotationMatrix(p.node, p.incl, p.argPeri);
      { const ring = makeOrbitRing(p.aAU, p.e || 0, Q, true); ring.userData.key = p.key; orbitGroup.add(ring); }

      const geo = new THREE.SphereGeometry(p.r, 40, 40);
      const mat = new THREE.MeshStandardMaterial({
        map: makePlanetTexture(p.color, !!p.bands),
        roughness: 0.95, metalness: 0.02,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.key = p.key;
      mesh.userData.kind = "planet";
      mesh.position.set(p.dist, 0, 0); // corrected on first animate() frame from the simulated date
      planetGroup.add(mesh);

      let simpleRingGroup = null;
      if (p.ring) {
        simpleRingGroup = makeSimpleRingBands(p.ring, p.r, p);
        // Sibling of mesh, not a child of it — a ring's plane needs to stay
        // fixed in space while the planet spins beneath it. Parenting it to
        // mesh directly used to drag the ring's tilt frame around with the
        // planet's own day/night spin (mesh.rotation.y below): the tilt
        // *angle* doesn't change, but the tilt *direction* precesses,
        // visible as a slow wave/wobble in the ring — worst on fast
        // rotators like Jupiter. Position/scale are kept in sync by hand
        // every frame in the ringBodies loop further down.
        planetGroup.add(simpleRingGroup);
      }

      planetMeshes.push({ mesh, data: p, Q, moons: [], simpleRingGroup, particleRing: null });
    });

    // ---- dwarf planets (real 3D orbital elements now — inclination/node are actual
    // physics via orbitalPosition, not a cosmetic rotated wrapper group like before) ----
    const dwarfMeshes = [];
    DWARF_PLANETS.forEach((p) => {
      const Q = orbitalRotationMatrix(p.node, p.incl, p.argPeri);
      { const ring = makeOrbitRing(p.aAU, p.e || 0, Q, true); ring.userData.key = p.key; orbitGroup.add(ring); }

      const geo = new THREE.SphereGeometry(p.r, 32, 32);
      const mat = new THREE.MeshStandardMaterial({
        map: makePlanetTexture(p.color, false),
        roughness: 0.95, metalness: 0.02,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.key = p.key;
      mesh.userData.kind = "dwarf";
      mesh.position.set(p.dist, 0, 0);
      planetGroup.add(mesh);

      let simpleRingGroup = null;
      if (p.ring) {
        simpleRingGroup = makeSimpleRingBands(p.ring, p.r, p);
        // See the matching comment in the PLANETS loop above — sibling of
        // mesh, kept in sync by hand, so the ring doesn't spin with the planet.
        planetGroup.add(simpleRingGroup);
      }

      dwarfMeshes.push({ mesh, data: p, Q, moons: [], simpleRingGroup, particleRing: null });
    });

    // Bodies with a ring, regardless of planet/dwarf — driven by the per-frame
    // lazy tier-swap check in animate() below, not built upfront.
    const ringBodies = [...planetMeshes, ...dwarfMeshes].filter((b) => b.data.ring);
    // Rendering meta objects (as opposed to physics nbody state) for every
    // planet/dwarf-planet, needed for their moonDistRatio (see
    // moonDisplayDist) when placing gravity-tracked moons each frame in
    // Real Gravity mode.
    const allParentMeshMeta = [...planetMeshes, ...dwarfMeshes];

    // ---- moon systems (own group per planet so a moon's orbit tracks its planet each frame) ----
    // Runs for both regular planets AND dwarf planets — dwarf-planet moons (Charon,
    // Dysnomia, MK2, Hi'iaka/Namaka, Weywot, Vanth, Xiangliu, Actaea) were previously
    // omitted here entirely (this loop only covered planetMeshes), so despite being
    // fully defined in MOONS and despite Charon having correct mass/velocity physics,
    // none of them were ever built as meshes, rendered, or reachable by the gravity
    // sim in this scene — a real gap, not just a data issue.
    const allMoonMeshes = [];
    [...planetMeshes, ...dwarfMeshes].forEach((pm) => {
      const moonDefs = MOONS[pm.data.key];
      if (!moonDefs) return;
      const moonGroup = new THREE.Group();
      scene.add(moonGroup);
      pm.moonGroup = moonGroup;

      // LOD for systems with a long tail of small/provisional moons (Jupiter,
      // Saturn): major moons (see isMajorMoon in data/planets.js) always
      // render, same as before this was added. Minor moons start hidden and
      // both excluded from raycasting (see pick() below) and only reveal —
      // mesh, orbit ring, and click target together — once the camera gets
      // close enough to THIS planet specifically to make the deeper cuts
      // worth showing; distance-band hysteresis (revealAt/hideAt) matches the
      // existing ring-particle LOD just below in this same effect. The
      // threshold is scaled to the planet's own outermost MAJOR moon, so the
      // reveal naturally happens once that major moon system is already
      // resolvable, not at some arbitrary fixed distance.
      const majorDists = moonDefs.filter(isMajorMoon).map((md) => md.dist);
      const outerMajorDist = majorDists.length ? Math.max(...majorDists) : 1;
      pm.moonRevealAt = outerMajorDist * 4;
      pm.moonHideAt = outerMajorDist * 5.5;
      pm.moonsRevealed = false;

      // Real Size mode's moon-distance ratio (see moonDisplayDist above) —
      // geometric mean of true-distance/visual-distance across whichever of
      // this planet's moons have real orbitAU data, so a planet with several
      // calibration moons isn't thrown off by any one of them having an
      // unusually generous/tight visual `dist`. Planets with no such moons
      // (no measured mass for any of their moons) fall back to a ratio of 1
      // — Real Size mode simply doesn't adjust their moon distances, rather
      // than fabricating a ratio with zero real data behind it.
      const calibrationMoons = moonDefs.filter((md) => md.orbitAU);
      if (calibrationMoons.length) {
        const logRatios = calibrationMoons.map((md) => Math.log((md.orbitAU * REAL_SIZE_SCALE) / md.dist));
        pm.moonDistRatio = Math.exp(logRatios.reduce((a, b) => a + b, 0) / logRatios.length);
      } else {
        pm.moonDistRatio = 1;
      }

      moonDefs.forEach((md) => {
        // Ring shape/orientation must match tiltedMoonPos's pipeline exactly,
        // or the drawn path and the moon's actual position visibly diverge —
        // this used to be JUST a single-axis tilt (fine back when no moon had
        // real node/argPeri/eccentricity), but now that nearly every moon in
        // this dataset carries real orbital elements, a flat-tilted-circle
        // ring is flatly wrong for almost all of them: same two-stage
        // composition as tiltedMoonPos — a local rotation (node, inclLocal,
        // argPeri) baked into the ring geometry itself via Q, then the same
        // single outer-tilt (ecliptic-frame moons: 0, already fully oriented;
        // Laplace-frame moons: parent obliquity) applied after, on top.
        const hasEcliptic = md.inclToEcliptic !== undefined;
        const ringPole = poleOf(pm.data);
        const outerTiltDeg = hasEcliptic ? 0 : ringPole.tiltDeg;
        const inclLocalDeg = hasEcliptic ? md.inclToEcliptic : (md.inclLocal ?? 0);
        const Q = orbitalRotationMatrix(md.node ?? 0, inclLocalDeg, md.argPeri ?? 0);
        const ring = makeOrbitRing(md.dist, md.ecc ?? 0, Q, false);
        ring.rotation.order = "YXZ"; // Ry(azimuth) after Rx(tilt), same as the moon positions
        ring.rotation.x = (outerTiltDeg * Math.PI) / 180;
        ring.rotation.y = hasEcliptic ? 0 : (ringPole.azDeg * Math.PI) / 180;
        moonGroup.add(ring);

        const geo = new THREE.SphereGeometry(md.r, 24, 24);
        const mat = new THREE.MeshStandardMaterial({
          map: makePlanetTexture(md.color, false),
          roughness: 0.95, metalness: 0.02,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData.key = md.key;
        mesh.userData.kind = "moon";
        mesh.position.set(md.dist, 0, 0);
        moonGroup.add(mesh);

        const isMajor = isMajorMoon(md);
        if (!isMajor) { mesh.visible = false; ring.visible = false; }

        const entry = { mesh, ring, data: md, parentKey: pm.data.key, pmMeta: pm, isMajor };
        pm.moons.push(entry);
        allMoonMeshes.push(entry);
      });
    });

    // Recomputes every moon orbit ring's geometry against the CURRENT Real
    // Size state, mirroring exactly what updateMoons()/moonDisplayDist() does
    // for the moon meshes themselves every frame — see the comment on
    // computeOrbitRingPoints above. Each ring's own Q (node/inclLocal/argPeri
    // rotation, baked in at creation) and outer ecliptic/obliquity tilt
    // (ring.rotation.x, also set once at creation) are unaffected by Real
    // Size and don't need recomputing — only the ring's radius (via `a`)
    // changes, exactly as moonDisplayDist() scales a moon's dist, not its
    // inclination or phase. Wired to realSizeChangeRef below (not called
    // every frame — a moon ring's shape doesn't change except on the toggle).
    function repositionMoonRings() {
      allMoonMeshes.forEach((entry) => {
        const p = entry.ring.userData.ringParams;
        if (!p) return;
        const dist = moonDisplayDist(entry.pmMeta, entry.data.dist);
        entry.ring.geometry.setFromPoints(computeOrbitRingPoints(dist, p.e, p.Q, false));
      });
    }
    realSizeChangeRef.current = () => { repositionMoonRings(); };
    if (realSize) realSizeChangeRef.current();

    // ---- comets (own tail geometry each, rebuilt in world-space vertices every
    // frame -- see chat for why: sidesteps any geometry-axis-convention risk by
    // never relying on an implicit rotation, every tail vertex is explicitly
    // computed from "away from the Sun" directly) ----
    const cometMeshes = [];
    SMALL_BODIES.forEach((p) => {
      const Q = orbitalRotationMatrix(p.node, p.incl, p.argPeri);
      const cometOrbitRing = p.noRing ? null : makeOrbitRing(p.aAU, p.e || 0, Q, true);
      if (cometOrbitRing) { cometOrbitRing.userData.key = p.key; orbitGroup.add(cometOrbitRing); } // noRing: Shoemaker-Levy 9 orbits Jupiter, no heliocentric ring

      const geo = p.asteroid || p.shape ? makeSmallBodyGeometry(p) : new THREE.SphereGeometry(p.r, 24, 24);
      const mat = p.asteroid
        ? new THREE.MeshStandardMaterial({ map: makePlanetTexture(p.color, false), roughness: 0.95, metalness: 0.02 }) // bare rock: no self-lit glow
        : new THREE.MeshStandardMaterial({
          map: makePlanetTexture(p.color, false),
          roughness: 0.5, metalness: 0.05,
          emissive: new THREE.Color(p.color), emissiveIntensity: 0.35, // icy, slightly self-lit look
        });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.key = p.key;
      mesh.userData.kind = p.asteroid ? "asteroid" : "comet";
      mesh.position.set(p.dist, 0, 0);
      planetGroup.add(mesh);

      // Tail group: one ribbon per tail kind (gas/ion, dust, sodium) plus a coma sprite. Purely visual: no mass, not in the simulation.
      const tailMesh = new THREE.Group();
      tailMesh.userData.parts = {};
      (p.tail?.kinds ?? (p.asteroid ? [] : ["ion", "dust"])).forEach((k) => { const part = makeTailPart(k); tailMesh.add(part.mesh); tailMesh.userData.parts[k] = part; });
      if (p.tail?.coma ?? !p.asteroid) { const coma = makeComaSprite(); tailMesh.add(coma); tailMesh.userData.coma = coma; }
      tailMesh.visible = !p.asteroid;
      scene.add(tailMesh);

      cometMeshes.push({ mesh, data: p, Q, tailMesh, orbitRing: cometOrbitRing });
    });

    // ---- asteroid systems: flat ring discs (Chariklo, Chiron) and moons (Dimorphos, Dactyl, Menoetius) ----
    // Rings are plain visual discs in the body's equatorial plane (no particles; nothing disturbs them here).
    // Moons use the Saturn-style LOD: hidden until the camera is close enough to separate them from the parent
    // (then the pair reads as one body), and in Real Size mode hidden if their true size is below the size floor.
    // Moons carry no mass in the main simulation (the parent carries the system's mass), so they cannot shrink time steps.
    const asteroidSystems = [];
    const ASTEROID_MOON_REVEAL = 25, ASTEROID_MOON_HIDE = 32; // x the moon system's outer orbit distance
    function makeAsteroidRing(p) {
      const parKm = p.radiusAU / kmToAU(1), k = p.r / parKm;
      const g = new THREE.Group();
      p.ring.bands.forEach((b) => {
        const w = Math.max(b.widthKm, 0.02 * parKm); // never thinner than 2% of the body's radius, so it can be seen
        const geo = new THREE.RingGeometry((b.km - w / 2) * k, (b.km + w / 2) * k, 96);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({ color: "#C9BFB0", transparent: true, opacity: b.opacity, side: THREE.DoubleSide, depthWrite: false });
        g.add(new THREE.Mesh(geo, mat));
      });
      if (p.poleTilt !== undefined) { // equatorial plane; bodies with no known pole keep the ecliptic plane
        const t = (p.poleTilt * Math.PI) / 180, a = (p.poleAzimuth * Math.PI) / 180;
        g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.sin(t) * Math.sin(a), Math.cos(t), Math.sin(t) * Math.cos(a)));
      }
      scene.add(g);
      return g;
    }
    cometMeshes.forEach((cm) => {
      const p = cm.data;
      if (!p.asteroid) return;
      const moonDefs = MOONS[p.key] || [];
      if (!moonDefs.length && !p.ring) return;
      const sys = { data: p, mesh: cm.mesh, moons: [], moonGroup: null, ringGroup: null, moonsRevealed: false, moonDistRatio: 1 };
      if (p.ring) sys.ringGroup = makeAsteroidRing(p);
      if (moonDefs.length) {
        sys.moonGroup = new THREE.Group();
        scene.add(sys.moonGroup);
        const logRatios = moonDefs.map((md) => Math.log((md.orbitAU * REAL_SIZE_SCALE) / md.dist));
        sys.moonDistRatio = Math.exp(logRatios.reduce((a, b) => a + b, 0) / logRatios.length);
        moonDefs.forEach((md) => {
          const Q = orbitalRotationMatrix(md.node ?? 0, md.inclLocal ?? 0, md.argPeri ?? 0);
          const ring = makeOrbitRing(md.dist, md.ecc ?? 0, Q, false);
          const pole = poleOf(p);
          ring.rotation.order = "YXZ";
          ring.rotation.x = (pole.tiltDeg * Math.PI) / 180;
          ring.rotation.y = (pole.azDeg * Math.PI) / 180;
          if (md.baryFrac) ring.scale.setScalar(1 - md.baryFrac); // path around the pair's centre of mass
          sys.moonGroup.add(ring);
          const mesh = new THREE.Mesh(makeSmallBodyGeometry(md), new THREE.MeshStandardMaterial({ map: makePlanetTexture(md.color, false), roughness: 0.95, metalness: 0.02 }));
          mesh.userData.key = md.key;
          mesh.userData.kind = "moon";
          sys.moonGroup.add(mesh);
          mesh.visible = false; ring.visible = false;
          const entry = { mesh, ring, data: md, parentKey: p.key, pmMeta: sys, isMajor: false };
          sys.moons.push(entry);
          allMoonMeshes.push(entry);
        });
      }
      asteroidSystems.push(sys);
    });
    const astSysCenter = new THREE.Vector3();
    const lockN = new THREE.Vector3(), lockX = new THREE.Vector3(), lockY = new THREE.Vector3(), lockZ = new THREE.Vector3(), lockM = new THREE.Matrix4();
    function updateAsteroidSystems(days) {
      const st = stateRef.current;
      const globalShow = st.showMoons !== false && !st.majorMoonsOnly;
      asteroidSystems.forEach((sys) => {
        const shown = sys.mesh.visible;
        if (sys.ringGroup) {
          sys.ringGroup.visible = shown;
          sys.ringGroup.position.copy(sys.mesh.position);
          sys.ringGroup.scale.setScalar(sys.mesh.scale.x);
        }
        if (!sys.moonGroup) return;
        astSysCenter.copy(sys.mesh.position); // system centre as placed by the simulation this frame
        sys.moonGroup.position.copy(astSysCenter);
        const pole = poleOf(sys.data);
        let outer = 0;
        sys.moons.forEach((mn) => {
          const md = mn.data;
          const dd = moonDisplayDist(sys, md.dist);
          if (dd > outer) outer = dd;
          const ang = ((((md.meanAnomaly0 ?? 0) + ((360 * days) / md.periodDays) % 360) % 360) + 360) % 360;
          const pos = tiltedMoonPos((ang * Math.PI) / 180, dd, pole.tiltDeg, md.ecc, md.node, md.argPeri, md.inclLocal ?? 0, pole.azDeg);
          const f = md.baryFrac || 0; // the parent sits opposite the moon around the centre of mass
          mn.mesh.position.set(pos.x * (1 - f), pos.y * (1 - f), pos.z * (1 - f));
          if (f) sys.mesh.position.set(astSysCenter.x - pos.x * f, astSysCenter.y - pos.y * f, astSysCenter.z - pos.z * f);
          applyMoonScale(mn.mesh, md.r, md.radiusAU, undefined);
          if (md.locked) {
            // Tidal lock (Dimorphos, Menoetius; Patroclus too via lockParent): the longest axis (local x) points at the partner and
            // the shortest axis (local y) stays normal to the orbit, so the body turns once per orbit and always shows the same side.
            const pn = tiltedMoonPos(((ang + 1) * Math.PI) / 180, dd, pole.tiltDeg, md.ecc, md.node, md.argPeri, md.inclLocal ?? 0, pole.azDeg);
            lockN.set(pos.y * pn.z - pos.z * pn.y, pos.z * pn.x - pos.x * pn.z, pos.x * pn.y - pos.y * pn.x).normalize();
            lockX.copy(sys.mesh.position).sub(mn.mesh.position).normalize(); // toward the parent
            lockY.copy(lockN).addScaledVector(lockX, -lockN.dot(lockX)).normalize();
            lockZ.crossVectors(lockX, lockY);
            lockM.makeBasis(lockX, lockY, lockZ);
            mn.mesh.quaternion.setFromRotationMatrix(lockM);
            if (md.lockParent) { // the parent faces the moon: x toward the moon, same orbit normal
              lockX.negate(); lockZ.crossVectors(lockX, lockY);
              lockM.makeBasis(lockX, lockY, lockZ);
              sys.mesh.quaternion.setFromRotationMatrix(lockM);
            }
          }
        });
        const camDist = camera.position.distanceTo(astSysCenter);
        if (camDist < outer * ASTEROID_MOON_REVEAL && !sys.moonsRevealed) sys.moonsRevealed = true;
        else if (camDist > outer * ASTEROID_MOON_HIDE && sys.moonsRevealed) sys.moonsRevealed = false;
        sys.moons.forEach((mn) => {
          const floored = st.realSize && mn.data.radiusAU * REAL_SIZE_SCALE < realSizeMoonR(mn.data.radiusAU) * 0.9999;
          const vis = globalShow && shown && sys.moonsRevealed && !floored;
          mn.mesh.visible = vis;
          mn.ring.visible = vis;
        });
      });
    }

    // ---- asteroid belt (decorative — instanced low-poly rocks, not individually simulated orbits) ----
    // BELT_INNER/OUTER are real AU (the main belt's actual ~2.1-3.3 AU span),
    // matching the 2.96 AU center the click zone below already uses — this
    // used to be two flat scene-unit constants (19.6/23.2) left over from
    // before AU_SCENE_SCALE was bumped 15\u219260, which put the visible dust
    // cloud inside Mercury's orbit instead of between Mars and Jupiter, not
    // even overlapping its own (correctly AU-based) click zone. Each
    // instance's raw (rAU, theta, yFactor, scale) is kept in
    // asteroidRawData so repositionAsteroidBelt() can rebuild every instance
    // transform through the current sceneR curve — needed for the System
    // Scale toggle, but also just correct now on its own.
    // Widened from the strict 2.1-3.3 AU "core" main belt to 1.9-3.6 AU (the
    // Hungaria group's inner edge out to just past the 2:1 Jupiter
    // resonance gap) — still a defensible real boundary for "the asteroid
    // belt," but reads as a visibly wider band rather than a thin line.
    // Particle count and vertical scatter bumped up to match (a wider belt
    // sampled with the old, narrower band's density/thickness would look
    // sparser and flatter, not just wider).
    // Scale/vertical-scatter recalibrated — the belt was rendering but
    // effectively invisible: at this orbital radius (sceneR(1.9..3.6) is
    // only ~75-90 scene units in compressed mode), the old per-rock scale
    // of 0.02-0.09 is sub-pixel at any normal viewing distance (for
    // comparison, Mars's own exaggerated radius is 0.4 — these rocks were
    // 5-20x smaller than that). Bumped ~4x so individual rocks are actually
    // resolvable. Also, yFactor's old 0.9 multiplier (as a fraction of the
    // *orbital radius itself*, so up to ±40 scene units of vertical
    // scatter) spread the belt across a volume so tall and thin it read as
    // empty space rather than a belt — tightened to 0.22 (still visibly a
    // belt with some real thickness, unlike Kuiper's much flatter 0.12, but
    // nowhere near as diffuse as before) so the same particle count reads
    // as a denser, more contiguous band instead of scattered specks.
    const BELT_INNER = 1.9, BELT_OUTER = 3.6, BELT_PERIOD_DAYS = 1683;
    const asteroidCount = 2200;
    const asteroidGeo = new THREE.IcosahedronGeometry(1, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      color: 0x9c9388, roughness: 0.95, metalness: 0.05,
      emissive: 0x3a3630, emissiveIntensity: 0.6,
    });
    const asteroidMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, asteroidCount);
    const asteroidRawData = new Array(asteroidCount);
    {
      for (let i = 0; i < asteroidCount; i++) {
        const rAU = BELT_INNER + Math.random() * (BELT_OUTER - BELT_INNER);
        const theta = Math.random() * Math.PI * 2;
        const yFactor = (Math.random() - 0.5) * 0.22 * Math.random(); // denser near the mid-plane, as a fraction of scene radius
        const scale = 0.09 + Math.random() * 0.26;
        const rot = [Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI];
        asteroidRawData[i] = { rAU, theta, yFactor, scale, rot };
      }
    }
    function repositionAsteroidBelt() {
      const dummy = new THREE.Object3D();
      for (let i = 0; i < asteroidCount; i++) {
        const d = asteroidRawData[i];
        const r = sceneR(d.rAU);
        dummy.position.set(Math.cos(d.theta) * r, d.yFactor * r, Math.sin(d.theta) * r);
        dummy.rotation.set(d.rot[0], d.rot[1], d.rot[2]);
        dummy.scale.setScalar(d.scale);
        dummy.updateMatrix();
        asteroidMesh.setMatrixAt(i, dummy.matrix);
      }
      asteroidMesh.instanceMatrix.needsUpdate = true;
    }
    repositionAsteroidBelt();
    const asteroidBelt = new THREE.Group();
    asteroidBelt.add(asteroidMesh);
    scene.add(asteroidBelt);

    // ---- clickable belt zones (invisible, for navigation to belt pages) ----
    // Unit-radius torus, scaled per-zone via .scale rather than baked into the
    // geometry itself — so each zone's real-world radius can be re-applied
    // through sceneR() again on a System Scale toggle without having to
    // dispose and rebuild the geometry. THREE's TorusGeometry is built flat
    // in its own local XY plane by default (tube thickness extending in
    // local Z) — rotated -90\u00b0 about X here to lie flat in the world's
    // orbital (X/Z) plane instead of standing up on edge. After that
    // rotation, local X and local Y both map onto the world's flat orbital
    // plane (X and Z respectively) — both need the real-world-radius scale
    // — while local Z now maps to world Y (the ring's small vertical
    // thickness), left at 1. This used to be scale.set(r, 1, r) with no
    // rotation at all, which — being unrotated — left the ring standing
    // upright in its own local XY plane while stretching its tube thickness
    // (which extends along local Z, i.e. world Z, in that orientation) by
    // the same huge factor as the radius, turning each "thin ring" into an
    // enormous, oddly-shaped slab that could swallow clicks nowhere near
    // the actual belt (reported: a near-miss click on Saturn registering as
    // the Oort Cloud instead).
    const beltClickGeometry = new THREE.TorusGeometry(1, 0.06, 8, 100);
    const beltClickMaterial = new THREE.MeshBasicMaterial({ visible: false });

    const asteroidBeltClick = new THREE.Mesh(beltClickGeometry, beltClickMaterial);
    asteroidBeltClick.rotation.x = -Math.PI / 2;
    asteroidBeltClick.scale.set(sceneR(2.96), sceneR(2.96), 1);
    asteroidBeltClick.userData.key = "asteroid-belt";
    asteroidBeltClick.userData.kind = "belt";
    scene.add(asteroidBeltClick);

    const kuiperBeltClick = new THREE.Mesh(beltClickGeometry, beltClickMaterial);
    kuiperBeltClick.rotation.x = -Math.PI / 2;
    kuiperBeltClick.scale.set(sceneR(40), sceneR(40), 1);
    kuiperBeltClick.userData.key = "kuiper-belt";
    kuiperBeltClick.userData.kind = "belt";
    scene.add(kuiperBeltClick);

    const oortCloudClick = new THREE.Mesh(beltClickGeometry, beltClickMaterial);
    oortCloudClick.rotation.x = -Math.PI / 2;
    {
      const { innerR, outerR } = oortShellBounds();
      const r = Math.sqrt(innerR * outerR); // same geometric-mean radius as oortMarker
      oortCloudClick.scale.set(r, r, 1);
    }
    oortCloudClick.userData.key = "oort-cloud";
    oortCloudClick.userData.kind = "belt";
    scene.add(oortCloudClick);

    // ---- floating HTML labels (imperative for perf) ----
    const labelEls = {};
    const moonLabelParent = {};
    [{ key: "sun", name: "Sun", symbol: SUN.symbol }, ...PLANETS, ...DWARF_PLANETS, ...SMALL_BODIES].forEach((p) => {
      const el = document.createElement("div");
      el.className = "cx-mono";
      el.textContent = `${p.symbol} ${p.name}`;
      el.style.position = "absolute";
      el.style.left = "0";
      el.style.top = "0";
      el.style.fontSize = "11px";
      el.style.padding = "3px 7px";
      el.style.borderRadius = "6px";
      el.style.background = "rgba(13,18,32,0.7)";
      el.style.border = "1px solid rgba(40,50,74,0.7)";
      el.style.color = "#EDEFF4";
      el.style.whiteSpace = "nowrap";
      el.style.pointerEvents = "none";
      el.style.transform = "translate(-50%, -140%)";
      labelsContainer.appendChild(el);
      labelEls[p.key] = el;
    });
    allMoonMeshes.forEach((entry) => {
      const el = document.createElement("div");
      el.className = "cx-mono";
      el.textContent = `\u263E ${entry.data.name}`;
      el.style.position = "absolute";
      el.style.left = "0";
      el.style.top = "0";
      el.style.fontSize = "10px";
      el.style.padding = "2px 6px";
      el.style.borderRadius = "5px";
      el.style.background = "rgba(13,18,32,0.7)";
      el.style.border = "1px solid rgba(40,50,74,0.7)";
      el.style.color = "#C9D3E6";
      el.style.whiteSpace = "nowrap";
      el.style.pointerEvents = "none";
      el.style.transform = "translate(-50%, -140%)";
      labelsContainer.appendChild(el);
      labelEls[entry.data.key] = el;
      moonLabelParent[entry.data.key] = entry.parentKey;
    });

    {
      const el = document.createElement("div");
      el.className = "cx-mono";
      el.textContent = "\u2601 Oort Cloud";
      el.style.position = "absolute";
      el.style.left = "0";
      el.style.top = "0";
      el.style.fontSize = "11px";
      el.style.padding = "3px 7px";
      el.style.borderRadius = "6px";
      el.style.background = "rgba(13,18,32,0.55)";
      el.style.border = "1px dashed rgba(174,187,214,0.55)";
      el.style.color = "#AEBBD6";
      el.style.whiteSpace = "nowrap";
      el.style.pointerEvents = "none";
      el.style.transform = "translate(-50%, -140%)";
      el.style.display = "none";
      labelsContainer.appendChild(el);
      labelEls.oort = el;
    }

    {
      const el = document.createElement("div");
      el.className = "cx-mono";
      el.textContent = "\u2726 Kuiper Belt";
      el.style.position = "absolute";
      el.style.left = "0";
      el.style.top = "0";
      el.style.fontSize = "11px";
      el.style.padding = "3px 7px";
      el.style.borderRadius = "6px";
      el.style.background = "rgba(13,18,32,0.55)";
      el.style.border = "1px dashed rgba(207,217,194,0.55)";
      el.style.color = "#CFD9C2";
      el.style.whiteSpace = "nowrap";
      el.style.pointerEvents = "none";
      el.style.transform = "translate(-50%, -140%)";
      el.style.display = "none";
      labelsContainer.appendChild(el);
      labelEls.kuiper = el;
    }

    // ---- camera control state ----
    // Distances here (radius bounds, default view) scale with AU_SCENE_SCALE
    // in data/planets.js — they're calibrated to frame the whole compressed
    // solar system (radius ~2240 reaches the Oort Cloud), not tied to any
    // particular planet's own size, so a change to that constant needs a
    // matching change here (see the 4x AU_SCENE_SCALE bump and its comment).
    const controls = {
      theta: 0.9, phi: 1.05, radius: 240, targetRadius: 240,
      target: new THREE.Vector3(0, 0, 0), desiredTarget: new THREE.Vector3(0, 0, 0),
      // Two-finger drag (touch) / middle-mouse drag (desktop) pan — an offset
      // added on top of whatever desiredTarget already is (the Sun, or a
      // selected body being followed), rather than replacing it. That's what
      // lets you nudge the view sideways to get a better angle on a small
      // moon near whatever's selected, without deselecting it first. See
      // panBy() and the pointer-move handling below.
      panOffset: new THREE.Vector3(0, 0, 0),
      minR: 3.2, maxR: 2240, flying: true,
    };
    // minR=3.2 above is only the overview-scale floor (close enough to the Sun
    // without clipping into it when nothing is selected). It's also been the
    // ONLY floor everywhere else, including once focused on a moon — which is
    // the bug: plenty of moons (and their close-orbiting neighbors, like Io vs
    // Metis) render far smaller than radius 3.2, so manual zoom (wheel/pinch,
    // which clamp to controls.minR) hit a wall well before getting close enough
    // to actually resolve the moon's own tiny orbit. minMoonApproach() below
    // gives each focus target its own, size-appropriate floor instead of one
    // constant for everything; recomputed into controls.minR every frame (see
    // the focus block in animate()) so wheel/pinch always clamp against
    // whatever's currently selected.
    const BASE_MIN_R = 3.2;
    // Takes the MESH, not a static data.r, and reads its CURRENT rendered
    // radius via visualRadiusOf (geometry radius * live mesh.scale). That
    // scale is already kept correct for whichever mode is active by
    // applyBodyScale/applyMoonScale every frame — exaggerated size normally,
    // real/true size when Real Size mode is on — so this floor automatically
    // follows suit. A previous version took the body's fixed exaggerated
    // data.r directly: in Real Size mode a moon can render far smaller than
    // its exaggerated radius, so that floor stayed pinned to the old, much
    // bigger size and blocked the camera from ever reaching the moon's true
    // (now tiny) surface.
    // Absolute floor for how close the camera may get to ANY body (scene units; a 100 m object is ~4e-8). The near plane now follows the
    // zoom distance (updated every frame below), so it is always far closer than the body being approached.
    const MIN_APPROACH_FLOOR = 1e-9;
    function minApproachFor(mesh) {
      // A fixed multiple of the body's own current on-screen radius — close
      // enough to make a tight moon-orbit loop resolvable on screen, not so
      // close the camera clips through the sphere itself. The floor must
      // stay safely above camera.near (0.1): a genuinely tiny Real Size
      // moon's radius*1.3 can be a few ten-thousandths of a unit, and the
      // floor used to be a flat 0.05 — *inside* the near-clip plane. That
      // let the zoom limiter walk the camera past where the renderer can
      // draw anything at all, so the moon shrank to a dot and then, one
      // more scroll tick later, vanished behind the near plane entirely.
      return Math.max(visualRadiusOf(mesh) * 1.3, MIN_APPROACH_FLOOR);
    }
    resetSignalRef.current = () => {
      controls.theta = 0.9; controls.phi = 1.05; controls.radius = 240; controls.flying = true;
      controls.panOffset.set(0, 0, 0);
    };
    let lastPanResetKey = selectedKey; // don't reset panOffset on the very first frame
    const panFollowScratch = new THREE.Vector3();
    let followLockKey = null;

    // ---- simulated calendar (drives real date-based orbital positions) ----
    const simDateRef = { current: initialDateMs ?? Date.now() };
    const DAYS_PER_SECOND = 9; // at 1x speed, how many simulated days pass per real second
    let lastReport = 0;
    jumpSignalRef.current = (ms) => {
      simDateRef.current = ms;
      if (stateRef.current.realGravity) seedNBody((ms - J2000_MS) / 86400000);
    };
    reseedGravitySignalRef.current = () => {
      seedNBody((simDateRef.current - J2000_MS) / 86400000);
    };
    // ---- class toggles + differentiation colours (sidebar) ----
    // Eight classes (data/classes.js). Dwarf planets and small bodies share the same machinery, keyed by class.
    const classOfKey = {};
    DWARF_PLANETS.forEach((p) => { classOfKey[p.key] = dwarfClass(p); });
    SMALL_BODIES.forEach((p) => { classOfKey[p.key] = smallClass(p); });
    const dwarfByKey = Object.fromEntries(DWARF_PLANETS.map((p) => [p.key, p]));
    const ringOriginal = { color: 0x28324a, opacity: 0.55 };
    const classApplied = Object.fromEntries(SUBCLASS_KEYS.map((k) => [k, true]));
    function classEntries(cls) {
      return [...dwarfMeshes.filter((d) => dwarfClass(d.data) === cls), ...cometMeshes.filter((c) => smallClass(c.data) === cls)];
    }
    // Called when a class toggle or the differentiation toggle changes (and once at start-up).
    function applyClassChange() {
      const st = stateRef.current, days = (simDateRef.current - J2000_MS) / 86400000;
      SUBCLASS_KEYS.forEach((cls) => {
        const on = classOn(cls);
        const wasOn = classApplied[cls];
        // orbit curves
        orbitGroup.children.forEach((rg) => { const k = rg.userData.key; if (k && classOfKey[k] === cls) rg.visible = on && !absorbedPlanetKeys.has(k); });
        if (on === wasOn) return;
        classApplied[cls] = on;
        if (st.realGravity) {
          if (!on) {
            // leave the simulation: no gravity, no collisions while hidden (a dwarf planet's moons leave with it)
            nbody.bodies = nbody.bodies.filter((b) => {
              if (b.isDwarf) return classOfKey[b.key] !== cls;
              if (b.isMoon && dwarfByKey[b.parentKey]) return classOfKey[b.parentKey] !== cls;
              if (b.isComet) return classOfKey[b.key] !== cls;
              return true;
            });
          } else {
            // rejoin from the catalogue orbit at the current date (its old integrated state was discarded when it was hidden)
            const nb = [];
            DWARF_PLANETS.forEach((p, i) => { if (dwarfClass(p) === cls && !absorbedPlanetKeys.has(p.key)) nb.push(makeDwarfBody(p, i, days)); });
            if (nb.length) {
              nbody.bodies.push(...nb);
              allMoonMeshes.forEach((m) => { if (dwarfByKey[m.parentKey] && classOfKey[m.parentKey] === cls) { const mb = makeMoonBody(m, nb, days); if (mb) nbody.bodies.push(mb); } });
            }
            SMALL_BODIES.forEach((p, i) => { if (!p.analyticOnly && smallClass(p) === cls && !absorbedPlanetKeys.has(p.key)) nbody.bodies.push(makeSmallBody(p, i, days)); });
          }
        }
        if (on) {
          classEntries(cls).forEach((e) => {
            const ab = absorbedPlanetKeys.has(e.data.key);
            e.mesh.visible = !ab;
            if (e.moonGroup) e.moonGroup.visible = !ab;
            if (e.tailMesh) e.tailMesh.visible = !ab && !e.data.asteroid;
          });
        }
      });
      applyDifferentiation();
    }
    // Per-frame: keep hidden classes hidden whatever the other update code did this frame (runs after them, just before render).
    function enforceClassVisibility() {
      dwarfMeshes.forEach((dm) => {
        if (classApplied[dwarfClass(dm.data)]) return;
        dm.mesh.visible = false;
        if (dm.moonGroup) dm.moonGroup.visible = false;
        if (dm.simpleRingGroup) dm.simpleRingGroup.visible = false;
        if (dm.particleRing) dm.particleRing.visible = false;
      });
      cometMeshes.forEach((cm) => {
        if (classApplied[smallClass(cm.data)]) return;
        cm.mesh.visible = false; cm.tailMesh.visible = false;
      });
    }
    // Differentiation: each class gets its own colour on the body (emissive glow, so the texture stays), its orbit curve and its label.
    // Differentiation strength (user: the first values, 0.65 glow and 0.85 ring opacity, were too bright): body glow 0.28, orbit-curve opacity 0.6.
    const DIFF_GLOW = 0.28, DIFF_RING_OPACITY = 0.6;
    function applyDifferentiation() {
      const st = stateRef.current, on = !!st.differentiate, colors = st.classColors || {};
      const paint = (cls, entry, key) => {
        const col = colors[cls];
        const mat = entry.mesh.material;
        if (mat && mat.emissive) {
          if (!entry.mesh.userData.origEmissive) entry.mesh.userData.origEmissive = { c: mat.emissive.clone(), i: mat.emissiveIntensity };
          if (on && col) { mat.emissive.set(col); mat.emissiveIntensity = DIFF_GLOW; }
          else { mat.emissive.copy(entry.mesh.userData.origEmissive.c); mat.emissiveIntensity = entry.mesh.userData.origEmissive.i; }
        }
        const ring = ringFor(key);
        if (ring) { ring.material.color.set(on && col ? col : ringOriginal.color); ring.material.opacity = on && col ? DIFF_RING_OPACITY : ringOriginal.opacity; }
        const el = labelEls[key];
        if (el) el.style.color = on && col ? col : "#EDEFF4";
      };
      dwarfMeshes.forEach((dm) => paint(dwarfClass(dm.data), dm, dm.data.key));
      cometMeshes.forEach((cm) => paint(smallClass(cm.data), cm, cm.data.key));
    }
    classChangeRef.current = applyClassChange;

    gravityModeChangeRef.current = (nowOn) => {
      if (nowOn) seedNBody((simDateRef.current - J2000_MS) / 86400000);
      else { restoreCatalogueRings(); resetPlanetVisuals(); } // leaving gravity mode: idealized mode always shows the full textbook 8-planet system
    };
    if (realGravity) seedNBody((simDateRef.current - J2000_MS) / 86400000);
    // start-up state of the class toggles (they can come from a shared link); classApplied starts all-on, so this hides/colours as needed
    applyClassChange();

    // ---- System Scale toggle ----
    // Default (compressed) bounds, set on `controls` above and on the camera
    // at construction — recorded here so we can restore them exactly when
    // toggling back off, rather than hardcoding the same numbers twice.
    const COMPRESSED_MAX_R = controls.maxR;
    const COMPRESSED_FAR = camera.far;
    // True-scale bounds: sceneR at exponent 1 makes Neptune (30.1 AU) land
    // at ~1807 units and the Kuiper Belt's outer edge (50 AU) at ~3000 —
    // maxR is set past that so BOTH belts are comfortably framed together on
    // free zoom-out (a tighter bound here was an earlier bug: it landed
    // right at the Kuiper Belt's edge, clipping it out of view and leaving
    // no room to see the asteroid belt at the same time). far is set with
    // its own margin past maxR so nothing clips right at the boundary.
    //
    // UPDATED (again): the comment that used to be here claimed selecting a
    // scattered-disk dwarf like Sedna directly ("the focus/follow camera
    // logic") wasn't bounded by maxR, so an un-focused free-look limit was
    // fine even though Sedna's own true orbit reaches far past it. That
    // turned out to be wrong: wheel/pinch zoom clamp against
    // controls.minR/maxR unconditionally, focused or not (see the handlers
    // below), so with the previous maxR=12500 you could select Sedna, but
    // not scroll out far enough to see its own orbit ring's far side —
    // Sedna's real aphelion (aAU 506 * (1+e 0.8496) ≈ 936 AU) lands at
    // sceneR(936) ≈ 56,150 scene units at true-scale's exponent-1 curve,
    // over 4x the old maxR. Raised specifically to clear that, with margin.
    //
    // UPDATED (again): Lełeākūhonua's own aphelion is far more extreme still
    // (aAU 1389, e 0.946 -> ~162,000 units) and the previous version of this
    // comment deliberately left it unreached, same "don't blow up the whole
    // toggle's range for one outlier" tradeoff as before — but that was about
    // zoom range (maxR/how far the CAMERA can travel), and camera.far is a
    // different thing entirely: it clips any geometry farther than that from
    // the camera's CURRENT position, regardless of maxR, so the old 64,000
    // was silently chopping the far side off Lełeākūhonua's orbit ring
    // (reported: a comet-area orbit that "looks correct but incomplete")
    // even though nobody was trying to zoom the camera out that far — the
    // ring itself just isn't fully inside the camera's view volume. maxR
    // stays capped (still don't want one outlier dictating the whole zoom
    // range), but far is raised enough to cover the worst case: a camera out
    // at maxR, looking back across the origin at a ring point on the
    // opposite side (maxR + that aphelion + margin). The logarithmic depth
    // buffer (see the renderer's construction above) is what makes a range
    // this large usable without the z-fighting a plain depth buffer would
    // produce at this near:far ratio.
    //
    // UPDATED (again): the Oort Cloud is now rendered at its real distance in
    // True Distances mode (2,000-100,000 AU -> sceneR -> 120,000-6,000,000
    // scene units, via the floating-origin scheme on oortCloudPoints above),
    // rather than the old compressed-proportional placement a few thousand
    // units out. maxR is raised just past the shell's outer edge so a full
    // zoom-out actually frames the whole thing; far follows the same
    // maxR + farthest-possible-ring-point + margin logic as the Lełeākūhonua
    // fix above, sized for the Oort Cloud's outer edge instead.
    const TRUE_MAX_R = 6200000;
    const TRUE_FAR = 14000000; // camera 6.2M + starfield shell to 7.04M, opposite side = 13.24M
    systemScaleChangeRef.current = (nowOn) => {
      // Convert the camera's current viewing distance to AU under the mode
      // that's still active, THEN switch modes, THEN re-express that same
      // AU distance under the new mode — so whatever the user was looking
      // at stays roughly framed instead of suddenly floating in empty space
      // (zooming out to true scale) or landing inside the Sun (zooming back
      // in from true scale, where the same AU distance is a much smaller
      // number of scene units).
      const approxAU = sceneRInverse(controls.radius);
      setSceneScaleMode(nowOn ? "true" : "compressed");
      controls.maxR = nowOn ? TRUE_MAX_R : COMPRESSED_MAX_R;
      camera.far = nowOn ? TRUE_FAR : COMPRESSED_FAR;
      camera.updateProjectionMatrix();
      const newRadius = clamp(sceneR(approxAU), controls.minR, controls.maxR);
      controls.radius = newRadius;
      controls.targetRadius = newRadius;
      // The asteroid belt, Kuiper Belt, and Oort Cloud are all built from
      // real AU distances (unlike the purely decorative starfield layers
      // above, which stay put on purpose) — so they need to re-run through
      // the new sceneR curve too, or they'd stay frozen at their old
      // positions while the planets moved, ending up visibly misaligned
      // (the asteroid belt drifting away from the Mars-Jupiter gap it's
      // supposed to sit in, etc).
      repositionAsteroidBelt();
      setStarfieldRadius(nowOn ? STARFIELD_R0_TRUE : STARFIELD_R0_COMPRESSED);
      repositionOortCloud();
      repositionOortMarker();
      repositionKuiperBelt();
      repositionKuiperMarker();
      repositionOrbitRings();
      asteroidBeltClick.scale.set(sceneR(2.96), sceneR(2.96), 1);
      kuiperBeltClick.scale.set(sceneR(40), sceneR(40), 1);
      {
        const { innerR, outerR } = oortShellBounds();
        const r = Math.sqrt(innerR * outerR);
        oortCloudClick.scale.set(r, r, 1);
      }
    };
    if (systemScale) systemScaleChangeRef.current(true);

    function applyCamera() {
      const { theta, phi, radius, target } = controls;
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(target);
    }
    applyCamera();

    // ---- sandbox: "inject a custom body" (click+drag on the ecliptic plane to
    // aim, release to fire) — only meaningful in Real Gravity mode, since the
    // spawned body is a real nbody.bodies entry that needs the N-body loop
    // running to go anywhere; Explorer.jsx enforces that gravity is on
    // whenever sandbox mode is toggled on, but this code re-checks anyway
    // rather than assuming the caller always gets it right.
    const eclipticPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const sandboxRaycaster = new THREE.Raycaster();
    const sandboxMouseVec = new THREE.Vector2();
    let aimState = null; // { pointerId, start: Vector3, current: Vector3 } while actively aiming
    const aimLineGeo = new THREE.BufferGeometry();
    const aimLinePositions = new Float32Array(2 * 3);
    aimLineGeo.setAttribute("position", new THREE.BufferAttribute(aimLinePositions, 3));
    const aimLine = new THREE.Line(aimLineGeo, new THREE.LineBasicMaterial({ color: 0xff6a48, transparent: true, opacity: 0.85 }));
    aimLine.visible = false;
    scene.add(aimLine);

    function updateAimLineGeometry() {
      if (!aimState) return;
      aimLinePositions[0] = aimState.start.x; aimLinePositions[1] = aimState.start.y; aimLinePositions[2] = aimState.start.z;
      aimLinePositions[3] = aimState.current.x; aimLinePositions[4] = aimState.current.y; aimLinePositions[5] = aimState.current.z;
      aimLineGeo.attributes.position.needsUpdate = true;
      aimLineGeo.computeBoundingSphere();
    }

    // A click/drag happens in compressed scene-space (see sceneR), but the
    // integrator needs real AU — sceneRInverse recovers the true radial
    // distance while the direction from the origin is preserved as-is, since
    // sceneR only ever rescales radially, never rotates.
    function sceneToTrueAU(scenePoint) {
      const sceneDist = scenePoint.length();
      if (sceneDist < 1e-6) return new THREE.Vector3(0, 0, 0);
      const trueDist = sceneRInverse(sceneDist);
      return scenePoint.clone().normalize().multiplyScalar(trueDist);
    }

    function raycastEcliptic(clientX, clientY, out) {
      const rect = renderer.domElement.getBoundingClientRect();
      sandboxMouseVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      sandboxMouseVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      sandboxRaycaster.setFromCamera(sandboxMouseVec, camera);
      return sandboxRaycaster.ray.intersectPlane(eclipticPlane, out);
    }

    function spawnCustomBody(posAU, velAU) {
      // Handle both legacy string keys and new continuous numeric values
      let preset;
      const sizeValue = stateRef.current.sandboxSize;
      if (typeof sizeValue === "string") {
        // Legacy: convert key to index
        const keyIdx = SANDBOX_PRESETS_ANCHORS.findIndex(p => p.key === sizeValue);
        preset = keyIdx >= 0 ? getSandboxPreset(keyIdx / (SANDBOX_PRESETS_ANCHORS.length - 1)) : SANDBOX_PRESETS.comet;
      } else {
        // New: direct numeric interpolation (0-1 normalized)
        preset = getSandboxPreset(sizeValue);
      }
      const geo = new THREE.SphereGeometry(preset.r, 20, 20);
      const mat = new THREE.MeshStandardMaterial({
        color: preset.color, roughness: 0.6, metalness: 0.1,
        emissive: preset.emissive, emissiveIntensity: preset.emissiveIntensity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const key = `custom-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
      mesh.userData.key = key;
      mesh.userData.kind = "custom";
      planetGroup.add(mesh);
      nbody.bodies.push({
        x: posAU.x, y: posAU.y, z: posAU.z,
        vx: velAU.x, vy: velAU.y, vz: velAU.z,
        mass: preset.massSolar, radius: preset.radiusAU, rot: 0.02, key,
        mesh, moonGroup: null, moons: null, isCustom: true,
        baseR: preset.r, exagR: preset.r,
      });
      if (stateRef.current.onSandboxFire) {
        stateRef.current.onSandboxFire({ size: stateRef.current.sandboxSize, speedAU: stateRef.current.sandboxSpeedAU });
      }
    }

    const SANDBOX_MIN_AIM_AU = 0.05; // ignore an accidental click/tap with no real drag
    function finalizeAim() {
      if (!aimState || !stateRef.current.realGravity) return;
      const startTrue = sceneToTrueAU(aimState.start);
      const endTrue = sceneToTrueAU(aimState.current);
      const dir = endTrue.clone().sub(startTrue);
      if (dir.length() >= SANDBOX_MIN_AIM_AU) {
        dir.normalize();
        const vel = dir.multiplyScalar(stateRef.current.sandboxSpeedAU);
        spawnCustomBody(startTrue, vel);
      }
    }

    // ---- pointer interaction (custom orbit / zoom / pan, no OrbitControls dependency) ----
    const pointers = new Map();
    const dragState = { moved: false, lastX: 0, lastY: 0 };
    let pinchStartDist = null, pinchStartRadius = null;
    let panMidX = null, panMidY = null;

    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

    // Pans by a screen-space pixel delta: middle-mouse drag (desktop, one
    // pointer) and two-finger drag (touch, tracked via the pair's midpoint)
    // both route through here. Reads the camera's own right/up axes off its
    // world matrix rather than deriving them from theta/phi by hand, so this
    // stays correct regardless of camera orientation. Scaled by
    // controls.radius so a given screen-pixel drag covers the same-looking
    // fraction of the view at any zoom level, not a fixed world distance.
    const panRightScratch = new THREE.Vector3();
    const panUpScratch = new THREE.Vector3();
    function panBy(dx, dy) {
      panRightScratch.setFromMatrixColumn(camera.matrixWorld, 0);
      panUpScratch.setFromMatrixColumn(camera.matrixWorld, 1);
      const panScale = controls.radius * 0.0013;
      controls.panOffset.addScaledVector(panRightScratch, -dx * panScale);
      controls.panOffset.addScaledVector(panUpScratch, dy * panScale);
      controls.flying = false;
      dragState.moved = true;
    }

    function onPointerDown(e) {
      if (stateRef.current.sandboxMode && stateRef.current.realGravity) {
        renderer.domElement.setPointerCapture(e.pointerId);
        if (aimState) return; // already aiming with another pointer — ignore extra touches
        const hit = new THREE.Vector3();
        if (raycastEcliptic(e.clientX, e.clientY, hit)) {
          aimState = { pointerId: e.pointerId, start: hit.clone(), current: hit.clone() };
          aimLine.visible = true;
          updateAimLineGeometry();
        }
        return;
      }
      // Middle-mouse (button 1) drag pans instead of orbiting — Blender's
      // convention. Browsers auto-scroll on an un-prevented middle-click, so
      // that's suppressed here specifically (left-click/touch never reach
      // this branch, so their normal behavior is untouched).
      if (e.button === 1) e.preventDefault();
      renderer.domElement.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
      dragState.moved = false;
      dragState.lastX = e.clientX; dragState.lastY = e.clientY;
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartRadius = controls.radius;
        panMidX = (pts[0].x + pts[1].x) / 2;
        panMidY = (pts[0].y + pts[1].y) / 2;
      }
    }
    function onPointerMove(e) {
      if (aimState) {
        if (e.pointerId !== aimState.pointerId) return;
        const hit = new THREE.Vector3();
        if (raycastEcliptic(e.clientX, e.clientY, hit)) {
          aimState.current = hit.clone();
          updateAimLineGeometry();
        }
        return;
      }
      if (!pointers.has(e.pointerId)) return;
      const p = pointers.get(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;

      if (pointers.size === 1) {
        if (p.button === 1) {
          panBy(dx, dy);
          return;
        }
        controls.theta -= dx * 0.0055;
        controls.phi = clamp(controls.phi - dy * 0.0055, 0.2, Math.PI - 0.2);
        if (Math.abs(dx) + Math.abs(dy) > 2) { dragState.moved = true; controls.flying = false; }
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStartDist) {
          const scale = dist / pinchStartDist;
          controls.radius = clamp(pinchStartRadius / scale, controls.minR, controls.maxR);
          controls.flying = false;
        }
        // Tracked as the pair's midpoint movement, alongside (not instead
        // of) the pinch-zoom above — a real two-finger touch is never
        // perfectly pure pinch or pure pan, so both are just applied
        // continuously from whatever each actually did this move: a pure
        // pinch has a near-still midpoint (~0 pan), a pure two-finger drag
        // has a near-constant separation (~0 zoom), and anything in
        // between (dragging while also pinching) does a bit of both,
        // which reads as more natural than forcing a single either/or
        // classification of the whole gesture.
        if (panMidX !== null) {
          const midX = (pts[0].x + pts[1].x) / 2, midY = (pts[0].y + pts[1].y) / 2;
          panBy(midX - panMidX, midY - panMidY);
          panMidX = midX; panMidY = midY;
        }
        dragState.moved = true;
      }
    }
    function onPointerUp(e) {
      if (aimState) {
        if (e.pointerId !== aimState.pointerId) return;
        finalizeAim();
        aimState = null;
        aimLine.visible = false;
        return;
      }
      const wasSingle = pointers.size === 1;
      const wasMiddleButton = pointers.get(e.pointerId)?.button === 1;
      const lastX = e.clientX, lastY = e.clientY;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) { pinchStartDist = null; panMidX = null; panMidY = null; }
      if (pointers.size === 0 && wasSingle && !wasMiddleButton && !dragState.moved) {
        pick(lastX, lastY);
      }
    }
    function onWheel(e) {
      e.preventDefault();
      // Multiplicative (not linear) step: the zoom range now spans from
      // planet-close-up (radius ~3) out to the Oort Cloud (radius ~2240), a
      // ~175x range — a fixed per-tick amount would either crawl forever to
      // reach the outer edge or blow straight past a planet on the way in.
      // Scaling by the current radius keeps each tick feeling like roughly
      // the same relative zoom step at any scale (same approach Google Maps/
      // Mapbox use). Pinch-zoom (see pointermove below) is already relative
      // for the same reason.
      const factor = Math.pow(1.0015, e.deltaY);
      controls.radius = clamp(controls.radius * factor, controls.minR, controls.maxR);
      controls.flying = false;
    }

    // ---- extra vertical zoom slider (convenience; wheel/pinch/etc still work) ----
    // Log-scaled, because the zoom range spans ~6 orders of magnitude in true
    // scale (planet close-up to the Oort Cloud's far edge). Top = zoomed in.
    const zoomSlider = zoomSliderRef.current;
    const ZOOM_STEPS = 1000;
    function radiusToSlider(r) {
      const lo = Math.log(controls.minR), hi = Math.log(controls.maxR);
      if (!(hi > lo)) return 0;
      const t = (Math.log(clamp(r, controls.minR, controls.maxR)) - lo) / (hi - lo);
      return Math.round((1 - t) * ZOOM_STEPS);
    }
    function onZoomSlider(e) {
      const lo = Math.log(controls.minR), hi = Math.log(controls.maxR);
      const t = 1 - Number(e.target.value) / ZOOM_STEPS;
      controls.radius = clamp(Math.exp(lo + (hi - lo) * t), controls.minR, controls.maxR);
      controls.flying = false;
    }
    if (zoomSlider) zoomSlider.addEventListener("input", onZoomSlider);

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();
    // A single click that misses every body (e.g. aiming for a small moon
    // and landing just next to it) used to immediately deselect, which sent
    // the camera drifting back to the Sun mid-navigation — annoying enough
    // to make small targets like moons feel unreachable. Now a miss only
    // deselects if it's the SECOND miss within DESELECT_WINDOW_MS and close
    // to the same spot (a real double-click/double-tap on empty space);
    // an isolated miss is just ignored so the user can simply try again.
    const DESELECT_WINDOW_MS = 450, DESELECT_MAX_PX = 26;
    let lastMissAt = 0, lastMissX = 0, lastMissY = 0;
    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);
      // three.js raycasts invisible objects too (mesh.visible doesn't exclude them),
      // so absorbed planets/their moons AND currently-hidden moons (minor-moon LOD,
      // or the global showMoons/majorMoonsOnly toggles — see that block above) must
      // be filtered out explicitly, not just hidden. Major moons no longer get a
      // free pass here since their visibility is now also toggled by showMoons.
      const targets = [
        sunMesh,
        ...planetMeshes.filter((p) => !absorbedPlanetKeys.has(p.data.key)).map((p) => p.mesh),
        ...allMoonMeshes.filter((m) => !absorbedPlanetKeys.has(m.parentKey) && m.mesh.visible).map((m) => m.mesh),
        ...dwarfMeshes.filter((d) => classOn(dwarfClass(d.data)) && !absorbedPlanetKeys.has(d.data.key)).map((d) => d.mesh),
        ...cometMeshes.filter((c) => !absorbedPlanetKeys.has(c.data.key) && c.mesh.visible && classOn(smallClass(c.data))).map((c) => c.mesh),
        asteroidBeltClick, kuiperBeltClick, oortCloudClick,
      ];
      const hits = raycaster.intersectObjects(targets, false);
      if (!hits.length) {
        const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
        const isDoubleMiss = now - lastMissAt < DESELECT_WINDOW_MS && Math.hypot(clientX - lastMissX, clientY - lastMissY) < DESELECT_MAX_PX;
        if (isDoubleMiss) {
          stateRef.current.onSelect(null);
          lastMissAt = 0; // consumed — a third quick click starts a fresh pair, doesn't re-deselect
        } else {
          lastMissAt = now; lastMissX = clientX; lastMissY = clientY;
        }
        return;
      }
      const hit = hits[0].object.userData;
      // Navigate to belt/cloud page if clicked
      if (hit.kind === "belt" && stateRef.current.onEnterBelt) {
        stateRef.current.onEnterBelt(hit.key);
        return;
      }
      // Center camera on any clicked body
      stateRef.current.onSelect(hit.key);
    }

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    // ---- resize ----
    const ro = new ResizeObserver(() => {
      width = mount.clientWidth; height = mount.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      // Oort Cloud's point-size shader depends on viewport height (see
      // pointMultiplier() above) — keep it in sync on resize the same way
      // camera.aspect is.
      oortCloudPoints.material.uniforms.uPointMultiplier.value = pointMultiplier();
    });
    ro.observe(mount);

    // ---- animation loop ----
    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();
    let raf;

    function animate() {
      raf = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const dtScale = dt * 60;
      const { paused: isPaused, speed: spd, selectedKey: focusKey, showLabels: labelsOn } = stateRef.current;
      // reverse time is only offered in idealized mode (see Toolbar/Explorer) —
      // the idealized path is a closed-form function of the date, so going
      // backward is exactly as accurate as forward, with no accumulated error.
      // N-body mode ignores it entirely rather than trying to "un-integrate"
      // collisions, which isn't something this integrator can undo.
      const direction = (stateRef.current.reverseTime && !stateRef.current.realGravity) ? -1 : 1;

      sunMesh.rotation.y += 0.0015 * dtScale * (isPaused ? 0 : spd) * direction;
      glowSprite.material.rotation += 0.0006 * dtScale;
      {
        const sunR = stateRef.current.realSize ? realSizeR(SUN_RADIUS_AU) : SUN_BASE_R;
        sunMesh.scale.setScalar(sunR / SUN_BASE_R);
        // The glow is a light flare, not the body: in Real Size the true-size Sun is only 0.28 units (about a pixel at the default zoom), so the
        // glow keeps the size it had when the Sun was drawn at 1 unit, otherwise the Sun would vanish from the overview.
        const glowK = Math.max(sunR, 1) / SUN_BASE_R;
        glowSprite.scale.set(SUN_GLOW_BASE_SCALE * glowK, SUN_GLOW_BASE_SCALE * glowK, 1);
      }
      updateExplosions(dt);

      if (!isPaused) {
        const nominalDaysThisFrame = dt * spd * DAYS_PER_SECOND * direction;
        let daysAdvancedThisFrame;
        if (stateRef.current.realGravity) {
          // Adaptive step size: normally PHYSICS_DT_BASE, same cost/accuracy as
          // before. Shrinks automatically (down to PHYSICS_DT_MIN) as any pair's
          // surface-to-surface gap closes inside CLOSE_ZONE_AU, so a fast closing
          // approach gets finer resolution right when it needs it — without that,
          // two bodies closing fast could step clean through each other between
          // fixed-size checks and never register the collision. Same perf-budgeted
          // MAX_STEPS safety cap as before (benchmarked ~1.1us/substep, now roughly
          // 2x that per step from the added collision checks) — covers the full
          // UI speed range without throttling in the common case; a genuinely
          // chaotic multi-body pileup demanding sustained fine resolution is the
          // one scenario that can still hit the cap, which is the correct
          // "throttle, never lie about the date" behavior established earlier.
          const PHYSICS_DT_BASE = 0.05;
          const PHYSICS_DT_MIN = 0.0005;
          const CLOSE_ZONE_AU = 0.01;
          // Sized for real moon-moon encounters (Janus/Epimetheus's actual swap
          // distance is on the order of 15,000-50,000 km ≈ 0.0001-0.0003 AU),
          // while sitting safely below the routine 100,000-800,000 km separation
          // between ordinary moons of the same planet — see minPairwiseGaps.
          const CLOSE_ZONE_AU_MOON = 0.0002;
          // Second, independent shrink signal alongside the proximity-based one
          // above: caps how far any body's position vector is allowed to sweep
          // in a single substep, regardless of how far it is from its nearest
          // neighbor. Without this, a fast short-period mover (Saturn's
          // close-in ring moons, Uranus's Cordelia) would integrate at the full
          // PHYSICS_DT_BASE step even while isolated from everything else,
          // covering tens of degrees of its own orbit per step — badly
          // distorting that orbit's shape within just a few simulated days
          // and eventually drifting it into a real collision that's actually
          // just accumulated integration error. ~2.9 degrees/step keeps
          // velocity-Verlet accurate for even the fastest tracked moon.
          const MAX_RAD_PER_STEP = 0.05;
          const MAX_STEPS = 10000;
          daysAdvancedThisFrame = 0;
          let stepsUsed = 0;
          let collisionGuard = 0; // defensive: resolveCollisions should always clear gap<=0 in one call; this just guarantees we can never hard-freeze the tab if that assumption is ever wrong
          while (daysAdvancedThisFrame < nominalDaysThisFrame && stepsUsed < MAX_STEPS && nbody.bodies.length > 0) {
            const { gapNonMoon, gapMoon } = minPairwiseGaps(nbody.bodies);
            if (gapNonMoon <= 0 || gapMoon <= 0) {
              resolveCollisions(nbody.bodies);
              if (++collisionGuard > 50) break;
              continue; // doesn't consume a step
            }
            const dtStepPlanetScale = gapNonMoon < CLOSE_ZONE_AU ? Math.max(PHYSICS_DT_MIN, (gapNonMoon / CLOSE_ZONE_AU) * PHYSICS_DT_BASE) : PHYSICS_DT_BASE;
            const dtStepMoonScale = gapMoon < CLOSE_ZONE_AU_MOON ? Math.max(PHYSICS_DT_MIN, (gapMoon / CLOSE_ZONE_AU_MOON) * PHYSICS_DT_BASE) : PHYSICS_DT_BASE;
            const rate = maxAngularRate(nbody.bodies);
            const dtStepAngular = rate > 1e-9 ? Math.max(PHYSICS_DT_MIN, MAX_RAD_PER_STEP / rate) : PHYSICS_DT_BASE;
            let dtStep = Math.min(dtStepPlanetScale, dtStepMoonScale, dtStepAngular, PHYSICS_DT_BASE);
            dtStep = Math.min(dtStep, nominalDaysThisFrame - daysAdvancedThisFrame);
            nbodyStep(dtStep, stateRef.current.gravityStrength);
            daysAdvancedThisFrame += dtStep;
            stepsUsed++;
          }
        } else {
          daysAdvancedThisFrame = nominalDaysThisFrame; // analytic mode has no per-frame cap to honor
        }
        simDateRef.current += daysAdvancedThisFrame * 86400000;
      }
      const daysSinceJ2000 = (simDateRef.current - J2000_MS) / 86400000;
      updatePolesForDate(daysSinceJ2000); // Earth's obliquity cycle + axial precession (see data/planets.js)

      if (stateRef.current.realGravity) {
        liveRingFrame++;
        nbody.bodies.forEach((b, bi) => {
          if (b.isMoon) {
            // Moon meshes are parented under their planet's `moonGroup`, which
            // itself is already translated to the planet's scene position every
            // frame (see updateMoons below). So a moon's own `.mesh.position`
            // must stay a LOCAL offset from that parent — never the moon's
            // absolute heliocentric coordinate. The previous version set it to
            // the same absolute/compressed value a parentless body would use,
            // which double-counts the planet's own offset once moonGroup's
            // translation is added on top: every gravitating moon rendered
            // roughly twice as far from the Sun as its actual planet, in the
            // same direction, instead of orbiting close to it. Direction here
            // comes from the real physics (parent-to-moon vector); distance
            // uses the same moonDisplayDist as idealized mode (visual `dist`
            // normally, or the planet's Real-Size moon-distance ratio when
            // that's on), consistent with how moon distances are handled
            // everywhere else in this file.
            const parent = nbody.bodies.find((pb) => pb.key === b.parentKey);
            if (parent) {
              const relX = b.x - parent.x, relY = b.y - parent.y, relZ = b.z - parent.z;
              const relLen = Math.hypot(relX, relY, relZ) || 1e-9;
              const pmMeta = allParentMeshMeta.find((x) => x.data.key === b.parentKey);
              const dist = pmMeta ? moonDisplayDist(pmMeta, b.visualDist ?? 1) : (b.visualDist ?? 1);
              b.mesh.position.set((relX / relLen) * dist, (relY / relLen) * dist, (relZ / relLen) * dist);
            } else {
              const rAU = Math.hypot(b.x, b.y, b.z);
              const scale = sceneR(rAU) / rAU;
              b.mesh.position.set(b.x * scale, b.y * scale, b.z * scale);
            }
            if (!isPaused) b.mesh.rotation.y += b.rot * dtScale * direction;
            // Moon-specific real-size floor (smaller than a planet's), same as
            // idealized mode — previously this used applyBodyScale, the
            // planet-sized floor, so a real-size moon under Real Gravity
            // rendered up to 2.5x larger than the same moon in idealized mode.
            applyMoonScale(b.mesh, b.baseR, b.radius, undefined);
            return;
          }
          const rAU = Math.hypot(b.x, b.y, b.z);
          const scale = sceneR(rAU) / rAU;
          b.mesh.position.set(b.x * scale, b.y * scale, b.z * scale);
          if ((liveRingFrame + bi) % LIVE_RING_EVERY === 0 || b._liveRingNew !== false) { b._liveRingNew = false; updateLiveRing(b); }
          advanceSpin(b.mesh, poleDataByKey[b.key], b.rot, isPaused ? 0 : dtScale * direction); // also runs paused (delta 0) so the axis tilt shows and follows pole drift
          applyBodyScale(b.mesh, b.baseR, b.exagR, b.radius);
          if (b.isComet) {
            updateCometTail({ mesh: b.mesh, data: { r: b.visualR, asteroid: b.isAsteroid, tail: b.tailCfg, key: b.key }, tailMesh: b.tailMesh }, rAU, daysSinceJ2000, { x: b.vx, y: b.vy, z: b.vz });
          } else {
            // Don't update moons from planet's orbit — they're now separate nbody bodies
            updateMoons(b, daysSinceJ2000);
          }
        });
      } else {
        planetMeshes.forEach((pm) => {
          const meanDeg = (((pm.data.l0 - pm.data.node - pm.data.argPeri + (360 * daysSinceJ2000) / pm.data.periodDays) % 360) + 360) % 360;
          const { nu, r } = keplerPosition((meanDeg * Math.PI) / 180, pm.data.e, pm.data.aAU);
          const pos = orbitalPosition(nu, r, pm.Q);
          const scale = sceneR(r) / r;
          pm.mesh.position.set(pos.x * scale, pos.y * scale, pos.z * scale);
          advanceSpin(pm.mesh, pm.data, pm.data.rot, isPaused ? 0 : dtScale * direction);
          applyBodyScale(pm.mesh, pm.data.r, pm.data.r, pm.data.radiusAU);
          updateMoons(pm, daysSinceJ2000);
        });
      }

      // when Real Gravity is on, dwarfs are driven by nbody.bodies above instead
      // (real integrated position, not the idealized two-body formula) — this
      // branch only runs in idealized mode.
      if (!stateRef.current.realGravity) {
        dwarfMeshes.forEach((dm) => {
          const meanDeg = (((dm.data.l0 - dm.data.node - dm.data.argPeri + (360 * daysSinceJ2000) / dm.data.periodDays) % 360) + 360) % 360;
          const { nu, r } = keplerPosition((meanDeg * Math.PI) / 180, dm.data.e, dm.data.aAU);
          const pos = orbitalPosition(nu, r, dm.Q);
          const scale = sceneR(r) / r;
          dm.mesh.position.set(pos.x * scale, pos.y * scale, pos.z * scale);
          advanceSpin(dm.mesh, dm.data, dm.data.rot, isPaused ? 0 : dtScale * direction);
          applyBodyScale(dm.mesh, dm.data.r, dm.data.r, dm.data.radiusAU);
          updateMoons(dm, daysSinceJ2000);
        });
      }

      // when Real Gravity is on, comets are driven by nbody.bodies above instead
      // (real integrated position, not the idealized two-body formula) — this
      // branch only runs in idealized mode, same scope boundary as before.
      {
        cometMeshes.forEach((cm) => {
          if (stateRef.current.realGravity && !cm.data.analyticOnly) return; // driven by nbody.bodies instead
          if (cm.data.sl9) { applyBodyScale(cm.mesh, cm.data.r, cm.data.r, cm.data.radiusAU); updateSL9(cm, daysSinceJ2000); return; }
          const { nu, r } = keplerPosition(bodyMeanRad(cm.data, daysSinceJ2000), cm.data.e, cm.data.aAU);
          const pos = orbitalPosition(nu, r, cm.Q);
          const scale = sceneR(r) / r;
          cm.mesh.position.set(pos.x * scale, pos.y * scale, pos.z * scale);
          // Body ends: data.endJD (Julian date after which the nucleus no longer exists: ISON, Lovejoy) and, for
          // hyperbolic orbits, leaving the drawn region (past OORT_OUTER_AU). The orbit curve is hidden once the nucleus has fully dissolved (dK 0); it stays drawn when a hyperbolic body just leaves the drawn region.
          const jdNow2 = daysSinceJ2000 + 2451545.0;
          // dissolveK: 1 while the nucleus exists, then falls linearly to 0 over data.dissolveDays after endJD (0 at once if not set)
          let dK = 1;
          if (cm.data.endJD !== undefined && jdNow2 >= cm.data.endJD) dK = cm.data.dissolveDays ? Math.max(0, 1 - (jdNow2 - cm.data.endJD) / cm.data.dissolveDays) : 0;
          cm.dissolveK = dK;
          // Disintegration rule (user): once a body has dissolved with nothing left, its orbit curve is deleted (hidden; it returns when time runs back before endJD).
          if (cm.orbitRing) cm.orbitRing.visible = classOn(smallClass(cm.data)) && !(cm.data.endJD !== undefined && dK <= 0);
          const gone = dK <= 0 || (cm.data.startJD !== undefined && jdNow2 < cm.data.startJD) || (cm.data.hyperbolic && r > OORT_OUTER_AU);
          cm.mesh.visible = !gone;
          if (gone) { cm.tailMesh.visible = false; return; }
          if (!cm.data.asteroid) cm.tailMesh.visible = true; // asteroid tails are switched by updateCometTail itself
          advanceSpin(cm.mesh, poleDataByKey[cm.data.key], cm.data.rot, isPaused ? 0 : dtScale * direction); // comets without a pole keep the plain spin
          applyBodyScale(cm.mesh, cm.data.r, cm.data.r, cm.data.radiusAU);
          if (dK < 1) cm.mesh.scale.multiplyScalar(Math.max(dK, 0.02)); // dissolving nucleus shrinks away
          updateCometTail(cm, r, daysSinceJ2000);
        });
      }
      updateAsteroidSystems(daysSinceJ2000); // after either branch has placed the asteroids
      updateSL9Scars(daysSinceJ2000);

      const beltAngle = (((360 * daysSinceJ2000) / BELT_PERIOD_DAYS) * Math.PI) / 180;
      asteroidBelt.rotation.y = beltAngle % (Math.PI * 2);
      // Stylized — no single "real" ring rotation period exists (every ring
      // particle actually orbits at its own rate depending on radius, same
      // underlying idea as the asteroid belt above) — RING_SPIN_PERIOD_DAYS
      // is just slow enough to read as alive without looking like the old
      // wave-bug's much faster, planet-locked spin.
      const RING_SPIN_PERIOD_DAYS = 400;
      const ringSpinAngle = (((360 * daysSinceJ2000) / RING_SPIN_PERIOD_DAYS) * Math.PI) / 180;

      const nowPerf = (typeof performance !== "undefined" ? performance.now() : Date.now());
      if (nowPerf - lastReport > 250) {
        lastReport = nowPerf;
        if (stateRef.current.onDateChange) stateRef.current.onDateChange(simDateRef.current);
      }

      // camera focus target — continuously updates to follow the selected body, even as it moves
      const focusedMoon = focusKey ? allMoonMeshes.find((m) => m.data.key === focusKey) : null;
      const focusedDwarf = focusKey ? dwarfMeshes.find((d) => d.data.key === focusKey) : null;
      const focusedComet = focusKey ? cometMeshes.find((c) => c.data.key === focusKey) : null;
      if (focusKey === "sun") {
        controls.desiredTarget.set(0, 0, 0);
      } else if (focusedMoon) {
        focusedMoon.mesh.updateMatrixWorld();
        focusedMoon.mesh.getWorldPosition(controls.desiredTarget);
      } else if (focusedDwarf) {
        focusedDwarf.mesh.updateMatrixWorld();
        focusedDwarf.mesh.getWorldPosition(controls.desiredTarget);
      } else if (focusedComet) {
        focusedComet.mesh.updateMatrixWorld();
        focusedComet.mesh.getWorldPosition(controls.desiredTarget);
      } else if (focusKey) {
        const pm = planetMeshes.find((x) => x.data.key === focusKey);
        if (pm) {
          pm.mesh.updateMatrixWorld();
          pm.mesh.getWorldPosition(controls.desiredTarget);
        }
      } else {
        controls.desiredTarget.set(0, 0, 0);
      }
      // A new selection (including deselecting to null) means "go look at
      // something else" — start that look fresh rather than carrying over
      // a manual pan nudge meant for whatever was selected before.
      if (focusKey !== lastPanResetKey) { controls.panOffset.set(0, 0, 0); lastPanResetKey = focusKey; }
      panFollowScratch.copy(controls.desiredTarget).add(controls.panOffset);
      // Follow: glide toward the focused body, and once the camera has caught up (within 15% of the zoom distance) LOCK onto it so it
      // follows with no lag at any speed. The old fixed 0.07 glide trailed a moving body by about 13 frames of its motion, which is a long
      // way when zoomed in on a fast moon or a fast-warped comet. Unlocks when the selection changes.
      if (focusKey && followLockKey === focusKey) controls.target.copy(panFollowScratch);
      else {
        controls.target.lerp(panFollowScratch, 0.12);
        followLockKey = null;
        if (focusKey && controls.target.distanceTo(panFollowScratch) < controls.radius * 0.15) followLockKey = focusKey;
      }

      // Recomputed every frame (not just on selection) so wheel/pinch zoom,
      // which clamp against controls.minR directly, always have a floor sized
      // to whatever is currently focused rather than the fixed overview-scale
      // BASE_MIN_R — see minApproachFor() above for why that constant alone
      // couldn't get close enough to resolve a small moon's own orbit.
      {
        const focusedPlanet = focusKey && !focusedMoon && !focusedDwarf && !focusedComet && focusKey !== "sun"
          ? planetMeshes.find((x) => x.data.key === focusKey) : null;
        controls.minR = focusedMoon ? minApproachFor(focusedMoon.mesh)
          : focusedDwarf ? minApproachFor(focusedDwarf.mesh)
          : focusedComet ? minApproachFor(focusedComet.mesh)
          : focusedPlanet ? minApproachFor(focusedPlanet.mesh)
          : (focusKey === "sun" && stateRef.current.realSize) ? minApproachFor(sunMesh) // true-size Sun is 0.28 units: the overview floor 3.2 would block close views
          : BASE_MIN_R;
      }

      if (focusKey && controls.flying !== false) {
        const pm = focusKey === "sun" || focusedMoon || focusedDwarf || focusedComet ? null : planetMeshes.find((x) => x.data.key === focusKey);
        // Real Size: the fly-to distance must follow the body's TRUE rendered radius (a true-size Earth is 0.0026 units; the enlarged-mode
        // formulas below would park the camera ~5 units away and leave it a dot). Same multipliers, no additive constant.
        const rsMode = stateRef.current.realSize;
        const fMesh = focusKey === "sun" ? sunMesh : focusedMoon ? focusedMoon.mesh : focusedDwarf ? focusedDwarf.mesh : focusedComet ? focusedComet.mesh : pm ? pm.mesh : null;
        const fR = fMesh ? visualRadiusOf(fMesh) : 0;
        const wantRadius = rsMode && fMesh
          ? Math.max(fR * (focusKey === "sun" ? 5 : focusedMoon ? 9 : focusedDwarf ? 8 : focusedComet ? 10 : 6), MIN_APPROACH_FLOOR)
          : focusKey === "sun" ? 10
          : focusedMoon ? focusedMoon.data.r * 9 + 1.4
          : focusedDwarf ? focusedDwarf.data.r * 8 + 1.6
          : focusedComet ? focusedComet.data.r * 10 + 1.8
          : pm ? pm.data.r * 6 + 2.4 : controls.radius;
        controls.radius += (wantRadius - controls.radius) * 0.1;
      }
      if (controls.flying && !focusKey) {
        controls.radius += (240 - controls.radius) * 0.06;
        if (Math.abs(controls.radius - 240) < 1.2) controls.flying = false;
      }

      applyCamera();
      // Near plane follows the zoom distance (1/1000 of it, between 1e-10 and 0.05 units): with a fixed near of 1e-6 a true-size
      // asteroid or comet (a 0.25-8 km nucleus is 1e-7..3e-6 units) could not be approached, the camera hit the near-plane floor first.
      {
        const wantNear = Math.min(0.05, Math.max(1e-10, controls.radius * 1e-3));
        if (Math.abs(wantNear / camera.near - 1) > 0.05) { camera.near = wantNear; camera.updateProjectionMatrix(); }
      }
      if (zoomSlider) zoomSlider.value = String(radiusToSlider(controls.radius));

      // small decaying random jitter on top of the normal camera position —
      // set by triggerShake() on a collision, decays to ~0 in a few frames
      if (shakeIntensity > 0.0008) {
        camera.position.x += (Math.random() - 0.5) * 2 * shakeIntensity;
        camera.position.y += (Math.random() - 0.5) * 2 * shakeIntensity;
        camera.position.z += (Math.random() - 0.5) * 2 * shakeIntensity;
        shakeIntensity *= 0.85;
      } else {
        shakeIntensity = 0;
      }

      // labels
      if (labelsOn) {
        labelsContainer.style.display = "";
        const project = (obj, key) => {
          tmpVec.setFromMatrixPosition(obj.matrixWorld);
          tmpVec.project(camera);
          const el = labelEls[key];
          if (!el) return;
          if (tmpVec.z > 1) { el.style.display = "none"; return; }
          el.style.display = "";
          el.style.left = `${(tmpVec.x * 0.5 + 0.5) * width}px`;
          el.style.top = `${(-tmpVec.y * 0.5 + 0.5) * height}px`;
        };
        sunMesh.updateMatrixWorld();
        project(sunMesh, "sun");
        planetMeshes.forEach((pm) => {
          if (absorbedPlanetKeys.has(pm.data.key)) {
            const el = labelEls[pm.data.key];
            if (el) el.style.display = "none";
            return;
          }
          pm.mesh.updateMatrixWorld();
          project(pm.mesh, pm.data.key);
        });
        dwarfMeshes.forEach((dm) => {
          if (!classOn(dwarfClass(dm.data)) || absorbedPlanetKeys.has(dm.data.key)) { const el = labelEls[dm.data.key]; if (el) el.style.display = "none"; return; }
          dm.mesh.updateMatrixWorld(); project(dm.mesh, dm.data.key);
        });
        cometMeshes.forEach((cm) => {
          if (absorbedPlanetKeys.has(cm.data.key) || !cm.mesh.visible || !classOn(smallClass(cm.data))) {
            const el = labelEls[cm.data.key];
            if (el) el.style.display = "none";
            return;
          }
          cm.mesh.updateMatrixWorld();
          project(cm.mesh, cm.data.key);
        });
        // moon labels only show once you're focused on their parent planet — avoids clutter at overview scale.
        // Must also track the same showMoons/majorMoonsOnly visibility the mesh/ring
        // use below, or a minor moon's name tag stays pinned to the screen with
        // nothing to point at once "Major Only" hides its sphere and orbit ring.
        allMoonMeshes.forEach((mn) => {
          const labelAllowed = mn.isMajor
            ? stateRef.current.showMoons !== false
            : stateRef.current.showMoons !== false && !stateRef.current.majorMoonsOnly;
          if (labelAllowed && moonLabelParent[mn.data.key] === focusKey) {
            mn.mesh.updateMatrixWorld();
            project(mn.mesh, mn.data.key);
          } else {
            const el = labelEls[mn.data.key];
            if (el) el.style.display = "none";
          }
        });
        // Oort Cloud label only makes sense once you're zoomed out far enough
        // to actually be looking at the shell — otherwise it'd sit somewhere
        // near the horizon even while examining Earth up close. In Compressed
        // mode the shell still sits close in (a few thousand units), so 600
        // keeps working as before. In True Distances mode the shell now sits
        // at its real distance (120,000-6,000,000 units, see TRUE_MAX_R
        // above) — a flat 600 would show the label almost immediately on any
        // zoom-out, long before the shell is actually in view, so this
        // branches on mode and ties the true-mode threshold to the shell's
        // own inner edge instead (same ~12% ratio the old flat 600 happened
        // to have against the old fake inner radius, so the label "appears
        // as you start really zooming out" the same way it always did).
        const oortLabelMinR = getSceneScaleMode() === "true" ? oortShellBounds().innerR * 0.12 : 600;
        if (controls.radius > oortLabelMinR) {
          oortMarker.updateMatrixWorld();
          project(oortMarker, "oort");
        } else {
          const el = labelEls.oort;
          if (el) el.style.display = "none";
        }
        // Kuiper Belt label shows across a lower, narrower zoom band than the
        // Oort Cloud's — it sits much closer in (~40 AU vs thousands), so the
        // window where it's meaningfully "in view" comes earlier and closes
        // again well before the Oort Cloud's own window opens.
        if (controls.radius > 112 && controls.radius < 640) {
          kuiperMarker.updateMatrixWorld();
          project(kuiperMarker, "kuiper");
        } else {
          const el = labelEls.kuiper;
          if (el) el.style.display = "none";
        }
      } else {
        labelsContainer.style.display = "none";
      }

      // Lazy ring tier swap — only ~5 bodies ever have a ring, so this is a
      // trivial per-frame cost, but the actual particle geometry (900
      // instances each) only gets built when the camera is genuinely close
      // enough to a specific ringed body to need it, and is disposed again
      // once the camera backs off — see buildRingParticles/makeSimpleRingBands.
      ringBodies.forEach((b) => {
        // Absorbed bodies are already fully hidden in mergeBodies/
        // checkSunCollision — skip them here so this loop can't undo that
        // by rebuilding/re-showing a ring for a planet that no longer exists.
        if (absorbedPlanetKeys.has(b.data.key)) return;
        // Ring group(s) are siblings of b.mesh now (see creation above), so
        // position AND scale (the latter for Real Size mode) need to be
        // copied over by hand every frame. Rotation is NOT copied from
        // b.mesh — that's the actual fix (see comment on ringOwner above):
        // b.mesh spins at the planet's real (often much faster) day/night
        // rate, and inheriting that was the original wave/wobble bug. A
        // ring isn't a rigid disc in reality either, though — every real
        // ring is countless independently-orbiting particles, not a solid
        // sheet frozen in place — so instead of copying the planet's spin,
        // each ring gets its own slow, independent one via ringSpinAngle.
        // This can't reproduce the original bug: that came from applying
        // the fast planet-spin AFTER an already-composed tilt (drifting the
        // tilt's own direction over time); this instead spins the ring
        // within its own flat local plane FIRST, then tilts the whole
        // result (rotation.x, set once at creation and never touched here)
        // — so the tilt itself never moves. Three's default Euler order
        // ('XYZ') composes as Rx*Ry*Rz applied to a vector, i.e. Z is
        // innermost (applied first), Y next, X outermost/last — so which
        // axis carries the spin has to match which plane that ring's
        // geometry actually lies flat in:
        //  - simpleRingGroup (THREE.RingGeometry) lies flat in the local
        //    X-Y plane (its face normal is Z) — rotation.z spins correctly
        //    within that plane, ahead of the rotation.x tilt. Correct as-is.
        //  - particleRing (buildRingParticles' instanced rocks) is built
        //    flat in the local X-Z plane instead (its face normal is Y —
        //    see the x/z placement in buildRingParticles). Spinning that
        //    one with rotation.z was the bug: Z isn't its plane's normal,
        //    so each frame's "spin" instead progressively tilted the whole
        //    particle disk further out of the moons' shared orbital plane
        //    (visibly worse the longer the simulated clock ran). rotation.y
        //    is this geometry's correct spin axis — still innermost-before-
        //    the-tilt the same way rotation.z was for simpleRingGroup.
        if (b.simpleRingGroup) { b.simpleRingGroup.position.copy(b.mesh.position); b.simpleRingGroup.scale.copy(b.mesh.scale); orientRing(b.simpleRingGroup, ringSpinAngle); }
        if (b.particleRing) { b.particleRing.position.copy(b.mesh.position); b.particleRing.scale.copy(b.mesh.scale); orientRing(b.particleRing, ringSpinAngle); }

        b.mesh.getWorldPosition(tmpVec);
        const camDist = camera.position.distanceTo(tmpVec);
        const effectiveR = b.mesh.scale.x * b.data.r;
        const buildAt = effectiveR * 18;
        const disposeAt = effectiveR * 24; // hysteresis gap prevents flicker right at the boundary
        if (camDist < buildAt && !b.particleRing) {
          b.particleRing = buildRingParticles(b.data.ring, b.data.r, b.data);
          b.particleRing.position.copy(b.mesh.position);
          b.particleRing.scale.copy(b.mesh.scale);
          planetGroup.add(b.particleRing);
          if (b.simpleRingGroup) b.simpleRingGroup.visible = false;
        } else if (camDist > disposeAt && b.particleRing) {
          planetGroup.remove(b.particleRing);
          b.particleRing.geometry.dispose();
          b.particleRing.material.dispose();
          b.particleRing = null;
          if (b.simpleRingGroup) b.simpleRingGroup.visible = true;
        }
      });

      // Minor-moon LOD (see the reveal/hide thresholds set alongside moon
      // creation above): cheap .visible toggling only, no geometry
      // build/dispose needed since these spheres are tiny to begin with —
      // unlike the ring particles above, there's no meaningful memory/GPU
      // cost to just leaving them allocated and flipping visibility.
      [...planetMeshes, ...dwarfMeshes].forEach((pm) => {
        if (pm.moonRevealAt === undefined) return;
        if (absorbedPlanetKeys.has(pm.data.key)) return;
        const globalShow = stateRef.current.showMoons !== false;
        const majorOnly = !!stateRef.current.majorMoonsOnly;
        pm.mesh.getWorldPosition(tmpVec);
        const camDist = camera.position.distanceTo(tmpVec);
        if (camDist < pm.moonRevealAt && !pm.moonsRevealed) pm.moonsRevealed = true;
        else if (camDist > pm.moonHideAt && pm.moonsRevealed) pm.moonsRevealed = false;
        pm.moons.forEach((entry) => {
          // Major moons used to be left permanently visible (this loop only
          // ever touched minor ones) — now that there's a global "hide all
          // moons" toggle, both tiers need to respond to it every frame.
          const visible = entry.isMajor
            ? globalShow
            : globalShow && !majorOnly && pm.moonsRevealed;
          entry.mesh.visible = visible;
          entry.ring.visible = visible;
        });
      });

      // Floating-origin update for the Oort Cloud (see updateOortCloudPositions
      // and the onBeforeRender/onAfterRender hooks set up alongside
      // makeOortCloud above) — must run every frame regardless of pause state,
      // since the thing that can change here is the CAMERA's position (free
      // look still works while paused), not simulation time.
      updateOortCloudPositions();

      enforceClassVisibility();
      renderer.render(scene, camera);
    }
    animate();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      if (zoomSlider) zoomSlider.removeEventListener("input", onZoomSlider);
      Object.values(labelEls).forEach((el) => el.remove());
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
      if (mount.contains(flashOverlay)) mount.removeChild(flashOverlay);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div style={{ position: "absolute", inset: 0, background: COLOR.void }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      <div ref={labelsRef} style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }} />
      {/* Extra vertical zoom slider: a horizontal range input rotated -90deg
          so its max end points up. Log-scaled; top = zoom in. */}
      <div
        style={{
          position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)",
          width: 28, height: 200, zIndex: 5, display: "flex", alignItems: "center", justifyContent: "center",
          touchAction: "none",
        }}
      >
        <input
          ref={zoomSliderRef}
          type="range"
          min={0}
          max={1000}
          step={1}
          defaultValue={500}
          aria-label="Zoom"
          title="Zoom (top = closer)"
          style={{ width: 200, height: 28, flex: "none", transform: "rotate(-90deg)", cursor: "pointer", accentColor: "#9db4ff", touchAction: "none" }}
        />
      </div>
    </div>
  );
}
