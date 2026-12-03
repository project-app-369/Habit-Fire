/**
 * Optional cloud copy of the local JSON document (GitHub Pages build only).
 *
 * Sign-in is Firebase Auth (Google or email + password); the data goes to one Firestore document,
 * `users/{uid}`, as gzip + base64 of the same JSON that sits in localStorage. The browser stays the
 * source of truth: it keeps working offline and pushes a few seconds after each change.
 *
 * The web config below is public by design (it only names the project); access is guarded by the
 * Firestore rules, which let a person read and write only their own document.
 * The Firebase SDK is loaded on demand, and only once someone has signed in on this device.
 */
import { STORAGE_KEY } from "./backend";
import { api } from "@/lib/api";
import { setAccountUser, type AccountUser } from "@/lib/i18n";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? "AIzaSyC6hUhhCqbrcaNzWV848GfVkHg5Lh11FBQ",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "habit-fire-1.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "habit-fire-1",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "habit-fire-1.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "240149162240",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? "1:240149162240:web:5637e0f3c8ee3707486be5",
};

/** Firebase console page where the Firestore rules are edited and published. */
export const rulesConsoleUrl = `https://console.firebase.google.com/project/${config.projectId}/firestore/rules`;

const ON_KEY = "hf.sync.on"; // set once someone signed in here: the SDK loads at start-up only then
const MARK_KEY = "hf.sync.mark"; // savedAt of the document both sides last agreed on
const IDENTITY_KEY = "hf.sync.identity"; // uid whose name and picture were copied into the profile
const PUSH_DELAY = 4000;
/** Checks the cloud again when the app comes back to the front, at most this often. */
const RECHECK_MS = 20_000;
/** …and every few minutes while it stays open. */
const POLL_MS = 5 * 60_000;

export type SyncPhase = "off" | "starting" | "signedOut" | "idle" | "syncing" | "conflict" | "error";

export interface SyncState {
  phase: SyncPhase;
  email: string | null;
  /** The account's own name and picture (Google; email accounts have a name only if set). */
  name: string | null;
  photo: string | null;
  lastSync: string | null;
  error: string | null;
  /** Both sides changed since the last sync: timestamps of each, for the choice screen. */
  conflict: { local: string; cloud: string } | null;
}

let state: SyncState = { phase: "off", email: null, name: null, photo: null, lastSync: null, error: null, conflict: null };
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

