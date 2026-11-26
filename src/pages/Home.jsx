import React from "react";
import { ChevronRight, ChevronDown } from "lucide-react";
import { COLOR } from "../theme.js";
import Starfield from "../components/Starfield.jsx";

// Two grouped menus instead of a row of pills. Every entry opens a page that already exists.
const QUICK_MENUS = [
  { label: "Planets", items: [
    { label: "Inner Solar System", kind: "region", key: "inner" },
    { label: "Mercury", kind: "system", key: "mercury" },
    { label: "Venus", kind: "system", key: "venus" },
    { label: "Earth", kind: "system", key: "earth" },
    { label: "Mars", kind: "system", key: "mars" },
    { label: "Jupiter", kind: "system", key: "jupiter" },
    { label: "Saturn", kind: "system", key: "saturn" },
    { label: "Uranus", kind: "system", key: "uranus" },
    { label: "Neptune", kind: "system", key: "neptune" },
  ] },
  { label: "Dwarf Planets", items: [
    { label: "Ceres", kind: "system", key: "ceres" },
    { label: "Pluto", kind: "system", key: "pluto" },
    { label: "Haumea", kind: "system", key: "haumea" },
    { label: "Makemake", kind: "system", key: "makemake" },
    { label: "Eris", kind: "system", key: "eris" },
    { divider: "Candidates and other large TNOs" },
    { label: "Quaoar", kind: "system", key: "quaoar" },
    { label: "Orcus", kind: "system", key: "orcus" },
    { label: "Gonggong", kind: "system", key: "gonggong" },
    { label: "Salacia", kind: "system", key: "salacia" },
    { label: "Sedna", kind: "system", key: "sedna" },
    { label: "2012 VP113", kind: "system", key: "vp113" },
    { label: "Lele\u0101k\u016bhonua", kind: "system", key: "leleakuhonua" },
  ] },
];

