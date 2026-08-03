/* ============================================================
   worker.ts — the Web Worker entry point.

   Built by scripts/build.mjs into dist/worker.js as a SELF-CONTAINED bundle,
   with swisseph.wasm and swisseph.data placed alongside it. Serve dist/ from
   any path and load it as a plain asset:

       new Worker('/ephemeris/worker.js')

   Load it that way — as a URL, not a bundler import — so it stays a separate
   program rather than being compiled into the host application.
   ============================================================ */
import { handle } from "./engine";
import type { WorkerCall, WorkerReply } from "./protocol";

const post = (msg: WorkerReply) => (self as unknown as Worker).postMessage(msg);

self.onmessage = async (event: MessageEvent<WorkerCall>) => {
  const call = event.data;
  if (!call || typeof call.id !== "number" || !call.req) return;

  try {
    const result = await handle(call.req);
    post({ id: call.id, ok: true, result });
  } catch (err) {
    post({
      id: call.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
