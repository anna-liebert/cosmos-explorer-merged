import React, { useState, useEffect, useRef } from "react";
import { COLOR } from "../theme.js";

export default function DatePopover({ dateMs, onClose, onJump }) {
  const toInputValue = (ms) => {
    const d = new Date(ms);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };
  const [value, setValue] = useState(toInputValue(dateMs));
  const popRef = useRef(null);

  useEffect(() => {
    function onDocClick(e) {
      if (popRef.current && !popRef.current.contains(e.target)) onClose();
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [onClose]);

  function commit() {
    const parts = value.split("-").map(Number);
    if (parts.length === 3 && !parts.some(Number.isNaN)) {
      const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
      onJump(d.getTime());
    }
  }

  const YEAR_MS = 365.25 * 86400000;
  const inputStyle = {
    background: COLOR.void, color: COLOR.textPrimary, border: `1px solid ${COLOR.hairline}`,
    borderRadius: 8, padding: "9px 10px", fontSize: 13, width: "100%",
  };
  const quickBtn = {
    padding: "6px 9px", borderRadius: 7, border: `1px solid ${COLOR.hairline}`, background: "transparent",
    color: COLOR.textDim, fontSize: 11.5, cursor: "pointer",
  };

  return (
    <div
      ref={popRef}
      className="cx-scrollbar"
      style={{
        position: "absolute", top: 76, left: 218, zIndex: 30, width: "min(280px, 90vw)",
        background: COLOR.panel, border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 12,
        padding: 16, boxShadow: "0 20px 50px rgba(0,0,0,0.5)", animation: "cx-fade-up 200ms ease both",
      }}
    >
      <div className="cx-mono" style={{ fontSize: 11, letterSpacing: "0.2em", color: COLOR.cyan, marginBottom: 10 }}>
        JUMP TO DATE
      </div>
      <input type="date" className="cx-select" value={value} onChange={(e) => setValue(e.target.value)} style={inputStyle} />

      <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
        <button className="cx-btn" style={quickBtn} onClick={() => onJump(dateMs - YEAR_MS * 10)}>\u221210y</button>
        <button className="cx-btn" style={quickBtn} onClick={() => onJump(dateMs - YEAR_MS)}>\u22121y</button>
        <button className="cx-btn" style={quickBtn} onClick={() => onJump(Date.now())}>Today</button>
        <button className="cx-btn" style={quickBtn} onClick={() => onJump(dateMs + YEAR_MS)}>+1y</button>
        <button className="cx-btn" style={quickBtn} onClick={() => onJump(dateMs + YEAR_MS * 10)}>+10y</button>
      </div>

      <button
        className="cx-btn" onClick={commit}
        style={{
          marginTop: 12, width: "100%", padding: "10px 0", borderRadius: 8, border: "none",
          background: COLOR.gold, color: "#1A1206", fontWeight: 600, fontSize: 13, cursor: "pointer",
        }}
      >
        Go
      </button>
      <p style={{ margin: "10px 0 0", fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.5 }}>
        Positions come from real orbital mechanics (Kepler's equation) for the exact date \u2014 an idealized two-body path, or true mutual gravity if Real Gravity mode is on.
      </p>
    </div>
  );
}
