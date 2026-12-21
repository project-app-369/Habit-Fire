import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ConfirmProvider } from "@/components/Confirm";
import { ServiceWorker } from "@/components/ServiceWorker";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { Be_Vietnam_Pro, Lexend } from "next/font/google";
import localFont from "next/font/local";
import { messagesFor } from "@habit-fire/core";
import { I18nProvider } from "@/lib/i18n";
import { requestLocale } from "@/server/locale";
import { requestTheme } from "@/server/theme";
import { DEFAULT_THEME, THEME_COLOR, THEME_COOKIE } from "@/lib/theme";
import { PullToRefresh } from "@/components/PullToRefresh";
import { LocalApi } from "@/components/LocalApi";
import { DEFAULT_LOCALE_STATIC, LOCAL_DB } from "@/local/flags";
import "./globals.css";

// Both faces ship the full Vietnamese set (ă â ê ô ơ ư đ and every stacked tone mark), so
// headings, numbers and body text never fall back to another font mid-word.
// Lexend: geometric display face for titles and big numbers. Be Vietnam Pro: body text.
const display = Lexend({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700"],
  variable: "--font-display-face",
  display: "swap",
});
const body = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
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

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

// The GitHub Pages build is static: no request, so no cookies. The saved theme and language are
// applied in the browser instead (script below and I18nProvider).
const pageLocale = () => (LOCAL_DB ? Promise.resolve(DEFAULT_LOCALE_STATIC) : requestLocale());
const pageTheme = () => (LOCAL_DB ? Promise.resolve(DEFAULT_THEME) : requestTheme());

/** Sets the saved theme before first paint on the static build. */
const THEME_SCRIPT = `try{var t=document.cookie.match(/(?:^|; *)${THEME_COOKIE}=(dark|light)/);if(t){var r=document.documentElement;r.dataset.theme=t[1];r.style.colorScheme=t[1];}}catch(e){}`;

/** Public address of the static build (e.g. https://project-app-369.github.io/Habit-Fire/minimal), for share cards. */
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await pageLocale();
  const m = messagesFor(locale);
  const title = LOCAL_DB ? "Habit Fire Minimal" : "Habit Fire";
  const ogImage = { url: `${SITE_URL}/og-image.png`, width: 1200, height: 630, alt: `Habit Fire, ${m.common.tagline}` };
  return {
    ...(SITE_URL && { metadataBase: new URL(`${SITE_URL}/`) }),
    title: { default: title, template: `%s · ${title}` },
    description: LOCAL_DB ? m.common.shareDescription : m.common.tagline,
    applicationName: "Habit Fire",
    keywords: ["habit tracker", "thói quen", "pomodoro", "to-do", "việc cần làm", "PWA", "offline"],
    category: "productivity",
    creator: "Habit Fire",
    formatDetection: { telephone: false, email: false, address: false },
    appleWebApp: {
      capable: true,
      title: "Habit Fire",
      statusBarStyle: "default",
    },
    icons: {
      icon: [
        { url: `${BASE}/favicon.ico`, sizes: "48x48" },
        { url: `${BASE}/icons/icon-16.png`, sizes: "16x16", type: "image/png" },
        { url: `${BASE}/icons/icon-32.png`, sizes: "32x32", type: "image/png" },
        { url: `${BASE}/icons/icon-192.png`, sizes: "192x192", type: "image/png" },
        { url: `${BASE}/icon.svg`, type: "image/svg+xml" },
      ],
      apple: { url: `${BASE}/icons/apple-touch-icon.png`, sizes: "180x180" },
    },
    // Share cards (Facebook, Zalo, LinkedIn, Discord, Slack... read Open Graph; X reads twitter:*).
    ...(SITE_URL && {
      alternates: { canonical: "./" },
      openGraph: {
        type: "website",
        url: "./",
        siteName: "Habit Fire",
        title,
        description: m.common.shareDescription,
        locale: locale === "vi" ? "vi_VN" : "en_US",
        alternateLocale: locale === "vi" ? ["en_US"] : ["vi_VN"],
        images: [ogImage],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description: m.common.shareDescription,
        images: [ogImage],
      },
    }),
    other: { "msapplication-TileColor": "#0e1116", "msapplication-TileImage": `${BASE}/icons/icon-192.png` },
    // The static build writes its own manifest (scripts/build-pages.mjs) in place of app/manifest.ts.
    ...(LOCAL_DB && { manifest: `${BASE}/manifest.webmanifest` }),
  };
}

export async function generateViewport(): Promise<Viewport> {
  return {
    themeColor: THEME_COLOR[await pageTheme()],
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
  const [locale, theme] = await Promise.all([pageLocale(), pageTheme()]);
  return (
    <html lang={locale} data-theme={theme} style={{ colorScheme: theme }} className={`${display.variable} ${body.variable} ${digitsDisplay.variable} ${digitsBody.variable}`}>
      {LOCAL_DB && (
        <head>
          <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        </head>
      )}
      <body className="min-h-screen antialiased">
        <LocalApi />
        <I18nProvider initialLocale={locale}>
          <ToastProvider>
            <ConfirmProvider>
              <CelebrationProvider>
                <FocusProvider>
                  <PullToRefresh>{children}</PullToRefresh>
                </FocusProvider>
              </CelebrationProvider>
            </ConfirmProvider>
          </ToastProvider>
        </I18nProvider>
        <ServiceWorker />
      </body>
    </html>
  );
}
