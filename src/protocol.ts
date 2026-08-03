/* ============================================================
   protocol.ts — the wire contract.

   DESIGN RULE: no astrological vocabulary crosses this boundary. Bodies are
   Swiss Ephemeris body NUMBERS, never named grahas; there are no signs, houses,
   nakshatras, or derived points here. This package answers "where were the
   planets", and deliberately does not know why you are asking.

   Consumers are expected to declare their own copy of these types rather than
   import them — the contract is the JSON shape, not this file.
   ============================================================ */

export const PROTOCOL_VERSION = 1 as const;

/** Sidereal zodiac offsets this build supports. */
export type Ayanamsa = "lahiri";

/** A UT calendar instant, decomposed. */
export interface UtInstant {
  year: number;
  month: number;
  day: number;
  utHour: number;
}

/* ---- requests ---- */

/** Every supported body at one instant, plus the rising point for a location. */
export interface PositionsRequest {
  v: typeof PROTOCOL_VERSION;
  op: "positions";
  jdUT: number;
  lat: number;
  lon: number;
  /** Swiss Ephemeris body numbers (e.g. 0 = Sun, 1 = Moon, 10 = mean node). */
  bodies: number[];
  ayanamsa: Ayanamsa;
}

/** Batched calendar → Julian Day conversion. */
export interface JulianDayRequest {
  v: typeof PROTOCOL_VERSION;
  op: "julianDay";
  instants: UtInstant[];
}

/** One body sampled across many instants — the batched scan path. */
export interface BodyScanRequest {
  v: typeof PROTOCOL_VERSION;
  op: "bodyScan";
  body: number;
  jds: number[];
  ayanamsa: Ayanamsa;
}

export type EphemerisRequest = PositionsRequest | JulianDayRequest | BodyScanRequest;

/* ---- results ---- */

export interface PositionsResult {
  /** The ayanamsa value in degrees at this instant. */
  ayanamsa: number;
  /** Sidereal longitude of the rising point (tropical ascendant − ayanamsa). */
  ascendant: number;
  /** Sidereal longitude per body number. */
  longitudes: Record<number, number>;
  /** Degrees/day per body number; negative means retrograde. */
  speeds: Record<number, number>;
}

export type JulianDayResult = number[];
export type BodyScanResult = number[];

export type EphemerisResult = PositionsResult | JulianDayResult | BodyScanResult;

export type ResultFor<R extends EphemerisRequest> = R extends PositionsRequest
  ? PositionsResult
  : R extends JulianDayRequest
    ? JulianDayResult
    : R extends BodyScanRequest
      ? BodyScanResult
      : never;

/** The one interface a consumer codes against. Transport is an implementation detail. */
export interface EphemerisClient {
  calculate<R extends EphemerisRequest>(req: R): Promise<ResultFor<R>>;
  dispose?(): void;
}

/* ---- worker envelope ---- */

export interface WorkerCall {
  id: number;
  req: EphemerisRequest;
}

export type WorkerReply =
  | { id: number; ok: true; result: EphemerisResult }
  | { id: number; ok: false; error: string };
