"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronsUpDown, Globe2, Search, Smartphone } from "lucide-react";
import { useI18n } from "@/lib/i18n";

type Zone = { id: string; city: string; region: string; offset: number; label: string };

/** Fallback when the browser cannot list zones (older Safari). */
const COMMON = [
  "Asia/Ho_Chi_Minh",
  "Asia/Bangkok",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Asia/Shanghai",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Australia/Sydney",
  "Pacific/Auckland",
  "UTC",
];

function offsetMinutes(zone: string, at: Date): number {
  try {
    const part = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longOffset" }).formatToParts(at).find((p) => p.type === "timeZoneName")?.value ?? "";
    const m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/.exec(part);
    if (!m) return 0;
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return 0;
  }
}

function utcLabel(min: number) {
  const sign = min < 0 ? "−" : "+";
  const a = Math.abs(min);
  return `UTC${sign}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}

function allZones(): Zone[] {
  let ids: string[] = COMMON;
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (list?.length) ids = list.includes("UTC") ? list : [...list, "UTC"];
  } catch {
    /* keep the short list */
  }
  const now = new Date();
  return ids
    .map((id) => {
      const parts = id.split("/");
      const offset = offsetMinutes(id, now);
      return { id, city: cityOf(id), region: parts.length > 1 ? parts.slice(0, -1).join(" / ").replace(/_/g, " ") : "", offset, label: utcLabel(offset) };
    })
    .sort((a, b) => a.offset - b.offset || a.id.localeCompare(b.id));
}

/** Old and new names of the same zone, so a saved "Asia/Saigon" still shows as selected. */
const ALIASES: Record<string, string> = { "Asia/Saigon": "Asia/Ho_Chi_Minh", "Asia/Calcutta": "Asia/Kolkata", "Asia/Katmandu": "Asia/Kathmandu", "Asia/Rangoon": "Asia/Yangon" };
const same = (a: string, b: string) => a === b || ALIASES[a] === b || ALIASES[b] === a;
/** Extra words a zone can be found by: the other name of a renamed city, and a few local spellings. */
const KEYWORDS: Record<string, string> = {
  "Asia/Ho_Chi_Minh": "saigon sai gon ho chi minh viet nam vietnam ha noi hanoi",
  "Asia/Saigon": "ho chi minh sai gon viet nam vietnam ha noi hanoi",
  "Asia/Bangkok": "thai lan thailand ha noi hanoi",
  "Asia/Kolkata": "calcutta india an do",
  "Asia/Calcutta": "kolkata india an do",
  "Asia/Tokyo": "nhat ban japan",
  "Asia/Seoul": "han quoc korea",
  "Asia/Shanghai": "trung quoc china beijing bac kinh",
  "Asia/Singapore": "singapore",
  "Europe/London": "anh uk england",
  "America/New_York": "my usa new york",
  "America/Los_Angeles": "my usa california",
  UTC: "gmt utc",
};
/** Readable city name; old zone names show their current city. */
const cityOf = (id: string) => (ALIASES[id] ?? id).split("/").at(-1)!.replace(/_/g, " ");
/** Lower case without Vietnamese tone marks, so "hồ chí" finds "ho chi". */
const fold = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[_/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Time zone dropdown (no <select>, per the design rules): a field that opens a searchable list of
 * every IANA zone, sorted by UTC offset, with this device's zone pinned on top.
 */
export function TimezonePicker({ value, onChange, label }: { value: string; onChange: (zone: string) => void; label?: string }) {
  const { m } = useI18n();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const zones = useMemo(() => (open ? allZones() : []), [open]);
  const device = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return "UTC";
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ("");
    search.current?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
  }, [open]);

  const needle = fold(q);
  const shown = needle ? zones.filter((z) => fold(`${z.id} ${z.city} ${z.region} ${z.label} ${KEYWORDS[z.id] ?? ""}`).includes(needle)) : zones;
  const valueOffset = useMemo(() => utcLabel(offsetMinutes(value, new Date())), [value]);

  function pick(zone: string) {
    setOpen(false);
    setQ("");
    if (!same(zone, value)) onChange(zone);
  }

  const row = (z: { id: string; city: string; region: string; label: string }, icon?: React.ReactNode, key = z.id) => {
    const on = same(z.id, value);
    return (
      <li key={key}>
        <button
          type="button"
          role="option"
          aria-selected={on}
          onClick={() => pick(z.id)}
          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-base ${on ? "bg-base text-zinc-50" : "text-zinc-200"}`}
        >
          {icon}
          <span className="min-w-0 flex-1 truncate">
            <span className="font-semibold">{z.city}</span>
            {z.region && <span className="text-zinc-500"> · {z.region}</span>}
          </span>
          <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">{z.label}</span>
          {on && <Check className="h-4 w-4 shrink-0 text-accent" />}
        </button>
      </li>
    );
  };

  const deviceZone = zones.find((z) => same(z.id, device));

  return (
    <div ref={box} className="relative flex min-w-0 flex-col gap-1 text-xs text-zinc-400">
      {label && <span>{label}</span>}
      <button type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="input flex w-full items-center gap-2 text-left">
        <Globe2 className="h-4 w-4 shrink-0 text-accent" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-semibold text-zinc-100">{cityOf(value)}</span>
        <span className="shrink-0 text-[11px] tabular-nums text-zinc-500">{valueOffset}</span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-500" />
      </button>
      {open && (
        <div className="card tz-pop absolute inset-x-0 top-full z-20 mt-1 flex max-h-[min(60dvh,24rem)] flex-col p-1 shadow-2xl shadow-black/50">
          <label className="relative m-1 block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden />
            <input
              ref={search}
              className="input w-full pl-8"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={m.profile.timezoneSearch}
              aria-label={m.profile.timezoneSearch}
              onKeyDown={(e) => {
                if (e.key === "Enter" && shown[0]) {
                  e.preventDefault();
                  pick(shown[0].id);
                }
              }}
            />
          </label>
          <ul className="min-h-0 flex-1 overflow-y-auto" role="listbox" aria-label={label ?? m.profile.timezone}>
            {!needle && deviceZone && row({ ...deviceZone, city: m.profile.timezoneDevice, region: deviceZone.city }, <Smartphone className="h-4 w-4 shrink-0 text-accent" aria-hidden />, "device")}
            {shown.map((z) => row(z))}
            {shown.length === 0 && <li className="px-2.5 py-2 text-xs text-zinc-500">{m.profile.timezoneNone}</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
