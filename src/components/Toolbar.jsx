import React from "react";
import {
  Play, Pause, RotateCcw, Columns3, HelpCircle, Home as HomeIcon,
  Gauge, Calendar, Share2, Rewind, Search,
} from "lucide-react";
import { COLOR } from "../theme.js";

function formatSimDate(ms) {
  try {
    return new Date(ms).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  } catch {
    return "\u2014";
  }
}

// Log-mapped so the slider is actually usable across a huge range (0.01x-3000x) —
// a linear slider would waste 99% of its travel below 10x. The number input
// bypasses the slider entirely for typing an exact value beyond what's easy to
// land on with a drag (e.g. watching Neptune's 165-year orbit complete in a
// reasonable time needs several hundred x).
// Lower bound is 0.01, not 0.1 — DAYS_PER_SECOND is a single global rate
// calibrated for planets, so even the slowest speed a planet-focused person
// wants still moves Saturn's tiny inner moons (real period under a day) at an
// unwatchable, unclickable blur. At 0.1x, Janus/Epimetheus complete a full
// orbit in ~0.77 real seconds; at 0.01x, ~7.7 seconds — the difference
// between "smear" and "actually see it happen."
const SPEED_MIN = 0.01;
const SPEED_MAX = 3000;
function sliderToSpeed(v) {
  const logMin = Math.log10(SPEED_MIN), logMax = Math.log10(SPEED_MAX);
  const speed = Math.pow(10, logMin + (v / 100) * (logMax - logMin));
  // Rounding to 1 decimal place collapses anything under 0.05 to 0 —
  // including the slider's own 0.01 floor (0.01*10=0.1, which itself
  // rounds to 0) — so the "slowest" setting silently became "paused" and
  // froze the whole sim. Below 1x needs the same finer rounding
  // formatSpeedForInput already uses, so 0.01 actually stays 0.01.
  const rounded = speed >= 1 ? Math.round(speed * 10) / 10 : Math.round(speed * 1000) / 1000;
  return Math.max(SPEED_MIN, rounded);
}
function speedToSlider(s) {
  const logMin = Math.log10(SPEED_MIN), logMax = Math.log10(SPEED_MAX);
  const clamped = Math.max(SPEED_MIN, Math.min(SPEED_MAX, s));
  return ((Math.log10(clamped) - logMin) / (logMax - logMin)) * 100;
}
function formatSpeedForInput(s) {
  if (s >= 100) return String(Math.round(s));
  if (s >= 1) return String(Math.round(s * 10) / 10);
  // below 1x needs more than one decimal place, or values like the new 0.01x
  // floor round straight to "0" — misleadingly looking paused/zero when the
  // actual underlying speed is still correct.
  return String(Math.round(s * 1000) / 1000);
}

