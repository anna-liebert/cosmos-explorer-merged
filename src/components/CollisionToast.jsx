import React from "react";
import { Flame, X } from "lucide-react";
import { COLOR } from "../theme.js";

export default function CollisionToast({ message, onDismiss }) {
  const open = !!message;
  return (
    <div
      style={{
        position: "absolute", bottom: open ? 20 : -120, left: "50%", transform: "translateX(-50%)",
        zIndex: 35, transition: "bottom 320ms cubic-bezier(0.16, 1, 0.3, 1)",
        display: "flex", alignItems: "flex-start", gap: 10, maxWidth: "min(440px, 92vw)",
        padding: "12px 14px", borderRadius: 12, background: COLOR.panel,
        border: `1px solid ${COLOR.hairlineSoft}`, boxShadow: "0 16px 40px rgba(0,0,0,0.5)",
      }}
      aria-live="polite"
      aria-hidden={!open}
    >
      <Flame size={16} color={COLOR.gold} style={{ flexShrink: 0, marginTop: 2 }} />
      <span style={{ fontSize: 13, color: COLOR.textPrimary, lineHeight: 1.45 }}>{message}</span>
      <button
        className="cx-btn" onClick={onDismiss} aria-label="Dismiss"
        style={{
          marginLeft: "auto", flexShrink: 0, background: "transparent", border: "none",
          color: COLOR.textDim, cursor: "pointer", padding: 4,
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
