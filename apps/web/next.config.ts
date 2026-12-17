import { resolve } from "node:path";
import type { NextConfig } from "next";

/**
 * NEXT_PUBLIC_LOCAL_DB=1 builds the GitHub Pages edition: a static export with no server, where the
 * API runs in the browser on a local JSON database (src/local). NEXT_PUBLIC_BASE_PATH is the path
 * on github.io, e.g. "/Habit-Fire/full".
 */
const localDb = process.env.NEXT_PUBLIC_LOCAL_DB === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  transpilePackages: ["@habit-fire/core", "@habit-fire/db", "@habit-fire/motion"],
  serverExternalPackages: ["postgres"],
  // The dev badge sits on top of the mobile tab bar; build errors still show as an overlay.
  devIndicators: false,
  // Always defined, so `process.env.NEXT_PUBLIC_LOCAL_DB === "1"` folds to false on server builds
  // and the in-browser database (PGlite) is left out of them.
  env: {
    NEXT_PUBLIC_LOCAL_DB: localDb ? "1" : "0",
    NEXT_PUBLIC_BASE_PATH: basePath ?? "",
    // Tags the client-side data cache (src/lib/cache.ts): a new build ignores copies saved by an older one.
    NEXT_PUBLIC_BUILD_ID: process.env.NEXT_PUBLIC_BUILD_ID ?? String(Date.now()),
  },
  ...(localDb
    ? {
        output: "export" as const,
        basePath,
        trailingSlash: true,
        images: { unoptimized: true },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        webpack(config: any, { webpack }: any) {
          config.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:crypto$/, resolve(process.cwd(), "src/local/crypto-shim.ts")));
          return config;
        },
      }
    : {
        // Large, rarely changing public files: let the browser keep them for a week and reuse them while it revalidates.
        async headers() {
          const longLived = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }];
          return [
            { source: "/sounds/:path*", headers: longLived },
            { source: "/icon.svg", headers: longLived },
          ];
        },
      }),
};

export default nextConfig;
