/* ============================================================
   engine.ts — the Swiss Ephemeris calls themselves, behind one `handle()`
   dispatcher shared by BOTH the Worker and Node entry points so the two
   transports can never drift apart.

   The computation recipe is carried over unchanged from a build validated
   against 23 JHora ground-truth charts:
     set_sid_mode(<ayanamsa>) → calc_ut(body, SWIEPH|SIDEREAL|SPEED) geocentric
     ascendant = normalize(houses(...).ascmc[0] − ayanamsa)
   swe_houses returns TROPICAL values, hence subtracting the ayanamsa.

   Nothing astrological lives here — no node opposition, no sign or house
   arithmetic. Callers derive that from the raw longitudes.
   ============================================================ */
import SwissEphModule from "swisseph-wasm";
import type {
  EphemerisRequest,
  EphemerisResult,
  PositionsRequest,
  PositionsResult,
  JulianDayRequest,
  BodyScanRequest,
  Ayanamsa,
} from "./protocol";

/** Normalise an angle into [0, 360). */
function norm360(x: number): number {
  return ((x % 360) + 360) % 360;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Swe = any;

let swePromise: Promise<Swe> | null = null;

async function getSwe(): Promise<Swe> {
  if (!swePromise) {
    swePromise = (async () => {
      const Ctor = ((SwissEphModule as any).default ?? SwissEphModule) as new () => Swe;
      const swe = new Ctor();
      await swe.initSwissEph();
      return swe;
    })();
  }
  return swePromise;
}

/** Map a protocol ayanamsa name onto the Swiss Ephemeris sidereal mode constant. */
function sidModeOf(swe: Swe, ayanamsa: Ayanamsa): number {
  switch (ayanamsa) {
    case "lahiri":
      return swe.SE_SIDM_LAHIRI;
    default:
      throw new Error(`unsupported ayanamsa: ${ayanamsa}`);
  }
}

/** Select the sidereal frame for the calls that follow. */
function applyAyanamsa(swe: Swe, ayanamsa: Ayanamsa): void {
  swe.set_sid_mode(sidModeOf(swe, ayanamsa), 0, 0);
}

async function positions(req: PositionsRequest): Promise<PositionsResult> {
  const swe = await getSwe();
  applyAyanamsa(swe, req.ayanamsa);

  const flags = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL | swe.SEFLG_SPEED;
  const ayanamsa = swe.get_ayanamsa(req.jdUT);

  const longitudes: Record<number, number> = {};
  const speeds: Record<number, number> = {};
  for (const body of req.bodies) {
    const r = swe.calc_ut(req.jdUT, body, flags);
    longitudes[body] = norm360(r[0]);
    speeds[body] = r[3];
  }

  // swe_houses is tropical → subtract the ayanamsa for the sidereal rising point.
  const h = swe.houses(req.jdUT, req.lat, req.lon, "P");
  const ascendant = norm360(h.ascmc[0] - ayanamsa);

  return { ayanamsa, ascendant, longitudes, speeds };
}

async function julianDay(req: JulianDayRequest): Promise<number[]> {
  const swe = await getSwe();
  return req.instants.map((i) => swe.julday(i.year, i.month, i.day, i.utHour));
}

async function bodyScan(req: BodyScanRequest): Promise<number[]> {
  const swe = await getSwe();
  applyAyanamsa(swe, req.ayanamsa);
  const flags = swe.SEFLG_SWIEPH | swe.SEFLG_SIDEREAL;
  return req.jds.map((jd) => norm360(swe.calc_ut(jd, req.body, flags)[0]));
}

/** The single dispatch point. Both transports call exactly this. */
export async function handle(req: EphemerisRequest): Promise<EphemerisResult> {
  switch (req.op) {
    case "positions":
      return positions(req);
    case "julianDay":
      return julianDay(req);
    case "bodyScan":
      return bodyScan(req);
    default: {
      const bad = req as { op?: string };
      throw new Error(`unknown op: ${String(bad.op)}`);
    }
  }
}
