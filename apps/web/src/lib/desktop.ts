"use client";

import { useCallback, useEffect, useState } from "react";

/** Settings kept by the Windows desktop shell (apps/desktop). `window.habitfireDesktop` only exists inside it. */
export interface DesktopSettings {
  launchAtStartup: boolean;
  startMinimized: boolean;
  closeToTray: boolean;
  reminderEnabled: boolean;
  reminderTime: string;
  reminderTitle: string;
  reminderBody: string;
}

export interface DesktopBridge {
  getSettings: () => Promise<DesktopSettings>;
  setSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  testReminder: (text: { title: string; body: string }) => Promise<void>;
}

export const desktopBridge = (): DesktopBridge | null =>
  typeof window === "undefined" ? null : ((window as unknown as { habitfireDesktop?: DesktopBridge }).habitfireDesktop ?? null);

/** null while loading or in a normal browser; the shell's settings inside the desktop app. */
export function useDesktopSettings() {
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [inDesktop, setInDesktop] = useState(false);
  useEffect(() => {
    const b = desktopBridge();
    setInDesktop(!!b);
    b?.getSettings().then(setSettings);
  }, []);
  const update = useCallback((patch: Partial<DesktopSettings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    void desktopBridge()?.setSettings(patch).then(setSettings);
  }, []);
  return { inDesktop, settings, update };
}
