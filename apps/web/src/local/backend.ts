/**
 * GitHub Pages edition: the whole "server" runs in the browser.
 *
 * The same services the Next.js API uses run on PGlite (Postgres compiled to WebAssembly, in memory).
 * The data itself lives as one JSON document in localStorage: it is loaded into PGlite when the
 * page opens and written back after every change. People can also download or load that JSON file
 * from Settings.
 */
import { PGlite } from "@electric-sql/pglite";
import { clearCache } from "@/lib/cache";
import { drizzle } from "drizzle-orm/pglite";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { addDays, resolveLocale, resolveLogicalDate, type Locale } from "@habit-fire/core";
import * as db from "@habit-fire/db/browser";
import { MIGRATIONS } from "./migrations.gen";

export type Db = db.Db;

export const STORAGE_KEY = "habitfire:data";
export const DATA_FORMAT = "habit-fire-local";
export const DATA_VERSION = 1;
const LOCAL_EMAIL = "local@habitfire.app";

/** The JSON document that holds everything: one array of rows per table. */
export interface LocalData {
  format: typeof DATA_FORMAT;
  version: number;
  savedAt: string;
  /** Last migration this data was written with. */
  schema: string;
  tables: Record<string, Record<string, unknown>[]>;
}

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/** Every table in the schema, in declaration order (parents before children). */
const TABLES: string[] = (Object.values(db) as unknown[]).flatMap((v) => (is(v, PgTable) ? [getTableName(v)] : []));

interface Backend {
  pg: PGlite;
  db: Db;
  user: db.PublicUser;
}

let ready: Promise<Backend> | null = null;

export function backend(): Promise<Backend> {
  ready ??= boot().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

async function boot(): Promise<Backend> {
  const [wasmModule, fsBundle] = await Promise.all([
    WebAssembly.compileStreaming(fetch(`${BASE}/pglite/pglite.wasm`)),
    fetch(`${BASE}/pglite/pglite.data`).then((r) => r.blob()),
  ]);
  const pg = await PGlite.create({ wasmModule, fsBundle });
  for (const m of MIGRATIONS) for (const s of m.statements) await pg.exec(s);
  const saved = readSaved();
  if (saved) await restore(pg, saved);
  const d = drizzle(pg, { schema: db }) as unknown as Db;
  const user = await ensureUser(d);
  if (!saved) await save(pg);
  return { pg, db: d, user };
}

function readSaved(): LocalData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as LocalData;
    return data?.format === DATA_FORMAT && data.tables ? data : null;
  } catch {
    return null;
  }
}

/** Loads a JSON document into an empty, migrated database. Columns missing from older files get their defaults. */
async function restore(pg: PGlite, data: LocalData) {
  await pg.transaction(async (tx) => {
    // Rows arrive table by table, so foreign keys are checked only once everything is in.
    await tx.exec("SET LOCAL session_replication_role = replica");
    for (const table of TABLES) {
      const rows = data.tables[table];
      if (!rows?.length) continue;
      const { rows: cols } = await tx.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
        [table],
      );
      const known = new Set(cols.map((c) => c.column_name));
      const present = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => known.has(c));
      if (!present.length) continue;
      const list = present.map((c) => `"${c}"`).join(", ");
      await tx.query(`INSERT INTO "${table}" (${list}) SELECT ${list} FROM json_populate_recordset(NULL::"${table}", $1::json)`, [
        JSON.stringify(rows),
      ]);
    }
    // A file saved before newer migrations: replay their data steps (UPDATE statements) on its rows,
    // e.g. 0014 moving pomodoro habits' progress into its own column. Each is written to run once.
    const at = MIGRATIONS.findIndex((m) => m.tag === data.schema);
    if (at >= 0) {
      for (const m of MIGRATIONS.slice(at + 1)) for (const st of m.statements) if (/^\s*(--[^\n]*\n\s*)*UPDATE\b/i.test(st)) await tx.exec(st);
    }
  });
}

/** Every table as plain JSON rows (column names as in the database). */
export async function dump(pg: PGlite): Promise<LocalData> {
  const tables: LocalData["tables"] = {};
  for (const table of TABLES) {
    const { rows } = await pg.query<{ rows: Record<string, unknown>[] }>(`SELECT coalesce(json_agg(t), '[]'::json) AS rows FROM "${table}" t`);
    const list = rows[0]?.rows ?? [];
    if (list.length && table !== "sessions") tables[table] = list;
  }
  return {
    format: DATA_FORMAT,
    version: DATA_VERSION,
    savedAt: new Date().toISOString(),
    schema: MIGRATIONS[MIGRATIONS.length - 1]!.tag,
    tables,
  };
}

let saving: Promise<void> = Promise.resolve();

/** Writes the database back to localStorage (queued so saves never overlap). */
export function save(pg: PGlite): Promise<void> {
  saving = saving.then(async () => {
    const data = await dump(pg);
    const raw = JSON.stringify(data);
    try {
      localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // Out of room: the data matters more than the copies kept for fast page loads, so drop those and retry.
      clearCache();
      try {
        localStorage.setItem(STORAGE_KEY, raw);
      } catch (err) {
        console.error("Habit Fire: could not save to localStorage", err);
        throw err;
      }
    }
    window.dispatchEvent(new Event("hf:saved"));
  });
  return saving;
}

