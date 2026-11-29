import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { Instrument_Sans, Sora } from "next/font/google";
import "./globals.css";

// Geometric display face for titles and big numbers; a clean humanist sans for everything else.
const display = Sora({ subsets: ["latin", "latin-ext"], weight: ["500", "600", "700"], variable: "--font-display-face", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Habit Fire",
  description: "Habits and tasks that build your personal traits: fitness, focus, knowledge, resilience and more.",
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
