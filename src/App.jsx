import React, { useMemo, useState } from "react";
import Home from "./pages/Home.jsx";
import Explorer from "./pages/Explorer.jsx";
import PlanetSystem from "./pages/PlanetSystem.jsx";
import AsteroidBelt from "./pages/AsteroidBelt.jsx";
import KuiperBelt from "./pages/KuiperBelt.jsx";
import OortCloud from "./pages/OortCloud.jsx";
import InnerSolarSystem from "./pages/InnerSolarSystem.jsx";

// Hidden classes: new links carry hide=key1,key2; links made before the 8-class sidebar carry dwarfs/comets/asteroids=0 (mapped to the classes in each group).
function readHidden(p) {
  const h = new Set((p.get("hide") || "").split(",").filter(Boolean));
  if (p.get("dwarfs") === "0") ["dwarfIAU", "candidates", "kuiper"].forEach((k) => h.add(k));
  if (p.get("comets") === "0") ["shortComet", "longComet"].forEach((k) => h.add(k));
  if (p.get("asteroids") === "0") ["nearEarth", "mainBelt", "centaurTrojan"].forEach((k) => h.add(k));
  return [...h];
}

function readUrlState() {
  const fallback = { screen: "home", date: null, speed: 1, labels: true, realSize: false, systemScale: false, paused: false, planet: null, gravity: false, gstrength: 1, system: null, belt: null, region: null };
  try {
    const p = new URLSearchParams(window.location.search);
    if (!p.has("screen")) return fallback;
    const screenParam = p.get("screen");
    return {
      screen: screenParam === "explorer" ? "explorer" : screenParam === "system" ? "system" : screenParam === "belt" ? "belt" : screenParam === "region" ? "region" : "home",
      date: p.get("date") ? Number(p.get("date")) : null,
      speed: p.get("speed") ? Math.max(0.01, Math.min(3000, parseFloat(p.get("speed")))) : 1,
      labels: p.get("labels") !== "0",
      showStars: p.get("stars") !== "0",
      showMoons: p.get("showMoons") !== "0", // these two were written to share links but never read back (bug found in round 9)
      majorOnly: p.get("majorOnly") === "1",
      hidden: readHidden(p), differentiate: p.get("diff") === "1",
      realSize: p.get("realSize") === "1",
      systemScale: p.get("systemScale") === "1",
      paused: p.get("paused") === "1",
      planet: p.get("planet") || null,
      gravity: p.get("gravity") === "1",
      gstrength: p.get("gstrength") ? Math.max(1, Math.min(3162, parseFloat(p.get("gstrength")))) : 1,
      system: p.get("system") || null,
      belt: p.get("belt") || null,
      region: p.get("region") || null,
    };
  } catch {
    return fallback;
  }
}

export default function CosmosExplorerApp() {
  const initial = useMemo(readUrlState, []);
  const [screen, setScreen] = useState(initial.screen);
  const [systemKey, setSystemKey] = useState(initial.system);
  const [beltKey, setBeltKey] = useState(initial.belt);
  const [regionKey, setRegionKey] = useState(initial.region || "inner");

  const goToSystem = (key) => {
    setSystemKey(key);
    setScreen("system");
  };

  const goToBelt = (key) => {
    setBeltKey(key);
    setScreen("belt");
  };

  const goToRegion = (key) => {
    setRegionKey(key);
    setScreen("region");
  };

  return (
    <div className="cx-root cx-reduce-motion" style={{ width: "100%", height: "100vh", position: "relative", overflow: "hidden" }}>
      {screen === "home" ? (
        <Home onStart={() => setScreen("explorer")} onEnterSystem={goToSystem} onEnterRegion={goToRegion} />
      ) : screen === "region" ? (
        // Only one region page exists so far (regionKey is kept for the URL
        // param and for the next region page to switch on, same pattern as
        // beltKey above).
        <InnerSolarSystem onBack={() => setScreen("explorer")} onHome={() => setScreen("home")} onEnterSystem={goToSystem} />
      ) : screen === "system" ? (
        <PlanetSystem
          planetKey={systemKey}
          onBack={() => setScreen("explorer")}
          onHome={() => setScreen("home")}
        />
      ) : screen === "belt" ? (
        beltKey === "asteroid" ? (
          <AsteroidBelt onBack={() => setScreen("explorer")} onHome={() => setScreen("home")} />
        ) : beltKey === "kuiper" ? (
          <KuiperBelt onBack={() => setScreen("explorer")} onHome={() => setScreen("home")} />
        ) : (
          <OortCloud onBack={() => setScreen("explorer")} onHome={() => setScreen("home")} />
        )
      ) : (
        <Explorer onHome={() => setScreen("home")} onEnterSystem={goToSystem} onEnterBelt={goToBelt} initial={initial} />
      )}
    </div>
  );
}
