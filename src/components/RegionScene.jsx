import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { makePlanetTexture, makeSunTexture, makeGlowTexture, makeStarTexture } from "./textures.js";
import { PLANETS, MOONS, GM_SUN, J2000_MS, orbitalRotationMatrix, orbitalPosition, poleOf, rotateByPole, updatePolesForDate } from "../data/planets.js";

/* ============================================================================
   RegionScene
   A real-orbital-mechanics heliocentric scene for a GROUP of planets that all
   fit in a small, well-behaved distance range (e.g. the 0.39-1.52 AU span of
   Mercury through Mars) — unlike the main Explorer, which has to compromise
   between Mercury up close and the Oort Cloud 100,000 AU out in the same
   camera. Scoped small enough that true-to-scale AU distances just work, with
   none of the depth-precision/zoom-range problems that forced the main scene
   into a compressed, non-physical distance curve.

   Positions use the same Kepler solve + 3D orbital-plane rotation as the main
   Explorer's idealized mode (see ThreeScene.jsx's keplerPosition / the
   orbitalPosition family in this file's own module), so — unlike SystemScene,
   which is explicitly a stylized, non-timekeeping view of a single planet's
   moons — relative speeds and orbit shapes here are real: Mercury visibly
   laps Earth, eccentric orbits actually look eccentric.
============================================================================ */
const AU_SCALE = 40;
const DAYS_PER_SECOND = 12; // ambient pace: Earth laps in ~30s, Mercury in ~7s

