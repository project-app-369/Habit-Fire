/**
 * Optional cloud copy of the local JSON document (static builds only: GitHub Pages and the mobile install).
 *
 * Sign-in and storage go through a `Cloud` backend (cloud.ts): Firebase by default (Auth + one Firestore document
 * `users/{uid}`), Supabase when the build sets NEXT_PUBLIC_CLOUD=supabase (one hf_user_docs row). Either way the data is
 * the gzip + base64 of the same JSON that sits in localStorage. The browser stays the source of truth: it
 * keeps working offline and pushes a few seconds after each change.
 * When both sides changed, the two copies are merged row by row (merge.ts) with no question asked.
 * Whenever data from another device replaces or joins this device's copy, the previous local copy is
 * kept (UNDO_KEY) so "Undo last sync" can bring it back.
 * The backend SDK is loaded on demand, and only once someone has signed in on this device.
 */
import { DATA_FORMAT, STORAGE_KEY, applyDocument, type LocalData } from "./backend";
import { loadCloud, type Cloud, type CloudBoardEntry, type CloudRow } from "./cloud";
import { mergeDocs } from "./merge";
import { PLANNER_KEY, mergePlanner, readPlanner, replacePlanner, type PlannerData } from "@/lib/goalStore";
import { api } from "@/lib/api";
import { notifyDataChanged } from "@/lib/dataEvents";
import { setAccountUser, type AccountUser } from "@/lib/i18n";

export type { CloudBoardEntry };

const ON_KEY = "hf.sync.on"; // set once someone signed in here: the SDK loads at start-up only then
const MARK_KEY = "hf.sync.mark"; // savedAt of the document both sides last agreed on
const IDENTITY_KEY = "hf.sync.identity"; // uid whose name and picture were copied into the profile
const UNDO_KEY = "hf.sync.undo"; // {at, kind, local}: this device's copy (gzip + base64) from before the last pull / merge / undo
const PUSH_DELAY = 4000;
/** Checks the cloud again when the app comes back to the front, at most this often. */
const RECHECK_MS = 20_000;
/** …and every few minutes while it stays open. */
const POLL_MS = 5 * 60_000;

export type SyncPhase = "off" | "starting" | "signedOut" | "idle" | "syncing" | "error";

/** What the last automatic sync did to this device's copy, and the fact that it can be undone. */
export type SyncKind = "pull" | "merge" | "undo";
export interface SyncUndo {
  kind: SyncKind;
  at: string;
}

export interface SyncState {
  phase: SyncPhase;
  email: string | null;
  /** The account's own name and picture (Google; email accounts have a name only if set). */
  name: string | null;
  photo: string | null;
  lastSync: string | null;
  error: string | null;
  /** The last pull / merge / undo, while its snapshot is still kept. */
  undo: SyncUndo | null;
  /** Where the backend's access rules are managed, for the "access blocked" hint. */
  rulesUrl: string | null;
  /** Arrived from a password-reset link: the card asks for a new password. */
  recovery: boolean;
}

let state: SyncState = { phase: "off", email: null, name: null, photo: null, lastSync: null, error: null, undo: null, rulesUrl: null, recovery: false };
const listeners = new Set<() => void>();
function set(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
export const getSyncState = () => state;
export function subscribeSync(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

let sdk: Promise<Cloud> | null = null;
function load(): Promise<Cloud> {
  sdk ??= loadCloud().then((c) => {
    set({ rulesUrl: c.rulesUrl });
    return c;
  });
  sdk.catch(() => (sdk = null));
  return sdk;
}

const safeGet = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* private mode: sync still works for this visit */
  }
};

/** The stored document's savedAt, or null when this browser has no data yet. */
function localSavedAt(): string | null {
  const raw = safeGet(STORAGE_KEY);
  if (!raw) return null;
  try {
    return (JSON.parse(raw) as { savedAt?: string }).savedAt ?? null;
  } catch {
    return null;
  }
}

async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
async function unpack(b64: string): Promise<string> {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).text();
}

interface Remote {
  data: string;
  savedAt: string;
}