export default function Toolbar({
  paused, onTogglePause, speed, onSpeedChange, onReset, showLabels, onToggleLabels,
  onOpenCompare, onOpenQuiz, onHome, dateMs, onToggleDate, onOpenShare,
  realGravity, onToggleGravityPopover, sandboxMode, onToggleSandboxPopover,
  reverseTime, onToggleReverseTime, realSize, onToggleRealSize,
  showMoons, onToggleMoons, showStars, onToggleStars, majorMoonsOnly, onToggleMajorMoonsOnly,
  systemScale, onToggleSystemScale,
  onOpenSearch,
}) {
  const btnStyle = (active) => ({
    display: "flex", alignItems: "center", gap: 6, padding: "8px 11px", borderRadius: 8,
    background: active ? "rgba(232,184,109,0.14)" : "transparent",
    border: `1px solid ${active ? COLOR.goldDim : "transparent"}`,
    color: active ? COLOR.gold : COLOR.textPrimary, cursor: "pointer", fontSize: 13, fontWeight: 500,
  });
  return (
    <div
      className="cx-scrollbar"
      style={{
        position: "absolute", top: 14, left: 14, right: 14, zIndex: 20,
        display: "flex", alignItems: "center", gap: 6, flexWrap: "nowrap", overflowX: "auto",
        padding: "8px 10px", borderRadius: 12, background: COLOR.panelSoft,
        border: `1px solid ${COLOR.hairlineSoft}`, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
      }}
    >
      <button className="cx-btn" onClick={onHome} style={btnStyle(false)} title="Back to home" aria-label="Back to home">
        <HomeIcon size={16} />
      </button>
      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />

      <button className="cx-btn" onClick={onTogglePause} style={btnStyle(paused)} aria-label={paused ? "Resume" : "Pause"}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
        <span style={{ display: "none" }} className="cx-hide-sm">{paused ? "Resume" : "Pause"}</span>
      </button>

      <button
        className="cx-btn"
        onClick={() => { if (!realGravity) onToggleReverseTime(!reverseTime); }}
        style={{ ...btnStyle(reverseTime), opacity: realGravity ? 0.35 : 1, cursor: realGravity ? "not-allowed" : "pointer" }}
        aria-label="Reverse time"
        aria-disabled={realGravity}
        title={realGravity ? "Reverse time is idealized-mode only \u2014 turn off Real Gravity first" : "Reverse time direction"}
      >
        <Rewind size={15} />
        <span className="cx-hide-sm">Reverse</span>
      </button>

      <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "0 10px", flexShrink: 0 }}>
        <Gauge size={15} color={COLOR.textDim} />
        <input
          className="cx-range" type="range" min="0" max="100" step="0.5"
          value={speedToSlider(speed)}
          onChange={(e) => onSpeedChange(sliderToSpeed(parseFloat(e.target.value)))}
          style={{ width: 84 }} aria-label="Orbit speed"
        />
        <input
          type="number" min={SPEED_MIN} max={SPEED_MAX} step="0.1"
          value={formatSpeedForInput(speed)}
          onChange={(e) => {
            const v = parseFloat(e.target.value);
            if (!Number.isNaN(v)) onSpeedChange(Math.max(SPEED_MIN, Math.min(SPEED_MAX, v)));
          }}
          className="cx-mono cx-number-input"
          style={{
            width: 52, background: COLOR.void, color: COLOR.textPrimary, border: `1px solid ${COLOR.hairline}`,
            borderRadius: 6, padding: "3px 5px", fontSize: 11.5,
          }}
          aria-label="Exact orbit speed"
        />
        <span className="cx-mono" style={{ fontSize: 11, color: COLOR.textDim }}>x</span>
      </div>

      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />

      <button className="cx-btn" onClick={onReset} style={btnStyle(false)} aria-label="Reset camera">
        <RotateCcw size={15} /><span className="cx-hide-sm">Reset</span>
      </button>

      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />

      <button className="cx-btn" onClick={onToggleDate} style={btnStyle(false)} aria-label="Jump to date" title="Jump to a date">
        <Calendar size={15} />
        <span className="cx-mono" style={{ fontSize: 11.5, color: COLOR.textDim }}>{formatSimDate(dateMs)}</span>
      </button>

      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />


      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />

      <button className="cx-btn" onClick={onOpenSearch} style={btnStyle(false)} aria-label="Search for a body">
        <Search size={15} /><span className="cx-hide-sm">Search</span>
      </button>
      <button className="cx-btn" onClick={onOpenCompare} style={btnStyle(false)} aria-label="Compare planets">
        <Columns3 size={15} /><span className="cx-hide-sm">Compare</span>
      </button>
      <button className="cx-btn" onClick={onOpenQuiz} style={btnStyle(false)} aria-label="Start quiz">
        <HelpCircle size={15} /><span className="cx-hide-sm">Quiz</span>
      </button>

      <div style={{ width: 1, height: 20, background: COLOR.hairline, flexShrink: 0 }} />

      <button
        className="cx-btn" onClick={onOpenShare}
        style={{ ...btnStyle(false), background: COLOR.goldDim, border: `1px solid ${COLOR.goldDim}`, color: COLOR.gold, marginLeft: "auto" }}
        aria-label="Share this view"
      >
        <Share2 size={15} /><span className="cx-hide-sm">Share</span>
      </button>
    </div>
  );
}
