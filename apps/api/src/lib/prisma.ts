import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "../config/env";

export * from "../generated/prisma/client";

function create() {
  const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

type Client = ReturnType<typeof create>;

const globalForPrisma = globalThis as unknown as { __learnovaPrisma?: Client };

/** Single shared client (reused across hot reloads in development). */
export const prisma: Client = globalForPrisma.__learnovaPrisma ?? create();
if (env.NODE_ENV !== "production") globalForPrisma.__learnovaPrisma = prisma;

/** Interactive transaction client type. */
export type Tx = Parameters<Parameters<Client["$transaction"]>[0]>[0];
export type Db = Client | Tx;
