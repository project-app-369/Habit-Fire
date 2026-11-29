import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ASCEND",
    short_name: "ASCEND",
    description: "Habits and tasks that build your personal traits.",
    start_url: "/",
    display: "standalone",
    background_color: "#130d1c",
    theme_color: "#130d1c",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
