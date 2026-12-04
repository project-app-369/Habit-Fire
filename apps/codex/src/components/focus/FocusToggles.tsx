"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useFocus, useFocusClock } from "./FocusProvider";
import { setFocusPrefs, useFocusPrefs } from "@/lib/focus-prefs";
import { useLocale } from "../i18n/LocaleProvider";
import { useToast } from "../Toasts";
type PipWindow = Window & {
    documentPictureInPicture?: {
        requestWindow: (options: {
            width: number;
            height: number;
        }) => Promise<Window>;
    };
};
function FloatingClock() { const seconds = useFocusClock(), f = useFocus(), { t } = useLocale(); return <div style={{ fontFamily: 'system-ui', textAlign: 'center', padding: 20, background: '#141921', color: '#fff', minHeight: '100vh', boxSizing: 'border-box' }}><strong style={{ fontSize: 40, fontVariantNumeric: 'tabular-nums' }}>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</strong><p>{f.timer?.target?.title ?? t('Focus timer')}</p><button onClick={f.running ? f.pause : f.resume}>{t(f.running ? 'Pause' : 'Start')}</button> <button onClick={f.stop}>{t('Stop')}</button></div>; }
export function FocusToggles({ container }: {
    container: HTMLElement | null;
}) {
    const p = useFocusPrefs(), f = useFocus(), { t } = useLocale(), toast = useToast();
    const [supported, setSupported] = useState(false), [floating, setFloating] = useState<Window | null>(null);
    useEffect(() => setSupported(Boolean((window as PipWindow).documentPictureInPicture)), []);
    useEffect(() => () => { floating?.close(); }, [floating]);
    useEffect(() => { if (!f.timer)
        floating?.close(); }, [f.timer, floating]);
    async function float() { if (floating) {
        floating.close();
        setFloating(null);
        return;
    } try {
        const win = await (window as PipWindow).documentPictureInPicture!.requestWindow({ width: 300, height: 220 });
        win.document.title = t('Focus timer');
        win.document.body.style.margin = '0';
        win.addEventListener('pagehide', () => setFloating(null), { once: true });
        setFloating(win);
    }
    catch {
        setSupported(false);
        toast('error', t('Floating timer is not supported in this browser'));
    } }
    return <>{container && createPortal(<div className="focus-toggles"><button type="button" className="btn btn-ghost" aria-pressed={p.background} onClick={() => { const background = !p.background; setFocusPrefs({ background }); if (background && typeof Notification !== 'undefined' && Notification.permission === 'default')
        void Notification.requestPermission(); }}>{t('Run in background')}</button><button type="button" className="btn btn-ghost" disabled={!supported} aria-pressed={Boolean(floating)} title={t(supported ? 'Always on top' : 'Floating timer is not supported in this browser')} onClick={() => void float()}>{t('Always on top')}</button></div>, container)}{floating && createPortal(<FloatingClock />, floating.document.body)}</>;
}
