import React, { useState } from "react";
import {
  Tags, Ruler, Milestone, Moon, Star, Sparkles, Orbit, Rocket, Palette,
  PanelLeftClose, PanelLeftOpen, CircleDot, Asterisk, Zap as CometIcon,
} from "lucide-react";
import { COLOR } from "../theme.js";
import { SUBCLASSES, CLASS_COLORS } from "../data/classes.js";

function Row({ icon, label, active, onClick, disabled, title, dot }) {
  return (
    <button
      className="cx-btn" onClick={disabled ? undefined : onClick} aria-pressed={!!active} aria-disabled={!!disabled} title={title}
      style={{
        display: "flex", alignItems: "center", gap: 8, width: "100%", textAlign: "left", padding: "7px 9px", borderRadius: 8,
        background: active ? "rgba(232,184,109,0.14)" : "transparent",
        border: `1px solid ${active ? COLOR.goldDim : "transparent"}`,
        color: active ? COLOR.gold : COLOR.textPrimary, cursor: disabled ? "not-allowed" : "pointer",
        fontSize: 12.5, fontWeight: 500, opacity: disabled ? 0.35 : 1,
      }}
    >
      {icon}
      <span style={{ flex: 1 }}>{label}</span>
      {dot && <span style={{ width: 9, height: 9, borderRadius: "50%", background: dot, boxShadow: `0 0 6px ${dot}` }} />}
    </button>
  );
}

function Group({ title, children }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <div className="cx-mono" style={{ padding: "6px 9px 3px", fontSize: 9.5, letterSpacing: "0.14em", color: COLOR.textDim, textTransform: "uppercase" }}>{title}</div>
      {children}
    </div>
  );
}

// Left-hand control column. All view/physics toggles live here (moved out of the top toolbar); the info panel and the zoom
// slider are on the right, which is why this is on the left. Popovers (date, gravity, inject) open to its right.
export default function Sidebar(p) {
  const [open, setOpen] = useState(true);
  if (!open) {
    return (
      <button
        className="cx-btn" onClick={() => setOpen(true)} aria-label="Open controls" title="Open controls"
        style={{ position: "absolute", top: 76, left: 14, zIndex: 19, padding: 9, borderRadius: 10, background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`, color: COLOR.textPrimary, cursor: "pointer" }}
      ><PanelLeftOpen size={16} /></button>
    );
  }
  const I = 15;
  return (
    <div
      className="cx-scrollbar"
      style={{
        position: "absolute", top: 76, left: 14, bottom: 14, width: 190, zIndex: 19, overflowY: "auto", padding: 8, borderRadius: 12,
        background: COLOR.panelSoft, border: `1px solid ${COLOR.hairlineSoft}`, backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
        // never wider than what is left of the screen on a phone
        maxWidth: "calc(100% - 28px)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "2px 4px 4px 9px" }}>
        <span className="cx-mono" style={{ fontSize: 10.5, letterSpacing: "0.16em", color: COLOR.textDim }}>CONTROLS</span>
        <button className="cx-btn" onClick={() => setOpen(false)} aria-label="Collapse controls" title="Collapse"
          style={{ background: "transparent", border: "none", color: COLOR.textDim, cursor: "pointer", padding: 4 }}><PanelLeftClose size={15} /></button>
      </div>

      <Group title="View">
        <Row icon={<Tags size={I} />} label="Labels" active={p.showLabels} onClick={p.onToggleLabels} />
        <Row icon={<Ruler size={I} />} label={p.realSize ? "Real Size" : "Exaggerated"} active={p.realSize} onClick={p.onToggleRealSize}
          title={p.realSize ? "True relative sizes: click to go back to exaggerated (easier to click) sizes" : "Sizes are exaggerated for visibility: click for true-to-scale sizes"} />
        <Row icon={<Milestone size={I} />} label={p.systemScale ? "True Distances" : "Compressed"} active={p.systemScale} onClick={p.onToggleSystemScale}
          title={p.systemScale ? "True relative distances: click for the compressed layout" : "Distances are compressed so everything fits: click for true distances"} />
        <Row icon={<Sparkles size={I} />} label="Stars" active={p.showStars} onClick={p.onToggleStars} title="Show or hide the background starfield" />
      </Group>

      <Group title="Moons">
        <Row icon={<Moon size={I} />} label="Moons" active={p.showMoons} onClick={p.onToggleMoons} title={p.showMoons ? "Hide all moons" : "Show moons"} />
        <Row icon={<Star size={I} />} label="Major only" active={p.majorMoonsOnly} disabled={!p.showMoons}
          onClick={() => p.onToggleMajorMoonsOnly(!p.majorMoonsOnly)}
          title={p.showMoons ? "Show only the major, named moons" : "Moons are hidden: turn Moons back on first"} />
      </Group>

      {["Dwarf planets & TNOs", "Asteroids", "Comets"].map((g) => {
        const rows = SUBCLASSES.filter((c) => c.group === g), keys = rows.map((c) => c.key);
        const allOn = keys.every((k) => p.classes[k] !== false);
        const Icon = g === "Comets" ? CometIcon : g === "Asteroids" ? Asterisk : CircleDot;
        return (
          <Group key={g} title={g}>
            {rows.map((c) => (
              <Row key={c.key} icon={<Icon size={I} />} label={c.label} active={p.classes[c.key] !== false} onClick={() => p.onToggleClass(c.key)}
                dot={p.differentiate ? CLASS_COLORS[c.key] : null}
                title={`${c.hint}. Show or hide this class with its orbits, labels and tails. Hidden bodies leave the gravity simulation.`} />
            ))}
            <button className="cx-btn" onClick={() => p.onSetClassGroup(keys, !allOn)}
              style={{ background: "transparent", border: "none", color: COLOR.textDim, cursor: "pointer", fontSize: 10.5, padding: "2px 9px", textAlign: "left" }}>
              {allOn ? "Hide all" : "Show all"}
            </button>
          </Group>
        );
      })}
      <Group title="Colour">
        <Row icon={<Palette size={I} />} label="Differentiation" active={p.differentiate} onClick={p.onToggleDifferentiate}
          title="Give each of the eight classes its own colour (bodies, orbit lines, labels) so the classes can be told apart. Planets keep their own look." />
      </Group>

      <Group title="Physics">
        <Row icon={<Orbit size={I} />} label={p.realGravity ? "Gravity: On" : "Gravity: Off"} active={p.realGravity} onClick={p.onToggleGravityPopover} title="Real N-body gravity" />
        <Row icon={<Rocket size={I} />} label="Inject" active={p.sandboxMode} onClick={p.onToggleSandboxPopover} title="Inject a custom body" />
      </Group>
    </div>
  );
}
