import React, { useMemo, useState, useEffect, useCallback } from "react";
import { ArrowLeft, Home as HomeIcon, ChevronDown, ChevronUp, Orbit, Rocket } from "lucide-react";
import { PLANETS, DWARF_PLANETS, MOONS, isMajorMoon, GM_SUN } from "../data/planets.js";
import SystemScene from "../components/SystemScene.jsx";
import TimeBar from "../components/TimeBar.jsx";
import InfoPanel from "../components/InfoPanel.jsx";
import GravityPopover from "../components/GravityPopover.jsx";
import SandboxPanel from "../components/SandboxPanel.jsx";
import CollisionToast from "../components/CollisionToast.jsx";
import { formatMegatons, impactLabel } from "../lib/impactScale.js";
import { COLOR } from "../theme.js";

function displayNameFor(allMoons, planet, key) {
  if (key && key.startsWith("custom-")) return "The injected body";
  if (key === planet.key) return planet.name;
  return allMoons.find((m) => m.key === key)?.name || key;
}

export default function PlanetSystem({ planetKey, onBack, onHome }) {
  const planet = useMemo(
    () => PLANETS.find((p) => p.key === planetKey) || DWARF_PLANETS.find((p) => p.key === planetKey) || null,
    [planetKey]
  );
  const allMoons = useMemo(() => MOONS[planetKey] || [], [planetKey]);
  // Systems with a long tail of barely-characterized moonlets (Jupiter,
  // Saturn) default to major moons only — see isMajorMoon in data/planets.js.
  // Systems that aren't actually cluttered (Uranus, Neptune, everything else)
  // lose little or nothing to this filter. "Show all" reveals the rest,
  // applied to BOTH the picker row below and the 3D orbit view together,
  // since a hidden moon with a live orbit ring would be a confusing mismatch.
  const majorMoons = useMemo(() => allMoons.filter(isMajorMoon), [allMoons]);
  const hiddenCount = allMoons.length - majorMoons.length;
  const [showAllMoons, setShowAllMoons] = useState(false);
  const moons = showAllMoons ? allMoons : majorMoons;

  // ---- simulated time (drives moon positions, the Sun's direction, and the
  // physics step rate) ----
  // Default rate: the fastest major moon takes ~8 real seconds per orbit.
  const defaultRate = useMemo(() => {
    const list = allMoons.filter(isMajorMoon).filter((m) => m.periodDays);
    const minP = list.length ? Math.min(...list.map((m) => Math.abs(m.periodDays))) : 40;
    return Math.min(500, Math.max(0.02, minP / 8));
  }, [allMoons]);
  const [paused, setPaused] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [logRate, setLogRate] = useState(Math.log10(defaultRate));
  useEffect(() => { setLogRate(Math.log10(defaultRate)); setPaused(false); setReverse(false); }, [defaultRate, planetKey]);
  const timeRate = Math.pow(10, logRate) * (reverse ? -1 : 1);
  const [simMs, setSimMs] = useState(() => Date.now());
  const [jumpTarget, setJumpTarget] = useState(null);
  const [jumpTick, setJumpTick] = useState(0);
  const [realSize, setRealSize] = useState(false);
  const [showStars, setShowStars] = useState(true);
  // ring particles (Uranus, Neptune): live vs analytic counts reported by the scene
  const [ringStatus, setRingStatus] = useState(null);
  const handleRingStatus = useCallback((s) => setRingStatus((p) => (p && p.live === s.live && p.total === s.total && p.absorbed === s.absorbed ? p : s)), []);
  useEffect(() => { setRingStatus(null); }, [planetKey]);
  const handleDateChange = useCallback((ms) => setSimMs(ms), []);
  const jumpTo = useCallback((ms) => { setJumpTarget(ms); setJumpTick((t) => t + 1); setSimMs(ms); }, []);

  const [selectedKey, setSelectedKey] = useState(planetKey);
  useEffect(() => { setSelectedKey(planetKey); setShowAllMoons(false); }, [planetKey]);

  // ---- Real Gravity + Inject a Body, scoped to this one planet's family ----
  // (Sun + this planet + its moons + anything injected — see SystemScene.jsx
  // and src/physics/localGravity.js.) Mirrors Explorer.jsx's own state shape
  // so GravityPopover/SandboxPanel/CollisionToast — already built for that
  // page — work here unchanged.
  const [realGravity, setRealGravity] = useState(false);
  const [gravityStrength, setGravityStrength] = useState(1);
  const [showGravityPopover, setShowGravityPopover] = useState(false);
  const [physicsResetTick, setPhysicsResetTick] = useState(0);
  const [collisionToast, setCollisionToast] = useState(null);
  const [sandboxMode, setSandboxMode] = useState(false);
  // A useful launch speed here is the circular speed at the innermost moon's distance
  // (Mars ~2.1 km/s at Phobos, Earth ~1.0 km/s at Luna). The old fixed 0.02 AU/day
  // (35 km/s) is far above escape speed for any moon system, so injections just flew past.
  const circularPreset = useMemo(() => {
    if (!planet || !planet.massSolar) return null;
    let best = null;
    for (const m of allMoons) {
      const a = m.orbitAU || (m.periodDays ? Math.cbrt(GM_SUN * planet.massSolar * Math.pow(m.periodDays / (2 * Math.PI), 2)) : 0);
      if (a > 0 && (!best || a < best.a)) best = { a, name: m.name };
    }
    if (!best) return null;
    return { speedAU: Math.sqrt((GM_SUN * planet.massSolar) / best.a), label: best.name };
  }, [planet, allMoons]);
  const [sandboxSpeedAU, setSandboxSpeedAU] = useState(() => (circularPreset ? circularPreset.speedAU : 0.02));
  const [sandboxSize, setSandboxSize] = useState(0.2);
  const [showSandboxPopover, setShowSandboxPopover] = useState(false);

  // sandbox mode needs the live local sim running to have anything to
  // inject into — same reasoning as Explorer.jsx's handleToggleGravity/
  // handleToggleSandbox pair.
  const handleToggleGravity = useCallback((next) => {
    setRealGravity(next);
    if (!next) setSandboxMode(false);
  }, []);
  const handleToggleSandbox = useCallback((next) => {
    setSandboxMode(next);
    if (next) setRealGravity(true);
  }, []);
  const handleSandboxFire = useCallback(({ speedAU, refKey, vCircRatio }) => {
    const kms = speedAU * 1731.4568;
    const sp = kms >= 1 ? `${kms.toFixed(kms >= 10 ? 0 : 1)} km/s` : `${(kms * 1000).toFixed(0)} m/s`;
    const refName = refKey ? displayNameFor(allMoons, planet || { key: planetKey, name: "" }, refKey) : "the planet";
    let how = "";
    if (vCircRatio != null) {
      how = vCircRatio >= Math.SQRT2 ? " \u2014 above escape speed, so it flies past on an open path."
        : vCircRatio >= 0.05 ? ` \u2014 ${vCircRatio.toFixed(2)}\u00D7 circular speed, so it is bound and curves round it.`
        : " \u2014 far below orbital speed, so it falls straight in.";
    }
    setCollisionToast(`Launched at ${sp} relative to ${refName}${how}`);
  }, [allMoons, planet, planetKey]);
  const handleCollision = useCallback((info) => {
    const bang = formatMegatons(info.impactMegatons);
    const scale = impactLabel(info.impactMegatons);
    setCollisionToast(`${displayNameFor(allMoons, planet || { key: planetKey, name: "" }, info.absorbedKey)} collided with ${displayNameFor(allMoons, planet || { key: planetKey, name: "" }, info.survivorKey)} — they've merged. ~${bang} of TNT (${scale}).`);
    setSelectedKey((prev) => (prev === info.absorbedKey ? null : prev));
  }, [allMoons, planet, planetKey]);

  useEffect(() => {
    if (!collisionToast) return;
    const t = setTimeout(() => setCollisionToast(null), 7500);
    return () => clearTimeout(t);
  }, [collisionToast]);

  // Both switch off when leaving this planet's page entirely — a fresh
  // system shouldn't silently inherit an injected-body sim from the last one.
  useEffect(() => { setRealGravity(false); setSandboxMode(false); setShowGravityPopover(false); setShowSandboxPopover(false); }, [planetKey]);

  if (!planet) {
    // Shouldn't normally happen (only reachable by clicking a real planet/dwarf
    // mesh), but bail out gracefully rather than rendering a blank page.
    return (
      <div style={{ position: "relative", width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: COLOR.void, color: COLOR.textDim }}>
        <div style={{ textAlign: "center" }}>
          <p>That system couldn't be found.</p>
          <button className="cx-btn" onClick={onBack} style={{ marginTop: 10, background: COLOR.gold, color: "#1A1206", border: "none", borderRadius: 999, padding: "10px 22px", cursor: "pointer" }}>
            Back to Solar System
          </button>
        </div>
      </div>
    );
  }

  // selectedMoon must be found in allMoons (not the filtered `moons`), so a
  // moon opened via search/link while collapsed to major-only still resolves.
  const selectedMoon = selectedKey !== planetKey ? allMoons.find((m) => m.key === selectedKey) : null;
  const infoData = selectedMoon ? { ...selectedMoon, parent: planetKey } : planet;

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", background: COLOR.void, overflow: "hidden" }}>
      <SystemScene
        key={planetKey} planet={planet} moons={moons} selectedKey={selectedKey} onSelect={setSelectedKey}
        realGravity={realGravity} gravityStrength={gravityStrength} physicsResetTick={physicsResetTick} onCollision={handleCollision}
        sandboxMode={sandboxMode} sandboxSpeedAU={sandboxSpeedAU} sandboxSize={sandboxSize} onSandboxFire={handleSandboxFire}
        paused={paused} timeRate={timeRate} realSize={realSize} showStars={showStars} initialDateMs={simMs}
        onDateChange={handleDateChange} jumpToMs={jumpTarget} jumpTick={jumpTick} onRingStatus={handleRingStatus}
      />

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
        <button
          className="cx-btn" onClick={() => { setShowSandboxPopover(false); setShowGravityPopover((s) => !s); }}
          title="Real Gravity" aria-label="Toggle real gravity panel" aria-pressed={realGravity}
          style={{
            display: "flex", alignItems: "center", gap: 6, padding: "8px 11px", borderRadius: 8,
            background: realGravity ? "rgba(232,184,109,0.14)" : "transparent",
            border: `1px solid ${realGravity ? COLOR.goldDim : "transparent"}`,
            color: realGravity ? COLOR.gold : COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500,
          }}
        >
          <Orbit size={16} /><span className="cx-hide-sm">Gravity</span>
        </button>
        <button
          className="cx-btn" onClick={() => { setShowGravityPopover(false); setShowSandboxPopover((s) => !s); }}
          title="Inject a Body" aria-label="Toggle inject-a-body panel" aria-pressed={sandboxMode}
          style={{
            display: "flex", alignItems: "center", gap: 6, padding: "8px 11px", borderRadius: 8,
            background: sandboxMode ? "rgba(232,184,109,0.14)" : "transparent",
            border: `1px solid ${sandboxMode ? COLOR.goldDim : "transparent"}`,
            color: sandboxMode ? COLOR.gold : COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500,
          }}
        >
          <Rocket size={16} /><span className="cx-hide-sm">Inject</span>
        </button>
      </div>

      <TimeBar
        paused={paused} onPaused={setPaused} reverse={reverse} onReverse={setReverse}
        logRate={logRate} onLogRate={setLogRate} timeRate={timeRate} simMs={simMs} onJump={jumpTo}
      >
        <div style={{ width: 1, height: 18, background: COLOR.hairline }} />
        <button className="cx-btn" onClick={() => setRealSize((v) => !v)} aria-pressed={realSize}
          title={realSize ? "Bodies at true size relative to their orbits (tiny!)" : "Bodies enlarged so they are visible; orbits are always true scale"}
          style={{ padding: "6px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer", background: realSize ? "rgba(232,184,109,0.14)" : "transparent", border: `1px solid ${realSize ? COLOR.goldDim : COLOR.hairlineSoft}`, color: realSize ? COLOR.gold : COLOR.textPrimary }}>
          {realSize ? "True size" : "Enlarged"}
        </button>
        <button className="cx-btn" onClick={() => setShowStars((v) => !v)} aria-pressed={showStars} title="Show or hide the background stars"
          style={{ padding: "6px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer", background: showStars ? "rgba(232,184,109,0.14)" : "transparent", border: `1px solid ${showStars ? COLOR.goldDim : COLOR.hairlineSoft}`, color: showStars ? COLOR.gold : COLOR.textPrimary }}>
          Stars
        </button>
        {ringStatus && (
          <span title="Ring particles: with Real Gravity on, as many as the frame can afford move under real gravity (live); the rest follow fixed circular orbits. Faster simulation speeds mean fewer live."
            style={{ fontSize: 11, color: COLOR.textDim, whiteSpace: "nowrap" }}>
            Rings: {ringStatus.live > 0 ? `${ringStatus.live.toLocaleString()} live / ${(ringStatus.total - ringStatus.absorbed - ringStatus.live).toLocaleString()} analytic` : "analytic orbits"}
          </span>
        )}
      </TimeBar>

      {showGravityPopover && (
        <GravityPopover
          realGravity={realGravity}
          onToggle={handleToggleGravity}
          gravityStrength={gravityStrength}
          onStrengthChange={setGravityStrength}
          onRestart={() => setPhysicsResetTick((t) => t + 1)}
          onClose={() => setShowGravityPopover(false)}
        />
      )}
      {showSandboxPopover && (
        <SandboxPanel
          sandboxMode={sandboxMode}
          onToggle={handleToggleSandbox}
          sandboxSpeedAU={sandboxSpeedAU}
          onSpeedChange={setSandboxSpeedAU}
          presetSpeed={circularPreset}
          sandboxSize={sandboxSize}
          onSizeChange={setSandboxSize}
          realGravity={realGravity}
          onClose={() => setShowSandboxPopover(false)}
        />
      )}
      <CollisionToast message={collisionToast} onDismiss={() => setCollisionToast(null)} />

      {/* system title */}
      <div style={{ position: "absolute", top: 18, left: "50%", transform: "translateX(-50%)", zIndex: 15, textAlign: "center", pointerEvents: "none" }}>
        <div className="cx-mono" style={{ fontSize: 10.5, letterSpacing: "0.3em", color: COLOR.cyan, opacity: 0.85 }}>
          {planet.dwarf ? "DWARF PLANET SYSTEM" : "PLANETARY SYSTEM"}
        </div>
        <h1 className="cx-display" style={{ fontSize: 22, margin: "2px 0 0", color: COLOR.textPrimary }}>
          <span style={{ color: planet.color || COLOR.gold }}>{planet.symbol}</span> {planet.name}
        </h1>
      </div>

      {/* moon quick-picker */}
      {allMoons.length > 0 && (
        <div
          className="cx-scrollbar"
          style={{
            position: "absolute", bottom: 14, left: 14, right: "min(376px, 100%)", zIndex: 20,
            display: "flex", gap: 8, overflowX: "auto", padding: "4px 2px",
          }}
        >
          <button
            onClick={() => setSelectedKey(planetKey)}
            className="cx-btn"
            style={{
              flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
              background: selectedKey === planetKey ? "rgba(232,184,109,0.14)" : COLOR.panelSoft,
              border: `1px solid ${selectedKey === planetKey ? COLOR.goldDim : COLOR.hairlineSoft}`,
              color: selectedKey === planetKey ? COLOR.gold : COLOR.textPrimary,
            }}
          >
            {planet.name}
          </button>
          {moons.map((m) => (
            <button
              key={m.key}
              onClick={() => setSelectedKey(m.key)}
              className="cx-btn"
              style={{
                flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
                background: selectedKey === m.key ? "rgba(105,232,218,0.14)" : COLOR.panelSoft,
                border: `1px solid ${selectedKey === m.key ? COLOR.cyanDim : COLOR.hairlineSoft}`,
                color: selectedKey === m.key ? COLOR.cyan : COLOR.textPrimary,
              }}
            >
              {m.name}
            </button>
          ))}
          {hiddenCount > 0 && (
            <button
              onClick={() => setShowAllMoons((v) => !v)}
              className="cx-btn"
              title={showAllMoons ? "Hide the smaller, barely-characterized moons" : `${hiddenCount} more small/provisional moons not shown`}
              style={{
                flexShrink: 0, padding: "8px 14px", borderRadius: 999, fontSize: 12.5, fontWeight: 500, cursor: "pointer",
                display: "flex", alignItems: "center", gap: 5,
                background: "transparent", border: `1px dashed ${COLOR.hairlineSoft}`, color: COLOR.textDim,
              }}
            >
              {showAllMoons ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {showAllMoons ? "Show major only" : `Show all ${allMoons.length}`}
            </button>
          )}
        </div>
      )}

      {allMoons.length === 0 && (
        <div
          className="cx-mono"
          style={{
            position: "absolute", bottom: 18, left: 14, zIndex: 15, fontSize: 11, letterSpacing: "0.08em",
            color: COLOR.textDim, background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`,
            borderRadius: 8, padding: "8px 12px",
          }}
        >
          No known moons
        </div>
      )}

      <InfoPanel data={infoData} onClose={() => setSelectedKey(planetKey)} />
    </div>
  );
}
