import React, { useEffect, useRef } from "react";
import { Rocket } from "lucide-react";
import { COLOR } from "../theme.js";

// Full asteroid-to-Sun spectrum. Each tier's physical size/mass (wired up in
// ThreeScene.jsx's SANDBOX_PRESETS_ANCHORS) matches a real reference object, so the
// slider is a genuine size range rather than arbitrary buckets.
// Slider now uses continuous values (0-1) to smoothly interpolate between any body size.
const SIZES_ANCHORS = [
  { key: "asteroid", label: "Asteroid", sub: "~2 km" },
  { key: "comet", label: "Comet", sub: "~30 km" },
  { key: "dwarf", label: "Dwarf Planet", sub: "~470 km \u2014 Ceres-scale" },
  { key: "moon", label: "Moon", sub: "~1,740 km \u2014 Luna-scale" },
  { key: "planet", label: "Planet", sub: "~6,400 km \u2014 Earth-scale" },
  { key: "giant", label: "Gas Giant", sub: "~70,000 km \u2014 Jupiter-scale" },
  { key: "star", label: "Star", sub: "~696,000 km \u2014 a full solar mass" },
];

// Log-scaled so the slow end (a few m/s up to a few km/s, where a body can
// actually be captured by a moon) is as easy to reach as the fast end.
const SPEED_MIN = 0.00001;  // AU/day  (~17 m/s)
const SPEED_MAX = 0.15;
const AU_DAY_TO_KMS = 1731.4568;
const speedToSlider = (v) => Math.log(Math.max(SPEED_MIN, Math.min(SPEED_MAX, v)) / SPEED_MIN) / Math.log(SPEED_MAX / SPEED_MIN);
const sliderToSpeed = (t) => SPEED_MIN * Math.pow(SPEED_MAX / SPEED_MIN, t);
function fmtSpeed(v) {
  const kms = v * AU_DAY_TO_KMS;
  return kms >= 10 ? `${kms.toFixed(0)} km/s` : kms >= 1 ? `${kms.toFixed(1)} km/s` : `${(kms * 1000).toFixed(0)} m/s`;
}

// Get interpolated label for a normalized size value (0-1)
function getLabelForSize(normalizedSize) {
  const t = Math.max(0, Math.min(1, normalizedSize));
  const posInRange = t * (SIZES_ANCHORS.length - 1);
  const lowerIdx = Math.floor(posInRange);
  const upperIdx = Math.ceil(posInRange);
  
  if (lowerIdx === upperIdx) return SIZES_ANCHORS[lowerIdx];
  
  const localT = posInRange - lowerIdx;
  const lower = SIZES_ANCHORS[lowerIdx];
  const upper = SIZES_ANCHORS[upperIdx];
  
  // Generate an intermediate label when between presets
  const phase = Math.round(localT * 3); // 0, 1, 2, or 3
  const blendLabels = ["", "→", "→→"];
  const intermediate = `${lower.label} ${blendLabels[phase]} ${upper.label}`.trim();
  
  return {
    label: intermediate,
    sub: `Between ${lower.label} and ${upper.label}`,
  };
}

