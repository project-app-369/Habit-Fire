"use client";

import { useEffect, useState, type FormEvent } from "react";
import { messagesFor, type Locale } from "@habit-fire/core";
import { AppShell } from "@/components/AppShell";
import { TraitColorsCard } from "@/components/settings/TraitColorsCard";
import { ArchivedHabitsCard } from "@/components/settings/ArchivedHabitsCard";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { LanguagePicker } from "@/components/LanguagePicker";
import { BREAK_OPTIONS, LONG_BREAK_OPTIONS } from "@/components/focus/FocusDock";
import { useFocus } from "@/components/focus/FocusProvider";
import { useToast } from "@/components/Toasts";
import { api, type ProfileData } from "@/lib/api";
import { usePeek } from "@/lib/usePeek";
import { setAccountUser, useI18n } from "@/lib/i18n";
import { LocalDataCard } from "@/components/LocalDataCard";
import { InstallApp } from "@/components/InstallApp";
import { LOCAL_DB } from "@/local/flags";

type User = ProfileData["user"];

const DAY_HOURS = numberOptions(numberRange(0, 23), (h) => `${String(h).padStart(2, "0")}:00`);

/** Settings live on their own page, opened from the gear in the top bar on every page. */
export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);
  const toast = useToast();
  const { m } = useI18n();

  usePeek<{ user: User }>("/api/me", (r) => setUser(r.user));
  useEffect(() => {
    api<{ user: User }>("/api/me")
      .then((r) => setUser(r.user))
      .catch((e: Error) => toast("error", e.message));
  }, [toast]);

  return (
    <AppShell>
      {user ? (
        <>
          <SettingsForm
            user={user}
            onSaved={(u) => {
              setUser(u);
              setAccountUser(u);
            }}
          />
          <TraitColorsCard colors={user.traitColors ?? {}} onSaved={(u) => setUser(u)} />
        </>
      ) : (
        <div className="skeleton h-64" />
      )}
      <ArchivedHabitsCard />
      {LOCAL_DB && <InstallApp />}
      {LOCAL_DB && <LocalDataCard />}
    </AppShell>
  );
}

function SettingsForm({ user, onSaved }: { user: User; onSaved: (u: User) => void }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [timezone, setTimezone] = useState(user.timezone);
  const [dayResetHour, setDayResetHour] = useState(user.dayResetHour);
  const toast = useToast();
  const { m } = useI18n();
  const focus = useFocus();

  async function saveLocale(locale: Locale) {
    try {
      const res = await api<{ user: User }>("/api/settings", {
        method: "PATCH",
        body: { locale },
      });
      onSaved(res.user);
      toast("info", messagesFor(locale).profile.languageSaved);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      const res = await api<{ user: User }>("/api/settings", { method: "PATCH", body: { displayName, timezone, dayResetHour } });
      onSaved(res.user);
      toast("info", m.common.settingsSaved);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-3">
      <h2 className="eyebrow sm:col-span-3">{m.settings.general}</h2>
      <div className="flex flex-col gap-1 sm:col-span-3">
        <LanguagePicker onChange={saveLocale} className="sm:max-w-sm" />
        <span className="text-[11px] text-zinc-500">{m.profile.languageHint}</span>
      </div>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.name}
        <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={60} />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.timezone}
        <input className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Asia/Saigon" />
      </label>
      <label className="flex flex-col gap-1 text-xs text-zinc-400">
        {m.profile.dayStarts}
        <WheelPicker rows={3} ariaLabel={m.profile.dayStarts} value={dayResetHour} options={DAY_HOURS} onChange={setDayResetHour} />
      </label>
      <div className="flex min-w-0 flex-col gap-1 text-xs text-zinc-400 sm:col-span-3">
        {m.profile.breakMinutes}
        <WheelPicker
          orientation="horizontal"
          ariaLabel={m.profile.breakMinutes}
          unit={m.common.min}
          className="w-full sm:max-w-sm"
          value={focus.breakMinutes}
          options={BREAK_OPTIONS}
          onChange={(v) => {
            focus.setBreakMinutes(v);
            toast("info", m.focus.breakSaved(v));
          }}
        />
        <span className="text-[11px] text-zinc-500">{m.profile.breakHint}</span>
      </div>
      <div className="flex min-w-0 flex-col gap-1 text-xs text-zinc-400 sm:col-span-3">
        {m.profile.longBreakMinutes}
        <WheelPicker
          orientation="horizontal"
          ariaLabel={m.profile.longBreakMinutes}
          unit={m.common.min}
          className="w-full sm:max-w-sm"
          value={focus.longBreakMinutes}
          options={LONG_BREAK_OPTIONS}
          onChange={(v) => {
            focus.setLongBreakMinutes(v);
            toast("info", m.focus.longBreakSaved(v));
          }}
        />
        <span className="text-[11px] text-zinc-500">{m.profile.longBreakHint}</span>
      </div>
      <button className="btn btn-primary self-start sm:col-span-3 sm:justify-self-start">{m.profile.saveSettings}</button>
    </form>
  );
}
