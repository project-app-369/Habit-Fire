import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  transpilePackages: ["@habit-fire/core", "@habit-fire/db", "@habit-fire/motion"],
  serverExternalPackages: ["postgres"],
  // The dev badge sits on top of the mobile tab bar; build errors still show as an overlay.
  devIndicators: false,
};

export default nextConfig;
