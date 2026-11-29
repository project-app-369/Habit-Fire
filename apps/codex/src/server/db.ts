import "server-only";
import { createDbClient, type Db } from "@habit-fire/db";

const globalForDb = globalThis as unknown as { __habitFireDb?: Db };

/** One pooled client per server process (survives Next.js hot reloads in dev). */
export function getDb(): Db {
  if (!globalForDb.__habitFireDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    globalForDb.__habitFireDb = createDbClient(url);
  }
  return globalForDb.__habitFireDb;
}
