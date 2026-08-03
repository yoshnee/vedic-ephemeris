/* ============================================================
   node.ts — the Node entry point, for test suites and CLI scripts.

   Same `handle()` dispatcher as the Worker, called directly with no message
   passing. Built to dist/node.mjs; the wasm assets sit beside it in dist/.
   ============================================================ */
import { handle } from "./engine";
import type { EphemerisClient, EphemerisRequest, ResultFor } from "./protocol";

/** An EphemerisClient that runs in-process. Node only. */
export function createNodeClient(): EphemerisClient {
  return {
    async calculate<R extends EphemerisRequest>(req: R): Promise<ResultFor<R>> {
      return (await handle(req)) as ResultFor<R>;
    },
  };
}

export { handle };
export * from "./protocol";
