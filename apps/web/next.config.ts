import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@habit-fire/core", "@habit-fire/db"],
  serverExternalPackages: ["postgres"],
  // The dev badge sits on top of the mobile tab bar; build errors still show as an overlay.
  devIndicators: false,
};

export default nextConfig;
