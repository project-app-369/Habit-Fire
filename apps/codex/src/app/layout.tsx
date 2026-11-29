import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { cookies } from "next/headers";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import "./fonts.css";
import "./globals.css";
import "./ascend.css";

export const metadata: Metadata = {
  title: "ASCEND · Codex Edition",
  description:
    "A development cycle from inspiration to achievement: quiet daily practice, evidence-backed traits, recovery and meaningful milestones.",
  applicationName: "ASCEND",
  appleWebApp: {
    capable: true,
    title: "ASCEND",
    statusBarStyle: "black-translucent",
  },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#130d1c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale =
    (await cookies()).get("ascend_locale")?.value === "en" ? "en" : "vi";
  return (
    <html lang={locale} className="dark">
      <body className="min-h-screen antialiased">
        <LocaleProvider initialLocale={locale}>
          <ToastProvider>
            <CelebrationProvider>
              <FocusProvider>{children}</FocusProvider>
            </CelebrationProvider>
          </ToastProvider>
        </LocaleProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
