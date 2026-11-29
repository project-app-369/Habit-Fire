import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import localFont from "next/font/local";
import "./globals.css";

// Geometric display face for titles and big numbers; a clean humanist sans for everything else.
const display = localFont({ src: "./fonts/Sora.ttf", weight: "100 800", variable: "--font-display-face", display: "swap" });
const body = localFont({ src: "./fonts/InstrumentSans.ttf", weight: "400 700", variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Habit Fire · Codex",
  description: "A development cycle from inspiration to achievement: quiet daily practice, evidence-backed traits, recovery and meaningful milestones.",
  applicationName: "Habit Fire",
  appleWebApp: { capable: true, title: "Habit Fire", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0e1116",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`dark ${display.variable} ${body.variable}`}>
      <body className="min-h-screen antialiased">
        <ToastProvider>
          <CelebrationProvider>
            <FocusProvider>{children}</FocusProvider>
          </CelebrationProvider>
        </ToastProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
