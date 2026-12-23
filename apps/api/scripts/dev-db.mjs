// Local PostgreSQL without Docker: starts an embedded PostgreSQL 17 server.
// Usage: node scripts/dev-db.mjs [--port 54329] [--reset]
// Then set DATABASE_URL=postgresql://postgres:postgres@localhost:54329/learnova
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const port = Number(args[args.indexOf("--port") + 1]) || 54329;
const dir = path.resolve(here, "../.data/pg-" + port);
if (args.includes("--reset") && existsSync(dir)) rmSync(dir, { recursive: true, force: true });

const pg = new EmbeddedPostgres({
  databaseDir: dir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  onLog: () => {},
});

const fresh = !existsSync(path.join(dir, "PG_VERSION"));
if (fresh) await pg.initialise();
await pg.start();
try {
  await pg.createDatabase("learnova");
} catch {
  /* exists */
}
console.log(`PostgreSQL ready on postgresql://postgres:postgres@localhost:${port}/learnova`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
