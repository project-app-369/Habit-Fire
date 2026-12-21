"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { useToast } from "@/components/Toasts";
import { useI18n } from "@/lib/i18n";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: InstallPrompt | null = null;
if (typeof window !== "undefined") {
  // Captured as early as possible: the browser fires it once, often before Settings is opened.
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    window.dispatchEvent(new Event("hf:installable"));
  });
}

const standalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** "Install on home screen": the browser's install prompt, or on iOS a button that explains the Share-sheet steps. Hidden once installed. */
export function InstallApp() {
  const { m } = useI18n();
  const toast = useToast();
  const [mode, setMode] = useState<"hidden" | "prompt" | "ios">("hidden");

  useEffect(() => {
    if (standalone()) return;
    const sync = () => setMode(deferred ? "prompt" : isIos() ? "ios" : "hidden");
    sync();
    const installed = () => {
      deferred = null;
      setMode("hidden");
      toast("info", m.profile.installed);
    };
    window.addEventListener("hf:installable", sync);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("hf:installable", sync);
      window.removeEventListener("appinstalled", installed);
    };
  }, [toast, m]);

  if (mode === "hidden") return null;
  return (
    <section className="card item-in flex flex-col gap-2 p-4">
      <h2 className="eyebrow">{m.profile.installApp}</h2>
      <button
        type="button"
        className="btn btn-primary self-start px-3 py-1.5 text-xs"
        onClick={async () => {
          // iPhone has no install prompt: the button says which Safari steps to take.
          if (mode === "ios") return toast("info", m.profile.installIos);
          const p = deferred;
          if (!p) return;
          await p.prompt();
          const { outcome } = await p.userChoice;
          if (outcome === "accepted") setMode("hidden");
          deferred = null;
        }}
      >
        {mode === "ios" ? <Share className="h-4 w-4" /> : <Download className="h-4 w-4" />} {m.profile.installApp}
      </button>
    </section>
  );
}
