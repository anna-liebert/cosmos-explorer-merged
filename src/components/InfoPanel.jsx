import React from "react";
import { X, Sparkles } from "lucide-react";
import { COLOR } from "../theme.js";

const AU_KM = 149597870.7;
const JD_UNIX = 2440587.5;
// A Julian date as a plain date if JavaScript can hold it (and it is within +-9999 years), otherwise "about N years from now".
function fmtJD(jd, nowJD) {
  const ms = (jd - JD_UNIX) * 86400000;
  const yrs = Math.abs(jd - nowJD) / 365.25;
  if (Math.abs(ms) < 8.6e15 && Math.abs(new Date(ms).getUTCFullYear()) <= 9999) return new Date(ms).toISOString().slice(0, 10);
  return `about ${Math.round(yrs).toLocaleString()} years ${jd > nowJD ? "from now" : "ago"}`;
}
const canJump = (jd) => Math.abs((jd - JD_UNIX) * 86400000) < 8.6e15 && Math.abs(new Date((jd - JD_UNIX) * 86400000).getUTCFullYear()) <= 9999;

export default function InfoPanel({ data, onClose, perihelion, nowJD, onJumpToMs }) {
  const open = !!data;
  const isMoon = !!(data && data.parent);
  const capitalize = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

  const rows = isMoon
    ? [
        ["Orbits", capitalize(data.parent)],
        ["Distance from Planet", data.distanceFromPlanet],
        ["Diameter", data.diameter],
        ["Gravity", data.gravity],
        ["Orbital Period", data.orbitalPeriod],
      ]
    : data && data.key !== "sun"
    ? [
        ["Distance from Sun", data.distanceFromSun],
        ["Diameter", data.diameter],
        ["Gravity", data.gravity],
        ["Length of Day", data.dayLength],
        ["Length of Year", data.yearLength],
        ["Number of Moons", data.moons],
        ["Avg. Temperature", data.temperature],
      ]
    : data
    ? [
        ["Diameter", data.diameter],
        ["Surface Gravity", data.gravity],
        ["Temperature", data.temperature],
      ]
    : [];

  return (
    <div
      className="cx-scrollbar"
      style={{
        position: "absolute", top: 0, right: 0, bottom: 0, width: "min(360px, 100%)", zIndex: 25,
        background: COLOR.panel, borderLeft: `1px solid ${COLOR.hairlineSoft}`,
        transform: open ? "translateX(0)" : "translateX(100%)",
        transition: "transform 420ms cubic-bezier(0.16, 1, 0.3, 1)",
        overflowY: "auto", boxShadow: open ? "-24px 0 60px rgba(0,0,0,0.45)" : "none",
      }}
      aria-hidden={!open}
    >
      {data && (
        <div style={{ padding: "22px 22px 32px" }}>
          <button
            className="cx-btn" onClick={onClose} aria-label="Close panel"
            style={{ background: "transparent", border: `1px solid ${COLOR.hairline}`, borderRadius: 8, color: COLOR.textDim, padding: 6, cursor: "pointer", float: "right" }}
          >
            <X size={15} />
          </button>

          <div className="cx-mono" style={{ fontSize: 11, letterSpacing: "0.25em", color: COLOR.cyan, marginBottom: 6 }}>
            {isMoon ? "MOON TELEMETRY" : data && data.dwarf ? "DWARF PLANET TELEMETRY" : data && data.comet ? "COMET TELEMETRY" : data && data.asteroid ? "ASTEROID TELEMETRY" : "TELEMETRY READOUT"}
          </div>
          <h2 className="cx-display" style={{ fontSize: 30, margin: "0 0 18px", display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ color: data.color || COLOR.gold }}>{data.symbol || "\u263E"}</span> {data.name}
          </h2>

          <div style={{ border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 10, overflow: "hidden" }}>
            {rows.map(([label, value], i) => (
              <div
                key={label}
                style={{
                  display: "flex", justifyContent: "space-between", gap: 12, padding: "11px 14px",
                  borderTop: i === 0 ? "none" : `1px solid ${COLOR.hairlineSoft}`,
                }}
              >
                <span style={{ fontSize: 12.5, color: COLOR.textDim }}>{label}</span>
                <span className="cx-mono" style={{ fontSize: 12.5, color: COLOR.textPrimary, textAlign: "right" }}>{value}</span>
              </div>
            ))}
          </div>

          {perihelion && (
            <div style={{ marginTop: 14, border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 10, padding: "11px 14px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
                <span style={{ fontSize: 12.5, color: COLOR.textDim }}>Perihelion distance</span>
                <span className="cx-mono" style={{ fontSize: 12.5, color: COLOR.textPrimary, textAlign: "right" }}>
                  {perihelion.q.toFixed(perihelion.q < 0.1 ? 4 : 3)} AU ({(perihelion.q * AU_KM / 1e6).toLocaleString(undefined, { maximumFractionDigits: 1 })} million km)
                </span>
              </div>
              {[["Previous perihelion", perihelion.prevJD], ["Next perihelion", perihelion.nextJD]].map(([label, jd]) => jd == null ? null : (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 6 }}>
                  <span style={{ fontSize: 12.5, color: COLOR.textDim }}>{label}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="cx-mono" style={{ fontSize: 12.5, color: COLOR.textPrimary }}>{fmtJD(jd, nowJD)}</span>
                    {canJump(jd) && (
                      <button className="cx-btn" onClick={() => onJumpToMs((jd - JD_UNIX) * 86400000)}
                        style={{ fontSize: 11, padding: "3px 8px", borderRadius: 6, cursor: "pointer", background: "rgba(232,184,109,0.14)", border: `1px solid ${COLOR.goldDim}`, color: COLOR.gold }}>Go</button>
                    )}
                  </span>
                </div>
              ))}
              <div style={{ fontSize: 10.5, color: COLOR.textDim, lineHeight: 1.45 }}>
                From the stored orbital elements (two-body), so dates can differ from the real ones by days to months where planets perturbed the orbit.
                {perihelion.prevJD == null && perihelion.nextJD == null ? " This orbit has no perihelion date stored." : ""}
              </div>
            </div>
          )}

          <div
            style={{
              marginTop: 18, padding: "14px 16px", borderRadius: 10,
              background: "rgba(232,184,109,0.06)", borderLeft: `3px solid ${COLOR.gold}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, color: COLOR.gold, fontSize: 11, letterSpacing: "0.15em" }}>
              <Sparkles size={13} /> FUN FACT
            </div>
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: COLOR.textPrimary }}>{data.fact}</p>
          </div>

          {data.sizeNote && (
            <div
              style={{
                marginTop: 18, padding: "12px 14px", borderRadius: 8,
                background: "rgba(200,150,100,0.08)", borderLeft: `3px solid rgba(200,150,100,0.5)`,
              }}
            >
              <p style={{ margin: 0, fontSize: 12, lineHeight: 1.5, color: "rgba(255,255,255,0.7)" }}>
                <span style={{ fontSize: 10, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.1em" }}>Scale Note — </span>
                {data.sizeNote}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
