"use client";
import { PageLoadState } from "@/components/ui/PageLoadState";
import {
  LocaleText,
  useLocale,
  LanguageSwitcher,
} from "@/components/i18n/LocaleProvider";
import { useEffect, useState, type FormEvent } from "react";
import { LogOut } from "lucide-react";
import { AppShell, ShellAction } from "@/components/AppShell";
import {
  WheelPicker,
  numberOptions,
  numberRange,
} from "@/components/ui/WheelPicker";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";

const DAY_HOURS = numberOptions(
  numberRange(0, 23),
  (h) => `${String(h).padStart(2, "0")}:00`,
);

/** Settings live on their own page, reached from the gear on Profile. */
export default function SettingsPage() {
  const [loadError, setLoadError] = useState("");
  const [data, setData] = useState<ProfileData | null>(null);
  const toast = useToast();
  useEffect(() => {
    api<ProfileData>("/api/profile")
      .then(setData)
      .catch((e: Error) => {
        setLoadError(e.message);
        toast("error", e.message);
      });
  }, [toast]);
  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/login";
  }
  return (
    <AppShell
      actions={
        <ShellAction label="Sign out" onClick={logout}>
          <LogOut />
          <span className="hidden sm:inline">
            <LocaleText text="Sign out" />
          </span>
        </ShellAction>
      }
    >
      {data ? (
        <Settings data={data} onSaved={(user) => setData({ ...data, user })} />
      ) : (
        <PageLoadState error={loadError} />
      )}
    </AppShell>
  );
}
function Settings({
  data,
  onSaved,
}: {
  data: ProfileData;
  onSaved: (u: ProfileData["user"]) => void;
}) {
  const { t: tx, localeTag } = useLocale();
  const [displayName, setDisplayName] = useState(data.user.displayName);
  const [timezone, setTimezone] = useState(data.user.timezone);
  const [dayResetHour, setDayResetHour] = useState(data.user.dayResetHour);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const res = await api<{
        user: ProfileData["user"];
      }>("/api/settings", {
        method: "PATCH",
        body: { displayName, timezone, dayResetHour },
      });
      onSaved(res.user);
      toast("info", "Settings saved");
    } catch (err) {
      toast("error", (err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-3">
      <div className="sm:col-span-3">
        <LanguageSwitcher />
      </div>
      <h2 className="eyebrow sm:col-span-3">
        <LocaleText text={"Settings"} />
      </h2>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        <LocaleText text={"Name"} />
        <input
          className="input"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          maxLength={60}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        <LocaleText text={"Timezone"} />
        <input
          className="input"
          value={timezone}
          onChange={(e) => setTimezone(e.target.value)}
          placeholder={tx("Asia/Saigon")}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        <LocaleText text={"New day starts at"} />
        <WheelPicker
          rows={3}
          ariaLabel={tx("New day starts at")}
          value={dayResetHour}
          options={DAY_HOURS}
          onChange={setDayResetHour}
        />
      </label>
      <button
        disabled={saving}
        className="btn btn-primary self-start sm:col-span-3 sm:justify-self-start"
      >
        <LocaleText text={saving ? "Saving…" : "Save settings"} />
      </button>
    </form>
  );
}
