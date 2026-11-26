import React, { useState, useCallback } from "react";
import { ArrowLeft, Home as HomeIcon } from "lucide-react";
import { PLANETS, MOONS, SUN } from "../data/planets.js";
import RegionScene from "../components/RegionScene.jsx";
import TimeBar from "../components/TimeBar.jsx";
import InfoPanel from "../components/InfoPanel.jsx";
import { COLOR } from "../theme.js";

const INNER_PLANET_KEYS = ["mercury", "venus", "earth", "mars"];

export default function InnerSolarSystem({ onHome, onBack, onEnterSystem }) {
  const [selectedKey, setSelectedKey] = useState("sun");
  const [paused, setPaused] = useState(false);
  const [showStars, setShowStars] = useState(true);
  const [reverse, setReverse] = useState(false);
  const [logRate, setLogRate] = useState(Math.log10(12)); // 12 days/s: Earth laps in ~30 s
  const timeRate = Math.pow(10, logRate) * (reverse ? -1 : 1);
  const [simMs, setSimMs] = useState(() => Date.now());
  const [jumpTarget, setJumpTarget] = useState(null);
  const [jumpTick, setJumpTick] = useState(0);
  const handleDateChange = useCallback((ms) => setSimMs(ms), []);
  const jumpTo = useCallback((ms) => { setJumpTarget(ms); setJumpTick((t) => t + 1); setSimMs(ms); }, []);

  const allPlanets = INNER_PLANET_KEYS.map((k) => PLANETS.find((p) => p.key === k)).filter(Boolean);
  const allMoons = INNER_PLANET_KEYS.flatMap((k) => (MOONS[k] || []).map((m) => ({ ...m, parent: k })));

  const infoData =
    selectedKey === "sun" ? SUN :
    allMoons.find((m) => m.key === selectedKey) ||
    allPlanets.find((p) => p.key === selectedKey) ||
    SUN;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: COLOR.void, overflow: "hidden" }}>
      <RegionScene
        planetKeys={INNER_PLANET_KEYS} showBelt selectedKey={selectedKey} onSelect={setSelectedKey} showStars={showStars}
        paused={paused} timeRate={timeRate} initialDateMs={simMs} onDateChange={handleDateChange} jumpToMs={jumpTarget} jumpTick={jumpTick}
      />
      <TimeBar
        paused={paused} onPaused={setPaused} reverse={reverse} onReverse={setReverse}
        logRate={logRate} onLogRate={setLogRate} timeRate={timeRate} simMs={simMs} onJump={jumpTo}
        note="Planet orbits are true scale. Moon orbits are enlarged so they clear their planets; their plane, direction and timing are real."
      >
        <div style={{ width: 1, height: 18, background: COLOR.hairline }} />
        <button className="cx-btn" onClick={() => setShowStars((v) => !v)} aria-pressed={showStars} title="Show or hide the background stars"
          style={{ padding: "6px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer", background: showStars ? "rgba(232,184,109,0.14)" : "transparent", border: `1px solid ${showStars ? COLOR.goldDim : COLOR.hairlineSoft}`, color: showStars ? COLOR.gold : COLOR.textPrimary }}>
          Stars
        </button>
      </TimeBar>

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
      </div>

      {/* title */}
      <div style={{ position: "absolute", top: 18, left: "50%", transform: "translateX(-50%)", zIndex: 15, textAlign: "center", pointerEvents: "none" }}>
        <div className="cx-mono" style={{ fontSize: 10.5, letterSpacing: "0.3em", color: COLOR.cyan, opacity: 0.85 }}>
          SOLAR SYSTEM REGION
        </div>
        <h1 className="cx-display" style={{ fontSize: 22, margin: "2px 0 0", color: COLOR.textPrimary }}>
          Inner Solar System
        </h1>
      </div>

      {/* body picker row */}
      <div
        className="cx-scrollbar"
        style={{
          position: "absolute", bottom: 14, left: 14, right: "min(376px, 100%)", zIndex: 20,
          display: "flex", gap: 8, overflowX: "auto", padding: "4px 2px",
        }}
      >
        <button
          onClick={() => setSelectedKey("sun")}
          className="cx-btn"
          style={{
            flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
            background: selectedKey === "sun" ? "rgba(232,184,109,0.14)" : COLOR.panelSoft,
            border: `1px solid ${selectedKey === "sun" ? COLOR.goldDim : COLOR.hairlineSoft}`,
            color: selectedKey === "sun" ? COLOR.gold : COLOR.textPrimary,
          }}
        >
          Sun
        </button>
        {allPlanets.map((p) => (
          <button
            key={p.key}
            onClick={() => setSelectedKey(p.key)}
            onDoubleClick={() => onEnterSystem && onEnterSystem(p.key)}
            title="Double-click to open this planet's own page"
            className="cx-btn"
            style={{
              flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
              background: selectedKey === p.key ? "rgba(105,232,218,0.14)" : COLOR.panelSoft,
              border: `1px solid ${selectedKey === p.key ? COLOR.cyanDim : COLOR.hairlineSoft}`,
              color: selectedKey === p.key ? COLOR.cyan : COLOR.textPrimary,
            }}
          >
            {p.name}
          </button>
        ))}
      </div>

      <InfoPanel data={infoData} onClose={() => setSelectedKey("sun")} />
    </div>
  );
}
