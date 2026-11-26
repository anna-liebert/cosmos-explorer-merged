import React, { useState } from "react";
import { ArrowLeft, Home as HomeIcon } from "lucide-react";
import SystemScene from "../components/SystemScene.jsx";
import InfoPanel from "../components/InfoPanel.jsx";
import { COLOR } from "../theme.js";

const OORT_CLOUD_INFO = {
  key: "oort-cloud",
  name: "Oort Cloud",
  symbol: "☁",
  color: "#A8A8A8",
  diameter: "~1–10 km (typical)",
  gravity: "~0 m/s² (effectively zero)",
  distanceFromSun: "2,000–100,000 AU",
  orbitalPeriod: "Millions of years",
  fact: "The Oort Cloud is a theorized spherical shell of icy bodies surrounding the solar system at the edge of the Sun's gravitational influence. Never directly observed, it's inferred from the trajectories of long-period comets that enter the inner solar system. It may contain trillions of objects, representing the solar system's vast, cold frontier. In this app's scene units: Compressed mode draws the cloud 338\u2013715 units from the Sun; True Distances mode draws it at its real scale, 120,000\u20136,000,000 units (60 units per AU). The background starfield is decorative and always stays within 650 units.",
};

export default function OortCloud({ onBack, onHome }) {
  const [selectedKey, setSelectedKey] = useState("oort-cloud");
  const [showStars, setShowStars] = useState(true);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: COLOR.void, overflow: "hidden" }}>
      <SystemScene belt="oort" selectedKey={selectedKey} onSelect={setSelectedKey} showStars={showStars} />

      {/* top toolbar */}
      <div
        style={{
          position: "absolute", top: 14, left: 14, zIndex: 20, display: "flex", alignItems: "center", gap: 6,
          padding: "8px 10px", borderRadius: 12, background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`,
          backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        }}
      >
        <button className="cx-btn" onClick={onBack} title="Back to Solar System" aria-label="Back to Solar System"
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 11px", borderRadius: 8, background: "transparent", border: "1px solid transparent", color: COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
          <ArrowLeft size={16} /><span className="cx-hide-sm">Solar System</span>
        </button>
        <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />
        <button className="cx-btn" onClick={onHome} title="Home" aria-label="Home"
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 11px", borderRadius: 8, background: "transparent", border: "1px solid transparent", color: COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
          <HomeIcon size={16} />
        </button>
        <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />
        <button className="cx-btn" onClick={() => setShowStars((v) => !v)} aria-pressed={showStars} title="Show or hide the background stars"
          style={{ padding: "8px 11px", borderRadius: 8, background: showStars ? "rgba(232,184,109,0.14)" : "transparent", border: `1px solid ${showStars ? COLOR.goldDim : "transparent"}`, color: showStars ? COLOR.gold : COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>
          Stars
        </button>
      </div>

      {/* cloud title */}
      <div style={{ position: "absolute", top: 18, left: "50%", transform: "translateX(-50%)", zIndex: 15, textAlign: "center", pointerEvents: "none" }}>
        <div className="cx-mono" style={{ fontSize: 10.5, letterSpacing: "0.3em", color: COLOR.cyan, opacity: 0.85 }}>
          SOLAR SYSTEM BOUNDARY
        </div>
        <h1 className="cx-display" style={{ fontSize: 22, margin: "2px 0 0", color: COLOR.textPrimary }}>
          <span style={{ color: OORT_CLOUD_INFO.color }}>{OORT_CLOUD_INFO.symbol}</span> {OORT_CLOUD_INFO.name}
        </h1>
      </div>

      {/* info panel */}
      <div
        style={{
          position: "absolute", bottom: 14, right: 14, zIndex: 20, maxWidth: 380,
          padding: "16px", borderRadius: 16, background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`,
          backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        }}
      >
        <InfoPanel data={OORT_CLOUD_INFO} />
      </div>
    </div>
  );
}