async function readRemote(s: Cloud, uid: string): Promise<{ remote: Remote | null; goal?: string }> {
  const row: CloudRow | null = await s.read(uid);
  if (!row) return { remote: null };
  return { remote: row.data && row.savedAt ? { data: row.data, savedAt: row.savedAt } : null, goal: row.goal };
}

const parsePlanner = (text?: string | null): PlannerData | null => {
  try {
    const d = text ? (JSON.parse(text) as PlannerData) : null;
    return d && d.v === 1 && Array.isArray(d.goals) ? d : null;
  } catch {
    return null;
  }
};

/**
 * Goal planner: stored next to the main document as its own field (merge write, so neither side
 * overwrites the other). Two-way and silent: merged by id, and the merged copy goes both ways.
 */
async function syncGoal(s: Cloud, uid: string, remoteText?: string) {
  const mine = safeGet(PLANNER_KEY) ? readPlanner() : null;
  const theirs = parsePlanner(remoteText);
  const next = mine && theirs ? mergePlanner(mine, theirs) : (theirs ?? mine);
  if (!next) return;
  const text = JSON.stringify(next);
  if (text.length > 400_000) throw new Error("TOO_BIG");
  if (!mine || text !== JSON.stringify(mine)) replacePlanner(next);
  if (text !== remoteText) await s.writeGoal(uid, text);
}

async function push(s: Cloud, uid: string) {
  const raw = safeGet(STORAGE_KEY);
  const at = localSavedAt();
  if (!raw || !at) return;
  const data = await pack(raw);
  if (data.length > 900_000) throw new Error("TOO_BIG");
  // The goal planner is stored next to the document, in its own field, and is left alone here.
  await s.writeData(uid, data, at);
  safeSet(MARK_KEY, at);
  set({ phase: "idle", lastSync: new Date().toISOString(), error: null });
}

/** Keeps this device's current copy so the sync that is about to change it can be undone. */
async function snapshot(kind: SyncKind) {
  const raw = safeGet(STORAGE_KEY);
  if (!raw) return;
  const at = new Date().toISOString();
  try {
    localStorage.setItem(UNDO_KEY, JSON.stringify({ at, kind, local: await pack(raw) }));
    set({ undo: { kind, at } });
  } catch {
    /* no room for a snapshot: the sync itself still goes ahead */
  }
}
function readUndo(): { at: string; kind: SyncKind; local: string } | null {
  try {
    const x = JSON.parse(safeGet(UNDO_KEY) ?? "null") as { at?: string; kind?: SyncKind; local?: string } | null;
    return x && typeof x.at === "string" && typeof x.local === "string" && x.kind ? { at: x.at, kind: x.kind, local: x.local } : null;
  } catch {
    return null;
  }
}

/**
 * Puts a synced document into the running app: the open database is updated row by row (only what
 * differs), the pages are told which tables changed and re-read them in place. Only a document from
 * another schema version needs a restart, so that one still reloads the page.
 */
async function adopt(doc: LocalData | string, savedAt: string, then?: () => Promise<void>) {
  const text = typeof doc === "string" ? doc : JSON.stringify(doc);
  const changed = await applyDocument(JSON.parse(text) as LocalData);
  safeSet(STORAGE_KEY, text);
  safeSet(MARK_KEY, savedAt);
  await then?.();
  if (changed === null) return void window.location.reload();
  set({ phase: "idle", lastSync: new Date().toISOString(), error: null });
  if (changed.length) notifyDataChanged(changed);
}

/** Replaces the local document with the cloud one (in place, no reload). */
async function pull(remote: Remote) {
  await snapshot("pull");
  await adopt(await unpack(remote.data), remote.savedAt);
}

