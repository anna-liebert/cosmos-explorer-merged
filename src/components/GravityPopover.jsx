import React, { useEffect, useRef } from "react";
import { Orbit, RefreshCw } from "lucide-react";
import { COLOR } from "../theme.js";

// log-mapped slider: position 0-100 -> multiplier 1x-3162x, so most of the
// slider's travel is useful (a linear 1-3000 slider would be all bunched up near zero)
function sliderToStrength(v) {
  return Math.round(Math.pow(10, (v / 100) * 3.5));
}
function strengthToSlider(s) {
  return (Math.log10(Math.max(1, s)) / 3.5) * 100;
}

export default function GravityPopover({ realGravity, onToggle, gravityStrength, onStrengthChange, onRestart, onClose }) {
  const popRef = useRef(null);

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
          <Orbit size={13} /> REAL GRAVITY
        </div>
        <button
          onClick={() => onToggle(!realGravity)}
          aria-pressed={realGravity}
          aria-label="Toggle real gravity simulation"
          className="cx-btn"
          style={{
            width: 40, height: 22, borderRadius: 999, border: "none", cursor: "pointer", position: "relative",
            background: realGravity ? COLOR.gold : COLOR.hairline, flexShrink: 0,
          }}
        >
          <span
            style={{
              position: "absolute", top: 2, left: realGravity ? 20 : 2, width: 18, height: 18, borderRadius: "50%",
              background: realGravity ? "#1A1206" : COLOR.textDim, transition: "left 160ms ease",
            }}
          />
        </button>
      </div>

      <p style={{ margin: "8px 0 12px", fontSize: 12, color: COLOR.textDim, lineHeight: 1.55 }}>
        {realGravity
          ? "Planets and comets are pulling on each other with real Newtonian gravity, integrated live \u2014 not just following the drawn ellipse. Crank the strength up enough and orbits can cross \u2014 if two bodies' surfaces actually touch, they merge (momentum-conserving, no fragments). The idealized orbit rings stay visible for comparison."
          : "Off: each planet and comet follows its idealized two-body path around the Sun only. Turn on to simulate real mutual gravity between all 8 planets and both comets."}
      </p>

      <div style={{ opacity: realGravity ? 1 : 0.4, pointerEvents: realGravity ? "auto" : "none" }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: COLOR.textDim, marginBottom: 6 }}>
          <span>Perturbation strength</span>
          <span className="cx-mono" style={{ color: COLOR.textPrimary }}>{gravityStrength}x</span>
        </div>
        <input
          className="cx-range" type="range" min="0" max="100" step="1"
          value={strengthToSlider(gravityStrength)}
          onChange={(e) => onStrengthChange(sliderToStrength(parseFloat(e.target.value)))}
          style={{ width: "100%" }}
          aria-label="Gravity perturbation strength"
        />
        <p style={{ margin: "8px 0 0", fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.5 }}>
          1x is real strength \u2014 planet-on-planet pull is genuine but subtle over a normal session.
          Turn this up to make it visible fast (the Sun's own pull on each planet always stays real, so orbits won't fly apart, just perturb).
        </p>

        <button
          className="cx-btn" onClick={onRestart}
          style={{
            marginTop: 12, width: "100%", padding: "9px 0", borderRadius: 8, border: `1px solid ${COLOR.hairline}`,
            background: "transparent", color: COLOR.textPrimary, fontSize: 12.5, cursor: "pointer",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          }}
        >
          <RefreshCw size={13} /> Restart Simulation
        </button>
      </div>
    </div>
  );
}
