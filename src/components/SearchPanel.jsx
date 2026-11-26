import React, { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { COLOR } from "../theme.js";
import { PLANETS, DWARF_PLANETS, COMETS, ASTEROIDS, MOONS, SUN } from "../data/planets.js";
import { SUBCLASSES, subclassOf, dwarfSubclassOf, bodyStatusAt } from "../data/classes.js";
import Overlay from "./Overlay.jsx";

// Flat, searchable index built once (not per-keystroke) from every named body
// this app can select — planets, dwarf planets, comets, and every moon
// (~400+, including the minor/irregular ones that are hard to spot and
// harder to click). Moons carry their parent's display name for the
// "Moon of X" subtitle, resolved from PLANETS/DWARF_PLANETS at build time
// rather than re-looked-up per result — those are the only two groups a
// moon's parent can belong to (MOONS has no comet or Sun entries).
const subLabel = (k) => SUBCLASSES.find((x) => x.key === k)?.label || "";
function buildSearchIndex() {
  const parentNameByKey = {};
  [...PLANETS, ...DWARF_PLANETS, ...ASTEROIDS].forEach((p) => { parentNameByKey[p.key] = p.name; });

  const entries = [
    { key: SUN.key, name: SUN.name, category: "Star", color: SUN.color },
    ...PLANETS.map((p) => ({ key: p.key, name: p.name, category: "Planet", color: p.color })),
    ...DWARF_PLANETS.map((p) => ({ key: p.key, name: p.name, category: "Dwarf Planet", sub: subLabel(dwarfSubclassOf(p)), color: p.color, data: p })),
    ...COMETS.map((c) => ({ key: c.key, name: c.name, category: "Comet", sub: subLabel(subclassOf(c)), color: c.color, data: c })),
    ...ASTEROIDS.map((c) => ({ key: c.key, name: c.name, category: "Asteroid", sub: subLabel(subclassOf(c)), color: c.color, data: c })),
  ];
  Object.entries(MOONS).forEach(([parentKey, moons]) => {
    const parentName = parentNameByKey[parentKey] || parentKey;
    moons.forEach((m) => {
      entries.push({ key: m.key, name: m.name, category: `Moon of ${parentName}`, color: m.color });
    });
  });
  return entries;
}

// Ranks a "starts with" match above a "contains" match, and a shorter name
// above a longer one when both match the same way (so typing "io" finds Io
// before Iocaste/Ionia — real moons in this catalog that would otherwise
// tie on match position alone).
// A query matches a body's NAME, or its CATEGORY words ("planet", "dwarf planet", "asteroid", "comet", "moon", "star") or its class label
// ("near-earth", "main belt", "kuiper", "sungrazer"...). Name matches rank first (starts-with above contains, shorter above longer);
// a category word typed exactly ("comet") lists that whole category. No cap: the list scrolls.
function rankResults(entries, query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const scored = [];
  for (const entry of entries) {
    const name = entry.name.toLowerCase();
    const idx = name.indexOf(q);
    let score = null;
    if (idx !== -1) score = (idx === 0 ? 0 : 1000 + idx) + name.length * 0.01;
    else {
      const cat = entry.category.toLowerCase(), tags = `${cat} ${(entry.sub || "").toLowerCase()}`;
      const catWord = cat.replace(/ of .*/, ""); // "Moon of Jupiter" -> "moon"
      if (catWord === q || catWord === q.replace(/s$/, "")) score = 2000 + name.length * 0.01; // exact category: planet / moon / comet ...
      else if (tags.includes(q) || tags.includes(q.replace(/s$/, ""))) score = 3000 + name.length * 0.01;
    }
    if (score !== null) scored.push({ entry, score });
  }
  scored.sort((a, b) => a.score - b.score);
  return scored.map((s) => s.entry);
}

export default function SearchPanel({ onClose, onSelect, dateMs }) {
  const jdNow = (dateMs ?? Date.now()) / 86400000 + 2440587.5;
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);
  const searchIndex = useMemo(buildSearchIndex, []);
  const results = useMemo(() => rankResults(searchIndex, query), [searchIndex, query]);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setActiveIndex(0); }, [query]);

  const listRef = useRef(null);
  useEffect(() => { listRef.current?.querySelector('[data-active="1"]')?.scrollIntoView({ block: "nearest" }); }, [activeIndex]);
  // A body that has dissolved (ISON, Lovejoy, SL9 after impact) is shown greyed with the reason, and picking it is refused (the panel
  // stays open and says why) instead of flying the camera to an empty place.
  const [warn, setWarn] = useState("");
  useEffect(() => { setWarn(""); }, [query]);
  const statusOf = (entry) => (entry.data ? bodyStatusAt(entry.data, jdNow) : null);
  function pick(entry) {
    if (!entry) return;
    const why = statusOf(entry);
    if (why) { setWarn(`${entry.name} ${why}. Jump to an earlier date to see it.`); return; }
    onSelect(entry.key);
    onClose();
  }

  function handleKeyDown(e) {
    if (e.key === "Escape") { onClose(); return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setActiveIndex((i) => Math.min(i + 1, results.length - 1)); return; }
    if (e.key === "ArrowUp") { e.preventDefault(); setActiveIndex((i) => Math.max(i - 1, 0)); return; }
    if (e.key === "Enter") { pick(results[activeIndex]); }
  }

  return (
    <Overlay onClose={onClose} title="Search" eyebrow="FIND ANY BODY">
      <div
        style={{
          display: "flex", alignItems: "center", gap: 8, background: COLOR.void,
          border: `1px solid ${COLOR.hairline}`, borderRadius: 8, padding: "9px 12px", marginBottom: 14,
        }}
      >
        <Search size={15} color={COLOR.textDim} />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Name, or: planet, dwarf planet, asteroid, comet, moon..."
          aria-label="Search for a body"
          style={{
            flex: 1, background: "transparent", border: "none", outline: "none",
            color: COLOR.textPrimary, fontSize: 14,
          }}
        />
      </div>

      {query.trim() && results.length === 0 && (
        <div style={{ fontSize: 13, color: COLOR.textDim, padding: "8px 4px" }}>No matches for "{query}".</div>
      )}

      {warn && <div role="alert" style={{ fontSize: 12.5, color: COLOR.gold, padding: "6px 4px 10px" }}>{warn}</div>}
      {results.length > 0 && (
        <div className="cx-scrollbar" ref={listRef} style={{ border: `1px solid ${COLOR.hairlineSoft}`, borderRadius: 10, overflowY: "auto", maxHeight: "min(55vh, 460px)" }}>
          {results.map((entry, i) => (
            <button
              key={entry.key}
              data-active={i === activeIndex ? "1" : "0"}
              onClick={() => pick(entry)}
              onMouseEnter={() => setActiveIndex(i)}
              style={{
                display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                textAlign: "left", padding: "10px 14px", cursor: "pointer",
                background: i === activeIndex ? "rgba(255,255,255,0.06)" : "transparent",
                border: "none", borderTop: i === 0 ? "none" : `1px solid ${COLOR.hairlineSoft}`,
              }}
            >
              <span style={{ fontSize: 13.5, fontWeight: 600, color: entry.color || COLOR.textPrimary, opacity: statusOf(entry) ? 0.45 : 1 }}>{entry.name}</span>
              <span className="cx-mono" style={{ fontSize: 11, color: COLOR.textDim, textAlign: "right" }}>{statusOf(entry) ? "not present at this date" : entry.sub ? `${entry.category} · ${entry.sub}` : entry.category}</span>
            </button>
          ))}
        </div>
      )}

      {!query.trim() && (
        <div style={{ fontSize: 12, color: COLOR.textDim, padding: "8px 4px" }}>
          Type a name, or a category: planet, dwarf planet, asteroid, comet, moon. Includes every moon.
        </div>
      )}
    </Overlay>
  );
}
