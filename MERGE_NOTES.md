# Merge notes — combining the two handover branches

This build merges two divergent sessions (previously delivered as separate
zips). Both started from the same `cosmos-explorer-updated.zip`, then
diverged significantly — one focused on fixing a moon-scale/ring-wobble bug
and expanding the moon catalog to its full real count; the other focused on
rebuilding the ring system in scientific detail and improving Real Size mode.
Nothing here was auto-picked without checking: every point below where the
two branches touched the *same* problem differently was flagged and decided
before merging.

## What this build combines

**From the "wide scene / full catalog" branch (base):**
- `AU_SCENE_SCALE` raised 15\u219260 with all dependent camera/zoom/label constants
  recalibrated, fixing moons visually reaching into neighboring planets' space.
- The full real moon catalog: all 115 known Jupiter moons and all 293 known
  Saturn moons (not just the named majors), each with real orbital elements.
- The global "Moons" and "Major Only" toolbar toggles, and the matching
  "Show major only / show all" control on each planet's own page \u2014 needed
  to manage the clutter of having e.g. 293 Saturn moons on screen by default.
- The ring-wobble/double-tilt fix (rings desync from planet spin instead of
  waving), on both the main explorer view and the single-planet view.
- The speed-slider bug where dragging to the minimum (0.01x) silently froze
  the simulation instead of just running very slowly.
- The correct rotation formula for the close-up ring *particle* tier (a
  separate bug from the ring-wobble one above: the particle tier is laid out
  flat in the XZ plane already, so it needs the raw obliquity angle, not the
  90\u00b0-complement formula the flat *disc* tier needs).
- The moon orbital-position/velocity function (uses each moon's real
  `meanAnomaly0` starting phase).

**From the "detailed rings / Real Size" branch:**
- The full scientifically detailed multi-band ring systems for Jupiter,
  Saturn, Uranus, and Neptune \u2014 named bands, real relative widths, and
  per-band shepherd-moon/confinement notes (Saturn's 8 named components,
  Uranus's all 13 confirmed rings, etc.). The rendering code for multi-band
  rings already existed in the base branch and needed no changes \u2014 only the
  ring *data* was swapped in, plus each planet's descriptive comment.
- The Haumea/Quaoar ring fix (`obliquity: 0`) \u2014 without it their rings
  rendered edge-on instead of properly tilted.
- Real Size mode now also shows true moon-orbit distances (previously it
  only affected body radii). Only applies to moons with real measured
  `orbitAU` \u2014 minor/irregular moons without one keep their visual spacing
  in both modes, since there's no real distance to switch them to.
- The cleaner `InfoPanel.jsx` structure (functionally identical, just
  avoids a duplicate top-level conditional block).

## Adjustments made during the merge (not a straight copy-paste)

- Jupiter's four innermost moons (Metis, Adrastea, Amalthea, Thebe) were
  repositioned to match the new detailed ring edges, since several of the new
  ring facts explicitly reference their orbits ("outer edge lines up with
  Adrastea's orbit", etc.) \u2014 that only reads true if the moon is actually
  there. Their other orbital data (inclination, node, eccentricity, starting
  phase) was kept from the full-catalog branch.
- The "detailed rings" branch's alternate fix for the moon-scale bug (a
  per-system dynamic shrink factor) was dropped entirely, since the
  wide-scene fix was chosen instead and solves the same problem.
- The "detailed rings" branch's moon orbital-velocity function was **not**
  taken as-is, since it silently drops each moon's `meanAnomaly0` starting
  phase \u2014 combining the two required a fix, see below.

## Follow-up fix: combining both branches' orbit-velocity approaches

On review, discarding the Kepler-based velocity function entirely was too
blunt \u2014 it existed because the "wide scene" branch's velocity is derived
from each moon's *real-world observed period*, not from this simulation's
own (slightly rounded) parent masses. That's a real gap: a moon's seeded
velocity could be a hair off from what its own actual starting position
needs under this sim's own gravity, causing a slow drift/precession that
wasn't there before. The other branch's Kepler solve avoided that by tying
velocity directly to the simulated parent's mass \u2014 but at the cost of
dropping `meanAnomaly0`, which would've clumped every moon at the same
starting angle.

Fixed by combining both: moon velocity is now derived from
`n = sqrt(GM_parent / a\u00b3)` using this sim's own parent mass (gravity-
consistent, no drift) instead of `2\u03c0/periodDays`, while the starting
*position* still uses `meanAnomaly0` via the real period (no clumping).
Both problems were in the same handful of lines, so this didn't require
pulling in the other branch's separate function \u2014 the existing
`moonRelativeState`/`tiltedMoonPos` pair already handled position (with
`meanAnomaly0`, `inclLocal`, and outer-tilt composition) correctly; only the
velocity's rate constant needed to change.

## Left as-is / not resolved

- Jupiter/Saturn's "moons" info-panel stat stays at 115/293 \u2014 confirmed
  correct to keep, since this build carries the full catalog branch's moon
  data (moon-oriented), not the other branch's named-majors-only set.


## New feature added after the merge: "System Scale" toggle

The orbit distances shown by default are compressed (a smooth power curve,
not linear) so all 8 planets fit on screen without needing a telescope to
find Neptune — accurate in angle and timing, but not in relative distance.
Added a new toolbar button ("Compressed" / "True Distances") that switches
to genuinely true-to-scale distances instead.

