/** @file Prisma client singleton, on the Neon adapter or plain `pg` (`DATABASE_ADAPTER=pg`). */
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

import { getDatabaseUrl } from "@/lib/database-url";

// Reused across dev hot reloads so each reload doesn't open a new connection pool.
declare global {
  var prisma: PrismaClient | undefined;
}

function createPrismaClient() {
  // May be unset during `next build`, which imports this module without querying.
  const connectionString = getDatabaseUrl();
  // Neon's serverless driver talks WebSockets to Neon only; plain Postgres (E2E tests,
  // local databases) needs the pg driver.
  const adapter =
    process.env.DATABASE_ADAPTER === "pg"
      ? new PrismaPg({ connectionString })
      : new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}

export const db = globalThis.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalThis.prisma = db;
