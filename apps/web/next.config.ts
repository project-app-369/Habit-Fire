import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@habit-fire/core", "@habit-fire/db"],
  serverExternalPackages: ["postgres"],
};

export default nextConfig;
