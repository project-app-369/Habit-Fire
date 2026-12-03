import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { Be_Vietnam_Pro, Lexend } from "next/font/google";
import localFont from "next/font/local";
import { messagesFor } from "@habit-fire/core";
import { I18nProvider } from "@/lib/i18n";
import { requestLocale } from "@/server/locale";
import { requestTheme } from "@/server/theme";
import { THEME_COLOR } from "@/lib/theme";
import "./globals.css";

// Both faces ship the full Vietnamese set (ă â ê ô ơ ư đ and every stacked tone mark), so
// headings, numbers and body text never fall back to another font mid-word.
// Lexend: geometric display face for titles and big numbers. Be Vietnam Pro: body text.
const display = Lexend({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["500", "600", "700"],
  variable: "--font-display-face",
  display: "swap",
});
const body = Be_Vietnam_Pro({
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

// The two faces above have proportional digits only (no `tnum`), so numbers changed width as they
// counted. These hold just 0-9 cut from the same faces with one fixed width per weight
// (scripts/make-digit-fonts.py); they sit first in the font stacks in globals.css.
const digitsDisplay = localFont({
  src: [
    { path: "./fonts/digits-display-500.woff2", weight: "500" },
    { path: "./fonts/digits-display-600.woff2", weight: "600" },
    { path: "./fonts/digits-display-700.woff2", weight: "700" },
  ],
  variable: "--font-digits-display",
  display: "swap",
  adjustFontFallback: false,
});
const digitsBody = localFont({
  src: [
    { path: "./fonts/digits-body-400.woff2", weight: "400" },
    { path: "./fonts/digits-body-500.woff2", weight: "500" },
    { path: "./fonts/digits-body-600.woff2", weight: "600" },
    { path: "./fonts/digits-body-700.woff2", weight: "700" },
  ],
  variable: "--font-digits-body",
  display: "swap",
  adjustFontFallback: false,
});

export async function generateMetadata(): Promise<Metadata> {
  const m = messagesFor(await requestLocale());
  return {
    title: "Habit Fire",
    description: m.common.tagline,
    applicationName: "Habit Fire",
    appleWebApp: {
      capable: true,
      title: "Habit Fire",
      statusBarStyle: "black-translucent",
    },
    icons: { icon: "/icon.svg", apple: "/icon.svg" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: THEME_COLOR[await requestTheme()],
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, theme] = await Promise.all([requestLocale(), requestTheme()]);
  return (
    <html lang={locale} data-theme={theme} style={{ colorScheme: theme }} className={`${display.variable} ${body.variable} ${digitsDisplay.variable} ${digitsBody.variable}`}>
      <body className="min-h-screen antialiased">
        <I18nProvider initialLocale={locale}>
          <ToastProvider>
            <CelebrationProvider>
              <FocusProvider>{children}</FocusProvider>
            </CelebrationProvider>
          </ToastProvider>
        </I18nProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
