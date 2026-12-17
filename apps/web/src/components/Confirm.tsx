"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Sheet } from "@/components/Sheet";
import { useT } from "@/lib/i18n";

interface ConfirmOptions {
  title?: string;
  /** Text of the confirm button; defaults to "Delete". */
  confirmLabel?: string;
  /** Red confirm button for destructive actions (default true). */
  danger?: boolean;
}
type Ask = (message: string, options?: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(() => Promise.resolve(false));

/** In-app replacement for window.confirm: `if (!(await confirm(text))) return;`. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const m = useT();
  const [state, setState] = useState<{ message: string; options: ConfirmOptions } | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const ask = useCallback<Ask>((message, options = {}) => {
    resolver.current?.(false);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
      setState({ message, options });
    });
  }, []);

  const settle = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setState(null);
  }, []);

  const danger = state?.options.danger !== false;
  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      <Sheet
        open={!!state}
        onClose={() => settle(false)}
        layer="z-[90]"
        title={state?.options.title ?? m.common.confirmTitle}
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => settle(false)}>
              {m.common.cancel}
            </button>
            <button type="button" className={`btn btn-primary ${danger ? "bg-red-500 text-white" : ""}`} onClick={() => settle(true)} autoFocus>
              {state?.options.confirmLabel ?? m.common.delete}
            </button>
          </div>
        }
      >
        <p className="whitespace-pre-line py-2 text-sm text-zinc-300">{state?.message}</p>
      </Sheet>
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  return useContext(ConfirmContext);
}
