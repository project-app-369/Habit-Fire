import type { Locale } from "@habit-fire/core";

/** True in the GitHub Pages build (static export, data kept in the browser). */
export const LOCAL_DB = process.env.NEXT_PUBLIC_LOCAL_DB === "1";
/** Language the static pages are prerendered in; the browser switches to the saved one on load. */
export const DEFAULT_LOCALE_STATIC: Locale = "vi";

/** Loads the in-browser database module. Spelled out so server builds never bundle it. */
export function loadLocalBackend(): Promise<typeof import("./backend")> {
  if (process.env.NEXT_PUBLIC_LOCAL_DB === "1") return import("./backend");
  return Promise.reject(new Error("local database is only in the GitHub Pages build"));
}

/** Loads the cloud-sync module (static builds only, same reason as above). */
export function loadSync(): Promise<typeof import("./sync")> {
  if (process.env.NEXT_PUBLIC_LOCAL_DB === "1") return import("./sync");
  return Promise.reject(new Error("cloud sync is only in the static build"));
}

/** Link to one habit. The static build has no server to answer /habits/<id>, so the id goes in the query. */
export const habitHref = (id: string) => (LOCAL_DB ? `/habits/view/?id=${id}` : `/habits/${id}`);
