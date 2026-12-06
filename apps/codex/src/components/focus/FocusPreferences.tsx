"use client";
import { useLocale } from "../i18n/LocaleProvider";
import { FOCUS_PRESETS, setFocusPrefs, useFocusPrefs } from "@/lib/focus-prefs";
import { api } from "@/lib/api";
import { useToast } from "../Toasts";
import { useEffect, useState } from "react";
export function FocusModeSettings() {
    const [ready,setReady]=useState(false);
    useEffect(()=>setReady(true),[]);
    const p = useFocusPrefs(), { t } = useLocale();
    return <section className="card sync-focus-settings"><h2>{t("Focus timer")}</h2><div className="seg" role="group" aria-label={t("Pomodoro mode")}>
    {(["preset", "fine"] as const).map(mode => <button type="button" disabled={!ready} className={`seg-btn ${p.mode === mode ? "seg-on" : ""}`} key={mode} aria-pressed={p.mode === mode} onClick={() => { if (mode === "preset") {
        const [focus, short, long] = FOCUS_PRESETS.find(v => v[0] === p.focus) ?? FOCUS_PRESETS[1];
        setFocusPrefs({ mode, focus, short, long });
    }
    else
        setFocusPrefs({ mode }); }}>{t(mode === "preset" ? "Preset" : "Fine-tune")}</button>)}
  </div><p className="meta">{t("Adjust session lengths on the timer. Changes apply to the next block.")}</p></section>;
}
export function FocusLengthControls({ onFocusLength }: {
    onFocusLength: (minutes: number) => void;
}) {
    const p = useFocusPrefs(), { t } = useLocale(), toast = useToast();
    const [busy, setBusy] = useState(false);
    async function save(short: number, long: number) { setBusy(true); try {
        await api("/api/settings", { method: "PATCH", body: { focusShortMinutes: short, focusLongMinutes: long } });
        toast("info", t("Settings saved"));
    }
    catch (e) {
        toast("error", (e as Error).message);
    }
    finally {
        setBusy(false);
    } }
    return <div className="focus-length-controls"><p className="meta">{t("Next session")} · {t(p.mode === "preset" ? "Preset" : "Fine-tune")}</p>
    {p.mode === "preset" ? <div className="focus-presets" role="group" aria-label={t("Preset")}>
      {FOCUS_PRESETS.map(([focus, short, long]) => <button type="button" disabled={busy} key={focus} aria-pressed={p.focus === focus && p.short === short && p.long === long} onClick={() => { setFocusPrefs({ focus, short, long }); onFocusLength(focus); void save(short, long); }}>{focus} · {short} · {long}</button>)}
    </div> : <><div className="focus-minute-fields">{([['focus', 'Focus length', 120], ['short', 'Short break', 60], ['long', 'Long break', 120]] as const).map(([key, label, max]) => <label key={key}>{t(label)}<div><input aria-label={t(label)} type="range" min="1" max={max} value={p[key]} onChange={e => { const value = Number(e.target.value); setFocusPrefs({ [key]: value }); if (key === 'focus')
            onFocusLength(value); }}/><input aria-label={`${t(label)} (${t('min')})`} type="number" min="1" max={max} value={p[key]} onChange={e => { const value = Number(e.target.value); if (Number.isInteger(value) && value >= 1 && value <= max) {
            setFocusPrefs({ [key]: value });
            if (key === 'focus')
                onFocusLength(value);
        } }}/></div></label>)}</div><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void save(p.short, p.long)}>{t(busy ? "Saving…" : "Save lengths")}</button></>}
    <p className="meta">{t("Focus · short break · long break (minutes)")}</p>
  </div>;
}