/** Both sides changed: join the two copies, write the result here and in the cloud. */
async function merge(s: Cloud, uid: string, remote: Remote) {
  const raw = safeGet(STORAGE_KEY);
  const mineDoc = raw ? (JSON.parse(raw) as LocalData) : null;
  const theirDoc = JSON.parse(await unpack(remote.data)) as LocalData;
  if (!mineDoc || mineDoc.format !== DATA_FORMAT || theirDoc.format !== DATA_FORMAT) return void (await pull(remote));
  await snapshot("merge");
  // A copy written by an older or newer app version is taken whole (the newer one wins); the rest is joined row by row.
  const doc =
    mineDoc.schema === theirDoc.schema
      ? mergeDocs(mineDoc, theirDoc)
      : Date.parse(theirDoc.savedAt) > Date.parse(mineDoc.savedAt)
        ? theirDoc
        : mineDoc;
  await adopt(doc, doc.savedAt, () => push(s, uid));
}

function fail(err: unknown) {
  const code = (err as { code?: string; message?: string }).code ?? (err as Error).message ?? String(err);
  set({ phase: "error", error: code });
}

/**
 * Copies the account's name and picture into the profile, once per account on this device (after
 * that the profile's own edits win; "use the account's" on Profile copies them again).
 */
export async function applyAccountIdentity(force = false) {
  const s = await load();
  const u = s.currentUser();
  if (!u || (!force && safeGet(IDENTITY_KEY) === u.uid)) return;
  const name = (u.name || u.email?.split("@")[0] || "").trim().slice(0, 60);
  const body: Record<string, unknown> = {};
  if (name) body.displayName = name;
  if (u.photo?.startsWith("https://")) body.avatarUrl = u.photo;
  if (Object.keys(body).length) {
    const res = await api<{ user: AccountUser }>("/api/settings", { method: "PATCH", body });
    setAccountUser(res.user);
  }
  safeSet(IDENTITY_KEY, u.uid);
}

let lastCheck = 0;

/** Pull to refresh: compare both sides right now (no-op when this device is not signed in to cloud sync). */
export async function syncNow() {
  if (safeGet(ON_KEY) !== "1") return;
  const s = await load();
  await s.authReady();
  const u = s.currentUser();
  if (u) await reconcile(s, u.uid);
}

/** Compares both sides and does the obvious thing; when both have changed it merges them. */
async function reconcile(s: Cloud, uid: string) {
  lastCheck = Date.now();
  set({ phase: "syncing", error: null });
  try {
    const { remote, goal } = await readRemote(s, uid);
    await syncGoal(s, uid, goal);
    const local = localSavedAt();
    const mark = safeGet(MARK_KEY);
    if (!remote) return void (await push(s, uid));
    if (!local) return void (await pull(remote));
    if (remote.savedAt === local) {
      safeSet(MARK_KEY, local);
      return void set({ phase: "idle", lastSync: new Date().toISOString() });
    }
    const localChanged = mark !== local;
    const remoteChanged = mark !== remote.savedAt;
    if (localChanged && !remoteChanged) return void (await push(s, uid));
    if (remoteChanged && !localChanged) return void (await pull(remote));
    await merge(s, uid, remote);
  } catch (err) {
    fail(err);
  }
}

let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Called by the app shell on every page: does nothing unless this device has signed in before. */
export function startSync() {
  if (started || safeGet(ON_KEY) !== "1") return;
  started = true;
  const u = readUndo();
  if (u) set({ undo: { kind: u.kind, at: u.at } });
  void boot();
}

