import React from "react";
import { X } from "lucide-react";
import { COLOR } from "../theme.js";

export default function Overlay({ onClose, title, eyebrow, children }) {
  return (
    <div
      style={{
        position: "absolute", inset: 0, zIndex: 40, display: "flex", alignItems: "center", justifyContent: "center",
        padding: 16, background: "rgba(5,7,13,0.6)", backdropFilter: "blur(4px)", animation: "cx-flash-in 200ms ease both",
      }}
      onClick={onClose}
    >
      <div
        className="cx-scrollbar"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "min(520px, 100%)", maxHeight: "88vh", overflowY: "auto", borderRadius: 16,
          background: COLOR.panel, border: `1px solid ${COLOR.hairlineSoft}`, padding: 24,
          boxShadow: "0 30px 80px rgba(0,0,0,0.5)", animation: "cx-fade-up 260ms ease both",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4 }}>
          <div>
            <div className="cx-mono" style={{ fontSize: 11, letterSpacing: "0.25em", color: COLOR.cyan, marginBottom: 6 }}>{eyebrow}</div>
            <h2 className="cx-display" style={{ fontSize: 24, margin: 0 }}>{title}</h2>
          </div>
          <button
            className="cx-btn" onClick={onClose} aria-label="Close"
            style={{ background: "transparent", border: `1px solid ${COLOR.hairline}`, borderRadius: 8, color: COLOR.textDim, padding: 7, cursor: "pointer" }}
          >
            <X size={16} />
          </button>
        </div>
        <div style={{ marginTop: 18 }}>{children}</div>
      </div>
    </div>
  );
}
