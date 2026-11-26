import React, { useState, useEffect, useRef } from "react";
import { Copy, Check } from "lucide-react";
import { COLOR } from "../theme.js";
import Overlay from "./Overlay.jsx";

export default function ShareModal({ url, onClose }) {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) { inputRef.current.focus(); inputRef.current.select(); }
  }, []);

  async function copy() {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        inputRef.current.select();
        document.execCommand("copy");
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      inputRef.current.select();
    }
  }

  return (
    <Overlay onClose={onClose} title="Share This View" eyebrow="SHAREABLE LINK">
      <p style={{ margin: "0 0 14px", fontSize: 13.5, color: COLOR.textDim, lineHeight: 1.6 }}>
        This link restores your current date, speed, labels, and selected planet for anyone who opens it.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          ref={inputRef} readOnly value={url}
          onFocus={(e) => e.target.select()}
          className="cx-mono"
          style={{
            flex: 1, minWidth: 0, background: COLOR.void, color: COLOR.textPrimary,
            border: `1px solid ${COLOR.hairline}`, borderRadius: 8, padding: "10px 12px", fontSize: 12,
          }}
        />
        <button
          className="cx-btn" onClick={copy}
          style={{
            display: "flex", alignItems: "center", gap: 6, padding: "0 16px", borderRadius: 8, border: "none",
            background: copied ? "#4CAF7D" : COLOR.gold, color: copied ? "#fff" : "#1A1206", fontWeight: 600,
            fontSize: 13, cursor: "pointer", flexShrink: 0,
          }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p style={{ margin: "16px 0 0", fontSize: 11.5, color: COLOR.textDim, lineHeight: 1.6 }}>
        Note: this link only works for other people once this app itself has been made accessible to
        them \u2014 e.g. via the Share button on this artifact. The link above just encodes <em>which view</em> to open, not new hosting.
      </p>
    </Overlay>
  );
}
