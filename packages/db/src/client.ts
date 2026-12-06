import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

export function createDbClient(connectionString: string, options: { max?: number } = {}) {
  const client = postgres(connectionString, { max: options.max ?? 10, connect_timeout: 5, onnotice: () => {} });
  const db = drizzle(client, { schema });
  return Object.assign(db, { $close: () => client.end() });
}

export type Db = ReturnType<typeof createDbClient>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** Anything that can run queries: the root client or an open transaction. */
export type Executor = Db | Tx;
