"use client";

import { useState, type FormEvent } from "react";
import { messagesFor, type Locale } from "@habit-fire/core";
import { SettingsSection, useSettingsUser, type SettingsUser } from "@/components/settings/SettingsShell";
import { WheelPicker, numberOptions, numberRange } from "@/components/ui/WheelPicker";
import { LanguagePicker } from "@/components/LanguagePicker";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

const DAY_HOURS = numberOptions(numberRange(0, 23), (h) => `${String(h).padStart(2, "0")}:00`);

export default function AccountSettingsPage() {
  const { user, saved } = useSettingsUser();
  const { m } = useI18n();
  return (
    <SettingsSection title={m.settings.sections.account.title}>{user ? <AccountForm user={user} onSaved={saved} /> : <div className="skeleton h-64" />}</SettingsSection>
  );
}

function AccountForm({ user, onSaved }: { user: SettingsUser; onSaved: (u: SettingsUser) => void }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [timezone, setTimezone] = useState(user.timezone);
  const toast = useToast();
  const { m } = useI18n();

  async function patch(body: Record<string, unknown>, message: string) {
    try {
      const res = await api<{ user: SettingsUser }>("/api/settings", { method: "PATCH", body });
      onSaved(res.user);
      toast("info", message);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  const saveLocale = (locale: Locale) => patch({ locale }, messagesFor(locale).profile.languageSaved);
  const save = (e: FormEvent) => {
    e.preventDefault();
    void patch({ displayName, timezone }, m.common.settingsSaved);
  };

  return (
    <form onSubmit={save} className="card grid gap-3 p-4 sm:grid-cols-2">
      <div className="flex flex-col gap-1 sm:col-span-2">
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
      <div className="flex min-w-0 flex-col gap-1 text-xs text-zinc-400 sm:col-span-2">
        <WheelPicker
          label={m.profile.dayStarts}
          className="sm:max-w-sm"
          value={user.dayResetHour}
          options={DAY_HOURS}
          onChange={(v) => void patch({ dayResetHour: v }, m.common.settingsSaved)}
        />
      </div>
      <button className="btn btn-primary self-start sm:col-span-2 sm:justify-self-start">{m.profile.saveSettings}</button>
    </form>
  );
}
