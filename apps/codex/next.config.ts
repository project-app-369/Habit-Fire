import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  transpilePackages: ["@habit-fire/core", "@habit-fire/db", "@habit-fire/motion"],
  serverExternalPackages: ["postgres", "ioredis"],
  // The dev badge sits on top of the mobile tab bar; build errors still show as an overlay.
  devIndicators: false,
  async headers() {
    return [{ source: "/ascend/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};

export default nextConfig;
