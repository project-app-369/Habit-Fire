import type { MetadataRoute } from "next";
import { messagesFor } from "@habit-fire/core";
import { requestLocale } from "@/server/locale";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const locale = await requestLocale();
  return {
    lang: locale,
    name: "Habit Fire",
    short_name: "Habit Fire",
    description: messagesFor(locale).common.tagline,
    start_url: "/",
    display: "standalone",
    background_color: "#0e1116",
    theme_color: "#0e1116",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
