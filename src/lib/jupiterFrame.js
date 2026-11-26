// Jupiter's body-fixed frame (IAU 2015: pole alpha0 268.056595 - 0.006499 T deg, delta0 64.495303 + 0.002413 T deg, prime meridian
// W = 284.95 + 870.536 d deg, T in Julian centuries and d in days from J2000 TDB). Used to put the Shoemaker-Levy 9 impact scars at their
// planetocentric latitude / System III longitude. System III longitude is measured WESTWARD (the usual Jupiter convention), so the eastward
// longitude used by the IAU frame is 360 - lonIII.
const DEG = Math.PI / 180, EPS = 23.4392911 * DEG, TDB_MINUS_UTC_1994_DAYS = 60.18 / 86400; // TAI-UTC 28 s (1994) + 32.184 s
const rotX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; };
const rotZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]; };

// Unit vector, in the scene's axes (x, y, z) = (X, Z, -Y) of the J2000 ecliptic frame, pointing from Jupiter's centre to the surface point
// (planetocentric lat, System III lon) at UTC Julian date jdUTC. Returns [x, y, z].
export function jupiterSurfaceDirScene(latDeg, lonIIIDeg, jdUTC) {
  const d = jdUTC + TDB_MINUS_UTC_1994_DAYS - 2451545.0, T = d / 36525;
  const a0 = (268.056595 - 0.006499 * T) * DEG, d0 = (64.495303 + 0.002413 * T) * DEG, W = (284.95 + 870.536 * d) * DEG;
  const lat = latDeg * DEG, lon = (((360 - lonIIIDeg) % 360) + 360) % 360 * DEG;
  let v = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)]; // body-fixed
  v = rotZ(v, W); v = rotX(v, Math.PI / 2 - d0); v = rotZ(v, Math.PI / 2 + a0); // to equatorial J2000
  v = rotX(v, -EPS); // to ecliptic J2000
  return [v[0], v[2], -v[1]];
}
