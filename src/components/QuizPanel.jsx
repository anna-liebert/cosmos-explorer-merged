import React, { useState } from "react";
import { Award, RefreshCw } from "lucide-react";
import { COLOR } from "../theme.js";
import { QUIZ } from "../data/planets.js";
import Overlay from "./Overlay.jsx";

export default function QuizPanel({ onClose }) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState(Array(QUIZ.length).fill(null));
  const [finished, setFinished] = useState(false);

  const current = QUIZ[idx];
  const selected = answers[idx];

  function selectOption(optIdx) {
    if (selected !== null) return;
    const next = [...answers];
    next[idx] = optIdx;
    setAnswers(next);
  }
  function goNext() {
    if (idx < QUIZ.length - 1) setIdx(idx + 1);
    else setFinished(true);
  }
  function restart() {
    setAnswers(Array(QUIZ.length).fill(null));
    setIdx(0);
    setFinished(false);
  }

  const score = answers.reduce((acc, a, i) => acc + (a === QUIZ[i].a ? 1 : 0), 0);
  const rating = score >= 9 ? "Astronomer-grade! \u{1F31F}" : score >= 7 ? "Excellent!" : score >= 5 ? "Good effort." : "Keep exploring \u2014 you'll get there!";

  return (
    <Overlay onClose={onClose} title="Solar System Quiz" eyebrow={finished ? "RESULTS" : `QUESTION ${idx + 1} OF ${QUIZ.length}`}>
      {!finished ? (
        <div>
          <div style={{ height: 4, borderRadius: 2, background: COLOR.hairline, marginBottom: 22, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${((idx + (selected !== null ? 1 : 0)) / QUIZ.length) * 100}%`, background: COLOR.gold, transition: "width 300ms ease" }} />
          </div>
          <h3 className="cx-display" style={{ fontSize: 19, margin: "0 0 18px", lineHeight: 1.4 }}>{current.q}</h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {current.options.map((opt, i) => {
              const isSelected = selected === i;
              const isCorrect = i === current.a;
              let border = COLOR.hairline, bg = "transparent", color = COLOR.textPrimary;
              if (selected !== null) {
                if (isCorrect) { border = "#4CAF7D"; bg = "rgba(76,175,125,0.1)"; color = "#8FE0B4"; }
                else if (isSelected && !isCorrect) { border = COLOR.red; bg = "rgba(225,104,94,0.1)"; color = "#F0A79F"; }
              }
              return (
                <button
                  key={i} className="cx-option cx-btn" onClick={() => selectOption(i)}
                  style={{
                    textAlign: "left", padding: "12px 14px", borderRadius: 9, border: `1px solid ${border}`,
                    background: bg, color, cursor: selected === null ? "pointer" : "default", fontSize: 13.5,
                    display: "flex", alignItems: "center", gap: 10,
                  }}
                >
                  <span
                    className="cx-mono"
                    style={{
                      width: 20, height: 20, borderRadius: "50%", border: `1px solid ${border}`,
                      display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, flexShrink: 0,
                    }}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  {opt}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
            <button
              className="cx-btn" onClick={goNext} disabled={selected === null}
              style={{
                padding: "10px 22px", borderRadius: 999, border: "none",
                background: selected === null ? COLOR.hairline : COLOR.gold,
                color: selected === null ? COLOR.textDim : "#1A1206",
                cursor: selected === null ? "not-allowed" : "pointer", fontWeight: 600, fontSize: 13.5,
              }}
            >
              {idx === QUIZ.length - 1 ? "See Results" : "Next"}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ textAlign: "center", padding: "18px 0" }}>
          <Award size={40} color={COLOR.gold} style={{ marginBottom: 12 }} />
          <div className="cx-display" style={{ fontSize: 44, fontWeight: 700 }}>
            {score} <span style={{ color: COLOR.textDim, fontSize: 24 }}>/ {QUIZ.length}</span>
          </div>
          <p style={{ color: COLOR.textDim, marginTop: 8, fontSize: 14 }}>{rating}</p>
          <button
            className="cx-btn" onClick={restart}
            style={{
              marginTop: 22, padding: "10px 22px", borderRadius: 999, border: `1px solid ${COLOR.hairline}`,
              background: "transparent", color: COLOR.textPrimary, cursor: "pointer", fontSize: 13.5,
              display: "inline-flex", alignItems: "center", gap: 8,
            }}
          >
            <RefreshCw size={14} /> Try Again
          </button>
        </div>
      )}
    </Overlay>
  );
}