- `sceneR()`/`sceneRInverse()` in `planets.js` now read a module-level mode
  flag (`compressed` — the existing 0.306-exponent curve, or `true` — a
  straight exponent of 1) instead of a hardcoded curve. 1 AU still lands at
  the same on-screen spot in both modes, so the transition is continuous;
  everything beyond that now spreads out for real (Neptune goes from ~176
  scene units out to ~1807).
  Every planet/dwarf-planet/comet position already re-calls `sceneR()`
  live every frame (both idealized and Real Gravity modes), so flipping
  this one flag moves all of them for free — no per-body changes needed.
- Toggling it also rescales `camera.far` and the free-look zoom-out limit
  (`controls.maxR`) so you can actually zoom out far enough to see Neptune
  at true scale, and converts your current camera distance through AU so
  whatever you were looking at stays roughly framed across the switch
  instead of landing in the Sun or floating in empty space.
- New URL/share state (`systemScale`), same pattern as `realSize`.

**Deliberate scope boundary:** this only moves the planets, dwarf planets,
and comets. The decorative Oort Cloud / Kuiper Belt particle shells and the
asteroid belt are all built once at scene setup, not re-derived from AU
distance every frame (the asteroid belt in particular is hardcoded directly
in scene units, never touching `sceneR` at all) — so they intentionally
stay put rather than trying to regenerate that particle geometry on toggle.
Scattered-disk dwarfs (Sedna, Le\u0142e\u0101k\u016bhonua) do get their true
(enormous) distances too, but sit beyond where an un-focused free-look
zoom-out reaches by default — selecting them directly still flies the
camera right to them regardless, since focus/follow isn't bounded by
`controls.maxR`.

## Follow-up fix: the asteroid belt, Kuiper Belt, and Oort Cloud weren't tracking the toggle — and the asteroid belt had a separate, pre-existing bug

Checked what happens to the decorative belts/cloud under System Scale and
found two things:

1. All three are built from real AU distances, but only ONCE at scene
   setup — they weren't being re-positioned when the toggle changed the
   planets' distances, so switching to True Distances would spread the
   planets out while leaving the belt/cloud exactly where they were,
   visibly misaligned. Fixed by having each one keep its raw per-particle
   AU/angle data (instead of only the final baked scene position) and
   exposing a reposition function that re-runs that data through the
   current `sceneR()` curve — called both at setup and from the System
   Scale toggle. The particles smoothly rescale in place rather than
   re-randomizing to a different-looking cloud.
2. Doing that surfaced a real, pre-existing bug unrelated to the toggle:
   the visible asteroid belt dust was using two flat, hardcoded scene-unit
   constants (19.6/23.2) instead of real AU distance. Those numbers lined
   up with the *old* AU_SCENE_SCALE (15) from before this build's "widen
   the scene" fix bumped it to 60 — after that change they were never
   updated, so the visible belt has been rendering inside Mercury's orbit
   instead of between Mars and Jupiter, not even overlapping its own
   (correctly AU-based) clickable zone. Fixed by generating it from the
   real ~2.1-3.3 AU main-belt range through `sceneR()` like everything
   else, the same way its click zone already worked.
   The three (now-unit-radius) click zones for the belt/Kuiper/Oort pages
   are rescaled by the toggle too, so they stay lined up with what's drawn.

## Follow-up fix: an accidental miss-click near a moon reset the camera to the Sun

Clicking empty space (e.g. aiming for a small moon and landing just next
to it) immediately deselected, which sent the camera drifting back to a
Sun-centered view mid-navigation — annoying enough to make small targets
feel unreachable, since you'd have to re-navigate all the way back out to
the planet and back in. Changed so a single miss-click is now ignored
entirely; deselecting to the Sun view now requires two misses close
together in time and position (a real double-click/double-tap on empty
space), same gesture on both mouse and touch since it's built on the
existing pointer-event handling rather than a separate mouse-only
`dblclick` listener.

## Follow-up fixes: moon ordering, orbit guide rings, belt click zones, and Oort Cloud placement under System Scale

A second pass after actually using System Scale surfaced several more
issues, some tied to the toggle and one that wasn't:

