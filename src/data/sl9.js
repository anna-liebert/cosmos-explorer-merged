/* ============================================================================
   SHOEMAKER-LEVY 9: small metadata (fragment list and impact times). The big orbit tables are in sl9tracks.js (loaded lazily).
   ============================================================================ */
// The 21 fragments (A-W; the letters I, J, M and O were not used, P and Q each split in two). Impact times (JD, UTC):
//  - "literature": A 16 Jul 1994 20:13:16, G 18 Jul 07:33, W 22 Jul 08:06:16 (Wikipedia gives A and G; W from my earlier research notes).
//  - "jpl": the end of the validity range printed by Horizons for that fragment's own record ("Valid 1992-Jul-15_00:00 to <time> UTC"),
//    which for A, G and W agrees with the literature times to 1-2 minutes. Records read: B, C, D, E, F, H, K, L, N, P2, Q1, Q2, R, S, T, U, V.
//  - "estimate-elements": P1. The file supplied for P1 was user-defined elements (no validity range). Propagating its 17 Jul 1994 element row
//    to Jupiter's equatorial radius and adding the 41 +- 2 minute offset between that crossing and the JPL end time (measured on the 18 fragments
//    that have both) gives about 20 Jul 16:32 UTC, +- some minutes.
//    (R was first guessed as the Q1-S midpoint, 21 Jul 01:43; its real record ends 21 Jul 05:33, so that kind of guess is about 4 hours off.)
// Time stamps are UTC (TDB is about 1 minute ahead; ignored).
export const SL9_FRAGMENTS = [
  { name: "A", impactJD: 2449550.34255, source: "literature" },
  { name: "B", impactJD: 2449550.61806, source: "jpl" },
  { name: "C", impactJD: 2449550.80000, source: "jpl" },
  { name: "D", impactJD: 2449550.99583, source: "jpl" },
  { name: "E", impactJD: 2449551.13264, source: "jpl" },
  { name: "F", impactJD: 2449551.52292, source: "jpl" },
  { name: "G", impactJD: 2449551.81458, source: "literature" },
  { name: "H", impactJD: 2449552.31389, source: "jpl" },
  { name: "K", impactJD: 2449552.93125, source: "jpl" },
  { name: "L", impactJD: 2449553.42847, source: "jpl" },
  { name: "N", impactJD: 2449553.93819, source: "jpl" },
  { name: "P1", impactJD: 2449554.18897, source: "estimate-elements" },
  { name: "P2", impactJD: 2449554.14097, source: "jpl" },
  { name: "Q1", impactJD: 2449554.34167, source: "jpl" },
  { name: "Q2", impactJD: 2449554.32222, source: "jpl" },
  { name: "R", impactJD: 2449554.73125, source: "jpl" },
  { name: "S", impactJD: 2449555.13542, source: "jpl" },
  { name: "T", impactJD: 2449555.25694, source: "jpl" },
  { name: "U", impactJD: 2449555.41319, source: "jpl" },
  { name: "V", impactJD: 2449555.68194, source: "jpl" },
  { name: "W", impactJD: 2449555.83769, source: "literature" }
];
export const SL9_G_INDEX = 6;
