import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tags the client-side data cache (src/lib/cache.ts): a new build ignores copies saved by an older one.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.NEXT_PUBLIC_BUILD_ID ?? String(Date.now()) },
  transpilePackages: ["@habit-fire/core", "@habit-fire/db", "@habit-fire/motion"],
  serverExternalPackages: ["postgres"],
  // The dev badge sits on top of the mobile tab bar; build errors still show as an overlay.
  devIndicators: false,
  // Large, rarely changing public files: let the browser keep them for a week and reuse them while it revalidates.
  async headers() {
    const longLived = [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }];
    return [
      { source: "/sounds/:path*", headers: longLived },
      { source: "/icon.svg", headers: longLived },
    ];
  },
};

export default nextConfig;
