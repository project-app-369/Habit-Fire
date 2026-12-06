"use client";
import { useLayoutEffect, type ReactNode } from "react";
import { api, configureResourceCache, invalidateResourceCache } from "@/lib/api";

export function ResourceCacheProvider({ scope, children }: { scope: string | null; children: ReactNode }) {
  useLayoutEffect(() => {
    configureResourceCache(scope);
    // Start independent chrome requests together, before child passive effects.
    // Consumers join these same promises or use the fresh scoped memory result.
    if (scope) {
      const paths = ["/api/appearance", "/api/trait-catalog", "/api/profile", "/api/focus", "/api/rewards"];
      if (["/", "/habits"].includes(window.location.pathname)) paths.unshift("/api/state");
      void Promise.allSettled(paths.map(path => api(path)));
    }
    const focus = () => invalidateResourceCache();
    const storage = (event: StorageEvent) => {
      if (event.key !== "ascend:resources:invalidate" || !event.newValue) return;
      try { if (JSON.parse(event.newValue).scope === scope) invalidateResourceCache(); } catch {}
    };
    window.addEventListener("focus", focus);
    window.addEventListener("storage", storage);
    return () => { window.removeEventListener("focus", focus); window.removeEventListener("storage", storage); };
  }, [scope]);
  return children;
}