- **Io rendering inside Metis's orbit.** Traced to the "Real Size mode
  also shows true moon-orbit distances" feature added earlier: it only
  converts moons that carry real gravity data (`orbitAU`, ~24 of them) to
  their true distance, leaving every minor/irregular moon without it
  (most of Jupiter and Saturn's catalog, including Metis) on the old
  exaggerated `dist`. That put siblings on two incompatible coordinate
  systems — Io's real orbit converts to ~0.6 (Sun-radii units) while
  Metis, unconverted, stays at its exaggerated 1.843, so Io rendered
  *inside* Metis's orbit in Real Size mode despite orbiting far outside
  it in reality. Reverted rather than patched further: fixing it properly
  needs a single per-planet scale factor applied uniformly to every moon
  regardless of whether it has real orbit data, which is a bigger change
  than fits alongside everything else here. Every moon now uses its
  visual `dist` in both size modes again, like before that feature
  existed — ordering is correct in all combinations of the two toggles.
- **Planet/dwarf-planet/comet orbit guide rings not moving with System
  Scale.** These faint elliptical guide lines (`makeOrbitRing`) were,
  like the belts before them, built once at setup via `sceneR()` and
  never touched again — so toggling System Scale moved the bodies but
  left their guide rings frozen at the old compressed shape, visibly
  disagreeing with where the planet actually was. Fixed the same way as
  the belts: each ring now keeps its raw orbital elements
  (`orbitRingRawData`) so `repositionOrbitRings()` can rebuild every
  ring's point array through the current curve, called from the same
  toggle callback.
- **Belt/Kuiper/Oort click zones: wrong geometry, not just wrong scale.**
  The actual cause of "missing Saturn's click hits the Oort Cloud
  instead": the shared click-zone torus was never rotated to lie flat in
  the orbital (X/Z) plane, and where it *was* stretched via `.scale`, the
  wrong local axis was left unscaled — between the two, the invisible
  hit-zone wasn't really a thin ring in the right plane at all, more a
  large malformed slab that could intercept clicks well away from its
  visible ring. Fixed by rotating each click mesh flat
  (`rotation.x = -Math.PI/2`) and scaling the two axes that actually lie
  in the orbital plane post-rotation, leaving the tube's (now-vertical)
  thickness alone — plus shrinking that tube (`0.3` \u2192 `0.06`) since the
  generous margin was doing more harm than good once the shape was
  actually correct.
- **Oort Cloud landing inside Jupiter under System Scale.**
  `OORT_INNER_AU`/`OORT_OUTER_AU` are real values (2,000 / 100,000 AU) —
  running those through the same literal linear scale as the planets
  would put the inner edge some 60,000+ scene units out, dwarfing
  Neptune's own true distance (~1,807) by more than 30x and making the
  belt/cloud impossible to frame in the same view as anything else. Now
  positioned as a fixed proportional band beyond wherever the Kuiper Belt
  currently sits (`kuiperOuterR * OORT_INNER_MULT` to `* OORT_OUTER_MULT`)
  instead of running its literal AU range through `sceneR()` — correctly
  beyond the Kuiper Belt in both modes, without demanding a camera range
  30x wider than the rest of the solar system just to frame it. This is
  an intentional stylization (the real Oort Cloud isn't a precisely
  navigable feature to begin with), documented in code as such.
- Bumped `TRUE_MAX_R`/`TRUE_FAR` (2240/8000 \u2192 4500/15000) so a
  free-look zoom-out in True Distances mode can actually reach both the
  asteroid belt and the Kuiper Belt in one view, not just Neptune.
- Widened the asteroid belt's real AU range slightly (2.1\u20133.3 \u2192
  1.9\u20133.6) — the astronomically-accurate range was rendering as a
  visually thin line; this reads more like a belt while still sitting
  squarely in the real main-belt region.

**Still open, not yet addressed:** default (Exaggerated size + Compressed
distance) bodies reportedly look smaller than they used to. Camera/control
bounds for that mode are unchanged from before this session's edits
(`maxR`/`camera.far` still 2240/8000, verified), so this isn't something
introduced by the click-zone/orbit-ring/belt work above. Most likely
explanation: this build's `AU_SCENE_SCALE` (60, vs. an earlier 15) spreads
every planet's *distance* out ~4x without a matching change to any body's
exaggerated *radius* — a focused/selected body's zoom is unaffected (it
frames off the body's own radius, not `AU_SCENE_SCALE`), but the default
whole-system overview now has noticeably more empty space between visibly
same-sized bodies, which reads as "smaller." Left as-is per direct
instruction — a direct, foreseeable consequence of the "widen the whole
scene" choice made earlier over the alternative (per-system dynamic
shrink), not a bug.

## Follow-up fix: rebuilt Real Size moon-distances properly (per-planet ratio, not per-moon conversion)

The Real Size moon-distance feature (reverted a few sessions back for
putting Io inside Metis's orbit) is back, done the way it should have been
the first time. Instead of converting individual moons with real orbit
data (`orbitAU`) to their own true distance and leaving every moon without
it on the old exaggerated `dist` — which is what put siblings on two
incompatible coordinate systems — each PLANET now gets one ratio
(`moonDistRatio`), computed once from whichever of its moons DO have real
`orbitAU` (geometric mean of true-distance/visual-distance across them, so
one moon with an unusually generous or tight visual `dist` can't skew it;
falls back to 1 — no adjustment — for a planet with no calibration moons
at all). That same ratio applies to every one of the planet's moons,
converted or not, in both idealized and Real Gravity rendering. All of a
planet's moons stay on one consistent coordinate system this way, so
relative order can't invert, at the cost of the moons that do have real
orbit data no longer sitting at their *exact* individual true distance —
they're on the planet's average ratio instead. Verified against the actual
data: Jupiter's ratio computes to ~0.392 (from Io/Europa/Ganymede/
Callisto/Amalthea/Himalia), and applying it to all of Jupiter's inner
moons preserves the correct order end to end
(Metis 0.72 < Adrastea 0.72 < Amalthea 0.84 < Thebe 0.90 < Io 0.94 <
Europa 1.18 < Ganymede 1.51 < Callisto 1.88), with the innermost moon
still comfortably outside the real-size-shrunken planet's floor (0.16).

**Considered and explicitly rejected:** putting all ~400+ catalogued
moons into the gravity integrator (as a way to give minor moons "real"
physics too, which was floated as a possible alternative fix for this).
Decided against it: real masses only exist for the ~24 well-studied major
moons — everything else would need a guessed mass from an assumed
density, making most of the simulated physics rest on a guess rather than
a measurement. Cost-wise, pairwise force calculations are O(n\u00b2), so
going from ~50 simulated bodies to ~500 is roughly 100x more work per
frame, likely enough to make Real Gravity mode unusable. And critically,
it wouldn't have fixed this bug anyway — Real Gravity mode is optional
and off by default, while the ordering bug happens in the normal
idealized view every time, which never touches the integrator at all. A
cheaper middle ground (minor moons as gravity-affected but non-interacting
test particles, O(n) instead of O(n\u00b2)) is a legitimate idea worth
doing as its own future feature, but is a separate thing from — and no
substitute for — this fix.

