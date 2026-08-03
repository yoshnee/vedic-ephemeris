/* Standalone correctness check for the built artifact.

   Recomputes the Mahatma Gandhi reference chart (2 Oct 1869, 08:40 UT+5:30,
   Porbandar) through dist/node.mjs and compares every longitude against values
   produced by the validated engine this package was extracted from — which is
   itself checked against 23 JHora ground-truth charts.

   Run: npm run verify */
import { createNodeClient } from "../dist/node.mjs";

const TOL = 1e-6; // these should be bit-identical; the tolerance only guards formatting

// Swiss Ephemeris body numbers.
const BODY = { sun: 0, moon: 1, mercury: 2, venus: 3, mars: 4, jupiter: 5, saturn: 6, rahu: 10 };

// Expected sidereal longitudes, captured from the validated engine.
const EXPECTED = {
  ascendant: 192.896263,
  sun: 166.918496,
  moon: 118.304132,
  mars: 206.383546,
  mercury: 191.751212,
  jupiter: 28.13688,
  venus: 204.429843,
  saturn: 230.32979,
  rahu: 102.145904,
};

const client = createNodeClient();

// 08:40 local at UT+5:30 → 03:10 UT.
const [jd] = await client.calculate({
  v: 1,
  op: "julianDay",
  instants: [{ year: 1869, month: 10, day: 2, utHour: 3 + 10 / 60 }],
});

const res = await client.calculate({
  v: 1,
  op: "positions",
  jdUT: jd,
  lat: 21.633333,
  lon: 69.6,
  bodies: Object.values(BODY),
  ayanamsa: "lahiri",
});

const rows = [["ascendant", res.ascendant, EXPECTED.ascendant]];
for (const [name, id] of Object.entries(BODY)) {
  rows.push([name, res.longitudes[id], EXPECTED[name]]);
}

let failed = 0;
console.log(`jdUT = ${jd}\nayanamsa = ${res.ayanamsa.toFixed(6)}\n`);
for (const [name, got, want] of rows) {
  const ok = Math.abs(got - want) < TOL;
  if (!ok) failed++;
  console.log(
    `  ${ok ? "✓" : "✗"} ${name.padEnd(10)} ${got.toFixed(6).padStart(12)}  expected ${want.toFixed(6)}`,
  );
}

// Exercise the batched scan path too — 5 samples 15 days apart.
const jds = await client.calculate({
  v: 1,
  op: "julianDay",
  instants: [2, 17, 32, 47, 62].map((day) => ({
    year: 2026, month: 1, day, utHour: 0,
  })),
});
const scan = await client.calculate({ v: 1, op: "bodyScan", body: BODY.saturn, jds, ayanamsa: "lahiri" });
const scanOk = scan.length === 5 && scan.every((x) => Number.isFinite(x) && x >= 0 && x < 360);
if (!scanOk) failed++;
console.log(`\n  ${scanOk ? "✓" : "✗"} bodyScan → [${scan.map((x) => x.toFixed(3)).join(", ")}]`);

console.log(failed === 0 ? "\n✅ all checks passed" : `\n❌ ${failed} check(s) failed`);
process.exit(failed === 0 ? 0 : 1);
