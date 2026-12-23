// Bundles the API and worker into dist/ with esbuild. Native and heavy
// packages stay external and are installed in the production image.
import { build } from "esbuild";
import { rm } from "node:fs/promises";
import { readFile } from "node:fs/promises";

const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const external = Object.keys(pkg.dependencies ?? {}).filter((name) => !name.startsWith("@learnova/"));

await rm(new URL("../dist", import.meta.url), { recursive: true, force: true });

await build({
  entryPoints: { server: "src/server.ts", worker: "src/worker.ts", "bootstrap-admin": "scripts/bootstrap-admin.ts" },
  outdir: "dist",
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  external,
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: "info",
});
