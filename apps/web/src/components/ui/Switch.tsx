"use client";

/** On / off switch with its label (and an optional note under it) as one tappable row. */
export function Switch({ on, onChange, label, note, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; note?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 text-left disabled:opacity-50">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-semibold text-zinc-100">{label}</span>
        {note && <span className="text-xs leading-snug text-zinc-500">{note}</span>}
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`} aria-hidden>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );
}