function keplerPosition(meanAnomalyRad, e, a) {
  const M = ((meanAnomalyRad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let lo = M - e, hi = M + e;
  let E = M;
  for (let i = 0; i < 30; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    if (f > 0) hi = E; else lo = E;
    const newtonStep = E - f / fp;
    E = (newtonStep > lo && newtonStep < hi) ? newtonStep : 0.5 * (lo + hi);
  }
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const r = a * (1 - e * Math.cos(E));
  return { nu, r };
}

function makeOrbitRingPoints(aAU, e, Q, scale) {
  const segs = 160;
  const pts = [];
  for (let i = 0; i <= segs; i++) {
    const nu = (i / segs) * Math.PI * 2;
    const rAU = (aAU * (1 - e * e)) / (1 + e * Math.cos(nu));
    const p = orbitalPosition(nu, rAU, Q);
    pts.push(new THREE.Vector3(p.x * scale, p.y * scale, p.z * scale));
  }
  return pts;
}

export default function RegionScene({ planetKeys, showBelt, selectedKey, onSelect, paused, timeRate, initialDateMs, onDateChange, jumpToMs, jumpTick, showStars = true }) {
  const mountRef = useRef(null);
  const stateRef = useRef({ selectedKey, onSelect, paused, timeRate, initialDateMs, onDateChange, showStars });
  const jumpRef = useRef(null);
  const isFirstJump = useRef(true);

  useEffect(() => {
    stateRef.current.selectedKey = selectedKey;
    stateRef.current.onSelect = onSelect;
    stateRef.current.paused = paused;
    stateRef.current.timeRate = timeRate;
    stateRef.current.initialDateMs = initialDateMs;
    stateRef.current.onDateChange = onDateChange;
    stateRef.current.showStars = showStars;
    if (stateRef.current.applyStars) stateRef.current.applyStars();
  }, [selectedKey, onSelect, paused, timeRate, initialDateMs, onDateChange, showStars]);

  useEffect(() => {
    if (isFirstJump.current) { isFirstJump.current = false; return; }
    if (jumpRef.current && jumpToMs != null) jumpRef.current(jumpToMs);
  }, [jumpTick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, mount.clientWidth / mount.clientHeight, 0.05, 2000);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x445070, 0.6));
    const sunLight = new THREE.PointLight(0xfff2d8, 3.2, 0, 0);
    scene.add(sunLight);

    // ---- starfield backdrop ----
    const starTex = makeStarTexture();
    function makeStarLayer(count, rMin, rMax, size, opacity) {
      const positions = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = rMin + Math.random() * (rMax - rMin);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ size, map: starTex, transparent: true, depthWrite: false, sizeAttenuation: true, opacity, color: 0xffffff });
      return new THREE.Points(geo, mat);
    }
    const starGroup = new THREE.Group();
    starGroup.add(makeStarLayer(2600, 300, 800, 1.1, 0.7));
    starGroup.add(makeStarLayer(180, 300, 750, 2.6, 0.9));
    scene.add(starGroup);
    stateRef.current.applyStars = () => { starGroup.visible = stateRef.current.showStars !== false; };
    stateRef.current.applyStars();

    // ---- Sun ----
    const SUN_R = 1.8;
    const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(SUN_R, 32, 32), new THREE.MeshBasicMaterial({ map: makeSunTexture() }));
    sunMesh.userData.key = "sun";
    scene.add(sunMesh);
    const glowMat = new THREE.SpriteMaterial({ map: makeGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(SUN_R * 9, SUN_R * 9, 1);
    sunMesh.add(glow);

    // ---- asteroid belt (visual boundary of the inner solar system, 2.1-3.3 AU) ----
    if (showBelt) {
      const BELT_INNER_AU = 2.1, BELT_OUTER_AU = 3.3, BELT_COUNT = 2200;
      const positions = new Float32Array(BELT_COUNT * 3);
      for (let i = 0; i < BELT_COUNT; i++) {
        const r = (BELT_INNER_AU + Math.random() * (BELT_OUTER_AU - BELT_INNER_AU)) * AU_SCALE;
        const theta = Math.random() * Math.PI * 2;
        const yJitter = (Math.random() - 0.5) * 2.2;
        positions[i * 3] = Math.cos(theta) * r;
        positions[i * 3 + 1] = yJitter;
        positions[i * 3 + 2] = Math.sin(theta) * r;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({ size: 0.5, color: 0x8b7355, transparent: true, opacity: 0.55, sizeAttenuation: true });
      const belt = new THREE.Points(geo, mat);
      belt.frustumCulled = false;
      scene.add(belt);
    }

    updatePolesForDate((((stateRef.current.initialDateMs ?? Date.now()) - J2000_MS) / 86400000));
    // ---- planets + their moons ----
    const planetEntries = planetKeys.map((key) => {
      const p = PLANETS.find((x) => x.key === key);
      if (!p) return null;
      const Q = orbitalRotationMatrix(p.node, p.incl, p.argPeri);

      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(makeOrbitRingPoints(p.aAU, p.e, Q, AU_SCALE)),
        new THREE.LineBasicMaterial({ color: 0x28324a, transparent: true, opacity: 0.55 })
      );
      ring.frustumCulled = false; // see the ring-culling fix in ThreeScene.jsx — same risk, same fix
      scene.add(ring);

      const planetR = p.r || 1;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(planetR, 40, 40),
        new THREE.MeshStandardMaterial({ map: makePlanetTexture(p.color, false), roughness: 0.95, metalness: 0.02 })
      );
      mesh.userData.key = p.key;
      scene.add(mesh);

      // Moons use their REAL orbit plane, direction of motion, phase and period
      // (from the same elements the planet pages use). Only the SIZE of each
      // orbit is exaggerated (md.dist instead of the true few-thousandths-of-an-
      // AU distance, which would sit inside the planet at this scale). They sit
      // in the scene directly — NOT as children of the planet mesh, which spins,
      // and a child would inherit that spin on top of its own orbital motion.
      const pole = poleOf(p);
      const GM_P = GM_SUN * (p.massSolar || 0);
      const moonList = (MOONS[key] || []).map((md) => {
        const aM = md.orbitAU || (md.periodDays && GM_P > 0 ? Math.cbrt(GM_P * Math.pow(md.periodDays / (2 * Math.PI), 2)) : 0);
        if (!(aM > 0) || !md.periodDays) return null;
        const equatorRelative = md.inclToEcliptic === undefined;
        const incl = equatorRelative ? (md.inclLocal ?? 0) : md.inclToEcliptic;
        const mQ = orbitalRotationMatrix(md.node || 0, incl, md.argPeri || 0);
        const e = md.ecc || 0;
        const toFrame = (v) => (equatorRelative ? rotateByPole(v, pole.tiltDeg, pole.azDeg) : v);
        const k = md.dist / aM; // exaggeration: scene units per AU for THIS moon's orbit
        const pts = [];
        for (let n = 0; n <= 128; n++) {
          const nu = (n / 128) * Math.PI * 2;
          const rr = (aM * (1 - e * e)) / (1 + e * Math.cos(nu));
          const v = toFrame(orbitalPosition(nu, rr, mQ));
          pts.push(new THREE.Vector3(v.x * k, v.y * k, v.z * k));
        }
        const mRing = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: 0x5a6688, transparent: true, opacity: 0.35 })
        );
        mRing.frustumCulled = false;
        scene.add(mRing);
        const mMesh = new THREE.Mesh(
          new THREE.SphereGeometry(md.r, 20, 20),
          new THREE.MeshStandardMaterial({ map: makePlanetTexture(md.color, false), roughness: 0.95, metalness: 0.02 })
        );
        mMesh.userData.key = md.key;
        scene.add(mMesh);
        return { mesh: mMesh, ring: mRing, data: md, Q: mQ, e, a: aM, k, toFrame };
      }).filter(Boolean);

      return { key, data: p, mesh, moonList, Q };
    }).filter(Boolean);

    // ---- camera orbit controls (drag to rotate, wheel/pinch to zoom) ----
    const maxAU = Math.max(...planetEntries.map((e) => e.data.aAU * (1 + e.data.e)), 1.6) * (showBelt ? 1 : 1);
    const maxExtent = Math.max(maxAU * AU_SCALE, showBelt ? 3.3 * AU_SCALE : 0);
    const controls = {
      theta: 0.65, phi: 1.1,
      radius: maxExtent * 1.5,
      minR: SUN_R * 2.2, maxR: maxExtent * 4,
    };
    const pointers = new Map();
    let pinchStartDist = null, pinchStartRadius = null;
    let dragMoved = false;

    function onPointerDown(e) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dragMoved = false;
      if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchStartRadius = controls.radius;
      }
      renderer.domElement.setPointerCapture(e.pointerId);
    }
    function onPointerMove(e) {
      if (!pointers.has(e.pointerId)) return;
      const p = pointers.get(e.pointerId);
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 1) {
        controls.theta -= dx * 0.006;
        controls.phi = Math.max(0.2, Math.min(Math.PI - 0.2, controls.phi - dy * 0.006));
        if (Math.abs(dx) + Math.abs(dy) > 2) dragMoved = true;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStartDist) {
          const scale = dist / pinchStartDist;
          controls.radius = Math.max(controls.minR, Math.min(controls.maxR, pinchStartRadius / scale));
        }
        dragMoved = true;
      }
    }
    function onPointerUp(e) {
      const wasSingle = pointers.size === 1;
      const lastX = e.clientX, lastY = e.clientY;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinchStartDist = null;
      if (pointers.size === 0 && wasSingle && !dragMoved) pick(lastX, lastY);
    }
    function onWheel(e) {
      e.preventDefault();
      const factor = Math.pow(1.0015, e.deltaY);
      controls.radius = Math.max(controls.minR, Math.min(controls.maxR, controls.radius * factor));
    }

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();
    function pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);
      const targets = [sunMesh, ...planetEntries.flatMap((e) => [e.mesh, ...e.moonList.map((m) => m.mesh)])];
      const hits = raycaster.intersectObjects(targets, false);
      stateRef.current.onSelect(hits.length ? hits[0].object.userData.key : "sun");
    }

    renderer.domElement.style.touchAction = "none";
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });

    function onResize() {
      if (!mount) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    }
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    let raf;
    // start at the chosen date (today by default), not J2000
    let daysSinceJ2000 = ((stateRef.current.initialDateMs ?? Date.now()) - J2000_MS) / 86400000;
    jumpRef.current = (ms) => { daysSinceJ2000 = (ms - J2000_MS) / 86400000; };
    let dateTimer = 0;
    const clock = new THREE.Clock();
    function animate() {
      const dt = Math.min(clock.getDelta(), 0.1);
      daysSinceJ2000 += stateRef.current.paused ? 0 : dt * (stateRef.current.timeRate ?? DAYS_PER_SECOND);

      sunMesh.rotation.y += dt * 0.08;

      planetEntries.forEach(({ data: p, mesh, moonList, Q }) => {
        const meanDeg = (((p.l0 - p.node - p.argPeri + (360 * daysSinceJ2000) / p.periodDays) % 360) + 360) % 360;
        const { nu, r } = keplerPosition((meanDeg * Math.PI) / 180, p.e, p.aAU);
        const pos = orbitalPosition(nu, r, Q);
        mesh.position.set(pos.x * AU_SCALE, pos.y * AU_SCALE, pos.z * AU_SCALE);
        mesh.rotation.y += dt * 0.25;
        const focused = stateRef.current.selectedKey === p.key;
        mesh.scale.setScalar(focused ? 1.3 : 1);

        moonList.forEach((m) => {
          const mAngleDeg = ((((m.data.meanAnomaly0 ?? 0) + (360 * daysSinceJ2000) / Math.abs(m.data.periodDays)) % 360) + 360) % 360;
          const { nu: mNu, r: mR } = keplerPosition((mAngleDeg * Math.PI) / 180, m.e, m.a);
          const rel = m.toFrame(orbitalPosition(mNu, mR, m.Q));
          m.mesh.position.set(mesh.position.x + rel.x * m.k, mesh.position.y + rel.y * m.k, mesh.position.z + rel.z * m.k);
          m.ring.position.copy(mesh.position);
          const mFocused = stateRef.current.selectedKey === m.data.key;
          m.mesh.scale.setScalar(mFocused ? 1.35 : 1);
        });
      });

      dateTimer += dt;
      if (dateTimer > 0.2) { dateTimer = 0; if (stateRef.current.onDateChange) stateRef.current.onDateChange(J2000_MS + daysSinceJ2000 * 86400000); }

      const focusedSun = stateRef.current.selectedKey === "sun";
      sunMesh.scale.setScalar(focusedSun ? 1.15 : 1);

      camera.position.set(
        controls.radius * Math.sin(controls.phi) * Math.cos(controls.theta),
        controls.radius * Math.cos(controls.phi),
        controls.radius * Math.sin(controls.phi) * Math.sin(controls.theta)
      );
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    }
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      jumpRef.current = null;
      mount.removeChild(renderer.domElement);
      scene.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
        }
      });
      renderer.dispose();
    };
    // planetKeys/showBelt key the whole effect via the parent's key= usage
    // (see InnerSolarSystem.jsx), same pattern as SystemScene.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />;
}
