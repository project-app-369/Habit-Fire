"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type ToastKind = "xp" | "quest" | "achievement" | "level" | "error" | "info";
interface Toast {
  id: number;
  kind: ToastKind;
  text: string;
}

const ToastContext = createContext<(kind: ToastKind, text: string) => void>(() => {});

const STYLE: Record<ToastKind, string> = {
  xp: "border-gold/50 text-gold",
  quest: "border-ember/60 text-ember",
  achievement: "border-gold/60 text-gold shadow-[0_0_18px_-6px_rgb(255_184_77/0.6)]",
  level: "border-inferno/60 text-inferno",
  error: "border-red-500/60 text-red-300",
  info: "border-slag text-zinc-200",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((kind: ToastKind, text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-4), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === "error" ? 5000 : 3200);
  }, []);

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`animate-toast-in rounded-lg border bg-forge/95 px-4 py-2 text-sm font-semibold shadow-lg ${STYLE[t.kind]}`}>
            {t.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
