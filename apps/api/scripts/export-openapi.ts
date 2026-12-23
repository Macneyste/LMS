/** Writes the OpenAPI document to docs/api/openapi.json. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildOpenApiDocument } from "../src/openapi/document";
import "../src/routes";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/api/openapi.json");
await mkdir(dirname(out), { recursive: true });
const doc = buildOpenApiDocument();
await writeFile(out, `${JSON.stringify(doc, null, 2)}\n`);
console.log(`Wrote ${Object.keys(doc.paths ?? {}).length} paths to ${out}`);
process.exit(0);