function browserLocale(): Locale {
  const cookie = document.cookie.match(/(?:^|;\s*)hf_locale=([^;]+)/)?.[1];
  return resolveLocale(cookie, navigator.languages?.join(",") || navigator.language);
}

/** One person per browser: the first visit creates their account (same rows as sign-up does). */
async function ensureUser(d: Db): Promise<db.PublicUser> {
  const existing = await d.query.users.findFirst();
  if (existing) return db.toPublicUser(existing);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const timezone = tz && db.isValidTimeZone(tz) ? tz : "UTC";
  const locale = browserLocale();
  const u = await d.transaction(async (tx) => {
    const [u] = await tx
      .insert(db.users)
      .values({ email: LOCAL_EMAIL, passwordHash: "local", displayName: locale === "vi" ? "Bạn" : "You", timezone, locale })
      .returning();
    const today = resolveLogicalDate(new Date(), timezone, u!.dayResetHour);
    await tx.insert(db.playerProfiles).values({ userId: u!.id, lastSettledDate: addDays(today, -1) });
    await tx.insert(db.inventoryItems).values({ userId: u!.id, itemKey: "plain", category: "pattern" });
    return u!;
  });
  return db.toPublicUser(u);
}

/** Re-reads the user row (after settings change name, language, timer lengths...). */
export async function refreshUser(b: Backend) {
  const row = await b.db.query.users.findFirst();
  if (row) b.user = db.toPublicUser(row);
  return b.user;
}

const stable = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as object).sort(([p], [q]) => (p < q ? -1 : 1))) : x));

/**
 * Brings the open database to a synced document without restarting it: per table, rows that are gone are
 * deleted and rows that are new or different are written (matched by primary key); rows that are the same are
 * not touched. Returns the tables that changed, or null when the document needs a restart (another schema).
 * The caller writes the document to localStorage itself, so no extra "saved" round trip starts.
 */
export async function applyDocument(doc: LocalData): Promise<string[] | null> {
  const b = await backend();
  await saving;
  const changed = await applyDocumentTo(b.pg, doc);
  // The response cache stays: pages re-read next, and the cache hands back the old objects for rows that did not change.
  if (changed?.length) await refreshUser(b);
  return changed;
}

/** The database part of applyDocument (separate so it can be tested on a bare PGlite). */
export async function applyDocumentTo(pg: PGlite, doc: LocalData): Promise<string[] | null> {
  if (doc.format !== DATA_FORMAT || !doc.tables || doc.schema !== MIGRATIONS[MIGRATIONS.length - 1]!.tag) return null;
  const cur = await dump(pg);
  const changed: string[] = [];
  await pg.transaction(async (tx) => {
    await tx.exec("SET LOCAL session_replication_role = replica");
    for (const table of TABLES) {
      if (table === "sessions") continue;
      const before = cur.tables[table] ?? [];
      const after = doc.tables[table] ?? [];
      if (stable(before) === stable(after)) continue;
      const { rows: pk } = await tx.query<{ attname: string }>(
        "SELECT a.attname FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey) WHERE i.indrelid = $1::regclass AND i.indisprimary",
        [`"${table}"`],
      );
      const keys = pk.map((r) => r.attname);
      const { rows: cols } = await tx.query<{ column_name: string }>("SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1", [table]);
      const known = new Set(cols.map((c) => c.column_name));
      if (!keys.length) {
        await tx.exec(`DELETE FROM "${table}"`);
        before.length = 0;
      }
      const id = (r: Record<string, unknown>) => stable(keys.map((k) => r[k]));
      const old = new Map(before.map((r) => [id(r), stable(r)]));
      const next = new Map(after.map((r) => [id(r), r]));
      const gone = before.filter((r) => !next.has(id(r)));
      const write = after.filter((r) => old.get(id(r)) !== stable(r));
      if (gone.length) {
        const list = keys.map((k) => `"${k}"`).join(", ");
        await tx.query(`DELETE FROM "${table}" WHERE (${list}) IN (SELECT ${list} FROM json_populate_recordset(NULL::"${table}", $1::json))`, [JSON.stringify(gone)]);
      }
      if (write.length) {
        const present = [...new Set(write.flatMap((r) => Object.keys(r)))].filter((c) => known.has(c));
        const list = present.map((c) => `"${c}"`).join(", ");
        const rest = present.filter((c) => !keys.includes(c));
        const conflict = keys.length
          ? ` ON CONFLICT (${keys.map((k) => `"${k}"`).join(", ")}) ` + (rest.length ? `DO UPDATE SET ${rest.map((c) => `"${c}" = EXCLUDED."${c}"`).join(", ")}` : "DO NOTHING")
          : "";
        await tx.query(`INSERT INTO "${table}" (${list}) SELECT ${list} FROM json_populate_recordset(NULL::"${table}", $1::json)${conflict}`, [JSON.stringify(write)]);
      }
      changed.push(table);
    }
  });
  return changed;
}

/** The whole JSON document, for "Download data". */
export async function exportData(): Promise<LocalData> {
  const b = await backend();
  await saving;
  return dump(b.pg);
}

/** Replaces everything with a downloaded JSON document, then reloads the page. */
export function importData(text: string) {
  const data = JSON.parse(text) as LocalData;
  if (data?.format !== DATA_FORMAT || typeof data.tables !== "object") throw new Error("not a Habit Fire file");
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function clearData() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem("hf.sync.mark");
}