async function boot() {
  set({ phase: "starting" });
  try {
    const s = await load();
    await s.authReady();
    s.onAuth((user, recovery) => {
      if (recovery) set({ recovery: true });
      if (!user) return set({ phase: "signedOut", email: null, name: null, photo: null });
      set({ email: user.email, name: user.name, photo: user.photo });
      void reconcile(s, user.uid).then(() => {
        // A pull now updates the open app in place; the account name and picture are copied once it is idle.
        if (state.phase === "idle") void applyAccountIdentity().catch(() => {});
      });
    });
    // Automatic both ways: back in front (another device may have changed something) and every few minutes.
    const recheck = () => {
      const u = s.currentUser();
      if (!u || document.visibilityState !== "visible" || Date.now() - lastCheck < RECHECK_MS) return;
      if (state.phase === "idle" || state.phase === "error") void reconcile(s, u.uid);
    };
    document.addEventListener("visibilitychange", recheck);
    setInterval(recheck, POLL_MS);
    let pending = false;
    const flush = () => {
      clearTimeout(timer);
      pending = false;
      const u = s.currentUser();
      if (!u) return;
      set({ phase: "syncing" });
      push(s, u.uid).catch(fail);
    };
    window.addEventListener("hf:saved", () => {
      if (!s.currentUser()) return;
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(flush, PUSH_DELAY);
    });
    // Leaving the page or switching away: send what is waiting now instead of after the delay.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden" && pending) flush();
    });
    let goalTimer: ReturnType<typeof setTimeout> | undefined;
    window.addEventListener("hf:goal-saved", () => {
      const u = s.currentUser();
      if (!u) return;
      clearTimeout(goalTimer);
      goalTimer = setTimeout(() => {
        readRemote(s, u.uid)
          .then((r) => syncGoal(s, u.uid, r.goal))
          .catch(fail);
      }, PUSH_DELAY);
    });
    window.addEventListener("online", () => {
      const u = s.currentUser();
      if (u && (state.phase === "error" || state.phase === "idle")) void reconcile(s, u.uid);
    });
  } catch (err) {
    fail(err);
  }
}

async function entered() {
  safeSet(ON_KEY, "1");
  started = false;
  startSync();
}

export async function signInGoogle() {
  const s = await load();
  // Google may go through a redirect (Supabase): mark this device as signed in before the page leaves.
  safeSet(ON_KEY, "1");
  try {
    await s.signInGoogle();
  } catch (err) {
    safeSet(ON_KEY, null);
    throw err;
  }
  await entered();
}

export async function signInEmail(email: string, password: string, create: boolean) {
  const s = await load();
  try {
    await s.signInEmail(email, password, create);
  } catch (err) {
    // Account created but the mail's link is still to be opened: keep sync on, so the device picks the session up when the link brings it back.
    if ((err as { code?: string }).code === "auth/confirm-email") {
      safeSet(ON_KEY, "1");
      started = false;
      startSync();
    }
    throw err;
  }
  await entered();
}

export async function resetPassword(email: string) {
  const s = await load();
  await s.resetPassword(email);
}

/** After a password-reset link: sets the new password and goes on signed in. */
export async function setNewPassword(password: string) {
  const s = await load();
  await s.setPassword(password);
  set({ recovery: false });
}

export async function signOutSync() {
  const s = await load();
  clearTimeout(timer);
  await s.signOut();
  safeSet(ON_KEY, null);
  safeSet(MARK_KEY, null);
  safeSet(IDENTITY_KEY, null);
  safeSet(UNDO_KEY, null);
  set({ phase: "off", email: null, name: null, photo: null, lastSync: null, error: null, undo: null, recovery: false });
}

/**
 * Puts this device's copy from before the last pull / merge back, here and in the cloud, (in place).
 * What is replaced is snapshotted first, so a second press undoes the undo.
 */
export async function undoLastSync() {
  const snap = readUndo();
  if (!snap) return;
  const s = await load();
  const u = s.currentUser();
  if (!u) return;
  set({ phase: "syncing", error: null });
  try {
    const doc = JSON.parse(await unpack(snap.local)) as LocalData;
    await snapshot("undo");
    doc.savedAt = new Date().toISOString();
    await adopt(doc, doc.savedAt, () => push(s, u.uid));
  } catch (err) {
    fail(err);
  }
}

// ------------------------------------------------------------------ leaderboard

/**
 * The online leaderboard (static builds): writes this account's row when `mine` is given, removes it
 * when `mine` is null (left the board), then reads everyone's. Null when nobody is signed in here.
 * Other people's rows are readable by any signed-in account; each can only write its own (RLS / rules).
 */
export async function cloudLeaderboard(mine: Omit<CloudBoardEntry, "uid"> | null): Promise<{ uid: string; entries: CloudBoardEntry[] } | null> {
  if (safeGet(ON_KEY) !== "1") return null;
  const s = await load();
  await s.authReady();
  const u = s.currentUser();
  if (!u) return null;
  return { uid: u.uid, entries: await s.board(u.uid, mine) };
}
