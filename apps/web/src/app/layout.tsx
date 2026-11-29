import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { Instrument_Sans, Pixelify_Sans } from "next/font/google";
import "./globals.css";

// Pixel display face for titles and big numbers (echoes the pixel flame); a clean humanist sans for everything else.
const display = Pixelify_Sans({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-pixel", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Habit Fire",
  description: "Completion-first habit & task engine with a dark-forge RPG gamification loop.",
  applicationName: "Habit Fire",
  appleWebApp: { capable: true, title: "Habit Fire", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0b0c10",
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
