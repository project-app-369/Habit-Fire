/** Runs loaders when the browser is idle, so code for sheets and editors is ready before the first tap. */
export function preloadIdle(...loaders: Array<() => Promise<unknown>>): () => void {
  if (typeof window === "undefined") return () => {};
  const run = () => loaders.forEach((load) => void load().catch(() => {}));
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (w.requestIdleCallback) {
    const id = w.requestIdleCallback(run, { timeout: 3000 });
    return () => w.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(run, 1500);
  return () => window.clearTimeout(id);
}
