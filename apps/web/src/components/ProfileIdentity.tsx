"use client";

import { useRef, useState, type ReactNode } from "react";
import { Camera, Check, Pencil, X } from "lucide-react";
import { initials } from "@/components/AppShell";
import { useToast } from "@/components/Toasts";
import { api } from "@/lib/api";
import { avatarFromFile } from "@/lib/avatar";
import { setAccountUser, useT, type AccountUser } from "@/lib/i18n";

/**
 * Profile header: picture and name. Both come from the account and can be changed here: tap the
 * picture to pick a photo (made small on the device), the pencil to rename, the tick to save.
 */
export function ProfileIdentity({ user, onSaved, children }: { user: AccountUser; onSaved?: (u: AccountUser) => void; children?: ReactNode }) {
  const m = useT();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user.displayName);
  const [busy, setBusy] = useState(false);

  async function patch(body: Record<string, unknown>, message: string) {
    setBusy(true);
    try {
      const res = await api<{ user: AccountUser }>("/api/settings", { method: "PATCH", body });
      setAccountUser(res.user);
      onSaved?.(res.user);
      toast("info", message);
      return true;
    } catch (err) {
      toast("error", (err as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    try {
      const url = await avatarFromFile(f);
      await patch({ avatarUrl: url }, m.profile.photoSaved);
    } catch {
      toast("error", m.profile.photoFailed);
    }
  }

  const url = user.avatarUrl;
  return (
    <section className="card flex items-center gap-4 p-4 sm:p-5">
      <div className="relative shrink-0">
        <button
          type="button"
          className="profile-photo"
          onClick={() => file.current?.click()}
          disabled={busy}
          aria-label={m.profile.changePhoto}
          title={m.profile.changePhoto}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL or an account picture
            <img src={url} alt="" className="h-full w-full rounded-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            initials(user.displayName)
          )}
          <span className="profile-photo-badge" aria-hidden>
            <Camera className="h-3 w-3" strokeWidth={2.4} />
          </span>
        </button>
        <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => void pickPhoto(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
      </div>

      <div className="min-w-0 flex-1">
        {editing ? (
          <form
            className="flex items-center gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const next = name.trim();
              if (!next || next === user.displayName) return setEditing(false);
              if (await patch({ displayName: next }, m.profile.nameSaved)) setEditing(false);
            }}
          >
            <input
              autoFocus
              className="input min-w-0 flex-1 py-1.5 text-base font-semibold"
              value={name}
              maxLength={60}
              aria-label={m.profile.name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                setName(user.displayName);
                setEditing(false);
              }}
            />
            <button type="submit" className="icon-btn icon-btn-primary" disabled={busy || !name.trim()} aria-label={m.common.save} title={m.common.save}>
              <Check className="h-4 w-4" strokeWidth={3} />
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-1">
            <p className="min-w-0 truncate text-lg font-semibold text-zinc-50">{user.displayName}</p>
            <button
              type="button"
              className="icon-btn shrink-0"
              onClick={() => {
                setName(user.displayName);
                setEditing(true);
              }}
              aria-label={m.profile.editName}
              title={m.profile.editName}
            >
              <Pencil className="h-4 w-4" />
            </button>
          </div>
        )}
        {!editing && (url || children) && (
          <div className="-ml-2 flex items-center gap-1">
            {children}
            {url && (
              <button type="button" className="icon-btn" disabled={busy} onClick={() => void patch({ avatarUrl: null }, m.profile.photoSaved)} aria-label={m.profile.removePhoto} title={m.profile.removePhoto}>
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
