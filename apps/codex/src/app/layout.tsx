import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import localFont from "next/font/local";
import "./globals.css";
import "./ascend.css";

// Geometric display face for titles and big numbers; a clean humanist sans for everything else.
const display = localFont({ src: "./fonts/Sora.ttf", weight: "100 800", variable: "--font-display-face", display: "swap" });
const body = localFont({ src: "./fonts/InstrumentSans.ttf", weight: "400 700", variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "ASCEND · Codex Edition",
  description: "A development cycle from inspiration to achievement: quiet daily practice, evidence-backed traits, recovery and meaningful milestones.",
  applicationName: "ASCEND",
  appleWebApp: { capable: true, title: "ASCEND", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#130d1c",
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
    <html lang="vi" className={`dark ${display.variable} ${body.variable}`}>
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
