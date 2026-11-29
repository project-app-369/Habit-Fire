"use client";

import { useT } from "@/lib/i18n";

export default function OfflinePage() {
  const m = useT();
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="font-display text-2xl font-bold">{m.offline.title}</h1>
      <p className="text-sm text-zinc-400">{m.offline.body}</p>
    </main>
  );
}
