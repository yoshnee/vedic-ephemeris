/* Build dist/ — the artifact this package actually ships.

   Produces:
     dist/worker.js     self-contained ESM module worker (browser)
     dist/node.mjs      self-contained ESM module (Node: tests, CLI)
     dist/swisseph.wasm
     dist/swisseph.data

   Both bundles inline the patched swisseph-wasm, so a consumer needs no
   patch-package, no dependency resolution, and no build step of its own — it
   copies dist/ somewhere public and loads the worker by URL.

   dist/ is committed; see the README for why. */
import * as esbuild from "esbuild";
import { mkdirSync, copyFileSync, statSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const wasmSrc = join(root, "node_modules", "swisseph-wasm", "wasm");

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const common = {
  bundle: true,
  format: "esm",
  target: "es2022",
  legalComments: "inline", // keep upstream copyright/licence banners in the artifact
  logLevel: "info",
};

/* The upstream wasm glue carries a Node branch that does `await import("module")`
   etc. It sits behind a runtime ENVIRONMENT_IS_NODE guard and can never execute in
   a browser, but esbuild still has to resolve it. Stub those specifiers to an empty
   module so no bare Node import survives into the browser artifact. */
const stubNodeBuiltins = {
  name: "stub-node-builtins",
  setup(build) {
    const filter = /^(node:)?(module|fs|path|url|crypto|worker_threads|os)$/;
    build.onResolve({ filter }, (args) => ({ path: args.path, namespace: "node-stub" }));
    build.onLoad({ filter: /.*/, namespace: "node-stub" }, () => ({
      contents: "export default {}; export const createRequire = () => () => ({});",
      loader: "js",
    }));
  },
};

await esbuild.build({
  ...common,
  entryPoints: [join(root, "src", "worker.ts")],
  outfile: join(dist, "worker.js"),
  platform: "browser",
  plugins: [stubNodeBuiltins],
});

await esbuild.build({
  ...common,
  entryPoints: [join(root, "src", "node.ts")],
  outfile: join(dist, "node.mjs"),
  platform: "node",
});

for (const f of ["swisseph.wasm", "swisseph.data"]) {
  copyFileSync(join(wasmSrc, f), join(dist, f));
}

console.log("\ndist/:");
for (const f of ["worker.js", "node.mjs", "swisseph.wasm", "swisseph.data"]) {
  const mb = statSync(join(dist, f)).size / 1024 / 1024;
  console.log(`  ${f.padEnd(16)} ${mb.toFixed(2)} MB`);
}
