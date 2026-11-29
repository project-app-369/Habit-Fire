"use client";
import { LocaleText, useLocale } from "@/components/i18n/LocaleProvider";
export default function OfflinePage() {
  const { t: tx, localeTag } = useLocale();
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="font-display text-2xl font-bold">
        <LocaleText text={"You're offline"} />
      </h1>
      <p className="text-sm text-zinc-400">
        <LocaleText
          text={
            "Reconnect to log completions. Today's streak is safe until the day ends."
          }
        />
      </p>
    </main>
  );
}