export default function SandboxPanel({
  sandboxMode, onToggle, sandboxSpeedAU, onSpeedChange, presetSpeed, sandboxSize, onSizeChange, realGravity, onClose,
}) {
  const popRef = useRef(null);
  // sandboxSize is now a normalized 0-1 value (or a legacy string key).
  // Uses == null (not `|| 0.2`) so an explicit 0 (pure asteroid, the low end
  // of the range) isn't treated as "unset" and coerced away from what the
  // user actually chose.
  const normalizedSize = typeof sandboxSize === "string" 
    ? SIZES_ANCHORS.findIndex(s => s.key === sandboxSize) / (SIZES_ANCHORS.length - 1)
    : Math.max(0, Math.min(1, sandboxSize == null ? 0.2 : sandboxSize));
  
  const selectedSize = getLabelForSize(normalizedSize);

  useEffect(() => {
    function onDocClick(e) {
      if (popRef.current && !popRef.current.contains(e.target)) onClose();
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [onClose]);

  return (
    <div
      ref={popRef}
      className="cx-scrollbar"
      style={{
        position: "absolute", top: 76, left: 218, zIndex: 30, width: "min(320px, 90vw)",
        background: COLOR.panel, border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 12,
        padding: 16, boxShadow: "0 20px 50px rgba(0,0,0,0.5)", animation: "cx-fade-up 200ms ease both",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
        <div className="cx-mono" style={{ fontSize: 11, letterSpacing: "0.2em", color: COLOR.cyan, display: "flex", alignItems: "center", gap: 6 }}>
          <Rocket size={13} /> INJECT A BODY
        </div>
        <button
          onClick={() => onToggle(!sandboxMode)}
          aria-pressed={sandboxMode}
          aria-label="Toggle sandbox aiming mode"
          className="cx-btn"
          style={{
            width: 40, height: 22, borderRadius: 999, border: "none", cursor: "pointer", position: "relative",
            background: sandboxMode ? COLOR.gold : COLOR.hairline, flexShrink: 0,
          }}
        >
          <span
            style={{
              position: "absolute", top: 2, left: sandboxMode ? 20 : 2, width: 18, height: 18, borderRadius: "50%",
              background: sandboxMode ? "#1A1206" : COLOR.textDim, transition: "left 160ms ease",
            }}
          />
        </button>
      </div>

      <p style={{ margin: "8px 0 12px", fontSize: 12, color: COLOR.textDim, lineHeight: 1.55 }}>
        {sandboxMode
          ? "Click and drag anywhere on the ecliptic plane, then release to fire a body in that direction. It joins the real N-body simulation \u2014 it can perturb planets, get flung out, or collide. Turning this on always turns Real Gravity on too."
          : "Off: normal camera drag is active. Turn on to click-drag-release a custom body into the live simulation."}
      </p>

      <div style={{ opacity: sandboxMode ? 1 : 0.4, pointerEvents: sandboxMode ? "auto" : "none" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: COLOR.textDim, marginBottom: 6 }}>
          <span>Launch speed</span>
          <span className="cx-mono" style={{ color: COLOR.textPrimary }}>{fmtSpeed(sandboxSpeedAU)} · {sandboxSpeedAU < 0.001 ? sandboxSpeedAU.toExponential(1) : sandboxSpeedAU.toFixed(3)} AU/day</span>
        </div>
        <input
          className="cx-range" type="range" min={0} max={1} step="0.002"
          value={speedToSlider(sandboxSpeedAU)}
          onChange={(e) => onSpeedChange(sliderToSpeed(parseFloat(e.target.value)))}
          style={{ width: "100%" }}
          aria-label="Launch speed"
        />
        {presetSpeed && (
          <button className="cx-btn" onClick={() => onSpeedChange(presetSpeed.speedAU)}
            style={{ margin: "8px 0 0", padding: "5px 9px", fontSize: 11, borderRadius: 7, cursor: "pointer", background: "transparent", border: `1px solid ${COLOR.hairlineSoft}`, color: COLOR.textPrimary }}
            title="Speed for a circular orbit at the distance of the innermost moon. Above ~1.41x this the body escapes.">
            Circular speed at {presetSpeed.label}: {fmtSpeed(presetSpeed.speedAU)}
          </button>
        )}
        <p style={{ margin: "6px 0 12px", fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.5 }}>
          Log scale. Speed is measured relative to the body you launch from (the moon or planet whose gravity well you start in), so a slow launch curves into orbit instead of flying straight. Earth orbits the Sun at ~29.8 km/s; Luna orbits Earth at ~1 km/s.
        </p>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: COLOR.textDim, marginBottom: 6 }}>
          <span>Body size</span>
          <span className="cx-mono" style={{ color: COLOR.textPrimary }}>{selectedSize.label}</span>
        </div>
        <input
          className="cx-range" type="range" min={0} max={1} step={0.01}
          value={normalizedSize}
          onChange={(e) => onSizeChange(parseFloat(e.target.value))}
          style={{ width: "100%" }}
          aria-label="Body size"
          aria-valuetext={selectedSize.label}
        />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9.5, color: COLOR.textDim, marginTop: 3 }}>
          <span>Asteroid</span>
          <span>Sun</span>
        </div>
        <p style={{ margin: "6px 0 0", fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.5 }}>
          {selectedSize.sub}
          {selectedSize.key === "star"
            ? " \u2014 a second star in the system. Expect real chaos: this will meaningfully perturb every planet's orbit."
            : "."}
        </p>

        {!realGravity && (
          <p style={{ margin: "12px 0 0", fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.5 }}>
            Real Gravity will switch on automatically \u2014 the injected body needs the live N-body sim to go anywhere.
          </p>
        )}
      </div>
    </div>
  );
}
