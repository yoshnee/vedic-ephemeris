# vedic-ephemeris

Sidereal planetary positions in the browser or in Node, via [Swiss Ephemeris](https://www.astro.com/swisseph/)
compiled to WebAssembly.

This package answers exactly one question — **where were the planets?** — and deliberately
knows nothing about what you do with the answer. There are no signs, houses, nakshatras,
dashas, or derived points here. Longitudes in degrees, speeds in degrees per day, and the
rising point. That's it.

It runs entirely on the client: no API key, no account, no third-party service, and no data
leaves the device. The only requests it makes are for its own `swisseph.wasm` and
`swisseph.data`, served from wherever you host them.

---

## Install

```bash
npm i github:yoshnee/vedic-ephemeris#v1.0.0
```

## Use it in a browser

Copy `node_modules/vedic-ephemeris/dist/` somewhere your server serves statically, then load
the worker **by URL**:

```js
const worker = new Worker('/ephemeris/worker.js', { type: 'module' });

worker.postMessage({
  id: 1,
  req: {
    v: 1,
    op: 'positions',
    jdUT: 2403972.6319444445,
    lat: 21.633333,
    lon: 69.6,
    bodies: [0, 1, 2, 3, 4, 5, 6, 10],
    ayanamsa: 'lahiri',
  },
});

worker.onmessage = (e) => {
  const reply = e.data;          // { id, ok: true, result } | { id, ok: false, error }
  if (reply.ok) console.log(reply.result.longitudes);
};
```

`dist/` is self-locating: `swisseph.wasm` and `swisseph.data` are found next to `worker.js`,
so you can mount it at any path without rebuilding or configuring anything.

## Use it in Node

```js
import { createNodeClient } from 'vedic-ephemeris';

const client = createNodeClient();
const [jd] = await client.calculate({
  v: 1, op: 'julianDay',
  instants: [{ year: 1869, month: 10, day: 2, utHour: 3 + 10 / 60 }],
});
const { longitudes, ascendant } = await client.calculate({
  v: 1, op: 'positions', jdUT: jd, lat: 21.633333, lon: 69.6,
  bodies: [0, 1, 2, 3, 4, 5, 6, 10], ayanamsa: 'lahiri',
});
```

---

## Protocol

Three operations. Two of them are batched on purpose: a caller scanning a body across decades
knows every instant up front, and one message beats thousands of round-trips.

### `positions` — every body at one instant

```ts
{ v: 1, op: 'positions', jdUT: number, lat: number, lon: number,
  bodies: number[], ayanamsa: 'lahiri' }
→
{ ayanamsa: number,                    // the offset in degrees at this instant
  ascendant: number,                   // sidereal longitude of the rising point
  longitudes: Record<number, number>,  // keyed by body number
  speeds: Record<number, number> }     // °/day; negative = retrograde
```

### `julianDay` — batched calendar → Julian Day

```ts
{ v: 1, op: 'julianDay', instants: { year, month, day, utHour }[] }  →  number[]
```

### `bodyScan` — one body across many instants

```ts
{ v: 1, op: 'bodyScan', body: number, jds: number[], ayanamsa: 'lahiri' }  →  number[]
```

### Body numbers

Swiss Ephemeris numbering. `0` Sun · `1` Moon · `2` Mercury · `3` Venus · `4` Mars ·
`5` Jupiter · `6` Saturn · `10` mean lunar node.

There is no body number for the descending node — it is exactly opposite the ascending node,
which is arithmetic the caller can do. Keeping it out is the point: this layer stays astronomy.

### Worker envelope

```ts
→ { id: number, req: EphemerisRequest }
← { id: number, ok: true,  result: EphemerisResult }
← { id: number, ok: false, error: string }
```

`v` is the protocol version. Breaking changes bump it; the worker rejects versions it does
not implement.

---

## Accuracy

This package computes longitudes, speeds and the ascendant, so those are what it asserts:
`npm run verify` recomputes a reference chart and checks every longitude to 1e-6°.

The wider evidence is indirect, and worth stating precisely because it is easy to overclaim.
This code was extracted **unchanged** from an engine checked against **23 JHora ground-truth
charts**. Those fixtures assert *derived* values — signs, nakshatras, padas, retrograde flags,
full Vimśottarī dāśā trees — none of which this package computes. They are still meaningful
evidence for the positions, because derived values cannot come out right if the longitudes are
wrong: a nakshatra spans 13°20′ and a pada 3°20′, and the dāśā sequence is seeded from the
Moon's exact position within its nakshatra. Drift shows up there long before it would be
visible in a rounded degree readout.

So: longitudes verified directly here, corroborated indirectly by that suite.

Recipe: `set_sid_mode(<ayanamsa>)` → `calc_ut(body, SWIEPH|SIDEREAL|SPEED)` geocentric.
`swe_houses` returns tropical values, so the sidereal ascendant is
`normalize(ascmc[0] − ayanamsa)`.

## Why `dist/` is committed

This package is consumed as a git dependency, so there is no publish step to build on — the
artifact ships in the repo. `dist/worker.js` and `dist/node.mjs` are self-contained esbuild
bundles that inline the patched `swisseph-wasm`, which means consumers need no
`patch-package`, no dependency resolution, and no build of their own.

Rebuild with `npm run build`, verify with `npm run verify`.

## Licence

**AGPL-3.0-or-later.** This is required by the underlying Swiss Ephemeris library: per
Astrodienst's terms, software incorporating Swiss Ephemeris must either be released under the
GNU AGPL v3 (or a compatible copyleft licence) or carry a commercial licence from Astrodienst AG.

Swiss Ephemeris is © Astrodienst AG. The bundled WebAssembly build derives from
[`swisseph-wasm`](https://github.com/prolaxu/swisseph-wasm) (GPL-3.0-or-later); upstream
copyright notices are preserved in the built artifacts.

Consumers should note that loading `dist/worker.js` as a separate program over the message
protocol above is not the same as compiling this package into an application. If you link this
code directly, AGPL obligations attach to the combined work.
