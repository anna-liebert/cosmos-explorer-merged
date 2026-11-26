import React from "react";
import { Play, Pause } from "lucide-react";
import { COLOR } from "../theme.js";

// Time controls shared by the planet pages and the inner solar system page:
// play/pause, reverse, log-scaled speed, date picker, "Now". `children` lets a
// page add its own buttons at the end (e.g. the size toggle); `note` is an
// optional small caption under the bar.
export function formatRate(r) {
  const a = Math.abs(r);
  if (a >= 365.25) return `${(a / 365.25).toFixed(1)} yr/s`;
  if (a >= 1) return `${a.toFixed(a >= 10 ? 0 : 1)} d/s`;
  return `${(a * 24).toFixed(1)} h/s`;
}

export default function TimeBar({ paused, onPaused, reverse, onReverse, logRate, onLogRate, timeRate, simMs, onJump, note, children }) {
  const d = new Date(simMs);
  const dateStr = isNaN(d) ? "" : d.toISOString().slice(0, 10);
  const ghost = { padding: "6px 10px", borderRadius: 8, fontSize: 12, cursor: "pointer", background: "transparent", border: `1px solid ${COLOR.hairlineSoft}`, color: COLOR.textPrimary };
  return (
    <div style={{ position: "absolute", top: 76, left: "50%", transform: "translateX(-50%)", zIndex: 18, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, maxWidth: "calc(100% - 28px)" }}>
      <div
        style={{
          display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8,
          padding: "7px 12px", borderRadius: 12, background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`,
          backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        }}
      >
        <button className="cx-btn" onClick={() => onPaused(!paused)} title={paused ? "Play" : "Pause"} aria-label={paused ? "Play" : "Pause"}
          style={{ display: "flex", alignItems: "center", padding: "6px 8px", borderRadius: 8, background: "transparent", border: "1px solid transparent", color: COLOR.textPrimary, cursor: "pointer" }}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
        <button className="cx-btn" onClick={() => onReverse(!reverse)} title="Reverse time" aria-pressed={reverse}
          style={{ padding: "6px 9px", borderRadius: 8, fontSize: 12, cursor: "pointer", background: reverse ? "rgba(232,184,109,0.14)" : "transparent", border: `1px solid ${reverse ? COLOR.goldDim : "transparent"}`, color: reverse ? COLOR.gold : COLOR.textPrimary }}>
          {"◀◀"}
        </button>
        <input className="cx-range" type="range" min={-2} max={3.5} step={0.01} value={logRate}
          onChange={(e) => onLogRate(Number(e.target.value))} aria-label="Time speed" style={{ width: 120 }} />
        <span className="cx-mono" style={{ fontSize: 11, color: COLOR.textDim, minWidth: 64 }}>{paused ? "paused" : `${reverse ? "−" : ""}${formatRate(timeRate)}`}</span>
        <input type="date" value={dateStr} aria-label="Simulated date"
          onChange={(e) => { const t = Date.parse(e.target.value + "T12:00:00Z"); if (!isNaN(t)) onJump(t); }}
          style={{ background: "transparent", color: COLOR.textPrimary, border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 6, padding: "4px 6px", fontSize: 12 }} />
        <button className="cx-btn" onClick={() => onJump(Date.now())} title="Jump to today" style={ghost}>Now</button>
        {children}
      </div>
      {note && <div className="cx-mono" style={{ fontSize: 10, color: COLOR.textDim, opacity: 0.8, textAlign: "center" }}>{note}</div>}
    </div>
  );
}
