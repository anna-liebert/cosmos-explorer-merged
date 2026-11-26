import * as THREE from "three";

export function makePlanetTexture(hexColor, bands) {
  const w = 256, h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  const base = new THREE.Color(hexColor);
  ctx.fillStyle = hexColor;
  ctx.fillRect(0, 0, w, h);

  if (bands) {
    let y = 0;
    while (y < h) {
      const bandH = 3 + Math.random() * 12;
      const shade = base.clone();
      shade.offsetHSL(0, 0, (Math.random() - 0.5) * 0.26);
      ctx.fillStyle = `#${shade.getHexString()}`;
      ctx.globalAlpha = 0.5 + Math.random() * 0.4;
      ctx.fillRect(0, y, w, bandH);
      y += bandH;
    }
  } else {
    const spots = Math.floor((w * h) / 700);
    for (let i = 0; i < spots; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 0.6 + Math.random() * 2.4;
      const shade = base.clone();
      shade.offsetHSL(0, 0, (Math.random() - 0.5) * 0.22);
      ctx.fillStyle = `#${shade.getHexString()}`;
      ctx.globalAlpha = 0.22 + Math.random() * 0.35;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function makeSunTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size / 2;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#FFCE7A";
  ctx.fillRect(0, 0, size, size / 2);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size, y = Math.random() * (size / 2), r = 0.6 + Math.random() * 1.8;
    ctx.fillStyle = Math.random() > 0.5 ? "#FFE7B0" : "#F2A94E";
    ctx.globalAlpha = 0.2 + Math.random() * 0.35;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return new THREE.CanvasTexture(canvas);
}

export function makeGlowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grd = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(255,231,176,0.95)");
  grd.addColorStop(0.25, "rgba(255,206,122,0.5)");
  grd.addColorStop(0.6, "rgba(255,180,90,0.14)");
  grd.addColorStop(1, "rgba(255,180,90,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function makeStarTexture() {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grd = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.35, "rgba(255,255,255,0.65)");
  grd.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}
