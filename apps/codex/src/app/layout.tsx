import { TraitCatalogProvider } from "@/components/traits/TraitCatalog";
import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/Toasts";
import { ServiceWorker } from "@/components/ServiceWorker";
import { RemotionInteractions } from "@/components/RemotionInteractions";
import { FocusProvider } from "@/components/focus/FocusProvider";
import { CelebrationProvider } from "@/components/celebrate/CelebrationProvider";
import { cookies } from "next/headers";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import "./fonts.css";
import "./globals.css";
import "./ascend.css";
import "./productivity.css";
import "./scrollbars.css";
import "./header-theme.css";
import "./growth.css";
import "./habit-alignment.css";
import "./requirement-sync.css";
import "./semantic-surfaces.css";
import "./refinement.css";
import "./loading-performance.css";

export const metadata: Metadata = {
  title: "ASCEND · Codex 2",
  description:
    "A quiet space for tasks, habits and focused work.",
  applicationName: "ASCEND",
  appleWebApp: {
    capable: true,
    title: "ASCEND",
    statusBarStyle: "black-translucent",
  },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#f7f8fa",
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
    <html lang={locale} className="codex2" suppressHydrationWarning>
      <head>
        {/* Paint the dominant-trait colours from the last visit before React loads, so the
            app never flashes the default purple and then glides to the real accent. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var v=JSON.parse(localStorage.getItem("ascend.theme.vars")||"null");if(v)for(var k in v)if(/^--[a-z-]+$/.test(k)&&typeof v[k]==="string")document.documentElement.style.setProperty(k,v[k]);var m=localStorage.getItem("ascend.color-mode");document.documentElement.dataset.theme=m==="light"||m==="dark"?m:document.documentElement.classList.contains("codex2")?"light":"dark"}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-screen antialiased">
        <LocaleProvider initialLocale={locale}>
          <TraitCatalogProvider><ToastProvider>
            <CelebrationProvider>
              <FocusProvider>{children}</FocusProvider>
            </CelebrationProvider>
          </ToastProvider></TraitCatalogProvider>
        </LocaleProvider>
        <ServiceWorker />
        <RemotionInteractions />
      </body>
    </html>
  );
}