## New feature: search bar

There was no way to find a specific body except clicking it directly —
raised as a real problem once minor moons entered the picture, since most
of them are too small/faint to reliably click even once you're right next
to their planet. New "Search" toolbar button (next to Compare/Quiz) opens
a text search over every selectable body: the Sun, all 8 planets, every
dwarf planet, every comet, and all ~480 moons (not just the major ones) —
491 entries total. Typing filters live; exact/prefix matches rank above
mid-name matches (so "io" surfaces Io before Iocaste); Up/Down arrows
move the highlighted result, Enter selects it, Escape closes. Selecting a
result just calls the same `onSelect`/`setSelectedKey` that a direct
click already used, so it reuses 100% of the existing camera-focus/follow
logic — no changes needed anywhere else for it to fly to the target
correctly, including deep-catalog minor moons once the camera's approach
crosses their normal reveal-LOD threshold.

**Known limitation, left alone on request (no other changes made this
round):** if the "Moons" toolbar toggle is off, moon meshes are invisible
and excluded from click detection entirely (pre-existing behavior, not
introduced by search) — searching for and selecting a moon while that
toggle is off will fly the camera to it, but it won't be visible when you
arrive. Search doesn't currently auto-enable that toggle for you.

## New feature: pan (Blender-style — finger/button count decides the gesture, not a mode toggle)

Aiming at small/crowded moons was still hard even with search, since
search only gets the camera *near* the target — hitting a specific tiny
moon once you're there is a separate problem search doesn't solve.
Added panning, matching Blender's convention rather than introducing a
mode switch: which gesture you get is decided by how many fingers/which
mouse button is down, not by any toggled state, so orbit/pan never
compete for the same input and there's nothing to remember you're "in."

- **Desktop:** middle-mouse-button drag pans; left-drag still orbits,
  exactly as before. Middle-click alone (no drag) does nothing — it's
  reserved for panning, not treated as a selection click. Browsers
  auto-scroll on an unprevented middle-click; that's suppressed
  specifically for button-1 pointerdowns, so left-click/touch are
  untouched.
- **Touch:** two-finger drag pans (tracked via the touch pair's
  midpoint), one-finger drag still orbits, pinch still zooms. Pan and
  pinch are computed *simultaneously* from the same two-finger gesture
  rather than picking one exclusively — a pure pinch has a near-still
  midpoint (~zero pan), a pure two-finger drag has near-constant
  separation (~zero zoom), and anything in between (dragging while also
  pinching) does a bit of both. Simpler to implement than trying to
  classify the whole gesture as one or the other, and reads as more
  natural since real two-finger touches are rarely perfectly pure either
  way.