export default function HomeScreen({ onStart, onEnterSystem, onEnterRegion }) {
  const [openMenu, setOpenMenu] = React.useState(null);
  // The App root clips overflow (overflow: hidden) and these buttons sit low on the page, so a list opening DOWNWARD ran off the screen and
  // looked like the menu did not open. On open we measure the room below and above the button and open toward the larger side, with the
  // list height capped to that room (it scrolls inside).
  const [menuPlace, setMenuPlace] = React.useState({ up: false, maxH: 360 });
  const toggleMenu = (label, open, btn) => {
    if (open) { setOpenMenu(null); return; }
    const r = btn.getBoundingClientRect(), vh = window.innerHeight || 800, below = vh - r.bottom - 16, above = r.top - 16;
    const up = below < 280 && above > below;
    setMenuPlace({ up, maxH: Math.max(160, Math.min(up ? above : below, vh * 0.6)) });
    setOpenMenu(label);
  };
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      <Starfield density={220} />
      <div
        style={{
          position: "absolute", inset: 0, display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", padding: "24px", textAlign: "center",
        }}
      >
        <div style={{ position: "relative", width: 300, height: 300, marginBottom: 8, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {[110, 145, 180].map((size, i) => (
            <div
              key={size}
              style={{
                position: "absolute", width: size * 2, height: size * 2, borderRadius: "50%",
                border: `1px dashed ${COLOR.hairline}`, opacity: 0.7,
                animation: `cx-spin-slow ${18 + i * 9}s linear infinite`,
              }}
            >
              <div style={{
                position: "absolute", top: -3, left: "50%", width: 7, height: 7, borderRadius: "50%",
                background: i === 0 ? COLOR.cyan : i === 1 ? "#B5502F" : COLOR.gold,
                boxShadow: `0 0 8px ${i === 0 ? COLOR.cyan : i === 1 ? "#B5502F" : COLOR.gold}`,
              }} />
            </div>
          ))}
          <div
            style={{
              width: 88, height: 88, borderRadius: "50%",
              background: `radial-gradient(circle at 38% 32%, #FFEFC4, ${COLOR.gold} 55%, #C77F2E 100%)`,
              boxShadow: `0 0 60px 14px ${COLOR.goldDim}, 0 0 120px 40px rgba(232,184,109,0.15)`,
              animation: "cx-pulse-glow 5s ease-in-out infinite",
            }}
          />
        </div>

        <div style={{ animation: "cx-fade-up 900ms ease both" }}>
          <div className="cx-mono" style={{ letterSpacing: "0.35em", fontSize: 11, color: COLOR.cyan, marginBottom: 14 }}>
            AN INTERACTIVE 3D ORRERY
          </div>
          <h1 className="cx-display" style={{ fontSize: "clamp(2.4rem, 7vw, 4.6rem)", fontWeight: 700, lineHeight: 1.02, margin: 0 }}>
            Cosmos Explorer
          </h1>
          <p style={{ maxWidth: 480, margin: "18px auto 0", color: COLOR.textDim, fontSize: 15, lineHeight: 1.6 }}>
            Rotate around the Sun, fly in close on any planet, compare worlds side by side,
            and test what you've learned \u2014 all rendered live in your browser.
          </p>
          <button
            onClick={onStart}
            className="cx-btn cx-display"
            style={{
              marginTop: 32, padding: "14px 34px", fontSize: 15, fontWeight: 600, letterSpacing: "0.02em",
              background: COLOR.gold, color: "#1A1206", border: "none", borderRadius: 999, cursor: "pointer",
              display: "inline-flex", alignItems: "center", gap: 8,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = "#F2C685")}
            onMouseLeave={(e) => (e.currentTarget.style.background = COLOR.gold)}
          >
            Launch Explorer <ChevronRight size={17} />
          </button>
          <div className="cx-mono" style={{ marginTop: 22, fontSize: 11, color: COLOR.textDim, opacity: 0.75 }}>
            DRAG TO ORBIT &nbsp;·&nbsp; SCROLL / PINCH TO ZOOM &nbsp;·&nbsp; TAP A PLANET FOR DATA
          </div>

          {(onEnterSystem || onEnterRegion) && (
            <div style={{ marginTop: 26, display: "flex", justifyContent: "center", gap: 10, position: "relative" }}>
              {QUICK_MENUS.map((menu) => {
                const open = openMenu === menu.label;
                return (
                  <div key={menu.label} style={{ position: "relative" }}>
                    <button
                      onClick={(e) => toggleMenu(menu.label, open, e.currentTarget)}
                      className="cx-btn" aria-expanded={open}
                      style={{
                        padding: "9px 18px", borderRadius: 999, fontSize: 13, fontWeight: 500, cursor: "pointer",
                        display: "inline-flex", alignItems: "center", gap: 6,
                        background: open ? "rgba(232,184,109,0.14)" : COLOR.panelSoft,
                        border: `1px solid ${open ? COLOR.goldDim : COLOR.hairlineSoft}`,
                        color: open ? COLOR.gold : COLOR.textPrimary,
                      }}
                    >
                      {menu.label} <ChevronDown size={14} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 150ms" }} />
                    </button>
                    {open && (
                      <div
                        style={{
                          position: "absolute", ...(menuPlace.up ? { bottom: "calc(100% + 8px)" } : { top: "calc(100% + 8px)" }), left: "50%", transform: "translateX(-50%)", zIndex: 40,
                          minWidth: 210, maxHeight: menuPlace.maxH, overflowY: "auto", padding: 6, borderRadius: 12, textAlign: "left",
                          background: COLOR.panel, border: `1px solid ${COLOR.hairlineSoft}`, boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
                        }}
                      >
                        {menu.items.map((link) => (link.divider ? (
                          <div key={link.divider} className="cx-mono" style={{ padding: "10px 12px 4px", fontSize: 9.5, letterSpacing: "0.14em", color: COLOR.textDim, textTransform: "uppercase" }}>{link.divider}</div>
                        ) : (
                          <button
                            key={link.key}
                            onClick={() => { setOpenMenu(null); (link.kind === "region" ? onEnterRegion?.(link.key) : onEnterSystem?.(link.key)); }}
                            className="cx-btn"
                            style={{ display: "block", width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: 8, fontSize: 13, cursor: "pointer", background: "transparent", border: "1px solid transparent", color: COLOR.textPrimary }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.06)")}
                            onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                          >
                            {link.label}
                          </button>
                        )))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
