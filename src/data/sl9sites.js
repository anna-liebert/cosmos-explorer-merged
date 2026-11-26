/* ============================================================================
   SHOEMAKER-LEVY 9: where and when each fragment reached Jupiter's surface (used for the impact scars, and to end each fragment's flight).
   DERIVED, not copied from a table: I propagated each fragment's own JPL Horizons Jupiter-centred orbit (sl9tracks.js, nearest daily row, two-body
   Kepler, the same propagation the scene uses) to the moment it reaches Jupiter's ellipsoid (equatorial radius 71,492 km, polar 66,854 km), and turned
   that position into planetocentric latitude and System III longitude (west-positive) with the IAU 2015 Jupiter pole and rotation
   (alpha0 268.056595 deg, delta0 64.495303 deg, W = 284.95 + 870.536 deg/day, TDB = UTC + 60.18 s).
   CHECK against the one published site I could read: fragment G, planetocentric latitude 43.66 +- 1.0 deg S and System III longitude 26.8 +- 2.0 deg
   (Hammel et al. 1995, as quoted in Hord et al. 1995, JGR; lasp.colorado.edu/pdr/galileo/publications). This method gives 43.79 deg S and 26.1 deg for G
   (0.1 deg and 0.7 deg off). The other 20 sites could not be checked against a published value; all come out between 43.3 and 45.1 deg S, which agrees
   with the known fact that the impacts were near 44 deg S. Longitude accuracy is probably a few degrees (two-body propagation from a daily row up
   to 12 h away, no Jupiter oblateness or Sun perturbation); P1 uses the estimated element file, so it is the least certain.
   jd = UTC Julian date of the surface crossing. It is about 40-45 minutes EARLIER than the impact times listed in sl9.js (those are the
   ends of JPL's records, equal to the times observed from Earth: A 20:13 UTC, G 07:33 UTC); my explanation is Jupiter's light time (about 41 minutes at
   5 AU), not verified here.
   ============================================================================ */
export const SL9_SITES = [
  { name: "A", jd: 2449550.31163, lat: -43.55, lon: 184.6 },
  { name: "B", jd: 2449550.58902, lat: -43.37, lon: 67.6 },
  { name: "C", jd: 2449550.77006, lat: -43.63, lon: 222.9 },
  { name: "D", jd: 2449550.96568, lat: -43.7, lon: 33.2 },
  { name: "E", jd: 2449551.10383, lat: -43.7, lon: 153.2 },
  { name: "F", jd: 2449551.4957, lat: -43.8, lon: 135.4 },
  { name: "G", jd: 2449551.78581, lat: -43.79, lon: 26.1 },
  { name: "H", jd: 2449552.28469, lat: -43.93, lon: 99.9 },
  { name: "K", jd: 2449552.90426, lat: -43.97, lon: 278.4 },
  { name: "L", jd: 2449553.39907, lat: -44.03, lon: 348.6 },
  { name: "N", jd: 2449553.90771, lat: -44.4, lon: 71.5 },
  { name: "P1", jd: 2449554.15999, lat: -45.12, lon: 293.7 },
  { name: "P2", jd: 2449554.11041, lat: -44.78, lon: 249 },
  { name: "Q1", jd: 2449554.31366, lat: -44.08, lon: 63.6 },
  { name: "Q2", jd: 2449554.29319, lat: -44.4, lon: 46.4 },
  { name: "R", jd: 2449554.70332, lat: -44.17, lon: 42.5 },
  { name: "S", jd: 2449555.10704, lat: -44.26, lon: 33.7 },
  { name: "T", jd: 2449555.22755, lat: -45.05, lon: 141.2 },
  { name: "U", jd: 2449555.38734, lat: -44.52, lon: 278.5 },
  { name: "V", jd: 2449555.65361, lat: -44.52, lon: 149.8 },
  { name: "W", jd: 2449555.8083, lat: -44.2, lon: 283.3 },
];