type Sdk = {
  auth: import("firebase/auth").Auth;
  fs: import("firebase/firestore").Firestore;
  A: typeof import("firebase/auth");
  F: typeof import("firebase/firestore");
};
let sdk: Promise<Sdk> | null = null;
function load(): Promise<Sdk> {
  sdk ??= (async () => {
    const [{ initializeApp, getApps }, A, F] = await Promise.all([import("firebase/app"), import("firebase/auth"), import("firebase/firestore")]);
    const app = getApps()[0] ?? initializeApp(config);
    return { auth: A.getAuth(app), fs: F.getFirestore(app), A, F };
  })();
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

async function readRemote(s: Sdk, uid: string): Promise<Remote | null> {
  const snap = await s.F.getDoc(s.F.doc(s.fs, "users", uid));
  if (!snap.exists()) return null;
  const d = snap.data() as Partial<Remote>;
  return typeof d.data === "string" && typeof d.savedAt === "string" ? { data: d.data, savedAt: d.savedAt } : null;
}

async function push(s: Sdk, uid: string) {
  const raw = safeGet(STORAGE_KEY);
  const at = localSavedAt();
  if (!raw || !at) return;
  const data = await pack(raw);
  if (data.length > 900_000) throw new Error("TOO_BIG");
  await s.F.setDoc(s.F.doc(s.fs, "users", uid), { data, savedAt: at, updatedAt: s.F.serverTimestamp() });
  safeSet(MARK_KEY, at);
  set({ phase: "idle", lastSync: new Date().toISOString(), error: null, conflict: null });
}

/** Replaces the local document with the cloud one and reloads, so the database restarts from it. */
async function pull(remote: Remote) {
  const text = await unpack(remote.data);
  safeSet(STORAGE_KEY, text);
  safeSet(MARK_KEY, remote.savedAt);
  window.location.reload();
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
  const u = s.auth.currentUser;
  if (!u || (!force && safeGet(IDENTITY_KEY) === u.uid)) return;
  const name = (u.displayName || u.email?.split("@")[0] || "").trim().slice(0, 60);
  const body: Record<string, unknown> = {};
  if (name) body.displayName = name;
  if (u.photoURL?.startsWith("https://")) body.avatarUrl = u.photoURL;
  if (Object.keys(body).length) {
    const res = await api<{ user: AccountUser }>("/api/settings", { method: "PATCH", body });
    setAccountUser(res.user);
  }
  safeSet(IDENTITY_KEY, u.uid);
}

let lastCheck = 0;

/** Compares both sides and does the obvious thing; asks only when both have changed. */
async function reconcile(s: Sdk, uid: string) {
  lastCheck = Date.now();
  set({ phase: "syncing", error: null });
  try {
    const remote = await readRemote(s, uid);
    const local = localSavedAt();
    const mark = safeGet(MARK_KEY);
    if (!remote) return void (await push(s, uid));
    if (!local) return void (await pull(remote));
    if (remote.savedAt === local) {
      safeSet(MARK_KEY, local);
      return void set({ phase: "idle", lastSync: new Date().toISOString(), conflict: null });
    }
    const localChanged = mark !== local;
    const remoteChanged = mark !== remote.savedAt;
    if (localChanged && !remoteChanged) return void (await push(s, uid));
    if (remoteChanged && !localChanged) return void (await pull(remote));
    set({ phase: "conflict", conflict: { local, cloud: remote.savedAt } });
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
  void boot();
}

async function boot() {
  set({ phase: "starting" });
  try {
    const s = await load();
    await s.auth.authStateReady();
    s.A.onAuthStateChanged(s.auth, (user) => {
      if (!user) return set({ phase: "signedOut", email: null, name: null, photo: null });
      set({ email: user.email, name: user.displayName, photo: user.photoURL });
      void reconcile(s, user.uid).then(() => {
        // A pull reloads the page; the name and picture are copied after that, on the next start.
        if (state.phase === "idle") void applyAccountIdentity().catch(() => {});
      });
    });
    // Automatic both ways: back in front (another device may have changed something) and every few minutes.
    const recheck = () => {
      const u = s.auth.currentUser;
      if (!u || document.visibilityState !== "visible" || Date.now() - lastCheck < RECHECK_MS) return;
      if (state.phase === "idle" || state.phase === "error") void reconcile(s, u.uid);
    };
    document.addEventListener("visibilitychange", recheck);
    setInterval(recheck, POLL_MS);
    window.addEventListener("hf:saved", () => {
      if (!s.auth.currentUser || state.phase === "conflict") return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        const u = s.auth.currentUser;
        if (!u || state.phase === "conflict") return;
        set({ phase: "syncing" });
        push(s, u.uid).catch(fail);
      }, PUSH_DELAY);
    });
    window.addEventListener("online", () => {
      const u = s.auth.currentUser;
      if (u && state.phase === "error") void reconcile(s, u.uid);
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
  await s.A.signInWithPopup(s.auth, new s.A.GoogleAuthProvider());
  await entered();
}

export async function signInEmail(email: string, password: string, create: boolean) {
  const s = await load();
  if (create) await s.A.createUserWithEmailAndPassword(s.auth, email, password);
  else await s.A.signInWithEmailAndPassword(s.auth, email, password);
  await entered();
}

export async function resetPassword(email: string) {
  const s = await load();
  await s.A.sendPasswordResetEmail(s.auth, email);
}

export async function signOutSync() {
  const s = await load();
  clearTimeout(timer);
  await s.A.signOut(s.auth);
  safeSet(ON_KEY, null);
  safeSet(MARK_KEY, null);
  safeSet(IDENTITY_KEY, null);
  set({ phase: "off", email: null, name: null, photo: null, lastSync: null, error: null, conflict: null });
}

/** Settles a conflict: keep this device's data (push) or take the cloud's (pull + reload). */
export async function resolveConflict(keep: "local" | "cloud") {
  const s = await load();
  const u = s.auth.currentUser;
  if (!u) return;
  set({ phase: "syncing", conflict: null });
  try {
    if (keep === "local") await push(s, u.uid);
    else {
      const remote = await readRemote(s, u.uid);
      if (remote) await pull(remote);
    }
  } catch (err) {
    fail(err);
  }
}

// ------------------------------------------------------------------ leaderboard

/** One person's row in the online leaderboard (`leaderboard/{uid}`): focus seconds and pomodoros per day for the last 30 days, plus all-time totals. */
export interface CloudBoardEntry {
  uid: string;
  name: string;
  photo: string | null;
  days: Record<string, number>;
  poms: Record<string, number>;
  totalSec: number;
  totalPoms: number;
}

/**
 * The online leaderboard (Pages build): writes this account's row when `mine` is given, removes it
 * when `mine` is null (left the board), then reads everyone's. Null when nobody is signed in here.
 * Other people's rows are readable by any signed-in account; each can only write its own (firestore.rules).
 */
export async function cloudLeaderboard(mine: Omit<CloudBoardEntry, "uid"> | null): Promise<{ uid: string; entries: CloudBoardEntry[] } | null> {
  if (safeGet(ON_KEY) !== "1") return null;
  const s = await load();
  await s.auth.authStateReady();
  const u = s.auth.currentUser;
  if (!u) return null;
  const ref = s.F.doc(s.fs, "leaderboard", u.uid);
  if (mine) await s.F.setDoc(ref, { ...mine, updatedAt: s.F.serverTimestamp() });
  else await s.F.deleteDoc(ref).catch(() => {});
  const snap = await s.F.getDocs(s.F.query(s.F.collection(s.fs, "leaderboard"), s.F.limit(300)));
  const entries: CloudBoardEntry[] = [];
  snap.forEach((d) => {
    const x = d.data() as Partial<CloudBoardEntry>;
    if (typeof x.name !== "string") return;
    entries.push({
      uid: d.id,
      name: x.name,
      photo: typeof x.photo === "string" ? x.photo : null,
      days: x.days && typeof x.days === "object" ? x.days : {},
      poms: x.poms && typeof x.poms === "object" ? x.poms : {},
      totalSec: Number(x.totalSec) || 0,
      totalPoms: Number(x.totalPoms) || 0,
    });
  });
  return { uid: u.uid, entries };
}
