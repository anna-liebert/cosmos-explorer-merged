import React, { useState } from "react";
import { ArrowLeft, Home as HomeIcon } from "lucide-react";
import SystemScene from "../components/SystemScene.jsx";
import InfoPanel from "../components/InfoPanel.jsx";
import { COLOR } from "../theme.js";

const ASTEROID_BELT_INFO = {
  key: "asteroid-belt",
  name: "Asteroid Belt",
  symbol: "⌛",
  color: "#8B7355",
  diameter: "~3–500 km (individual asteroids)",
  gravity: "~0.01–1 m/s² (varies widely)",
  distanceFromSun: "2.2–3.2 AU",
  orbitalPeriod: "3–6 years (varies)",
  fact: "The asteroid belt contains millions of rocky remnants from the early solar system. Ceres, the largest dwarf planet, orbits here and comprises about one-third of the belt's total mass. Despite its dense reputation, the belt is mostly empty space — you could sail through it without collision.",
};

export default function AsteroidBelt({ onBack, onHome }) {
  const [selectedKey, setSelectedKey] = useState("asteroid-belt");
  const [showStars, setShowStars] = useState(true);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: COLOR.void, overflow: "hidden" }}>
      <SystemScene belt="asteroid" selectedKey={selectedKey} onSelect={setSelectedKey} showStars={showStars} />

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

      {/* belt title */}
      <div style={{ position: "absolute", top: 18, left: "50%", transform: "translateX(-50%)", zIndex: 15, textAlign: "center", pointerEvents: "none" }}>
        <div className="cx-mono" style={{ fontSize: 10.5, letterSpacing: "0.3em", color: COLOR.cyan, opacity: 0.85 }}>
          SOLAR SYSTEM REGION
        </div>
        <h1 className="cx-display" style={{ fontSize: 22, margin: "2px 0 0", color: COLOR.textPrimary }}>
          <span style={{ color: ASTEROID_BELT_INFO.color }}>{ASTEROID_BELT_INFO.symbol}</span> {ASTEROID_BELT_INFO.name}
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
        <InfoPanel data={ASTEROID_BELT_INFO} />
      </div>
    </div>
  );
}
