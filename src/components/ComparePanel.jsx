import React, { useState } from "react";
import { COLOR } from "../theme.js";
import { PLANETS } from "../data/planets.js";
import Overlay from "./Overlay.jsx";

export default function ComparePanel({ onClose }) {
  const [k1, setK1] = useState("earth");
  const [k2, setK2] = useState("mars");
  const p1 = PLANETS.find((p) => p.key === k1);
  const p2 = PLANETS.find((p) => p.key === k2);

  const rows = [
    ["Distance from Sun", (p) => p.distanceFromSun],
    ["Diameter", (p) => p.diameter],
    ["Gravity", (p) => p.gravity],
    ["Avg. Temperature", (p) => p.temperature],
    ["Length of Day", (p) => p.dayLength],
    ["Length of Year", (p) => p.yearLength],
    ["Number of Moons", (p) => p.moons],
  ];

  const selectStyle = {
    background: COLOR.panel, color: COLOR.textPrimary, border: `1px solid ${COLOR.hairline}`,
    borderRadius: 8, padding: "8px 10px", fontSize: 13, width: "100%",
  };

  return (
    <Overlay onClose={onClose} title="Compare Planets" eyebrow="SIDE-BY-SIDE ANALYSIS">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 18 }}>
        <div>
          <label style={{ fontSize: 11, color: COLOR.textDim, display: "block", marginBottom: 6 }}>Planet 1</label>
          <select className="cx-select" style={selectStyle} value={k1} onChange={(e) => setK1(e.target.value)}>
            {PLANETS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 11, color: COLOR.textDim, display: "block", marginBottom: 6 }}>Planet 2</label>
          <select className="cx-select" style={selectStyle} value={k2} onChange={(e) => setK2(e.target.value)}>
            {PLANETS.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </div>
      </div>

      <div style={{ border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 1fr", background: "rgba(255,255,255,0.03)" }}>
          <div style={{ padding: "10px 14px", fontSize: 11, color: COLOR.textDim }}>PROPERTY</div>
          <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 600, color: p1?.color, display: "flex", alignItems: "center", gap: 6 }}>
            {p1?.symbol} {p1?.name}
          </div>
          <div style={{ padding: "10px 14px", fontSize: 13, fontWeight: 600, color: p2?.color, display: "flex", alignItems: "center", gap: 6 }}>
            {p2?.symbol} {p2?.name}
          </div>
        </div>
        {rows.map(([label, get], i) => (
          <div key={label} style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 1fr", borderTop: `1px solid ${COLOR.hairlineSoft}` }}>
            <div style={{ padding: "10px 14px", fontSize: 12.5, color: COLOR.textDim }}>{label}</div>
            <div className="cx-mono" style={{ padding: "10px 14px", fontSize: 12.5 }}>{p1 ? get(p1) : "\u2014"}</div>
            <div className="cx-mono" style={{ padding: "10px 14px", fontSize: 12.5 }}>{p2 ? get(p2) : "\u2014"}</div>
          </div>
        ))}
      </div>
    </Overlay>
  );
}
