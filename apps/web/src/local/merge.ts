/**
 * Merges two copies of the local JSON document (this device and the cloud) row by row, so that a
 * sync where both sides changed never has to ask which copy to throw away.
 *
 * Rules, per table:
 *  - rows are matched by their key (`id`, or the table's composite key);
 *  - a row that exists on one side only is kept (so a habit, task or tick made on either device survives);
 *  - a row on both sides: the one with the newer `updated_at` wins; without it, the newer document wins;
 *  - the single account row and the player profile follow the same rule, and the cloud copy's account id
 *    is rewritten to this device's so every foreign key still points at an existing row.
 *  - un-ticking deletes a completion_logs row (migration 0018 leaves a tombstone), so a tick undone on one device
 *    stays undone after a merge; a tick made again later is a new row, newer than the tombstone, and survives.
 *  - tasks, habits and projects carry an `updated_at` (trigger, migration 0016) and leave a row in
 *    `row_tombstones` when deleted: a delete removes the row on the other device too, unless that
 *    row was changed after the delete. Tombstones are forgotten after 180 days.
 * Rows are merged whole, so two different fields of one task edited on two devices keep the newer edit only.
 * Other tables without a stamp still keep a row that was deleted on one side only.
 */
import type { LocalData } from "./backend";

type Row = Record<string, unknown>;

/** Composite keys for tables that have no `id`; the rest use `id`. */
const KEYS: Record<string, string[]> = {
  player_profiles: ["user_id"],
  habit_day_progress: ["habit_id", "logical_date"],
  daily_records: ["user_id", "logical_date"],
  badges: ["user_id", "key"],
  trait_progress: ["user_id", "trait"],
  mood_checkins: ["user_id", "logical_date"],
  row_tombstones: ["table_name", "row_id"],
};
const TOMBSTONES = "row_tombstones";
const TOMBSTONE_KEEP_MS = 180 * 24 * 3600 * 1000;
/** Extra unique indexes: two rows with the same natural key must not both survive. */
const NATURAL: Record<string, string[]> = {
  completion_logs: ["entity_type", "entity_id", "logical_date"],
  inventory_items: ["user_id", "item_key"],
};
/** One row per document, whatever its id. */
const SINGLE = new Set(["users"]);

const keyOf = (r: Row, cols: string[]) => cols.map((c) => String(r[c] ?? "")).join("\u0001");
const stamp = (v: unknown) => (typeof v === "string" ? Date.parse(v) || 0 : 0);
/** When a row last changed: its `updated_at`, or for a tombstone its `deleted_at`. */
const changedAt = (r: Row) => stamp(r.updated_at ?? r.deleted_at);

function userIdOf(d: LocalData): string | null {
  const u = d.tables.users?.[0];
  return typeof u?.id === "string" ? u.id : null;
}

/** Which of two rows with the same key to keep. */
function pick(a: Row, b: Row, aNewer: boolean): Row {
  const ta = changedAt(a);
  const tb = changedAt(b);
  if (ta !== tb) return ta > tb ? a : b;
  return aNewer ? a : b;
}

export function mergeDocs(local: LocalData, remote: LocalData): LocalData {
  const localNewer = stamp(local.savedAt) >= stamp(remote.savedAt);
  // The cloud copy was written by another browser, whose account row has another id: point it at ours.
  const mine = userIdOf(local);
  const theirs = userIdOf(remote);
  const theirTables: LocalData["tables"] =
    mine && theirs && mine !== theirs ? (JSON.parse(JSON.stringify(remote.tables).split(theirs).join(mine)) as LocalData["tables"]) : remote.tables;

  const out: LocalData["tables"] = {};
  for (const table of new Set([...Object.keys(local.tables), ...Object.keys(theirTables)])) {
    const a = local.tables[table] ?? [];
    const b = theirTables[table] ?? [];
    if (SINGLE.has(table)) {
      const one = a[0] && b[0] ? pick(a[0], b[0], localNewer) : (a[0] ?? b[0]);
      if (one) out[table] = [mine && table === "users" ? { ...one, id: mine } : one];
      continue;
    }
    const cols = KEYS[table] ?? ["id"];
    const natural = NATURAL[table];
    const byKey = new Map<string, Row>();
    const byNatural = new Map<string, string>();
    const add = (r: Row) => {
      let k = keyOf(r, cols);
      if (cols.length === 1 && r[cols[0]!] == null) k = JSON.stringify(r);
      if (natural) {
        const n = keyOf(r, natural);
        const seen = byNatural.get(n);
        if (seen !== undefined && seen !== k) k = seen; // same tick/item under another id: treat as the same row
        else byNatural.set(n, k);
      }
      const had = byKey.get(k);
      byKey.set(k, had ? pick(had, r, localNewer) : r);
    };
    // `had` is the local row (added first), so "had is newer" means "local is newer".
    for (const r of a) add(r);
    for (const r of b) add(r);
    if (byKey.size) out[table] = [...byKey.values()];
  }
  applyTombstones(out);
  return { ...local, savedAt: new Date().toISOString(), tables: out };
}

/** Drops rows deleted on either device (unless changed after the delete) and forgets old tombstones. */
function applyTombstones(tables: LocalData["tables"]) {
  const stones = tables[TOMBSTONES];
  if (!stones) return;
  const now = Date.now();
  const alive = stones.filter((t) => now - stamp(t.deleted_at) < TOMBSTONE_KEEP_MS);
  for (const t of alive) {
    const rows = tables[String(t.table_name)];
    if (!rows) continue;
    const gone = stamp(t.deleted_at);
    const kept = rows.filter((r) => String(r.id) !== String(t.row_id) || stamp(r.updated_at ?? r.created_at) > gone);
    if (kept.length) tables[String(t.table_name)] = kept;
    else delete tables[String(t.table_name)];
  }
  if (alive.length) tables[TOMBSTONES] = alive;
  else delete tables[TOMBSTONES];
}
