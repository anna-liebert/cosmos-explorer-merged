import React, { useEffect, useRef } from "react";
import { COLOR } from "../theme.js";

export default function Starfield({ density = 180 }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf;
    let stars = [];
    let w = 0, h = 0;

    function resize() {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * Math.min(window.devicePixelRatio || 1, 2);
      canvas.height = h * Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(Math.min(window.devicePixelRatio || 1, 2), 0, 0, Math.min(window.devicePixelRatio || 1, 2), 0, 0);
      const count = Math.floor((w * h) / (10000 / (density / 180)));
      stars = new Array(count).fill(0).map(() => ({
        x: Math.random() * w, y: Math.random() * h,
        r: Math.random() * 1.3 + 0.25,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.1,
        base: 0.35 + Math.random() * 0.5,
      }));
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    function draw(t) {
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const alpha = reduceMotion ? s.base : s.base + Math.sin(t * 0.001 * s.speed + s.phase) * 0.35;
        ctx.beginPath();
        ctx.fillStyle = `rgba(237,239,244,${Math.max(0.08, Math.min(1, alpha))})`;
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!reduceMotion) raf = requestAnimationFrame(draw);
    }
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [density]);
  return <canvas ref={canvasRef} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: COLOR.void }} />;
}