- Pan is an offset added on top of wherever the camera is already
  looking (the Sun, or whatever's selected) rather than replacing it —
  so you can nudge the view sideways to get an angle on a moon near a
  selected planet without deselecting it first. Resets to zero whenever
  the selection changes (including deselecting to null) or the Home/reset
  button fires, on the reasoning that a new selection means "go look at
  something else," so a manual nudge meant for the old view shouldn't
  carry over — but persists through everything else (zooming, orbiting)
  so it isn't lost mid-adjustment.
- Reused the camera's own world-matrix right/up axes for the pan
  direction rather than deriving them from theta/phi by hand, so it stays
  correct regardless of camera orientation, and scaled the pan amount by
  the current zoom radius so a given screen-pixel drag covers a
  consistent-feeling fraction of the view whether zoomed in on one moon
  or looking at the whole system.

**Not built (per explicit instruction to leave it out):** a toggle button
and a triple-tap accelerator for switching modes on mobile — that was the
plan discussed before landing on Blender's finger-count scheme instead,
which doesn't need a mode or a switch-between-modes gesture at all.

## Bug fixes round: moon labels, zoom range, Oort Cloud, asteroid belt visibility

Five issues reported from actually using the built app, all in `ThreeScene.jsx`:

### 1. "Major Only" hid orbit rings but not name tags

The per-frame moon-visibility loop already toggled `entry.mesh.visible` and
`entry.ring.visible` together based on `showMoons`/`majorMoonsOnly`, but the
separate label-projection loop only checked `moonLabelParent[key] ===
focusKey` — it never looked at those same flags. A minor moon with
"Major Only" on would lose its sphere and orbit line but keep its floating
name tag with nothing to point at. Fixed by gating the label loop on the
same `showMoons`/`majorMoonsOnly` condition the mesh/ring already use.

### 2. Minimum zoom too far out to resolve small moon orbits

`controls.minR` was a single fixed constant (3.2), used everywhere — but the
auto-fly-to-selection radius for a small moon is often *closer* than 3.2
(e.g. a moon with exaggerated radius 0.05 auto-frames at ~1.85). The instant
you touched the wheel or pinched, `flying` flips false and the manual-zoom
clamp (`clamp(radius * factor, controls.minR, controls.maxR)`) took over —
at a fixed 3.2, which is actually farther out than where you'd already
arrived, so you could never push in close enough to see a tight orbit loop
separate itself from the moon's own sphere.

Replaced the fixed constant with `minApproachFor(bodyR)` (`bodyR * 1.3`,
floored at 0.05) and recompute `controls.minR` every frame from whatever's
currently focused (moon, dwarf, comet, planet, or the 3.2 overview floor
when nothing is selected). Wheel and pinch handlers didn't need to change —
they already just read `controls.minR` live.

### 3. Maximum zoom too short to reach the Oort Cloud in System Scale mode

`TRUE_MAX_R` was 4500. Under true/System-Scale distances, the Oort Cloud
shell (`oortShellBounds()`, placed proportionally beyond the Kuiper Belt's
own true-scale outer edge) sits at inner/outer radius ≈5100/10800 — *past*
the old 4500 cap. The shell was never unreachable by the renderer (`camera.far`
was 15000, well past it), only by the controls' free-zoom ceiling, so no
amount of scrolling out in System Scale mode could ever bring it into view.
Raised `TRUE_MAX_R` to 12500 and `TRUE_FAR` to 16000 (comfortable margin past
the shell's 10800 outer edge on both).

### 4. "Oort Cloud doesn't move between compressed and true distances"

Traced to the same root cause as #3, not a separate positioning bug.
`repositionOortCloud()` does correctly re-run every particle through the
current `sceneR()`-derived `oortShellBounds()` on toggle (verified: compressed
inner/outer ≈338/715, true inner/outer ≈5100/10800 — a real, large change).
The shell was moving the whole time; it just was never inside the reachable
zoom range in true-scale mode (see #3), so from the user's seat it looked
frozen/invisible rather than relocated. No separate fix needed beyond #3.

### 5. Asteroid belt invisible

Two compounding problems in the belt's instanced-rock setup:

- **Rocks too small to render.** Per-instance scale was 0.02–0.09 scene
  units, at an orbital radius of only ~75–90 units (compressed mode) — for
  comparison, Mars's own exaggerated radius is 0.4, so these rocks were
  5–20x smaller than that, well under a pixel at any normal viewing
  distance. Bumped to 0.09–0.35.
- **Vertical scatter far too tall.** `yFactor` was scaled by `* 0.9 *
  orbital radius`, spreading rocks up to ~±40 scene units off the ecliptic
  plane — nearly half the belt's own orbital radius — which reads as a
  diffuse cloud of empty space rather than a belt. Tightened to `* 0.22`
  (still visibly thicker than the Kuiper Belt's flatter `* 0.12`, which is
  correct — the real asteroid belt has more vertical scatter than the
  Kuiper Belt — just nowhere near as diffuse as before).

Also added a faint matching emissive tint to the rock material so they keep
some self-glow against the black background on whichever side isn't
directly lit, rather than relying entirely on catching the point light at
the right angle. Not a sparsity issue — same particle count (2200) as
before, just actually visible and now concentrated near the plane where
Mars/Jupiter's orbits are, instead of scattered through a tall, sparse
volume.

## Major-moon rule replaced: diameter cutoff → round + notable flags

The "Major Only" toggle (and the default moon-visibility LOD) was meant to
cut clutter in the crowded gas-giant systems, but the flat `diameterKm >=
10` rule barely helped: a lot of genuinely unremarkable named moons happen
to be bigger than 10 km (most of Uranus's small inner moons are 18-160 km),
so under the old rule Uranus kept 27 of its 29 named moons as "major," and
Saturn kept 26 of 293.

Replaced the size formula with two explicit, hand-set flags on the moon
records themselves — `round` and `notable` — checked instead of any single
measurable quantity:

```js
export function isMajorMoon(m) {
  return !!m.round || !!m.notable;
}
```

**`round: true`** — the 19 moons confirmed in hydrostatic equilibrium: Luna,
Io, Europa, Ganymede, Callisto, Mimas, Enceladus, Tethys, Dione, Rhea,
Titan, Iapetus, Miranda, Ariel, Umbriel, Titania, Oberon, Triton, Charon.

**`notable: true`** — moons that aren't round but hold a real, source-
checked distinction:
- Mars: Phobos, Deimos (only 2 moons total — kept regardless)
- Jupiter: Metis, Adrastea (both orbit faster than Jupiter's own rotation),
  Amalthea (reddest object in the solar system), Himalia (largest irregular
  moon of Jupiter)
- Saturn: Pan, Atlas, Daphnis, Prometheus, Pandora (ring shepherds — Daphnis
  specifically raises visible wave ripples on the Keeler Gap's edges),
  Janus, Epimetheus (orbit-swap resonance), Phoebe (retrograde capture,
  source of its own ring), Hyperion (chaotic tumbling rotation), Helene,
  Telesto, Calypso, Polydeuces (the solar system's actual Trojan moons, at
  Dione's and Tethys's Lagrange points), Aegaeon (smallest named moon in
  the solar system by a wide margin over any other planet's smallest —
  Jupiter's Carpo ~3km, Uranus's Cupid/Mab ~18-25km, Neptune's Hippocamp
  ~34.8km, vs. Aegaeon's ~0.24-0.66km)
- Uranus: Cordelia, Ophelia (shepherd the Epsilon ring)
- Neptune: Naiad, Thalassa (2019-confirmed orbital resonance "avoid-dance"),
  Proteus (largest non-round moon in the solar system), Nereid (most
  eccentric orbit of any large moon), Galatea (shepherds the Adams ring
  arcs via 42:43 resonance), Hippocamp (likely debris from Proteus's own
  largest crater)
- Every dwarf-planet moon (Pluto's Styx/Nix/Kerberos/Hydra, Haumea's
  Hi'iaka/Namaka, Eris's Dysnomia, Orcus's Vanth, Quaoar's Weywot,
  Gonggong's Xiangliu, Salacia's Actaea) — those systems only have 1-5
  moons each, so there was never a clutter problem to fix there, and the
  stricter rule would've silently hidden them for no reason if left
  unflagged.

**Candidates checked and explicitly rejected**, because the specific claim
didn't hold up once traced to a real source (not because the moon isn't
real):
- **Pasiphae** — no individual record; it only lends its name to Jupiter's
  Pasiphae group of retrograde moons.
- **Sinope** — one of the same group, no documented distinction of its own.
- **Thrymr** — misclassified in the source material as a dwarf-planet
  moon (it's actually a small retrograde Saturn moon); its real claim
  (second-slowest rotation among Cassini-measured retrograde moons) was
  judged too obscure to matter.
- **Psamathe** — claimed "longest orbital period" of Neptune's moons;
  actually shorter (25.05 yr) than Neso's (26.84 yr), so the claim was
  simply wrong.
- **Neso** — not added either: it's Neptune's *second*-outermost moon, not
  the most distant as the source material claimed.

**Three more that checked out as real but were cut on a judgment call**
(not distinctive enough to be worth surfacing by default): Methone
(crater-free, unusually smooth surface), Puck (largest inner moon of
Uranus), Sycorax (largest irregular/outer moon of Uranus). Can be added
back later if that judgment changes — they're factually solid, just didn't
feel essential.

**Result:** Jupiter 115→8 major, Saturn 293→21, Uranus 29→7, Neptune 16→7.
Mars, Earth, and every dwarf-planet system are unchanged (2, 1, and 1-5
moons respectively — nothing to cut there).

## Bug fixes round: moon rings, zoom floor, Real Size ratios, Oort Cloud visibility, ring-particle spin, Sedna's orbit

Six more issues reported from actually using the app (three found directly,
three surfaced while investigating the user's own questions about Real Size
mode and the Oort Cloud) — all in `ThreeScene.jsx` except #3, which turned
out to be a `data/planets.js` data gap rather than a logic bug.

### 1. Moon orbit rings didn't follow Real Size mode

Moon *meshes* already read `moonDisplayDist(pmMeta, visualDist)` every frame
in `updateMoons()`, so a moon's sphere correctly jumps to its Real-Size-mode
distance (scaled by the planet's own `moonDistRatio`) the instant the toggle
flips. Its orbit *ring*, though, is a static `THREE.LineLoop` built once at
scene setup from the moon's un-scaled visual `dist` and never touched again
— there was no equivalent of `repositionOrbitRings()` (which only handles
`compress: true` planet/dwarf/comet rings on the System Scale toggle) for
moon rings on the Real Size toggle. Result: switch Real Size on, and every
moon's sphere jumps to its new distance while its orbit line stays exactly
where it was, visibly detached from the moon it belongs to.

Fixed by adding a `realSizeChangeRef` (mirroring the existing
`systemScaleChangeRef`/`gravityModeChangeRef` ref pattern — a `prevRealSize`
comparison ref in the top-level prop-sync effect, calling into the scene
only on an actual change) wired to a new `repositionMoonRings()` function
that walks every entry in `allMoonMeshes` and recomputes its ring's geometry
via `computeOrbitRingPoints(moonDisplayDist(entry.pmMeta, entry.data.dist),
...)` — the same distance function the mesh already uses, so the two can't
drift apart again. Each moon entry now also carries a `pmMeta` reference to
its parent's rendering-meta object (previously only `parentKey`, a string),
needed to read that parent's `moonDistRatio`.

### 2. Zoom-in floor (`minR`) used the exaggerated radius, not the Real Size one

`minApproachFor(bodyR)` took a body's fixed, always-exaggerated `data.r` and
floored `controls.minR` at `bodyR * 1.3`. In Real Size mode, a moon's actual
rendered radius (via `applyMoonScale`) can be far smaller than that fixed
`data.r` — but the zoom-in floor stayed pinned to the old, much bigger
number, so you could select a moon, flip on Real Size, and find the camera
physically couldn't get anywhere near the now-tiny sphere.

Fixed by changing `minApproachFor` to take the body's **mesh** instead of a
static radius, and read its current on-screen size with the already-existing
`visualRadiusOf(mesh)` helper (`geometry.radius * mesh.scale.x`) — the same
scale `applyBodyScale`/`applyMoonScale` already update every frame for
whichever mode is active. The floor now automatically tracks Real Size
without needing its own mode check. Updated all four call sites
(`focusedMoon`/`focusedDwarf`/`focusedComet`/`focusedPlanet`) to pass
`.mesh` instead of `.data.r`.

### 3. Real Size distance ratio was a rough approximation for several systems — and a non-existent one for Mars and every dwarf planet

Each planet's Real Size moon-distance ratio (`moonDistRatio`, see the long
comment above the moon-setup loop) is the geometric mean of
`true-distance / visual-distance` across whichever of that planet's moons
have an `orbitAU` field — falling back to a no-op ratio of `1` when none do.
Checking which planets actually had zero calibration moons turned up: Mars
(Phobos/Deimos), and *every single dwarf planet with a moon* (Eris,
Makemake, Haumea, Quaoar, Orcus, Gonggong, Salacia — Pluto was fine, Charon
already carries real orbital data for the gravity sim). All of them render
their moons at the flat, un-adjusted exaggerated distance in Real Size mode,
identical to Compressed mode — Real Size mode simply does nothing there.

The data for a real fix already existed, just not in the field the ratio
calculation reads: every one of those moons already has a real, fact-checked
distance in its `distanceFromPlanet` display string (e.g. Phobos:
"9,377 km", Dysnomia: "37,273 km") — it just was never also expressed as a
numeric `orbitAU`, the only field `moonDistRatio`'s calibration filter
(`moonDefs.filter((md) => md.orbitAU)`) looks at. Added `orbitAU:
kmToAU(...)` using those exact figures to Phobos, Deimos, Dysnomia, MK2,
Namaka, Hi'iaka, Weywot, Vanth, Xiangliu (using its own already-approximate
"~24,000 km"), and Actaea. This is a pure data addition, not a new field —
`orbitAU` alone (no `massSolar`) was already a safe, existing pattern (every
moon without a measured mass, like Jupiter's Metis, uses it) that only feeds
ratio calibration and stays out of the Real Gravity n-body sim, which
requires both fields together. Mars and all seven dwarf-planet systems now
get a real, source-backed Real Size ratio instead of silently doing nothing.

(Considered instead: converting each calibration-eligible moon to its exact
individual true distance rather than a per-planet average ratio. Rejected
for the same reason the per-planet-ratio approach was adopted in the first
place — see "Follow-up fix: rebuilt Real Size moon-distances properly"
above — mixing individually-converted and still-unconverted siblings on a
planet re-opens the Io-vs-Metis ordering bug that fix was written to close.)

### 4. Oort Cloud rendered too small to see at True Scale viewing distances

Not a positioning bug — `repositionOortCloud()` already correctly re-runs
every particle through the current `oortShellBounds()` on a System Scale
toggle (true mode's shell sits at inner/outer ≈5100/10800, vs. compressed's
≈300/630, both real and reachable since the maxR fix earlier in this file).
The particles were there and on-screen; they just rendered at a sub-pixel
apparent size. `PointsMaterial`'s `sizeAttenuation` only accounts for the
*camera's* distance shrinking a point — it has no idea the shell itself grew
~17x between modes, so a fixed `size: 1.4` (tuned by eye for the compressed
shell) produced an apparent footprint well under a pixel once the camera was
far enough out to frame the true-scale shell, i.e. functionally invisible.

Fixed by capturing the shell's compressed-mode outer radius once at scene
construction (`BASE_OORT_OUTER_R`) and, inside `repositionOortCloud()`,
scaling `oortCloudPoints.material.size` by how much bigger the *current*
shell's outer radius is relative to that reference (clamped to a 1–30x
range), so each particle's on-screen footprint stays roughly consistent
whichever mode the shell is actually sized for.

### 5. Close-up ring particles spun around the wrong axis, slowly warping out of plane

The ring-particle LOD tier (`buildRingParticles`, used for Saturn/Jupiter/
Uranus/Neptune's close-up rings) builds its instanced rocks flat in the
local **X-Z** plane (`Math.cos(theta) * r`/`Math.sin(theta) * r` for x/z,
near-zero y jitter), then applies the ring's obliquity tilt once via
`mesh.rotation.x`. Every frame, both ring LOD tiers' slow decorative spin
(`ringSpinAngle`, simulating that a ring isn't one rigid disc) was applied
via `.rotation.z` — correct for the *other* tier (`simpleRingGroup`, built
from `THREE.RingGeometry`, which lies flat in the local **X-Y** plane, so
`.rotation.z` really is that geometry's own-plane spin axis), but wrong for
the particle tier: Three's default Euler composition order applies Z
innermost, then Y, then X, so spinning around Z when the geometry's actual
face-normal is Y doesn't spin the disk within its own plane at all — it
progressively drags the whole particle disk out of alignment with the
already-applied X tilt, compounding every frame as simulated time advanced.
That's the "rocky ring particles aren't in the same plane as the moons,
they're in a weird orbit" report: not a one-time tilt error, a *growing*
one, worse the longer the clock had been running.

Fixed by giving `b.particleRing` its own correct spin axis,
`.rotation.y = ringSpinAngle` (still innermost-before-the-tilt, same
reasoning as `.rotation.z` for `simpleRingGroup`, just matched to this
tier's actual local plane). `simpleRingGroup` was already correct and is
untouched.

### 6. True Scale maximum zoom didn't reach Sedna's full orbit

`TRUE_MAX_R` (12500, set in the earlier Oort Cloud reachability fix above)
only accounted for comfortably framing the Kuiper Belt/Oort Cloud shell. It
never accounted for the scattered-disk dwarf planets' own, far more eccentric
true orbits: Sedna's real aphelion (`aAU 506 * (1 + e 0.8496) ≈ 936 AU`)
lands at `sceneR(936) ≈ 56,150` scene units under true scale's exponent-1
curve — over 4x the old cap. An earlier version of the comment at this
constant claimed selecting a scattered-disk dwarf directly sidesteps `maxR`
entirely ("the focus/follow camera logic isn't bounded by maxR"); that
turned out to be incorrect — wheel/pinch zoom clamp against
`controls.minR`/`controls.maxR` unconditionally, regardless of what's
focused, so the only way to actually see Sedna's own orbit ring (as opposed
to just the planet) was blocked well before its far side.

Raised `TRUE_MAX_R` to 58000 and `TRUE_FAR` to 64000 — enough to clear
Sedna's aphelion with margin. Deliberately did **not** chase
Lełeākūhonua's even more extreme orbit (aphelion ≈162,000 scene units,
over 2.8x Sedna's own) — the same "don't blow out the whole toggle's usable
range for one extreme outlier" tradeoff the original True Scale design
intended, just now correctly scoped to the specific body (Sedna) actually
reported as unreachable, rather than applied as a blanket assumption that
turned out to be wrong for Sedna too.

## Data-completion pass: real distances for every named moon missing orbitAU

Follow-up to bug #3 above ("Real Size distance ratio was a rough approximation").
That fix closed the gap for Mars and the dwarf planets by wiring in `distanceFromPlanet`
figures that were already sitting in the file. The same question was then asked of
Jupiter, Saturn, Uranus, and Neptune, which between them had **417 moons** still
missing `orbitAU` and riding the per-planet ratio approximation.

Checked how much of that is actually a "the data doesn't exist" problem versus
an "it was never typed in" problem: almost entirely the latter. 129 of those 417
(plus the 4 already fixed on Pluto) are **named**, individually catalogued moons
with long-published, precise real distances — including moons measured by Voyager 2
in 1989 (Neptune's Naiad/Thalassa/Despina/Galatea/Larissa). The remaining ~290 are
unnamed, provisional moonlets (keys like `s2023s47`) from large discovery batches
(mostly Jupiter 2016-2023 and Saturn's 2019-2025 survey campaigns, including the
128-moon March 2025 Saturn announcement) — real objects with at least a rough
published orbit, but individually verifying ~290 provisional solutions was judged
not worth the risk of silently entering a wrong number for moons that are never
shown by default anyway (none are flagged `round`/`notable`).

**Researched and added `orbitAU` for all 133 previously-unfixed named moons:**
Jupiter (51: Metis, Adrastea, Thebe, and the rest of its named irregulars), Saturn
(44: Pallene, Telesto, Calypso, Polydeuces, and its 40 named Norse-group irregulars —
12 of Saturn's named moons, e.g. Pan/Janus/Epimetheus/Mimas/Phoebe, already had real
data and were untouched), Uranus (19 named + 2 provisional: S/2025 U 1, S/2023 U 1 —
included since Wikipedia's table already carries integrated orbital elements for
both), Neptune (11 named + 2 provisional: S/2002 N 5, S/2021 N 1, same reasoning).
Sources: NASA JPL's Solar System Dynamics satellite elements
(`ssd.jpl.nasa.gov/sats/elem`, used for most of Saturn's irregulars, whose data
wasn't fully in Wikipedia's rendered table) and Wikipedia's per-planet "List of
moons" tables (Jupiter, Saturn's inner/ring moons, Uranus, Neptune). Applied via a
script (too many entries for hand-editing) that only touched moon object literals
still missing `orbitAU`, verified by re-running `moonDistRatio` before/after to
confirm the calibration-moon counts grew as expected and no existing entry was
overwritten.

**Net effect:** every planet's moon system now has real calibration data from far
more of its own moons (Jupiter 6→51 calibration moons, Saturn 19→56, Uranus 8→29,
Neptune 3→16), so each planet's `moonDistRatio` is now a much better-supported
average, and these 133 individual moons are no longer approximated at all — their
mesh AND ring (see bug #1 above) now place at their own real distance directly via
`moonDisplayDist`, not a planet-wide average.

**`moon_distance_comparison.xlsx`** (delivered separately, not part of the app)
quantifies exactly how far off the old approximation was for these 133 moons now
that their real distance is known — e.g. Metis (Jupiter) was being placed ~293%
too far out, Naiad (Neptune) ~422% too far out, while Uranus's and Pluto's moons
were mostly off by a much smaller 15-25%, reflecting how good or bad each planet's
*old*, smaller calibration set happened to be. See that workbook's Read Me tab for
full methodology.

### Round 2: closing the remaining gap as far as real data actually allows

Fair pushback after round 1 shipped: several of the 133 fixed moons showed well
over 100% error (Metis ~293%, Naiad ~422%). If the approximation was that wrong
for moons that happened to get checked, there's no reason to assume the ~290
still-unchecked provisional moonlets were any safer — "they're obscure" was never
actually evidence they were *accurate*, just evidence nobody had looked.

So: looked. Fetched NASA JPL's full Jupiter/Saturn mean-elements table (the same
source round 1 used for Saturn's irregulars) and checked it by exact key match
against every remaining unfixed moon, rather than assuming coverage either way.
Result: JPL's table turned out to carry real semi-major-axis data for **all 58**
of Jupiter's remaining provisional moons, and **23** of Saturn's older provisional
ones — genuine, source-backed numbers, not estimates. Added `orbitAU` for all 81,
verified against the live moon list (not just the raw JPL designation strings) so
nothing got attributed to the wrong planet.

**Jupiter is now 100% complete** — all 115 of its moons, named and provisional
alike, have a real measured distance; Real Size mode never approximates a single
Jovian moon anymore. Saturn: calibration moons went from 19 (pre-round-1) to 86;
**207 moons remain on the approximation**, and checking JPL's table directly
confirmed why — it simply stops before Saturn's March 2025 discovery batch
(~128 newly announced moons) and a handful of other recent provisional ones.
That's a genuine data-availability gap in what's been compiled anywhere so far,
not a risk tolerated for convenience: there was nothing further to responsibly
add without inventing numbers.

`moon_distance_comparison.xlsx` now covers all 214 moons fixed across both
rounds (up from 133), and its Planet Summary tab's Saturn "Worst Moon" figure
moved from a named moon to S/2004 S 26 (~96% error) — one of the round-2
provisional fixes, now also quantified rather than assumed.
