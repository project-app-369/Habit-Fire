"use client";
import { useEffect } from "react";

/** One delegated spring for controls across pages, portals and newly rendered items. */
export function RemotionInteractions() {
  useEffect(() => {
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    let alive = true;
    let frames: Keyframe[] | null = null;
    let loading: Promise<void> | null = null;
    const running = new Map<HTMLElement, Animation>();
    const prepare = () => {
      if (query.matches) return Promise.resolve();
      return (loading ??= import("remotion")
        .then(({ spring }) => {
          frames = Array.from({ length: 19 }, (_, frame) => ({
            scale: String(
              0.985 +
                0.015 *
                  spring({
                    frame,
                    fps: 60,
                    config: { damping: 28, stiffness: 320 },
                    durationInFrames: 18,
                  }),
            ),
          }));
        })
        .catch(() => {
          loading = null;
        }));
    };
    const release = (event: Event) => {
      if (event instanceof KeyboardEvent && !["Enter", " "].includes(event.key))
        return;
      if (event instanceof PointerEvent && event.button !== 0) return;
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>('button,a[href],[role="button"]')
          : null;
      if (
        !target ||
        target.matches(':disabled,[aria-disabled="true"]') ||
        query.matches
      )
        return;
      void prepare().then(() => {
        if (
          !alive ||
          !target.isConnected ||
          query.matches ||
          !frames ||
          !target.animate
        )
          return;
        running.get(target)?.cancel();
        const animation = target.animate(frames, {
          duration: 200,
          easing: "linear",
        });
        running.set(target, animation);
        const clear = () => {
          if (running.get(target) === animation) running.delete(target);
        };
        animation.addEventListener("finish", clear, { once: true });
        animation.addEventListener("cancel", clear, { once: true });
      });
    };
    const warm = () => {
      void prepare();
    };
    const cancel = () => {
      if (query.matches) {
        running.forEach((a) => a.cancel());
        running.clear();
      }
    };
    document.addEventListener("pointerdown", warm, { passive: true });
    document.addEventListener("pointerup", release, { passive: true });
    document.addEventListener("keyup", release);
    query.addEventListener("change", cancel);
    return () => {
      alive = false;
      document.removeEventListener("pointerdown", warm);
      document.removeEventListener("pointerup", release);
      document.removeEventListener("keyup", release);
      query.removeEventListener("change", cancel);
      running.forEach((a) => a.cancel());
    };
  }, []);
  return null;
}
