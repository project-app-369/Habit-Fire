/**
 * What cloud sync needs from a backend. sync.ts only talks to this interface, so the same
 * merge / undo / auto-sync logic runs on Supabase (default) and on the older Firebase copy.
 */
export interface CloudUser {
  uid: string;
  email: string | null;
  name: string | null;
  photo: string | null;
}

/** The account's row: the gzip + base64 document, the savedAt it was written with, and the goal planner JSON. */
export interface CloudRow {
  data?: string;
  savedAt?: string;
  goal?: string;
}

/** One person's row in the online leaderboard: focus seconds and pomodoros per day for the last 30 days, plus all-time totals. */
export interface CloudBoardEntry {
  uid: string;
  name: string;
  photo: string | null;
  days: Record<string, number>;
  poms: Record<string, number>;
  totalSec: number;
  totalPoms: number;
}

export interface Cloud {
  /** Where the security rules / policies are managed (shown when the backend refuses access). */
  rulesUrl: string;
  /** Resolves once the stored session has been read. */
  authReady(): Promise<void>;
  currentUser(): CloudUser | null;
  /** Called now and on every sign-in / sign-out (not on silent token refreshes). Recovery = arrived from a password-reset link. */
  onAuth(cb: (user: CloudUser | null, recovery?: boolean) => void): void;
  read(uid: string): Promise<CloudRow | null>;
  writeData(uid: string, data: string, savedAt: string): Promise<void>;
  writeGoal(uid: string, goal: string): Promise<void>;
  signInGoogle(): Promise<void>;
  signInEmail(email: string, password: string, create: boolean): Promise<void>;
  resetPassword(email: string): Promise<void>;
  /** After a reset link: sets the new password. */
  setPassword(password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Writes this account's leaderboard row (`mine`), or removes it (null), then reads everyone's. */
  board(uid: string, mine: Omit<CloudBoardEntry, "uid"> | null): Promise<CloudBoardEntry[]>;
}

/** Firebase unless the build sets NEXT_PUBLIC_CLOUD=supabase. Spelled out so the unused SDK is not bundled. */
export function loadCloud(): Promise<Cloud> {
  if (process.env.NEXT_PUBLIC_CLOUD === "supabase") return import("./cloudSupabase").then((m) => m.supabaseCloud());
  return import("./cloudFirebase").then((m) => m.firebaseCloud());
}
