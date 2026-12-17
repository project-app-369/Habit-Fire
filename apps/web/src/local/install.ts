/**
 * GitHub Pages build only: answers fetch("/api/...") in the browser from the local JSON database,
 * so every page keeps calling the same API paths it calls on the server edition.
 */
import { LOCAL_DB } from "./flags";

let installed = false;

export function installLocalApi() {
  if (!LOCAL_DB || installed || typeof window === "undefined") return;
  installed = true;
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : null;
    const url = new URL(req ? req.url : String(input), window.location.href);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/api/")) return realFetch(input, init);
    const method = (init?.method ?? req?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? init.body : req ? await req.text() : null;
    // Spelled out (not LOCAL_DB) so server builds drop the in-browser database entirely.
    if (process.env.NEXT_PUBLIC_LOCAL_DB === "1") {
      const { handle } = await import("./router");
      return handle(method, url, body || null);
    }
    return realFetch(input, init);
  };
}
