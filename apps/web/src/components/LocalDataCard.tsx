"use client";

import { useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { useToast } from "@/components/Toasts";
import { clearCache } from "@/lib/cache";
import { useI18n } from "@/lib/i18n";
import { loadLocalBackend } from "@/local/flags";

/** GitHub Pages build only: download, load or erase the JSON file that holds all the data. */
export function LocalDataCard() {
  const { m } = useI18n();
  const toast = useToast();
  const file = useRef<HTMLInputElement>(null);
  const [armed, setArmed] = useState(false);

  async function download() {
    try {
      const { exportData } = await loadLocalBackend();
      const data = await exportData();
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `habit-fire-${data.savedAt.slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  async function load(f: File | undefined) {
    if (!f) return;
    try {
      const { importData } = await loadLocalBackend();
      importData(await f.text());
      clearCache();
      toast("info", m.profile.localLoaded);
      setTimeout(() => window.location.reload(), 700);
    } catch {
      toast("error", m.profile.localBadFile);
    }
  }

  async function erase() {
    // Two taps instead of a dialog: the first arms the button, the second erases.
    if (!armed) {
      setArmed(true);
      setTimeout(() => setArmed(false), 4000);
      return;
    }
    try {
      const { clearData } = await loadLocalBackend();
      clearData();
      clearCache();
      toast("info", m.profile.localErased);
      setTimeout(() => window.location.reload(), 700);
    } catch (err) {
      toast("error", (err as Error).message);
    }
  }

  return (
    <section className="card flex flex-col gap-3 p-4">
      <h2 className="eyebrow">{m.profile.localData}</h2>
      <p className="text-xs leading-snug text-zinc-500">{m.profile.localDataHint}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary px-3 py-1.5 text-xs" onClick={download}>
          <Download className="h-4 w-4" /> {m.profile.localDownload}
        </button>
        <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" onClick={() => file.current?.click()}>
          <Upload className="h-4 w-4" /> {m.profile.localLoad}
        </button>
        <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs text-red-500" onClick={erase}>
          <Trash2 className="h-4 w-4" /> {armed ? m.profile.localEraseConfirm : m.profile.localErase}
        </button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void load(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </section>
  );
}
