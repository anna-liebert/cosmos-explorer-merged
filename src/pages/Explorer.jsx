import React, { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { PLANETS, SUN, DWARF_PLANETS, COMETS, ASTEROIDS, findMoon } from "../data/planets.js";
import ThreeScene from "../components/ThreeScene.jsx";
import Toolbar from "../components/Toolbar.jsx";
import Sidebar from "../components/Sidebar.jsx";
import { CLASS_COLORS, SUBCLASS_KEYS, subclassOf, dwarfSubclassOf, perihelionInfo } from "../data/classes.js";
import DatePopover from "../components/DatePopover.jsx";
import GravityPopover from "../components/GravityPopover.jsx";
import SandboxPanel from "../components/SandboxPanel.jsx";
import InfoPanel from "../components/InfoPanel.jsx";
import ComparePanel from "../components/ComparePanel.jsx";
import QuizPanel from "../components/QuizPanel.jsx";
import SearchPanel from "../components/SearchPanel.jsx";
import ShareModal from "../components/ShareModal.jsx";
import CollisionToast from "../components/CollisionToast.jsx";
import { formatMegatons, impactLabel } from "../lib/impactScale.js";

function displayNameFor(key) {
  if (key && key.startsWith("custom-")) return "The injected body";
  return PLANETS.find((p) => p.key === key)?.name || COMETS.find((p) => p.key === key)?.name || ASTEROIDS.find((p) => p.key === key)?.name || key;
}

// Mirrors the SANDBOX_PRESETS keys in ThreeScene.jsx / SIZES in SandboxPanel.jsx
// \u2014 just the display labels, for the launch toast.
const SANDBOX_SIZE_LABELS = {
  asteroid: "asteroid", comet: "comet", dwarf: "dwarf planet", moon: "moon",
  planet: "planet", giant: "gas giant", star: "star",
};

export default function ExplorerScreen({ onHome, onEnterSystem, onEnterBelt, initial }) {
  const [paused, setPaused] = useState(initial?.paused ?? false);
  const [speed, setSpeed] = useState(initial?.speed ?? 1);
  const [showLabels, setShowLabels] = useState(initial?.labels ?? true);
  const [realSize, setRealSize] = useState(initial?.realSize ?? false);
  const [systemScale, setSystemScale] = useState(initial?.systemScale ?? false);
  const [showStars, setShowStars] = useState(initial?.showStars ?? true);
  const [showMoons, setShowMoons] = useState(initial?.showMoons ?? true);
  const [majorMoonsOnly, setMajorMoonsOnly] = useState(initial?.majorOnly ?? false);
  // one on/off flag per class (8 classes, data/classes.js)
  const [classes, setClasses] = useState(() => Object.fromEntries(SUBCLASS_KEYS.map((k) => [k, !(initial?.hidden || []).includes(k)])));
  const [differentiate, setDifferentiate] = useState(initial?.differentiate ?? false);
  const [selectedKey, setSelectedKey] = useState(initial?.planet ?? null);
  const [resetTick, setResetTick] = useState(0);
  const [showCompare, setShowCompare] = useState(false);
  const [showQuiz, setShowQuiz] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showDatePopover, setShowDatePopover] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const [realGravity, setRealGravity] = useState(initial?.gravity ?? false);
  const [gravityStrength, setGravityStrength] = useState(initial?.gstrength ?? 1);
  const [showGravityPopover, setShowGravityPopover] = useState(false);
  const [physicsResetTick, setPhysicsResetTick] = useState(0);
  const [collisionToast, setCollisionToast] = useState(null);

  const [sandboxMode, setSandboxMode] = useState(false);
  const [sandboxSpeedAU, setSandboxSpeedAU] = useState(0.02);
  // sandboxSize is now a normalized 0-1 value (0=asteroid, 1=star)
  // 0.2 ≈ small comet/dwarf range for a good default
  const [sandboxSize, setSandboxSize] = useState(0.2);
  const [showSandboxPopover, setShowSandboxPopover] = useState(false);
  const [reverseTime, setReverseTime] = useState(false);

  const initialDateMs = useRef(initial?.date ?? Date.now()).current;
  const [dateMs, setDateMs] = useState(initialDateMs);
  const [jumpTarget, setJumpTarget] = useState(initialDateMs);
  const [jumpTick, setJumpTick] = useState(0);

  const selectedData = selectedKey === "sun"
    ? SUN
    : PLANETS.find((p) => p.key === selectedKey)
    || DWARF_PLANETS.find((p) => p.key === selectedKey)
    || COMETS.find((p) => p.key === selectedKey)
    || ASTEROIDS.find((p) => p.key === selectedKey)
    || (selectedKey ? findMoon(selectedKey) : null);

  const classOfSelected = (key) => { const d = DWARF_PLANETS.find((p) => p.key === key); if (d) return dwarfSubclassOf(d); const c = COMETS.find((p) => p.key === key) || ASTEROIDS.find((p) => p.key === key); return c ? subclassOf(c) : null; };
  // Picking a body that belongs to a hidden class (from the search panel or a shared link) switches that class back on, otherwise
  // the camera would fly to nothing.
  const selectBody = useCallback((key) => {
    if (key) {
      const sub = classOfSelected(key);
      if (sub) setClasses((c) => (c[sub] ? c : { ...c, [sub]: true }));
    }
    setSelectedKey(key);
  }, []);

  // Hiding a class while one of its bodies is selected would leave the camera following an invisible body, so deselect it.
  const toggleClass = (cls) => {
    if (classes[cls] && classOfSelected(selectedKey) === cls) setSelectedKey(null);
    setClasses((c) => ({ ...c, [cls]: !c[cls] }));
  };
  const setClassGroup = (keys, on) => {
    if (!on && keys.includes(classOfSelected(selectedKey))) setSelectedKey(null);
    setClasses((c) => { const n = { ...c }; keys.forEach((k) => { n[k] = on; }); return n; });
  };

  // Perihelion readout for comets and asteroids (two-body, from the stored elements). Recomputed only when the selection or the day changes.
  const nowJD = dateMs / 86400000 + 2440587.5;
  const perihelion = useMemo(() => {
    const d = selectedKey && (COMETS.find((c) => c.key === selectedKey) || ASTEROIDS.find((c) => c.key === selectedKey));
    return d ? perihelionInfo(d, Math.floor(nowJD)) : null;
  }, [selectedKey, Math.floor(nowJD)]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleJump = useCallback((ms) => {
    setDateMs(ms);
    setJumpTarget(ms);
    setJumpTick((t) => t + 1);
  }, []);

  const handleDateChange = useCallback((ms) => setDateMs(ms), []);

  const handleCollision = useCallback((info) => {
    const bang = formatMegatons(info.impactMegatons);
    const scale = impactLabel(info.impactMegatons);
    const message = info.type === "sun"
      ? `${displayNameFor(info.absorbedKey)} fell into the Sun \u2014 ~${bang} of TNT (${scale}).`
      : `${displayNameFor(info.absorbedKey)} collided with ${displayNameFor(info.survivorKey)} \u2014 they've merged. ~${bang} of TNT (${scale}).`;
    setCollisionToast(message);
    // if the panel was showing the body that just got absorbed, close it rather
    // than keep displaying facts about something that no longer exists in the sim
    setSelectedKey((prev) => (prev === info.absorbedKey ? null : prev));
  }, []);

  // sandbox mode needs the live N-body sim to have anything to inject into, so
  // switching it on always brings Real Gravity along; switching gravity off
  // takes sandbox mode with it, rather than leaving it on as dead UI. Reverse
  // time is the mirror image \u2014 it only makes sense in idealized mode (see
  // ThreeScene), so turning gravity on turns reverse off, same reasoning.
  const handleToggleGravity = useCallback((next) => {
    setRealGravity(next);
    if (!next) setSandboxMode(false);
    if (next) setReverseTime(false);
  }, []);
  const handleToggleSandbox = useCallback((next) => {
    setSandboxMode(next);
    if (next) { setRealGravity(true); setReverseTime(false); }
  }, []);
  const handleSandboxFire = useCallback(({ size, speedAU }) => {
    const label = SANDBOX_SIZE_LABELS[size] || size;
    const article = /^[aeiou]/i.test(label) ? "an" : "a";
    setCollisionToast(`Launched ${article} ${label} at ${speedAU < 0.001 ? speedAU.toExponential(1) : speedAU.toFixed(3)} AU/day (${(speedAU * 1731.46).toFixed(1)} km/s).`);
  }, []);
  const handleToggleReverseTime = useCallback((next) => {
    if (realGravity) return; // idealized-mode only, see Toolbar tooltip
    setReverseTime(next);
  }, [realGravity]);

  useEffect(() => {
    if (!collisionToast) return;
    const t = setTimeout(() => setCollisionToast(null), 7500);
    return () => clearTimeout(t);
  }, [collisionToast]);

  const shareUrl = useMemo(() => {
    try {
      const p = new URLSearchParams();
      p.set("screen", "explorer");
      p.set("date", String(Math.round(dateMs)));
      p.set("speed", String(speed));
      p.set("labels", showLabels ? "1" : "0");
      p.set("realSize", realSize ? "1" : "0");
      p.set("systemScale", systemScale ? "1" : "0");
      p.set("showMoons", showMoons ? "1" : "0");
      p.set("stars", showStars ? "1" : "0");
      p.set("majorOnly", majorMoonsOnly ? "1" : "0");
      const hidden = SUBCLASS_KEYS.filter((k) => !classes[k]);
      if (hidden.length) p.set("hide", hidden.join(","));
      p.set("diff", differentiate ? "1" : "0");
      p.set("paused", paused ? "1" : "0");
      p.set("gravity", realGravity ? "1" : "0");
      if (realGravity) p.set("gstrength", String(gravityStrength));
      if (selectedKey) p.set("planet", selectedKey);
      return `${window.location.origin}${window.location.pathname}?${p.toString()}`;
    } catch {
      return "";
    }
  }, [dateMs, speed, showLabels, realSize, systemScale, showMoons, showStars, majorMoonsOnly, classes, differentiate, paused, selectedKey, realGravity, gravityStrength]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <ThreeScene
        paused={paused}
        speed={speed}
        showLabels={showLabels}
        selectedKey={selectedKey}
        resetTick={resetTick}
        onSelect={setSelectedKey}
        onEnterSystem={onEnterSystem}
        onEnterBelt={onEnterBelt}
        initialDateMs={initialDateMs}
        jumpToMs={jumpTarget}
        jumpTick={jumpTick}
        onDateChange={handleDateChange}
        realGravity={realGravity}
        gravityStrength={gravityStrength}
        physicsResetTick={physicsResetTick}
        onCollision={handleCollision}
        sandboxMode={sandboxMode}
        sandboxSpeedAU={sandboxSpeedAU}
        sandboxSize={sandboxSize}
        onSandboxFire={handleSandboxFire}
        reverseTime={reverseTime}
        realSize={realSize}
        systemScale={systemScale}
        showMoons={showMoons}
        showStars={showStars}
        majorMoonsOnly={majorMoonsOnly}
        classes={classes}
        differentiate={differentiate}
        classColors={CLASS_COLORS}
      />

      <Toolbar
        paused={paused}
        onTogglePause={() => setPaused((p) => !p)}
        speed={speed}
        onSpeedChange={setSpeed}
        onReset={() => { setSelectedKey(null); setResetTick((t) => t + 1); }}
        showLabels={showLabels}
        onToggleLabels={() => setShowLabels((s) => !s)}
        realSize={realSize}
        onToggleRealSize={() => setRealSize((s) => !s)}
        systemScale={systemScale}
        onToggleSystemScale={() => setSystemScale((s) => !s)}
        showMoons={showMoons}
        onToggleMoons={() => setShowMoons((s) => !s)}
        showStars={showStars}
        onToggleStars={() => setShowStars((s) => !s)}
        majorMoonsOnly={majorMoonsOnly}
        onToggleMajorMoonsOnly={setMajorMoonsOnly}
        onOpenCompare={() => setShowCompare(true)}
        onOpenQuiz={() => setShowQuiz(true)}
        onOpenSearch={() => setShowSearch(true)}
        onHome={onHome}
        dateMs={dateMs}
        onToggleDate={() => { setShowGravityPopover(false); setShowSandboxPopover(false); setShowDatePopover((s) => !s); }}
        onOpenShare={() => setShowShare(true)}
        realGravity={realGravity}
        onToggleGravityPopover={() => { setShowDatePopover(false); setShowSandboxPopover(false); setShowGravityPopover((s) => !s); }}
        sandboxMode={sandboxMode}
        onToggleSandboxPopover={() => { setShowDatePopover(false); setShowGravityPopover(false); setShowSandboxPopover((s) => !s); }}
        reverseTime={reverseTime}
        onToggleReverseTime={handleToggleReverseTime}
      />

      <Sidebar
        showLabels={showLabels} onToggleLabels={() => setShowLabels((s) => !s)}
        realSize={realSize} onToggleRealSize={() => setRealSize((s) => !s)}
        systemScale={systemScale} onToggleSystemScale={() => setSystemScale((s) => !s)}
        showStars={showStars} onToggleStars={() => setShowStars((s) => !s)}
        showMoons={showMoons} onToggleMoons={() => setShowMoons((s) => !s)}
        majorMoonsOnly={majorMoonsOnly} onToggleMajorMoonsOnly={setMajorMoonsOnly}
        classes={classes} onToggleClass={toggleClass} onSetClassGroup={setClassGroup}
        differentiate={differentiate} onToggleDifferentiate={() => setDifferentiate((s) => !s)}
        realGravity={realGravity}
        onToggleGravityPopover={() => { setShowDatePopover(false); setShowSandboxPopover(false); setShowGravityPopover((s) => !s); }}
        sandboxMode={sandboxMode}
        onToggleSandboxPopover={() => { setShowDatePopover(false); setShowGravityPopover(false); setShowSandboxPopover((s) => !s); }}
      />

      {showDatePopover && (
        <DatePopover
          dateMs={dateMs}
          onClose={() => setShowDatePopover(false)}
          onJump={(ms) => { handleJump(ms); setShowDatePopover(false); }}
        />
      )}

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
          sandboxSize={sandboxSize}
          onSizeChange={setSandboxSize}
          realGravity={realGravity}
          onClose={() => setShowSandboxPopover(false)}
        />
      )}

      <InfoPanel data={selectedData} onClose={() => setSelectedKey(null)} perihelion={perihelion} nowJD={nowJD} onJumpToMs={handleJump} />

      <CollisionToast message={collisionToast} onDismiss={() => setCollisionToast(null)} />

      {showCompare && <ComparePanel onClose={() => setShowCompare(false)} />}
      {showQuiz && <QuizPanel onClose={() => setShowQuiz(false)} />}
      {showSearch && <SearchPanel onClose={() => setShowSearch(false)} onSelect={selectBody} dateMs={dateMs} />}
      {showShare && <ShareModal url={shareUrl} onClose={() => setShowShare(false)} />}
    </div>
  );
}
