/**
 * Cloud copy on Supabase: Auth (Google or email + password) and two tables, `hf_user_docs` (one row per
 * account: the same gzip + base64 document that sits in localStorage, plus the goal planner) and
 * `hf_leaderboard`. Row Level Security lets a person read and write only their own document.
 *
 * The URL and the publishable key below are public by design (they only name the project); access
 * is guarded by the RLS policies in supabase/migrations.
 */
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Cloud, CloudBoardEntry, CloudRow, CloudUser } from "./cloud";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://hzuubakuicibbsyfuzzu.supabase.co";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_WmyixkLxQ_6UD2KxPP6uWw_Y-3HjWtO";
const PROJECT = URL_.match(/^https:\/\/([^.]+)\./)?.[1] ?? "";

const toUser = (u: User): CloudUser => {
  const m = (u.user_metadata ?? {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  return { uid: u.id, email: u.email ?? null, name: str(m.full_name) ?? str(m.name), photo: str(m.avatar_url) ?? str(m.picture) };
};

/** Maps Supabase errors onto the codes the sign-in card already has texts for. */
function wrap(err: unknown): Error & { code: string } {
  const e = err as { code?: string; status?: number; message?: string; name?: string };
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  let out = code || e.message || "unknown";
  if (code === "invalid_credentials" || msg.includes("invalid login")) out = "auth/invalid-credential";
  else if (code === "user_already_exists" || msg.includes("already registered")) out = "auth/email-already-in-use";
  else if (code === "weak_password") out = "auth/weak-password";
  else if (code === "validation_failed" || code === "email_address_invalid") out = "auth/invalid-email";
  else if (code === "email_not_confirmed") out = "auth/confirm-email";
  else if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || e.status === 429) out = "auth/too-many-requests";
  else if (code === "provider_disabled" || code === "signup_disabled" || code === "email_provider_disabled") out = "auth/operation-not-allowed";
  else if (code === "42501") out = "permission-denied";
  else if (code === "42P01" || code === "PGRST205") out = "not-found";
  else if (e.name === "AuthRetryableFetchError" || msg.includes("failed to fetch") || msg.includes("networkerror")) out = "unavailable";
  return Object.assign(new Error(out), { code: out });
}

export function supabaseCloud(): Promise<Cloud> {
  return (async () => {
    const { createClient } = await import("@supabase/supabase-js");
    const sb: SupabaseClient = createClient(URL_, KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit", storageKey: "hf.supabase.auth" },
    });
    let user: CloudUser | null = null;
    const here = () => window.location.origin + window.location.pathname;
    const ok = <T>(r: { data: T; error: unknown }): T => {
      if (r.error) throw wrap(r.error);
      return r.data;
    };

    const cloud: Cloud = {
      rulesUrl: `https://supabase.com/dashboard/project/${PROJECT}/auth/policies`,
      async authReady() {
        const { data } = await sb.auth.getSession();
        user = data.session ? toUser(data.session.user) : null;
      },
      currentUser: () => user,
      onAuth(cb) {
        let last: string | null | undefined;
        sb.auth.onAuthStateChange((event, session) => {
          user = session ? toUser(session.user) : null;
          // Token refreshes and the like repeat the same account: only real changes reach the sync code.
          const id = user?.uid ?? null;
          if (event === "PASSWORD_RECOVERY") return void setTimeout(() => cb(user, true), 0);
          if (id === last) return;
          last = id;
          // Not awaited inside the callback: Supabase holds a lock while it runs.
          setTimeout(() => cb(user), 0);
        });
      },
      async read(uid) {
        const r = await sb.from("hf_user_docs").select("data,saved_at,goal").eq("user_id", uid).maybeSingle();
        const row = ok(r) as { data: string | null; saved_at: string | null; goal: string | null } | null;
        if (!row) return null;
        const out: CloudRow = {};
        if (row.data) out.data = row.data;
        if (row.saved_at) out.savedAt = row.saved_at;
        if (row.goal) out.goal = row.goal;
        return out;
      },
      async writeData(uid, data, savedAt) {
        // Only these columns are in the payload, so the goal column of the same row is left alone.
        ok(await sb.from("hf_user_docs").upsert({ user_id: uid, data, saved_at: savedAt }, { onConflict: "user_id" }));
      },
      async writeGoal(uid, goal) {
        ok(await sb.from("hf_user_docs").upsert({ user_id: uid, goal }, { onConflict: "user_id" }));
      },
      async signInGoogle() {
        const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } });
        if (error) throw wrap(error);
      },
      async signInEmail(email, password, create) {
        if (create) {
          const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: here() } });
          if (error) throw wrap(error);
          // With "Confirm email" on, there is no session until the link in the mail is opened.
          if (!data.session) throw wrap({ code: "email_not_confirmed" });
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password });
          if (error) throw wrap(error);
        }
        await cloud.authReady();
      },
      async resetPassword(email) {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: here() });
        if (error) throw wrap(error);
      },
      async setPassword(password) {
        const { error } = await sb.auth.updateUser({ password });
        if (error) throw wrap(error);
      },
      async signOut() {
        await sb.auth.signOut();
        user = null;
      },
      async board(uid, mine) {
        if (mine) {
          ok(
            await sb.from("hf_leaderboard").upsert(
              { user_id: uid, name: mine.name, photo: mine.photo, days: mine.days, poms: mine.poms, total_sec: mine.totalSec, total_poms: mine.totalPoms },
              { onConflict: "user_id" },
            ),
          );
        } else await sb.from("hf_leaderboard").delete().eq("user_id", uid);
        const rows = ok(await sb.from("hf_leaderboard").select("user_id,name,photo,days,poms,total_sec,total_poms").limit(300)) as Array<{
          user_id: string;
          name: string;
          photo: string | null;
          days: Record<string, number> | null;
          poms: Record<string, number> | null;
          total_sec: number | string;
          total_poms: number;
        }>;
        return rows.map(
          (x): CloudBoardEntry => ({
            uid: x.user_id,
            name: x.name,
            photo: x.photo,
            days: x.days ?? {},
            poms: x.poms ?? {},
            totalSec: Number(x.total_sec) || 0,
            totalPoms: Number(x.total_poms) || 0,
          }),
        );
      },
    };
    return cloud;
  })();
}
